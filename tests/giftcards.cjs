const {test}=require('node:test'),assert=require('node:assert/strict');
const m=require('../assets/js/giftcards-model.js'),s=require('../giftcard-sources.cjs');
const {createGiftcards}=require('../giftcards.cjs'),{createCommerceSnapshots}=require('../commerce-snapshots.cjs'),{createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
const now=Date.parse('2026-12-14T19:00:00Z');
function raw(extra={}){return {id:'one',title:'Steam Wallet Gift Card 200 MXN Mexico',store:'Eneba',price:190,currency:'MXN',regionName:'Mexico',url:'https://www.eneba.com/steam-200',...extra};}
test('Clasifica saldo, códigos de planes y monedas; mantiene valor facial y duración separados del precio',()=>{
 const gift=m.classify(raw().title);assert.equal(gift.faceValue,200);assert.equal(gift.faceCurrency,'MXN');assert.equal(gift.type,'giftcard');assert.equal(m.classify('Xbox Game Pass Ultimate 3 Months Subscription').duration,'3 meses');assert.equal(m.classify('Nintendo Switch Online 12 Months').brand,'nso');assert.equal(m.classify('Roblox 1700 Robux Gift Card').type,'ingame');assert.equal(m.classify('Google Play 500 MXN Gift Card').brand,'google');
 for(const title of ['Xbox Game Pass 1 Month Trial','Spotify Premium 3 Months ONLY NEW USERS','Steam account 200 MXN','Random Steam Gift Card 200 MXN'])assert.equal(m.classify(title),null,title);
 assert.notEqual(m.groupKey({...gift,delivery:'friend',region:'MX'}),m.groupKey({...gift,delivery:'key',region:'MX'}));assert.notEqual(m.groupKey(m.classify('Xbox Game Pass Ultimate 1 Month')),m.groupKey(m.classify('Xbox Game Pass Premium 1 Month')));
 assert.notEqual(m.groupKey(m.classify('PC Game Pass 1 Month')),m.groupKey(m.classify('Xbox Game Pass 1 Month')));assert.notEqual(m.groupKey(m.classify('Nintendo Switch Online Expansion Family 12 Months')),m.groupKey(m.classify('Nintendo Switch Online Expansion Individual 12 Months')));assert.equal(m.classify('Steam Gift Card 1,000 MXN').faceValue,1000);assert.equal(m.classify('Steam Gift Card 1.000 EUR').faceValue,1000);assert.equal(m.classify('Fortnite 13,500 V-bucks Gift Card').units,m.classify('Fortnite 13.500 V-Bucks Gift Card').units);
});
test('Canje y moneda de pago son independientes; rechaza regiones, cuentas y saldos internacionales sin confirmar',()=>{
 const q=s.normalize(raw(),'MX',now);assert.equal(q.faceValue,200);assert.equal(q.price,190);assert.equal(q.region,'MX');assert.equal(s.normalize(raw({allowedCountries:['US']}),'MX',now),null);assert.equal(s.normalize(raw({excludedCountries:['MX']}),'MX',now),null);assert.equal(s.normalize(raw({title:'Steam Gift Card 10 USD',regionName:'Global'}),'MX',now),null);
 assert(s.normalize(raw({title:'PlayStation Gift Card 10 USD Mexico'}),'MX',now));assert.equal(s.normalize(raw({price:NaN}),'MX',now),null);assert.equal(s.normalize(raw({title:'Steam account 200 MXN'}),'MX',now),null);
});
test('Parsers usan stock, precio público y países; no aplican descuentos de membresía',()=>{
 const product={id:'AB123',slug:'steam-wallet',title:raw().title,distribution:'Key',platform:{name:'Steam'},product:{type:{name:'Prepaid'}},region:{name:'Mexico'},featuredOffer:{id:'offer',price:{EUR:950,MXN:19000},subscriptionPrice:{MXN:10000}},cover:{url:'https://cdn.k4g.com/card.jpg'}};
 const q=s.k4g({items:[product,{...product,distribution:'Account'}]},'MX',now);assert.equal(q.length,1);assert.equal(q[0].price,190);assert(q[0].membershipDiscount);
 const eneba={productType:'giftcard',slug:'steam-card',stockAvailable:true,productRegions:['mexico'],regionBlacklist:[],translations:{en_US:{name:raw().title}},lowestPrice:{MXN:19000}};assert.equal(s.eneba({results:[{hits:[eneba,{...eneba,stockAvailable:false}]}]},'MX',now).length,1);
 const html='window.searchResults = '+JSON.stringify({hits:[{name:raw().title,is_prepaid:1,has_stock:1,prod_id:123,seo_name:'steam-card',country_whitelist:['US'],price_eur:'8.5'}]})+';';assert.equal(s.instant(html,'MX',now).length,0);
});
test('Catálogo progresivo comparte datos por país, guarda SQLite y convierte el precio sin convertir el saldo',async()=>{
 let calls=0;const snap=createCommerceSnapshots({file:':memory:'}),svc=createGiftcards({now:()=>now,spacing:999999,snapshots:snap,membershipOffers:{get:async()=>({cards:[]})},fetchImpl:async input=>{calls++;if(String(input).includes('open.er-api'))return Response.json({rates:{USD:1,MXN:20,EUR:1,GBP:1,BRL:1,JPY:100}});return Response.json({results:[{hits:[{productType:'giftcard',slug:'steam-card',stockAvailable:true,productRegions:['mexico'],translations:{en_US:{name:raw().title}},lowestPrice:{MXN:19000},regionBlacklist:[]}]}]});}});
 try{await svc.get('MX');await svc.step();await svc.step();const d=await svc.get('MX','USD');assert.equal(d.items[0].price,9.5);assert.equal(d.items[0].faceValue,200);assert.equal(d.items[0].faceCurrency,'MXN');assert.equal(d.items[0].region,'MX');assert.equal(d.items[0].sourcePrice.currency,'MXN');assert(d.items[0].sourcePrice.converted);const before=calls;await Promise.all([svc.get('MX'),svc.get('MX')]);assert.equal(calls,before);assert(snap.read('giftcards-v2|MX').dataset.jobs.length);assert(d.refreshing);await assert.rejects(()=>svc.get('XX'));}finally{svc.close();}
});
test('Página y filtros responden; comparar respeta el historial y los enlaces externos abren otra pestaña en móvil y escritorio',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;let browser;
 try{assert.equal((await fetch(origin+'/api/giftcards?region=XX')).status,400);assert.equal((await fetch(origin+'/api/giftcards?region=MX&url=https://evil.test')).status,400);browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));const offer=s.normalize(raw(),'MX',now);const data={region:'MX',currency:'MXN',items:[{...offer,sourcePrice:{amount:190,currency:'MXN',converted:false},savings:10},{...offer,id:'two',store:'K4G',price:199,sourcePrice:{amount:199,currency:'MXN',converted:false},savings:1}],sources:[{name:'eneba',done:1,total:1,status:'ok'}],checkedAt:now,progress:{done:1,total:1},refreshing:false};
 await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin===origin&&!u.pathname.startsWith('/api/'))return route.continue();if(u.pathname==='/api/giftcards')return route.fulfill({json:data});if(u.pathname.startsWith('/api/'))return route.fulfill({json:[]});return route.abort();});
 await page.goto(origin+'/giftcards');await expect(page.locator('.gc-card')).toHaveCount(1);
 const request=page.waitForRequest(r=>r.url().includes('department=fashion'));
 await page.locator('#gcDepartment').selectOption('fashion');await request;
 await expect(page.locator('.gc-empty')).toBeVisible();await expect(page.locator('.gc-skeleton')).toHaveCount(0);
 await page.locator('#gcDepartment').selectOption('all');
 await page.locator('[data-compare]').click();await expect(page.locator('#gcDialog')).toBeVisible();await expect(page.locator('.gc-offer')).toHaveCount(2);await expect(page.locator('[data-choice][aria-pressed=true]')).toHaveCount(1);await expect(page.locator('#gcDepartment option')).toHaveCount(12);await expect(page.locator('.gc-summary')).toContainText('200.00 MXN');await expect(page.locator('.gc-buy').first()).toHaveAttribute('target','_blank');data.items[0].price=188;await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await expect(page.locator('.gc-selected')).toContainText('188.00 MXN');await page.goBack();await expect(page.locator('#gcDialog')).not.toBeVisible();await page.locator('.gc-extra summary').click();await page.locator('#gcMax').fill('185');await expect(page.locator('.gc-card')).toHaveCount(0);await page.locator('#gcMax').fill('195');await expect(page.locator('.gc-card')).toHaveCount(1);
 for(const width of [320,390,1366]){await page.setViewportSize({width,height:960});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);}await page.screenshot({path:'test-results/giftcards-desktop.png',fullPage:true});await page.setViewportSize({width:390,height:844});await page.locator('[data-compare]').click();await page.screenshot({path:'test-results/giftcards-mobile.png'});assert.deepEqual(errors,[]);
 await page.goto(origin+'/?plataforma=pc');for(const width of [320,390,1366]){await page.setViewportSize({width,height:960});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'header overflow '+width);}await expect(page.locator('.nav-giftcards-entry')).toBeVisible();
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});

test('Minecoins conserva cantidades y reconoce nombres y tipos de varias tiendas',()=>{
 const a=m.classify('Minecraft: Minecoins Pack: 1720 Coins (XBOX Global)'),b=m.classify('Minecraft 1720 Minecoins');assert(a);assert(b);assert.equal(a.brand,'minecraft');assert.equal(a.units,b.units);assert.equal(m.groupKey({...a,region:'MX',delivery:'key'}),m.groupKey({...b,region:'MX',delivery:'account'}));assert.notEqual(m.groupKey({...b,units:'320 Minecoins'}),m.groupKey({...b,units:'330 Minecoins'}));assert.equal(m.classify('Minecraft Deluxe Collection 1600 Minecoins'),null);
 assert.equal(m.department(m.classify('Uber Eats Gift Card 200 MXN Mexico').brand),'food');assert.equal(m.department(m.classify('Walmart Gift Card 500 MXN Mexico').brand),'grocery');assert.equal(s.normalize(raw({title:'Visa prepaid gift card 200 MXN',regionName:'Global'}),'MX',now),null);
});

test('Paquetes oficiales validan compra, mercado, fechas y moneda local sin cambiar la cantidad',()=>{
 const {officialMinecoins,coinProducts}=require('../official-minecoins.cjs');const packs=coinProducts("'9NHGX9G9JF1X': { 'productName': 'Coin_320' }");assert.equal(packs[0].amount,320);const availability={Actions:['Purchase'],Markets:['MX'],OrderManagementData:{Price:{CurrencyCode:'MXN',ListPrice:41.49}},Conditions:{StartDate:'2026-12-01T00:00:00Z',EndDate:'2027-01-01T00:00:00Z'}};function data(a){return {Products:[{ProductId:packs[0].id,LocalizedProperties:[{Images:[{Uri:'//store-images.s-microsoft.com/image/card'}]}],DisplaySkuAvailabilities:[{Sku:{Properties:{}},Availabilities:[a]}]}]};}const a=officialMinecoins(data(availability),packs,'MX',now);assert.equal(a[0].units,'320 Minecoins');assert.equal(a[0].currency,'MXN');assert.equal(a[0].price,41.49);assert.equal(a[0].image,'https://store-images.s-microsoft.com/image/card');for(const bad of [{...availability,Markets:['US']},{...availability,Actions:['Redeem']},{...availability,OrderManagementData:{Price:{CurrencyCode:'USD',ListPrice:2}}},{...availability,Conditions:{EndDate:'2026-01-01'}},{...availability,Conditions:{RequiredEntitlements:['subscriber']}}])assert.equal(officialMinecoins(data(bad),packs,'MX',now).length,0);
});


test('La fuente mexicana solo compara importes individuales comprables del mercado seleccionado',async()=>{
 const {loadMexicoCard}=require('../giftcard-mexico-store.cjs');
 const schema={"@type":"Product",offers:{priceCurrency:'USD',availability:'https://schema.org/InStock'}};
 const page=(country,disabled='')=>`<script type="application/ld+json">${JSON.stringify(schema)}</script><section aria-label="Pedido"><button aria-label="País de uso: ${country}"></button><label><input name="face"><span>300 MXN</span><span class="text-subtle">$12.21</span></label><label><input name="face" disabled><span>500 MXN</span><span class="text-subtle">$20.00</span></label><button class="disabled:cursor-not-allowed" ${disabled}>Agregar al carrito</button><p>Los pedidos comienzan en $40. Añade más tarjetas.</p></section>`;
 const rows=await loadMexicoCard(async()=>page('México'),'liverpool',now);
 assert.equal(rows.length,1);assert.equal(rows[0].faceValue,300);assert.equal(rows[0].faceCurrency,'MXN');assert.equal(rows[0].price,12.21);assert.equal(rows[0].payment,'Criptomonedas');assert.equal(rows[0].minimumOrder,40);
 assert.equal((await loadMexicoCard(async()=>page('Estados Unidos'),'liverpool',now)).length,0);
 assert.equal((await loadMexicoCard(async()=>page('México','disabled'),'liverpool',now)).length,0);
});

test('Eneba incluye recargas con saldo real y separa los planes de suscripciones verificadas',()=>{
 const item={productType:'top_up',slug:'google-play-mx',stockAvailable:true,productRegions:['mexico'],
  translations:{en_US:{name:'Google Play Gift Card 100 MXN Key MEXICO'}},lowestPrice:{MXN:10014},regionBlacklist:[]};
 const offer=s.eneba({results:[{hits:[item]}]},'MX',now)[0];
 assert.equal(offer.price,100.14);assert.equal(offer.faceValue,100);
 assert.deepEqual(s.eneba({results:[{hits:[{...item,productRegions:['united-states']}]}]},'MX',now),[]);
 const software=name=>({...item,productType:'software',translations:{en_US:{name}}});
 const codes=s.eneba({results:[{hits:[software('Adobe Acrobat Standard 3 Months Subscription Key GLOBAL'),
  software('Adobe Acrobat Pro 3 Months Subscription Key GLOBAL'),software('Adobe Express Premium 3 Months Trial GLOBAL')]}]},'MX',now);
 assert.equal(codes.length,2);assert.notEqual(m.groupKey(codes[0]),m.groupKey(codes[1]));
 assert.equal(m.classify('Duolingo Super Subscription 2 Month Key GLOBAL').brand,'duolingo');
});
test('Un filtro vacío da prioridad a su departamento y describe solo las consultas de esa selección',async()=>{
 const snap=createCommerceSnapshots({file:':memory:'});
 const fetched=[];
 const svc=createGiftcards({snapshots:snap,now:()=>now,spacing:999999,fetchImpl:async input=>{
  fetched.push(String(input));return String(input).includes('open.er-api')?Response.json({rates:{USD:1,MXN:20}}):new Response('',{status:503});
 }});
 try{
  const all=await svc.get('MX');
  const fashion=await svc.get('MX','MXN','',{department:'fashion'});
  assert(fashion.scope.pending>0&&fashion.scope.pending<all.progress.total);
  await svc.step();
  assert(fetched.some(url=>url.startsWith('https://buygiftcards.cc/')||url.startsWith('https://xpass.codes/')||url.startsWith('https://www.hablax.com/')));
  const partial=await svc.get('MX','MXN','',{department:'fashion'});
  assert(partial.scope.pending<fashion.scope.pending);
  assert(partial.scope.unavailable>0);
 }finally{svc.close();}
});
