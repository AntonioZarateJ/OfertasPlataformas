const {brands:giftcardBrands,departments:giftcardDepartments}=require('./assets/js/giftcards-model.js');
const net = require('node:net');

const regions = ['MX', 'US', 'ES', 'GB', 'BR', 'JP'];
const sorts = ['DealRating', 'Title', 'Savings', 'Price', 'Metacritic', 'Reviews', 'ReviewCount', 'Release', 'Store', 'Recent'];
const parameters = {
    '/api/membership-offers':['region'],
    '/api/current-news': [],
    '/api/deals': ['desc', 'pageSize', 'pageNumber', 'sortBy', 'storeID', 'title', 'onSale', 'steamRating', 'upperPrice', 'AAA', 'id'],
    '/api/games': ['id', 'title', 'limit','region'],
    '/api/coupons':['region','platform'], '/api/commerce-config': [], '/api/stores': [], '/api/exchange-rates': [], '/api/giveaways': [], '/api/free-to-play': [], '/api/auth-config': [], '/api/agenda': [], '/api/home-showcase': [], '/api/releases': [],
    '/api/steam-prices': ['appids', 'region'],
    '/api/pc-search':['q','region'],
    '/api/access-catalog':['platform','region'],
    '/api/free-promotions':['platform','region'],
    '/api/giftcards':['region','currency','q','brand','type','department','preview'],
    '/api/product-detail':['path'],
    '/api/showcase-featured':['platform','region'],
    '/api/catalog-index':['platform','region','deals','page','size','q','source','store','type','genre','rating','min','max','discountMin','discountMax','sort','currency'],
    '/api/pc-editions': ['appid', 'region', 'addonOffset'],
    '/api/deals-position': ['discount', 'desc', 'storeID', 'title', 'onSale', 'steamRating', 'AAA'],
    '/api/console-catalog': ['platform', 'region', 'q', 'sort', 'source', 'deals', 'cursor', 'discountMin', 'discountMax'],
    '/api/console-comparison': ['platform', 'region', 'title', 'id', 'store', 'source']
};
function validInteger(value, min, max) {
    return /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
}
function validateQuery(url) {
    if(url.pathname==='/api/coupons'&&url.searchParams.has('platform')&&!['all','pc','xbox','ps','switch'].includes(url.searchParams.get('platform')))return false;
    if(url.pathname==='/api/giftcards'){
        const {searchParams}=url;
        if((searchParams.get('q')||'').length>80)return false;
        if(searchParams.has('brand')&&!Object.hasOwn(giftcardBrands,searchParams.get('brand')))return false;
        if(searchParams.has('department')&&!Object.hasOwn(giftcardDepartments,searchParams.get('department')))return false;
        if(searchParams.has('type')&&!['giftcard','subscription','ingame'].includes(searchParams.get('type')))return false;
        if(searchParams.has('preview')&&searchParams.get('preview')!=='1')return false;
    }
    const allowed = parameters[url.pathname];
    if (!allowed) return false;
    const seen = new Set();
    for (const [key, value] of url.searchParams) {
        if (!allowed.includes(key) || seen.has(key) || /[\u0000-\u001f\u007f]/.test(value)) return false;
        seen.add(key);
        if (value.length > (key === 'cursor' ? 6000 : key === 'path' ? 1200 : key === 'appids' ? 700 : 350)) return false;
        if (key==='path'&&!/^\/juego\/(pc|xbox|ps|switch)\/(mx|us|es|gb|br|jp)\/[a-z0-9-]+\/[^/?#]+\/[a-z0-9-]+$/.test(value))return false;
        if (['desc', 'onSale', 'AAA', 'deals'].includes(key) && !['0', '1'].includes(value)) return false;
        if (key === 'appids' && !/^\d{1,10}(,\d{1,10}){0,59}$/.test(value)) return false;
        if (key === 'region' && !regions.includes(value)) return false;
        if (key === 'pageNumber' && !validInteger(value, 0, 10000)) return false;
        if (key === 'pageSize' && !validInteger(value, 1, 60)) return false;
        if (key === 'addonOffset' && !validInteger(value, 0, 5000)) return false;
        if (key === 'limit' && !validInteger(value, 1, 60)) return false;
        if (['steamRating', 'discount', 'discountMin', 'discountMax'].includes(key) && !validInteger(value, 0, 100)) return false;
        if (key === 'storeID' && !/^\d{1,5}(,\d{1,5}){0,9}$/.test(value)) return false;
        if (key === 'upperPrice' && (!/^\d{1,5}(\.\d{1,2})?$/.test(value) || Number(value) > 10000)) return false;
        if (key === 'sortBy') {
            if (value === 'Deal Rating') url.searchParams.set(key, 'DealRating');
            else if (!sorts.includes(value)) return false;
        }
        if (key === 'id' && url.pathname === '/api/games' && !/^\d{1,12}$/.test(value)) return false;
    }
    url.searchParams.sort();
    return true;
}
function securityHeaders(res, secure = false, authDomain = '', nonce = '', ads = false) {
    const authOrigin=/^(?!.*\.\.)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(authDomain)?' https://'+authDomain:'';
    const scriptPolicy=nonce?"script-src 'nonce-"+nonce+"' 'strict-dynamic'"+(ads?" 'unsafe-eval'":"")+" 'self' https://www.gstatic.com https://www.google.com/recaptcha/ https://apis.google.com/js/ https://pagead2.googlesyndication.com":"script-src 'self' https://www.gstatic.com https://www.google.com/recaptcha/ https://apis.google.com/js/";
    const policy = [
        "default-src 'self'", "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'",
        scriptPolicy, "script-src-attr 'none'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com",
        "font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com",
        "img-src 'self' https: data:",
        (ads?"connect-src 'self' https: wss:":"connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://www.gstatic.com https://www.google.com/recaptcha/" + authOrigin),
        (ads?"frame-src https:":"frame-src https://*.firebaseapp.com https://*.web.app https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/" + authOrigin)
    ];
    res.setHeader('Content-Security-Policy', policy.join('; '));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    if (secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}
function createApiGuard({capacity = 60, refillPerSecond = 3, maxConcurrent = 12, maxPending = 128, now = Date.now, trustProxy = false} = {}) {
    const clients = new Map();
    const groups = new Map();
    let pending = 0;
    return (req, {key = Symbol('request')} = {}) => {
        if (req.headers['sec-fetch-site'] === 'cross-site') return {status: 403};
        let ip = req.socket.remoteAddress || 'unknown';

        if (trustProxy) {
            const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim();
            if (net.isIP(forwarded)) ip = forwarded;
        }
        const time = now();
        const client = clients.get(ip) || {tokens: capacity, at: time};
        client.tokens = Math.min(capacity, client.tokens + Math.max(0, time - client.at) / 1000 * refillPerSecond);
        client.at = time;
        if (!clients.has(ip) && clients.size >= 5000) clients.delete(clients.keys().next().value);
        clients.set(ip, client);
        if (client.tokens < 1) return {status: 429, retryAfter: Math.max(1, Math.ceil(1 / (refillPerSecond || 1)))};
        client.tokens--;

        if (pending >= maxPending || !groups.has(key) && groups.size >= maxConcurrent) return {status: 503, retryAfter: 2};
        groups.set(key, (groups.get(key) || 0) + 1);
        pending++;
        let released = false;
        return {release: () => {
            if (released) return;
            released = true; pending--;
            const remaining = groups.get(key) - 1;
            if (remaining) groups.set(key, remaining); else groups.delete(key);
        }};
    };
}
function publicFirebaseConfig(env = process.env) {
    const fields = {
        apiKey: ['FIREBASE_API_KEY', /^AIza[A-Za-z0-9_-]{35}$/],
        authDomain: ['FIREBASE_AUTH_DOMAIN', /^(?!.*\.\.)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/],
        projectId: ['FIREBASE_PROJECT_ID', /^[a-z][a-z0-9-]{4,62}$/],
        appId: ['FIREBASE_APP_ID', /^1:\d+:web:[a-f0-9]+$/i],
        appCheckSiteKey: ['FIREBASE_APPCHECK_SITE_KEY', /^6L[A-Za-z0-9_-]{38}$/]
    };
    return Object.fromEntries(Object.entries(fields).map(([key, [name, pattern]]) => {
        const value = String(env[name] || '');
        return [key, value.length <= 253 && pattern.test(value) ? value : ''];
    }));
}
module.exports = {validateQuery, securityHeaders, createApiGuard, publicFirebaseConfig};
