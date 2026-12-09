const {test}=require('node:test'),assert=require('node:assert/strict');
const {yuplayLinks,yuplayQuote,driffleCandidates,driffleQuote}=require('../detail-store-offers.cjs');
const {platformFor,regionalQuote}=require('../store-offers.cjs');
const {createPCRetailerOffers}=require('../pc-retailer-offers.cjs');
const {k4gQuotes}=require('../k4g-offers.cjs');
const {createStoreOffers}=require('../store-offers.cjs');
const {compareGame}=require('../console-comparison.cjs');
const {renderProduct}=require('../product-pages.cjs');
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
const platforms={pc:'Steam',xbox:'XBOX One/Series X|S',ps:'PlayStation 5',switch:'Nintendo Switch'};
const k4gRow=(platform,extra={})=>({id:'ID'+platform,title:'Demo Quest Standard Edition '+platforms[platform]+' CD Key',slug:'demo-quest-'+platform,platform:{name:platforms[platform]},region:{name:'Global'},product:{type:{name:'Base product'}},distribution:'Key',unavailableCountries:null,featuredOffer:{id:'offer',price:{EUR:1000},subscriptionPrice:{default:{EUR:100}}},...extra});
test('K4G admite las cuatro plataformas y usa el precio sin membresía, región y distribución',()=>{
 const helpers={platformFor,productType:require('../commerce-rules.cjs').productType,variant:()=> 'base'};
 const rows=k4gQuotes({items:Object.keys(platforms).map(p=>k4gRow(p))},helpers);assert.equal(rows.length,4);
 for(const [i,p]of Object.keys(platforms).entries()){const q=regionalQuote(rows[i],p,'MX',{EUR:1,MXN:20},1);assert.equal(q.price,200);assert.equal(q.sourcePrice.amount,10);assert.equal(q.title,'Demo Quest Standard Edition');assert(q.sourcePrice.excludesMembershipDiscount);}
 for(const extra of [{distribution:'Account'},{featuredOffer:null},{region:{name:'Argentina'}},{unavailableCountries:['MX']}]){const rows=k4gQuotes({items:[k4gRow('xbox',extra)]},helpers);assert(rows.length===0||regionalQuote(rows[0],'xbox','MX',{EUR:1,MXN:20},1)===null);}
 assert.equal(k4gQuotes({items:[k4gRow('pc',{preorderTo:'2099-01-01'})]},helpers).length,0);
});
test('Búsqueda específica, ficha y comparador incorporan K4G en PC, Xbox, PS y Nintendo sin duplicar',async()=>{
 const requests=[];const service=createStoreOffers({sourceKeys:['k4g'],fetchImpl:async url=>{const u=new URL(url);requests.push(u);if(u.hostname==='open.er-api.com')return Response.json({rates:{USD:1,EUR:1,MXN:20}});const query=u.searchParams.get('query'),p=query.endsWith(' Nintendo Switch')?'switch':query.endsWith(' PlayStation')?'ps':query.endsWith(' Xbox')?'xbox':'pc';return Response.json({items:[k4gRow(p)]});}});
 try{for(const p of Object.keys(platforms)){const [a,b]=await Promise.all([service.search(p,'MX','Demo Quest'),service.search(p,'MX','Demo Quest')]);assert.equal(a.items.length,1);assert.deepEqual(a,b);assert.equal(a.items[0].platform,p);const official={id:'official',title:'Demo Quest',store:'Official',kind:'official',platform:p,price:300,currency:'MXN'};const compared=await compareGame(p,'MX','Demo Quest','official','Official',{catalog:async()=>({items:[official,...a.items],sources:a.sources}),variantsLoader:async()=>null,recordPrices:async(_,q)=>q});assert.equal(compared.offers.length,2,p);const html=renderProduct({platform:p,region:'MX',selected:official,offers:compared.offers,path:'/juego/'+p+'/mx/demo',checkedAt:Date.now()});assert.match(html,/K4G/);}
 assert.equal(requests.filter(u=>u.hostname==='k4g.com').length,5);assert.equal(requests.filter(u=>u.hostname==='open.er-api.com').length,1);
 }finally{service.close();}
});
