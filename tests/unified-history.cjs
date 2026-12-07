const {test}=require('node:test'),assert=require('node:assert/strict');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
const points=[{date:'2026-12-01',min:1500,max:1500,onSale:false},{date:'2026-12-03',min:1292.24,max:1500,onSale:true},{date:'2026-12-06',min:1292.24,max:1292.24,onSale:true}];
const offers=store=>[
 {id:'base',title:'Juego de prueba',store,currency:'MXN',price:1292.24,edition:'Juego base',kind:'official',history:{persistent:true,points},url:'https://example.com/base'},
 {id:'latam',title:'Juego de prueba · LATAM',store:'Eneba',currency:'MXN',price:2010.5,edition:'LATAM',kind:'external',history:{points:[{date:'2026-12-03',min:2100,max:2100},{date:'2026-12-06',min:2010.5,max:2010.5}]},url:'https://example.com/latam'},
 {id:'mx',title:'Juego de prueba · México',store:'Eneba',currency:'MXN',price:2119.57,edition:'México',kind:'external',history:{points:[{date:'2026-12-01',min:2300,max:2300},{date:'2026-12-03',min:2119.57,max:2300,onSale:true}]},url:'https://example.com/mx'}
];
test('Las cuatro plataformas usan una sola gráfica con líneas, leyendas y fechas compartidas sin consultas nuevas',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];let calls=0;page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date('2026-12-06T18:00:00Z'));
  await page.route('**/api/**',r=>{calls++;const u=new URL(r.request().url()),platform=u.searchParams.get('platform')||'pc',store={pc:'Steam',xbox:'Xbox Store',ps:'PlayStation Store',switch:'Nintendo eShop'}[platform];
   if(u.pathname==='/api/console-comparison')return r.fulfill({json:{platform,region:'MX',checkedAt:Date.now(),offers:offers(store),editions:[],otherEditions:[],sources:[],searchLinks:[],coverage:'Prueba'}});
   if(u.pathname==='/api/pc-search')return r.fulfill({json:{items:offers(store)}});
   if(u.pathname==='/api/games')return r.fulfill({json:{info:{title:'Juego de prueba'},deals:[{storeID:'1',price:'10',dealID:'d1'}]}});
   return r.fulfill({json:[]});
  });
  await page.goto('http://127.0.0.1:'+server.address().port);
  for(const platform of ['pc','xbox','ps','switch']){
   await page.evaluate(({platform})=>{if(platform==='pc')return openAnalyticalModal({gameID:'test',title:'Juego de prueba',dealID:'d1',storeID:'1'});return openConsoleComparison({id:'base',title:'Juego de prueba',store:{xbox:'Xbox Store',ps:'PlayStation Store',switch:'Nintendo eShop'}[platform],currency:'MXN',price:1292.24},platform,'MX');},{platform});
   const chart=page.locator('.multi-history:visible');await expect(chart).toHaveCount(1);await chart.locator(':scope > summary').click();await expect(chart.locator('.price-chart svg')).toHaveCount(1);await expect(chart.locator('.history-series')).toHaveCount(3);await expect(chart.locator('[data-history-toggle]')).toHaveCount(3);
   await expect(chart.locator('.history-source')).toContainText(['Juego base','LATAM','México']);
   const count=calls;await chart.locator('[data-history-picker]').press('Home');await expect(chart.locator('.history-day-price')).toContainText('Sin registro en esta fecha');await expect(chart.locator('.history-day-price')).toContainText('$1,500.00 MXN');
   const xs=await chart.locator('[data-history-point="1"]').evaluateAll(nodes=>nodes.map(n=>Number(n.getAttribute('cx'))));assert.equal(new Set(xs).size,1);
   await chart.locator('[data-history-toggle="1"]').click();await expect(chart.locator('.history-series[data-history-series="1"]')).toHaveAttribute('hidden','');await chart.locator('[data-history-toggle="1"]').click();await expect(chart.locator('.history-series[data-history-series="1"]')).not.toHaveAttribute('hidden','');assert.equal(calls,count);
   for(const width of [1366,390,320]){await page.setViewportSize({width,height:950});await chart.scrollIntoViewIfNeeded();await expect.poll(()=>chart.locator('svg').evaluate(n=>Number(n.getAttribute('viewBox').split(' ')[2]))).toBeLessThanOrEqual(750);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);if(platform==='ps')await chart.screenshot({path:'test-results/unified-history-'+width+'.png'});}
   if(platform==='pc')await page.evaluate(()=>closeAnalyticsModal());else await page.evaluate(()=>closeConsoleComparison());await page.setViewportSize({width:1366,height:950});
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
test('La gráfica descarta otras monedas y regiones, fechas futuras, importes inválidos y duplicados sin inventar puntos',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage();await page.clock.setFixedTime(new Date('2026-12-06T18:00:00Z'));await page.route('**/api/**',r=>r.fulfill({json:[]}));await page.goto('http://127.0.0.1:'+server.address().port);
  const result=await page.evaluate(()=>{const q={id:'a',title:'Juego',store:'Tienda',currency:'MXN',region:'MX',history:{points:[{date:'2026-01-01',min:10,max:10},{date:'2026-12-07',min:20,max:20},{date:'2026-12-06',min:0,max:0},{date:'2026-12-05',min:-1,max:10}]}};return historySeries([q,q,{...q,id:'other',currency:'USD'},{...q,id:'other-region',region:'US'}],{currency:'MXN',regionCode:'MX'});});
  assert.equal(result.length,1);assert.deepEqual(result[0].points,[{date:'2026-12-06',min:0,max:0}]);
  const html=await page.evaluate(()=>observedPriceHistories([{id:'no-data',title:'Juego',store:'Tienda',currency:'MXN',price:100}], 'México'));assert(html.includes('Historial insuficiente'));assert(!html.includes('<svg'));
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
