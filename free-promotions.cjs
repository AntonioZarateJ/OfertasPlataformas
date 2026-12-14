const {BoundedCache}=require('./bounded-cache.cjs');
const model=require('./assets/js/free-games-model.js');
const {currencies}=require('./commerce-rules.cjs');
const locales={MX:'es-MX',US:'en-US',ES:'es-ES',GB:'en-GB',BR:'pt-BR',JP:'ja'};
const decode=s=>String(s||'').replace(/&quot;/g,'"').replace(/&#(?:39|x27);/g,"'").replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');
const text=s=>model.clean(decode(s));
const date=t=>model.deadline(new Date(t).toISOString());
function gift(fields,region,now){return {category:'keep',origin:'direct',platforms:['pc'],region,checkedAt:now,productType:'game',...fields};}
function epicPromotions(data,region,now=Date.now()){
 const rows=data?.data?.Catalog?.searchStore?.elements;if(!Array.isArray(rows))throw Error('Formato de regalos Epic no reconocido');
 const items=[],upcoming=[],expired=[];
 for(const q of rows){
  if(!q.title||q.status!=='ACTIVE'||q.countriesBlacklist?.includes(region)||q.countriesWhitelist?.length&&!q.countriesWhitelist.includes(region)||q.price?.totalPrice?.currencyCode!==currencies[region])continue;
  const paths=(q.categories||[]).map(c=>c.path),vault=paths.includes('freegames');
  if(!vault&&!['BASE_GAME','BUNDLE','DLC','ADD_ON'].includes(q.offerType))continue;
  const slug=q.offerMappings?.find(m=>m.pageSlug)?.pageSlug||q.catalogNs?.mappings?.find(m=>m.pageSlug)?.pageSlug||q.productSlug;
  const revealed=/^[a-z0-9][-a-z0-9]*(?:\/[-a-z0-9]+)?$/.test(slug||'')&&!/mystery game|juego secreto/i.test(q.title);
  const windows=[...(q.promotions?.promotionalOffers||[]),...(q.promotions?.upcomingPromotionalOffers||[])].flatMap(g=>g.promotionalOffers||[]);
  for(const promo of windows){
   const start=Date.parse(promo.startDate),end=Date.parse(promo.endDate);
   // This official feed expresses a free promotion as PERCENTAGE, value 0.
   if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||promo.discountSetting?.discountType!=='PERCENTAGE'||promo.discountSetting.discountPercentage!==0)continue;
   const sourceUrl='https://store.epicgames.com/'+locales[region]+'/free-games',claimUrl=revealed?'https://store.epicgames.com/p/'+slug+'?lang='+locales[region]:sourceUrl;
   const item=gift({id:'epic-gift-'+q.id+'-'+start,title:revealed?text(q.title):'Próximo regalo secreto de Epic',source:'Epic Games · oficial',sourceUrl,store:'Epic Games Store',storeKey:'epic',claimUrl,image:model.url(q.keyImages?.find(i=>/OfferImageWide|DieselStoreFrontWide/.test(i.type))?.url),start_date:new Date(start).toISOString(),deadline:date(end),productType:['DLC','ADD_ON'].includes(q.offerType)?'addon':'game',retention:'Requiere una cuenta de Epic. Reclama durante la promoción para añadir la licencia a tu biblioteca; no requiere una suscripción de pago. Pueden aplicar restricciones de edad o cuenta.',availability:start>now?'upcoming':'available',mystery:!revealed},region,now);
   if(start>now)upcoming.push(item);
   else if(end<=now){if(revealed&&now-end<86400000)expired.push(item);}
   else if(revealed&&q.price?.totalPrice?.discountPrice===0)items.push(item);
  }
 }
 return {items,upcoming,expired};
}
function steamCandidates(html){
 const rows=[];
 for(const m of html.matchAll(/<a\b[^>]*href="https:\/\/store\.steampowered\.com\/app\/(\d+)[^\"]*"[\s\S]*?<\/a>/g))if(/data-discount="100"/.test(m[0])&&/data-price-final="0"/.test(m[0]))rows.push(m[1]);
 return [...new Set(rows)].slice(0,12);
}
function steamGift(html,id,region,now=Date.now()){
 let found;
 for(const m of html.matchAll(/data-props="([^\"]+)"/g))try{const d=JSON.parse(decode(m[1]));found=(d.rgPayloads||[]).flatMap(p=>p.rgStoreItems||[]).find(q=>String(q.appid)===String(id))||found;}catch{}
 const q=found,p=q?.best_purchase_option,end=Number(p?.free_to_keep_ends)*1000;
 if(!q||q.unvailable_for_country_restriction||q.free_weekend||!p?.is_free_to_keep||Number(p.final_price_in_cents)!==0||Number(p.original_price_in_cents)<=0||!Number.isFinite(end)||end<=now)return null;
 // Confirm the public page was rendered for the requested storefront country.
 const country=html.match(/data-userinfo="([^\"]+)"/)?.[1];let user;try{user=JSON.parse(decode(country));}catch{}
 if(user?.country_code?.toUpperCase()!==region)return null;
 const claimUrl='https://store.steampowered.com/app/'+id+'/?cc='+region.toLowerCase()+'&l=spanish';
 return gift({id:'steam-gift-'+id,title:text(q.name),source:'Steam · oficial',sourceUrl:claimUrl,claimUrl,store:'Steam',storeKey:'steam',image:'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+id+'/header.jpg',deadline:date(end),productType:q.related_items?.parent_appid?'addon':'game',retention:'Requiere una cuenta de Steam. Añade la licencia gratuita durante la promoción para conservarla. Los complementos requieren el juego base indicado; no se incluyen pruebas de fin de semana.'},region,now);
}
function indieCandidates(html){return [...new Set([...html.matchAll(/href="(https:\/\/freebies\.indiegala\.com\/[a-z0-9-]+)"/g)].map(m=>m[1]))].slice(0,12);}
function indieGift(html,url,region,now=Date.now()){
 if(!/^https:\/\/freebies\.indiegala\.com\/[a-z0-9-]+$/.test(url)||!/>\s*ADD TO LIBRARY\s*</i.test(html)||!/must be logged in/i.test(html))return null;
 const title=text(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);if(!title)return null;
 return gift({id:'indiegala-'+url.split('/').pop(),title,source:'IndieGala · oficial',sourceUrl:url,claimUrl:url,store:'IndieGala',storeKey:'indiegala',region:'international',image:model.url(decode(html.match(/<meta[^>]*content="([^\"]+)"[^>]*property="og:image"/i)?.[1]||html.match(/<meta[^>]*property="og:image"[^>]*content="([^\"]+)"/i)?.[1])),deadline:null,retention:'Requiere iniciar sesión en IndieGala y añadir el producto a su biblioteca. Descarga desde IndieGala; no implica una clave de Steam. La página no publica un cierre confirmado.'},region,now);
}
function gogGift(data,region,now=Date.now()){
 const q=data?.giveaway||data;if(!q||q.isActive===false||q.active===false)return [];
 const game=q.product||q.game,end=Date.parse(q.endDate||q.end_date),start=q.startDate?Date.parse(q.startDate):null;
 if(!game?.title||!Number.isFinite(end)||end<=now||start!==null&&(!Number.isFinite(start)||start>now))throw Error('Promoción de GOG sin fechas verificables');
 const slug=(game.url||'').match(/^(?:https:\/\/www\.gog\.com)?(?:\/en)?\/game\/([a-z0-9_]+)$/)?.[1];if(!slug)throw Error('Destino de GOG no reconocido');
 const claimUrl='https://www.gog.com/en/game/'+slug;
 return [gift({id:'gog-gift-'+(game.id||slug),title:text(game.title),source:'GOG · oficial',sourceUrl:'https://www.gog.com/en/#giveaway',claimUrl,store:'GOG',storeKey:'gog',region:'international',image:model.url(game.image),deadline:date(end),...(start?{start_date:new Date(start).toISOString()}:{}),retention:'Requiere una cuenta de GOG y reclamar la promoción antes del cierre. Confirma los requisitos de comunicación o cuenta que muestre GOG al reclamar.'},region,now)];
}
function createFreePromotions({fetchImpl,now=Date.now,snapshots=null}={}){
 const cache=new BoundedCache({maxEntries:30,maxBytes:6*1024*1024}),pending=new Map(),paused=new Map();let timer,closed=false;
 const saved=snapshots?.read('free-promotions-v1');for(const [key,data]of saved?.entries||[])if(now()-data.checkedAt<1200000)cache.set(key,data);
 function save(){snapshots?.write('free-promotions-v1',{entries:[...cache.entries()]});}
 async function read(url,json=false,empty404=false){const host=new URL(url).hostname;if((paused.get(host)||0)>now())throw Error('Fuente en pausa');const r=await fetchImpl(url,{signal:AbortSignal.timeout(6500),headers:{Accept:json?'application/json':'text/html'}});if(empty404&&r.status===404)return null;if(!r.ok){if([401,403,429].includes(r.status))paused.set(host,now()+Math.max(60000,Number(r.headers.get('retry-after')||60)*1000));throw Error('Fuente no disponible');}return json?r.json():r.text();}
 async function limited(rows,work){const out=[];for(let i=0;i<rows.length;i+=2)out.push(...await Promise.allSettled(rows.slice(i,i+2).map(work)));if(out.some(q=>q.status==='rejected'))throw Error('Consulta de productos incompleta');return out.map(q=>q.value).filter(Boolean);}
 const providers={
  epic:async region=>epicPromotions(await read('https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?'+new URLSearchParams({locale:locales[region],country:region,allowCountries:region}),true),region,now()),
  steam:async region=>{const html=await read('https://store.steampowered.com/search/?'+new URLSearchParams({maxprice:'free',specials:'1',cc:region.toLowerCase(),l:'spanish'}));if(!html.includes('search_result'))throw Error('Buscador Steam no reconocido');return {items:await limited(steamCandidates(html),async id=>steamGift(await read('https://store.steampowered.com/app/'+id+'/?cc='+region.toLowerCase()+'&l=spanish'),id,region,now()))};},
  indiegala:async region=>{const html=await read('https://freebies.indiegala.com/');if(!html.includes('products-row'))throw Error('Catálogo IndieGala no reconocido');return {items:await limited(indieCandidates(html),async url=>indieGift(await read(url),url,region,now()))};},
  gog:async region=>{const data=await read('https://www.gog.com/giveaway/api/get',true,true);if(data)return {items:gogGift(data,region,now())};const html=await read('https://www.gog.com/en');if(!html.includes('GOG.com')||/<[^>]+id=["']giveaway["']|<giveaway\b/i.test(html))throw Error('GOG cambió el formato de su promoción');return {items:[]};}
 };
 async function source(name,region){const key=name+'|'+region,hit=cache.get(key);if(hit?.refreshAt>now())return hit;if(pending.has(key))return pending.get(key);if(pending.size>=8)return {...(hit||{items:[],upcoming:[],expired:[]}),status:'unavailable',stale:true};
  const work=providers[name](region).then(result=>{const expired=[...new Map([...(result.expired||[]),...(hit?.expired||[]),...(hit?.items||[]).filter(q=>q.deadline?.at<=now())].filter(q=>now()-q.deadline.at<86400000).map(q=>[q.id,q])).values()];const transitions=[...(result.items||[]),...(result.upcoming||[])].flatMap(q=>[q.deadline?.at,Date.parse(q.start_date)]).filter(t=>t>now());const data={...result,expired,checkedAt:now(),refreshAt:Math.min(now()+({epic:120000,steam:300000,gog:600000,indiegala:900000}[name]),...transitions),status:'ok'};cache.set(key,data);if(!closed)save();return data;}).catch(()=>{const usable=hit&&now()-hit.checkedAt<1200000;const data={...(usable?hit:{items:[],upcoming:[],expired:[...(hit?.expired||[]),...(hit?.items||[]).filter(q=>q.deadline?.at<=now()&&now()-q.deadline.at<86400000)],checkedAt:hit?.checkedAt||now()}),status:'unavailable',stale:true,refreshAt:now()+60000};cache.set(key,data);return data;}).finally(()=>pending.delete(key));pending.set(key,work);return work;
 }
 async function get(platform,region){
  if(!['pc','xbox','ps','switch'].includes(platform)||!locales[region])throw Error('Ámbito de regalos inválido');
  if(platform!=='pc')return {platform,region,items:[],upcoming:[],expired:[],sources:[],checkedAt:now()};
  const names=Object.keys(providers),work=Promise.all(names.map(name=>source(name,region)));let timeout;
  await Promise.race([work,new Promise(resolve=>{timeout=setTimeout(resolve,1500);})]);clearTimeout(timeout);
  const results=names.map(name=>cache.get(name+'|'+region)||{items:[],upcoming:[],expired:[],status:'loading',checkedAt:null});
  return {platform,region,checkedAt:now(),refreshing:names.some(name=>pending.has(name+'|'+region)),items:results.flatMap(d=>(d.items||[]).filter(q=>model.active(q,now())).map(q=>({...q,stale:!!d.stale}))),upcoming:results.flatMap(d=>(d.upcoming||[]).filter(q=>Date.parse(q.start_date)>now())),expired:results.flatMap(d=>[...(d.expired||[]),...(d.items||[]).filter(q=>q.deadline?.at<=now())]),sources:results.map((d,i)=>({name:names[i],status:d.status,count:d.items?.filter(q=>model.active(q,now())).length||0,checkedAt:d.checkedAt})),stale:results.some(d=>d.stale)};
 }
 return {get,start(){if(timer)return;void get('pc','MX');timer=setInterval(()=>void get('pc','MX'),120000);timer.unref?.();},close(){closed=true;clearInterval(timer);snapshots?.close();}};
}
module.exports={createFreePromotions,epicPromotions,steamCandidates,steamGift,indieCandidates,indieGift,gogGift};
