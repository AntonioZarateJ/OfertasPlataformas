(function(root){
 const merchants=typeof module==='object'&&module.exports?require('./merchant-data.js'):root.merchantData;
 const names={pc:'PC',xbox:'Xbox',ps:'PlayStation',switch:'Nintendo Switch'},regions={MX:'México',US:'Estados Unidos',ES:'España',GB:'Reino Unido',BR:'Brasil',JP:'Japón'};
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function type(q){return q.productType==='addon'||q.requiresBaseGame||q.variantType==='addon'?'addon':['base','edition','bundle'].includes(q.variantType)?q.variantType:'unknown';}
 const labels={base:'Juego base',edition:'Edición',bundle:'Paquete',addon:'DLC / complemento',unknown:'Producto sin clasificar'};
 function facts(q,platform,region,{reference=false}={}){
  const activation=q.activation,declared=Array.isArray(activation?.regions)?activation.regions.filter(r=>typeof r==='string').join(', '):'';
  return [{label:'Producto',value:labels[type(q)]},{label:'Plataforma',value:q.edition||names[platform]||platform},{label:reference?'Referencia':'Región de compra',value:reference?'Internacional · USD':q.sourcePrice?.regionUnconfirmed?'Por confirmar en la tienda':regions[region]||region},{label:'Activación',value:activation?.service?[activation.service,declared].filter(Boolean).join(' · '):declared?'Regiones declaradas: '+declared:q.store==='Steam'?'Steam':q.kind==='official'?'Compra en '+q.store:'Región de activación por confirmar en la tienda'}];
 }
 function priceNoteHTML(q){if(q.priceProvider==='EpicDB'&&Number.isFinite(q.priceAsOf)&&Number.isFinite(q.priceValidUntil)){const date=t=>new Date(t).toLocaleDateString('es-MX',{timeZone:'America/Mexico_City',day:'numeric',month:'short',year:'numeric'});return '<p class="purchase-price-note">'+escape('Precio de México · Fuente: EpicDB. Registrado: '+date(q.priceAsOf)+'. Oferta hasta '+date(q.priceValidUntil)+'. Confirma el total en Epic.')+'</p>';}if(q.unavailable)return '<p class="purchase-price-note">No se ha confirmado un precio regional reciente. No mostramos una conversión internacional como precio de esta tienda.</p>';const p=q.sourcePrice;if(!p||!Number.isFinite(p.amount)||!['EUR','USD','MXN','GBP','BRL','JPY'].includes(p.currency))return '';const amount=new Intl.NumberFormat('es-MX',{minimumFractionDigits:p.currency==='JPY'?0:2,maximumFractionDigits:p.currency==='JPY'?0:2}).format(p.amount)+' '+p.currency;return '<p class="purchase-price-note">'+escape((p.converted?'Referencia convertida desde ':'Precio público: ')+amount+'.'+(p.excludesMembershipDiscount?' Sin descuento de membresía.':'')+(p.provider?' Fuente: '+p.provider+'.':'')+' Confirma cargos y total en la tienda.'+(q.stale?' Última consulta guardada.':''))+'</p>';}
 function factsHTML(q,platform,region,options={}){return '<dl class="purchase-facts">'+facts(q,platform,region,options).filter((f,i)=>!options.compact||i>1).map(f=>'<div><dt>'+escape(f.label)+'</dt><dd>'+escape(f.value)+'</dd></div>').join('')+'</dl>'+(type(q)==='addon'&&!options.compact?'<p class="purchase-requires">Requiere el juego base indicado en la tienda.</p>':'')+priceNoteHTML(q);}
 function contentsHTML(q){const items=Array.isArray(q.includedItems)?q.includedItems.filter(s=>typeof s==='string'&&s.trim()).slice(0,20):[];return items.length?'<details class="purchase-contents"><summary>Contenido confirmado · '+items.length+'</summary><ul>'+items.map(s=>'<li>'+escape(s)+'</li>').join('')+'</ul></details>':'';}
 function ordered(offers,order='asc',currency=''){
  return offers.filter(q=>typeof q.price==='number'&&Number.isFinite(q.price)&&q.price>=0).slice().sort((a,b)=>{
   if(a.currency!==b.currency)return a.currency===currency?-1:b.currency===currency?1:String(a.currency).localeCompare(String(b.currency));
   return (a.price-b.price)*(order==='desc'?-1:1)||String(a.store).localeCompare(String(b.store));
  });
 }
 function sourceLabel(q,reference=false){return reference?'Referencia internacional · USD':q.kind==='official'?'Tienda oficial':q.kind==='external'?'Mercado externo'+(q.sourcePrice?.converted?' · referencia convertida':''):'Distribuidor consultado';}
 const api={names,regions,type,labels,facts,factsHTML,priceNoteHTML,contentsHTML,ordered,sourceLabel};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.purchaseDetails=api;
})(typeof globalThis!=='undefined'?globalThis:this);
