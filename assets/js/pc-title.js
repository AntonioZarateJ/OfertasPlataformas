(function(root){
 const titleKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f™®]/g,'').replace(/[^a-z0-9]/gi,'').toLowerCase();
 function familyTitle(value){
  const original=String(value||'').replace(/[™®«»]/g,'').trim();let title=original;
  // Algunas tiendas repiten el nombre de la saga antes de «Edition».
  const repeated=title.match(/^(.*\S)\s+([a-z0-9]+)\s+Edition$/i);
  if(repeated&&titleKey(repeated[1]).endsWith(titleKey(repeated[2])))title=repeated[1];
  title=title.replace(/\s*[:\-–]?\s+(?:(?:digital|edici[oó]n)\s+)*(?:deluxe|ultimate|premium|standard|legendary|gold|complete)\s*(?:(?:edition|edici[oó]n|pack)\b.*)?$/i,'').replace(/\s+steam\s+edition$/i,'').trim();
  return (title||original).replace(/\bDragon\s+Ball\s+Fighter\s+Z\b/ig,'Dragon Ball FighterZ');
 }
 function titleType(title){
  if(/\b(?:dlc|season\s+pass|fighterz?\s+pass|upgrade\s+pack|expansion\s+pass)\b/i.test(title))return 'addon';
  if(/\b(?:bundle|lote)\b/i.test(title))return 'bundle';
  if(/\b(?:edition|edici[oó]n|deluxe|ultimate|premium)\b/i.test(title))return 'edition';
  return 'unknown';
 }
 const api={titleKey,familyTitle,titleType};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.pcTitles=api;
})(typeof globalThis!=='undefined'?globalThis:this);
