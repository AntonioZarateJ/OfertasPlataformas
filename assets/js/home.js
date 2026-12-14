const homeNames={pc:'PC Gaming',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'};
const homeIcons={pc:'fa-brands fa-steam',xbox:'fa-brands fa-xbox',ps:'fa-brands fa-playstation',switch:'fa-solid fa-gamepad'};
const homeNode=document.createElement('section');homeNode.id='radarHome';homeNode.setAttribute('aria-label','Inicio de RadarPlay');
homeNode.innerHTML=`<div class="home-intro"><div><span class="home-kicker">TU PRÓXIMA PARTIDA EMPIEZA AQUÍ</span><h1>Todo tu mundo gamer.<br><em>En un solo radar.</em></h1><p>Descubre juegos, compara precios y encuentra tu próxima aventura.</p></div><a class="home-orbit-link" href="/radar-mexico"><span class="home-radar-screen" aria-hidden="true"><span class="home-radar-sweep"></span><i></i><i></i><i></i></span><span class="home-radar-copy"><small>DESCUBRE TU PRÓXIMA PARTIDA</small><strong>Radar de México <b>↗</b></strong><span>Una selección para explorar hoy</span></span></a></div>
<nav id="homePlatforms" class="home-platforms" aria-label="Elige tu plataforma">${Object.entries(homeNames).map(([p,name])=>`<a href="/?plataforma=${p}" data-home-platform="${p}" class="home-platform home-${p}"><i class="${homeIcons[p]}" aria-hidden="true"></i><span><strong>${name}</strong><small>Ofertas y catálogo</small></span><b aria-hidden="true">↗</b></a>`).join('')}</nav>
<section id="homeSearchChoices" class="home-search-choices" hidden aria-live="polite"></section>
<div id="homeFeatureSlot"></div>
<nav class="home-destinations" aria-label="Explora RadarPlay"><a href="#homeFreePlatforms" class="home-tile home-free"><span>🎁</span><strong>Más formas de jugar</strong><p>Regalos para conservar, free-to-play, pruebas y acceso con suscripción.</p><b>Explorar juegos gratis →</b></a><a href="/suscripciones" class="home-tile home-plans"><span>🎟️</span><strong>Elige tu próximo pase</strong><p>Game Pass, PlayStation Plus y Nintendo Switch Online. Compara lo que incluyen.</p><b>Ver planes y saldo →</b></a><a href="/cupones" class="home-tile home-coupons"><span>🏷️</span><strong>Un extra para ahorrar</strong><p>Códigos, condiciones y fechas. Revisa qué cupón aplica a tu compra.</p><b>Explorar cupones →</b></a></nav>
<section class="home-gift-preview google-anno-skip" aria-labelledby="homeGiftTitle">
 <div class="home-gift-copy"><span class="home-gift-icon" aria-hidden="true"><i class="fa-solid fa-gift"></i></span>
 <h2 id="homeGiftTitle">Giftcards para regalar y recargar</h2><p>Compara precios de saldo, suscripciones y monedas. Revisa el importe y el país de canje antes de comprar.</p>
 <a id="homeGiftLink" href="/giftcards">Explorar giftcards <span aria-hidden="true">→</span></a></div>
 <div id="homeGiftPicks" class="home-gift-picks" aria-label="Vista previa del catálogo">
  <a href="/giftcards?tipo=giftcard"><i class="fa-solid fa-wallet" aria-hidden="true"></i><strong>Saldo y tarjetas</strong></a>
  <a href="/giftcards?tipo=subscription"><i class="fa-solid fa-ticket" aria-hidden="true"></i><strong>Suscripciones</strong></a>
  <a href="/giftcards?tipo=ingame"><i class="fa-solid fa-coins" aria-hidden="true"></i><strong>Monedas de juegos</strong></a>
 </div>
</section>
<section id="homeFreePlatforms" class="home-free-hub" aria-label="Juegos gratis por plataforma"><div class="home-free-heading"><span class="home-gift" aria-hidden="true">🎁</span><div><span class="home-kicker">TU SIGUIENTE PARTIDA PUEDE EMPEZAR AQUÍ</span><h2>Descubre qué puedes jugar hoy</h2><p>Para conservar · Free-to-play · Pruebas · Con suscripción</p></div></div><nav class="home-free-platforms" aria-label="Elige plataforma para juegos gratis">${Object.entries(homeNames).map(([p,name])=>`<a class="home-${p}" href="/?plataforma=${p}&amp;gratis=1"><i class="${homeIcons[p]}" aria-hidden="true"></i><span><strong>${name}</strong><small>Explorar gratis y acceso incluido</small></span><b>→</b></a>`).join('')}</nav><small class="home-free-note">Cada juego indica sus condiciones: una suscripción de pago no es un regalo.</small></section><div class="home-editorial"><section class="home-news"><div class="home-section-title"><div><span class="home-kicker">LO QUE SE MUEVE</span><h2>Actualidad en tu radar</h2></div><a href="/novedades#actualidad">Todas las noticias ↗</a></div><div id="homeNewsList" role="status"><p class="home-placeholder">Consultando las últimas publicaciones…</p></div></section><aside class="home-side"><a href="/tiendas"><span>🏪</span><strong>Conoce dónde compras</strong><p>Tiendas oficiales y mercados externos, activación y región.</p><b>Explorar tiendas →</b></a><button type="button" id="homeWishlist"><span>♥</span><strong>Que no se te escape</strong><p>Guarda tus favoritos y vuelve a comparar sus precios.</p><b>Abrir mi wishlist →</b></button></aside></div><div id="homeAgendaSlot"></div>
<div class="home-how"><span>01 <strong>Elige tu plataforma</strong></span><span>02 <strong>Compara opciones</strong></span><span>03 <strong>Compra en la tienda</strong></span></div>`;
document.querySelector('main').prepend(homeNode);
document.getElementById('homeFeatureSlot').append(document.getElementById('homeShowcase'));
document.getElementById('homeAgendaSlot').append(document.getElementById('homeAgenda'));
document.querySelector('.showcase-skip').href='#homePlatforms';document.querySelector('.showcase-skip').textContent='Elige plataforma ↓';
const homeButton=document.createElement('button');homeButton.type='button';homeButton.className='home-nav-button';homeButton.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 15 15 5l13 8M7 13v14h18V12"/><path d="M22 4v6M20 4h5M11 19h4m-2-2v4"/><circle cx="21" cy="19" r="1"/><path d="m5 5 2-2m20 24 2 2"/></svg><span>Inicio</span>';homeButton.addEventListener('click',()=>showRadarHome());document.querySelector('[data-ecosystem]').parentElement.prepend(homeButton);
const calendarCallout=document.createElement('div');calendarCallout.id='homeCalendarCallout';calendarCallout.className='home-calendar-callout google-anno-skip';calendarCallout.innerHTML='<div class="home-calendar-intro"><span class="home-calendar-icon" aria-hidden="true"><i class="fa-regular fa-calendar-days"></i></span><div><span class="home-kicker">MARCA TU PRÓXIMA AVENTURA</span><h2>El calendario de lo que viene</h2><p>Estrenos, DLC y eventos. Explora las fechas de tus plataformas.</p></div></div><div class="home-calendar-actions"><a href="/calendario">📅 Abrir calendario <span>↗</span></a><a href="/calendario?mes=1">Ver mes completo →</a></div>';
document.querySelector('.showcase-rails').before(calendarCallout);
document.querySelector('.showcase-rail-upcoming h3').textContent='🚀 Próximos lanzamientos';document.querySelector('.showcase-rail-recent h3').textContent='✨ Recién publicados';
const switchNav=document.querySelector('[data-ecosystem="switch"]');if(!switchNav.querySelector('i'))switchNav.insertAdjacentHTML('afterbegin','<i class="fa-solid fa-gamepad" aria-hidden="true"></i>');
let homeNewsLoaded=0;
function showRadarHome(updateURL=true){
 if(typeof resetHomeSearch==='function')resetHomeSearch();cancelCatalogRequest();cancelSuggestions();if(typeof leaveIndexedCatalog==='function')leaveIndexedCatalog();activeChip='top';currentSearchQuery='';predictiveSearchInput.value='';clearSearchBtn.classList.add('hidden-el');
 document.documentElement.dataset.view='home';document.documentElement.dataset.platform='home';document.querySelectorAll('.plat-pill').forEach(b=>{b.classList.remove('active-pc','active-xbox','active-ps','active-switch');});
 if(updateURL)history.pushState({radarView:'home'},'',location.pathname);
 showHomeSearch('');document.dispatchEvent(new CustomEvent('radarplay:context'));window.scrollTo({top:0,behavior:'auto'});void loadHomeNews();
}
function leaveRadarHome(platform){
 if(typeof resetHomeSearch==='function')resetHomeSearch();
 const wasHome=document.documentElement.dataset.view==='home';document.documentElement.dataset.view='catalog';
 if(wasHome&&new URLSearchParams(location.search).get('plataforma')!==platform)history.pushState({radarView:'catalog'},'','/?plataforma='+platform);
}
function showHomeSearch(query){
 if(typeof resetHomeSearch==='function')resetHomeSearch();clearSearchBtn.classList.toggle('hidden-el',!query);const root=document.getElementById('homeSearchChoices');root.classList.remove('home-search-results');root.removeAttribute('aria-busy');root.replaceChildren();root.hidden=query.trim().length<2;if(root.hidden)return;
 const title=document.createElement('h2');title.textContent='¿Dónde quieres jugar «'+query.trim()+'»?';root.append(title);const choices=document.createElement('div');
 for(const [p,name]of Object.entries(homeNames)){const a=document.createElement('a');a.href='/?'+new URLSearchParams({plataforma:p,buscar:query.trim()});a.textContent=name+' →';a.className='home-'+p;choices.append(a);}root.append(choices);
}
async function loadHomeNews(){if(Date.now()-homeNewsLoaded<300000)return;homeNewsLoaded=Date.now();const root=document.getElementById('homeNewsList');try{
 const data=await requestJSON('/api/current-news',{ttl:300000,timeout:20000});const gaming=q=>!q.sourceKind||q.sourceKind==='official'||q.gameTitle||/videojueg|\bjuegos?\b|gaming|game pass|playstation|nintendo|xbox|steam|epic games|game awards|cyberpunk|rockstar|ubisoft|capcom|square enix|baldur|elden ring|fortnite|minecraft|pokemon|pokémon/i.test(q.title);const seen=new Set();const rows=(data.items||[]).filter(gaming).filter(q=>{const key=q.title.toLocaleLowerCase().trim();if(seen.has(key))return false;seen.add(key);return true;}).slice(0,6);root.replaceChildren();
 for(const q of rows){const href=safeURL(q.url);if(!href)continue;const a=document.createElement('a');a.className='home-news-item';a.href=href;a.target='_blank';a.rel='noopener noreferrer';
 const image=safeURL(q.image);if(image){const img=document.createElement('img');img.src=image;img.alt='';img.loading='lazy';img.decoding='async';img.onerror=()=>img.remove();a.append(img);}const copy=document.createElement('span'),meta=document.createElement('small'),title=document.createElement('strong');meta.textContent=[q.source,({release:'Lanzamientos',subscription:'Suscripciones',free:'Gratis',deal:'Ofertas',update:'Actualizaciones',rumor:'Rumor',hardware:'Hardware',dlc:'DLC',event:'Eventos'})[q.category]||'Actualidad',q.publishedAt?new Date(q.publishedAt).toLocaleDateString('es-MX',{day:'numeric',month:'short'}):''].filter(Boolean).join(' · ');title.textContent=q.title;copy.append(meta,title);a.append(copy);root.append(a);}
 if(!root.children.length)root.innerHTML='<a href="/novedades#actualidad">Explora las noticias y sus fuentes →</a>';
 }catch{homeNewsLoaded=0;root.innerHTML='<a href="/novedades#actualidad">Ver las últimas noticias →</a>';}}
document.getElementById('homeWishlist').addEventListener('click',()=>document.querySelector('[data-ui-click="open-wishlist-drawer"]')?.click());
homeNode.querySelectorAll('[data-home-platform]').forEach(a=>a.addEventListener('click',e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.button)return;e.preventDefault();selectEcosystem(a.dataset.homePlatform);}));
window.addEventListener('popstate',()=>{const p=new URLSearchParams(location.search),platform=p.get('plataforma');if(Object.hasOwn(homeNames,platform))selectEcosystem(platform,p.get('buscar')||'');else{showRadarHome(false);const query=p.get('buscar');if(query){predictiveSearchInput.value=query;void submitHomeSearch(query,{updateURL:false,scroll:false});}}});

const homeGiftPicks=document.getElementById('homeGiftPicks');
const homeGiftFallback=[...homeGiftPicks.children].map(link=>link.cloneNode(true));
let homeGiftVisible=false,homeGiftScope='',homeGiftRequest=0;
async function loadHomeGiftcards(){
 if(!homeGiftVisible||document.documentElement.dataset.view!=='home')return;
 const region=currentRegion,currency=currentCurrency;
 const scope=region+'|'+currency;
 if(scope===homeGiftScope)return;
 homeGiftScope=scope;
 const request=++homeGiftRequest;
 const params=new URLSearchParams({region,moneda:currency});
 document.getElementById('homeGiftLink').href='/giftcards?'+params;
 const fallback=homeGiftFallback.map(link=>{
  const copy=link.cloneNode(true),url=new URL(copy.href);
  url.searchParams.set('region',region);url.searchParams.set('moneda',currency);
  copy.href=url.pathname+url.search;return copy;
 });
 homeGiftPicks.replaceChildren(...fallback);
 try{
  const data=await requestJSON('/api/giftcards?'+new URLSearchParams({region,currency,preview:'1'}),{ttl:60000,timeout:5000});
  if(request!==homeGiftRequest)return;
  const rows=Array.isArray(data.items)?data.items:[];
  const links=[];
  const money=(value,currency)=>new Intl.NumberFormat('es-MX',{style:'currency',currency,currencyDisplay:'narrowSymbol'}).format(value)+' '+currency;
  for(const row of rows.slice(0,3)){
   if(!row.name||!row.brand||!Number.isFinite(row.price)||!safeURL(row.image))continue;
   const link=document.createElement('a'),image=document.createElement('img'),name=document.createElement('strong'),detail=document.createElement('small'),price=document.createElement('b');
   const target=new URLSearchParams({region,moneda:currency,marca:row.brand,tipo:row.type});
   if(row.product){target.set('comparar',row.brand+'|'+row.type);target.set('producto',row.product);}
   link.href='/giftcards?'+target+'#gcCatalog';
   const art=document.createElement('span'),fallbackIcon=document.createElement('i');
   art.className='home-gift-art';fallbackIcon.className='fa-solid '+({giftcard:'fa-wallet',subscription:'fa-ticket',ingame:'fa-coins'}[row.type]||'fa-gift');
   fallbackIcon.setAttribute('aria-hidden','true');art.append(fallbackIcon);
   image.alt='';image.decoding='async';image.onload=()=>fallbackIcon.remove();image.onerror=()=>image.remove();
   image.src=safeURL(row.image);art.append(image);
   name.textContent=row.name;
   detail.textContent=row.units||[row.duration?.replace(/^1 meses$/,'1 mes'),row.tier].filter(Boolean).join(' · ')||(row.faceValue&&row.faceCurrency?money(row.faceValue,row.faceCurrency):'');
   price.textContent=money(row.price,currency);
   link.append(art,name,detail,price);links.push(link);
  }
  if(links.length)homeGiftPicks.replaceChildren(...links,...fallback.slice(0,3-links.length));
  if(links.length<3)homeGiftScope='';
 }catch{if(request===homeGiftRequest)homeGiftScope='';}
}
const homeGiftObserver=new IntersectionObserver(entries=>{
 homeGiftVisible=entries[0].isIntersecting;
 if(homeGiftVisible)void loadHomeGiftcards();
},{rootMargin:'250px'});
homeGiftObserver.observe(homeGiftPicks);
document.addEventListener('radarplay:context',()=>void loadHomeGiftcards());
document.addEventListener('radarplay:prices',()=>void loadHomeGiftcards());
