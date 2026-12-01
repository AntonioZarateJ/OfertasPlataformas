const http = require('node:http');
const {gzipSync}=require('node:zlib');
const {createHash}=require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {renderLegalPage} = require('./legal.cjs');
const {renderPriceReport} = require('./price-report.cjs');
const {recordHistory} = require('./price-history.cjs');
const {createGooglePlay} = require('./google-play.cjs');
const {renderNewsPage, renderNewsFeed, feedPath} = require('./news.cjs');
const {agendaSummary}=require('./agenda-summary.cjs');
const {prepareHTML}=require('./adsense.cjs');
const {createPCSearch}=require('./pc-search.cjs');
const {createReleases}=require('./releases.cjs');
const {acceptsGzip, createStaticAssetCache} = require('./static-assets.cjs');
const {validateQuery,securityHeaders,createApiGuard,publicFirebaseConfig}=require('./security.cjs');
const {createPublicFetch}=require('./public-fetch.cjs');
const {BoundedCache}=require('./bounded-cache.cjs');
const { consoleCatalog } = require('./console-sources.cjs');
const { rememberCatalog, compareGame } = require('./console-comparison.cjs');

const { createCheapSharkClient } = require('./cheapshark-client.cjs');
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
    '/api/giveaways': ['https://www.gamerpower.com/api/giveaways?type=game', 60000]
};

function createServer({ fetchImpl = fetch, limits = {} } = {}) {
    fetchImpl=createPublicFetch(fetchImpl);
    const googlePlay = createGooglePlay(fetchImpl);
    const steamCatalog=createSteamCatalog(fetchImpl);
    const pcSearch=createPCSearch(steamCatalog,fetchImpl);
    const releases=createReleases(fetchImpl);
    let releasesWire;
    const trustProxy=process.env.TRUST_PROXY==='1';
    const admit=createApiGuard({trustProxy,...limits});
    const cache = new BoundedCache();
    const staticAsset = createStaticAssetCache();
    const positions=new Map();
    const firebaseConfig=publicFirebaseConfig();
    const cheapsharkFetch=createCheapSharkClient(fetchImpl);
    const pending = new Map();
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
        if(req.headers['transfer-encoding']||Number(req.headers['content-length']||0)>0){res.setHeader('Connection','close');reply(res,400,{error:'No se aceptan cuerpos en estas rutas'});return;}
        if (!['GET', 'HEAD'].includes(req.method)) { res.setHeader('Allow', 'GET, HEAD'); reply(res, 405, { error: 'Método no permitido' }); return; }
        try {
            const url = new URL(req.url, 'http://localhost');
            if (url.pathname === feedPath) {
                res.writeHead(200, {'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'public, max-age=300'});
                res.end(req.method === 'HEAD' ? undefined : renderNewsFeed());
                return;
            }
            if(url.pathname==='/descubre'||url.pathname.startsWith('/descubre/')){res.writeHead(301,{Location:'/suscripciones'});res.end();return;}
            const publicPage = renderLegalPage(url.pathname) ?? renderPriceReport(url) ?? renderNewsPage(url.pathname);
            if (publicPage !== null) {
                const page=prepareHTML(publicPage,req.headers.host);
                securityHeaders(res,!!req.socket.encrypted||trustProxy&&req.headers['x-forwarded-proto']==='https',firebaseConfig.authDomain,page.nonce,page.ads);
                res.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'});
                res.end(req.method === 'HEAD' ? undefined : page.html); return;
            }
            if(url.pathname.startsWith('/api/')){
                if(!validateQuery(url)){reply(res,upstreams[url.pathname]||['/api/pc-search','/api/releases','/api/agenda','/api/deals-position','/api/console-catalog','/api/console-comparison','/api/auth-config','/api/pc-editions','/api/recent-drops'].includes(url.pathname)?400:404,{error:'Parámetros inválidos'});return;}
                const access=admit(req,{key:url.pathname+'?'+url.searchParams.toString()});if(access.status){res.setHeader('X-RadarPlay-Limit','site');reply(res,access.status,{error:'Límite temporal de acceso',retryAfter:access.retryAfter||0,source:'site'});return;}
                release=access.release;
            }
            if(url.pathname==='/api/releases'){
                const data=await releases();
                if(releasesWire?.data!==data){const body=Buffer.from(JSON.stringify(data));releasesWire={data,body,gzip:gzipSync(body),tag:'"'+createHash('sha256').update(body).digest('hex').slice(0,24)+'"'};}
                const zipped=acceptsGzip(req.headers['accept-encoding']);
                const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=300','Vary':'Accept-Encoding',ETag:releasesWire.tag};
                if(req.headers['if-none-match']===releasesWire.tag){res.writeHead(304,headers);res.end();return;}
                if(zipped)headers['Content-Encoding']='gzip';
                res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:zipped?releasesWire.gzip:releasesWire.body);return;
            }
            if(url.pathname==='/api/agenda'){reply(res,200,agendaSummary());return;}
            if(url.pathname==='/api/pc-search'){
                const q=(url.searchParams.get('q')||'').trim(),region=url.searchParams.get('region');
                if(!q||q.length>100||!['MX','US','ES','GB','BR','JP'].includes(region)){reply(res,400,{error:'Búsqueda inválida'});return;}
                reply(res,200,await pcSearch(q,region));return;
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
            if (url.pathname === '/api/recent-drops') {
                const platform = url.searchParams.get('platform');
                const region = url.searchParams.get('region');
                if (!['pc', 'xbox', 'ps', 'switch', 'android'].includes(platform) || !region) {
                    reply(res, 400, {error:'Plataforma o región inválida'});
                    return;
                }
                reply(res, 200, {platform, region, items:await recordHistory.recentDrops(platform, region)});
                return;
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
                if(!['pc','xbox','ps','switch','android'].includes(platform)||!['MX','US','ES','GB','BR','JP'].includes(region)||!title||title.length>200||!['all','official'].includes(source)){reply(res,400,{error:'Juego inválido'});return;}
                if(platform==='pc'&&(!/^\d{1,10}$/.test(url.searchParams.get('id')||'')||url.searchParams.get('store')!=='Steam')){reply(res,400,{error:'Juego Steam inválido'});return;}
                const key='compare:'+url.searchParams.toString();
                if(cache.get(key)?.expires>Date.now()){reply(res,200,cache.get(key).data);return;}
                const data = await shared(key, async () => {
                    if(platform==='pc'){
                        const id=url.searchParams.get('id'),data=await loadSteamEditions(id,region,fetchImpl);
                        data.editions=await recordHistory('pc|'+region,data.editions);data.addOns=await recordHistory('pc|'+region,data.addOns||[]);
                        const result={...data,platform,region,checkedAt:Date.now(),offers:data.editions.filter(q=>q.id===id),otherEditions:[],sources:[{name:'Steam',status:'ok'}],searchLinks:[],editionsStatus:'ok'};
                        cache.set(key,{data:result,expires:Date.now()+60000});return result;
                    }
                    const data = platform === 'android' ? await googlePlay.compare(region,url.searchParams.get('id')) :
                        await compareGame(platform,region,title,url.searchParams.get('id'),url.searchParams.get('store'),{source});
                    if (platform === 'android') return data;
                    cache.set(key,{data,expires:Date.now()+60000}); return data;
                });
                reply(res,200,data); return;
            }
            if (url.pathname === '/api/console-catalog') {
                const platform = url.searchParams.get('platform');
                const region = url.searchParams.get('region');
                const query = (url.searchParams.get('q') || '').trim();
                if (!['pc','xbox','ps','switch','android'].includes(platform) || !['MX','US','ES','GB','BR','JP'].includes(region) || query.length > 100) { reply(res,400,{error:'Consulta inválida'}); return; }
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
                    if (platform === 'android') return googlePlay.catalog(region,query,options);
                    if(platform==='pc')return steamCatalog(region,query,options);
                    const data = await consoleCatalog(platform,region,query,options);
                    rememberCatalog(data);
                    if (data.sources.every(s => s.status !== 'unavailable')) cache.set(key,{data,expires:Date.now()+60000});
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
                if (cached?.expires > Date.now()) { reply(res, 200, cached.data); return; }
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
                reply(res, result.status, result.data);
                return;
            }
            let name;try{name=decodeURIComponent(url.pathname);}catch{reply(res,400,{error:'Ruta inválida'});return;}
            const relative = name === '/' ? 'index.html' : ['/como-comparamos', '/radar-mexico'].includes(name) ? name.slice(1) + '.html' : name.slice(1);
            // Publicar sólo la interfaz; nunca exponer el servidor ni node_modules.
            const isPublicAsset = name => /^assets\/(css|js)\/[a-zA-Z0-9_./-]+\.(css|js)$/.test(name) || /^assets\/avatars\/(orbit|nova|pixel|comet|quest|arcade)\.svg$/.test(name) || /^assets\/flags\/(MX|US|ES|GB|BR|JP|EU|AR|CO|CL)\.svg$/.test(name) || /^assets\/events\/(steam-sale|xbox-sale|ps-sale|festival|awards)\.svg$/.test(name) || name === 'assets/brand/radarplay.svg';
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
    server.maxHeadersCount=50;server.maxRequestsPerSocket=100;server.timeout=25000;
    return server;
}

if (require.main === module) {
    const port = Number(process.env.PORT || 3000);
    const {startHistoryRefresh}=require('./history-refresh.cjs');
    const app=createServer();
    const stop=startHistoryRefresh();
    app.on('close',stop);
    app.listen(port, process.env.HOST || '127.0.0.1', () => console.log(`RadarPlay: http://localhost:${port}`));
}
module.exports = { createServer };
