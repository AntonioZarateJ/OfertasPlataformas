const {test}=require('node:test'),assert=require('node:assert/strict');
const {steamEditions}=require('../steam-editions.cjs');
const {createPCSearch}=require('../pc-search.cjs');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
const data={name:'Hogwarts Legacy',header_image:'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/990080/header.jpg',price_overview:{currency:'MXN',final:9990,initial:99900,discount_percent:90}};
const html='<div class="game_area_purchase_game_wrapper"><h2>Comprar «Hogwarts Legacy: Digital Deluxe Edition»</h2><a href="https://store.steampowered.com/sub/822364/">Información</a><div data-price-final="11990" data-discount="90"><div class="discount_original_price">Mex$ 1,199.00</div><div class="discount_final_price">Mex$ 119.90</div></div></div><div class="game_area_purchase_game_wrapper"><h2>Comprar Hogwarts Legacy + Quidditch LOTE (?)</h2><div data-price-final="14688" data-discount="92"><div class="discount_original_price">Mex$ 1,836.00</div><div class="discount_final_price">Mex$ 146.88</div><a href="javascript:addBundleToCart( 45867);">Comprar</a></div></div>';
test('Steam conserva ediciones poseídas y lotes sin subid; usa precios públicos y comparte la búsqueda',async()=>{
 const quotes=steamEditions(data,html,'990080','MX');assert.equal(quotes.length,3);assert.equal(quotes[1].price,119.9);assert.equal(quotes[2].price,146.88);assert.equal(quotes[2].regular,1836);assert.match(quotes[2].url,/bundle\/45867/);assert(!quotes[2].title.includes('LOTE (?)'));
 let catalogs=0,details=0;const search=createPCSearch(async()=>{catalogs++;return {items:[{id:'990080',title:'Hogwarts Legacy',store:'Steam',price:99.9,currency:'MXN'}]};},async url=>{details++;return String(url).includes('/api/appdetails')?Response.json({'990080':{success:true,data}}):new Response(html);});
 const results=await Promise.all(Array.from({length:5},()=>search('Hogwarts Legacy: Digital Deluxe Edition','MX')));assert(results.every(r=>r.items.some(p=>p.id==='bundle:45867')));assert.equal(catalogs,1);assert.equal(details,4);assert.equal(results[0].items.find(p=>p.id==='990080').variantType,'base');await search('Hogwarts Legacy: Digital Deluxe Edition','MX');assert.equal(catalogs,1);
});
test('PC encuentra paquetes, muestra la edición sin Steam ID, ordena y filtra precios sin consultas extra',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:1366,height:1000}}),errors=[];let queries=0;page.on('pageerror',e=>errors.push(e.message));
 const game={gameID:'1',title:'Hogwarts Legacy: Digital Deluxe Edition',salePrice:'10',normalPrice:'60',savings:80,storeID:'7',dealID:'d1',thumb:data.header_image};
 await page.route('**/api/**',route=>{const u=new URL(route.request().url());queries++;let body=[];
  if(u.pathname==='/api/deals')body=[game];if(u.pathname==='/api/stores')body=[{storeID:'7',storeName:'GOG',images:{icon:'/images/store-icon.png'}},{storeID:'8',storeName:'Tienda dos'}];
  if(u.pathname==='/api/pc-search')body={items:steamEditions(data,html,'990080','MX'),coverage:'Precio público de Steam; puede variar según los juegos que ya poseas.'};
  if(u.pathname==='/api/games')body={info:{title:game.title},deals:[{storeID:'7',price:'10',retailPrice:'60',savings:80,dealID:'d1'},{storeID:'8',price:'20',retailPrice:'60',savings:60,dealID:'d2'}],cheapestPriceEver:{price:8,date:1700000000}};
  return route.fulfill({json:body});
 });
 await page.goto('http://127.0.0.1:'+server.address().port);await expect(page.locator('.pc-game-card')).toHaveCount(1);await expect(page.locator('#tabKeysBtn')).toHaveCount(0);await expect(page.locator('.pc-game-card')).not.toContainText('Eneba');
 await page.evaluate(()=>searchCatalog('Hogwarts Legacy'));await expect(page.locator('#pcSearchMatches')).toContainText('Quidditch');await page.locator('#pcSearchMatches select').selectOption('desc');await expect(page.locator('#pcSearchMatches .edition-card h4').first()).toHaveText('Hogwarts Legacy');await expect(page.locator('#pcOtherStoresHeading')).toBeVisible();
 await page.locator('.pc-card-actions button').click();await expect(page.locator('#pcEditions')).toContainText('Digital Deluxe');await expect(page.locator('#pcSelectedQuote')).toContainText('Oferta seleccionada');
 assert.equal(await page.locator('#modalDataContent').evaluate(el=>el.firstElementChild.id),'pcSelectedQuote');
 assert.deepEqual(await page.locator('#modalDataContent').evaluate(el=>[...el.children].filter(n=>n.id).map(n=>n.id)),['pcSelectedQuote','pcPriceGoal','pcEditions','officialStoresPanel']);await expect(page.locator('.pc-store-logo')).toHaveCount(1);await expect(page.locator('.pc-store-monogram')).toHaveCount(1);
 const count=queries;await page.locator('#pcOfferOrder').selectOption('desc');await expect(page.locator('.pc-offer-row strong').first()).toHaveText('Tienda dos');await page.locator('#pcOfferMin').fill('999999');await expect(page.locator('#multiStoreList')).toContainText('No hay ofertas');await page.locator('#pcOfferMin').fill('');assert.equal(queries,count);
 for(const width of [1366,390,320]){await page.setViewportSize({width,height:950});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.locator('#pcSelectedQuote').scrollIntoViewIfNeeded();await page.locator('#analyticsModal').screenshot({path:'test-results/pc-clean-modal-'+width+'.png'});}
 await page.keyboard.press('Escape');await page.evaluate(()=>selectSmartChip('top'));await expect(page.locator('#pcSearchMatches')).toHaveCount(0);assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});

test('La búsqueda de familias tolera espacios, ediciones duplicadas y conserva los identificadores y precios',async()=>{
 const {familyTitle,titleKey,titleType}=require('../assets/js/pc-title.js');
 assert.equal(familyTitle('Dragon Ball Fighter Z FighterZ Edition'),'Dragon Ball FighterZ');
 assert.equal(familyTitle('DRAGON BALL FighterZ - Legendary Edition'),'DRAGON BALL FighterZ');
 assert.equal(familyTitle('Age of Empires II: Definitive Edition'),'Age of Empires II: Definitive Edition');
 assert.equal(titleKey('DRAGON BALL FighterZ'),titleKey('Dragon Ball Fighter Z'));
 assert.equal(titleType('DRAGON BALL FighterZ - FighterZ Pass 2'),'addon');
 const base={...data,name:'DRAGON BALL FighterZ',type:'game',dlc:[22]};let seen;
 const search=createPCSearch(async(region,q)=>{seen=q;return {items:[{id:'11',title:'DRAGON BALL FighterZ',store:'Steam',price:809,currency:'MXN'},{id:'22',title:'DRAGON BALL FighterZ - FighterZ Pass 2',store:'Steam',price:339,currency:'MXN'}]};},async url=>String(url).includes('/api/appdetails')?Response.json({'11':{success:true,data:base}}):new Response(''));
 const results=await search('Dragon Ball Fighter Z FighterZ Edition','MX');
 assert.equal(await search('DRAGON BALL FighterZ','MX'),results);
 assert.equal(seen,'Dragon Ball FighterZ');assert.equal(results.items.length,2);
 assert.equal(results.items.find(q=>q.id==='11').variantType,'base');
 assert.equal(results.items.find(q=>q.id==='22').productType,'addon');assert.equal(results.items.find(q=>q.id==='22').price,339);
 assert.equal(steamEditions({...base,type:'dlc'},'','22','MX')[0].productType,'addon');
});
