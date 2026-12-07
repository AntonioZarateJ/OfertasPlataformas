const historyColors=['#70e0c3','#69baff','#f5c96a','#d8a6ff','#ff96b4','#9ddd77','#ffab77','#95a4ff'];
function historySeries(quotes,options={}){
 const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Mexico_City',year:'numeric',month:'2-digit',day:'2-digit'}).format(Date.now());
 const cutoff=new Date(Date.parse(today)-89*86400000).toISOString().slice(0,10);
 const currency=options.currency||quotes.find(q=>q?.history?.points?.length)?.currency||quotes[0]?.currency;
 const seen=new Set();
 return quotes.filter(q=>q&&q.currency===currency&&(!options.regionCode||!q.region||q.region===options.regionCode)).flatMap(q=>{
  const key=[q.store,q.id||q.title,q.currency,q.edition].join('|');if(seen.has(key))return [];seen.add(key);
  const daily=new Map();
  for(const point of (Array.isArray(q.history?.points)?q.history.points:[])){
   if(!point||!/^\d{4}-\d{2}-\d{2}$/.test(point.date)||!Number.isFinite(Date.parse(point.date))||new Date(point.date).toISOString().slice(0,10)!==point.date||point.date<cutoff||point.date>today||!Number.isFinite(point.min)||!Number.isFinite(point.max)||point.min<0||point.max<point.min)continue;
   daily.set(point.date,point);
  }
  return [{quote:q,points:[...daily.values()].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90)}];
 });
}
function historySale(point){return point.onSale===true?'En oferta':point.onSale===false?'Precio regular':'Sin referencia de oferta';}
function observedPriceHistory(quote,region){return observedPriceHistories([quote],region);}
function observedPriceHistories(quotes,region,options={}){
 const series=historySeries(quotes,options),available=series.filter(s=>s.points.length);
 if(!available.length)return '<section class="price-insight"><p>Historial insuficiente: todavía no hay observaciones diarias para estas ofertas.</p></section>';
 const currency=available[0].quote.currency,money=value=>escapeHTML(nativeMoney(value,currency));
 const dates=[...new Set(available.flatMap(s=>s.points.map(p=>p.date)))].sort(),lastIndex=dates.length-1;
 const all=available.flatMap(s=>s.points),min=Math.min(...all.map(p=>p.min)),max=Math.max(...all.map(p=>p.min));
 const padding=Math.max(1,(max-min)*.12,max*.03),ceiling=max+padding,floor=Math.max(0,min-padding);
 const x=date=>dates.length===1?397:82+(Date.parse(date)-Date.parse(dates[0]))/(Date.parse(dates[lastIndex])-Date.parse(dates[0]))*630;
 const y=value=>205-(value-floor)/(ceiling-floor)*170;
 const sameStore=store=>series.filter(s=>s.quote.store===store).length>1;
 const description=s=>{const q=s.quote;if(!sameStore(q.store))return q.edition||q.title;if(q.edition&&series.filter(other=>other.quote.store===q.store&&other.quote.edition===q.edition).length===1)return q.edition;return q.edition&&!String(q.title).toLowerCase().includes(q.edition.toLowerCase())?[q.title,q.edition].join(' · '):q.title||q.edition;};
 const grid=[floor,(floor+ceiling)/2,ceiling].map(value=>`<g><line x1="82" y1="${y(value).toFixed(1)}" x2="712" y2="${y(value).toFixed(1)}"/><text x="72" y="${(y(value)+4).toFixed(1)}" text-anchor="end">${escapeHTML(new Intl.NumberFormat('es-MX',{maximumFractionDigits:ceiling-floor<5?2:0}).format(value))}</text></g>`).join('');
 const legend=series.map((s,index)=>{
  const latest=s.points.at(-1),detail=escapeHTML(description(s));
  return `<button type="button" class="history-source" data-history-toggle="${index}" data-history-color="${index%8}" aria-pressed="${Boolean(latest)}" ${latest?'':'disabled'} title="${detail}"><span class="history-source-dot" aria-hidden="true"></span><span class="history-source-copy"><strong>${escapeHTML(s.quote.store)}</strong><small>${detail}</small></span><span class="history-source-price">${latest?money(latest.min):'Sin registros'}<small>${latest?escapeHTML(latest.date):'Todavía sin historial'}</small></span></button>`;
 }).join('');
 const lines=series.map((s,index)=>{
  if(!s.points.length)return '';
  const color=historyColors[index%8],line=s.points.map((p,i)=>`${i?'L':'M'}${x(p.date).toFixed(1)},${y(p.min).toFixed(1)}`).join(' ');
  return `<g class="history-series" data-history-series="${index}" data-history-color="${index%8}"><path class="history-line" stroke="${color}" d="${line}" ${index>=8?'stroke-dasharray="7 4"':''}/>${s.points.map(p=>`<circle class="history-point ${p.onSale===true?'history-point-sale':''} ${p.date===dates[lastIndex]?'history-point-current':''}" cx="${x(p.date).toFixed(1)}" cy="${y(p.min).toFixed(1)}" r="${p.date===dates[lastIndex]?5:3}" stroke="${color}" data-history-point="${dates.indexOf(p.date)}" tabindex="${p.date===dates[lastIndex]?0:-1}" role="button" aria-label="${escapeHTML(s.quote.store+' · '+description(s)+' · '+p.date+' · '+nativeMoney(p.min,currency)+' · '+historySale(p))}"><title>${escapeHTML(s.quote.store+' · '+description(s)+' · '+p.date)} · ${money(p.min)} · ${historySale(p)}</title></circle>`).join('')}</g>`;
 }).join('');
 const table=dates.map((date,day)=>series.map((s,index)=>{
  const point=s.points.find(p=>p.date===date);if(!point)return '';return `<tr data-history-series="${index}" data-history-day="${day}"><th scope="row">${escapeHTML(date)}</th><td>${escapeHTML(s.quote.store)}<small>${escapeHTML(description(s))}</small></td><td>${point?money(point.min):'Sin registro'}</td><td>${point?money(point.max):'—'}</td><td>${point?historySale(point):'Sin registro'}</td></tr>`;
 }).join('')).join('');
 const selected=series.map((s,index)=>{
  const point=s.points.find(p=>p.date===dates[lastIndex]);return `<span data-history-series="${index}"><strong>${escapeHTML(s.quote.store+' · '+description(s))}</strong> · ${point?money(point.min)+' · '+historySale(point):'Sin registro en esta fecha'}</span>`;
 }).join('');
 return `<details class="price-insight multi-history"><summary>Historial de precios <span>${available.length} ${available.length===1?'línea':'líneas'}</span></summary><p>Últimos 90 días · ${escapeHTML(region)} · ${escapeHTML(currency)}</p><div class="history-sources" role="group" aria-label="Tiendas y ofertas del historial">${legend}</div><p class="history-chart-hint">Último registro por oferta. Toca una tienda para mostrar u ocultar su línea.</p><div class="price-chart"><svg viewBox="0 0 750 250" role="img" aria-label="Historial de precios por tienda en ${escapeHTML(currency)}"><g class="history-grid">${grid}</g>${lines}<text x="82" y="235">${escapeHTML(dates[0])}</text><text x="712" y="235" text-anchor="end">${escapeHTML(dates[lastIndex])}</text></svg></div><p class="history-no-selection" hidden>Selecciona una oferta para ver su línea.</p>${dates.length>1?`<label class="history-day-control">Explorar días <input type="range" min="0" max="${lastIndex}" value="${lastIndex}" aria-valuetext="${escapeHTML(dates[lastIndex])}" data-history-picker></label>`:'<p>Primera observación. Las líneas aparecerán cuando se registren más días.</p>'}<output class="history-day-price" aria-live="polite"><b>${escapeHTML(dates[lastIndex])}</b>${selected}</output><details class="price-history-table"><summary>Ver precios por día</summary><div class="history-table-scroll"><table><thead><tr><th>Fecha</th><th>Tienda / oferta</th><th>Mínimo</th><th>Máximo</th><th>Estado</th></tr></thead><tbody>${table}</tbody></table></div></details><small>Mínimo diario observado. Las líneas unen consultas; no rellenamos días sin registro. ${series.some(s=>s.quote.history?.persistent===false)?'Hay registros sin almacenamiento permanente.':''}</small></details>`;
}
function updateHistoryDay(chart,index){
 const rows=[...chart.querySelectorAll('tbody tr')].filter(row=>Number(row.dataset.historyDay)===index);if(!rows.length)return;
 const output=chart.querySelector('.history-day-price'),date=rows[0].cells[0].textContent;output.replaceChildren();const day=document.createElement('b');day.textContent=date;output.append(day);
 for(const toggle of chart.querySelectorAll('[data-history-toggle]')){const index=toggle.dataset.historyToggle,row=rows.find(r=>r.dataset.historySeries===index),line=document.createElement('span');line.dataset.historySeries=index;line.hidden=toggle.getAttribute('aria-pressed')!=='true';const store=toggle.querySelector('.history-source-copy strong').textContent+' · '+toggle.querySelector('.history-source-copy small').textContent;line.textContent=store+' · '+(!row?'Sin registro en esta fecha':row.cells[2].textContent+' · '+row.cells[4].textContent);output.append(line);}
 chart.querySelectorAll('.history-point').forEach(point=>point.classList.toggle('history-point-current',Number(point.dataset.historyPoint)===index));
 chart.querySelector('[data-history-picker]')?.setAttribute('aria-valuetext',date);
}
document.addEventListener('input',event=>{if(event.target.matches('[data-history-picker]'))updateHistoryDay(event.target.closest('.multi-history'),event.target.valueAsNumber);});
function selectHistoryPoint(point){const chart=point.closest('.multi-history');if(!chart)return;const index=Number(point.dataset.historyPoint),slider=chart.querySelector('[data-history-picker]');if(slider)slider.value=String(index);updateHistoryDay(chart,index);}
document.addEventListener('click',event=>{
 const toggle=event.target.closest('[data-history-toggle]');
 if(toggle){const chart=toggle.closest('.multi-history'),hide=toggle.getAttribute('aria-pressed')==='true';toggle.setAttribute('aria-pressed',String(!hide));chart.querySelectorAll('[data-history-series]').forEach(node=>{if(node.dataset.historySeries!==toggle.dataset.historyToggle)return;if(hide)node.setAttribute('hidden','');else node.removeAttribute('hidden');});chart.querySelector('.history-no-selection').hidden=Boolean(chart.querySelector('[data-history-toggle][aria-pressed="true"]'));return;}
 const point=event.target.closest('[data-history-point]');if(point)selectHistoryPoint(point);
});
document.addEventListener('keydown',event=>{const point=event.target.closest('[data-history-point]');if(point&&['Enter',' '].includes(event.key)){event.preventDefault();selectHistoryPoint(point);}});

function resizePriceHistory(chart){
 const svg=chart.querySelector('.price-chart svg');if(!svg)return;
 const width=Math.max(260,Math.min(750,svg.clientWidth));if(!svg.clientWidth)return;
 const left=width<500?65:82,right=width-24;
 svg.setAttribute('viewBox','0 0 '+width+' 250');
 svg.querySelectorAll('.history-grid line').forEach(line=>{line.setAttribute('x1',left);line.setAttribute('x2',right);});svg.querySelectorAll('.history-grid text').forEach(text=>text.setAttribute('x',left-10));
 for(const series of svg.querySelectorAll('.history-series')){const dots=[...series.querySelectorAll('.history-point')];for(const dot of dots){dot.dataset.historyBaseX ||= dot.getAttribute('cx');dot.setAttribute('cx',(left+(Number(dot.dataset.historyBaseX)-82)/630*(right-left)).toFixed(1));}series.querySelector('path').setAttribute('d',dots.map((dot,i)=>(i?'L':'M')+dot.getAttribute('cx')+','+dot.getAttribute('cy')).join(' '));}
 const labels=[...svg.children].filter(n=>n.tagName.toLowerCase()==='text');labels[0]?.setAttribute('x',left);labels[1]?.setAttribute('x',right);
}
let historyResizeScheduled=false;
window.addEventListener('resize',()=>{if(historyResizeScheduled)return;historyResizeScheduled=true;requestAnimationFrame(()=>{historyResizeScheduled=false;document.querySelectorAll('.multi-history[open]').forEach(resizePriceHistory);});});
document.addEventListener('toggle',event=>{if(event.target.matches('.multi-history[open]'))requestAnimationFrame(()=>resizePriceHistory(event.target));},true);
