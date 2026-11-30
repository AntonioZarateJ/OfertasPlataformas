function observedPriceHistory(quote, region) {
    const history = quote?.history;
    if (!Array.isArray(history?.points) || !history.points.length) return '';
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now());
    const cutoff=new Date(Date.parse(today)-89*86400000).toISOString().slice(0,10);
    const points = history.points.filter(point=>/^\d{4}-\d{2}-\d{2}$/.test(point.date) && point.date>=cutoff && Number.isFinite(point.min) && Number.isFinite(point.max) && point.min >= 0 && point.max >= point.min).slice(-90);
    if (!points.length) return '';
    const min = Math.min(...points.map(point=>point.min));
    const max = Math.max(...points.map(point=>point.max));
    const ceiling = max + Math.max(1,(max-min)*.15,max*.03);
    const floor = Math.max(0,min-Math.max(1,(max-min)*.15,max*.03));
    const firstTime = Date.parse(points[0].date);
    const lastTime = Date.parse(points[points.length-1].date);
    const x = point=>points.length===1?354:58+(Date.parse(point.date)-firstTime)/(lastTime-firstTime)*592;
    const y = value=>170-(value-floor)/(ceiling-floor)*145;
    const coordinates=points.map(point=>[x(point),y(point.min)]);
    const line=coordinates.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const area=points.length>1?`${line} L650,170 L58,170 Z`:'';
    const money = price => escapeHTML(nativeMoney(price, quote.currency));
    const grid=[floor,(floor+ceiling)/2,ceiling].map(value=>`<g><line x1="58" y1="${y(value).toFixed(1)}" x2="650" y2="${y(value).toFixed(1)}"/><text x="4" y="${(y(value)+4).toFixed(1)}">${escapeHTML(new Intl.NumberFormat('es-MX',{maximumFractionDigits:0}).format(value))}</text></g>`).join('');
    const dots=coordinates.map(([x,y],i)=>`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i===points.length-1?5:3}" class="history-point ${points[i].onSale===true?'history-point-sale':''} ${i===points.length-1?'history-point-current':''}" data-history-point="${i}"><title>${escapeHTML(points[i].date)} · ${money(points[i].min)}</title></circle>`).join('');
    const sale=point=>point.onSale===true?'En oferta':point.onSale===false?'Precio regular':'Sin referencia de oferta';
    const table=points.map(point=>`<tr><th scope="row">${escapeHTML(point.date)}</th><td>${money(point.min)}</td><td>${money(point.max)}</td><td>${sale(point)}</td></tr>`).join('');
    const latest=points[points.length-1];
    return `<details class="price-insight"><summary>Historial de ${escapeHTML(quote.title)} · ${escapeHTML(quote.store)}</summary>
        <p>Últimos 90 días · ${escapeHTML(region)} · ${escapeHTML(quote.currency)} · ${escapeHTML(quote.edition||'Producto consultado')}</p>
        <div class="history-summary"><div><span>Menor registrado</span><strong>${money(min)}</strong></div><div><span>Precio consultado</span><strong>${money(quote.price)}</strong></div><div><span>Con datos</span><strong>${points.length} ${points.length===1?'día':'días'}</strong></div></div>
        <p class="history-legend"><span>● Precio observado</span><span>● Día con oferta</span></p><div class="price-chart"><svg viewBox="0 0 680 210" role="img" aria-label="Evolución del mínimo diario en ${escapeHTML(quote.currency)}"><g class="history-grid">${grid}</g>${area?`<path class="history-area" d="${area}"/>`:''}<path class="history-line" d="${line}"/>${dots}<text x="58" y="198">${escapeHTML(points[0].date)}</text><text x="650" y="198" text-anchor="end">${escapeHTML(latest.date)}</text></svg></div>
        ${points.length>1?`<label class="history-day-control">Explorar días <input type="range" min="0" max="${points.length-1}" value="${points.length-1}" aria-valuetext="${escapeHTML(latest.date)}" data-history-picker></label>`:'<p>Primera observación. La curva aparecerá cuando se registren más días.</p>'}
        <output class="history-day-price" aria-live="polite">${escapeHTML(latest.date)} · Mínimo ${money(latest.min)} · Máximo ${money(latest.max)} · ${sale(latest)}</output>
        <details class="price-history-table"><summary>Ver precios por día</summary><table><thead><tr><th>Fecha</th><th>Mínimo</th><th>Máximo</th><th>Estado</th></tr></thead><tbody>${table}</tbody></table></details>
        <small>${history.persistent===false?'Las observaciones de este servidor aún necesitan almacenamiento permanente.':'Observaciones guardadas por tienda, región y moneda.'} Solo se muestran días con consultas.</small>
    </details>`;
}

document.addEventListener('input', event => {
    if (event.target.matches('[data-history-picker]')) {
        const chart = event.target.closest('.price-insight');
        const index = event.target.valueAsNumber;
        const row = chart.querySelectorAll('tbody tr')[index];
        if (!row) return;
        chart.querySelectorAll('.history-point').forEach((bar, position) => {
            bar.classList.toggle('history-point-current', position === index);
        });
        const [date, min, max, sale] = [...row.cells].map(cell => cell.textContent);
        chart.querySelector('.history-day-price').textContent = `${date} · Mínimo ${min} · Máximo ${max} · ${sale}`;
        event.target.setAttribute('aria-valuetext', date);
    }
});

document.addEventListener('click',event=>{
    const point=event.target.closest('[data-history-point]');
    if(!point)return;
    const slider=point.closest('.price-insight').querySelector('[data-history-picker]');
    if(slider){slider.value=point.dataset.historyPoint;slider.dispatchEvent(new Event('input',{bubbles:true}));}
});

const recentDropsPanel = document.getElementById('recentDrops');
let recentDropsRequest = 0;
async function refreshRecentDrops() {
    const generation = ++recentDropsRequest;
    if (!recentDropsPanel.open) return;
    const platform = activeEcosystem;
    const region = currentRegion;
    const scope = `${ECOSYSTEM_META[platform].name} · ${purchaseRegions[region][0]}`;
    const status = document.getElementById('recentDropsStatus');
    const items = document.getElementById('recentDropsItems');
    status.textContent = `Consultando el registro de ${scope}…`;
    items.replaceChildren();
    try {
        const data = await requestJSON('/api/recent-drops?' + new URLSearchParams({platform, region}));
        if (generation !== recentDropsRequest) return;
        if (data.platform !== platform || data.region !== region || !Array.isArray(data.items)) throw new Error('Registro incompleto');
        for (const item of data.items) {
            const url = safeURL(item.url);
            if (!url || item.currency !== purchaseRegions[region][1] || !validWishlistAmount(item.price) ||
                !validWishlistAmount(item.previous) || item.price >= item.previous) continue;
            const row = document.createElement('li');
            const link = document.createElement('a');
            link.href = url;
            link.textContent = item.title;
            const price = document.createElement('span');
            price.textContent = `${item.store} · ${nativeMoney(item.previous, item.currency)} → ${nativeMoney(item.price, item.currency)}`;
            row.append(link, price);
            items.append(row);
        }
        status.textContent = items.children.length ? `${scope} · Bajadas observadas en las últimas 24 horas. Confirma el precio en la tienda.` :
            `${scope} · Aún no hay bajadas observadas en las últimas 24 horas.`;
    } catch {
        if (generation === recentDropsRequest) status.textContent = 'No se pudo consultar el registro. Vuelve a abrir esta sección para reintentar.';
    }
}
recentDropsPanel.addEventListener('toggle', refreshRecentDrops);
