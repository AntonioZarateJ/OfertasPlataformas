const {test}=require('node:test'),assert=require('node:assert/strict');
const {steamActivity,createShowcaseFeatured}=require('../showcase-featured.cjs');
const {select,art}=require('../assets/js/showcase-selection.js');
const row=(id,title,players,free=false)=>'<tr><td>'+id+'</td><td><a href="https://store.steampowered.com/app/'+id+'/game/"><img src="https://example.test/game.jpg"><div>'+title+'</div></a></td><td>'+(free?'Free To Play':'$10')+'</td><td>'+players+'</td><td>500</td></tr>';
test('Actividad Steam usa jugadores del cuadro oficial; los precios se consultan en su región y se comparte la carga',async()=>{
 const html='<table>'+row(1,'Popular',250)+row(2,'Gratis',1000,true)+row(3,'Software',500)+'</table>';assert.equal(steamActivity(html)[0].players,250);let calls=0;
 const service=createShowcaseFeatured({consoleCatalog:async()=>{throw Error('No hay consolas en PC');},fetchImpl:async url=>{calls++;if(String(url).includes('/charts/'))return new Response(html);const u=new URL(url),id=u.searchParams.get('appids');assert.equal(u.searchParams.get('cc'),'mx');return Response.json({[id]:{success:true,data:{type:id==='3'?'software':'game',name:id==='1'?'Popular':'Gratis',header_image:'https://example.test/header.jpg',background_raw:'https://example.test/hero.jpg',is_free:id==='2',...(id==='1'?{price_overview:{currency:'MXN',initial:80000,final:40000,discount_percent:50}}:{})}}});}});
 const results=await Promise.all(Array.from({length:10},()=>service('pc','MX')));assert.equal(calls,4);assert(results.every(d=>d.items.length===2));assert.equal(results[0].items[0].price,400);assert.equal(results[0].items[0].heroImage,'https://example.test/hero.jpg');assert.equal(results[0].items[0].discovery.count,250);await service('pc','MX');assert.equal(calls,4);
});
test('Consolas buscan selección editorial sin mezclar monedas, DLC, ediciones ni versiones de otra plataforma',async()=>{
 const requests=[];const service=createShowcaseFeatured({fetchImpl:async()=>{throw Error('Sin actividad Steam para consolas');},consoleCatalog:async(p,r,q,options)=>{requests.push({p,r,q,options});const base={id:q||'listed',title:q||'Valorado',price:350,regular:500,currency:'MXN',store:p==='ps'?'PlayStation Store':'Xbox Store',kind:'official',rating:4.5,ratingCount:5000};return {items:[base,{...base,id:'wrong',currency:'USD'},{...base,id:'dlc',title:'DLC',productType:'addon'},{...base,id:'different',title:q+' Ultimate Edition'}],sources:[]};}});
 const data=await service('ps','MX');assert(requests.some(r=>r.q==='Grand Theft Auto VI'));assert(requests.every(r=>r.options.source==='official'&&r.options.details===false));assert(data.items.every(q=>q.currency==='MXN'&&q.productType!=='addon'));const gta=data.items.find(q=>q.title==='Grand Theft Auto VI');assert.equal(gta.discovery.kind,'editorial');assert.equal(gta.discovery.count,undefined);assert(!data.items.some(q=>q.id==='different'&&q.title.startsWith('Grand Theft')));
 await service('switch','MX');assert(requests.filter(r=>r.p==='switch').every(r=>!r.q.includes('Grand Theft')));
});
test('Selecciona popularidad y oferta antes que el primer resultado; evita llenar el banner de regalos o duplicados',()=>{
 const q={id:'1',title:'Juego',price:300,regular:600,currency:'MXN',store:'Steam',kind:'official'};
 const result=select([{...q,title:'Desconocido gratis',price:0},{...q,title:'Descuento sin reseñas',price:1},{...q,title:'Popular',discovery:{kind:'players',count:100000}},{...q,title:'Popular',price:200},{...q,title:'Muy valorado',rating:4.8,ratingCount:50000},{...q,title:'DLC Popular',productType:'addon'},{...q,title:'Editorial',discovery:{kind:'editorial'}}]);
 assert.equal(result[0].title,'Popular');assert(result.findIndex(q=>q.title==='Muy valorado')<result.findIndex(q=>q.title==='Descuento sin reseñas'));assert.equal(result.filter(q=>q.title==='Popular').length,1);assert(!result.some(q=>q.productType==='addon'));assert(result.filter(q=>q.price===0).length<=1);
});
test('Arte de banner prioriza la fuente HD y conserva respaldos del producto; miniaturas no cargan el hero',()=>{
 const q={steamAppID:'123',heroImage:'https://example.test/large.jpg',image:'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/123/capsule_184x69.jpg'};
 assert.equal(art(q)[0],q.heroImage);assert(art(q).some(u=>u.endsWith('/123/library_hero.jpg')));assert(!art(q,200).includes(q.heroImage));assert(!art({...q,heroImage:'javascript:alert(1)'}).some(u=>u.startsWith('javascript:')));
 assert(!art({...q,variantType:'bundle',image:'https://example.test/bundle.jpg'}).some(u=>u.includes('library_hero')));assert(art({image:'https://image.api.playstation.com/product/art?w=120'})[0].includes('w=1200'));
});
