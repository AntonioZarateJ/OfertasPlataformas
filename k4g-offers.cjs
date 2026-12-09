const escapeRegExp=value=>String(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function k4gQuotes(data,{platformFor,variant,productType,now=Date.now}){
 if(!Array.isArray(data.items))throw Error('Catálogo K4G no reconocido');
 return data.items.slice(0,100).flatMap(p=>{
  const platform=platformFor(p.platform?.name),offer=p.featuredOffer,raw=offer?.price?.EUR;
  if(!platform||!['Base product','DLC'].includes(p.product?.type?.name)||p.distribution!=='Key'||!offer?.id||raw===null||raw===undefined||!Number.isFinite(raw)||raw<0||!/^[-a-z0-9]+$/i.test(p.id||'')||!/^[-a-z0-9]+$/.test(p.slug||'')||productType({title:p.title})==='account'||p.preorderTo&&Date.parse(p.preorderTo)>now()||p.releasedAt&&Date.parse(p.releasedAt.replace(' ','T')+'Z')>now())return [];
  const region=String(p.region?.name||'').replace(/^XBOX\s+/i,'').trim(),allowedCountries=/^global$|^worldwide$/i.test(region)?['worldwide']:/^mexico$/i.test(region)?['MX']:/^united states$|^usa$/i.test(region)?['US']:/^europe$/i.test(region)?['ES','GB']:/^united kingdom$|^uk$/i.test(region)?['GB']:/^spain$/i.test(region)?['ES']:/^brazil$/i.test(region)?['BR']:/^japan$/i.test(region)?['JP']:/^latam$|^latin america$/i.test(region)?['MX','BR']:[];
  if(!allowedCountries.length||p.unavailableCountries!==null&&p.unavailableCountries!==undefined&&!Array.isArray(p.unavailableCountries))return [];
  const excludedCountries=(p.unavailableCountries||[]).map(c=>typeof c==='string'?c:c.iso2||c.country?.iso2);if(excludedCountries.some(c=>!/^([A-Z]{2})$/.test(c)))return [];
  const title=String(p.title).replace(new RegExp('\\s+'+escapeRegExp(p.platform.name)+'\\s+(?:CD\\s+)?(?:Key|Code)$','i'),'').replace(/\s+(?:CD\s+)?(?:Key|Code)$/i,'').replace(new RegExp('\\s+'+escapeRegExp(region)+'$','i'),'').trim();
  const addon=p.product?.type?.name==='DLC'||productType({title})==='addon'||/episode pass/i.test(title),price=raw/100,retail=p.retailPrice?.EUR;
  return [{id:p.id,title,platform,store:'K4G',kind:'external',partner:true,price,regular:Number.isFinite(retail)&&retail>=raw?retail/100:price,currency:'EUR',url:'https://k4g.com/product/'+p.slug+'-'+p.id,image:/^https:\/\/cdn\.k4g\.com\//.test(p.cover?.url||'')?p.cover.url:'',edition:p.title,productType:addon?'addon':'game',requiresBaseGame:addon,variantType:variant(title,addon),allowedCountries,excludedCountries,membershipDiscountAvailable:!!offer.subscriptionPrice,activation:{service:p.platform.name,regions:[]}}];
 });
}
module.exports={k4gQuotes};
