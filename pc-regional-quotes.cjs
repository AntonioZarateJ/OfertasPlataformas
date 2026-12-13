const {productIdentity}=require('./commerce-rules.cjs');
const storeKey=name=>/^(?:Epic Games|Epic Games Store)$/i.test(name)?'epic':/^Steam$/i.test(name)?'steam':String(name).toLowerCase();
function mergePCQuotes(items){
 const regional=new Set(items.filter(q=>!q.sourcePrice?.regionUnconfirmed&&q.kind==='official'&&Number.isFinite(q.price)).map(q=>storeKey(q.store)+'|'+productIdentity(q.title)));
 const seen=new Set();return items.filter(q=>{const ref=q.gameID||String(q.id).match(/^cheapshark:(\d+):/)?.[1];const key=ref&&q.storeID?'ref|'+ref+'|'+q.storeID:q.store+'|'+q.id;if(seen.has(key)||q.sourcePrice?.regionUnconfirmed&&regional.has(storeKey(q.store)+'|'+productIdentity(q.title)))return false;seen.add(key);return true;});
}
async function regionalizePCReferences(raw,native,convert,selectedStore,region){
 const references=raw.filter(q=>!['steam','epic'].includes(storeKey(q.store)));
 const converted=await convert(references,region),offers=mergePCQuotes([...native,...converted]);
 const selected=offers.find(q=>storeKey(q.store)===storeKey(selectedStore))||{...raw.find(q=>storeKey(q.store)===storeKey(selectedStore)),productType:native[0]?.productType,variantType:native[0]?.variantType,price:null,regular:null,currency:require('./commerce-rules.cjs').currencies[region],unavailable:true,sourcePrice:{regionUnconfirmed:true}};
 return {offers,selected};
}
module.exports={mergePCQuotes,regionalizePCReferences,storeKey};
