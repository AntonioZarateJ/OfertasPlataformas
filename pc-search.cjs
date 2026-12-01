const {loadSteamEditions}=require('./steam-editions.cjs');
const {BoundedCache}=require('./bounded-cache.cjs');
const {familyTitle:baseTitle,titleKey}=require('./assets/js/pc-title.js');
function createPCSearch(steamCatalog,fetchImpl){
 const cache=new BoundedCache({maxEntries:80,maxBytes:4*1024*1024}),pending=new Map();
 return async(query,region)=>{
  const id=region+'|'+titleKey(baseTitle(query)),saved=cache.get(id);if(saved?.expires>Date.now())return saved.data;if(pending.has(id))return pending.get(id);
  if(pending.size>=3)throw Error('Búsqueda Steam ocupada');
  const work=(async()=>{
   const result=await steamCatalog(region,baseTitle(query),{cursor:{},onlyDeals:false});
   const familyKey=titleKey(baseTitle(query));
   const items=result.items.filter(p=>titleKey(p.title).includes(familyKey)).slice(0,24).map(p=>({...p}));
   const base=items.find(p=>titleKey(p.title)===familyKey);let coverage='Coincidencias consultadas en Steam.',partial=false;
   if(base){try{const details=await loadSteamEditions(base.id,region,fetchImpl,0,false);for(const item of items)if(details.linkedDlcIds?.includes(item.id)){item.productType='addon';item.requiresBaseGame=true;item.edition='PC · Complemento';}
   for(const quote of details.editions){const index=items.findIndex(p=>p.store===quote.store&&p.id===quote.id);if(index>=0)items[index]=quote;else items.push(quote);}coverage=details.coverage;}catch{partial=true;}}
   const data={items:[...new Map(items.map(p=>[p.store+'|'+p.id,p])).values()],region,checkedAt:Date.now(),coverage,partial};
   cache.set(id,{data,expires:Date.now()+300000});return data;
  })().finally(()=>pending.delete(id));pending.set(id,work);return work;
 };
}
module.exports={baseTitle,createPCSearch};
