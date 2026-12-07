let currentNewsRequested=false,currentNewsRows=[],currentNewsLimit=12;
const currentNewsNames={pc:'PC',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch',general:'General'};
const currentNewsTopics={news:'📰 Noticias',announcement:'📣 Anuncio',release:'🚀 Lanzamiento',update:'🔧 Actualización',dlc:'🧩 DLC / expansión',deal:'🏷️ Oferta',free:'🎁 Gratis / prueba',subscription:'🎟️ Suscripción',hardware:'🖥️ Hardware',event:'📅 Evento',rumor:'👀 Rumor / filtración'};
function currentNewsURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function renderCurrentNews(){
 const platform=document.getElementById('currentNewsPlatform').value,topic=document.getElementById('currentNewsCategory').value,sourceFilter=document.getElementById('currentNewsSource').value,rows=currentNewsRows.filter(q=>(!platform||(q.platforms?.length?q.platforms.includes(platform):q.platform===platform))&&(!topic||(q.topics||[q.category||'news']).includes(topic))&&(!sourceFilter||q.source===sourceFilter)),grid=document.getElementById('currentNewsItems');grid.replaceChildren();
 document.getElementById('currentNewsCount').textContent=Math.min(rows.length,currentNewsLimit)+' de '+rows.length+' noticias'+(rows.length!==currentNewsRows.length?' · '+currentNewsRows.length+' en total':'');
 for(const item of rows.slice(0,currentNewsLimit)){
  const card=document.createElement('article');card.className='current-news-card';card.dataset.newsPlatform=item.platform;
  const art=document.createElement('a');art.href=item.url;art.className='current-news-art';art.setAttribute('aria-label',item.title);
  const fallback=document.createElement('span');fallback.textContent=currentNewsNames[item.platform];art.append(fallback);
  if(currentNewsURL(item.image)){const img=document.createElement('img');img.src=item.image;img.alt='';img.loading='lazy';img.decoding='async';img.width=640;img.height=360;img.onerror=()=>img.remove();art.append(img);}
  const copy=document.createElement('div');copy.className='current-news-copy';const meta=document.createElement('small');meta.textContent=(item.platforms?.length?item.platforms.map(p=>currentNewsNames[p]).filter(Boolean).join(' · '):currentNewsNames[item.platform])+(item.language==='en'?' · En inglés':'');
  const badges=document.createElement('div');badges.className='current-news-badges';for(const topic of (item.topics||[item.category||'news']).filter(q=>Object.hasOwn(currentNewsTopics,q)).slice(0,2)){const badge=document.createElement('span');badge.className='current-news-topic';badge.dataset.topic=topic;badge.textContent=currentNewsTopics[topic];badges.append(badge);}
  const h=document.createElement('h3'),link=document.createElement('a');link.href=item.url;link.textContent=item.title;h.append(link);
  const date=document.createElement('time');date.dateTime=new Date(item.publishedAt).toISOString();date.textContent=new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(item.publishedAt);
  const source=document.createElement('p');source.className='current-news-source';source.append(item.source+' · ',date);if(item.stale)source.append(' · consulta anterior');
  const actions=document.createElement('div');actions.className='news-event-actions';const official=document.createElement('a');official.href=item.url;official.textContent='Leer en la fuente ↗';actions.append(official);
  const gamePlatform=item.gamePlatform||item.platform;
  if(item.gameTitle&&gamePlatform!=='general'){const compare=document.createElement('a');compare.href='/?'+new URLSearchParams({buscar:item.gameTitle,plataforma:gamePlatform});compare.textContent='Buscar precios →';actions.append(compare);}
  if(/^\d{4}-\d{2}-\d{2}$/.test(item.agendaDate||'')){const agenda=document.createElement('a');agenda.href='/calendario?'+new URLSearchParams({dia:item.agendaDate,plataforma:gamePlatform});agenda.textContent='Ver fecha en agenda →';actions.append(agenda);}
  copy.append(meta,badges,h,source,actions);card.append(art,copy);grid.append(card);
 }
 if(!rows.length){const empty=document.createElement('p');empty.className='news-day-empty';empty.textContent='No hay noticias con esta combinación. Prueba otro tema o fuente.';grid.append(empty);}
 document.getElementById('currentNewsMore').hidden=rows.length<=currentNewsLimit;
 document.getElementById('currentNewsMore').textContent='Ver otras '+Math.min(12,rows.length-currentNewsLimit)+' noticias · '+Math.max(0,rows.length-currentNewsLimit)+' pendientes';
}
async function loadCurrentNews(){
 if(currentNewsRequested)return;currentNewsRequested=true;const status=document.getElementById('currentNewsStatus');status.textContent='Consultando publicaciones oficiales…';
 try{const response=await fetch('/api/current-news',{signal:AbortSignal.timeout(18000)});if(!response.ok)throw Error();const data=await response.json();if(!Array.isArray(data.items))throw Error();currentNewsRows=data.items.filter(q=>Object.hasOwn(currentNewsNames,q.platform)&&q.title&&currentNewsURL(q.url)&&Number.isFinite(q.publishedAt));const sourceSelect=document.getElementById('currentNewsSource');sourceSelect.replaceChildren(new Option('Todas las fuentes',''),...[...new Set(currentNewsRows.map(q=>q.source))].sort().map(name=>new Option(name+' ('+currentNewsRows.filter(q=>q.source===name).length+')',name)));renderCurrentNews();status.textContent=(data.stale?'Últimas publicaciones guardadas':'Fuentes oficiales y medios')+(data.sources?.some(q=>q.status!=='ok')?' · alguna fuente no pudo actualizarse':'')+'. La fecha de cada tarjeta corresponde a su publicación.';}
 catch{currentNewsRequested=false;status.textContent='No se pudo consultar la actualidad. Vuelve a abrir esta pestaña para reintentar.';}
}
for(const id of ['currentNewsPlatform','currentNewsCategory','currentNewsSource'])document.getElementById(id).onchange=()=>{currentNewsLimit=12;renderCurrentNews();};
document.getElementById('currentNewsMore').onclick=()=>{currentNewsLimit+=12;renderCurrentNews();};
