const {BoundedCache}=require('./bounded-cache.cjs');
const currencies={MX:'MXN',US:'USD',ES:'EUR',GB:'GBP',BR:'BRL',JP:'JPY'};
const locales={MX:'es-MX',US:'en-US',ES:'es-ES',GB:'en-GB',BR:'pt-BR',JP:'ja-JP'};
const currencyMarks={MX:/Mex\$|MXN/,US:/(?<!Mex|R)\$|USD/,ES:/€|EUR/,GB:/£|GBP/,BR:/R\$|BRL/,JP:/¥|JPY|円/};
const text=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').trim();
function amount(value,region){
 const parts=new Intl.NumberFormat(locales[region]).formatToParts(1234.5),group=parts.find(p=>p.type==='group')?.value,decimal=parts.find(p=>p.type==='decimal')?.value;
 let result=text(value);if(group)result=result.split(group).join('');if(decimal)result=result.replace(decimal,'.');result=result.replace(/[^\d.]/g,'');return result?Number(result):null;
}
function steamSearchItems(html,region){
 const rows=[];
 for(const match of html.matchAll(/<a\b[^>]*\bdata-ds-appid="(\d{1,10})"[^>]*>[\s\S]*?<\/a>/g)){
  const block=match[0],id=match[1],title=text(block.match(/<span class="title">([\s\S]*?)<\/span>/)?.[1]);
  const raw=block.match(/data-price-final="(\d+)"/)?.[1];
  const final=block.match(/class="discount_final_price"[^>]*>([\s\S]*?)<\/div>/)?.[1]||'';
  if(!title||raw===undefined||!Number.isSafeInteger(Number(raw))||Number(raw)<0||Number(raw)>1e14)continue;
  if(Number(raw)>0&&!currencyMarks[region].test(text(final)))continue;
  const price=Number(raw)/100;
  const regular=amount(block.match(/class="discount_original_price"[^>]*>([\s\S]*?)<\/div>/)?.[1],region)??price;
  const image=block.match(/<img[^>]+src="(https:\/\/[^"]+)"/)?.[1]?.replaceAll('&amp;','&')||'';
  rows.push({id,title,price,regular:regular>=price?regular:price,currency:currencies[region],discount:regular>price?Math.round((1-price/regular)*100):0,
   image,imageAlternatives:[`https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${id}/header.jpg`],url:`https://store.steampowered.com/app/${id}/?cc=${region.toLowerCase()}`,
   edition:'PC · Steam',store:'Steam',kind:'official',productType:/digital deluxe upgrade|\b(?:dlc|season pass|expansion pass)\b/i.test(title)?'addon':'game',requiresBaseGame:/digital deluxe upgrade|\b(?:dlc|season pass|expansion pass)\b/i.test(title)});
 }
 return [...new Map(rows.map(row=>[row.id,row])).values()];
}
function createSteamCatalog(fetchImpl){
 const cache=new BoundedCache({maxEntries:100,maxBytes:8*1024*1024}),pending=new Map();
 let queue=Promise.resolve(),last=0;
 return async(region,query='',{cursor={},onlyDeals=false,sort='relevance'}={})=>{
  const offset=typeof cursor.official==='object'?cursor.official.offset:0;
  if(!currencies[region]||query.length>100||!Number.isSafeInteger(offset)||offset<0||offset>100000)throw Error('Consulta Steam inválida');
  const key=JSON.stringify([region,query,offset,onlyDeals,sort]);
  const saved=cache.get(key);if(saved?.expires>Date.now())return saved.data;
  if(pending.has(key))return pending.get(key);
  if(pending.size>=4){const error=Error('Steam está ocupado');error.upstreamStatus=503;error.retryAfter=5;throw error;}
  const work=queue.catch(()=>{}).then(async()=>{
   const wait=Math.max(0,last+1000-Date.now());if(wait)await new Promise(r=>setTimeout(r,wait));last=Date.now();
   const url=new URL('https://store.steampowered.com/search/results/');
   const sorts={priceAsc:'Price_ASC',priceDesc:'Price_DESC',rating:'Reviews_DESC'};
   url.search=new URLSearchParams({term:query,start:String(offset),count:'60',dynamic_data:'',infinite:'1',...(query?{}:{category1:'998'}),cc:region.toLowerCase(),l:'spanish',ignore_preferences:'1',sort_by:sorts[sort]||'_ASC',...(onlyDeals?{specials:'1'}:{})});
   const response=await fetchImpl(url.href,{signal:AbortSignal.timeout(8000),headers:{'User-Agent':'RadarPlay/1.0 (regional Steam catalogue)'}});
   if(!response.ok){const error=Error('Steam no respondió');error.upstreamStatus=response.status;error.retryAfter=Number(response.headers.get('Retry-After'))||30;throw error;}
   const result=await response.json();if(typeof result.results_html!=='string'||!Number.isFinite(Number(result.total_count)))throw Error('Respuesta Steam inválida');
   const data={platform:'pc',region,checkedAt:Date.now(),items:steamSearchItems(result.results_html,region),next:offset+60<Number(result.total_count)?{official:{offset:offset+60,token:''},external:false}:null,
    sources:[{name:'Steam',status:'ok',url:'https://store.steampowered.com/search/?cc='+region.toLowerCase(),total:Number(result.total_count)}],scope:'Consulta directa de Steam para la región elegida. Cobertura temporal de Steam; no incluye Epic, GOG ni otras tiendas.'};
   data.sources[0].count=data.items.length;
   cache.set(key,{data,expires:Date.now()+120000});return data;
  }).finally(()=>pending.delete(key));
  queue=work;pending.set(key,work);return work;
 };
}
module.exports={steamSearchItems,createSteamCatalog,amount,currencyMarks};
