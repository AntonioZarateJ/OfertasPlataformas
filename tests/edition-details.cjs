const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createPublicFetch}=require('../public-fetch.cjs');
const {loadXboxVariants,xboxVariants}=require('../xbox-variants.cjs');
const {nintendoVariants}=require('../nintendo-variants.cjs');
const {playstationVariants}=require('../playstation-variants.cjs');
const {createCheapSharkClient}=require('../cheapshark-client.cjs');
const {compareGame,rememberCatalog}=require('../console-comparison.cjs');

function xboxHTML(){
 const product=(id,title)=>({productId:id,title,productKind:'Game',availableOn:['XboxSeriesX'],editions:id==='9NKX70BBCDRN'?['9NKX70BBCDRN','9P1HX37NMJLT','9MTLKM2DJMZ2']:undefined,
  images:{poster:{url:'https://store-images.s-microsoft.com/'+id}},specificPrices:{purchaseable:[{eligibilityInfo:{eligibility:'None'},listPrice:50,msrp:100,currency:'MXN'}]}});
 const products=Object.fromEntries([['9NKX70BBCDRN','Forza Horizon 5: Edición Estándar'],['9P1HX37NMJLT','Forza Horizon 5 Deluxe Edition'],['9MTLKM2DJMZ2','Forza Horizon 5 Premium Edition'],['9NOTLINKED00','Otro juego']].map(([id,title])=>[id,product(id,title)]));
 return 'window.__PRELOADED_STATE__ = '+JSON.stringify({core2:{products:{productSummaries:products},channels:{channelData:{}}}})+';';
}
test('El lector protegido permite la ficha Xbox y conserva únicamente las ediciones vinculadas',async()=>{
 let calls=0;
 const transport=createPublicFetch(async url=>{calls++;assert.equal(new URL(url).hostname,'www.xbox.com');return new Response(xboxHTML());});
 const selected={id:'9NKX70BBCDRN',url:'https://www.xbox.com/es-MX/games/store/game/9NKX70BBCDRN'};
 const editions=await loadXboxVariants(selected,'MX',transport);
 assert.equal(calls,1);assert.equal(editions.length,3);assert(editions.every(q=>q.image));
 assert(!xboxVariants(xboxHTML(),'US',selected.id).length);
 await assert.rejects(transport('https://www.xbox.com.evil.test/'));
});

test('Nintendo resuelve publicId y referencias de portadas de la variante sin sustituir su precio',()=>{
 const product=(id,name,price,image)=>({sku:id,name,isSalableQty:true,platform:{label:'Nintendo Switch 2'},productImage:image,
  prices:{currency:'MXN',finalPrice:price,regularPrice:price},url:'/es-mx/store/products/'+id+'/'});
 const main=product('base','It Takes Two',674.25,{url:'https://assets.nintendo.com/image/upload/main'});
 main.variations=[{product:{__ref:'friend'}}];
 const state={ROOT_QUERY:{'product(input)':{__ref:'base'}},base:main,friend:product('friend','It Takes Two - Pase de amigo',0,{__ref:'art'}),art:{publicId:'store/software/switch2/friend/cover'}};
 const html='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{initialApolloState:state}}})+'</script>';
 const result=nintendoVariants(html,'MX','https://www.nintendo.com/es-mx/store/products/base/');
 assert.equal(result.length,2);assert.equal(result[1].price,0);
 assert.equal(result[1].image,'https://assets.nintendo.com/image/upload/q_auto/f_auto/store/software/switch2/friend/cover');
 assert.notEqual(result[0].image,result[1].image);
});

test('PlayStation resuelve las referencias de imagen del producto sin tomar las de otras ediciones',()=>{
 const state={concept:{__typename:'Concept',id:'one',products:[{__ref:'Product:base'}]},'Product:base':{id:'base',name:'Juego base',topCategory:'GAME',storeDisplayClassification:'FULL_GAME',platforms:['PS5'],
  price:{basePrice:'100 MXN',discountedPrice:'50 MXN'},media:[{__ref:'art'}]},art:{url:'https://image.api.playstation.com/base.jpg',type:'IMAGE'},unrelated:{url:'https://image.api.playstation.com/other.jpg'}};
 const html='<script id="env:one">'+JSON.stringify({cache:state})+'</script>';
 const result=playstationVariants(html,'MX','base');
 assert.equal(result.length,1);assert.equal(result[0].image,state.art.url);assert(!result[0].imageAlternatives.includes(state.unrelated.url));
});

test('El comparador conserva la portada conocida del mismo ID si la ficha de variantes la omite',async()=>{
 const main={id:'same-cover',title:'Juego',price:50,currency:'MXN',image:'https://assets.nintendo.com/image/upload/base',store:'Nintendo eShop',kind:'official',edition:'Nintendo Switch'};
 rememberCatalog({platform:'switch',region:'MX',checkedAt:Date.now(),items:[main]});
 const result=await compareGame('switch','MX',main.title,main.id,main.store,{catalog:async()=>({items:[main],sources:[]}),variantsLoader:async()=>[{...main,image:''}],recordPrices:async(_,items)=>items});
 assert.equal(result.editions[0].image,main.image);
});

test('Los 429 sin Retry-After tienen espera progresiva, identificada como estimación',async()=>{
 let time=10000,calls=0;
 const request=createCheapSharkClient(async()=>{calls++;return new Response('',{status:429});},{now:()=>time,sleep:async ms=>{time+=ms;}});
 const url='https://www.cheapshark.com/api/1.0/deals';
 const first=await request(url);assert.equal(first.headers.get('Retry-After'),'60');assert.equal(first.headers.get('X-RadarPlay-Limit'),'provider');
 assert.equal((await first.json()).retryEstimated,true);
 time+=61000;assert.equal((await request(url)).headers.get('Retry-After'),'120');
 time+=30000;await request(url);assert.equal(calls,2);
});

test('Una pausa del proveedor permanece al recargar y permite seguir usando las consolas',async()=>{
 const {createServer}=require('../server.cjs');const {chromium,expect}=require('@playwright/test');
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});let deals=0,games=0;
  await page.route('**/api/**',async route=>{
   const url=new URL(route.request().url());let data={},status=200,headers={};
   if(url.pathname==='/api/deals'){deals++;status=429;headers={'Retry-After':'120','X-RadarPlay-Limit':'provider'};data={error:'Pausa',source:'provider'};}
   if(url.pathname==='/api/stores')data=[];
   if(url.pathname==='/api/games'){games++;data=[];}
   if(url.pathname==='/api/console-catalog')data={platform:'xbox',region:'MX',checkedAt:Date.now(),items:[{id:'test',title:'Juego Xbox',kind:'official',store:'Xbox Store',price:50,regular:100,discount:50,currency:'MXN',url:'https://www.xbox.com'}],sources:[],next:null};
   await route.fulfill({status,headers,json:data});
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  await expect(page.locator('#catalogError')).toContainText('servicio de precios de PC');
  await expect(page.locator('#catalogError button')).toBeDisabled();assert.equal(deals,1);
  assert.equal(await page.evaluate(async()=>{try{await requestJSON('/api/games?title=test');return 0;}catch(e){return e.status;}}),429);
  assert.equal(games,0);
  await page.reload();await expect(page.locator('#catalogError button')).toBeDisabled();assert.equal(deals,1);
  await page.locator('[data-ecosystem="xbox"]').click();await expect(page.locator('#gamesGrid')).toContainText('Juego Xbox');
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});

test('Las suscripciones cambian beneficios y arte por plan en las cinco plataformas y caben en móvil',async()=>{
 const {createServer}=require('../server.cjs');const {chromium,expect}=require('@playwright/test');
 const {subscriptions}=require('../news-data.cjs');const {benefits}=require('../subscription-benefits.cjs');
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port+'/novedades#suscripciones');
  for(const service of subscriptions){
   const card=page.locator('[data-subscription="'+service.platform+'"]');
   for(let index=0;index<service.plans.length;index++){
    await card.getByRole('button',{name:service.plans[index][0],exact:true}).click();
    const panel=card.locator('[data-membership-plan]:visible');
    await expect(panel.locator('.membership-perks li')).toHaveCount(benefits[service.platform].plans[index].features.length);
    await expect(card.locator('.membership-art-credit span')).toHaveText(benefits[service.platform].plans[index].art.title);
    assert.equal(await card.locator('.membership-art').getAttribute('src'),await panel.getAttribute('data-plan-art'));
   }
   if(service.plans.length>1)assert.equal(new Set(benefits[service.platform].plans.map(p=>p.art.image)).size,service.plans.length);
  }
  await page.locator('#newsSubscriptionFilter').selectOption('xbox');
  const xbox=page.locator('[data-subscription="xbox"]');await xbox.getByRole('button',{name:'Essential',exact:true}).click();
  await expect(xbox.locator('.membership-perks:visible')).toContainText('5 h/mes');await expect(xbox.locator('.membership-art-credit')).toContainText('Halo Infinite');
  const firstPerk=xbox.locator('[data-membership-plan]:visible .membership-perk').first();
  await expect(firstPerk.locator('small')).toBeHidden();await firstPerk.locator('summary').click();await expect(firstPerk.locator('small')).toBeVisible();await firstPerk.locator('summary').click();
  await expect(xbox.getByRole('button',{name:'Essential',exact:true})).toHaveAttribute('aria-pressed','true');
  await page.evaluate(()=>document.querySelectorAll('*').forEach(node=>{for(const animation of node.getAnimations())animation.finish();}));
  await xbox.scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/subscriptions-benefits-desktop.png'});
  for(const width of [390,320]){
   await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   await xbox.screenshot({path:'test-results/subscriptions-benefits-'+width+'.png'});
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
