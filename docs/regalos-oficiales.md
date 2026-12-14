# Regalos con fuentes directas

Cambios locales en `fix/regalos-oficiales`; no publicados en main.

- Epic: fuente pública de la tienda, `freeGamesPromotions`, solicitada por país y
  moneda. Comprueba precio cero y ventana de promoción vigente. Los elementos de
  la bóveda navideña son anuncios oficiales especiales, por eso no se descartan
  simplemente por su tipo `OTHERS`. Un juego secreto futuro aparece aparte y no
  incrementa el número de regalos disponibles.
- Steam: búsqueda regional de descuentos del 100% y comprobación de cada ficha.
  Exige `is_free_to_keep`, precio final cero, precio original positivo, fecha de
  cierre y país correcto. Los DLC muestran que requieren el juego base; las
  pruebas de fin de semana se excluyen de esta fuente de regalos.
- IndieGala: catálogo público de freebies y ficha con opción de añadir a la
  biblioteca. Se indica la cuenta requerida, que no se promete una clave de
  Steam y que la tienda no publica una fecha de cierre confirmada.
- GOG: consulta pública de giveaway; si no hay una, comprueba el escaparate
  oficial. Un formato nuevo de promoción sin fechas reconocibles se señala como
  fuente no disponible, en lugar de inventar una licencia o un vencimiento.

El servidor revisa Epic cada 2 minutos, Steam cada 5, GOG cada 10 e IndieGala cada
15. Las ventanas conocidas acortan la caché cuando empieza o termina una oferta.
Se prepara México en segundo plano; otros países se consultan al visitarlos.
Las consultas concurrentes se comparten y se respetan las pausas 403/429.
La primera respuesta puede ser parcial para mostrar Epic sin esperar otras
tiendas; la vista consulta de nuevo mientras se completan.

Se guarda una caché acotada en `commerce_snapshots` dentro de la misma SQLite
configurada por `CATALOG_DB_PATH`; no se requieren discos ni variables nuevos.
Ante un fallo se identifica la última consulta guardada, por un máximo de veinte
minutos desde su verificación. Los regalos vencidos se retiran incluso si la
fuente está caída. Los datos directos prevalecen sobre fechas secundarias y se
mantiene brevemente el registro del vencimiento para evitar resucitar duplicados.

La pantalla abierta revisa actualizaciones cada dos minutos o al llegar una
fecha conocida. Al volver de una pestaña oculta se reanuda la consulta. Todas las
fechas con hora se muestran en CDMX; las fuentes sin zona horaria conservan solo
el día informado. Los datos de Epic, Steam e IndieGala son de PC y no se replican
como regalos de consola. Xbox, PlayStation y Nintendo conservan sus fuentes
oficiales de acceso y la cobertura complementaria de GamerPower.

Validación del 13 de diciembre de 2026: 1 regalo vigente de Epic (Skull and Bones
Deluxe Edition, hasta el 17 de diciembre a las 10:00 CDMX), 1 anuncio secreto para
esa fecha, 2 complementos de Steam y 8 juegos de IndieGala. GOG no anunció un
giveaway activo. La disponibilidad puede cambiar: esta integración no garantiza
la cobertura de todas las promociones de todas las tiendas.

Pruebas: `node --test tests/free-promotions.cjs tests/free-games.cjs
tests/access-catalog.cjs`; validación en navegador local con fuentes reales y
vistas móvil/escritorio, además de escenarios de vencimiento, duplicados y caída
de fuentes. Fuentes consultadas sin iniciar sesión ni reclamar juegos.
