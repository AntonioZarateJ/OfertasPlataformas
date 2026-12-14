const {renderGiftcardsPage}=require('./giftcards-page.cjs');
const {createGiftcards}=require('./giftcards.cjs');
const {createFreePromotions}=require('./free-promotions.cjs');
const {createEpicCatalog}=require('./epic-catalog.cjs');
const {mergePCQuotes}=require('./pc-regional-quotes.cjs');
const {createPCRetailerOffers}=require('./pc-retailer-offers.cjs');
const {createStoreOffers}=require('./store-offers.cjs');
const {compatibleOffer}=require('./commerce-rules.cjs');
const http = require('node:http');
const {gzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {renderLegalPage} = require('./legal.cjs');
const {renderPriceReport} = require('./price-report.cjs');
const {recordHistory} = require('./price-history.cjs');
const {renderNewsPage, renderNewsFeed, feedPath} = require('./news.cjs');
const {renderMerchantPage,merchantRedirect,merchantPaths}=require('./merchant-pages.cjs');
const {agendaSummary}=require('./agenda-summary.cjs');
const {homeShowcase}=require('./home-showcase.cjs');
const {createShowcaseFeatured}=require('./showcase-featured.cjs');
const {prepareHTML}=require('./adsense.cjs');
const {createPCSearch}=require('./pc-search.cjs');
const {createReleases}=require('./releases.cjs');
const {createCurrentNews}=require('./current-news.cjs');
const {createMembershipOffers}=require('./membership-offers.cjs');
const {acceptsGzip, createStaticAssetCache} = require('./static-assets.cjs');
const {validateQuery,securityHeaders,createApiGuard,publicFirebaseConfig}=require('./security.cjs');
const {createPublicFetch}=require('./public-fetch.cjs');
const {BoundedCache}=require('./bounded-cache.cjs');
const {createCatalogIndex}=require('./catalog-index.cjs');
const {createAccessCatalog}=require('./access-catalog.cjs');
const {createAccessSnapshots}=require('./access-snapshots.cjs');
const {createIndexProviders}=require('./catalog-index-providers.cjs');
const { consoleCatalog } = require('./console-sources.cjs');
const { rememberCatalog, compareGame } = require('./console-comparison.cjs');

const { createCheapSharkClient } = require('./cheapshark-client.cjs');
const {productIdentity}=require('./commerce-rules.cjs');
const {createPartnerFeeds}=require('./partner-feeds.cjs');
const {readCoupons,applyCoupon}=require('./coupons.cjs');
const {createFanaticalFeed}=require('./fanatical-feed.cjs');
const {createCouponCatalog}=require('./coupon-catalog.cjs');
const {createCouponUpdater}=require('./coupon-updater.cjs');
const {createCommerceSnapshots}=require('./commerce-snapshots.cjs');
const {renderCouponPage}=require('./coupon-page.cjs');
const {createProductPages,steamQuote}=require('./product-pages.cjs');
const {createPriceAlerts}=require('./price-alerts.cjs');
const {alertHTTP,unsubscribePage}=require('./commerce-http.cjs');
const {loadSteamEditions}=require('./steam-editions.cjs');
const {createSteamCatalog}=require('./steam-catalog.cjs');
const { discountPosition } = require('./discount-position.cjs');
const root = __dirname;
const publicPages = new Set(['index.html', 'como-comparamos.html', 'radar-mexico.html', 'ads.txt']);
const upstreams = {
    '/api/steam-prices': ['https://store.steampowered.com/api/appdetails?cc=mx&filters=price_overview', 60000],
    '/api/deals': ['https://www.cheapshark.com/api/1.0/deals', 60000],
    '/api/games': ['https://www.cheapshark.com/api/1.0/games', 60000],
    '/api/stores': ['https://www.cheapshark.com/api/1.0/stores', 3600000],
    '/api/exchange-rates': ['https://open.er-api.com/v6/latest/USD', 3600000],
    '/api/free-to-play': ['https://www.freetogame.com/api/games?platform=windows&sort-by=popularity', 3600000],
    '/api/giveaways': ['https://www.gamerpower.com/api/giveaways?type=game', 60000]
};

function createServer({ fetchImpl = fetch, limits = {},alertService=null,productService=null,indexService=null,indexOptions={},resumeIndex=false,fanaticalOptions={},couponUpdaterService=null } = {}) {
    const directFetch=fetchImpl;
    fetchImpl=createPublicFetch(fetchImpl);
    const steamCatalog=createSteamCatalog(fetchImpl);
    const steamSearch=createPCSearch(steamCatalog,fetchImpl);
    const releases=createReleases(fetchImpl,{snapshots:resumeIndex?createCommerceSnapshots({file:indexOptions.file||process.env.CATALOG_DB_PATH}):null,serveStale:resumeIndex});
    const currentNews=createCurrentNews(fetchImpl);
    const membershipOffers=createMembershipOffers(fetchImpl);
    const giftcards=createGiftcards({fetchImpl,membershipOffers,snapshots:resumeIndex?createCommerceSnapshots({file:indexOptions.file||process.env.CATALOG_DB_PATH}):null});
    const showcaseFeatured=createShowcaseFeatured({fetchImpl,consoleCatalog});
    let releasesWire;const accessWire=new BoundedCache({maxEntries:24,maxBytes:8*1024*1024});
    const trustProxy=process.env.TRUST_PROXY==='1';
    const admit=createApiGuard({trustProxy,...limits});
    const cache = new BoundedCache();
    const staticAsset = createStaticAssetCache();
    const positions=new Map();
    const firebaseConfig=publicFirebaseConfig();
    const cheapsharkFetch=createCheapSharkClient(fetchImpl);
    const pending = new Map();
    const fanatical=createFanaticalFeed({...fanaticalOptions,fetchImpl:directFetch});
    const freePromotions=createFreePromotions({fetchImpl,snapshots:resumeIndex?createCommerceSnapshots({file:indexOptions.file||process.env.CATALOG_DB_PATH}):null});
    const epic=createEpicCatalog({fetchImpl,snapshots:resumeIndex?createCommerceSnapshots({file:indexOptions.file||process.env.CATALOG_DB_PATH}):null});
    const baseIndexProvider=createIndexProviders({cheapsharkFetch,consoleCatalog,steamCatalog});
    const catalogIndex=indexService||createCatalogIndex({...indexOptions,jobsFor:platform=>[...(platform==='pc'?['cheapshark','steam','epic','partners']:['official','external','partners']),...(fanatical.configured?['fanatical']:[])],loadPage:async args=>args.job==='epic'?epic.page(args):args.job==='partners'?(args.q?{...await partnerSearch(args.platform,args.region,args.q),next:null}:{items:[],next:null}):args.job==='fanatical'?(args.q?{...await fanatical.search(args.platform,args.region,args.q),next:null}:fanatical.page(args)):baseIndexProvider(args)});
    const storeOffers=createStoreOffers({fetchImpl,snapshots:resumeIndex?createCommerceSnapshots({file:indexOptions.file||process.env.CATALOG_DB_PATH}):null});
    const pcRetailers=createPCRetailerOffers({fetchPrices:cheapsharkFetch,details:cheapsharkGame,storeNames,convert:(items,region)=>storeOffers.convertQuotes(items,region)});
    const partners=createPartnerFeeds({fetchImpl:directFetch});
    const accessCatalog=createAccessCatalog({fetchImpl,snapshots:resumeIndex?createAccessSnapshots({file:indexOptions.file||process.env.CATALOG_DB_PATH}):null,serveStale:resumeIndex,artwork:async title=>{
        const titleKey=value=>String(value||'').normalize('NFD').replace(/[^a-z0-9]/gi,'').toLowerCase(),key='access-art:'+titleKey(title),hit=cache.get(key);if(hit?.expires>Date.now())return hit.data;
        return shared(key,async()=>{const r=await cheapsharkFetch('https://www.cheapshark.com/api/1.0/games?'+new URLSearchParams({title,limit:'5'}),{signal:AbortSignal.timeout(4000)});if(!r.ok)return '';const rows=await r.json(),game=Array.isArray(rows)?rows.find(q=>titleKey(q.external)===titleKey(title)):null;const image=game&&/^\d+$/.test(game.steamAppID||'')?'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'+game.steamAppID+'/header.jpg':game?.thumb||'';cache.set(key,{data:image,expires:Date.now()+6*3600000});return image;});
    }});
    const couponUpdater=couponUpdaterService||(resumeIndex?createCouponUpdater({fetchImpl:directFetch,snapshots:createCommerceSnapshots({file:indexOptions.file||process.env.CATALOG_DB_PATH})}):null);
    const couponCatalog=createCouponCatalog({fanatical,partners,updater:couponUpdater});
    const couponList=()=>readCoupons();
    async function partnerSearch(platform,region,query){const results=await Promise.allSettled([partners.search(platform,region,query),storeOffers.search(platform,region,query),platform==='pc'?pcRetailers(region,query):Promise.resolve({items:[],sources:[]}),query?fanatical.search(platform,region,query):Promise.resolve({items:[],sources:[]}),platform==='pc'&&query?epic.search(region,query):Promise.resolve({items:[],sources:[]})]);return {items:mergePCQuotes(results.flatMap(r=>r.status==='fulfilled'?decorate(r.value.items,platform,region):[])),sources:results.flatMap(r=>r.status==='fulfilled'?r.value.sources:[])};}
    const decorate=(quotes,platform,region)=>{const coupons=couponList();return (quotes||[]).map(q=>applyCoupon(q,platform,region,coupons));};
    async function pcSearch(title,region){const [data,other]=await Promise.all([steamSearch(title,region),epic.search(region,title)]);return {...data,items:decorate([...data.items,...other.items],'pc',region),sources:[...(data.sources||[]),...other.sources]};}
    async function regionalCatalog(platform,region,query,options={}){
        if(options.source==='official'||options.cursor&&Object.keys(options.cursor).length)return consoleCatalog(platform,region,query,options);
        const [result,more]=await Promise.all([consoleCatalog(platform,region,query,options),partnerSearch(platform,region,query)]);
        return {...result,items:[...result.items,...more.items],sources:[...result.sources,...more.sources]};
    }
    async function comparison(platform,region,title,id,store,options={}){
        const result=await compareGame(platform,region,title,id,store,{...options,catalog:regionalCatalog});
        return {...result,offers:decorate(result.offers,platform,region)};
    }
    async function cheapsharkGame(id){
        const key='public-game:'+id,hit=cache.get(key);if(hit?.expires>Date.now())return hit.data;
        return shared(key,async()=>{const r=await cheapsharkFetch('https://www.cheapshark.com/api/1.0/games?id='+encodeURIComponent(id),{signal:AbortSignal.timeout(6500)});if(!r.ok)throw Error('Comparador no disponible');const data=await r.json();cache.set(key,{data,expires:Date.now()+300000});return data;});
    }
    async function storeNames(){const key='store-names',hit=cache.get(key);if(hit?.expires>Date.now())return hit.data;try{const r=await cheapsharkFetch('https://www.cheapshark.com/api/1.0/stores',{signal:AbortSignal.timeout(5000)});if(!r.ok)return {};const rows=await r.json();const data=Object.fromEntries(rows.map(s=>[s.storeID,s.storeName]));cache.set(key,{data,expires:Date.now()+3600000});return data;}catch{return {};}}
    async function enhanceGame(data,region){if(!data?.info?.title)return data;const more=await partnerSearch('pc',region,data.info.title);return {...data,partnerOffers:decorate(more.items.filter(q=>q.comparisonSource!=='cheapshark'&&productIdentity(q.title)===productIdentity(data.info.title)),'pc',region)};}
    const products=productService||createProductPages({compare:comparison,pcSearch,cheapshark:cheapsharkGame,storeNames,partnerSearch,fetchImpl,convertQuotes:(items,region)=>storeOffers.convertQuotes(items,region),epicGet:async(id,region)=>(await epic.get(id,region))?.quote,observe:(offers,region,source)=>recordHistory(source==='cheapshark'?'pc|'+region+'|cheapshark':'pc|'+region,offers)});
    const priceAlerts=alertService||createPriceAlerts({fetchImpl:directFetch,resolveQuote:async p=>{
        if(p.source==='cheapshark'){const data=await cheapsharkGame(p.id),deal=data.deals?.find(d=>String(d.storeID)===p.storeID);return deal?{id:p.id,title:data.info?.title||p.title,store:p.store,currency:'USD',price:Number(deal.price)}:null;}
        if(p.source==='steam')return steamQuote(p.id,p.region,fetchImpl);
        const data=await comparison(p.platform,p.region,p.title,p.id,p.store);return data.offers.find(q=>String(q.id)===p.id&&q.store===p.store&&q.currency===p.currency);
    }});

    function shared(key, load) {
        if (!pending.has(key)) {
            const work = Promise.resolve().then(load).finally(() => {
                if (pending.get(key) === work) pending.delete(key);
            });
            pending.set(key, work);
        }
        return pending.get(key);
    }
    const reply = (res, status, data) => {
        if(res.destroyed||res.writableEnded)return;
        res.removeHeader('Content-Encoding'); res.removeHeader('Content-Length'); res.removeHeader('ETag');
        if(status===429||status===503&&data.retryAfter)res.setHeader('Retry-After',String(data.retryAfter||30));
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(data));
    };
    const server=http.createServer({maxHeaderSize:16384,headersTimeout:10000,requestTimeout:15000,keepAliveTimeout:5000},async (req, res) => {
        securityHeaders(res,!!req.socket.encrypted||trustProxy&&req.headers['x-forwarded-proto']==='https',firebaseConfig.authDomain);
        let release=()=>{};
        if(req.url.length>8192){reply(res,414,{error:'URL demasiado larga'});return;}
        const alertWrite=req.method==='POST'&&/^\/api\/price-alerts(?:\/(?:unsubscribe|run))?$/.test(req.url);
        if(!alertWrite&&(req.headers['transfer-encoding']||Number(req.headers['content-length']||0)>0)){res.setHeader('Connection','close');reply(res,400,{error:'No se aceptan cuerpos en estas rutas'});return;}
        if (!['GET', 'HEAD'].includes(req.method)&&!alertWrite) { res.setHeader('Allow', 'GET, HEAD'); reply(res, 405, { error: 'Método no permitido' }); return; }
        try {
            const url = new URL(req.url, 'http://localhost');
            if(['/api/price-alerts','/api/price-alerts/unsubscribe','/api/price-alerts/run'].includes(url.pathname)){
                const access=admit(req,{key:url.pathname});if(access.status){reply(res,access.status,{error:'Demasiadas solicitudes',retryAfter:access.retryAfter});return;}release=access.release;await alertHTTP(req,res,url,priceAlerts,reply);return;
            }
            if(url.pathname==='/robots.txt'){res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});res.end('User-agent: *\nDisallow: /api/\nDisallow: /alertas/\nSitemap: '+(process.env.SITE_URL||'https://salesplataforms.onrender.com')+'/sitemap.xml\n');return;}
            if(url.pathname==='/sitemap.xml'){const origin=process.env.SITE_URL||'https://salesplataforms.onrender.com';res.writeHead(200,{'Content-Type':'application/xml; charset=utf-8','Cache-Control':'public, max-age=300'});res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+['/','/radar-mexico','/suscripciones','/giftcards','/calendario','/novedades','/cupones',...merchantPaths,...products.paths()].map(p=>'<url><loc>'+origin+p.replace(/&/g,'&amp;')+'</loc></url>').join('')+'</urlset>');return;}
            if(url.pathname.startsWith('/juego/')){
                const access=admit(req,{key:url.pathname});if(access.status){reply(res,access.status,{error:'Espera un momento',retryAfter:access.retryAfter});return;}release=access.release;
                const data=await products.load(url.pathname);if(!data){res.setHeader('X-Robots-Tag','noindex');reply(res,404,{error:'No se pudo confirmar ese producto'});return;}
                if(data.path!==url.pathname){res.writeHead(301,{Location:data.path});res.end();return;}
                const page=prepareHTML(products.render(data),req.headers.host);securityHeaders(res,!!req.socket.encrypted||trustProxy&&req.headers['x-forwarded-proto']==='https',firebaseConfig.authDomain,page.nonce,page.ads);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:page.html);return;
            }
            if (url.pathname === feedPath) {
                res.writeHead(200, {'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'public, max-age=300'});
                res.end(req.method === 'HEAD' ? undefined : renderNewsFeed());
                return;
            }
            if(url.pathname==='/descubre'||url.pathname.startsWith('/descubre/')){res.writeHead(301,{Location:'/suscripciones'});res.end();return;}
            const storeRedirect=merchantRedirect(url.pathname);if(storeRedirect){res.writeHead(301,{Location:storeRedirect});res.end();return;}
            const publicPage = (url.pathname==='/alertas/cancelar'?unsubscribePage():null) ?? renderLegalPage(url.pathname) ?? renderPriceReport(url) ?? renderNewsPage(url.pathname) ?? renderGiftcardsPage(url.pathname) ?? renderMerchantPage(url.pathname) ?? renderCouponPage(url.pathname);
            if (publicPage !== null) {
                const page=prepareHTML(publicPage,req.headers.host);
                securityHeaders(res,!!req.socket.encrypted||trustProxy&&req.headers['x-forwarded-proto']==='https',firebaseConfig.authDomain,page.nonce,page.ads);
                res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'});
                res.end(req.method === 'HEAD' ? undefined : page.html); return;
            }
            if(url.pathname.startsWith('/api/')){
                if(!validateQuery(url)){reply(res,upstreams[url.pathname]||['/api/giftcards','/api/free-promotions','/api/coupons','/api/membership-offers','/api/current-news','/api/access-catalog','/api/product-detail','/api/catalog-index','/api/pc-search','/api/releases','/api/agenda','/api/deals-position','/api/console-catalog','/api/console-comparison','/api/auth-config','/api/pc-editions'].includes(url.pathname)?400:404,{error:'Parámetros inválidos'});return;}
                const access=admit(req,{key:url.pathname+'?'+url.searchParams.toString()});if(access.status){res.setHeader('X-RadarPlay-Limit','site');reply(res,access.status,{error:'Límite temporal de acceso',retryAfter:access.retryAfter||0,source:'site'});return;}
                release=access.release;
            }
            if(url.pathname==='/api/coupons'){reply(res,200,await couponCatalog.get(url.searchParams.get('region')||'MX',url.searchParams.get('platform')||'all'));return;}
            if(url.pathname==='/api/commerce-config'){reply(res,200,{coupons:couponList(),alerts:{enabled:priceAlerts.ready}});return;}
            if(url.pathname==='/api/giftcards'){const region=url.searchParams.get('region')||'MX',currency=url.searchParams.get('currency')||({MX:'MXN',US:'USD',ES:'EUR',GB:'GBP',BR:'BRL',JP:'JPY'}[region]);if(!['MX','US','ES','GB','BR','JP'].includes(region)||!['MXN','USD','EUR','GBP','BRL','JPY'].includes(currency)){reply(res,400,{error:'País o moneda inválidos'});return;}reply(res,200,await giftcards.get(region,currency,url.searchParams.get('q')||'',{brand:url.searchParams.get('brand'),type:url.searchParams.get('type'),department:url.searchParams.get('department'),preview:url.searchParams.get('preview')==='1'}));return;}
            if(url.pathname==='/api/free-promotions'){
                const platform=url.searchParams.get('platform'),region=url.searchParams.get('region');
                if(!['pc','xbox','ps','switch'].includes(platform)||!['MX','US','ES','GB','BR','JP'].includes(region)){reply(res,400,{error:'Plataforma o región inválida'});return;}
                res.setHeader('Cache-Control','no-cache');reply(res,200,await freePromotions.get(platform,region));return;
            }
            if(url.pathname==='/api/access-catalog'){
                const platform=url.searchParams.get('platform'),region=url.searchParams.get('region');
                if(!['pc','xbox','ps','switch'].includes(platform)||!['MX','US','ES','GB','BR','JP'].includes(region)){reply(res,400,{error:'Plataforma o región inválida'});return;}
                const data=await accessCatalog.get(platform,region),key=[platform,region,data.checkedAt,!!data.stale,!!data.refreshing,JSON.stringify(data.sources)].join('|');let wire=accessWire.get(key);if(!wire){const body=Buffer.from(JSON.stringify(data));wire={body,gzip:gzipSync(body),tag:'W/"'+createHash('sha256').update(body).digest('hex').slice(0,24)+'"'};wire.bytes=wire.body.length+wire.gzip.length;accessWire.set(key,wire);}
                const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=0, must-revalidate',Vary:'Accept-Encoding',ETag:wire.tag};if(req.headers['if-none-match']===wire.tag){res.writeHead(304,headers);res.end();return;}const zipped=acceptsGzip(req.headers['accept-encoding']);if(zipped)headers['Content-Encoding']='gzip';res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:zipped?wire.gzip:wire.body);return;
            }
            if(url.pathname==='/api/product-detail'){
                const pathname=url.searchParams.get('path');
                if(!pathname){reply(res,400,{error:'Ficha inválida'});return;}
                const data=await products.load(pathname);reply(res,data?200:404,data||{error:'No se pudo confirmar ese producto'});return;
            }
            if(url.pathname==='/api/releases'){
                const data=await releases();
                if(releasesWire?.data!==data){const body=Buffer.from(JSON.stringify(data));releasesWire={data,body,gzip:gzipSync(body),tag:'"'+createHash('sha256').update(body).digest('hex').slice(0,24)+'"'};}
                const zipped=acceptsGzip(req.headers['accept-encoding']);
                const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':data.refreshing||data.loading?'no-cache':'public, max-age=300','Vary':'Accept-Encoding',ETag:releasesWire.tag};
                if(req.headers['if-none-match']===releasesWire.tag){res.writeHead(304,headers);res.end();return;}
                if(zipped)headers['Content-Encoding']='gzip';
                res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:zipped?releasesWire.gzip:releasesWire.body);return;
            }
            if(url.pathname==='/api/current-news'){reply(res,200,await currentNews());return;}
            if(url.pathname==='/api/membership-offers'){const region=url.searchParams.get('region');if(!['MX','US','ES','GB','BR','JP'].includes(region)){reply(res,400,{error:'Región inválida'});return;}if(resumeIndex)accessCatalog.warmRegion(region);reply(res,200,await membershipOffers.get(region));return;}
            if(url.pathname==='/api/agenda'){reply(res,200,agendaSummary());return;}
            if(url.pathname==='/api/home-showcase'){reply(res,200,homeShowcase());return;}
            if(url.pathname==='/api/showcase-featured'){const platform=url.searchParams.get('platform'),region=url.searchParams.get('region');if(!['pc','xbox','ps','switch'].includes(platform)||!['MX','US','ES','GB','BR','JP'].includes(region)){reply(res,400,{error:'Plataforma o región inválidas'});return;}const data=await showcaseFeatured(platform,region);rememberCatalog(data);reply(res,200,data);return;}
            if(url.pathname==='/api/pc-search'){
                const q=(url.searchParams.get('q')||'').trim(),region=url.searchParams.get('region');
                if(!q||q.length>100||!['MX','US','ES','GB','BR','JP'].includes(region)){reply(res,400,{error:'Búsqueda inválida'});return;}
                const result=await pcSearch(q,region);products.remember({...result,platform:'pc'});reply(res,200,result);return;
            }
            if(url.pathname==='/api/pc-editions'){
                const appid=url.searchParams.get('appid'),region=url.searchParams.get('region');
                if(!/^\d{1,10}$/.test(appid||'')||!['MX','US','ES','GB','BR','JP'].includes(region)){reply(res,400,{error:'Juego inválido'});return;}
                const addonOffset=Number(url.searchParams.get('addonOffset')||0);
                const key='steam-editions:'+appid+':'+region+':'+addonOffset;
                if(cache.get(key)?.expires>Date.now()){reply(res,200,cache.get(key).data);return;}
                const data = await shared(key, async () => {
                    const data = await loadSteamEditions(appid,region,fetchImpl,addonOffset);
                    data.editions = await recordHistory(`pc|${region}|${appid}`, data.editions);
                    data.addOns = await recordHistory(`pc|${region}`, data.addOns||[]);
                    cache.set(key,{data,expires:Date.now()+60000}); return data;
                });
                reply(res,200,data); return;
            }
            if (url.pathname === '/api/deals-position') {
                if(!url.searchParams.has('storeID'))url.searchParams.set('storeID','1');
                if(!/^\d{1,5}$/.test(url.searchParams.get('storeID')||'')||!/^\d{1,3}$/.test(url.searchParams.get('discount')||'')||Number(url.searchParams.get('discount'))>100||[...url.searchParams].some(([k,v])=>!['discount','desc','storeID','title','onSale','steamRating','AAA'].includes(k)||v.length>250)){reply(res,400,{error:'Filtros inválidos'});return;}
                const key='position:'+url.searchParams.toString();
                if(cache.get(key)?.expires>Date.now()){reply(res,200,cache.get(key).data);return;}
                if(!positions.has(key)||positions.get(key).expires<Date.now()){
                    if(positions.size>=100)positions.delete(positions.keys().next().value);
                    positions.set(key,{state:{},expires:Date.now()+300000});
                }
                const data = await shared(key, async () => {
                    const data = await discountPosition(url.searchParams,cheapsharkFetch,positions.get(key).state);
                    if(!data.pending)cache.set(key,{data,expires:Date.now()+60000}); return data;
                });
                reply(res,200,data); return;
            }
            if (url.pathname === '/api/console-comparison') {
                const platform=url.searchParams.get('platform'), region=url.searchParams.get('region'), title=(url.searchParams.get('title')||'').trim();
                const source = url.searchParams.get('source') ?? 'all';
                if(!['pc','xbox','ps','switch'].includes(platform)||!['MX','US','ES','GB','BR','JP'].includes(region)||!title||title.length>200||!['all','official'].includes(source)){reply(res,400,{error:'Juego inválido'});return;}
                if(platform==='pc'&&(url.searchParams.get('store')==='Steam'?!/^\d{1,10}$/.test(url.searchParams.get('id')||''):!(url.searchParams.get('store')||'').trim()||(url.searchParams.get('store')||'').length>100||!/^[-a-zA-Z0-9_:]{1,240}$/.test(url.searchParams.get('id')||''))){reply(res,400,{error:'Juego de PC inválido'});return;}
                if(platform==='pc'&&source==='official'&&url.searchParams.get('store')!=='Steam'){reply(res,400,{error:'Selecciona una oferta oficial'});return;}
                const key='compare:'+url.searchParams.toString();
                if(cache.get(key)?.expires>Date.now()){reply(res,200,cache.get(key).data);return;}
                const data = await shared(key, async () => {
                    if(platform==='pc'&&url.searchParams.get('store')!=='Steam'){
                        const [more,steam]=await Promise.all([partnerSearch('pc',region,title),pcSearch(productIdentity(title),region).catch(()=>({items:[],unavailable:true}))]);const chosen=more.items.find(q=>q.id===url.searchParams.get('id')&&q.store===url.searchParams.get('store'));if(!chosen)throw Object.assign(Error('Oferta no disponible'),{status:404});const offers=mergePCQuotes([...steam.items,...more.items]).filter(q=>productIdentity(q.title)===productIdentity(chosen.title)&&compatibleOffer(q,chosen,{platform,region}));const result={title,platform,region,checkedAt:Date.now(),offers:await recordHistory('pc|'+region+'|'+productIdentity(chosen.title),offers),editions:steam.items.filter(q=>q.productType!=='addon'),addOns:[],otherEditions:[],sources:[{name:'Steam',status:steam.unavailable?'unavailable':'ok',count:steam.items.length},...more.sources],searchLinks:[],editionsStatus:'catalog'};cache.set(key,{data:result,expires:Date.now()+60000});return result;
                    }
                    if(platform==='pc'){
                        const id=url.searchParams.get('id'),[data,more]=await Promise.all([loadSteamEditions(id,region,fetchImpl),source==='official'?Promise.resolve({items:[],sources:[]}):partnerSearch('pc',region,title)]);
                        data.editions=await recordHistory('pc|'+region,data.editions);data.addOns=await recordHistory('pc|'+region,data.addOns||[]);
                        const selected=data.editions.find(e=>e.id===id),offers=await recordHistory('pc|'+region+'|'+productIdentity(selected?.title||title),[...data.editions.filter(q=>q.id===id),...more.items.filter(q=>selected&&productIdentity(q.title)===productIdentity(selected.title)&&compatibleOffer(q,selected,{platform,region}))]);
                        const result={...data,editions:decorate(data.editions,platform,region),addOns:decorate(data.addOns,platform,region),platform,region,checkedAt:Date.now(),offers:decorate(offers,platform,region),otherEditions:[],sources:[{name:'Steam',status:'ok'},...more.sources],searchLinks:[],editionsStatus:'ok'};
                        cache.set(key,{data:result,expires:Date.now()+60000});return result;
                    }
                    const data = await comparison(platform,region,title,url.searchParams.get('id'),url.searchParams.get('store'),{source});
                    cache.set(key,{data,expires:Date.now()+60000}); return data;
                });
                reply(res,200,data); return;
            }
            if(url.pathname==='/api/catalog-index'){
                const p=url.searchParams,number=(name,fallback)=>p.has(name)?Number(p.get(name)):fallback;
                const options={platform:p.get('platform')||'pc',region:p.get('region')||'MX',deals:p.get('deals')!=='0',page:number('page',1),size:number('size',100),q:(p.get('q')||'').trim(),source:p.get('source')||'all',store:p.get('store')||'all',type:p.get('type')||'all',genre:p.get('genre')||'all',rating:number('rating',0),min:number('min',null),max:number('max',null),discountMin:number('discountMin',0),discountMax:number('discountMax',100),sort:p.get('sort')||'relevance',currency:p.get('currency')||'USD'};
                if(options.q.length>150||!Number.isInteger(options.page)||options.page<1||options.page>100000||options.store.length>200||options.genre.length>60){reply(res,400,{error:'Filtros inválidos'});return;}
                const ratesKey='index-rates',saved=cache.get(ratesKey);options.rates=saved?.data||{USD:1};
                try{const preview=cache.get('search-preview:'+options.platform+'|'+options.region+'|'+options.q.toLowerCase());if(preview?.expires>Date.now())catalogIndex.seedSearch?.({...options,items:preview.items});const result=catalogIndex.query(options);const observed={platform:options.platform,region:options.region,items:result.items.filter(q=>q.id&&!q.gameID),checkedAt:result.status.updatedAt||Date.now()};rememberCatalog(observed);products.remember?.(observed);reply(res,200,result);}catch(error){reply(res,error instanceof TypeError?400:503,{error:error instanceof TypeError?'Filtros de catálogo inválidos':'La base del catálogo no está disponible'});return;}
                if(!saved||saved.expires<Date.now())void shared(ratesKey,async()=>{try{const r=await fetchImpl('https://open.er-api.com/v6/latest/USD',{signal:AbortSignal.timeout(6000)});if(!r.ok)return;const data=await r.json();if(data.rates?.USD===1){cache.set(ratesKey,{data:data.rates,expires:Date.now()+3600000});catalogIndex.saveRates(data.rates);}}catch{}});
                return;
            }
            if (url.pathname === '/api/console-catalog') {
                const platform = url.searchParams.get('platform');
                const region = url.searchParams.get('region');
                const query = (url.searchParams.get('q') || '').trim();
                if (!['pc','xbox','ps','switch'].includes(platform) || !['MX','US','ES','GB','BR','JP'].includes(region) || query.length > 100) { reply(res,400,{error:'Consulta inválida'}); return; }
                const sort = url.searchParams.get('sort') || 'relevance';
                const source = url.searchParams.get('source') || 'all';
                const onlyDeals = url.searchParams.get('deals') === '1';
                let discount=null;
                if(url.searchParams.has('discountMin')||url.searchParams.has('discountMax')){
                    const min=Number(url.searchParams.get('discountMin')),max=Number(url.searchParams.get('discountMax'));
                    if(!url.searchParams.has('discountMin')||!url.searchParams.has('discountMax')||!Number.isInteger(min)||!Number.isInteger(max)||min<0||max>100||min>max){reply(res,400,{error:'Porcentaje inválido'});return;}
                    discount={min,max};
                }
                let cursor;
                try { cursor = JSON.parse(url.searchParams.get('cursor') || '{}'); } catch { reply(res,400,{error:'Paginación inválida'});return; }
                const validCursor = cursor && typeof cursor === 'object' && !Array.isArray(cursor) && Object.keys(cursor).every(key=>['official','external'].includes(key)) && JSON.stringify(cursor).length < 6000 &&
                  (cursor.external === undefined || cursor.external === false || Number.isInteger(cursor.external) && cursor.external >= 1 && cursor.external <= 500) &&
                  (cursor.official === undefined || cursor.official === false || typeof cursor.official === 'string' && /^[A-Za-z0-9+/=]+$/.test(cursor.official) || Number.isInteger(cursor.official) && cursor.official >= 0 && cursor.official <= 1000 || typeof cursor.official === 'object' && cursor.official !== null && !Array.isArray(cursor.official) && Object.keys(cursor.official).every(key=>['offset','token'].includes(key)) && Number.isInteger(cursor.official.offset) && cursor.official.offset >= 0 && cursor.official.offset <= 100000 && typeof cursor.official.token === 'string' && cursor.official.token.length < 4000);
                if (!validCursor || !['all','official','external'].includes(source) || !['relevance','rating','priceAsc','priceDesc','discountAsc','discountDesc'].includes(sort)) { reply(res,400,{error:'Filtros inválidos'});return; }
                const key = `console:${platform}:${region}:${query}:${sort}:${source}:${onlyDeals}:${JSON.stringify(discount)}:${JSON.stringify(cursor)}`;
                if (cache.get(key)?.expires > Date.now()) { rememberCatalog(cache.get(key).data); reply(res,200,cache.get(key).data); return; }
                const data = await shared(key, async () => {
                    const options = {cursor,sort,source,onlyDeals,discount};
                    if(platform==='pc'){const [base,more]=await Promise.all([steamCatalog(region,query,options),query&&source==='all'?partnerSearch('pc',region,query):Promise.resolve({items:[],sources:[]})]);return {...base,items:mergePCQuotes([...base.items,...more.items]),sources:[...base.sources,...more.sources]};}
                    const data = await regionalCatalog(platform,region,query,options);
                    rememberCatalog(data);
                    products.remember(data);
                    if (data.sources.every(s => s.status !== 'unavailable')) cache.set(key,{data,expires:Date.now()+60000});
                    if(query&&!Object.keys(cursor).length&&source==='all'&&!onlyDeals&&!discount)cache.set('search-preview:'+platform+'|'+region+'|'+query.toLowerCase(),{items:data.items,expires:Date.now()+60000});
                    return data;
                });
                reply(res,200,data);
                return;
            }
            if (url.pathname === '/api/auth-config') {
                reply(res, 200, firebaseConfig); return;
            }
            if (upstreams[url.pathname]) {
                const [base, ttl] = upstreams[url.pathname];
                const target = new URL(base);
                if (['/api/deals', '/api/games'].includes(url.pathname)) {
                    const allowed = new Set(['desc', 'pageSize', 'pageNumber', 'sortBy', 'storeID', 'title', 'onSale', 'steamRating', 'upperPrice', 'AAA', 'id', 'limit']);
                    for (const [key, value] of url.searchParams) {
                        if(url.pathname==='/api/games'&&key==='region')continue;
                        if (!allowed.has(key) || value.length > 250) { reply(res, 400, { error: 'Parámetro inválido' }); return; }
                        target.searchParams.set(key, value);
                    }
                }
                if (url.pathname === '/api/steam-prices') {
                    const ids = url.searchParams.get('appids') || '';
                    if (!/^\d+(,\d+){0,59}$/.test(ids)) { reply(res, 400, { error: 'IDs inválidos' }); return; }
                    target.searchParams.set('appids', ids);
                    const region = url.searchParams.get('region') || 'MX';
                    if (!['MX', 'US', 'ES', 'GB', 'BR', 'JP'].includes(region)) { reply(res, 400, { error: 'Región inválida' }); return; }
                    target.searchParams.set('cc', region.toLowerCase());
                }
                target.searchParams.sort();
                const key = target.href;
                const cached = cache.get(key);
                if (cached?.expires > Date.now()) { reply(res, 200, url.pathname==='/api/games'?await enhanceGame(cached.data,url.searchParams.get('region')||'MX'):cached.data); return; }
                const result = await shared(key, async () => {
                    const response = await (target.hostname==='www.cheapshark.com'?cheapsharkFetch:fetchImpl)(target.href, {
                        headers: { 'User-Agent': 'SteamPulsePro/1.0 (game price comparison application)', Accept: 'application/json' },
                        signal: AbortSignal.timeout(6500)
                    });
                    if (!response.ok) return { status: response.status, data: { error: `El proveedor respondió HTTP ${response.status}`,retryAfter:Number(response.headers.get('Retry-After'))||0,source:response.headers.get('X-RadarPlay-Limit')||'provider',retryEstimated:response.headers.get('X-RadarPlay-Retry-Estimated')==='true' } };
                    const data = await response.json();
                    const snapshotAt=response.headers.get('X-RadarPlay-Snapshot-At');
                    if(!snapshotAt)cache.set(key, { expires: Date.now() + ttl, data });
                    return { status: 200, data, snapshotAt };
                });
                if(result.snapshotAt)res.setHeader('X-RadarPlay-Snapshot-At',result.snapshotAt);
                if(result.status===429){res.setHeader('X-RadarPlay-Limit',result.data.source);res.setHeader('X-RadarPlay-Retry-Estimated',String(result.data.retryEstimated));}
                if(result.status===200&&url.pathname==='/api/games')result.data=await enhanceGame(result.data,url.searchParams.get('region')||'MX');
                reply(res, result.status, result.data);
                return;
            }
            let name;try{name=decodeURIComponent(url.pathname);}catch{reply(res,400,{error:'Ruta inválida'});return;}
            const relative = name === '/' ? 'index.html' : ['/como-comparamos', '/radar-mexico'].includes(name) ? name.slice(1) + '.html' : name.slice(1);

            const isPublicAsset = name => name==='assets/brand/stores/playstation.svg' || /^assets\/brand\/passes\/(?:ps-(?:essential|extra|deluxe|premium)|nso(?:-expansion)?(?:-family)?)\.svg$/.test(name) || /^assets\/(css|js)\/[a-zA-Z0-9_./-]+\.(css|js)$/.test(name) || /^assets\/avatars\/(orbit|nova|pixel|comet|quest|arcade)\.svg$/.test(name) || /^assets\/flags\/(MX|US|ES|GB|BR|JP|EU|AR|CO|CL)\.svg$/.test(name) || /^assets\/events\/(steam-sale|xbox-sale|ps-sale|festival|awards)\.svg$/.test(name) || /^assets\/brand\/(radarplay|santa-hat)\.svg$/.test(name);
            if (!publicPages.has(relative) && !isPublicAsset(relative)) {
                reply(res, 404, { error: 'Recurso no encontrado' }); return;
            }
            const file = path.resolve(root, relative);
            if (!file.startsWith(root + path.sep)) { reply(res, 403, { error: 'Ruta no permitida' }); return; }
            const resolved=await fs.realpath(file);
            const actual=path.relative(root,resolved).replace(/\\/g,'/');
            if(!publicPages.has(actual)&&!isPublicAsset(actual)){reply(res,403,{error:'Ruta no permitida'});return;}
            const stat = await fs.stat(resolved);
            const version = `${stat.size}-${stat.mtimeMs}`;
            if(path.extname(file)==='.html'){
                const page=prepareHTML((await staticAsset(resolved,version,false)).toString('utf8'),req.headers.host);
                securityHeaders(res,!!req.socket.encrypted||trustProxy&&req.headers['x-forwarded-proto']==='https',firebaseConfig.authDomain,page.nonce,page.ads);
                const zipped=acceptsGzip(req.headers['accept-encoding']);
                res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Vary','Accept-Encoding');
                if(zipped)res.setHeader('Content-Encoding','gzip');
                res.writeHead(200);res.end(req.method==='HEAD'?undefined:zipped?gzipSync(page.html):page.html);return;
            }
            const zipped = /\.(html|css|js)$/.test(file) && stat.size >= 1024 && acceptsGzip(req.headers['accept-encoding']);
            const etag = `"${version}${zipped ? '-gzip' : ''}"`;
            res.setHeader('ETag', etag);
            res.setHeader('Vary', 'Accept-Encoding');
            if (zipped) res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Cache-Control', 'no-cache');
            if (req.headers['if-none-match'] === etag) { res.writeHead(304); res.end(); return; }
            const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
            res.setHeader('Content-Type', mime[path.extname(file)]);
            if (req.method === 'HEAD') {res.end(); return;}
            const body = await staticAsset(resolved, version, zipped);
            res.setHeader('Content-Length', body.length);
            res.end(body);
        } catch (error) {
            const status = error.upstreamStatus===429?429:error.code === 'ENOENT' ? 404 : error.name === 'TimeoutError' ? 504 : 502;
            reply(res, status, { retryAfter:error.retryAfter||0,error: status === 404 ? 'Recurso no encontrado' : 'No se pudo consultar el proveedor. Inténtalo de nuevo.' });
        }finally{release();}
    });
    server.on('listening',()=>{priceAlerts.start();couponUpdater?.start();if(resumeIndex)releases.start();if(resumeIndex){giftcards.start();freePromotions.start();accessCatalog.start();try{catalogIndex.resume?.();}catch{console.warn('No se pudo abrir la base del catálogo');}}});server.on('close',()=>{priceAlerts.stop();releases.close();catalogIndex.close();accessCatalog.close();freePromotions.close();giftcards.close();void fanatical.close();storeOffers.close();epic.close();void couponUpdater?.close();});
    server.maxHeadersCount=50;server.maxRequestsPerSocket=100;server.timeout=25000;
    return server;
}

if (require.main === module) {
    const port = Number(process.env.PORT || 3000);
    const {startHistoryRefresh}=require('./history-refresh.cjs');
    const app=createServer({resumeIndex:true});
    const stop=startHistoryRefresh();
    app.on('close',stop);
    app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`RadarPlay: http://localhost:${port}`));
}
module.exports = { createServer };
