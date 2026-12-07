const {test}=require('node:test'),assert=require('node:assert/strict');
const {createCurrentNews,rssItems,nintendoNews,sources}=require('../current-news.cjs');
const {nintendoReleases}=require('../releases.cjs');
const {renderNewsPage}=require('../news.cjs');
const {createServer}=require('../server.cjs');
const {chromium,expect}=require('@playwright/test');
const now=Date.parse('2026-12-07T22:00:00Z');
const rss=(host,title='Rayman Legends Retold: actualización')=>'<rss><item><title><![CDATA['+title+']]></title><link>https://'+host+'/article/</link><pubDate>Mon, 07 Dec 2026 18:00:00 GMT</pubDate><description><![CDATA[<script>alert(1)</script><img src="https://example.com/cover.jpg">]]></description></item></rss>';
const nintendo='<script id="__NEXT_DATA__">'+JSON.stringify({props:{pageProps:{initialApolloState:{one:{__typename:'NewsArticle',title:'Rayman Legends Retold: novedades',publishDate:'2026-12-07T18:00:00Z','url({"relative":true})':'/es-mx/whatsnew/rayman/',media:{publicId:'news/rayman'}}}}}})+'</script>';
test('Actualidad conserva atribución y fecha publicada, rechaza destinos ajenos y no convierte noticias en fechas de estreno',()=>{
 const ps=sources.find(q=>q.platform==='ps'),rows=rssItems(rss('blog.es.playstation.com'),ps,now);assert.equal(rows.length,1);assert.equal(rows[0].publishedAt,Date.parse('2026-12-07T18:00:00Z'));assert.equal(rows[0].source,'PlayStation Blog España');assert(!('start' in rows[0]));assert(!('body' in rows[0]));
 assert.equal(rssItems(rss('evil.example'),ps,now).length,0);assert.equal(rssItems(rss('blog.es.playstation.com').replace('07 Dec 2026','09 Dec 2026'),ps,now).length,0);
 assert.equal(nintendoNews(nintendo,sources[3],now)[0].platform,'switch');assert.equal(nintendoNews(nintendo,sources[3],now)[0].gameTitle,'Rayman Legends Retold');
 const q={title:'DLC confirmado',releaseDate:'2026-12-09',url:'/es-mx/store/products/dlc/',dlcType:'Expansion',eshopDetails:{productType:'DLC'}};assert.equal(nintendoReleases([q])[0].kind,'dlc');assert.equal(nintendoReleases([{...q,releaseDateDisplay:'Invierno'}]).length,0);
});
test('Cuatro fuentes comparten una consulta, caducan en caché y preservan atribución en una caída parcial',async()=>{
 let time=now,calls=0,fail=false;const load=createCurrentNews(async input=>{calls++;if(fail)throw Error('Sin red');const u=new URL(input);return new Response(u.hostname==='www.nintendo.com'?nintendo:rss(u.hostname));},{now:()=>time});
 const [a,b]=await Promise.all([load(),load()]);assert.equal(calls,4);assert.equal(a,b);assert.equal(a.items.length,4);await load();assert.equal(calls,4);time+=1800001;fail=true;const c=await load();assert(c.stale);assert(c.items.every(q=>q.stale));assert.equal(c.items[0].publishedAt,a.items[0].publishedAt);assert(c.sources.every(q=>q.status==='unavailable'));
});
test('Agenda y actualidad conectan comparador, filtros y portadas sin desbordar en móvil',async()=>{
 const server=createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({channel:'chrome',headless:true});
 try{const root='http://127.0.0.1:'+server.address().port,page=await browser.newPage({viewport:{width:1366,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/calendario*',r=>r.fulfill({contentType:'text/html',body:renderNewsPage('/calendario',new Date(now))}));
 await page.route('**/api/**',route=>{const path=new URL(route.request().url()).pathname;if(path==='/api/current-news')return route.fulfill({json:{items:sources.map(s=>({title:'Novedades de Rayman Legends Retold',gameTitle:'Rayman Legends Retold',platform:s.platform,language:s.language,source:s.name,publishedAt:now-1000,url:s.url,image:'/assets/brand/radarplay.svg'})),sources:[],checkedAt:now}});if(path==='/api/releases')return route.fulfill({json:{items:[{title:'Expansión confirmada',start:'2026-12-09',platforms:['switch'],kind:'dlc',source:'Nintendo México',url:'https://www.nintendo.com/es-mx/store/products/expansion/',image:'https://assets.nintendo.com/cover.jpg'}],sources:[],checkedAt:now}});return route.fulfill({json:[]});});
 await page.goto(root+'/calendario?dia=2026-12-09&plataforma=switch');await expect(page.locator('#newsCalendarPlatform')).toHaveValue('switch');await expect(page.locator('#newsDayEvents')).toContainText('Expansión confirmada');await page.getByRole('button',{name:/🧩 DLC/}).click();await expect(page.locator('#newsDayEvents .news-event')).toHaveCount(1);const compare=page.locator('#newsDayEvents .news-compare-link');await expect(compare).toHaveAttribute('href',/plataforma=switch/);await expect(compare).toHaveAttribute('href',/buscar=Expansi/);
 await page.locator('.news-jumps a[href="#actualidad"]').click();await expect(page.locator('.current-news-card')).toHaveCount(4);await page.locator('#currentNewsPlatform').selectOption('ps');await expect(page.locator('.current-news-card')).toHaveCount(1);await expect(page.locator('.current-news-card')).toContainText('PlayStation Blog España');await expect(page.locator('.current-news-card a').last()).toHaveAttribute('href',/plataforma=ps/);
 await page.screenshot({path:'test-results/lot5-current-desktop.png'});for(const width of [390,320]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:'test-results/lot5-current-'+width+'.png'});}
 assert.deepEqual(errors,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));}
});
