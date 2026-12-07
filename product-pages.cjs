const {productPagePath,stores}=require('./assets/js/product-links.js');
const {BoundedCache}=require('./bounded-cache.cjs');
const {currencies}=require('./commerce-rules.cjs');
const {publicFetch}=require('./public-fetch.cjs');
const {purchaseBlocks,loadSteamEditions}=require('./steam-editions.cjs');
const {currencyMarks,amount}=require('./steam-catalog.cjs');
const {steamProductArtwork}=require('./steam-artwork.cjs');
const site=process.env.SITE_URL||'https://salesplataforms.onrender.com';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json=value=>JSON.stringify(value).replace(/</g,'\\u003c');
function renderProduct(data){
 const q=data.selected,money=(value,currency)=>new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(value)+' '+currency;
 const root='/?'+new URLSearchParams({plataforma:data.platform,buscar:q.title,region:data.region});
 const structured={'@context':'https://schema.org','@type':'Product',name:q.title,url:site+data.path,...(q.image?{image:q.image}:{}),offers:data.offers.filter(o=>Number.isFinite(o.price)&&o.price>=0).map(o=>({'@type':'Offer',price:o.price,priceCurrency:o.currency,url:o.url,seller:{'@type':'Organization',name:o.store}}))};
 return `<!doctype html><html lang="es-MX"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(q.title)}: precios y ofertas · RadarPlay</title><meta name="description" content="Compara precios de ${escape(q.title)} para ${escape(data.platform)}. Consulta edición, región e historial disponible en RadarPlay."><link rel="canonical" href="${escape(site+data.path)}"><meta property="og:title" content="${escape(q.title)} · RadarPlay"><meta property="og:type" content="product"><meta property="og:url" content="${escape(site+data.path)}">${q.image?`<meta property="og:image" content="${escape(q.image)}">`:''}<link rel="stylesheet" href="/assets/css/legal.css"><link rel="stylesheet" href="/assets/css/product-page.css"><link rel="stylesheet" href="/assets/css/price-insights.css"><link rel="stylesheet" href="/assets/css/seasonal.css"><link rel="stylesheet" href="/assets/css/page-navigation.css"><script type="application/ld+json">${json(structured)}</script><script type="application/json" id="productData">${json(data)}</script><script src="/assets/js/product-page.js" defer></script><script src="/assets/js/price-insights.js" defer></script><script src="/assets/js/seasonal.js" defer></script><script src="/assets/js/page-navigation.js" defer></script></head><body><header><a class="brand" href="/"><img src="/assets/brand/radarplay.svg" width="40" height="40" alt="">Radar<span>Play</span></a><a href="${escape(root)}">Volver al catálogo</a></header><main><nav class="product-breadcrumb"><a href="/">Inicio</a> / ${escape(data.platform.toUpperCase())} / ${escape(data.region)}</nav><section class="product-hero">${q.image?`<img src="${escape(q.image)}" alt="${escape(q.title)}" width="460" height="260">`:''}<div><span class="product-label">${escape(q.store)} · ${escape(data.region)} · ${escape(q.edition||'Edición consultada')}</span><h1>${escape(q.title)}</h1><strong class="product-main-price">${escape(money(q.price,q.currency))}</strong><p>${data.reference?'Referencia internacional en USD; confirma el precio regional y la activación en la tienda.':'Precio de la edición y región consultadas; confirma el total en la tienda.'}</p><a class="action" href="${escape(q.url)}" target="_blank" rel="noopener noreferrer">Ver esta oferta ↗</a><a class="action secondary" href="${escape(root)}">Ver en el catálogo y guardar</a><button type="button" id="shareProduct">Compartir ficha</button><p role="status" id="shareStatus"></p></div></section>${data.stale?'<p class="product-warning">Mostramos la última consulta guardada; una fuente no pudo actualizarse.</p>':''}<p class="product-checked">Consulta: ${escape(new Date(data.checkedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))}</p><section><h2>Precios de esta edición</h2><div class="product-offers">${data.offers.map(o=>`<article><div><h3>${escape(o.store)}</h3><small>${escape(o.title)} · ${escape(o.edition||'')}</small>${o.coupon?`<p>Cupón <strong>${escape(o.coupon.code)}</strong> · ${escape(o.coupon.conditions)}</p><small>Subtotal con cupón: ${escape(money(o.coupon.subtotal,o.currency))}; cargos adicionales por confirmar.</small>`:''}</div><div><strong>${escape(money(o.price,o.currency))}</strong><a href="${escape(o.url)}" target="_blank" rel="noopener noreferrer">Ir a la tienda ↗</a></div></article>`).join('')}</div></section><section><h2>Historial de precios</h2><div id="productHistory"></div></section>${data.editions?.length?`<section><h2>Otras ediciones</h2><div class="product-variants">${data.editions.filter(o=>o.id!==q.id).slice(0,12).map(o=>`<a href="${escape(productPagePath(o,data.platform,data.region))}">${o.image?`<img src="${escape(o.image)}" alt="" loading="lazy" width="230" height="130">`:''}<strong>${escape(o.title)}</strong><span>${escape(money(o.price,o.currency))}</span></a>`).join('')}</div></section>`:''}<p class="product-footnote">Cada oferta conserva su edición, tienda y moneda. Los cupones no incluyen cargos desconocidos del medio de pago.</p></main><footer><a href="/como-comparamos">Cómo comparamos</a><a href="/privacidad">Privacidad</a><a href="/eliminar-datos">Eliminar mis datos</a></footer></body></html>`;
}
async function steamQuote(id,region,fetchImpl){
 if(/^\d{1,12}$/.test(id)){const data=await loadSteamEditions(id,region,fetchImpl,0,false);return data.editions.find(q=>q.id===id)||null;}
 const match=/^(bundle|sub):(\d+)$/.exec(id);if(!match)return null;
 const url='https://store.steampowered.com/'+match[1]+'/'+match[2]+'/';
 const response=await fetchImpl(url+'?cc='+region.toLowerCase()+'&l=spanish',{signal:AbortSignal.timeout(5000)});if(!response.ok)return null;const html=await response.text();
 const plain=value=>String(value||'').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/\s+/g,' ').trim();
 for(const block of purchaseBlocks(html)){
  const own=match[1]==='bundle'?new RegExp('(?:data-ds-bundleid="|addBundleToCart\\(\\s*|/bundle/)'+match[2]+'(?:["/),\\s])'):new RegExp('(?:name="subid"\\s+value="|/sub/)'+match[2]+'(?:["/])');
  if(!own.test(block))continue;
  const visible=plain(block.match(/class="discount_final_price"[^>]*>([^<]+)</)?.[1]||block.match(/class="game_purchase_price[^"\n]*"[^>]*>([^<]+)</)?.[1]);
  if(!currencyMarks[region].test(visible))continue;
  const price=amount(visible,region),title=plain(block.match(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/i)?.[1]).replace(/^(comprar|buy)\s+/i,'').replace(/\s+LOTE\s*\(\?\)/g,'');
  if(!title||!Number.isFinite(price)||price<0)continue;
  return {id,title,price,currency:currencies[region],store:'Steam',kind:'official',image:steamProductArtwork(html,id)[0]||'',variantType:match[1]==='bundle'?'bundle':'edition',edition:match[1]==='bundle'?'PC · Paquete de Steam':'PC · Edición de Steam',url};
 }
 return null;
}
function createProductPages({compare,pcSearch,cheapshark,storeNames=async()=>({}),partnerSearch=async()=>({items:[]}),fetchImpl=publicFetch,observe=async offers=>offers}){
 const saved=new BoundedCache({maxEntries:400,maxBytes:5*1024*1024}),pending=new Map(),known=new Map();
 function remember(data){for(const q of data.items||[]){const path=productPagePath(q,data.platform,data.region);if(path)known.set(path,{q,platform:data.platform,region:data.region,checkedAt:data.checkedAt||Date.now()});}while(known.size>1000)known.delete(known.keys().next().value);}
 async function load(pathname){
  const parts=pathname.split('/').filter(Boolean);if(parts.length!==6||parts[0]!=='juego')return null;
  const [,platform,rawRegion,source,rawId,slug]=parts,region=rawRegion.toUpperCase();let id;try{id=decodeURIComponent(rawId);}catch{return null;}
  if(!['pc','xbox','ps','switch'].includes(platform)||!currencies[region]||id.length>240||!id||/[\u0000-\u001f/\\]/.test(id)||!/^[a-z0-9-]{1,150}$/.test(slug)||!/^[a-z0-9-]{1,100}$/.test(source))return null;
  const hit=saved.get(pathname);if(hit?.expires>Date.now())return hit.data;if(pending.has(pathname))return pending.get(pathname);if(pending.size>=3){if(hit&&Date.now()-hit.data.checkedAt<6*3600000)return {...hit.data,stale:true};throw Error('Fichas ocupadas');}
  const work=(async()=>{
   const remembered=known.get(pathname),title=remembered?.q.title||slug.replace(/-/g,' ');let data;
   if(platform==='pc'&&source.startsWith('cheapshark-')&&/^\d{1,12}$/.test(id)&&/^cheapshark-\d{1,5}$/.test(source)){
    const raw=await cheapshark(id);if(!raw?.info?.title||!Array.isArray(raw.deals))return null;const storeId=source.slice(11),names=await storeNames();
    const offers=raw.deals.filter(o=>Number.isFinite(Number(o.price))&&Number(o.price)>=0).map(o=>({id,store:names[o.storeID]||({'1':'Steam','7':'GOG','25':'Epic Games Store'}[o.storeID])||'Tienda '+o.storeID,storeID:o.storeID,gameID:id,title:raw.info.title,image:raw.info.thumb||'',price:Number(o.price),currency:'USD',url:'https://www.cheapshark.com/redirect?dealID='+encodeURIComponent(o.dealID),edition:'PC · referencia internacional'}));
    const selected=offers.find(o=>String(o.storeID)===storeId);if(!selected)return null;data={selected,offers,editions:[],reference:true};
   }else if(platform==='pc'&&source==='steam'&&/^\d{1,12}$|^(?:sub|bundle):\d+$/.test(id)){
    let raw;try{raw=await pcSearch(title,region);}catch{raw={items:[]};}const selected=raw.items.find(o=>String(o.id)===id&&o.store==='Steam')||await steamQuote(id,region,fetchImpl);if(!selected)return null;data={selected,offers:[selected],editions:raw.items.filter(o=>o.productType!=='addon')};
   }else if(source.startsWith('partner-')){
    const raw=await partnerSearch(platform,region,title),selected=raw.items.find(q=>String(q.id)===id&&productPagePath(q,platform,region).split('/')[4]===source);if(!selected)return null;data={selected,offers:[selected],editions:[]};
   }else{
    const store=Object.keys(stores).find(name=>stores[name]===source)||remembered?.q.store;if(!store)return null;
    const raw=await compare(platform,region,title,id,store);const selected=raw.offers.find(o=>String(o.id)===id&&o.store===store);if(!selected)return null;data={selected,offers:raw.offers,editions:raw.editions};
   }
   if(platform==='pc'){data.offers=await observe(data.offers,region,data.reference?'cheapshark':'native');data.selected=data.offers.find(q=>q.id===data.selected.id&&q.store===data.selected.store)||data.selected;}
   data={...data,platform,region,checkedAt:Date.now()};data.path=productPagePath(data.selected,platform,region);saved.set(pathname,{data,expires:Date.now()+300000});known.set(data.path,{q:data.selected,platform,region,checkedAt:data.checkedAt});while(known.size>1000)known.delete(known.keys().next().value);return data;
  })().catch(error=>{if(hit&&Date.now()-hit.data.checkedAt<6*3600000)return {...hit.data,stale:true};throw error;}).finally(()=>pending.delete(pathname));pending.set(pathname,work);return work;
 }
 return {load,remember,paths:()=>[...known.keys()],render:renderProduct};
}
module.exports={createProductPages,renderProduct,steamQuote};
