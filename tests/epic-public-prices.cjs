const {test}=require('node:test'),assert=require('node:assert/strict');
const {publicPriceRecord,publicOfferIds}=require('../epic-public-prices.cjs');
const {createEpicCatalog}=require('../epic-catalog.cjs');
const {createCatalogIndex}=require('../catalog-index.cjs');
const id='5143c451be9b4e1ab9f3a0296d0bf5e7',title='Marvel’s Spider-Man 2',clock=Date.parse('2026-12-13T22:00:00Z');
const row={region:'MX2',currency:{code:'MXN',decimals:2},date:'2026-12-10T16:49:45Z',originalPrice:99900,currentPrice:66933,promotion:{startDate:'2026-12-10T16:00:00Z',endDate:'2027-01-07T16:00:00Z'},lowest:{currentPrice:1}};
function html(p=row,offerId=id){const data=JSON.stringify({offerId,prices:[{...row,region:'US',currency:{code:'USD',decimals:2},currentPrice:4019},p]});return '<script type="application/ld+json">'+JSON.stringify({'@type':'Product',name:title,url:'https://epicdb.org/offer/'+id})+'</script><script>self.__next_f.push('+JSON.stringify([1,'1:'+data+'\n'])+')</script>';}
test('Lee el precio MX2 actual del HTML, sin usar USD ni el mínimo histórico',()=>{
 const result=publicPriceRecord(html(),id,'MX',clock);assert.equal(result.record.price.discountPrice,66933);assert.equal(result.record.price.currencyCode,'MXN');assert.equal(result.observedAt,Date.parse(row.date));
 for(const changed of [{...row,region:'US'},{...row,currency:{code:'USD',decimals:2}},{...row,currentPrice:-1},{...row,promotion:null},{...row,date:'2026-09-18T00:00:00Z'},{...row,promotion:{...row.promotion,endDate:'2026-12-12T00:00:00Z'}}])assert.equal(publicPriceRecord(html(changed),id,'MX',clock),null);
 assert.equal(publicPriceRecord(html(),id,'US',clock),null);assert.equal(publicPriceRecord(html(row,'wrong'),id,'MX',clock),null);
 assert.equal(publicPriceRecord(html(),id,'MX',Date.parse(row.promotion.endDate)),null);
});
test('Descubre ofertas exactas y ediciones desde el buscador público; ignora items y otros juegos',()=>{
 const s='<script type="application/ld+json">'+JSON.stringify({itemListElement:[{name:title,url:'https://epicdb.org/offer/'+id},{name:'Other Quest',url:'https://epicdb.org/offer/'+'b'.repeat(32)},{name:title,url:'https://epicdb.org/item/'+'c'.repeat(32)}]})+'</script>';assert.deepEqual(publicOfferIds(s,title),[id]);
});
test('Sustituye el registro antiguo con HTML público, comparte consultas y no reutiliza promociones vencidas',async()=>{
 let now=clock,calls=0;const svc=createEpicCatalog({now:()=>now,fetchImpl:async url=>{calls++;url=String(url);if(url.includes('store-content'))return Response.json({pages:[{data:{banner:{offerId:id}}}]});if(url.includes('epicdb.org/offer'))return new Response(html());return Response.json(url.includes('/price?')?{country:'MX',updatedAt:'2026-09-18T00:00:00Z',price:{currencyCode:'MXN',originalPrice:99900,discountPrice:99900}}:{id,title,offerType:'BASE_GAME',productSlug:'marvels-spider-man-2'});}});
 try{const [a,b]=await Promise.all([svc.search('MX',title),svc.search('MX',title)]);assert.equal(a.items[0].price,669.33);assert.equal(a.items[0].priceProvider,'EpicDB');assert.equal(a.items[0].sourcePrice.converted,false);assert.deepEqual(a,b);assert.equal(calls,4);now=Date.parse(row.promotion.endDate);assert.equal((await svc.search('MX',title)).items.length,0);}finally{svc.close();}
});
test('SQLite deja de mostrar una rebaja al vencer aunque el siguiente refresco siga pendiente',async()=>{
 let now=clock;const index=createCatalogIndex({file:':memory:',auto:false,now:()=>now,jobsFor:()=>['epic'],loadPage:async()=>({items:[{id,title,store:'Epic Games Store',kind:'official',price:669.33,regular:999,currency:'MXN',discount:33,url:'https://store.epicgames.com/p/marvels-spider-man-2',priceValidUntil:clock+1000}],next:null})});
 try{const query=()=>index.query({platform:'pc',region:'MX',currency:'MXN',deals:true});query();await index.step();assert.equal(query().total,1);now+=1001;assert.equal(query().total,0);}finally{index.close();}
});
test('Una ficha sin slug conocido usa la búsqueda pública y publica lo verificado aunque otra edición falle',async()=>{
 const other='a'.repeat(32),listing='<script type="application/ld+json">'+JSON.stringify({itemListElement:[{name:title,url:'https://epicdb.org/offer/'+id},{name:title+' Deluxe',url:'https://epicdb.org/offer/'+other}]})+'</script>';
 const svc=createEpicCatalog({now:()=>clock,fetchImpl:async input=>{const u=String(input);if(u.includes('store-content'))return new Response('',{status:404});if(u.includes('/search?'))return new Response(listing);if(u.includes('epicdb.org/offer'))return new Response(html());if(u.includes(other))return new Response('',{status:404});return Response.json(u.includes('/price?')?null:{id,title,offerType:'BASE_GAME',productSlug:'marvels-spider-man-2'});}});
 try{const page=await svc.page({region:'MX',q:title,deals:true});assert.equal(page.items[0].price,669.33);assert.equal(page.next,null);}finally{svc.close();}
});
test('La paginación continúa cuando la fuente reduce el tamaño solicitado de 100 a 50',async()=>{
 const svc=createEpicCatalog({now:()=>clock,fetchImpl:async input=>Response.json(String(input).endsWith('/events')?[{id:'24570',status:'ACTIVE',referenceCount:100,updated:new Date(clock).toISOString()}]:{elements:[],count:100,limit:50,page:1})});
 try{assert.deepEqual((await svc.page({region:'MX'})).next,{event:0,page:2});}finally{svc.close();}
});
