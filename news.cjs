const {events,subscriptions} = require('./news-data.cjs');
const {benefits}=require('./subscription-benefits.cjs');
const schedule = require('./assets/js/radar-mexico-rotation.js');
const {radarDayMs, radarCalendarDay, radarWeekStart, radarPicksAt} = require('./assets/js/radar-calendar.js');

const site = 'https://salesplataforms.onrender.com';
const feedPath = '/novedades/rss.xml';
const labels = {pc:'PC', xbox:'Xbox', ps:'PlayStation', switch:'Nintendo Switch'};
const icons = {pc:'fa-solid fa-desktop', xbox:'fa-brands fa-xbox', ps:'fa-brands fa-playstation', switch:'fa-solid fa-gamepad'};
const dates = new Intl.DateTimeFormat('es-MX', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'});
const saleDates = new Intl.DateTimeFormat('es-MX', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
const planMoney = new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'});

const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));

function radarWeeks(now) {
    const today = radarCalendarDay(now);
    const currentMonday = radarWeekStart(today);
    const start = Date.parse(schedule.startsOn);
    const weeks = [];
    for (let offset = 0; offset < 4; offset++) {
        const monday = currentMonday - offset * 7 * radarDayMs;
        const firstDay = Math.max(monday, start);
        if (firstDay > today || firstDay >= monday + 7 * radarDayMs) break;
        const picks = radarPicksAt(schedule, firstDay);
        if (picks) weeks.push({monday, firstDay, picks, key:new Date(monday).toISOString().slice(0, 10)});
    }
    return weeks;
}

function newsPage({title, description, body, script, shared = false, ads = true}) {
    return `<!doctype html>
<html lang="es-MX">
<head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="description" content="${escape(description)}">
    ${shared ? '<meta name="robots" content="noindex, nofollow">' : !ads ? '' : '<meta name="google-adsense-account" content="ca-pub-3694361139232800"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3694361139232800" crossorigin="anonymous"></script>'}
    <title>${escape(title)} · RadarPlay</title>
    <link rel="icon" href="/assets/brand/radarplay.svg" type="image/svg+xml">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" integrity="sha512-DTOQO9RWCH3ppGqcWaEA1BIZOC6xxalwEsw9c2QQeAIftl+Vegovlnee1c9QX4TctnWMn13TZye+giMm8e2LwA==" crossorigin="anonymous">
    <link rel="stylesheet" href="/assets/css/legal.css"><link rel="stylesheet" href="/assets/css/news.css">
    <link rel="alternate" type="application/rss+xml" title="RadarPlay semanal" href="${feedPath}">
    ${shared ? '' : '<link rel="stylesheet" href="/assets/css/membership-shop.css"><link rel="stylesheet" href="/assets/css/membership-redesign.css"><script src="/assets/js/radar-calendar.js" defer></script><script src="/assets/js/news-calendar.js" defer></script><script src="/assets/js/current-news.js" defer></script><script src="/assets/js/access-cache.js" defer></script><script src="/assets/js/membership-brand.js" defer></script><script src="/assets/js/membership-shop.js" defer></script>'}
    <script src="/assets/js/${script}" defer></script>
<link rel="stylesheet" href="/assets/css/seasonal.css"><script src="/assets/js/seasonal.js" defer></script>
<link rel="stylesheet" href="/assets/css/page-navigation.css"><script src="/assets/js/page-navigation.js" defer></script>
</head>
<body class="news-page">
    <header><a class="brand" href="/"><img src="/assets/brand/radarplay.svg" width="40" height="40" alt="">Radar<span>Play</span></a><a href="/">← Volver al catálogo</a></header>
    <main><div class="news-hero"><span class="news-hero-icon" aria-hidden="true"><i class="fa-solid ${shared ? 'fa-list' : 'fa-calendar-days'}"></i></span><div><h1>${escape(title)}</h1><p>${escape(description)}</p></div></div>${body}</main>
    <footer><a href="/cupones">Cupones de juegos</a><a href="/tiendas">Tiendas y compra</a><a href="/radar-mexico">Radar de México</a><a href="/suscripciones">Planes de suscripción</a><a href="/calendario">Agenda de lanzamientos</a><a href="/privacidad">Aviso de privacidad</a></footer>
</body>
</html>`;
}

function renderEvent(event) {
    const platforms=event.platforms;
    event={...event,platforms,image:event.image||`/assets/events/${event.kind==='sale'?(platforms[0]==='xbox'?'xbox-sale':platforms[0]==='ps'?'ps-sale':'steam-sale'):event.kind==='showcase'?'awards':'festival'}.svg`};
    const end = event.end || event.start;
    const date = saleDates.formatRange(Date.parse(event.start), Date.parse(end));
    const chips = event.platforms.map(platform=>`<span class="news-event-chip" data-news-platform="${platform}"><i class="${icons[platform]}" aria-hidden="true"></i> ${labels[platform]}</span>`).join('');
    const category = {release:'Estreno',dlc:'DLC / complemento',sale:'Rebajas',festival:'Festival',subscription:'Suscripciones',showcase:'Evento',update:'Actualización'}[event.kind]||'Anuncio';
    return `<article class="news-event" data-start="${event.start}" data-end="${end}" data-kind="${event.kind}" data-platforms="${event.platforms.join(' ')}" data-news-platform="${event.platforms[0]}">
        <div class="news-event-media">${event.image ? `<img src="${escape(event.image)}" loading="lazy" decoding="async" width="640" height="320" alt="">` : `<i class="${icons[event.platforms[0]]}" aria-hidden="true"></i>`}<span class="news-event-type">${category}</span></div>
        <div class="news-event-copy"><small>${escape(date)}</small><h4>${escape(event.title)}</h4><div class="news-event-chips">${chips}</div>
        ${event.hardware?`<small class="news-event-hardware">${escape(event.hardware)}</small>`:''}${event.kind!=='release'&&event.note ? `<p>${escape(event.note)}</p>` : ''}
        ${event.details?.length||event.kind==='release'&&event.note?`<details class="news-event-details"><summary><i class="fa-solid fa-circle-info" aria-hidden="true"></i> Qué debes saber</summary><ul>${[...(event.kind==='release'&&event.note?[event.note]:[]),...(event.details||[])].map(note=>`<li>${escape(note)}</li>`).join('')}</ul></details>`:''}
        <div class="news-event-actions"><button type="button" class="news-save-date"><i class="fa-regular fa-calendar-plus" aria-hidden="true"></i> Guardar fecha</button><a class="news-official-source" href="${escape(event.url)}">Fuente oficial ↗</a>${['release','dlc','update'].includes(event.kind)?event.platforms.map(p=>`<a class="news-compare-link" data-platform="${p}" href="/?${escape(new URLSearchParams({buscar:event.gameTitle||event.title.split(' · ')[0],plataforma:p}).toString())}">Buscar precios · ${labels[p]} →</a>`).join(''):''}</div><small class="news-event-source">${escape(event.source||new URL(event.url).hostname.replace('www.',''))}${event.verifiedAt?' · revisado '+escape(event.verifiedAt):''}</small></div></article>`;
}
function renderNews(now,section='') {
    const today = new Date(radarCalendarDay(now)).toISOString().slice(0,10);
    const calendar = events.filter(event=>(event.end || event.start) >= today).map(renderEvent).join('');
    const artURL=(image)=>{
        if(image.startsWith('/assets/'))return image;
        const url=new URL(image);
        if(url.hostname==='store-images.s-microsoft.com'){url.searchParams.set('w','640');url.searchParams.set('h','480');url.searchParams.set('q','80');}
        if(url.hostname==='image.api.playstation.com')url.searchParams.set('w','640');
        return url.href;
    };
    const plans = subscriptions.map(service => `<li class="news-membership" data-subscription="${service.platform}" data-news-platform="${service.platform}">
        <header><span class="news-service-icon" aria-hidden="true"><i class="${icons[service.platform]}"></i></span>
        <div><p class="news-platform">${labels[service.platform]}</p><h3>${service.name}</h3></div></header>
        <div class="membership-stage"><div class="membership-visual"><div class="membership-pass" aria-hidden="true"><img class="membership-art" src="${escape(artURL(benefits[service.platform].plans[0].art.image))}" width="640" height="480" loading="lazy" decoding="async" alt=""><div class="membership-pass-top"><span>RADARPLAY · ${labels[service.platform]}</span><i class="${icons[service.platform]}"></i></div><strong>${escape(service.name)}</strong><span class="membership-pass-plan">${escape(service.plans[0][0])}</span><div class="membership-pass-bottom"><span>EXPLORA TU PLAN</span><i class="fa-solid fa-gamepad"></i></div></div><p class="membership-art-credit">Arte de <span>${escape(benefits[service.platform].plans[0].art.title)}</span> · ilustrativo</p></div><div class="membership-selector"><p class="membership-instruction">Elige un plan y descubre qué incluye</p><div class="membership-tabs" role="group" aria-label="Planes de ${escape(service.name)}" hidden>${service.plans.map(([name],i)=>`<button type="button" data-plan-index="${i}" aria-pressed="${i===0}">${escape(name)}</button>`).join('')}</div>
        <div class="news-plan-grid">${service.plans.map(([name,note,prices],i)=>{const detail=benefits[service.platform].plans[i];return `<article data-membership-plan="${i}" data-plan-art="${escape(artURL(detail.art.image))}" data-plan-art-title="${escape(detail.art.title)}"><h4>${name}</h4>
        <p>${note}</p><div class="news-plan-rates">${prices.length ? prices.map(([amount,period])=>`<div><strong>${planMoney.format(amount)}</strong><small>MXN / ${period}</small></div>`).join('') : '<span>Precio en Play Store</span>'}</div><p class="membership-perks-hint">Toca un beneficio para ver sus detalles.</p><ul class="membership-perks">${detail.features.map(([icon,value,title,note])=>`<li><details class="membership-perk"><summary><i class="fa-solid fa-${icon}" aria-hidden="true"></i><div><strong>${escape(value)}</strong><span>${escape(title)}</span></div><i class="fa-solid fa-chevron-down membership-perk-arrow" aria-hidden="true"></i></summary><small>${escape(note)}</small></details></li>`).join('')}</ul></article>`;}).join('')}</div>
        <a class="news-cta" href="${escape(service.url)}">Ver suscripción oficial <span aria-hidden="true">↗</span></a><a class="membership-conditions" href="${escape(benefits[service.platform].source)}">Ver condiciones de los beneficios ↗</a></div></div></li>`).join('');
    const week = radarWeeks(now)[0];
    const featured = week ? Object.entries(week.picks).map(([key,pick]) => `<li data-news-platform="${key}">
        <a href="${escape(pick.url)}"><img src="${escape(pick.image)}" alt="" width="460" height="215" loading="lazy" decoding="async">
        <div><span class="news-platform">${labels[key]}</span><strong>${escape(pick.title)}</strong></div></a>
    </li>`).join('') : '';
    return newsPage({
        ads:false,
        title:section==='suscripciones'?'Suscripciones para jugar':section==='calendario'?'Calendario y agenda gamer':'Novedades de RadarPlay', description:'Tu semana de juegos en México.', script:'news.js',
        body:`<nav class="news-jumps" aria-label="En esta página" data-start-panel="${section}">
            <a href="#resumen"><i class="fa-solid fa-star" aria-hidden="true"></i> Radar semanal</a>
            <a href="#calendario"><i class="fa-solid fa-calendar-days" aria-hidden="true"></i> Calendario</a>
            <a href="#actualidad"><i class="fa-regular fa-newspaper" aria-hidden="true"></i> Actualidad</a>
            <a href="#suscripciones"><i class="fa-solid fa-layer-group" aria-hidden="true"></i> Suscripciones</a>
        </nav>
        <section id="resumen" class="news-panel">
            <div class="news-section-heading"><div><h2>Selección de la semana</h2>
            ${week ? `<p>Semana del ${dates.format(week.monday)}</p>` : '<p>La próxima selección aparecerá aquí.</p>'}</div>
            <a class="news-cta" href="/radar-mexico">Ver Radar de México <span aria-hidden="true">→</span></a></div>
            ${featured ? `<ul class="news-featured">${featured}</ul>` : ''}
        </section>
        <section id="actualidad" class="news-panel"><div class="news-section-heading"><div><h2>En el radar de hoy</h2><p>Noticias y anuncios de medios y fuentes oficiales.</p></div><span id="currentNewsCount" class="current-news-count" role="status"></span></div><div class="current-news-filters"><label>🎮 Plataforma <select id="currentNewsPlatform"><option value="">Todas</option>${Object.entries(labels).map(([p,label])=>`<option value="${p}">${label}</option>`).join('')}<option value="general">General</option></select></label><label>🗂️ Tema <select id="currentNewsCategory"><option value="">Todos los temas</option><option value="announcement">📣 Anuncios</option><option value="release">🚀 Lanzamientos</option><option value="update">🔧 Actualizaciones</option><option value="dlc">🧩 DLC y expansiones</option><option value="deal">🏷️ Ofertas</option><option value="free">🎁 Gratis y pruebas</option><option value="subscription">🎟️ Suscripciones</option><option value="hardware">🖥️ Hardware</option><option value="event">📅 Eventos</option><option value="rumor">👀 Rumores y filtraciones</option><option value="news">📰 Otras noticias</option></select></label><label>🌐 Fuente <select id="currentNewsSource"><option value="">Todas las fuentes</option></select></label></div><p id="currentNewsStatus" role="status">Abre Actualidad para consultar las publicaciones.</p><div id="currentNewsItems" class="current-news-grid"></div><button type="button" id="currentNewsMore" class="news-cta" hidden>Ver más noticias</button></section>
        <section id="calendario" class="news-panel"><h2>Tu agenda de juegos</h2>
            <div class="news-calendar" id="newsCalendar" data-today="${today}" hidden>
                <div class="news-calendar-top"><div class="news-calendar-month"><button type="button" id="newsPreviousMonth" aria-label="Mes anterior">‹</button>
                    <h3 id="newsMonthTitle" aria-live="polite"></h3><button type="button" id="newsNextMonth" aria-label="Mes siguiente">›</button></div>
                    <label>Plataforma <select id="newsCalendarPlatform"><option value="">Todas</option>${Object.entries(labels).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label></div>
                <div class="news-calendar-stats" role="group" aria-label="Tipo de evento"><button type="button" data-calendar-kind="" aria-pressed="true">✨ Todo <b></b></button><button type="button" data-calendar-kind="release" aria-pressed="false">🎮 Lanzamientos <b></b></button><button type="button" data-calendar-kind="dlc" aria-pressed="false">🧩 DLC <b></b></button><button type="button" data-calendar-kind="sale" aria-pressed="false">🏷️ Ofertas <b></b></button><button type="button" data-calendar-kind="news" aria-pressed="false">📅 Eventos y extras <b></b></button></div>
                <p class="calendar-intro">Elige un día y descubre qué llega a tu plataforma.</p><div class="calendar-week-controls"><button type="button" id="newsPreviousWeek" aria-label="Semana anterior">‹</button><strong id="newsWeekRange"></strong><button type="button" id="newsNextWeek" aria-label="Semana siguiente">›</button><button type="button" id="newsMonthToggle" aria-expanded="false">🗓️ Ver mes completo</button></div><div id="newsWeekBoard" class="calendar-week-board" aria-label="Lanzamientos por día"></div><small class="calendar-swipe">Desliza para ver más días →</small><p id="newsLiveStatus" role="status">Consultando próximos lanzamientos…</p><div class="news-calendar-body"><div id="newsMonthOverview" hidden><div class="calendar-month-navigation"><button type="button" id="calendarMonthBack" aria-label="Mes anterior en vista mensual">‹</button><h3 id="calendarOverviewTitle" aria-live="polite"></h3><button type="button" id="calendarMonthForward" aria-label="Mes siguiente en vista mensual">›</button><label>Ir al mes <select id="calendarMonthSelect" aria-label="Elegir mes del calendario"></select></label></div><div class="news-calendar-week" aria-hidden="true"><span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span></div>
                    <div id="newsMonthGrid" class="news-month-grid" role="group" aria-label="Días del mes"></div></div>
                    <div class="news-day-agenda"><div class="news-agenda-heading"><i class="fa-regular fa-calendar-check" aria-hidden="true"></i><div><small>Tu agenda gamer</small><h3 id="newsDayTitle" aria-live="polite"></h3></div></div><div class="news-agenda-controls"><button type="button" id="newsPreviousEvent">← Fecha anterior</button><span id="newsDayCount"></span><button type="button" id="newsNextEvent">Próxima fecha →</button></div><div id="newsDayEvents"></div></div></div>
                <div id="calendarReleaseWindows" class="calendar-release-windows" hidden></div><p id="newsCalendarRange"></p>
            </div>
            <div id="newsCalendarData">${calendar || '<p>Aún no hay fechas confirmadas.</p>'}</div>
            <p class="news-calendar-caption">Fechas de tiendas y referencias editoriales. Consulta la fuente: la cobertura es parcial y las fechas pueden cambiar.</p>

        </section>
        <section id="suscripciones" class="news-panel"><h2>Catálogos de suscripción</h2><p class="membership-date">Consulta del ${dates.format(radarCalendarDay(now))} · Las tarifas oficiales se actualizan al abrir esta sección. Los importes iniciales son referencias de México del 18 de noviembre de 2026.</p>
            <p class="membership-disclaimer">El arte es ilustrativo; no confirma que el juego esté incluido en el plan.</p>
            <div id="newsSubscriptionLabel" hidden><label for="newsSubscriptionFilter">Plataforma</label>
                <select id="newsSubscriptionFilter"><option value="">Todas</option>${Object.entries(labels).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select>
            </div>
            <ul class="news-plans">${plans}</ul>
        </section>`
    });
}

function renderNewsPage(pathname, now = new Date()) {
    if (['/novedades','/suscripciones','/calendario'].includes(pathname)) return renderNews(now,pathname==='/novedades'?'':pathname.slice(1));
    if (pathname !== '/lista-compartida') return null;
    return newsPage({
        title:'Lista compartida', description:'Juegos seleccionados para compartir en RadarPlay.', shared:true, script:'shared-list.js',
        body:'<p id="sharedStatus" role="status">Abre el enlace completo para ver la lista.</p><ul class="news-cards" id="sharedItems"></ul><noscript><p>Activa JavaScript para abrir esta lista.</p></noscript>'
    });
}

function renderNewsFeed(now = new Date()) {
    const items = radarWeeks(now).map(week => {
        const text = Object.entries(week.picks).map(([platform, pick]) => labels[platform] + ' — ' + pick.title + '. ' + pick.reason).join('\n');
        return `<item><title>${escape('Radar de México · Semana del ' + dates.format(week.monday))}</title>
            <link>${site}/radar-mexico</link><guid isPermaLink="false">radarplay.week.${week.key}</guid>
            <pubDate>${new Date(week.firstDay + 6 * 3_600_000).toUTCString()}</pubDate><description>${escape(text)}</description></item>`;
    }).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>RadarPlay semanal</title>
<link>${site}/novedades</link><description>Selección semanal para PC, Xbox, PlayStation y Nintendo Switch en México.</description>
<language>es-MX</language><atom:link href="${site}${feedPath}" rel="self" type="application/rss+xml"/>${items}</channel></rss>`;
}

module.exports = {renderNewsPage, renderNewsFeed, feedPath};
