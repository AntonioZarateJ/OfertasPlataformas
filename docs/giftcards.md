# Giftcards, saldo y códigos

La ruta `/giftcards` reúne tarjetas de saldo, códigos de suscripción y monedas de
juegos. No entra por defecto en PC: las marcas incluyen Steam, Xbox/Microsoft,
PlayStation, Nintendo, Game Pass, Plus, Switch Online, Roblox, Fortnite,
Minecraft, EA FC, Riot, Battle.net, Razer, Discord, Apple, Google Play, Amazon,
Netflix, Spotify y Crunchyroll. Que una marca tenga acceso de búsqueda no significa
que exista una oferta verificada en todos los países.

Fuentes públicas conectadas: Eneba, K4G, Kinguin, Instant Gaming, Driffle y YUPLAY;
las tarjetas oficiales de Steam y Microsoft reutilizan `membership-offers.cjs`.
Se comprueban tipo, stock, país de canje y precio público. Driffle y YUPLAY
requieren además consultar la ficha y sus países permitidos. No se utiliza el
precio reducido de una membresía del vendedor ni se calculan cupones hipotéticos.
G2A no se anuncia como integrado: sigue necesitando una fuente accesible y fiable.

El valor facial conserva su moneda. Cambiar la moneda del precio no convierte el
saldo recibido ni la región de canje. El ahorro frente al saldo se calcula solo
con la misma moneda y forma de entrega, antes de cargos, para una consulta fresca.
Los importes convertidos indican moneda y precio originales. Se distinguen las
tarjetas para canjear, los regalos Steam para otra cuenta y los vales de un
intermediario como Rewarble. Las suscripciones separan plan, duración, plataforma,
familia/individual y la condición no acumulable cuando figura en el título.

Las cuentas vendidas, claves aleatorias, pruebas y ofertas anunciadas para nuevos
usuarios no se incorporan como códigos normales. Los requisitos que no podemos
confirmar se remiten a la ficha de compra; no garantizamos elegibilidad de una
cuenta particular. Las tarjetas PS para México en USD llevan la advertencia del
[cambio de moneda comunicado por Sony](https://www.playstation.com/es-mx/support/store/latam-mena-currency/):
Sony convierte el saldo al canjear. No se estima el resultado como saldo MXN.

Persistencia: tabla `commerce_snapshots`, claves `giftcards-v2|PAÍS`, en la misma SQLite
de `CATALOG_DB_PATH`. No se necesitan variables, credenciales ni discos nuevos.
El catálogo se construye progresivamente con consultas por marca/país, sin esperar
el recorrido entero para mostrar resultados. La primera exploración parte de
121 consultas acotadas; búsquedas solicitadas se priorizan, con un máximo de 140.
Las consultas, filtros y cambios de divisa reutilizan el conjunto por país. Las
cotizaciones se revisan cada treinta minutos para ámbitos activos. Las guardadas
que no pudieron renovarse se identifican y se retiran después de seis horas.

Hay límites de resultados por fuente y de fichas por consulta: la cobertura es
parcial. No se afirma consultar todas las tiendas ni todo su catálogo. Los fallos
y el avance se muestran en “Tiendas consultadas y actualización”. Las conversiones
usan tipos compartidos de una hora; sin un cambio válido se omiten las referencias
que no pueden convertirse. No se presentan precios en USD como si fueran MXN.

Diseño: filtros compactos, marcas con identidad visual, presupuesto, forma de
entrega, agrupación de importes, comparación por producto compatible, enlaces de
cupones y compartir. Los destinos externos abren otra pestaña. La comparación
conserva país/divisa en el enlace y admite volver con el navegador. Se enlaza
desde el inicio, la cabecera, el pie, Tiendas y Saldo/recargas.

Verificación: `tests/giftcards.cjs`, `tests/home-hub.cjs` y
`tests/membership-redesign.cjs`, más consulta real y navegador local en 320, 390 y
1366 píxeles. Los precios de las pruebas unitarias son datos sintéticos. Las
consultas reales se hicieron sin iniciar sesión ni comprar tarjetas.

Rama local: `feat/giftcards`. Revisar en local antes de integrar a main.
