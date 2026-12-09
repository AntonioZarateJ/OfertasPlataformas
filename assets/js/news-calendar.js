const calendarRoot = document.getElementById('newsCalendar');
const calendarData = document.getElementById('newsCalendarData');
const calendarGrid = document.getElementById('newsMonthGrid');
const calendarFilter = document.getElementById('newsCalendarPlatform');
const previousMonth = document.getElementById('newsPreviousMonth');
const nextMonth = document.getElementById('newsNextMonth');
const calendarMonthFormat = new Intl.DateTimeFormat('es-MX',{month:'long',year:'numeric',timeZone:'UTC'});
const calendarDayFormat = new Intl.DateTimeFormat('es-MX',{dateStyle:'full',timeZone:'UTC'});
const calendarToday = Date.parse(calendarRoot.dataset.today);
const calendarEntries = [...calendarData.querySelectorAll('.news-event')].map(node=>({
    node,start:Date.parse(node.dataset.start),end:Date.parse(node.dataset.end),
    platforms:node.dataset.platforms.split(' '),kind:node.dataset.kind,image:node.querySelector('img')?.src
}));
const calendarBaseEntries=calendarEntries.map(e=>({...e,platforms:[...e.platforms],node:e.node.cloneNode(true)}));
const calendarMonth = date => date.getUTCFullYear()*12+date.getUTCMonth();
const monthTime = (month,day = 1) => Date.UTC(Math.floor(month/12),month%12,day);
const firstCalendarMonth = calendarMonth(new Date(calendarToday));
const calendarLimit = firstCalendarMonth+11;
let openCalendarMonth = firstCalendarMonth;
let openCalendarDay = calendarToday;
let calendarKind='';
let calendarReleaseWindows=[],calendarWindowLimit=4,calendarWindowScope='';
const calendarPageSize=matchMedia('(max-width:600px)').matches?6:12;
let calendarDayPage=calendarPageSize;
let calendarWeekStart=calendarToday;
const calendarLabels={pc:'PC',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'};
const kindMatches=(entry,kind)=>!kind || (kind==='news'?!['release','dlc','sale'].includes(entry.kind):entry.kind===kind);
const calendarKinds={release:'🎮 Estreno',dlc:'🧩 DLC / complemento',sale:'🏷️ Rebajas',update:'🔧 Actualización',festival:'✨ Festival',subscription:'🎟️ Suscripción',showcase:'📅 Evento'};
const initialPlatform=new URLSearchParams(location.search).get('plataforma');
if(Object.hasOwn(calendarLabels,initialPlatform))calendarFilter.value=initialPlatform;
const selectedDate=new URLSearchParams(location.search).get('dia');
if(/^\d{4}-\d{2}-\d{2}$/.test(selectedDate||'')&&Date.parse(selectedDate)>=calendarToday&&calendarMonth(new Date(selectedDate))<=calendarLimit){openCalendarDay=Date.parse(selectedDate);openCalendarMonth=calendarMonth(new Date(selectedDate));}

function calendarEventsFor(day) {
    return calendarEntries.filter(entry=>day>=entry.start && day<=entry.end &&
        (!calendarFilter.value || entry.platforms.includes(calendarFilter.value))&&kindMatches(entry,calendarKind))
        .sort((a,b)=>(a.kind==='sale')-(b.kind==='sale')||a.start-b.start);
}
function calendarDates(){return [...new Set(calendarEntries.filter(entry=>(!calendarFilter.value||entry.platforms.includes(calendarFilter.value))&&kindMatches(entry,calendarKind)).map(entry=>Math.max(calendarToday,entry.start)))].sort((a,b)=>a-b);}
function jumpCalendarDate(day){calendarDayPage=calendarPageSize;openCalendarDay=day;calendarWeekStart=day;openCalendarMonth=calendarMonth(new Date(day));renderCalendarMonth();}

function renderCalendarDay() {
    renderCalendarWeek();
    document.getElementById('newsDayTitle').textContent = calendarDayFormat.format(openCalendarDay);
    const agenda = document.getElementById('newsDayEvents');
    const events = calendarEventsFor(openCalendarDay);calendarRoot.dataset.dayEmpty=String(events.length===0);
    document.getElementById('newsDayCount').textContent=`${events.length} ${events.length===1?'evento':'eventos'}`;
    const dates=calendarDates();
    document.getElementById('newsPreviousEvent').disabled=!dates.some(day=>day<openCalendarDay);
    document.getElementById('newsNextEvent').disabled=!dates.some(day=>day>openCalendarDay);
    agenda.replaceChildren(...events.slice(0,calendarDayPage).map(entry=>{
        const event = entry.node.cloneNode(true);
        const image = event.querySelector('img');
        if (image) {
            image.loading = 'lazy';
            image.addEventListener('error',()=>image.remove(),{once:true});
        }
        return event;
    }));
    if(events.length>calendarDayPage){const more=document.createElement('button');more.className='news-next-date';more.textContent=`Ver más · ${events.length-calendarDayPage} pendientes`;more.onclick=()=>{calendarDayPage+=calendarPageSize;renderCalendarDay();};agenda.append(more);}
    if (!events.length) {
        const empty = document.createElement('p');
        empty.className = 'news-day-empty';
        empty.textContent = 'Sin fechas confirmadas para este día y estos filtros.';
        agenda.append(empty);
        const upcoming=calendarEntries.filter(entry=>entry.start>openCalendarDay&&(!calendarFilter.value||entry.platforms.includes(calendarFilter.value))&&kindMatches(entry,calendarKind)).sort((a,b)=>a.start-b.start).slice(0,3);
        for(const entry of upcoming){const button=document.createElement('button');button.className='news-next-date';button.type='button';button.textContent=calendarDayFormat.format(entry.start)+' · '+entry.node.querySelector('h4').textContent;button.onclick=()=>jumpCalendarDate(entry.start);agenda.append(button);}
    }
    for (const button of calendarGrid.querySelectorAll('button')) button.setAttribute('aria-pressed', String(Number(button.dataset.day)===openCalendarDay));
}

function renderCalendarMonth() {
    renderReleaseWindows();
    const first = monthTime(openCalendarMonth);
    document.getElementById('newsMonthTitle').textContent = calendarMonthFormat.format(first);
    document.getElementById('calendarOverviewTitle').textContent=calendarMonthFormat.format(first);document.getElementById('calendarMonthSelect').value=String(openCalendarMonth);
    document.getElementById('calendarMonthBack').disabled=openCalendarMonth===firstCalendarMonth;document.getElementById('calendarMonthForward').disabled=openCalendarMonth===calendarLimit;
    previousMonth.disabled = openCalendarMonth === firstCalendarMonth;
    nextMonth.disabled = openCalendarMonth === calendarLimit;
    const days = (monthTime(openCalendarMonth+1)-first)/radarDayMs;
    const monthEntries=calendarEntries.filter(entry=>entry.start<monthTime(openCalendarMonth+1)&&entry.end>=Math.max(first,calendarToday)&&(!calendarFilter.value||entry.platforms.includes(calendarFilter.value)));
    for(const button of calendarRoot.querySelectorAll('[data-calendar-kind]')){
        button.setAttribute('aria-pressed',String(button.dataset.calendarKind===calendarKind));
        button.querySelector('b').textContent=monthEntries.filter(entry=>kindMatches(entry,button.dataset.calendarKind)).length;
    }
    const leading = (new Date(first).getUTCDay()+6)%7;
    const cells = Array.from({length:leading},()=>document.createElement('span'));
    for (let date=1;date<=days;date++) {
        const day = first+(date-1)*radarDayMs;
        const events = day < calendarToday ? [] : calendarEventsFor(day);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'news-calendar-day';
        button.dataset.day = day;
        button.disabled = day < calendarToday;
        if (day === calendarToday) button.setAttribute('aria-current','date');
        const count = events.length === 1 ? '1 evento' : `${events.length} eventos`;
        button.setAttribute('aria-label', `${calendarDayFormat.format(day)} · ${count}`);
        const number = document.createElement('strong');
        number.textContent = date;
        button.append(number);
        if (events.length) {
            const preview = document.createElement('span');
            preview.className = 'news-calendar-preview';
            preview.setAttribute('aria-hidden','true');
            for (const entry of events.slice(0,2)) {
                const tile = document.createElement('span');
                tile.dataset.newsPlatform = calendarFilter.value || entry.platforms[0];tile.dataset.kind=entry.kind;
                if (entry.image) {
                    const img = document.createElement('img');
                    img.src = entry.image;
                    img.alt = '';
                    img.loading = 'lazy';
                    img.addEventListener('error',()=>{
                        const fallback = document.createElement('i');
                        fallback.className = 'fa-solid fa-gamepad';
                        img.replaceWith(fallback);
                    },{once:true});
                    tile.append(img);
                } else {
                    const icon = document.createElement('i');
                    icon.className = entry.kind === 'festival' ? 'fa-solid fa-star' : 'fa-solid fa-tag';
                    tile.append(icon);
                }
                preview.append(tile);
            }
            if (events.length > 2) {
                const extra = document.createElement('small');
                extra.textContent = `+${events.length-2}`;
                preview.append(extra);
            }
            button.append(preview);
        }
        button.addEventListener('click',()=>{
            openCalendarDay = day;calendarDayPage=calendarPageSize;
            renderCalendarDay();
        });
        cells.push(button);
    }
    calendarGrid.replaceChildren(...cells);
    renderCalendarDay();
}

function turnCalendarMonth(step) {
    openCalendarMonth = Math.max(firstCalendarMonth,Math.min(calendarLimit,openCalendarMonth+step));
    const start = Math.max(calendarToday,monthTime(openCalendarMonth));
    const end = monthTime(openCalendarMonth+1);
    openCalendarDay = start;calendarWeekStart=start;
    for (let day=start;day<end;day+=radarDayMs) {
        if (calendarEventsFor(day).length) {
            openCalendarDay = day;
            break;
        }
    }
    renderCalendarMonth();
}

previousMonth.addEventListener('click',()=>turnCalendarMonth(-1));
nextMonth.addEventListener('click',()=>turnCalendarMonth(1));
calendarFilter.addEventListener('change',()=>{calendarDayPage=calendarPageSize;renderCalendarMonth();});
calendarRoot.querySelector('.news-calendar-stats').addEventListener('click',event=>{const button=event.target.closest('[data-calendar-kind]');if(button){calendarKind=button.dataset.calendarKind;renderCalendarMonth();}});
document.getElementById('newsPreviousEvent').onclick=()=>{const day=calendarDates().filter(day=>day<openCalendarDay).at(-1);if(day!==undefined)jumpCalendarDate(day);};
document.getElementById('newsNextEvent').onclick=()=>{const day=calendarDates().find(day=>day>openCalendarDay);if(day!==undefined)jumpCalendarDate(day);};
calendarRoot.addEventListener('click',event=>{
    const button=event.target.closest('.news-save-date');if(!button)return;
    const item=button.closest('.news-event');
    const title=item.querySelector('h4').textContent;
    const escape=value=>String(value).replace(/\\/g,'\\\\').replace(/\r/g,'').replace(/\n/g,'\\n').replace(/[;,]/g,'\\$&');
    const start=Date.parse(item.dataset.start),end=Date.parse(item.dataset.end)+radarDayMs;
    const date=day=>new Date(day).toISOString().slice(0,10).replaceAll('-','');
    const uid=title.normalize('NFD').replace(/[^a-zA-Z0-9]+/g,'-').slice(0,90);
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
    const text=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//RadarPlay//Agenda//ES','BEGIN:VEVENT',`UID:${date(start)}-${uid}@radarplay`,`DTSTAMP:${stamp}`,`DTSTART;VALUE=DATE:${date(start)}`,`DTEND;VALUE=DATE:${date(end)}`,`SUMMARY:${escape(title)}`,`URL:${item.querySelector('.news-event-actions a').href}`,`DESCRIPTION:${escape(item.querySelector('.news-event-copy>p')?.textContent||'')}`,'END:VEVENT','END:VCALENDAR'].join('\r\n')+'\r\n';
    const url=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='radarplay-'+uid+'.ics';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
document.getElementById('newsCalendarRange').textContent =
    `De ${calendarMonthFormat.format(monthTime(firstCalendarMonth))} a ${calendarMonthFormat.format(monthTime(calendarLimit))}.`;
for(let month=firstCalendarMonth;month<=calendarLimit;month++){document.getElementById('calendarMonthSelect').add(new Option(calendarMonthFormat.format(monthTime(month)),String(month)));}
document.getElementById('calendarMonthSelect').onchange=e=>turnCalendarMonth(Number(e.target.value)-openCalendarMonth);
document.getElementById('calendarMonthBack').onclick=()=>turnCalendarMonth(-1);document.getElementById('calendarMonthForward').onclick=()=>turnCalendarMonth(1);
calendarRoot.hidden = false;
calendarData.hidden = true;
if(selectedDate&&openCalendarDay!==calendarToday)renderCalendarMonth();else turnCalendarMonth(0);

function renderCalendarWeek(){
 if(openCalendarDay<calendarWeekStart||openCalendarDay>=calendarWeekStart+7*radarDayMs)calendarWeekStart=openCalendarDay;
 const board=document.getElementById('newsWeekBoard');board.replaceChildren();
 const fmt=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short',timeZone:'UTC'});
 document.getElementById('newsWeekRange').textContent=fmt.format(calendarWeekStart)+' — '+fmt.format(calendarWeekStart+6*radarDayMs);
 document.getElementById('newsPreviousWeek').disabled=calendarWeekStart<=calendarToday;
 document.getElementById('newsNextWeek').disabled=calendarMonth(new Date(calendarWeekStart+7*radarDayMs))>calendarLimit;
 for(let i=0;i<7;i++){
  const day=calendarWeekStart+i*radarDayMs,entries=calendarEventsFor(day),column=document.createElement('section');column.className='calendar-day-column';column.dataset.selected=String(day===openCalendarDay);
  const heading=document.createElement('button');heading.type='button';heading.className='calendar-column-date';heading.textContent=day===calendarToday?'HOY · '+fmt.format(day):new Intl.DateTimeFormat('es-MX',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'}).format(day);heading.setAttribute('aria-pressed',String(day===openCalendarDay));heading.onclick=()=>{openCalendarDay=day;openCalendarMonth=calendarMonth(new Date(day));calendarDayPage=calendarPageSize;renderCalendarMonth();};column.append(heading);
  for(const entry of entries.slice(0,3)){
   const tile=document.createElement('button');tile.type='button';tile.className='calendar-cover-tile';tile.dataset.newsPlatform=entry.platforms[0];tile.dataset.kind=entry.kind;tile.setAttribute('aria-label',entry.node.querySelector('h4').textContent+' · '+calendarDayFormat.format(day));
   if(entry.image){const img=document.createElement('img');img.src=entry.image;img.alt='';img.loading='lazy';img.decoding='async';img.width=230;img.height=108;tile.append(img);}
   const title=document.createElement('strong');title.textContent=entry.node.querySelector('h4').textContent;const platform=document.createElement('small');platform.textContent=(calendarKinds[entry.kind]||'Anuncio')+' · '+entry.platforms.map(p=>calendarLabels[p]).filter(Boolean).join(' · ');tile.append(title,platform);
   tile.onclick=()=>{openCalendarDay=day;openCalendarMonth=calendarMonth(new Date(day));calendarDayPage=calendarPageSize;renderCalendarMonth();document.getElementById('newsDayTitle').scrollIntoView({block:'nearest'});};column.append(tile);
  }
  const count=document.createElement('button');count.type='button';count.className='calendar-day-count';count.textContent=entries.length?'Ver '+entries.length+' · detalles ↓':'Sin fechas confirmadas';count.disabled=!entries.length;count.onclick=heading.onclick;column.append(count);board.append(column);
 }
 const selected=board.querySelector('[data-selected=true]');if(selected)board.scrollLeft=Math.max(0,selected.offsetLeft-board.offsetLeft);

}
for(const [id,step] of [['newsPreviousWeek',-1],['newsNextWeek',1]])document.getElementById(id).onclick=()=>{calendarWeekStart=Math.max(calendarToday,calendarWeekStart+step*7*radarDayMs);openCalendarDay=calendarWeekStart;openCalendarMonth=calendarMonth(new Date(openCalendarDay));renderCalendarMonth();};
document.getElementById('newsMonthToggle').onclick=event=>{const overview=document.getElementById('newsMonthOverview');overview.hidden=!overview.hidden;event.currentTarget.setAttribute('aria-expanded',String(!overview.hidden));event.currentTarget.textContent=overview.hidden?'🗓️ Ver mes completo':'Volver a vista semanal';};
function calendarComparisonLink(title,platform){const link=document.createElement('a');link.className='news-compare-link';link.dataset.platform=platform;link.href='/?'+new URLSearchParams({buscar:title,plataforma:platform});link.textContent='Buscar precios · '+calendarLabels[platform]+' →';return link;}
function appendCalendarRelease(item){
 if(!item.title||!/^\d{4}-\d{2}-\d{2}$/.test(item.start)||!item.platforms?.length||!item.platforms.every(p=>Object.hasOwn(calendarLabels,p)))return;
 const kind=item.kind==='dlc'?'dlc':'release';
 let url,image;try{url=new URL(item.url);image=item.image?new URL(item.image):null;if(url.protocol!=='https:'||image&&image.protocol!=='https:')return;}catch{return;}
 const titleKey=title=>title.normalize('NFD').replace(/[\u0300-\u036f™®]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
 const same=calendarEntries.find(e=>e.kind===kind&&e.start===Date.parse(item.start)&&titleKey(e.node.querySelector('h4').textContent)===titleKey(item.title));
 if(same){for(const p of item.platforms.filter(p=>!same.platforms.includes(p))){same.platforms.push(p);same.node.dataset.platforms=same.platforms.join(' ');const chip=document.createElement('span');chip.className='news-event-chip';chip.dataset.newsPlatform=p;chip.textContent=calendarLabels[p];same.node.querySelector('.news-event-chips').append(chip);const link=document.createElement('a');link.href=url.href;link.textContent=calendarLabels[p]+' ↗';same.node.querySelector('.news-event-actions').append(link,calendarComparisonLink(item.title,p));}return;}
 const node=document.createElement('article');node.className='news-event';Object.assign(node.dataset,{start:item.start,end:item.start,kind,platforms:item.platforms.join(' '),newsPlatform:item.platforms[0]});
 const media=document.createElement('div');media.className='news-event-media';if(image){const img=document.createElement('img');img.src=image.href;img.loading='lazy';img.decoding='async';img.width=640;img.height=360;img.alt='';media.append(img);}const type=document.createElement('span');type.className='news-event-type';type.textContent=calendarKinds[kind];media.append(type);
 const copy=document.createElement('div');copy.className='news-event-copy';const date=document.createElement('small');date.textContent=calendarDayFormat.format(Date.parse(item.start));const title=document.createElement('h4');title.textContent=item.title;const chips=document.createElement('div');chips.className='news-event-chips';for(const p of item.platforms){const chip=document.createElement('span');chip.className='news-event-chip';chip.dataset.newsPlatform=p;chip.textContent=calendarLabels[p];chips.append(chip);}
 const actions=document.createElement('div');actions.className='news-event-actions';const save=document.createElement('button');save.type='button';save.className='news-save-date';save.textContent='Guardar fecha';const link=document.createElement('a');link.href=url.href;link.textContent=item.sourceType==='editorial'?'Ver fuente ↗':'Ver en tienda ↗';actions.append(save,link);const source=document.createElement('small');source.className='news-event-source';source.textContent=item.source;copy.append(date,title,chips,actions,source);node.append(media,copy);
 for(const p of item.platforms){const compare=document.createElement('a');compare.className='news-compare-link';compare.dataset.platform=p;compare.href='/?'+new URLSearchParams({buscar:item.title,plataforma:p});compare.textContent='Buscar precios · '+calendarLabels[p]+' →';actions.append(compare);}
 if(kind==='dlc'){const condition=document.createElement('small');condition.className='news-dlc-condition';condition.textContent='Complemento: consulta el juego base y los requisitos en la tienda.';copy.append(condition);}
 calendarEntries.push({node,start:Date.parse(item.start),end:Date.parse(item.start),platforms:item.platforms,kind,image:image?.href||''});
}
let liveCalendarRequested=false,calendarRefreshTimer,calendarRefreshAttempts=0,calendarRenderedAt=null;
async function loadCalendarReleases(){
 if(liveCalendarRequested)return;liveCalendarRequested=true;
 const status=document.getElementById('newsLiveStatus');
 try{const response=await fetch('/api/releases',{signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Agenda');const data=await response.json();if(!Array.isArray(data.items))throw Error('Agenda');if(data.checkedAt&&data.checkedAt!==calendarRenderedAt){calendarEntries.splice(0,calendarEntries.length,...calendarBaseEntries.map(e=>({...e,platforms:[...e.platforms],node:e.node.cloneNode(true)})));calendarReleaseWindows=Array.isArray(data.windows)?data.windows:[];data.items.slice(0,1800).forEach(appendCalendarRelease);renderCalendarMonth();calendarRenderedAt=data.checkedAt;}status.textContent=data.loading?'Preparando las fechas de tiendas; puedes explorar los anuncios disponibles.':data.items.length+' lanzamientos consultados · cobertura de hasta un año · '+(data.stale?'última consulta disponible':new Intl.DateTimeFormat('es-MX',{hour:'numeric',minute:'2-digit',timeZone:'America/Mexico_City'}).format(data.checkedAt))+' · cobertura parcial';if(data.sources?.some(s=>s.status!=='ok'))status.textContent+=' · alguna tienda no respondió';if(data.refreshing){calendarRefreshAttempts++;scheduleCalendarRefresh(calendarRefreshAttempts<=6?2000:60000);}else{calendarRefreshAttempts=0;scheduleCalendarRefresh(600000);}}
 catch{status.textContent='Mostrando anuncios revisados. No se pudo actualizar la agenda de tiendas.';scheduleCalendarRefresh(60000);}
}

const calendarObserver=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){loadCalendarReleases();calendarObserver.disconnect();}},{rootMargin:'100px'});calendarObserver.observe(calendarRoot);

function scheduleCalendarRefresh(delay){clearTimeout(calendarRefreshTimer);calendarRefreshTimer=setTimeout(()=>{if(document.hidden){scheduleCalendarRefresh(60000);return;}liveCalendarRequested=false;void loadCalendarReleases();},delay);}
window.addEventListener('pagehide',()=>clearTimeout(calendarRefreshTimer));

function renderReleaseWindows(){
 const root=document.getElementById('calendarReleaseWindows');if(!root)return;const year=String(Math.floor(openCalendarMonth/12)),month=year+'-'+String(openCalendarMonth%12+1).padStart(2,'0'),scope=month+'|'+calendarFilter.value+'|'+calendarKind;
 if(scope!==calendarWindowScope){calendarWindowScope=scope;calendarWindowLimit=4;}
 const rows=calendarReleaseWindows.filter(item=>item.title&&['month','year'].includes(item.precision)&&item.platforms?.some(p=>Object.hasOwn(calendarLabels,p))&&(!calendarFilter.value||item.platforms.includes(calendarFilter.value))&&(!calendarKind||calendarKind==='release')&&(item.precision==='month'?item.releaseWindow===month:item.releaseWindow===year));
 root.hidden=!rows.length;root.replaceChildren();if(!rows.length)return;
 const heading=document.createElement('h3');heading.textContent=year+' · Anunciados sin día confirmado';const note=document.createElement('p');note.textContent='Ventanas de lanzamiento publicadas por la fuente. No se asignan a un día del calendario.';root.append(heading,note);
 const list=document.createElement('div');list.className='calendar-window-list';for(const item of rows.slice(0,calendarWindowLimit)){let url;try{url=new URL(item.url);if(url.protocol!=='https:'||url.hostname!=='vandal.elespanol.com')continue;}catch{continue;}const card=document.createElement('article'),title=document.createElement('strong'),date=document.createElement('small'),platform=document.createElement('span'),link=document.createElement('a');title.textContent=item.title;date.textContent=item.precision==='month'?calendarMonthFormat.format(Date.parse(item.releaseWindow+'-01'))+' · día por confirmar':year+' · mes y día por confirmar';platform.textContent=item.platforms.map(p=>calendarLabels[p]).filter(Boolean).join(' · ');link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Fuente: Vandal ↗';card.append(title,date,platform,link);if(item.stale){const old=document.createElement('small');old.textContent='Última referencia disponible';card.append(old);}list.append(card);}root.append(list);
 if(rows.length>calendarWindowLimit){const more=document.createElement('button');more.type='button';more.className='news-next-date';more.textContent='Ver más anuncios · '+(rows.length-calendarWindowLimit);more.onclick=()=>{calendarWindowLimit+=8;renderReleaseWindows();};root.append(more);}
}
