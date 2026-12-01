const {test}=require('node:test'),assert=require('node:assert/strict');
const {steamProductArtwork,enrichSteamArtwork}=require('../steam-artwork.cjs');
const {loadSteamEditions}=require('../steam-editions.cjs');
const cover=(id,file='header.jpg')=>'https://shared.fastly.steamstatic.com/store_item_assets/steam/bundles/'+id+'/own/'+file;
test('Las portadas de paquetes pertenecen al ID consultado y priorizan el banner completo',()=>{
 const html='<meta property="og:image" content="'+cover(10,'header_ratio.jpg')+'"><img src="'+cover(10)+'?a=1&amp;b=2" class="package_header"><img class="package_header" src="'+cover(11)+'"><meta property="og:image" content="https://evil.test/steam/bundles/10/cover.jpg">';
 assert.deepEqual(steamProductArtwork(html,'bundle:10'),[cover(10)+'?a=1&b=2',cover(10,'header_ratio.jpg')]);
 assert.deepEqual(steamProductArtwork(html,'bundle:11'),[cover(11)]);
 assert.deepEqual(steamProductArtwork(html,'../10'),[]);
});
test('La consulta compartida conserva precios, limita el trabajo y reutiliza las portadas',async()=>{
 let calls=0,active=0,max=0;
 const fetchImpl=async url=>{calls++;max=Math.max(max,++active);await new Promise(r=>setTimeout(r,5));active--;const id=new URL(url).pathname.split('/')[2];return new Response('<img class="package_header" src="'+cover(id)+'">');};
 const quotes=()=>Array.from({length:8},(_,i)=>({id:'bundle:'+(100+i),image:'',price:25+i,currency:'MXN'}));
 const first=quotes(),second=quotes();await Promise.all([enrichSteamArtwork(first,'MX',fetchImpl),enrichSteamArtwork(second,'MX',fetchImpl)]);
 assert.equal(calls,8);assert(max<=3);assert.equal(new Set(first.map(q=>q.image)).size,8);
 assert(first.every((q,i)=>q.image===second[i].image&&q.price===25+i&&q.currency==='MXN'));
 await enrichSteamArtwork(quotes(),'MX',fetchImpl);assert.equal(calls,8);
});
test('Las ediciones Steam reciben su arte propio sin heredar el del juego base ni cambiar importes',async()=>{
 const base={name:'Juego',type:'game',header_image:'https://shared.fastly.steamstatic.com/steam/apps/1/header.jpg',price_overview:{currency:'MXN',final:10000,initial:20000}};
 const html=[10,11,12].map(id=>'<div class="game_area_purchase_game_wrapper"><h2>Comprar Juego + Paquete '+id+'</h2><div data-price-final="5000" data-ds-bundleid="'+id+'"></div></div>').join('');
 const fetchImpl=async url=>String(url).includes('/api/appdetails')?Response.json({'1':{success:true,data:base}}):String(url).includes('/app/1/')?new Response(html):new Response('<img class="package_header" src="'+cover(new URL(url).pathname.split('/')[2])+'">');
 const result=await loadSteamEditions('1','MX',fetchImpl);
 assert.equal(result.editions[0].image,base.header_image);
 assert.equal(new Set(result.editions.map(q=>q.image)).size,4);
 assert(result.editions.slice(1).every(q=>q.price===50&&q.currency==='MXN'));
 const unavailable=await loadSteamEditions('1','MX',async url=>String(url).includes('/api/appdetails')?Response.json({'1':{success:true,data:base}}):String(url).includes('/app/1/')?new Response(html):new Response('',{status:429}));
 assert(unavailable.editions.slice(1).every(q=>!q.image&&q.price===50));
});
test('Las tarjetas de las cuatro plataformas muestran la imagen específica completa, incluso con miniatura previa',async()=>{
 const {createServer}=require('../server.cjs'),{chromium,expect}=require('@playwright/test');
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage();await page.route('**/api/**',route=>route.fulfill({json:[]}));
  await page.route('https://image.api.playstation.com/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="240"><rect width="800" height="240" fill="#166787"/><text x="100" y="120" fill="white">Portada completa del paquete</text></svg>'}));
  await page.goto('http://127.0.0.1:'+server.address().port);
  for(const width of [1366,390,320]){
   await page.setViewportSize({width,height:950});
   await page.evaluate(()=>{const target=document.getElementById('gamesGrid');target.innerHTML=editionGrid(['Steam','Xbox Store','PlayStation Store','Nintendo eShop'].map((store,i)=>({id:String(i),store,title:'Paquete '+store,image:'https://image.api.playstation.com/product-'+i+'.svg',currency:'MXN',price:50})));target.querySelectorAll('.edition-cover').forEach(img=>setGameArtwork(img,{image:img.src,thumb:'https://image.api.playstation.com/base.svg'}));});
   await page.locator('.edition-card').last().scrollIntoViewIfNeeded();
   for(let i=0;i<4;i++){await page.locator('.edition-cover').nth(i).scrollIntoViewIfNeeded();await expect(page.locator('.edition-cover').nth(i)).toHaveAttribute('src','https://image.api.playstation.com/product-'+i+'.svg');}
   assert(await page.locator('.edition-cover').evaluateAll(nodes=>nodes.every(n=>getComputedStyle(n).objectFit==='contain')));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await page.locator('#gamesGrid').screenshot({path:'test-results/product-covers-'+width+'.png'});
  }
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
