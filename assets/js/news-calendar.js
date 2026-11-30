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
const calendarMonth = date => date.getUTCFullYear()*12+date.getUTCMonth();
const monthTime = (month,day = 1) => Date.UTC(Math.floor(month/12),month%12,day);
const firstCalendarMonth = calendarMonth(new Date(calendarToday));
const calendarLimit = Math.min(firstCalendarMonth+12, Math.max(firstCalendarMonth+3,
    ...calendarEntries.map(entry=>calendarMonth(new Date(entry.end)))));
let openCalendarMonth = firstCalendarMonth;
let openCalendarDay = calendarToday;
let calendarKind='';
const kindMatches=(entry,kind)=>!kind || (kind==='news'?!['release','sale'].includes(entry.kind):entry.kind===kind);
const selectedDate=new URLSearchParams(location.search).get('dia');
if(/^\d{4}-\d{2}-\d{2}$/.test(selectedDate||'')&&Date.parse(selectedDate)>=calendarToday&&calendarMonth(new Date(selectedDate))<=calendarLimit){openCalendarDay=Date.parse(selectedDate);openCalendarMonth=calendarMonth(new Date(selectedDate));}

function calendarEventsFor(day) {
    return calendarEntries.filter(entry=>day>=entry.start && day<=entry.end &&
        (!calendarFilter.value || entry.platforms.includes(calendarFilter.value))&&kindMatches(entry,calendarKind))
        .sort((a,b)=>(a.kind==='sale')-(b.kind==='sale')||a.start-b.start);
}
function calendarDates(){return [...new Set(calendarEntries.filter(entry=>(!calendarFilter.value||entry.platforms.includes(calendarFilter.value))&&kindMatches(entry,calendarKind)).map(entry=>Math.max(calendarToday,entry.start)))].sort((a,b)=>a-b);}
function jumpCalendarDate(day){openCalendarDay=day;openCalendarMonth=calendarMonth(new Date(day));renderCalendarMonth();}

function renderCalendarDay() {
    document.getElementById('newsDayTitle').textContent = calendarDayFormat.format(openCalendarDay);
    const agenda = document.getElementById('newsDayEvents');
    const events = calendarEventsFor(openCalendarDay);
    document.getElementById('newsDayCount').textContent=`${events.length} ${events.length===1?'evento':'eventos'}`;
    const dates=calendarDates();
    document.getElementById('newsPreviousEvent').disabled=!dates.some(day=>day<openCalendarDay);
    document.getElementById('newsNextEvent').disabled=!dates.some(day=>day>openCalendarDay);
    agenda.replaceChildren(...events.map(entry=>{
        const event = entry.node.cloneNode(true);
        const image = event.querySelector('img');
        if (image) {
            image.loading = 'eager';
            image.addEventListener('error',()=>image.remove(),{once:true});
        }
        return event;
    }));
    if (!events.length) {
        const empty = document.createElement('p');
        empty.className = 'news-day-empty';
        empty.textContent = 'Sin lanzamientos ni ventas confirmados para este día.';
        agenda.append(empty);
        const upcoming=calendarEntries.filter(entry=>entry.start>openCalendarDay&&(!calendarFilter.value||entry.platforms.includes(calendarFilter.value))&&kindMatches(entry,calendarKind)).sort((a,b)=>a.start-b.start).slice(0,3);
        for(const entry of upcoming){const button=document.createElement('button');button.className='news-next-date';button.type='button';button.textContent=calendarDayFormat.format(entry.start)+' · '+entry.node.querySelector('h4').textContent;button.onclick=()=>jumpCalendarDate(entry.start);agenda.append(button);}
    }
    for (const button of calendarGrid.querySelectorAll('button')) button.setAttribute('aria-pressed', String(Number(button.dataset.day)===openCalendarDay));
}

function renderCalendarMonth() {
    const first = monthTime(openCalendarMonth);
    document.getElementById('newsMonthTitle').textContent = calendarMonthFormat.format(first);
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
                tile.dataset.newsPlatform = calendarFilter.value || entry.platforms[0];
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
            openCalendarDay = day;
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
    openCalendarDay = start;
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
calendarFilter.addEventListener('change',renderCalendarMonth);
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
calendarRoot.hidden = false;
calendarData.hidden = true;
if(selectedDate&&openCalendarDay!==calendarToday)renderCalendarMonth();else turnCalendarMonth(0);
