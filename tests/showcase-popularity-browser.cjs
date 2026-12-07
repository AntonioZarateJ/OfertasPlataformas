const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server.cjs');
test('Portada muestra el motivo real y arte HD; respuestas antiguas de PC no sustituyen Xbox o PlayStation',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true,channel:'chrome'});
 try{const page=await browser.newPage({viewport:{width:1366,height:1000},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin){if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><rect width="1600" height="900" fill="#246378"/></svg>'});return route.abort();}if(!u.pathname.startsWith('/api/'))return route.continue();
   if(u.pathname==='/api/showcase-featured'){const platform=u.searchParams.get('platform'),region=u.searchParams.get('region');if(platform==='pc')await new Promise(r=>setTimeout(r,350));return route.fulfill({json:{platform,region,checkedAt:Date.now(),activity:[],items:[{id:'123',title:platform==='pc'?'Popular de PC':'Grand Theft Auto VI',store:platform==='pc'?'Steam':platform==='ps'?'PlayStation Store':'Xbox Store',price:300,regular:500,currency:region==='MX'?'MXN':'USD',image:'https://images.example.test/small.jpg',heroImage:'https://images.example.test/hero.jpg',discovery:platform==='pc'?{kind:'players',count:120000,source:'Steam Charts',checkedAt:Date.now()}:{kind:'editorial',priority:1,source:'Selección RadarPlay'},productType:'game',variantType:'base',url:'https://store.example.test/game'}]}});}
   if(u.pathname==='/api/home-showcase')return route.fulfill({json:{upcoming:[],recent:[]}});
   return route.fulfill({json:['/api/deals','/api/stores','/api/giveaways'].includes(u.pathname)?[]:{}});
  });
  await page.goto(origin);await page.locator('[data-ecosystem=ps]').click();await expect(page.locator('.showcase-copy h2')).toHaveText('Grand Theft Auto VI');await expect(page.locator('.showcase-reason')).toHaveText('En el foco · selección RadarPlay');await page.waitForTimeout(500);await expect(page.locator('.showcase-stage')).toHaveAttribute('data-platform','ps');await expect(page.locator('.showcase-copy h2')).toHaveText('Grand Theft Auto VI');
  await page.locator('[data-ecosystem=pc]').click();await expect(page.locator('.showcase-copy h2')).toHaveText('Popular de PC');await expect(page.locator('.showcase-reason')).toContainText('120,000 jugando');await expect(page.locator('.showcase-art')).toHaveAttribute('src','https://images.example.test/hero.jpg');await expect.poll(()=>page.locator('.showcase-art').evaluate(e=>e.naturalWidth)).toBe(1600);
  await page.locator('#regionSelect').selectOption('US');await expect(page.locator('.showcase-price')).toContainText('USD');assert.equal(await page.locator('.showcase-copy h2').textContent(),'Popular de PC');
  await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
