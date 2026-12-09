const {test}=require('node:test'),assert=require('node:assert/strict');
const {yuplayLinks,yuplayQuote,driffleCandidates,driffleQuote}=require('../detail-store-offers.cjs');
const {platformFor,regionalQuote}=require('../store-offers.cjs');
const {createPCRetailerOffers}=require('../pc-retailer-offers.cjs');
const jsonLD=data=>'<script type="application/ld+json">'+JSON.stringify(data)+'</script>';
test('YUPLAY exige stock, precio vigente, plataforma y países explícitos',()=>{
 const url='https://www.yuplay.com/product/demo-quest/',product={'@type':'Product',name:'Demo Quest',sku:'123',offers:{url,price:'5',priceCurrency:'USD',availability:'https://schema.org/InStock',priceValidUntil:'2027-01-01'}};
 const page=p=>jsonLD(p)+'Available Platform:</span><a title="Steam">Steam</a><div class="product-valid-countries">Can be activated in: Mexico, United States</div>';
 const q=yuplayQuote(page(product),url,platformFor,()=> 'base',Date.UTC(2026,11,9));assert.equal(q.price,5);assert.deepEqual(q.allowedCountries,['MX','US']);assert.equal(regionalQuote(q,'pc','MX',{USD:1,MXN:20},1).price,100);assert.equal(regionalQuote(q,'pc','ES',{USD:1,EUR:1},1),null);
 for(const offers of [{...product.offers,availability:'https://schema.org/OutOfStock'},{...product.offers,priceValidUntil:'2026-01-01'},{...product.offers,price:null}])assert.equal(yuplayQuote(page({...product,offers}),url,platformFor,()=> 'base',Date.UTC(2026,11,9)),null);
 assert.equal(yuplayQuote(jsonLD(product),url,platformFor,()=> 'base'),null);
 assert.equal(yuplayLinks('<article class="catalog-item"><a href="/product/demo-quest/"><h2>Demo Quest</h2></a></article><article class="catalog-item"><a href="/product/demo-deluxe/"><h2>Demo Quest Deluxe</h2></a></article>','Demo Quest').length,1);
});
test('Driffle separa precio normal de membresía y filtra la plataforma antes del límite',()=>{
 const product={productId:42,productSku:'sku42',name:'Demo Quest (Global) (Xbox Live) - Digital Key',platform:'Xbox Live',regions:[{name:'Global'}],worksIn:{allowedCountries:['MX','US']},offers:[{}]};
 const schema={'@type':'Product',productID:'sku42',offers:{offers:[{availability:'https://schema.org/InStock',priceSpecification:[{'@type':'UnitPriceSpecification',price:99,priceCurrency:'MXN'},{'@type':'UnitPriceSpecification',price:1,priceCurrency:'MXN',priceType:'https://schema.org/SubscriptionPrice'}]}]}};
 const page=(p=product,s=schema)=>'<script id="__NEXT_DATA__" type="application/json">'+JSON.stringify({props:{pageProps:{product:{data:p}}}})+'</script>'+jsonLD(s);
 const q=driffleQuote(page(),'https://driffle.com/demo',platformFor,()=> 'base');assert.equal(q.price,99);assert.equal(q.currency,'MXN');assert.equal(q.title,'Demo Quest');assert.equal(q.platform,'xbox');assert.equal(regionalQuote(q,'xbox','ES',null,1),null);assert.equal(regionalQuote(q,'xbox','MX',null,1).sourcePrice.converted,false);
 assert.equal(driffleQuote(page({...product,worksIn:{}}),'https://driffle.com/demo',platformFor,()=> 'base'),null);
 const items=Array.from({length:6},(_,i)=>({slug:'demo-'+i,title:'Demo Quest',platform:i===5?'Xbox Live':'Steam',regionName:'Global'}));assert.deepEqual(driffleCandidates({data:items},'MX',platformFor,'xbox').map(q=>q.url),['https://driffle.com/demo-5']);
});
test('El catálogo PC incorpora todas las tiendas con oferta y comparte consultas sin inventar región',async()=>{
 let searches=0,details=0,conversions=0;
 const retailer=createPCRetailerOffers({fetchPrices:async()=>{searches++;return Response.json([{gameID:'1',external:'Demo Quest'},{gameID:'2',external:'Demo Quest Deluxe Edition'}]);},storeNames:async()=>({'1':'Steam','2':'Gamesplanet','3':'GameBillet','4':'Fanatical','5':'GreenManGaming','6':'GOG'}),details:async id=>{details++;assert.equal(id,'1');return {info:{title:'Demo Quest'},deals:Array.from({length:7},(_,i)=>({storeID:String(i+1),price:'5',retailPrice:'10',dealID:'offer-'+i}))};},convert:async quotes=>{conversions++;return quotes.map(q=>({...q,sourcePrice:{regionUnconfirmed:!q.activation.confirmedCountry}}));}});
 const [a,b]=await Promise.all([retailer('MX','Demo Quest'),retailer('MX','Demo Quest PC Steam Key')]);assert.equal(searches,1);assert.equal(details,1);assert.equal(conversions,1);assert.equal(a.items.length,5);assert.deepEqual(a,b);assert(a.items.every(q=>q.sourcePrice.regionUnconfirmed&&q.store!=='Steam'));assert(a.items.some(q=>q.store==='GameBillet'));assert.equal((await retailer('MX','Demo Quest')).items.length,5);assert.equal(searches,1);
});
