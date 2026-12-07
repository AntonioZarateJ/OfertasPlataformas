let currentNewsRequested=false,currentNewsRows=[],currentNewsLimit=9;
const currentNewsNames={pc:'PC',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'};
function currentNewsURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function renderCurrentNews(){
 const platform=document.getElementById('currentNewsPlatform').value,rows=currentNewsRows.filter(q=>!platform||q.platform===platform),grid=document.getElementById('currentNewsItems');grid.replaceChildren();
 for(const item of rows.slice(0,currentNewsLimit)){
  const card=document.createElement('article');card.className='current-news-card';card.dataset.newsPlatform=item.platform;
  const art=document.createElement('a');art.href=item.url;art.className='current-news-art';art.setAttribute('aria-label',item.title);
  const fallback=document.createElement('span');fallback.textContent=currentNewsNames[item.platform];art.append(fallback);
  if(currentNewsURL(item.image)){const img=document.createElement('img');img.src=item.image;img.alt='';img.loading='lazy';img.decoding='async';img.width=640;img.height=360;img.onerror=()=>img.remove();art.append(img);}
  const copy=document.createElement('div');copy.className='current-news-copy';const meta=document.createElement('small');meta.textContent=currentNewsNames[item.platform]+(item.language==='en'?' · En inglés':'');
  const h=document.createElement('h3'),link=document.createElement('a');link.href=item.url;link.textContent=item.title;h.append(link);
  const date=document.createElement('time');date.dateTime=new Date(item.publishedAt).toISOString();date.textContent=new Intl.DateTimeFormat('es-MX',{dateStyle:'medium',timeZone:'America/Mexico_City'}).format(item.publishedAt);
  const source=document.createElement('p');source.className='current-news-source';source.append(item.source+' · ',date);if(item.stale)source.append(' · consulta anterior');
  const actions=document.createElement('div');actions.className='news-event-actions';const official=document.createElement('a');official.href=item.url;official.textContent='Leer en la fuente ↗';actions.append(official);
  if(item.gameTitle){const compare=document.createElement('a');compare.href='/?'+new URLSearchParams({buscar:item.gameTitle,plataforma:item.platform});compare.textContent='Buscar precios →';actions.append(compare);}
  if(/^\d{4}-\d{2}-\d{2}$/.test(item.agendaDate||'')){const agenda=document.createElement('a');agenda.href='/calendario?'+new URLSearchParams({dia:item.agendaDate,plataforma:item.platform});agenda.textContent='Ver fecha en agenda →';actions.append(agenda);}
  copy.append(meta,h,source,actions);card.append(art,copy);grid.append(card);
 }
 if(!rows.length){const empty=document.createElement('p');empty.className='news-day-empty';empty.textContent='No hay publicaciones recientes disponibles para esta plataforma. Puedes consultar la agenda.';grid.append(empty);}
 document.getElementById('currentNewsMore').hidden=rows.length<=currentNewsLimit;
}
async function loadCurrentNews(){
 if(currentNewsRequested)return;currentNewsRequested=true;const status=document.getElementById('currentNewsStatus');status.textContent='Consultando publicaciones oficiales…';
 try{const response=await fetch('/api/current-news',{signal:AbortSignal.timeout(18000)});if(!response.ok)throw Error();const data=await response.json();if(!Array.isArray(data.items))throw Error();currentNewsRows=data.items.filter(q=>Object.hasOwn(currentNewsNames,q.platform)&&q.title&&currentNewsURL(q.url)&&Number.isFinite(q.publishedAt));renderCurrentNews();status.textContent=(data.stale?'Últimas publicaciones guardadas':'Publicaciones oficiales')+(data.sources?.some(q=>q.status!=='ok')?' · alguna fuente no pudo actualizarse':'')+'. La fecha de cada tarjeta corresponde a su publicación.';}
 catch{currentNewsRequested=false;status.textContent='No se pudo consultar la actualidad. Vuelve a abrir esta pestaña para reintentar.';}
}
document.getElementById('currentNewsPlatform').onchange=()=>{currentNewsLimit=9;renderCurrentNews();};
document.getElementById('currentNewsMore').onclick=()=>{currentNewsLimit+=9;renderCurrentNews();};
