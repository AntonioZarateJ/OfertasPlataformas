const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {createServer}=require('../server.cjs');
test('Páginas de 100 en cuatro plataformas: cursores, caché, filtros, final, DOM limitado y panel sin superposición',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({viewport:{width:1366,height:900},reducedMotion:'reduce'}),errors=[],calls=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(!u.pathname.startsWith('/api/'))return r.continue();let body={};
 if(u.pathname==='/api/exchange-rates')body={rates:{USD:1,MXN:20}};
 if(u.pathname==='/api/stores')body=[{storeID:'7',storeName:'GOG'}];
 if(['/api/deals','/api/console-catalog'].includes(u.pathname)){
  const pc=u.pathname==='/api/deals',platform=pc?'pc':u.searchParams.get('platform'),cursor=pc?Number(u.searchParams.get('pageNumber')):Number(JSON.parse(u.searchParams.get('cursor')||'{}').offset||0),offset=pc?cursor*60:cursor;
  calls.push({platform,offset});const items=Array.from({length:Math.min(60,350-offset)},(_,i)=>{const n=offset+i+1,type=n%10===0?'addon':n%10===1?'edition':'base',title='Juego '+n+(type==='edition'?' Deluxe Edition':type==='addon'?' - DLC':'');return pc?{gameID:String(n),dealID:'d'+n,title,storeID:'7',salePrice:String(n),normalPrice:String(n*2),savings:'50',steamRatingPercent:'90',thumb:origin+'/assets/brand/radarplay.svg'}:{id:String(n),title,store:'Tienda '+platform,kind:'official',productType:type==='addon'?'addon':'game',variantType:type,price:n*20,regular:n*40,discount:50,currency:'MXN',image:origin+'/assets/brand/radarplay.svg',url:'https://example.test/game',edition:platform};});
  body=pc?items:{platform,region:'MX',items,sources:[],scope:'Prueba',checkedAt:Date.now(),next:offset+60<350?{offset:offset+60}:null};
 }
 return r.fulfill({json:body});});
 await page.goto(origin+'/?plataforma=pc');const cards=page.locator('#gamesGrid>.steam-card');await expect(cards).toHaveCount(60);
 for(const platform of ['pc','xbox','ps','switch']){
  if(platform!=='pc'){await page.locator('[data-ecosystem='+platform+']').click();await expect(cards).toHaveCount(60);await page.locator('#catalogBrowseMode').selectOption('pages');}else await page.locator('#catalogBrowseMode').selectOption('pages');
  await expect(cards).toHaveCount(100);await expect(page.locator('#catalogPages')).toHaveAttribute('aria-busy','false');await expect(page.locator('#catalogPageLast')).toBeDisabled();
  await page.locator('#catalogPageNext').click();await expect(page.locator('#catalogPageNumbers [aria-current=page]')).toHaveText('2');await expect(cards).toHaveCount(100);await expect(cards.first()).toContainText('Juego 101');
  const before=calls.length;await page.locator('#catalogPageFirst').click();await expect(cards.first()).toContainText('Juego 1');assert.equal(calls.length,before);
  await page.locator('#catalogExplorerFilters>summary').click();await expect(page.locator('#catalogKind')).toBeVisible();
  const panel=await page.locator('.catalog-filter-content').boundingBox(),card=await cards.first().boundingBox();assert(card.y>=panel.y+panel.height-1,'El panel desplaza las tarjetas');
  if(platform==='pc'){await page.screenshot({path:'test-results/catalog-filters-unified-pc.png'});await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:'test-results/catalog-filters-unified-pc-mobile.png'});await page.setViewportSize({width:1366,height:900});}
  await page.locator('#catalogKind').selectOption('base');await expect(cards).toHaveCount(100);await expect(page.locator('#catalogPageNumbers [aria-current=page]')).toHaveText('1');assert.equal(calls.length,before);
  await page.locator('#catalogPanelReset').click();await expect(cards).toHaveCount(100);
  await page.locator('#catalogPageNext').click();await page.locator('#catalogPageNext').click();await expect(page.locator('#catalogPageNumbers [aria-current=page]')).toHaveText('3');await expect(cards).toHaveCount(100);
  await page.locator('#catalogPageNext').click();await expect(page.locator('#catalogPageNumbers [aria-current=page]')).toHaveText('4');await expect(cards).toHaveCount(50);await expect(page.locator('#catalogPageNext')).toBeDisabled();
  const done=calls.length;await page.locator('#catalogPageFirst').click();await page.locator('#catalogPageLast').click();await expect(cards).toHaveCount(50);assert.equal(calls.length,done);assert.equal(calls.filter(q=>q.platform===platform).length,6);
  await page.locator('#catalogBrowseMode').selectOption('batch');await expect(cards).toHaveCount(350);
 }
 await page.locator('#catalogExplorerFilters>summary').click();await page.locator('#catalogExplorer').scrollIntoViewIfNeeded();await page.screenshot({path:'test-results/catalog-filters-unified-desktop.png'});
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);if(width===390)await page.screenshot({path:'test-results/catalog-filters-unified-mobile.png'});}
 assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
test('Filtros sin coincidencias limitan consultas; cambiar plataforma cancela la página anterior y conserva el modo',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({channel:'chrome',headless:true});
 try{const page=await browser.newPage({reducedMotion:'reduce'}),errors=[];let pcCalls=0,delay=false;page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{const u=new URL(r.request().url());if(u.origin!==origin)return r.abort();if(!u.pathname.startsWith('/api/'))return r.continue();let body={};
  if(u.pathname==='/api/deals'){pcCalls++;if(delay)await new Promise(resolve=>setTimeout(resolve,400));const offset=Number(u.searchParams.get('pageNumber'))*60;body=Array.from({length:60},(_,i)=>({gameID:String(offset+i+1),title:'PC '+(offset+i+1),storeID:'7',dealID:'d'+(offset+i),salePrice:'20',normalPrice:'40',savings:'50',thumb:origin+'/assets/brand/radarplay.svg'}));}
  if(u.pathname==='/api/exchange-rates')body={rates:{USD:1,MXN:20}};
  if(u.pathname==='/api/console-catalog'){const platform=u.searchParams.get('platform'),offset=Number(JSON.parse(u.searchParams.get('cursor')||'{}').offset||0);body={platform,region:'MX',checkedAt:Date.now(),sources:[],scope:'Prueba',next:offset<120?{offset:offset+60}:null,items:Array.from({length:60},(_,i)=>({id:String(offset+i),title:platform+' '+(offset+i),store:'Oficial',kind:'official',productType:'game',price:20,regular:40,discount:50,currency:'MXN',image:origin+'/assets/brand/radarplay.svg',url:'https://example.test/game'}))};}
  await r.fulfill({json:body}).catch(()=>{});
 });
 await page.goto(origin+'/?plataforma=pc');await expect(page.locator('#gamesGrid>.steam-card')).toHaveCount(60);await page.locator('#catalogExplorerFilters>summary').click();await page.locator('#catalogPriceMax').fill('1');await page.locator('#catalogBrowseMode').selectOption('pages');await expect(page.locator('#catalogPages')).toHaveAttribute('aria-busy','false');assert.equal(pcCalls,5);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));await expect(page.locator('#catalogLocalEmpty')).toBeVisible();await expect(page.locator('#catalogPageStatus')).toContainText('parcial');await expect(page.locator('#catalogPageLast')).toBeDisabled();
 await page.locator('#catalogPanelReset').click();await expect(page.locator('#gamesGrid>.steam-card')).toHaveCount(100);await expect(page.locator('#catalogPageNumbers [aria-current=page]')).toHaveText('1');
 delay=true;await page.locator('#catalogPageNext').click();await page.locator('#catalogPageNext').click();await page.locator('#catalogPageNext').click();await page.locator('[data-ecosystem=xbox]').click();
 await expect(page.locator('#gamesGrid>.steam-card')).toHaveCount(100);await expect(page.locator('#gamesGrid')).toContainText('xbox');await expect(page.locator('#gamesGrid')).not.toContainText('PC ');await expect(page.locator('#catalogBrowseMode')).toHaveValue('pages');
 for(const platform of ['ps','switch']){await page.locator('[data-ecosystem='+platform+']').click();await expect(page.locator('#gamesGrid>.steam-card')).toHaveCount(100);await expect(page.locator('#gamesGrid')).toContainText(platform);}
 await page.locator('#catalogBrowseMode').selectOption('batch');await expect(page.locator('#loadMoreBtn')).toBeVisible();assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
