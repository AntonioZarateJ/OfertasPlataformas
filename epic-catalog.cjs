const {BoundedCache}=require('./bounded-cache.cjs');
const {currencies,productIdentity}=require('./commerce-rules.cjs');
const {familyTitle}=require('./assets/js/pc-title.js');
function epicQuote(offer,record,region,now=Date.now()){
 const p=record?.price,stamp=Date.parse(record?.updatedAt),allowed=offer?.countriesWhitelist,excluded=offer?.countriesBlacklist;
 if(!offer||!/^[-a-zA-Z0-9]{1,100}$/.test(offer.id||'')||!['BASE_GAME','DLC','ADD_ON','EDITION','BUNDLE'].includes(offer.offerType)||offer.isCodeRedemptionOnly||offer.prePurchase||record.country!==region||p?.currencyCode!==currencies[region]||!Number.isFinite(stamp)||stamp>now+300000||now-stamp>86400000)return null;
 if(Array.isArray(allowed)&&allowed.length&&!allowed.includes(region)||Array.isArray(excluded)&&excluded.includes(region))return null;
 if(!Number.isSafeInteger(p.discountPrice)||p.discountPrice<0||!Number.isSafeInteger(p.originalPrice)||p.originalPrice<p.discountPrice)return null;
 const slug=(offer.offerMappings||[]).find(m=>m.pageSlug)?.pageSlug||offer.productSlug||offer.urlSlug;if(!/^[-a-z0-9]+(?:\/[-a-z0-9]+)?$/.test(slug||''))return null;
 const divisor=region==='JP'?1:100,price=p.discountPrice/divisor,regular=p.originalPrice/divisor,addon=['DLC','ADD_ON'].includes(offer.offerType);
 const images=(offer.keyImages||[]).filter(i=>/^https:\/\/(?:cdn[12]\.epicgames\.com|cdn[12]\.unrealengine\.com)\//.test(i.url||''));const image=images.find(i=>/OfferImageWide|DieselStoreFrontWide|Thumbnail/i.test(i.type))?.url||images[0]?.url||'';
 return {id:offer.id,title:offer.title,store:'Epic Games Store',kind:'official',platform:'pc',price,regular,currency:currencies[region],discount:regular>0?Math.round((1-price/regular)*100):0,url:'https://store.epicgames.com/p/'+slug+'?lang=es-MX',image,edition:'PC · Epic Games',productType:addon?'addon':'game',requiresBaseGame:addon,variantType:addon?'addon':offer.offerType==='BUNDLE'?'bundle':offer.offerType==='EDITION'?'edition':'base',activation:{service:'Epic Games',regions:[region],confirmedCountry:region},priceAsOf:stamp,priceCheckedAt:now,priceProvider:'EGData',sourcePrice:{amount:price,currency:currencies[region],converted:false,provider:'EGData',updatedAt:stamp}};
}
function createEpicCatalog({fetchImpl,snapshots=null,now=Date.now}={}){
 const cache=new BoundedCache({maxEntries:100,maxBytes:12*1024*1024}),pending=new Map();let listAfter=0,pausedUntil=0;
 const saved=snapshots?.read('epic-regional-v1');for(const [k,v]of saved?.entries||[])if(v.until>now())cache.set(k,v);
 function save(){try{snapshots?.write('epic-regional-v1',{entries:[...cache.entries()].filter(([,v])=>v.until>now()).slice(-60)});}catch{}}
 async function json(url){if(pausedUntil>now())throw Object.assign(Error('Epic está pendiente de verificación'),{retryAfterMs:pausedUntil-now()});const r=await fetchImpl(url,{signal:AbortSignal.timeout(7000),headers:{Accept:'application/json'}});if(r.status===404)return null;if(!r.ok){const wait=Math.max(60000,(Number(r.headers.get('Retry-After'))||60)*1000);if([401,403,429].includes(r.status))pausedUntil=now()+wait;throw Object.assign(Error('Epic no disponible'),{retryAfterMs:wait});}const d=await r.json();if(!d||d.error)throw Error('Respuesta de Epic no verificable');return d;}
 async function shared(key,work){const hit=cache.get(key);if(hit?.until>now())return hit.data;if(pending.has(key))return pending.get(key);if(pending.size>=6)throw Error('Consultas Epic ocupadas');const job=work().then(data=>{cache.set(key,{data,until:now()+300000});save();return data;}).finally(()=>pending.delete(key));pending.set(key,job);return job;}
 async function get(id,region){return shared('offer|'+region+'|'+id,async()=>{const [offer,price]=await Promise.all([json('https://api.egdata.app/offers/'+id),json('https://api.egdata.app/offers/'+id+'/price?country='+region)]);return offer&&price?{offer,quote:epicQuote(offer,price,region,now())}:null;});}
 async function search(region,title){try{return await shared('search|'+region+'|'+productIdentity(title),async()=>{
  const slug=familyTitle(title).normalize('NFD').replace(/[\u0300-\u036f™®'’]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');if(!slug)return {items:[],sources:[]};
  const content=await json('https://store-content.ak.epicgames.com/api/en-US/content/products/'+slug);if(!content)return {items:[],sources:[{name:'Epic Games Store',status:'unavailable',count:0,reason:'No se ha podido confirmar la ficha regional.'}]};
  const ids=[...new Set((content.pages||[]).flatMap(p=>[p.data?.banner?.offerId,...(p.data?.editions?.editions||[]).map(e=>e.offerId)]).filter(id=>/^[-a-zA-Z0-9]{1,100}$/.test(id||'')))].slice(0,4);
  const results=await Promise.allSettled(ids.map(id=>get(id,region))),items=results.flatMap(r=>r.status==='fulfilled'&&r.value?.quote?[r.value.quote]:[]),unverified=results.some(r=>r.status==='rejected'||r.value&&!r.value.quote);
  return {items,sources:[{name:'Epic Games Store',status:unverified?'unavailable':'ok',count:items.length,reason:unverified?'No se ha confirmado un precio regional reciente.':undefined}]};
 });}catch{return {items:[],sources:[{name:'Epic Games Store',status:'unavailable',count:0,reason:'No se ha confirmado un precio regional reciente.'}]};}}
 async function page({region,cursor=null,deals=false,q=''}){
  if(q){const data=await search(region,q);if(data.sources.some(s=>s.status==='unavailable'))throw Object.assign(Error('Epic sin precio reciente confirmado'),{retryAfterMs:300000});return {items:data.items,next:null};}
  const events=await shared('events',()=>json('https://api.egdata.app/offers/events'));
  if(!Array.isArray(events))throw Error('Eventos de Epic no reconocidos');
  const current=events.filter(e=>e.status==='ACTIVE'&&/^\d+$/.test(e.id)&&e.referenceCount>0&&Date.parse(e.updated||e.created)>now()-90*86400000).sort((a,b)=>Date.parse(b.updated||b.created)-Date.parse(a.updated||a.created)).slice(0,3);
  if(!current.length)return {items:[],next:null,limited:true};
  const event=Number(cursor?.event||0),page=Number(cursor?.page||1);if(!current[event])return {items:[],next:null,limited:true};
  return shared('event|'+region+'|'+current[event].id+'|'+page,async()=>{
   if(now()<listAfter)throw Object.assign(Error('Pausa del catálogo Epic'),{retryAfterMs:listAfter-now()});listAfter=now()+13000;
   const data=await json('https://api.egdata.app/offers/events/'+current[event].id+'?'+new URLSearchParams({country:region,limit:'100',page:String(page)}));if(!Array.isArray(data?.elements))throw Error('Catálogo Epic no reconocido');
   const candidates=data.elements.filter(p=>['BASE_GAME','DLC','ADD_ON','EDITION','BUNDLE'].includes(p.offerType)),items=candidates.map(p=>epicQuote(p,p.price,region,now())).filter(Boolean);
   const total=Number(data.total||data.count),more=Number.isFinite(total)&&total>data.elements.length?page*100<total:data.elements.length===100;
   const next=more?{event,page:page+1}:current[event+1]?{event:event+1,page:1}:null;
   return {items:deals?items.filter(q=>q.discount>0):items,next,limited:next===null,unverified:candidates.length-items.length};
  });
 }
 return {search,get,page,close(){snapshots?.close();}};
}
module.exports={epicQuote,createEpicCatalog};
