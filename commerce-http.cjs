const {timingSafeEqual}=require('node:crypto');
async function readJSON(req){if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw Object.assign(Error('Usa formato JSON'),{status:415});let length=0;const chunks=[];for await(const chunk of req){length+=chunk.length;if(length>16384)throw Object.assign(Error('Solicitud demasiado grande'),{status:413});chunks.push(chunk);}try{const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{throw Object.assign(Error('JSON inválido'),{status:400});}}
async function alertHTTP(req,res,url,service,reply,env=process.env){
 if(url.search){reply(res,400,{error:'Ruta inválida'});return;}
 if(!service.ready&&!(url.pathname==='/api/price-alerts/unsubscribe'&&service.canUnsubscribe)){reply(res,503,{error:'Los avisos por correo aún no están disponibles'});return;}
 if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host){reply(res,403,{error:'Origen no permitido'});return;}}catch{reply(res,403,{error:'Origen inválido'});return;}}
 try{
  if(url.pathname==='/api/price-alerts/run'){
   const configured=env.PRICE_ALERT_CRON_SECRET||'',provided=(req.headers.authorization||'').replace(/^Bearer /,'');if(req.method!=='POST'||configured.length<32||Buffer.byteLength(provided)!==Buffer.byteLength(configured)||!timingSafeEqual(Buffer.from(provided),Buffer.from(configured))){reply(res,403,{error:'Acceso no permitido'});return;}
   void service.run().catch(()=>{});reply(res,202,{ok:true});return;
  }
  if(url.pathname==='/api/price-alerts/unsubscribe'){if(req.method!=='POST'){reply(res,405,{error:'Método no permitido'});return;}const body=await readJSON(req);const ok=await service.unsubscribe(body.token);reply(res,ok?200:400,ok?{ok:true}:{error:'El enlace no es válido; gestiona tus avisos desde la cuenta'});return;}
  const user=await service.identify(req.headers.authorization);
  if(req.method==='GET'){reply(res,200,{alerts:await service.list(user)});return;}
  if(req.method==='POST'){reply(res,200,{alerts:await service.manage(user,await readJSON(req))});return;}
  reply(res,405,{error:'Método no permitido'});
 }catch(error){reply(res,[400,401,403,413,415].includes(error.status)?error.status:503,{error:error.status?error.message:'No se pudo actualizar el aviso. Reintenta más tarde.'});}
}
function unsubscribePage(){return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Cancelar avisos · RadarPlay</title><link rel="stylesheet" href="/assets/css/legal.css"><script src="/assets/js/unsubscribe.js" defer></script></head><body><header><a href="/">RadarPlay</a></header><main><h1>Cancelar mis avisos por correo</h1><p>Esta acción desactiva todas tus alertas de precio por correo. Tus favoritos se conservan.</p><button type="button" class="action" id="unsubscribe">Cancelar avisos</button><p id="unsubscribeStatus" role="status"></p></main></body></html>';}
module.exports={alertHTTP,readJSON,unsubscribePage};
