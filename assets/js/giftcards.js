(()=>{
 const m=giftcardsModel,$=id=>document.getElementById(id),e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const currencies={MX:'MXN',US:'USD',ES:'EUR',GB:'GBP',BR:'BRL',JP:'JPY'},regions={MX:'México',US:'Estados Unidos',ES:'España',GB:'Reino Unido',BR:'Brasil',JP:'Japón'},types={giftcard:'Saldo y tarjetas',subscription:'Suscripciones',ingame:'Monedas de juegos'},names={eneba:'Eneba',k4g:'K4G',official:'Steam / Microsoft',instant:'Instant Gaming',kinguin:'Kinguin',driffle:'Driffle',yuplay:'YUPLAY',buygiftcards:'BuyGiftCards',hablax:'Hablax',xpass:'XPass'};
 const url=new URL(location.href);let region=url.searchParams.get('region');if(!currencies[region])try{region=localStorage.getItem('purchaseRegion');}catch{}if(!currencies[region])region='MX';let currency=Object.values(currencies).includes(url.searchParams.get('moneda'))?url.searchParams.get('moneda'):currencies[region],type=Object.hasOwn(types,url.searchParams.get('tipo'))?url.searchParams.get('tipo'):'all',brand=Object.hasOwn(m.brands,url.searchParams.get('marca'))?url.searchParams.get('marca'):'all',data=null,pageSize=12,timer,typingTimer,controller,request=0,fetching=false,loadError=false,activeSearch={},dialogGroup=null,dialogStamp='',queried=new Map(),formatters=new Map(),exactSearches=new Set(),gridHTML='',brandsHTML='',catalogDirty=false;
 $('gcRegion').value=region;$('gcCurrency').value=currency;$('gcSearch').value=url.searchParams.get('buscar')||'';
 function money(n,c){
  if(!formatters.has(c))formatters.set(c,new Intl.NumberFormat('es-MX',{style:'currency',currency:c,currencyDisplay:'narrowSymbol',maximumFractionDigits:c==='JPY'?0:2}));
  return formatters.get(c).format(n)+' '+c;
 }
 function value(q){const label=q.units||q.duration+(q.tier?' · '+q.tier:'')||money(q.faceValue,q.faceCurrency);return label+(q.type!=='giftcard'&&q.platformScope&&q.platformScope!=='all'?' · '+q.platformScope:'')+(q.redemption==='non-stackable'?' · no acumulable':'');}
 function delivery(q){return q.delivery==='account'?'Saldo directo en tu cuenta':q.delivery==='friend'?'Regalo a otra cuenta':q.delivery==='voucher'?'Vale intermediario':'Código digital';}
 function icon(b){const name=m.brands[b]?.[1]||'gift';return '<i aria-hidden="true" class="fa-'+(['steam','xbox','playstation','apple','google-play','amazon','spotify','discord'].includes(name)?'brands':'solid')+' fa-'+name+'"></i>';}
 function picture(rows,cls='gc-cover'){const q=rows.find(x=>/^https:\/\//.test(x.image||''));return q?'<img class="'+cls+'" src="'+e(q.image)+'" alt="'+e(m.brands[q.brand]?.[0]||q.title)+'" loading="lazy" referrerpolicy="no-referrer">':'';}
 function department(){return $('gcDepartment').value;}
 function catalogSearch(){
  const query=$('gcSearch').value.trim();
  return {...(query.length>=2?{q:query}:{}),...(brand!=='all'?{brand}:{}),
   ...(department()!=='all'?{department:department()}:{}),...(type!=='all'?{type}:{})};
 }
 function searchCatalog(){
  clearTimeout(typingTimer);
  void load(catalogSearch());
 }

 function searchBrand(brand,type){
  const scope=[region,brand,type||''].join('|');
  if(Date.now()-(queried.get(scope)||0)<30*60_000)return;
  queried.set(scope,Date.now());
  void load({brand,...(type&&type!=='all'?{type}:{})}).then(ok=>{if(!ok)queried.delete(scope);});
 }
 function syncURL(){const u=new URL(location.href);for(const [k,v]of Object.entries({region,moneda:currency,tipo:type==='all'?'':type,marca:brand==='all'?'':brand,departamento:department()==='all'?'':department(),buscar:$('gcSearch').value.trim()}))v?u.searchParams.set(k,v):u.searchParams.delete(k);history.replaceState(history.state,'',u);}
 function matchesTerms(item,terms){
  const label=m.key(item.title+' '+m.brands[item.brand][0]);
  return terms.every(term=>label.includes(term));
 }
 function visible(){const rawQuery=$('gcSearch').value;
  const terms=m.key(rawQuery).split(/[\s,]+/).filter(term=>term&&!['tarjeta','tarjetas','regalo','gift','card','de','para','clave','key'].includes(term)),store=$('gcStore').value,min=$('gcMin').value,max=$('gcMax').value,delivery=$('gcDelivery').value;return (data?.items||[]).filter(x=>(!$('gcSavings').checked||x.savings>0)&&(min===''||x.price>=Number(min))&&(max===''||x.price<=Number(max))&&(delivery==='all'||x.delivery===delivery)&&(department()==='all'||m.department(x.brand)===department())&&(type==='all'||x.type===type)&&(brand==='all'||x.brand===brand)&&(store==='all'||x.store===store)&&(!terms.length||matchesTerms(x,terms)));}
 function products(rows){const out=new Map();for(const q of rows){const k=m.groupKey(q);if(!out.has(k))out.set(k,[]);out.get(k).push(q);}return [...out].map(([id,offers])=>({id,offers:offers.sort((a,b)=>Number(!!a.stale)-Number(!!b.stale)||a.price-b.price),item:offers[0]})).sort((a,b)=>a.item.price-b.item.price);}
 function render(){
  for(const button of document.querySelectorAll('[data-type]'))button.setAttribute('aria-pressed',String(button.dataset.type===type));
  const counts={};for(const q of data?.items||[])counts[q.brand]=(counts[q.brand]||0)+1;
  const nextBrands='<button data-brand="all" aria-pressed="'+(brand==='all')+'">Todas las marcas</button>'+Object.entries(m.brands).filter(([id])=>department()==='all'||m.department(id)===department()).map(([id,b])=>'<button data-brand="'+id+'" aria-pressed="'+(brand===id)+'">'+icon(id)+' '+e(b[0])+(counts[id]?' · '+counts[id]:'')+'</button>').join('');
  if(nextBrands!==brandsHTML){$('gcBrands').innerHTML=nextBrands;brandsHTML=nextBrands;}
  const rows=visible(),groups=new Map();for(const row of rows){const k=row.brand+'|'+row.type;if(!groups.has(k))groups.set(k,[]);groups.get(k).push(row);}let cards=[...groups].map(([id,rows])=>({id,rows,entries:products(rows),b:m.brands[rows[0].brand]}));
  const sort=$('gcSort').value;cards.sort(sort==='name'?(a,b)=>a.b[0].localeCompare(b.b[0]):sort==='price'?(a,b)=>a.entries[0].item.price-b.entries[0].item.price:(a,b)=>b.rows.length-a.rows.length);
  $('gcCount').textContent=rows.length+' ofertas · '+cards.length+' grupos';const p=data?.progress;
  const scope=data?.scope;
  $('gcStatus').textContent=loadError?'No pudimos actualizar las tiendas. Puedes volver a intentar.':!data?'Cargando catálogo guardado…':scope?.pending?'Buscando en las tiendas para esta selección…':scope?.unavailable?'Alguna tienda no pudo responder. Mostramos lo que se pudo consultar.':scope?'Consulta de esta selección completada.':data.refreshing?'Incorporando tiendas · '+p.done+'/'+p.total+' consultas. Ya puedes comparar las disponibles.':data.sources.some(s=>s.status==='partial')?'Consulta parcial · alguna tienda no pudo actualizarse.':'Última consulta: '+(data.checkedAt?new Date(data.checkedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City',dateStyle:'medium',timeStyle:'short'}):'sin precios confirmados')+' CDMX';
  $('gcSources').innerHTML=(data?.sources||[]).map(s=>'<span>'+e(names[s.name]||s.name)+' · '+s.done+'/'+s.total+' · '+(s.status==='ok'?'consultada':s.status==='partial'?'parcial':'en consulta')+'</span>').join('');
  const nextGrid=cards.slice(0,pageSize).map(c=>'<article class="gc-card" style="--brand:'+c.b[2]+'"><div class="gc-art">'+picture(c.rows)+icon(c.rows[0].brand)+'<strong>'+e(c.b[0])+'</strong><small>'+e(types[c.rows[0].type]).toUpperCase()+'</small></div><div class="gc-card-body"><h3>'+e(c.b[0])+'</h3><p>Canje en '+e(regions[region])+' · '+c.entries.length+' opciones</p>'+c.entries.slice(0,3).map(v=>'<div class="gc-value-row"><span>'+e(value(v.item))+(v.item.delivery!=='key'?'<br><small>'+e(delivery(v.item))+'</small>':'')+'</span><strong>Desde '+e(money(v.item.price,currency))+'</strong></div>').join('')+'<small class="gc-options">'+new Set(c.rows.map(q=>q.store)).size+' tiendas consultadas</small><button data-compare="'+e(c.id)+'">Comparar '+c.rows.length+' ofertas →</button></div></article>').join('')||(!data&&fetching?Array.from({length:4},()=>'<div class="gc-skeleton" aria-hidden="true"></div>').join(''):
   '<div class="gc-empty"><strong>'+(fetching||scope?.pending?'Todavía no hay coincidencias guardadas.':'No hay ofertas verificadas con estos filtros.')+'</strong><p>'+
    (fetching||scope?.pending?'Estamos consultando las tiendas de esta búsqueda. Puedes seguir explorando.':'Prueba otra marca o ajusta los filtros de precio, entrega o país.')+
    '</p><button type="button" id="gcSearchStores">Buscar en las tiendas →</button></div>');
  if(nextGrid!==gridHTML){$('gcGrid').innerHTML=nextGrid;gridHTML=nextGrid;}
  $('gcMore').hidden=cards.length<=pageSize;
 }
 function showDialog(id,groupId,push=true){
  const pushSearch=push||!$('gcDialog').open;
  const rows=(data?.items||[]).filter(q=>q.brand+'|'+q.type===id);if(!rows.length)return;dialogGroup=id;const b=m.brands[rows[0].brand],entries=products(rows),chosen=entries.find(q=>q.id===groupId)||(groupId?null:entries[0]);if(!chosen)return;
  const oldScroll=$('gcDialog').scrollTop,focusedChoice=document.activeElement?.dataset.choice;dialogStamp=JSON.stringify(rows);$('gcDialogTitle').textContent=b[0]+' · '+types[rows[0].type];$('gcDialogBody').innerHTML='<div class="gc-choice-heading"><strong>¿Qué quieres recibir?</strong><span>Elige el importe o plan exacto</span></div><div class="gc-choices">'+[...entries.slice(0,6),...(entries.indexOf(chosen)>=6?[chosen]:[])].map(g=>'<button type="button" data-choice="'+e(g.id)+'" aria-pressed="'+(g.id===chosen.id)+'"><span>'+e(value(g.item))+'</span><small>'+e(delivery(g.item))+'</small><strong>Desde '+e(money(g.item.price,currency))+'</strong><small>'+g.offers.length+(g.offers.length===1?' oferta':' ofertas')+'</small></button>').join('')+'</div><details class="gc-all-values"><summary>Todos los importes y planes ('+entries.length+')</summary><label class="gc-denomination">Seleccionar producto<select id="gcValue">'+entries.map(g=>'<option value="'+e(g.id)+'"'+(g.id===chosen.id?' selected':'')+'>'+e(value(g.item)+' · '+delivery(g.item))+'</option>').join('')+'</select></label></details><div id="gcOfferList"></div><button id="gcShare" class="gc-reset">🔗 Copiar enlace de esta comparación</button><span id="gcShareStatus" role="status"></span><p class="gc-disclaimer">El valor recibido y el precio de compra son distintos. Compara el mismo plan, importe y forma de entrega. Los cargos finales se confirman en la tienda.</p>';
  function offers(){const selected=entries.find(q=>q.id===$('gcValue').value)||entries[0],q=selected.item;const u=new URL(location.href);u.searchParams.set('region',region);u.searchParams.set('moneda',currency);u.searchParams.set('producto',selected.id);u.searchParams.set('comparar',id);if(push){history.pushState({giftcardModal:true},'',u);push=false;}else history.replaceState(history.state,'',u);
   $('gcOfferList').innerHTML='<div class="gc-selected">'+picture(selected.offers,'gc-selected-cover')+'<div><span class="eyebrow">TU SELECCIÓN</span><h3>'+e(value(q))+'</h3><p>Desde <strong>'+e(money(q.price,currency))+'</strong> · '+selected.offers.length+(selected.offers.length===1?' oferta':' ofertas')+'</p></div></div><div class="gc-summary"><div>Recibes<br><strong>'+e(value(q))+'</strong></div><div>País de canje<br><strong>'+e(regions[region])+'</strong></div><div>Entrega<br><strong>'+e(delivery(q))+'</strong></div></div>'+selected.offers.map(o=>'<article class="gc-offer"><span class="gc-offer-kind">'+(o.kind==='official'?'✓ Tienda oficial':o.delivery==='account'?'Recarga directa de tienda externa':'Código o vale de tienda externa')+'</span>'+merchantData.brandHTML(o.store)+'<strong>'+e(money(o.price,currency))+'</strong><div class="gc-offer-info"><span>🌎 '+e(regions[region])+'</span><span>'+e(delivery(o))+'</span></div><p>'+e(o.title)+'</p><p>'+e(o.sourcePrice.converted?'Referencia convertida desde '+money(o.sourcePrice.amount,o.sourcePrice.currency):'Precio publicado por la tienda')+(o.stale?' · última consulta guardada':'')+(o.payment?' · Pago con '+e(o.payment.toLowerCase())+(o.minimumOrder?' · Pedido mínimo '+e(money(o.minimumOrder,o.sourcePrice.currency)):' · Consulta el mínimo de pedido'):'')+'</p>'+(o.savings>0?'<p><mark>'+e(money(o.savings,currency))+' menos que el saldo · antes de cargos</mark></p>':'')+'<details><summary>País, requisitos y fecha de consulta</summary><p>Canje: '+e(o.activation)+'. '+e(o.requirements)+'</p>'+(o.membershipDiscount?'<p>Se utiliza el precio público; no se aplica el descuento de membresía.</p>':'')+'<p>Consultado: '+e(new Date(o.checkedAt).toLocaleString('es-MX',{timeZone:'America/Mexico_City'}))+' CDMX</p></details><a class="gc-coupon" href="/cupones?tienda='+encodeURIComponent(o.store)+'">Cupones y condiciones →</a><a class="gc-buy" href="'+e(o.url)+'" target="_blank" rel="noopener noreferrer">Ver en tienda ↗</a></article>').join('');
  }
  function deepenProductSearch(){
   const entry=entries.find(option=>option.id===$('gcValue').value);
   if(!entry)return;
   const product=entry.item;
   const brandQuery=m.searchQueries(product.brand,product.type)[0];
   const amount=product.units?.match(/^[\d,.]+/)?.[0]||product.faceValue||product.duration?.match(/^\d+/)?.[0];
   if(!brandQuery||!amount)return;
   const q=[brandQuery,amount,product.faceCurrency,product.type==='subscription'?product.tier:''].filter(Boolean).join(' ').slice(0,80);
   const key=region+'|'+q;
   if(exactSearches.has(key))return;
   exactSearches.add(key);
   void load({q,brand:product.brand,type:product.type}).then(ok=>{if(!ok)exactSearches.delete(key);});
  }
  $('gcValue').onchange=()=>{deepenProductSearch();const match=[...document.querySelectorAll('[data-choice]')].some(b=>b.dataset.choice===$('gcValue').value);if(!match){showDialog(id,$('gcValue').value,false);return;}for(const b of document.querySelectorAll('[data-choice]'))b.setAttribute('aria-pressed',String(b.dataset.choice===$('gcValue').value));offers();};document.querySelector('.gc-choices').onclick=event=>{const b=event.target.closest('[data-choice]');if(b){$('gcValue').value=b.dataset.choice;$('gcValue').onchange();}};offers();if(pushSearch)searchBrand(rows[0].brand,rows[0].type);$('gcShare').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$('gcShareStatus').textContent='Enlace copiado';}catch{$('gcShareStatus').textContent='Puedes copiar la dirección del navegador.';}};if(!$('gcDialog').open)$('gcDialog').showModal();else {$('gcDialog').scrollTop=oldScroll;if(focusedChoice)[...document.querySelectorAll('[data-choice]')].find(b=>b.dataset.choice===focusedChoice)?.focus({preventScroll:true});}
 }
 function renderCatalog(){
  const store=$('gcStore').value;
  const options='<option value="all">Todas las consultadas</option>'+[...new Set(data.items.map(q=>q.store))].sort().map(s=>'<option>'+e(s)+'</option>').join('');
  if($('gcStore').dataset.options!==options){$('gcStore').innerHTML=options;$('gcStore').dataset.options=options;$('gcStore').value=[...$('gcStore').options].some(o=>o.value===store)?store:'all';}
  render();catalogDirty=false;
 }
 async function load(search=activeSearch){
  clearTimeout(timer);controller?.abort();controller=new AbortController();const generation=++request;
  activeSearch=typeof search==='string'?(search?{q:search}:{}):search;
  fetching=true;
  loadError=false;
  if(!$('gcDialog').open)render();
  const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]);
  const params=new URLSearchParams({region,currency,...activeSearch});
  try{
   const response=await fetch('/api/giftcards?'+params,{signal});
   if(!response.ok)throw Error('No disponible');
   const result=await response.json();
   if(generation!==request||result.region!==region||result.currency!==currency)return false;
   fetching=false;data=result;
   if($('gcDialog').open)catalogDirty=true;else renderCatalog();
   const url=new URL(location.href),group=url.searchParams.get('comparar');
   if(group&&document.activeElement?.id!=='gcValue'){
    const rows=result.items.filter(q=>q.brand+'|'+q.type===group);
    if(!$('gcDialog').open||dialogStamp!==JSON.stringify(rows))showDialog(group,url.searchParams.get('producto'),false);
   }
   if(generation===request)timer=setTimeout(()=>{if(!document.hidden)void load();},result.scope?.pending?3500:result.refreshing?12000:300000);
   return true;
  }catch(error){
   if(error.name!=='AbortError'){
    if(generation!==request)return false;
    fetching=false;loadError=true;render();
    timer=setTimeout(()=>{if(!document.hidden)void load();},30000);
   }
   return false;
  }
 }
 $('gcDepartment').innerHTML='<option value="all">Todos los departamentos</option>'+Object.entries(m.departments).map(([id,v])=>'<option value="'+id+'">'+e(v[0])+'</option>').join('');$('gcDepartment').value=Object.hasOwn(m.departments,url.searchParams.get('departamento'))?url.searchParams.get('departamento'):'all';$('gcDepartment').onchange=()=>{brand='all';pageSize=12;syncURL();searchCatalog();};
 document.addEventListener('error',event=>{if(event.target.matches?.('.gc-cover,.gc-selected-cover'))event.target.remove();},true);
 $('gcFilters').onsubmit=event=>{event.preventDefault();pageSize=12;syncURL();searchCatalog();};
 $('gcSearch').oninput=()=>{
  pageSize=12;brand='all';render();
  clearTimeout(typingTimer);
  typingTimer=setTimeout(()=>{syncURL();searchCatalog();},500);
 };$('gcSavings').onchange=$('gcMin').oninput=$('gcMax').oninput=$('gcDelivery').onchange=$('gcSort').onchange=$('gcStore').onchange=()=>{pageSize=12;render();};
 $('gcFilters').onreset=()=>{setTimeout(()=>{type='all';brand='all';$('gcDepartment').value='all';$('gcMin').value='';$('gcMax').value='';$('gcDelivery').value='all';$('gcSavings').checked=false;$('gcRegion').value=region;$('gcCurrency').value=currency;pageSize=12;syncURL();searchCatalog();},0);};
 $('gcRegion').onchange=()=>{region=$('gcRegion').value;currency=currencies[region];$('gcCurrency').value=currency;data=null;try{localStorage.setItem('purchaseRegion',region);}catch{}syncURL();searchCatalog();};$('gcCurrency').onchange=()=>{currency=$('gcCurrency').value;data=null;syncURL();searchCatalog();};
 document.querySelector('.gc-tabs').onclick=event=>{const b=event.target.closest('[data-type]');if(b){type=b.dataset.type;pageSize=12;syncURL();searchCatalog();}};
 $('gcBrands').onclick=event=>{const b=event.target.closest('[data-brand]');if(!b)return;brand=b.dataset.brand;pageSize=12;syncURL();searchCatalog();};
 $('gcGrid').onclick=event=>{const b=event.target.closest('[data-compare]');if(b)showDialog(b.dataset.compare);if(event.target.closest('#gcSearchStores'))searchCatalog();};
 $('gcMore').onclick=()=>{pageSize+=12;render();};$('gcClose').onclick=()=>$('gcDialog').close();$('gcDialog').addEventListener('close',()=>{dialogGroup=null;if(catalogDirty)renderCatalog();if(history.state?.giftcardModal)history.back();else{const u=new URL(location.href);u.searchParams.delete('comparar');u.searchParams.delete('producto');history.replaceState(null,'',u);}if(JSON.stringify(activeSearch)!==JSON.stringify(catalogSearch()))searchCatalog();});
 window.addEventListener('popstate',()=>{const u=new URL(location.href);if(u.searchParams.has('comparar'))showDialog(u.searchParams.get('comparar'),u.searchParams.get('producto'),false);else if($('gcDialog').open)$('gcDialog').close();});document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load();});searchCatalog();
})();
