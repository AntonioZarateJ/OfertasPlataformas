// Read only the data shipped in EpicDB's public HTML. No scripts are evaluated.
const {productIdentity}=require('./commerce-rules.cjs');
function structured(html){
 const values=[];
 for(const m of html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g))try{values.push(JSON.parse(m[1]));}catch{}
 return values;
}
function publicOfferIds(html,title){
 const wanted=productIdentity(title),ids=[];
 for(const data of structured(html))for(const item of data.itemListElement||[]){
  const match=/^https:\/\/(?:www\.)?epicdb\.org\/offer\/([a-f0-9]{32})$/.exec(item.url||'');
  const name=productIdentity(item.name||'');
  if(match&&wanted&&(name===wanted||name.startsWith(wanted+' ')))ids.push(match[1]);
 }
 return [...new Set(ids)].slice(0,4);
}
function publicPriceRecord(html,id,region,now=Date.now()){
 // Mexico is explicitly mapped to MX2 by the public region selector. Do not
 // infer other countries from a currency or from the page's default US price.
 if(!/^[a-f0-9]{32}$/.test(id)||region!=='MX'||typeof html!=='string'||html.length>6*1024*1024)return null;
 const product=structured(html).find(p=>p['@type']==='Product'&&new RegExp('/offer/'+id+'$').test(p.url||''));
 if(!product)return null;
 const stream=[...html.matchAll(/self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g)].map(m=>{try{const v=JSON.parse(m[1]);return v[0]===1&&typeof v[1]==='string'?v[1]:'';}catch{return '';}}).join('');
 let found=null,budget=40000;
 function visit(v,depth=0){if(!v||typeof v!=='object'||depth>40||--budget<0)return;if(v.offerId===id&&Array.isArray(v.prices))found=v.prices.find(p=>p.region==='MX2');for(const child of Object.values(v))visit(child,depth+1);}
 for(const line of stream.split('\n'))try{visit(JSON.parse(line.slice(line.indexOf(':')+1)));}catch{}
 const p=found,stamp=Date.parse(p?.date),start=Date.parse(p?.promotion?.startDate),end=Date.parse(p?.promotion?.endDate);
 if(!p||p.currency?.code!=='MXN'||p.currency.decimals!==2||!Number.isFinite(stamp)||stamp>now+300000||!Number.isSafeInteger(p.currentPrice)||p.currentPrice<0||!Number.isSafeInteger(p.originalPrice)||p.originalPrice<p.currentPrice)return null;
 const discounted=p.currentPrice<p.originalPrice;
 // A historical low is never a current quote. Discounted records must have an
 // active dated promotion, observed after it started. Undiscounted old records
 // remain unconfirmed rather than being presented as today's regional price.
 if(discounted?!(start<=now&&now<end&&stamp>=start):now-stamp>86400000)return null;
 return {title:product.name,record:{country:'MX',updatedAt:new Date(now).toISOString(),price:{currencyCode:'MXN',originalPrice:p.originalPrice,discountPrice:p.currentPrice}},observedAt:stamp,validUntil:discounted?end:stamp+86400000,sourceUrl:'https://www.epicdb.org/offer/'+id};
}
module.exports={publicPriceRecord,publicOfferIds};
