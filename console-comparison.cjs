const {createHistory,recordHistory}=require('./price-history.cjs');
const { consoleCatalog }=require('./console-sources.cjs');
const {loadNintendoVariants}=require('./nintendo-variants.cjs');
const {loadPlaystationVariants}=require('./playstation-variants.cjs');
const {loadXboxVariants}=require('./xbox-variants.cjs');
const {compatibleOffer,activation}=require('./commerce-rules.cjs');
const registry=new Map();
function rememberCatalog(data){
 for(const item of data.items||[]) registry.set([data.platform,data.region,item.store,item.id].join('|'),{...item,checkedAt:data.checkedAt});
 while(registry.size>5000)registry.delete(registry.keys().next().value);
}
function signature(title){
 return String(title).normalize('NFD').replace(/[\u0300-\u036f™®]/g,'').toLowerCase()
 .replace(/xbox\s*(series\s*x\s*[|/]?\s*s|one|live|x\s*[|/]\s*s)?|playstation\s*[345]?|ps[345]|psn|nintendo\s*switch\s*2?|steam|pc|windows|global|latam|mexico|europe|united states|united kingdom|key|codigo|clave/gi,' ')
 .replace(/[^a-z0-9]+/g,' ').replace(/\bstandard edition\b/g,' ').replace(/\s+/g,' ').trim();
}
async function compareGame(platform,region,title,id,store,{catalog=consoleCatalog,variantsLoader=(item,region)=>platform==='ps'?loadPlaystationVariants(item,region):platform==='xbox'?loadXboxVariants(item,region):loadNintendoVariants(item,region),recordPrices=recordHistory,source='all'}={}){
 const remembered=registry.get([platform,region,store,id].join('|'));
 const selected=source==='all'||remembered?.kind==='official'?remembered:undefined;
 const canonical=signature(title);
 const familyTitle=canonical.replace(/\b(ultimate|deluxe|gold|goty|complete|definitive|definitiva|edicion|edition|standard|coleccion|collection)\b/g,' ').replace(/\s+/g,' ').trim();
 const variantRequest=selected?.kind==='official'?variantsLoader(selected,region).catch(()=>null):null;
 const result=await catalog(platform,region,familyTitle||canonical,{source,onlyDeals:false});
 const candidates=[...result.items];
 if(selected&&Date.now()-selected.checkedAt<60000&&!candidates.some(q=>q.id===selected.id&&q.store===selected.store))candidates.push(selected);
let variants=variantRequest?await variantRequest:null;
 const chosen=selected||candidates.find(q=>String(q.id)===String(id)&&q.store===store);
 if(!variantRequest){
  const official=chosen?.kind==='official'?chosen:candidates.find(q=>q.kind==='official'&&signature(q.title)===canonical);
  if(official)variants=await variantsLoader(official,region).catch(()=>null);
 }
 if(variants)candidates.unshift(...variants.map(quote=>{
  const known=candidates.find(q=>q.id===quote.id&&q.store===quote.store);
  const merged={...known,...quote,image:quote.image||known?.image||'',imageAlternatives:[...new Set([...(quote.imageAlternatives||[]),known?.image,...(known?.imageAlternatives||[])].filter(image=>image&&image!==quote.image))].slice(0,8)};
  return chosen?.productType==='addon'&&quote.id===chosen.id?{...merged,productType:'addon',requiresBaseGame:true}:merged;
 }));
 const seen=new Set();
 const valid=candidates.filter(q=>{
  const key=q.store+'|'+q.id;
  if(seen.has(key)||(source==='official'&&q.kind!=='official')||!Number.isFinite(q.price)||q.price<0||/random|try to get|account|cuenta/i.test(q.title))return false;
  seen.add(key);return true;
 });

 const hardware=edition=>/switch[ _]*2/i.test(edition||'')?'switch2':/switch/i.test(edition||'')?'switch':null;
 const selectedHardware=platform==='switch'?hardware(chosen?.edition):null;
 const exact=valid.filter(q=>(String(q.id)===String(id)&&q.store===store||signature(q.title)===canonical) &&
  (chosen?.productType!=='addon'||q.productType==='addon') && (!selectedHardware || hardware(q.edition)===selectedHardware)&&compatibleOffer(q,chosen||{title}, {platform,region}));
 const family=familyTitle||canonical;
 const editionSuffix=/^(?:(?:coleccion|collection|edicion|edition|deluxe|ultimate|gold|goty|complete|definitive|definitiva|standard|digital|bundle|pack)\s*)+$/;
 const sameFamily=q=>{const s=signature(q.title);return s===family || s.startsWith(family+' ')&&editionSuffix.test(s.slice(family.length+1));};
 const linked=q=>(variants||[]).some(v=>v.id===q.id&&v.store===q.store);
 const otherEditions=valid.filter(q=>!exact.includes(q)&&(sameFamily(q)||linked(q))).slice(0,20);
 const editions=valid.filter(q=>q.kind==='official'&&q.productType!=='addon'&&(sameFamily(q)||linked(q))).map(q=>({...q,selected:exact.some(e=>e.id===q.id&&e.store===q.store),variantType:q.variantType||(signature(q.title)===family?'base':'edition')}));
 exact.sort((a,b)=>(a.kind==='official'?0:1)-(b.kind==='official'?0:1)||a.price-b.price);
 const offers=(await recordPrices([platform,region,canonical].join('|'),exact)).map(q=>({...q,activationStatus:activation(q,region)}));
 const addOns=await recordPrices([platform,region].join('|'),variants?.addOns?.length?variants.addOns:valid.filter(q=>q.kind==='official'&&q.productType==='addon'&&signature(q.title).startsWith(family+' ')));
 const rated=offers.find(q=>q.kind==='official'&&Number.isFinite(q.rating)&&q.ratingCount>0);
 const rating=variants?.rating ? {average:variants.rating.averageRating,count:variants.rating.totalRatingsCount,distribution:variants.rating.ratingsDistribution?.map(row=>({stars:row.rating,percent:row.percentageRaw}))||[]} :
  rated?{average:rated.rating,count:rated.ratingCount,distribution:rated.ratingDistribution||[]}:null;
 return {title,platform,region,checkedAt:Date.now(),offers,otherEditions,editions,addOns,rating,editionsStatus:['switch','ps','xbox'].includes(platform)?(variants?'ok':'unavailable'):'catalog',sources:result.sources,coverage:source==='official'?'Consultamos la tienda oficial.':'Comparamos las tiendas conectadas que respondieron, conservando edición, plataforma y región. Las tiendas sin integración de precios aparecen solo como búsquedas externas.',searchLinks:source==='official'?[]:[
  {name:'G2A',url:'https://www.g2a.com/search?query='+encodeURIComponent(title+' '+({xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'}[platform]))},
  {name:'Eneba',url:'https://www.eneba.com/store/all?text='+encodeURIComponent(title+' '+({xbox:'Xbox',ps:'PSN',switch:'Nintendo Switch'}[platform]))},
  {name:'Kinguin',url:'https://www.kinguin.net/listing?phrase='+encodeURIComponent(title+' '+platform)},
  {name:'Instant Gaming',url:'https://www.instant-gaming.com/es/busquedas/?query='+encodeURIComponent(title+' '+platform)}]};
}
module.exports={rememberCatalog,signature,createHistory,compareGame};
