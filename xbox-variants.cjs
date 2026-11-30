const {publicFetch}=require('./public-fetch.cjs');
const {embedded,xboxData}=require('./console-sources.cjs');
const {BoundedCache}=require('./bounded-cache.cjs');
const locales={MX:'es-MX',US:'en-US',ES:'es-ES',GB:'en-GB',BR:'pt-BR',JP:'ja-JP'};
const cache=new BoundedCache({maxEntries:80,maxBytes:3*1024*1024});
const pending=new Map();

function xboxVariants(html,region,selectedId) {
    const state=embedded(html,'window.__PRELOADED_STATE__ =');
    const products=state.core2?.products?.productSummaries;
    if(!products?.[selectedId])throw Error('Ediciones no disponibles');
    const channels=state.core2?.channels?.channelData||{};
    const ids=prefix=>(channels[prefix+'_'+selectedId]?.data?.products||[]).map(row=>row.productId);
    const editionsIds=new Set([selectedId,...ids('COMPAREEDITIONS'),...ids('INTHESEBUNDLES'),...(products[selectedId].editions||[]).filter(id=>typeof id==='string')]);
    const addOnIds=new Set(ids('PRODUCTADDONS'));
    const all=xboxData(state,region,{includeAddOns:true});
    const editions=all.filter(quote=>editionsIds.has(quote.id)&&quote.productType!=='addon')
        .map(quote=>({...quote,variantGroup:selectedId,variantType:quote.id===selectedId?'base':'edition'}));
    editions.addOns=all.filter(quote=>addOnIds.has(quote.id)).map(quote=>({...quote,productType:'addon',requiresBaseGame:true}));
    const product=products[selectedId];
    if(Number.isFinite(product.averageRating)&&product.ratingCount>0)editions.rating={
        averageRating:product.averageRating,totalRatingsCount:product.ratingCount
    };
    return editions;
}

async function loadXboxVariants(item,region,fetchImpl=publicFetch) {
    const url=new URL(item.url);
    if(url.origin!=='https://www.xbox.com'||!url.pathname.startsWith('/'+locales[region]+'/games/store/')||!/^[A-Z0-9]{12}$/i.test(item.id))throw Error('Ficha inválida');
    const key=region+'|'+item.id;
    const saved=cache.get(key);
    if(saved?.expires>Date.now())return saved.items;
    if(!pending.has(key))pending.set(key,(async()=>{
        const response=await fetchImpl(url.href,{signal:AbortSignal.timeout(6500)});
        if(!response.ok)throw Error('Ficha no disponible');
        const items=xboxVariants(await response.text(),region,item.id);
        cache.set(key,{items,expires:Date.now()+60000});
        return items;
    })().finally(()=>pending.delete(key)));
    return pending.get(key);
}

module.exports={xboxVariants,loadXboxVariants};
