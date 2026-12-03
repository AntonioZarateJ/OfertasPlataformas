const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {parse}=require('acorn');
const {stripJavaScript}=require('../scripts/strip-comments.cjs');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
test('La limpieza conserva URLs, expresiones regulares y saltos de línea sin dejar comentarios públicos',()=>{
 const input='const url="https://example.test/a//b"; /* explicación */ const pattern=/\\/\\//;\nfunction f(){return /* salto\nreal */ 4;} // fin\n';
 const result=stripJavaScript(input);assert(result.includes('https://example.test/a//b'));const comments=[];parse(result,{ecmaVersion:'latest',onComment:comments});assert.equal(comments.length,0);
 const base=path.resolve(__dirname,'../assets/js');for(const file of fs.readdirSync(base).filter(name=>name.endsWith('.js'))){const found=[];parse(fs.readFileSync(path.join(base,file),'utf8'),{ecmaVersion:'latest',onComment:found});assert.equal(found.length,0,file);}
 for(const file of ['index.html','radar-mexico.html'])assert(!fs.readFileSync(path.resolve(__dirname,'..',file),'utf8').includes('<!--'));
});
test('Nieve visible, gorro, borde nevado y regreso al inicio funcionan en PC y móvil durante todo el año',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date('2026-12-03T18:00:00Z'));
  await page.route('**/api/**',r=>r.fulfill({json:new URL(r.request().url()).pathname==='/api/deals'?Array.from({length:40},(_,i)=>({gameID:String(i+1),title:'Juego '+(i+1),storeID:'7',dealID:'d'+i,salePrice:'10',normalPrice:'20',savings:'50'})):[]}));
  await page.goto('http://127.0.0.1:'+server.address().port);await expect(page.locator('.pc-game-card')).toHaveCount(40);
  await expect(page.locator('.seasonal-tree')).toHaveCount(0);await expect(page.locator('.seasonal-hat')).toBeVisible();await expect.poll(()=>page.locator('.seasonal-hat').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0);await expect(page.locator('.seasonal-roof')).toBeVisible();await expect(page.locator('.seasonal-snow span')).toHaveCount(24);
  await expect(page.locator('.back-to-top')).toBeHidden();await page.screenshot({path:'test-results/holiday-header-desktop.png'});
  for(const width of [1366,390,320]){await page.setViewportSize({width,height:844});await page.emulateMedia({reducedMotion:'reduce'});await page.evaluate(()=>scrollTo(0,1500));await expect(page.locator('.back-to-top')).toBeVisible();await page.evaluate(()=>document.getElementById('cloudConfigModal').classList.remove('hidden-el'));await expect(page.locator('.back-to-top')).toBeHidden();await page.evaluate(()=>document.getElementById('cloudConfigModal').classList.add('hidden-el'));await page.locator('.back-to-top').click();await expect.poll(()=>page.evaluate(()=>scrollY)).toBe(0);await expect(page.locator('.back-to-top')).toBeHidden();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await page.emulateMedia({reducedMotion:'no-preference'});await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-results/holiday-header-mobile.png'});
  const comments=await page.evaluate(()=>{let count=0;const walker=document.createTreeWalker(document,NodeFilter.SHOW_COMMENT);while(walker.nextNode())count++;return count;});assert.equal(comments,0);
  await page.clock.setFixedTime(new Date('2027-02-01T18:00:00Z'));await page.reload();await expect(page.locator('.seasonal-hat,.seasonal-roof')).toHaveCount(0);await page.evaluate(()=>scrollTo(0,1500));await expect(page.locator('.back-to-top')).toBeVisible();assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
