const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server.cjs');
test('HOME busca en cuatro plataformas, reutiliza sugerencias al pulsar Enter y restaura navegación, región y móvil',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',headless:true});
 const stores={pc:'Steam',xbox:'Xbox Store',ps:'PlayStation Store',switch:'Nintendo eShop'},names={pc:'PC',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'};let releaseSwitch,releaseOld;
 const switchGate=new Promise(r=>releaseSwitch=r),oldGate=new Promise(r=>releaseOld=r),calls=[],errors=[];
 try{const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'});page.on('pageerror',e=>errors.push(e.message));
 const items=(p,region,q)=>[0,1].map(i=>({id:p==='pc'?String(620+i):p+i,title:q+(i?' Deluxe':''),price:100+i*50,regular:200,currency:region==='US'?'USD':'MXN',store:stores[p],kind:'official',edition:names[p],productType:'game',image:'/assets/brand/radarplay.svg',url:'https://example.com/game'}));
 await page.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin)return route.abort();if(!u.pathname.startsWith('/api/'))return route.continue();
 if(u.pathname==='/api/console-catalog'){
  const p=u.searchParams.get('platform'),region=u.searchParams.get('region'),q=u.searchParams.get('q');calls.push({p,region,q});if(q==='Mario'&&p==='switch')await switchGate;if(q==='lento')await oldGate;
  if(q==='sin resultados'&&p==='ps')return route.fulfill({status:503,json:{error:'Proveedor en pausa'}}).catch(()=>{});
  const rows=q==='sin resultados'?[]:items(p,region,q);return route.fulfill({json:{platform:p,region,items:[...rows,...rows.slice(0,1),...(p==='ps'&&region==='MX'?[{...rows[0],id:'wrong-currency',title:'Otra región',currency:'USD'}]:[])],sources:[],next:null}}).catch(()=>{});
 }
 if(u.pathname==='/api/console-comparison'){const p=u.searchParams.get('platform'),region=u.searchParams.get('region');return route.fulfill({json:{platform:p,region,title:u.searchParams.get('title'),offers:[{...items(p,region,u.searchParams.get('title'))[0],id:u.searchParams.get('id')}],editions:[],sources:[],otherEditions:[],addOns:[]}});}
 if(u.pathname==='/api/catalog-index')return route.fulfill({json:{indexed:true,items:[],total:0,page:1,pages:1,currency:'MXN',status:{complete:true,stored:0}}});
 if(u.pathname==='/api/stores')return route.fulfill({json:[]});return route.fulfill({json:{items:[],sources:[],days:[],rates:{USD:1,MXN:20},platform:u.searchParams.get('platform'),region:'MX'}});
 });
 await page.goto(origin);const input=page.locator('#predictiveSearchInput'),dropdown=page.locator('#searchDropdown'),root=page.locator('#homeSearchChoices');assert.equal(calls.length,0);
 await input.fill('M');await input.fill('Mar');await input.fill('Mario');await expect(dropdown.locator('.suggestion-row')).toHaveCount(6);for(const p of ['pc','xbox','ps'])await expect(dropdown.locator('.home-'+p).first()).toContainText(names[p]);assert.equal(calls.length,4);
 await input.press('Enter');await expect(root.locator('#homeSearchTitle')).toContainText('Mario');await expect(root.locator('[data-home-search-platform]')).toHaveCount(4);await expect(root.locator('[data-home-search-platform=switch]')).toContainText('Buscando');releaseSwitch();await expect(root.locator('.home-result-card')).toHaveCount(8);assert.equal(calls.length,4,'Enter comparte la consulta de las sugerencias');await expect(dropdown).toBeHidden();await expect(root).not.toContainText('Otra región');await expect(page).toHaveURL(/buscar=Mario/);
 for(const width of [1440,390,320]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'test-results/home-search-'+width+'.png'});}
 await root.locator('[data-home-search-platform=xbox] a').click();await expect(page.locator('html')).toHaveAttribute('data-platform','xbox');await page.goBack();await expect(root.locator('.home-result-card')).toHaveCount(8);await expect(input).toHaveValue('Mario');
 await page.setViewportSize({width:1440,height:1000});await page.locator('#regionSelect').selectOption('US');await expect(root.locator('.home-result-card')).toHaveCount(8);await expect(root.locator('.home-search-summary')).toContainText('Estados Unidos');await expect(root.locator('.suggestion-price').first()).toContainText('USD');
 await input.fill('lento');await expect.poll(()=>calls.some(c=>c.q==='lento')).toBe(true);await input.fill('rápido');await expect(dropdown.locator('.suggestion-row')).toHaveCount(8);await expect(dropdown.locator('.suggestion-row').first()).toContainText('rápido');releaseOld();await input.press('ArrowDown');await input.press('Enter');await expect(page.locator('#consoleComparison')).toBeVisible();await expect(page.locator('#consoleComparisonTitle')).toContainText('rápido');await page.keyboard.press('Escape');
 await input.fill('sin resultados');await input.press('Enter');await expect(root).toContainText('Consulta parcial');await expect(root.locator('[data-home-search-platform=ps]')).toContainText('No pudimos consultar');await expect(root.locator('.home-result-card')).toHaveCount(0);
 await page.locator('.radar-brand-link').click();await expect(input).toHaveValue('');await expect(root).toBeHidden();assert.deepEqual(errors,[]);
 }finally{releaseSwitch();releaseOld();await browser.close();await new Promise(r=>server.close(r));}
});
