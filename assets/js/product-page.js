function escapeHTML(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function nativeMoney(amount,currency){return new Intl.NumberFormat('es-MX',{style:'currency',currency}).format(amount)+' '+currency;}
window.addEventListener('DOMContentLoaded',()=>{
 const data=JSON.parse(document.getElementById('productData').textContent);document.getElementById('productHistory').innerHTML=observedPriceHistories(data.offers,data.region,{currency:data.selected.currency,regionCode:data.region});
 document.getElementById('shareProduct').addEventListener('click',async()=>{try{if(navigator.share)await navigator.share({title:data.selected.title,url:location.href});else await navigator.clipboard.writeText(location.href);document.getElementById('shareStatus').textContent='Enlace listo para compartir.';}catch{document.getElementById('shareStatus').textContent='Puedes copiar el enlace desde la barra del navegador.';}});
});
