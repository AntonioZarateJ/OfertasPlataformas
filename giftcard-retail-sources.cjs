const {normalize}=require('./giftcard-sources.cjs');
const model=require('./assets/js/giftcards-model.js');

const hablaxOrigin='https://www.hablax.com';
const hablaxCatalogPath='/es/pais/mexico/tarjeta-regalo';
const xpassOrigin='https://xpass.codes';

function jsonLd(html){
 return [...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
  .flatMap(match=>{try{return [JSON.parse(match[1])];}catch{return [];}});
}

function xpass(html,now){
 const catalog=jsonLd(html).find(data=>data['@type']==='ItemList'&&Array.isArray(data.itemListElement));
 if(!catalog)throw Error('Catálogo XPass no reconocido');
 const rows=[];
 for(const {item} of catalog.itemListElement){
  const quote=item?.offers;
  if(item?.['@type']!=='Product'||quote?.['@type']!=='Offer'||quote.seller?.name!=='XPass'||
     quote.priceCurrency!=='MXN'||quote.availability!=='https://schema.org/InStock'||
     !/^https:\/\/xpass\.codes\/producto\/[a-z0-9-]+$/.test(quote.url)||
     !/^XPASS-[A-Z0-9-]+$/.test(item.sku)||typeof item.name!=='string')continue;
  const details=model.key(item.description);
  if(/cuenta compartida|acceso compartido|solo .*estados unidos|region (?:us|usa)/.test(details))continue;
  let title=item.name;
  if(/\$[\d,.]+/.test(title)){
   const amount=title.match(/\$([\d,.]+)/)[1];
   const explicit=item.description?.match(/\$([\d,.]+)\s+MXN\b/i)?.[1];
   if(amount!==explicit)continue;
   title=title.replace('$'+amount,amount+' MXN');
  }
  if(title.includes('Game Pass')&&!/\bkey\b|c[oó]digo|canje/i.test(item.description||''))continue;
  const directReload=/mediante el id del jugador/i.test(details)&&/Recarga dentro/.test(item.category);
  if(/Recarga dentro/.test(item.category)&&!directReload&&!/c[oó]digo digital/i.test(item.description||''))continue;
  const row=normalize({id:item.sku,title,store:'XPass',price:Number(quote.price),currency:'MXN',
   url:quote.url,image:item.image?.[0],regionName:'México',deliveryMode:directReload?'account':undefined},'MX',now);
  if(row)rows.push(row);
 }
 return rows;
}

function hablaxDirectory(html){
 const entries=[...html.matchAll(/data-search="([^"]+)"[^>]*>\s*<a href="(\/es\/pais\/mexico\/tarjeta-regalo-[a-z0-9-]+)"([^]*?)<\/a>/g)];
 if(!entries.length)throw Error('Catálogo Hablax no reconocido');
 return entries.flatMap(([,rawTitle,path,card])=>{
  const title=model.clean(rawTitle);
  const brand=model.identifyBrand(title);
  if(!brand||!/gift card|gift voucher|e-gift|tarjeta|paysafecard/i.test(title))return [];
  // Direct reloads, other currencies, and distinct service products require their own formats.
  if(/subscription|office|instant top up|premium|\bUSD\b|\b(?:AUD|CAD|CHF|EUR|GBP|HKD|PHP|NZD)\b/i.test(title))return [];
  const image=card?.match(/<img src="(https:\/\/hablax-storage\.tor1\.cdn\.digitaloceanspaces\.com\/[^<>"]+)"/)?.[1];
  return [{title,brand,path,image}];
 });
}

function hablaxOffers(html,entry,now){
 const page=jsonLd(html).find(data=>data['@type']==='Product'&&data.offers?.['@type']==='AggregateOffer');
 if(!page||!/m[eé]xico/i.test(page.name||''))throw Error('Ficha Hablax no reconocida');
 const image=html.match(/<meta[^>]*property="og:image"[^>]*content="(https:\/\/hablax-storage\.[a-z0-9.]+\/[^"<>]+)"/i)?.[1];
 const rows=[];
 for(const [,offer] of html.matchAll(/class="productWrap[^"]*"([\s\S]*?)class="landing_button/g)){
  const amount=offer.match(/itemprop="name">\s*([\d,.]+)\s*MXN\s*</i)?.[1];
  const id=offer.match(/data-service-id="(\d+)"/)?.[1];
  const price=offer.match(/itemprop="price" content="([\d.]+)"/)?.[1];
  const currency=offer.match(/itemprop="priceCurrency" content="(USD|MXN)"/)?.[1];
  if(!amount||!id||!price||!currency||!offer.includes('itemprop="availability" content="https://schema.org/InStock"'))continue;
  const row=normalize({id:id+'-'+amount,title:entry.title+' '+amount+' MXN México',
   store:'Hablax',price:Number(price),currency,url:hablaxOrigin+entry.path,image:entry.image||image,regionName:'México'},'MX',now);
  if(row?.brand===entry.brand&&row.type==='giftcard')rows.push(row);
 }
 return rows;
}

module.exports={hablaxOrigin,hablaxCatalogPath,hablaxDirectory,hablaxOffers,xpass,xpassOrigin};
