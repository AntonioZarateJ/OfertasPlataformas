const {publicFetch}=require('./public-fetch.cjs');
const locales = { MX:'es-MX', US:'en-US', ES:'es-ES', GB:'en-GB', BR:'pt-BR', JP:'ja-JP' };
const currencies = { MX:'MXN', US:'USD', ES:'EUR', GB:'GBP', BR:'BRL', JP:'JPY' };
function embedded(html, marker) {
 const start=html.indexOf(marker); if(start<0)throw Error('Formato de tienda no reconocido');
 const text=html.slice(start+marker.length); const first=text.indexOf('{');
 let depth=0,quoted=false,escaped=false;
 for(let i=first;i<text.length;i++){const c=text[i];if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;}else if(c==='"')quoted=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0)return JSON.parse(text.slice(first,i+1));}
 throw Error('Datos incompletos');
}
async function get(url,json=false,headers={}) {
 const r=await publicFetch(url,{headers:{'User-Agent':'SteamPulsePro/1.0 (regional price comparison)',...headers},signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('HTTP '+r.status);return json?r.json():r.text();
}
function walk(o,visit){if(!o||typeof o!=='object')return;visit(o);Object.values(o).forEach(v=>walk(v,visit));}
function xboxData(state,region,{includeAddOns=false}={}){
 const products=state.core2?.products?.productSummaries;if(!products)throw Error('Catálogo no disponible');
 return Object.values(products).flatMap(p=>{
  const addOn=['GameConsumable','GameDurable','GameAddon'].includes(p.productKind)||p.productFamily==='Games'&&['Durable','Consumable'].includes(p.productKind);
  if(!p.availableOn?.some(x=>/XboxOne|XboxSeries/i.test(x))||(p.productKind!=='Game'&&!(includeAddOns&&addOn)))return [];
  const q=p.specificPrices?.purchaseable?.filter(x=>x.currency===currencies[region]&&x.eligibilityInfo?.eligibility==='None'&&Number.isFinite(x.listPrice)).sort((a,b)=>a.listPrice-b.listPrice)[0];if(!q)return [];
  const artwork=[...new Set([p.images?.boxArt?.url,p.images?.poster?.url,p.images?.superHeroArt?.url,p.images?.featurePromotionalSquareArt?.url].filter(url=>typeof url==='string'&&url.startsWith('https://')))];
  return [{id:p.productId,title:p.title,price:q.listPrice,regular:q.msrp,currency:q.currency,discount:q.discountPercentage||0,image:artwork[0]||'',imageAlternatives:artwork.slice(1),url:`https://www.xbox.com/${locales[region]}/games/store/game/${p.productId}`,rating:Number.isFinite(p.averageRating)?p.averageRating:null,ratingCount:p.ratingCount||0,edition:p.availableOn.join(' / ')+(addOn?' · Complemento':''),productType:addOn?'addon':'game',requiresBaseGame:addOn,store:'Xbox Store',kind:'official'}];
 });
}
function nintendoData(data,region){const found=new Map();walk(data,p=>{if(!p.name||!p.urlKey||p.prices?.currency!==currencies[region])return;const platform=typeof p.platform==='string'?p.platform:p.platform?.label;if(!/Nintendo Switch/.test(platform||''))return;const q=p.prices;if(!Number.isFinite(q.finalPrice))return;found.set(p.nsuid||p.urlKey,{id:p.nsuid||p.urlKey,title:p.name,price:q.finalPrice,regular:q.regularPrice,currency:q.currency,discount:q.percentOff||0,image:p.productImageSquare?.url||(p.productImage?.publicId?'https://assets.nintendo.com/image/upload/q_auto/f_auto/'+p.productImage.publicId:''),url:`https://www.nintendo.com/${locales[region].toLowerCase()}/store/products/${p.urlKey}/`,edition:platform,store:'Nintendo eShop',kind:'official'});});if(!found.size)throw Error('No se encontraron precios regionales');return [...found.values()];}
function money(text,region){const parts=new Intl.NumberFormat(locales[region]).formatToParts(1234.5);const group=parts.find(p=>p.type==='group')?.value,decimal=parts.find(p=>p.type==='decimal')?.value;let s=String(text||'');if(group)s=s.split(group).join('');if(decimal)s=s.replace(decimal,'.');s=s.replace(/[^0-9.]/g,'');return s?Number(s):NaN;}
function nintendoSearchItems(hits,region,{includeAddOns=false}={}){
 return hits.flatMap(p=>{
  const details=p.eshopDetails,type=details?.productType;
  const preorder=details?.isPreorderable===true;
  if((details?.isPurchasable===false||p.isSalableQty===false)&&!preorder)return [];
  // ROM Bundle incluye juegos y ediciones completas; Individual es contenido extra.
  const addOn=['ADD_ON_CONTENT','DLC','ADD_ON'].includes(type)||!type&&/^Individual$/i.test(p.dlcType||'');
  if(type&&!['TITLE','BUNDLE'].includes(type)&&!(includeAddOns&&addOn))return [];
  if(!type&&p.dlcType&&!/^ROM Bundle$/i.test(p.dlcType)&&!(includeAddOns&&addOn))return [];
  if(!/^Nintendo Switch(?: 2)?$/.test(p.platform||'')||details?.currency!==currencies[region]||!Number.isFinite(p.price?.finalPrice)||p.price.finalPrice<0)return [];
  let url;try{url=new URL(p.url,'https://www.nintendo.com');if(url.protocol!=='https:'||url.hostname!=='www.nintendo.com')return [];}catch{return [];}
  const bundle=type==='BUNDLE'||/^ROM Bundle$/i.test(p.dlcType||'');
  const square=typeof p.productImageSquare==='string'?p.productImageSquare:p.productImageSquare?.url;
  return [{id:p.objectID||p.urlKey,title:p.title,price:p.price.finalPrice,regular:p.price.regPrice,currency:details.currency,discount:p.price.percentOff||0,
   image:square||'https://assets.nintendo.com/image/upload/q_auto/f_auto/'+p.productImage,url:url.href,edition:p.platform+(addOn?' · Complemento':bundle?' · Paquete de juego':''),productType:addOn?'addon':'game',requiresBaseGame:addOn,store:'Nintendo eShop',kind:'official'}];
 });
}
function playstationArtwork(product) {
 const priorities={MASTER:0,PACKSHOT:1,GAMEHUB_COVER_ART:2,PORTRAIT_BANNER:3,HERO:5,BACKGROUND_ART:10,SCREENSHOT:20,LOGO:30,ICON:30};
 const media=[...(Array.isArray(product.media)?product.media:[]),...(Array.isArray(product.images)?product.images:[])];
 const validURL=value=>{
  if(typeof value!=='string'||value.length>4096)return '';
  try{const url=new URL(value);return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password&&!/\.(mp4|webm)(?:[?#]|$)/i.test(url.href)?url.href:'';}catch{return '';}
 };
 const images=media.filter(item=>item&&(!item.type||String(item.type).toUpperCase()==='IMAGE'))
  .map(item=>({url:validURL(item.url||item.src),priority:priorities[String(item.role||'').toUpperCase()]??6}))
  .filter(item=>item.url).sort((a,b)=>a.priority-b.priority).map(item=>item.url);
 images.push(validURL(typeof product.image==='string'?product.image:product.image?.url),validURL(product.boxArt?.url),validURL(product.imageUrl),validURL(product.thumbnail?.url));
 return [...new Set(images.filter(Boolean))].slice(0,8);
}
function playstationData(data,region,{includeAddOns=false}={}){
 const products=data.data?.categoryStrandRetrieve?.products;
 if(!Array.isArray(products))throw Error('Catálogo no disponible');
 return products.flatMap(p=>{
  const classification=p.storeDisplayClassification;
  const addOn=['ADD_ON','ADD_ON_CONTENT','TRACK','CHARACTER','COSTUME','ITEM','LEVEL','MAP','SEASON_PASS','EXPANSION','VIRTUAL_CURRENCY'].includes(classification);
  if(!p.price||p.price.isTiedToSubscription||p.price.isExclusive||['AVATAR','THEME','SERVICE','SUBSCRIPTION'].includes(classification)||addOn&&!includeAddOns)return [];
  const price=p.price.isFree?0:money(p.price.discountedPrice,region),regular=money(p.price.basePrice,region);
  if(!Number.isFinite(price))return [];
  const images=playstationArtwork(p);
  const stars=p.starRating;
  return [{id:p.id,title:p.name,price,regular,currency:currencies[region],discount:regular>price?Math.round((1-price/regular)*100):0,image:images[0]||'',imageAlternatives:images.slice(1),url:`https://store.playstation.com/${locales[region].toLowerCase()}/${p.isConcept?'concept':'product'}/${p.id}`,edition:[p.platforms?.join(' / '),p.localizedStoreDisplayClassification||classification].filter(Boolean).join(' · '),store:'PlayStation Store',kind:'official',
   productType:addOn?'addon':'game',requiresBaseGame:addOn,rating:Number.isFinite(stars?.averageRating)?stars.averageRating:null,ratingCount:stars?.totalRatingsCount||0,
   ratingDistribution:(stars?.ratingsDistribution||[]).filter(row=>Number.isInteger(row.rating)&&row.rating>=1&&row.rating<=5&&Number.isFinite(row.percentageRaw)&&row.percentageRaw>=0&&row.percentageRaw<=100).map(row=>({stars:row.rating,percent:row.percentageRaw}))}];
 });
}
function enebaData(data,platform,region){return Object.values(data).flatMap(p=>{
 if(p.__typename!=='Product'||p.type?.value!=='GAME')return [];
 if(platform==='xbox' && /\(PC\)|Windows/i.test(p.name||'') && !/Xbox One|Xbox Series/i.test(p.name||''))return [];
 const drm=p.drm?.name||'';if(!({xbox:/xbox/i,ps:/playstation|psn/i,switch:/nintendo/i}[platform]).test(drm))return [];
 const codes={MX:['mexico','latam','global'],US:['united-states','north-america','global'],ES:['europe','spain','global'],GB:['united-kingdom','europe','global'],BR:['brazil','latam','global'],JP:['japan','global']}[region];if(!p.regions?.some(r=>codes.includes(r.code)))return [];
 const a=data[p.cheapestAuction?.__ref];if(!a?.isInStock||!a.isAddableToCart)return [];
 const q=a[`price({"currency":"${currencies[region]}"})`];if(!q||!Number.isFinite(q.amount))return [];
 const regular=a[`msrp({"currency":"${currencies[region]}"})`];
 const activation={service:drm,regions:p.regions.map(r=>r.name).filter(name=>typeof name==='string').slice(0,12)};
 return [{id:p.slug,title:p.name,price:q.amount/100,regular:regular?.amount/100||null,currency:q.currency,discount:regular?.amount>q.amount?Math.round((1-q.amount/regular.amount)*100):0,image:p['cover({"width":300})']?.src,url:'https://www.eneba.com/'+p.slug,edition:drm+' · '+activation.regions.join(', '),store:'Eneba',kind:'external',seller:a.merchant?.displayname,activation}];
});}
async function consoleCatalog(...args){ return require('./console-paged.cjs').catalog(...args); }
module.exports={consoleCatalog,xboxData,nintendoData,nintendoSearchItems,playstationData,enebaData,embedded};
