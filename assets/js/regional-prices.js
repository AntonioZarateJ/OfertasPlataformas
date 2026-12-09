const purchaseRegions = { MX: ['México', 'MXN'], US: ['Estados Unidos', 'USD'], ES: ['España', 'EUR'], GB: ['Reino Unido', 'GBP'], BR: ['Brasil', 'BRL'], JP: ['Japón', 'JPY'] };
let currentRegion = 'MX';
try { if (purchaseRegions[localStorage.getItem('purchaseRegion')]) currentRegion = localStorage.getItem('purchaseRegion'); } catch {}
const sharedRegion = new URLSearchParams(location.search).get('region');
if (Object.hasOwn(purchaseRegions, sharedRegion)) currentRegion = sharedRegion;
document.getElementById('regionSelect').value = currentRegion;
currentCurrency = purchaseRegions[currentRegion][1];
currencySelect.value = currentCurrency;
function updateLocaleFlags() {
    const currencyFlags = { MXN:'MX', USD:'US', EUR:'EU', GBP:'GB', BRL:'BR', JPY:'JP', ARS:'AR', COP:'CO', CLP:'CL' };
    document.getElementById('regionFlag').src = 'assets/flags/' + currentRegion + '.svg';
    document.getElementById('currencyFlag').src = 'assets/flags/' + (currencyFlags[currentCurrency] || 'MX') + '.svg';
}
updateLocaleFlags();
document.getElementById('regionSelect').addEventListener('change', e => {
    currentRegion = e.target.value;

    try { localStorage.setItem('purchaseRegion', currentRegion); } catch {}
    regionalPrices.clear();
    responseCache.clear();
    currentCurrency = purchaseRegions[currentRegion][1];
    currencySelect.value = currentCurrency;
    currencySelect.dispatchEvent(new Event('change'));
    closeAnalyticsModal();
    if(document.documentElement.dataset.view==='home'){document.dispatchEvent(new CustomEvent('radarplay:context'));return;}
    selectSmartChip(activeChip === 'search' ? 'top' : activeChip);
});
const regionalPrices = new Map();
const regionalWaiters = new Map();
const regionalPending = new Map();
let regionalTimer;
function steamRegionalPrice(id) {
    id = String(id);
    if (!/^\d+$/.test(id)) return Promise.resolve(null);
    const key = currentRegion + id;
    const cached = regionalPrices.get(key);
    if (cached && Date.now() - cached.checkedAt < 60000) return Promise.resolve(cached);
    if (regionalPending.has(key)) return regionalPending.get(key);
    const pending = new Promise(resolve => {
        if (!regionalWaiters.has(key)) regionalWaiters.set(key, { id, region: currentRegion, waiters: [] });
        regionalWaiters.get(key).waiters.push(resolve);
        clearTimeout(regionalTimer);
        regionalTimer = setTimeout(flushRegionalPrices, 40);
    });
    regionalPending.set(key,pending);
    void pending.finally(() => { if(regionalPending.get(key)===pending)regionalPending.delete(key); });
    return pending;
}
async function flushRegionalPrices() {
    const all = [...regionalWaiters.values()];
    regionalWaiters.clear();
    for (const selected of Object.keys(purchaseRegions)) {
    const batch = all.filter(item => item.region === selected);
    for (let offset = 0; offset < batch.length; offset += 40) {
        const group = batch.slice(offset, offset + 40);
        let data = {};
        try { data = await requestJSON(`/api/steam-prices?appids=${group.map(item => item.id).join(',')}&region=${group[0].region}`, { ttl: 60000 }); }
        catch {  }
        for (const { id, region, waiters } of group) {
            const price = data?.[id]?.success && data[id]?.data?.price_overview;
            const quote = price?.currency === purchaseRegions[region][1] && Number.isFinite(price.final)
                ? { amount: price.final / 100, currency: price.currency, region, initial: price.initial / 100, discount: price.discount_percent, checkedAt: Date.now() } : null;
            if (quote) regionalPrices.set(region + id, quote);
            waiters.forEach(resolve => resolve(quote));
        }
    }
}
}
async function showSteamRegionalPrice(element, id) {
    element.textContent = `Consultando Steam ${purchaseRegions[currentRegion][0]}…`;
    const region = currentRegion;
    const quote = await steamRegionalPrice(id);
    if (region !== currentRegion) return;
    if (!element.isConnected) return;
    const box = element.parentElement.querySelector('.price-box');
    if (box && quote) {
        box.querySelector('span.uppercase')?.replaceChildren(document.createTextNode(currentCurrency===quote.currency?'Steam '+purchaseRegions[region][0]:'Referencia USD convertida'));
        box.dataset.regionalAmount = quote.amount;
        box.dataset.regionalInitial = quote.initial;
        box.dataset.regionalCurrency = quote.currency;
        box.dataset.regionalDiscount=quote.discount;
        box.querySelector('.normal-val').textContent = new Intl.NumberFormat('es-MX', { style: 'currency', currency: quote.currency }).format(quote.initial);
        if (currentCurrency === quote.currency) box.querySelector('.sale-val').textContent = new Intl.NumberFormat('es-MX', { style: 'currency', currency: quote.currency }).format(quote.amount) + ' ' + quote.currency;
    }
    if(box)refreshPCPriceLabels(box);
    if(element.classList.contains('pc-card-note')){element.textContent=quote?'Steam '+purchaseRegions[region][0]+' · '+new Date(quote.checkedAt).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}):'Confirma el precio regional en Steam';}
    else element.textContent = quote
        ? `Steam ${purchaseRegions[currentRegion][0]}: ${new Intl.NumberFormat('es-MX', { style: 'currency', currency: quote.currency }).format(quote.amount)} ${quote.currency} · ${quote.discount > 0 ? '-' + quote.discount + '%' : 'Sin descuento'} · consultado ${new Date(quote.checkedAt).toLocaleTimeString('es-MX')}. Juego individual; no incluye lotes.`
        : `Steam ${purchaseRegions[currentRegion][0]}: precio regional no disponible. Confirma en la tienda.`;
    if(quote&&element.closest('.steam-card')&&activeEcosystem==='pc'&&queryConfig.sortBy==='Price'){
        const generation=catalogGeneration;clearTimeout(window._priceOrderTimer);
        window._priceOrderTimer=setTimeout(()=>{if(generation===catalogGeneration&&activeEcosystem==='pc'&&queryConfig.sortBy==='Price')renderSortedPCCatalog();},120);
    }
}

function refreshPCPriceLabels(box){
 if(typeof scheduleCatalogExplorer==='function')scheduleCatalogExplorer();
 const card=box.closest('.pc-game-card');if(!card)return;
 const regional=currentCurrency===box.dataset.regionalCurrency;
 const label=box.querySelector('.pc-price-label');if(label)label.textContent=regional?'Steam '+purchaseRegions[currentRegion][0]:'Referencia USD convertida';
 box.querySelector('.normal-val')?.classList.toggle('hidden-el',regional?Number(box.dataset.regionalInitial)<=Number(box.dataset.regionalAmount):Number(box.dataset.normalUsd)<=Number(box.dataset.saleUsd));
 const discount=Math.round(Number(regional?box.dataset.regionalDiscount:box.dataset.originalDiscount)||0);let badge=card.querySelector('.pc-card-discount');
 if(discount<=0){badge?.remove();return;}
 if(!badge){badge=document.createElement('span');badge.className='pc-card-discount';card.querySelector('.pc-card-art').append(badge);}badge.textContent='−'+discount+'%';
}
