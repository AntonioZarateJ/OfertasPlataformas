const artwork=require('./subscription-art.cjs');
const xbox='https://www.xbox.com/es-MX/xbox-game-pass';
const ps='https://www.playstation.com/es-mx/ps-plus/';
const nintendo='https://www.nintendo.com/es-mx/online/compare-memberships/';
const online=['users','En línea','Multijugador de consola','En juegos compatibles.'];
const monthly=['calendar-days','Cada mes','Juegos mensuales','Reclámalos durante su disponibilidad.'];
const discounts=['tags','Descuentos','Precios para miembros','En productos seleccionados.'];
const saves=['cloud-arrow-up','En la nube','Tus partidas guardadas','Solo juegos compatibles.'];
const psBase=[monthly,online,discounts,saves,['people-arrows','Share Play','Comparte tu partida','Sujeto a compatibilidad y condiciones.']];
const switchBase=[online,saves,['gamepad','Clásicos','NES, Super NES y Game Boy','Selección de Nintendo Classics.'],['music','Nintendo Music','Música en tu móvil','Mediante la aplicación compatible.'],['comments','GameChat','Conversa mientras juegas','Solo Nintendo Switch 2.']];
const expansion=[['layer-group','Más clásicos','N64, GBA y SEGA Genesis','Además de otras bibliotecas seleccionadas.'],['cube','GameCube','Clásicos en Switch 2','Requiere Nintendo Switch 2.'],['puzzle-piece','DLC incluido','Contenido seleccionado','Se requiere el juego compatible.'],['arrows-up-to-line','Mejoras','Zelda: Switch 2 Edition','Para juegos seleccionados que ya tengas.']];
const plans={
 pc:{source:xbox,plans:[[
  ['desktop','300+','Juegos para PC','El catálogo cambia con el tiempo.'],['rocket','Día uno','Lanzamientos seleccionados','Según el calendario del catálogo.'],['gamepad','EA Play','Una biblioteca adicional','Títulos y beneficios seleccionados.'],['gift','Extras','Beneficios en juegos','En títulos participantes.'],['trophy','2×','Puntos de Rewards','Con requisitos de edad y mercado.']
 ]]},
 xbox:{source:xbox,plans:[[
  ['gamepad','50+','Juegos del catálogo','Consola, PC y dispositivos compatibles.'],['cloud','5 h/mes','Juego en la nube','Conexión y dispositivo compatibles.'],online,['gift','Beneficios','Extras dentro del juego','En títulos participantes.'],['trophy','Rewards','Puntos por jugar','Sujeto a condiciones del programa.']
 ],[
  ['gamepad','200+','Juegos del catálogo','El catálogo varía por región.'],['calendar-days','Primer año','Nuevos juegos de Xbox','Se incorporan dentro del primer año.'],['cloud','10 h/mes','Juego en la nube','Conexión y dispositivo compatibles.'],online,['gift','Beneficios','Extras dentro del juego','En títulos participantes.'],['trophy','2×','Puntos de Rewards','Con requisitos de edad y mercado.']
 ],[
  ['gamepad','400+','Juegos del catálogo','El catálogo cambia con el tiempo.'],['rocket','Día uno','Lanzamientos seleccionados','Según el calendario del catálogo.'],['cloud','15 h/mes','Juego en la nube','Conexión y dispositivo compatibles.'],online,['layer-group','Más bibliotecas','EA Play y Ubisoft+ Classics','Títulos y ventajas seleccionados.'],['star','Fortnite','Club de Fortnite','Sujeto a vinculación y condiciones.'],['trophy','4×','Puntos de Rewards','Con requisitos de edad y mercado.']
 ]]},
 ps:{source:ps,plans:[psBase,[['layer-group','PS4 + PS5','Catálogo de juegos','Selección que se actualiza periódicamente.'],...psBase],[['clock-rotate-left','Clásicos','Catálogo de clásicos','Títulos seleccionados de otras generaciones.'],['hourglass-half','Pruebas','Prueba juegos seleccionados','Durante el tiempo que indique cada título.'],['layer-group','PS4 + PS5','Catálogo de juegos','Además de los beneficios de Essential.'],...psBase]]},
 switch:{source:nintendo,plans:[
  [['user','1 cuenta','Suscripción individual','Para una cuenta Nintendo.'],...switchBase],
  [['user','1 cuenta','Individual + Expansión','Incluye los beneficios del plan base.'],...expansion,...switchBase],
  [['users','Hasta 8','Cuentas en familia','En un grupo familiar Nintendo.'],...switchBase],
  [['users','Hasta 8','Familiar + Expansión','Beneficios para el grupo familiar.'],...expansion,...switchBase]
 ]},
 android:{source:'https://support.google.com/googleplay/answer/9473027?hl=es-419',plans:[[
  ['mobile-screen','1,000+','Juegos y aplicaciones','Dentro del catálogo de Play Pass.'],['ban','Sin anuncios','Juega sin interrupciones','En juegos y apps del catálogo.'],['unlock','Contenido','Compras internas desbloqueadas','En los títulos participantes del catálogo.'],['people-group','En familia','Comparte con hasta 5 personas','Mediante el grupo familiar compatible.']
 ]]}
};
for(const [platform,service]of Object.entries(plans))service.plans=service.plans.map((features,index)=>({features,art:artwork[platform][index]}));
module.exports={benefits:plans,benefitsVerified:'2026-11-30'};
