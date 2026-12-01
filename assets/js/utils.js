// Peticiones acotadas y caché corta: los precios nunca se guardan indefinidamente.
const responseCache = new Map();
const pendingJSONRequests = new Map();
let pcProviderPause=null;
try{const saved=JSON.parse(sessionStorage.getItem('radarplay.pc-provider-pause'));if(saved?.until>Date.now()&&saved.until<Date.now()+86400000)pcProviderPause=saved;}catch{}
function providerPauseError(){
    if(!pcProviderPause||pcProviderPause.until<=Date.now())return null;
    const error=new Error('El proveedor de PC está en pausa');
    Object.assign(error,{status:429,retryAfter:Math.ceil((pcProviderPause.until-Date.now())/1000),limitSource:'provider',retryEstimated:pcProviderPause.estimated});
    return error;
}
async function requestJSON(url, options = {}) {
    // Only public, cacheable GETs without caller cancellation or custom fetch options are shared.
    // Searches with AbortSignal retain independent cancellation and Auth config (ttl: 0) stays fresh.
    const shareable = typeof url === 'string' && url.startsWith('/api/') && !options.signal &&
        (options.ttl ?? 60000) > 0 && Object.keys(options).every(key => ['ttl', 'timeout'].includes(key));
    if (!shareable) return fetchJSON(url, options);
    const key = JSON.stringify([url, options.ttl ?? 60000, options.timeout ?? 8000]);
    if (pendingJSONRequests.has(key)) return structuredClone(await pendingJSONRequests.get(key));
    if (pendingJSONRequests.size >= 100) return fetchJSON(url, options);
    const work = fetchJSON(url, options).finally(() => {
        if (pendingJSONRequests.get(key) === work) pendingJSONRequests.delete(key);
    });
    pendingJSONRequests.set(key, work);
    return structuredClone(await work);
}
async function fetchJSON(url, { signal, ttl = 60000, timeout = 8000, ...options } = {}) {
    if(signal?.aborted)throw new DOMException('Cancelado','AbortError');
    const cacheable = !options.method || options.method === 'GET';
    const cached = responseCache.get(url);
    if (cacheable && ttl > 0 && cached && cached.expires > Date.now()) {
        if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
        return structuredClone(cached.data);
    }
    // The server owns the provider cooldown. A browser must still be able to read
    // a restored server cache after a deployment or recovery.
    const controller = new AbortController();
    const abort = () => controller.abort(signal.reason);
    if (signal?.aborted) abort();
    else signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => controller.abort(new DOMException('Tiempo de espera agotado', 'TimeoutError')), timeout);
    try {
        const response = await fetch(url, { ...options, signal: controller.signal });
        if (!response.ok){
            const details=await response.json().catch(()=>({}));
            const error=new Error(`HTTP ${response.status}`);
            Object.assign(error,{status:response.status,retryAfter:Number(response.headers.get('Retry-After'))||Number(details.retryAfter)||0,limitSource:response.headers.get('X-RadarPlay-Limit')||details.source||'',retryEstimated:response.headers.get('X-RadarPlay-Retry-Estimated')==='true'||details.retryEstimated===true});
            if(error.status===429&&error.limitSource==='provider'&&/^\/api\/(?:deals(?:-position)?|games|stores)(?:\?|$)/.test(url)){
                pcProviderPause={until:Date.now()+Math.max(1,error.retryAfter||60)*1000,estimated:error.retryEstimated};
                try{sessionStorage.setItem('radarplay.pc-provider-pause',JSON.stringify(pcProviderPause));}catch{}
            }
            throw error;
        }
        const data = await response.json();
        if(/^\/api\/(?:deals(?:-position)?|games|stores)(?:\?|$)/.test(url)){pcProviderPause=null;try{sessionStorage.removeItem('radarplay.pc-provider-pause');}catch{}}
        const snapshotAt=Number(response.headers.get('X-RadarPlay-Snapshot-At'));
        if(snapshotAt>0&&data&&typeof data==='object')data.snapshotAt=snapshotAt;
        if (cacheable && ttl > 0) {
            if (responseCache.size >= 100) responseCache.delete(responseCache.keys().next().value);
            responseCache.set(url, { expires: Date.now() + ttl, data: structuredClone(data) });
        }
        return data;
    } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
    }
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
}

function safeURL(value) {
    try {
        const url = new URL(value);
        return ['https:', 'http:'].includes(url.protocol)&&!url.username&&!url.password ? url.href : '';
    } catch { return ''; }
}

function dealRedirectURL(value) {
    let id = String(value ?? '');
    try { id = decodeURIComponent(id); } catch { /* Aceptar también IDs sin codificar. */ }
    return `${CHEAPSHARK_REDIRECT}${encodeURIComponent(id)}`;
}

const GAME_IMAGE_PLACEHOLDER='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="460" height="215" viewBox="0 0 460 215"><rect width="460" height="215" fill="#112237"/><rect x="195" y="62" width="70" height="47" rx="14" fill="none" stroke="#7dd3fc" stroke-width="3"/><path d="M210 85h17m-8-8v16m28-12h1m-1 9h1" stroke="#7dd3fc" stroke-width="4" stroke-linecap="round"/><text x="230" y="147" text-anchor="middle" fill="#b6c9dd" font-family="sans-serif" font-size="15">Portada no disponible</text></svg>');
function imageCandidates(steamId,thumb,primary='') {
    const image=safeURL(thumb);
    const inferred=image&&/steamstatic\.com|steamcdn/.test(image)?image.replace(/(?:capsule_[a-z0-9_]+|header)\.(jpg|png)(?=\?|$)/i,'header.$1'):'';
    return [...new Set([inferred,image,safeURL(primary),/^\d+$/.test(String(steamId))?`https://cdn.akamai.steamstatic.com/steam/apps/${steamId}/header.jpg`:''].filter(Boolean))];
}
const imageJobs=new WeakMap();
const imageObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
    entries.forEach(entry=>{if(entry.isIntersecting){imageObserver.unobserve(entry.target);imageJobs.get(entry.target)?.start();}});
},{rootMargin:'240px'}):null;
function setImageFallbacks(img,urls) {
    imageJobs.get(img)?.cancel();imageObserver?.unobserve(img);
    const candidates=[...new Set(urls.map(safeURL).filter(Boolean))];let index=0,probe,timer,started=false;
    const clean=()=>{clearTimeout(timer);if(probe){probe.onload=null;probe.onerror=null;probe.src='';probe=null;}};
    const job={cancel:()=>{clean();img.onerror=null;},start:()=>{if(started)return;started=true;next();}};
    const next=()=>{
        if(imageJobs.get(img)!==job)return;clean();
        if(index>=candidates.length){img.onerror=null;img.src=GAME_IMAGE_PLACEHOLDER;img.dataset.imageState='placeholder';return;}
        probe=new Image();probe.decoding='async';
        probe.onload=()=>{
            if(imageJobs.get(img)!==job)return;
            const src=probe.src;clearTimeout(timer);probe.onload=null;probe.onerror=null;probe=null;
            img.dataset.imageState='loaded';img.onerror=next;img.src=src;
        };
        probe.onerror=next;timer=setTimeout(next,3500);probe.src=candidates[index++];
    };
    imageJobs.set(img,job);img.decoding='async';img.dataset.imageReady='1';img.dataset.imageState='loading';img.onerror=null;img.src=GAME_IMAGE_PLACEHOLDER;
    if(imageObserver)imageObserver.observe(img);else job.start();
}

new MutationObserver(records=>{
    for(const record of records)for(const node of record.removedNodes){
        if(node.nodeType!==1||node.isConnected)continue;
        const images=node.matches('img')?[node]:node.querySelectorAll('img');
        images.forEach(img=>{imageObserver?.unobserve(img);imageJobs.get(img)?.cancel();imageJobs.delete(img);});
    }
}).observe(document.body,{childList:true,subtree:true});
function setGameArtwork(img,game) {
    const alternatives=Array.isArray(game.imageAlternatives)?game.imageAlternatives.slice(0,8):[];
    setImageFallbacks(img,[safeURL(game.image),safeURL(game.artwork),...imageCandidates(game.steamAppID,game.thumb||game.image),...alternatives]);
}
function prepareImages(container) {
    container.querySelectorAll('img').forEach(img=>{
        if(img.dataset.imageReady)return;
        const source=img.getAttribute('src');
        setImageFallbacks(img,[...imageCandidates('',img.dataset.fallback),source]);
    });
}
function catalogPause(ms,signal) {
    return new Promise((resolve,reject)=>{
        if(signal?.aborted){reject(signal.reason);return;}
        const abort=()=>{clearTimeout(timer);reject(signal.reason);};
        const timer=setTimeout(()=>{signal?.removeEventListener('abort',abort);resolve();},ms);
        signal?.addEventListener('abort',abort,{once:true});
    });
}
async function catalogJSON(url,{deadline=Date.now()+45000,...options}={}) {
    for(let attempt=0;;attempt++){
        const remaining=deadline-Date.now();
        if(remaining<=0)throw new DOMException('Tiempo de consulta agotado','TimeoutError');
        try{return await requestJSON(url,{...options,timeout:Math.min(options.timeout||8000,remaining)});}
        catch(error){
            if(options.signal?.aborted)throw error;
            if(error.status===429&&error.limitSource==='provider')throw error;
            const transient=[429,500,502,503,504].includes(error.status)||['TimeoutError','TypeError'].includes(error.name);
            if(!transient||attempt>=3)throw error;
            const pause = error.status === 429 ? (error.retryAfter || 30) : error.status === 503 ? error.retryAfter : 0;
            const wait=pause>0?Math.max(1,pause)*1000:1500*2**attempt;
            if(wait>=deadline-Date.now())throw error;
            for(let remaining=wait;remaining>0;remaining-=1000){
                loadingText.textContent=catalogLoadingMessage();
                await catalogPause(Math.min(1000,remaining),options.signal);
            }
        }
    }
}

function catalogNotice(message='') {
    let note=document.getElementById('catalogNotice');
    if(!note){note=document.createElement('p');note.id='catalogNotice';note.className='catalog-notice';note.setAttribute('role','status');document.getElementById('catalogError').after(note);}
    note.textContent=message;note.hidden=!message;
}

let catalogGeneration = 0;
let catalogController = null;
function cancelCatalogRequest() {
    clearCatalogBatch();
    catalogGeneration++;
    catalogController?.abort();
    catalogController = null;
    isLoadingMore = false;
    finishCatalogLoading();
    document.getElementById('catalogEndStatus').classList.add('hidden-el');
    loadMoreBtn.classList.remove('hidden-el');
}

let catalogRetryTimer;
function showCatalogError(message,{retryAfter=0}={}) {
    const error = document.getElementById('catalogError');
    error.querySelector('p').textContent = message;
    error.classList.remove('hidden-el');
    clearInterval(catalogRetryTimer);
    const button=error.querySelector('button');
    if(!button)return;
    const until=Date.now()+Math.min(retryAfter,60)*1000;
    const tick=()=>{
        const remaining=Math.max(0,Math.ceil((until-Date.now())/1000));
        button.disabled=remaining>0;
        button.textContent=remaining?`Reintentar en ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`:'Reintentar';
        if(!remaining)clearInterval(catalogRetryTimer);
    };
    tick();if(retryAfter>0)catalogRetryTimer=setInterval(tick,1000);
}

function wishlistPCOffer(item, offers) {
    const valid = offers.filter(offer => validWishlistAmount(offer.price) && /^\d{1,6}$/.test(String(offer.storeID)));
    if (item.storeID) return valid.find(offer => String(offer.storeID) === String(item.storeID));
    return valid.find(offer => offer.dealID === item.dealID) ||
        valid.sort((a, b) => Number(a.price) - Number(b.price))[0];
}

function updateSavedPrices(games) {
    let changed = false;
    games.forEach(game => {
        const saved = userWishlist[String(game.gameID)];
        const storeID = String(game.storeID);
        if (!saved || saved.native || saved.owned || !validWishlistAmount(game.salePrice) ||
            !/^\d{1,6}$/.test(storeID) || (saved.storeID && saved.storeID !== storeID)) return;
        const sameOffer = saved.storeID === storeID || (saved.dealID && saved.dealID === game.dealID);
        const updated = recordWishlistPrice(saved, game.salePrice, game.priceCheckedAt ?? Date.now(), sameOffer);
        if (!updated && saved.storeID) return;
        saved.storeID = storeID;
        saved.dealID = game.dealID || saved.dealID;
        saved.normalPrice = game.normalPrice ?? saved.normalPrice;
        saved.savings = game.savings ?? (Number(saved.normalPrice) > 0 ? Math.round((1 - Number(saved.salePrice) / Number(saved.normalPrice)) * 100) : 0);
        changed = true;
    });
    if (changed) persistWishlistState();
}

let wishlistRefresh = null;
function refreshWishlistPrices() {
    const epoch = accountEpoch;
    if (wishlistRefresh?.epoch === epoch) return wishlistRefresh.promise;
    const promise = (async () => {
        const savedItems = Object.values(userWishlist).filter(item => !item.native && !item.owned && /^\d+$/.test(item.gameID));
        const checkedAt = Date.now();
        const updates = [];
        for (let i = 0; i < savedItems.length && epoch === accountEpoch; i += 4) {
            await Promise.all(savedItems.slice(i, i + 4).map(async saved => {
                try {
                    const game = await requestJSON(`${GAMES_API}?id=${encodeURIComponent(saved.gameID)}`);
                    if (!Array.isArray(game?.deals) || !game.deals.length) return;
                    const deal = wishlistPCOffer(saved, game.deals);
                    if (deal) updates.push({gameID:saved.gameID, addedAt:saved.addedAt, storeID:deal.storeID,
                        dealID:deal.dealID, salePrice:deal.price, normalPrice:deal.retailPrice, priceCheckedAt:checkedAt});
                } catch { /* Se conserva el último precio consultado si la API falla. */ }
            }));
        }
        if (epoch !== accountEpoch) return;
        updateSavedPrices(updates.filter(update => userWishlist[update.gameID]?.addedAt === update.addedAt));
        if (activeChip === 'wishlist') renderWishlistChipMode();
        if (!document.getElementById('wishlistDrawerModal').classList.contains('hidden-el')) renderWishlistDrawerItems();
    })().finally(() => { if (wishlistRefresh?.promise === promise) wishlistRefresh = null; });
    wishlistRefresh = {epoch, promise};
    return promise;
}
