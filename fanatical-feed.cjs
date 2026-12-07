const {createCommerceSnapshots}=require('./commerce-snapshots.cjs');
const {currencies,productType}=require('./commerce-rules.cjs');
const {readCoupons,applyCoupon}=require('./coupons.cjs');
const endpoint='https://www.fanatical.com/feeds/minimal-feed.jsonl';
const timestamp=value=>Number.isFinite(value)&&value>=0&&value<4102444800?value*1000:null;
function normalize(row){
 if(!row||typeof row!=='object'||!['game','dlc','bundle','game-bundle'].includes(row.type)||row.variable_price||row.bundle_type&&row.bundle_type!=='standard'||row.in_stock!==true||typeof row.product_id!=='string'||!/^[-a-zA-Z0-9_:]{1,240}$/.test(row.product_id)||typeof row.name!=='string'||!row.name.trim()||row.name.length>240||!Array.isArray(row.included_regions))return null;
 let url;try{url=new URL(row.url);if(url.protocol!=='https:'||url.hostname!=='www.fanatical.com'||url.username||url.password||url.port)return null;}catch{return null;}
 const drm=String(row.drm||'').toLowerCase(),platform=drm==='xbox'?'xbox':drm==='playstation'?'ps':drm==='switch'?'switch':Array.isArray(row.operating_systems)&&row.operating_systems.some(v=>['windows','mac','linux'].includes(v))?'pc':null;if(!platform||productType({title:row.name})==='account')return null;
 const image=typeof row.image==='string'&&/^https:\/\/(?:cdn(?:-ext)?\.fanatical\.com|fanatical\.imgix\.net)\//.test(row.image)?row.image:'';
 const prices={};for(const currency of new Set(Object.values(currencies))){const p=row.price?.[currency],r=row.full_price?.[currency];if(typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<1e7&&typeof r==='number'&&Number.isFinite(r)&&r>=p)prices[currency]={price:p,regular:r};}
 if(!Object.keys(prices).length)return null;
 const coupon=row.coupon,c=coupon&&/^[a-zA-Z0-9_-]{1,40}$/.test(coupon.code)&&typeof coupon.percent==='number'&&coupon.percent>0&&coupon.percent<=100?{code:coupon.code,percent:coupon.percent,validUntil:timestamp(coupon.valid_until),prices:Object.fromEntries(Object.keys(prices).filter(k=>typeof coupon.coupon_price?.[k]==='number'&&Number.isFinite(coupon.coupon_price[k])&&coupon.coupon_price[k]>=0&&coupon.coupon_price[k]<prices[k].price).map(k=>[k,coupon.coupon_price[k]]))}:null;
 return {id:row.product_id,title:row.name,url:url.href,image,platform,drm,type:row.type,prices,regions:row.included_regions.filter(v=>Object.hasOwn(currencies,v)),coupon:c,validUntil:timestamp(row.valid_until)};
}
function createFanaticalFeed({env=process.env,fetchImpl=fetch,snapshots,now=Date.now}={}){
 const configured=Boolean(env.FANATICAL_FEED_API_KEY),storage=snapshots||createCommerceSnapshots(),period=30*60000,maxAge=24*3600000;
 let state,loaded=false,pending,retryAt=0,closed=false;
 function read(){if(!loaded){loaded=true;const saved=configured?storage.read('fanatical-v1'):null;if(saved&&Array.isArray(saved.rows)&&Number.isFinite(saved.checkedAt))state=saved;}return state;}
 async function refresh(){
  if(!configured||closed||pending||now()<retryAt)return pending;
  pending=(async()=>{const old=read(),url=new URL(endpoint);url.searchParams.set('apikey',env.FANATICAL_FEED_API_KEY);let reader;
   try{
    const response=await fetchImpl(url.href,{headers:{Accept:'application/jsonl','User-Agent':'RadarPlay/1.0 (partner price comparison)',...(old?.etag?{'If-None-Match':old.etag}:{})},redirect:'error',signal:AbortSignal.timeout(20000)});
    if(response.status===304&&old){state={...old,checkedAt:now()};storage.write('fanatical-v1',state);retryAt=now()+period;return;}
    if(!response.ok){const retry=response.headers.get('retry-after')||'',delay=/^\d+$/.test(retry)?Number(retry)*1000:Math.max(0,Date.parse(retry)-now())||0;retryAt=now()+Math.max(period,delay);throw Error('Fuente no disponible');}
    if(!response.body||Number(response.headers.get('content-length'))>32*1024*1024)throw Error('Feed demasiado grande');
    reader=response.body.getReader();const decoder=new TextDecoder(),rows=[];let text='',bytes=0,count=0;
    const line=value=>{if(!value.trim())return;if(++count>30000)throw Error('Demasiados productos');const item=normalize(JSON.parse(value));if(item)rows.push(item);};
    for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>32*1024*1024)throw Error('Feed demasiado grande');text+=decoder.decode(part.value,{stream:true});let end;while((end=text.indexOf('\n'))>=0){line(text.slice(0,end));text=text.slice(end+1);}if(text.length>512000)throw Error('Producto demasiado grande');}text+=decoder.decode();if(text.trim())line(text);
    if(!count)throw Error('Feed vacío');
    const next={rows,checkedAt:now(),etag:response.headers.get('etag')||''};storage.write('fanatical-v1',next);state=next;retryAt=now()+period;
   }catch{retryAt=Math.max(retryAt,now()+period);}finally{if(reader){await reader.cancel().catch(()=>{});reader.releaseLock();}}
  })().finally(()=>{pending=null;});return pending;
 }
 async function ready(){const saved=read();if(!saved||now()-saved.checkedAt>=period){const work=refresh();if(!saved||now()-saved.checkedAt>=maxAge)await work;}return state&&now()-state.checkedAt<maxAge?state:null;}
 function quotes(data,platform,region,query=''){
  const words=query.toLowerCase().split(/\s+/).filter(Boolean),currency=currencies[region];return data.rows.flatMap(row=>{const price=row.prices[currency];if(row.platform!==platform||!row.regions.includes(region)||!price||row.validUntil&&row.validUntil<=now()||!words.every(w=>row.title.toLowerCase().includes(w)))return [];
   const coupon=row.coupon&&Object.hasOwn(row.coupon.prices,currency)&&(!row.coupon.validUntil||row.coupon.validUntil>now())?{code:row.coupon.code,store:'Fanatical',platform,region,currency,productIds:[row.id],percent:row.coupon.percent,subtotal:row.coupon.prices[currency],basePrice:price.price,checkedAt:new Date(data.checkedAt).toISOString(),...(row.coupon.validUntil?{expiresAt:new Date(row.coupon.validUntil).toISOString()}:{noExpiry:true}),verification:'merchant-published',conditions:'Publicado por Fanatical para este producto, región y moneda. Confirma las condiciones y el total en la tienda.',source:row.url}:null;
   const q={id:row.id,title:row.title,store:'Fanatical',...price,currency,url:row.url,image:row.image,partner:true,kind:'official',platform,region,variantType:row.type==='dlc'?'addon':['bundle','game-bundle'].includes(row.type)?'bundle':undefined,productType:row.type==='dlc'?'addon':'game',requiresBaseGame:row.type==='dlc',activation:{service:row.drm,regions:[region]},priceCheckedAt:data.checkedAt,discount:price.regular>price.price?Math.round((1-price.price/price.regular)*100):0};return [coupon?applyCoupon(q,platform,region,readCoupons({RADAR_COUPONS_JSON:JSON.stringify([coupon])},now())):q];});
 }
 return {configured,async search(platform,region,query){if(!configured)return {items:[],sources:[]};const data=await ready();return {items:data?quotes(data,platform,region,query).slice(0,100):[],sources:[{name:'Fanatical',status:data?'ok':'unavailable',checkedAt:data?.checkedAt||null,stale:Boolean(data&&now()-data.checkedAt>=period)}]};},async page({platform,region,deals,cursor}){const data=await ready();if(!data)throw Error('Fanatical no disponible');const items=quotes(data,platform,region).filter(q=>!deals||q.discount>0||q.coupon),start=Number(cursor||0);return {items:items.slice(start,start+100),next:start+100<items.length?start+100:null};},async coupons(region){if(!configured)return [];const data=await ready();return data?Object.keys({pc:1,xbox:1,ps:1,switch:1}).flatMap(p=>quotes(data,p,region).filter(q=>q.coupon).slice(0,100).map(q=>({id:'fanatical:'+region+':'+q.id,title:q.title,store:q.store,platform:p,region,currency:q.currency,productIds:[q.id],productTitle:q.title,productUrl:q.url,image:q.image,percent:q.coupon.percent,...q.coupon,eligibility:'confirmed'}))).slice(0,200):[];},status(){const data=read();return {id:'fanatical',name:'Fanatical · feed directo',status:!configured?'requires-access':data&&now()-data.checkedAt<maxAge?'connected':'pending',checkedAt:data?.checkedAt||null,docs:'https://www.fanatical.com/feeds/docs/'};},async close(){closed=true;await pending;storage.close();}};
}
module.exports={createFanaticalFeed,normalize};
