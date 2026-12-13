# RadarPlay

Compara precios de juegos en PC, Xbox, PlayStation y Nintendo Switch. Guarda favoritos, fija metas de precio y consulta el historial observado.

## Desarrollo local

Necesitas Node.js 24.22.1 o una versión posterior de la rama 24. Desde la carpeta del proyecto:

```powershell
node server.cjs
```

Abre [RadarPlay local](http://localhost:3000). El CSS compilado ya está incluido. Para probar el inicio de sesión y la sincronización con Firebase en otro puerto, usa una cuenta de prueba:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\iniciar-local.ps1 -Port 3001
```

## Pruebas

```powershell
pnpm install
pnpm run check
pnpm test
```

Las pruebas de navegador usan Chromium de Playwright o el navegador que indique `BROWSER_CHANNEL` (por ejemplo, `msedge`). Ejecuta `pnpm run build:css` si cambias clases de Tailwind.

## Fuentes y persistencia

- La agenda complementa las tiendas con metadatos del calendario editorial de Vandal: título, plataforma, fecha o ventana y enlace de atribución, sin copiar descripciones. Consulta dos páginas anuales y seis meses lejanos, con dos solicitudes simultáneas como máximo y copia compartida en SQLite durante 24 horas (6 horas si la consulta es parcial). Las fechas por mes/año y los marcadores del 31 de diciembre se muestran como anuncios sin día confirmado, fuera de la cuadrícula diaria. Un fallo conserva referencias anteriores como antiguas durante un máximo de siete días. En móvil la agenda muestra seis entradas antes de «Ver más».

- El calendario conserva la última consulta de lanzamientos en `commerce_snapshots`, dentro del mismo `CATALOG_DB_PATH`. En producción la sirve inmediatamente y actualiza las fuentes en segundo plano con una sola consulta compartida; revisa periódicamente si corresponde renovar la copia. La interfaz permite recorrer doce meses y muestra solo fechas exactas disponibles, con cobertura parcial: tener meses navegables no garantiza que las tiendas publiquen todos sus estrenos. La consulta reúne fechas de hasta 365 días, sin inventar fechas aproximadas.

- Las búsquedas por título tienen su propio ámbito en el índice SQLite, separado de la sincronización general. Se consultan páginas del título solicitado y se comparten resultados entre visitantes; los filtros y las páginas usan esas coincidencias guardadas. Las primeras páginas de búsquedas tienen prioridad y se muestran progresivamente. Se reutilizan coincidencias del índice general y sugerencias regionales recientes, sin declarar completa una consulta pendiente. Hay un máximo aproximado de 64 búsquedas conservadas y límites de 50 páginas por fuente y 5000 ofertas por búsqueda; los límites y fallos se muestran como alcance parcial. La columna `search` se añade automáticamente a la base existente, sin cambiar `CATALOG_DB_PATH` ni eliminar el catálogo general.

- Android usa las fichas y los listados públicos de Google Play. Muestra el precio regional de descarga y las rebajas observadas por RadarPlay. Las promociones de la app pueden diferir.
- Novedades carga las fechas anunciadas y las tarifas de referencia desde `news-data.cjs`. Cada evento incluye su fuente y las tarifas indican la fecha en que se revisaron.
- Los favoritos se guardan en el navegador y se sincronizan con Firestore cuando hay sesión. Los avisos automáticos por correo siguen pendientes.
- El historial conserva una ventana móvil de 90 días naturales con observaciones diarias por producto, tienda, moneda y región, y el estado de oferta cuando la fuente proporciona un precio regular. Depura los puntos antiguos al actualizar y retira documentos remotos inactivos en tandas acotadas durante el mantenimiento. Unifica registros anteriores aunque cambie el texto de búsqueda.
- El proceso revisa hasta 12 productos pendientes cada seis horas mientras está activo. Los días sin consulta quedan sin datos.
- Firestore guarda las series en formato compacto v2, compatible con los JSON anteriores; se convierten al actualizarse. La API sigue devolviendo los mismos puntos diarios para la gráfica. Las lecturas recientes se reutilizan para escrituras con control de versión, sin perder el reintento ante conflictos. Una consulta al mismo precio no vuelve a escribir ese día si no cambia ningún valor del punto.
- `accessedAt`/`activeAt` identifican el interés de usuarios; las revisiones automáticas solo actualizan `checkedAt`. El mantenimiento retira series sin consultas de usuarios durante la ventana de 90 días, en lotes de hasta 36 por consulta. No requiere configurar TTL de pago. El comando de verificación usa solo lectura.
- Para conservarlo entre reinicios en Render Free, configura un archivo secreto de cuenta de servicio de Firebase en Render y asigna su ruta a `GOOGLE_APPLICATION_CREDENTIALS`. La cuenta necesita permiso de lectura y escritura de Firestore (rol Cloud Datastore User). También admite `FIREBASE_HISTORY_SERVICE_ACCOUNT` con el JSON privado como variable del servidor.
- Los registros se guardan en la colección privada `radarPriceHistory`, mediante credenciales del servidor. Las reglas de favoritos por usuario siguen aplicándose a `users/{uid}/data/wishlist`. La clave pública web de Firebase no habilita el guardado del historial.
- Puedes comprobar la conexión con `node scripts/verificar-historial.cjs`. Sin credenciales, se usa `.data/` local, que Render Free puede perder. `PRICE_HISTORY_PATH` permite usar un disco persistente ya configurado.
- En Render: Settings del proyecto Firebase → Cuentas de servicio → Generar nueva clave privada. En el servicio de Render, Environment → Secret Files → Add: archivo `radarplay-history-service-account.json` con el contenido privado del JSON. Agrega `GOOGLE_APPLICATION_CREDENTIALS=/etc/secrets/radarplay-history-service-account.json`, guarda y vuelve a desplegar el código actualizado. El valor es la ruta del archivo, no la clave pública de Firebase ni de App Check. Nunca subas ese JSON al repositorio ni lo pegues en el chat.
- La caché de CheapShark comparte consultas idénticas y conserva los catálogos cinco minutos (tiendas seis horas). Ante un 429 respeta todo el `Retry-After`; si dispone de la misma consulta de los últimos 30 minutos, puede devolverla con `X-RadarPlay-Snapshot-At` y un aviso visible. Un reinicio vacía esa caché en memoria.
- Los límites de PC identifican su origen con `X-RadarPlay-Limit` (`provider`, `queue`, `site`). Sin `Retry-After` del proveedor se aplica una espera progresiva estimada; el navegador conserva la pausa durante la sesión y deshabilita el reintento hasta que termine. Una instalación local usa una conexión diferente a Render, por lo que sus rechazos pueden diferir.
- Las fichas de suscripción muestran beneficios revisados y enlaces a condiciones oficiales desde `subscription-benefits.cjs`. Las imágenes de `subscription-art.cjs` son ilustrativas y no garantizan que el juego esté incluido en cada plan. Los detalles se despliegan al tocar cada beneficio.
- Suscripciones y Calendario tienen acceso directo en `/suscripciones` y `/calendario`; la colección anterior se retiró y sus enlaces redirigen a Suscripciones. El inicio carga una vista de siete días y tres anuncios mediante `/api/agenda`, sin consultar tiendas. Las fechas revisadas de `news-data.cjs` y `agenda-extra.cjs` incluyen fuentes oficiales; deben actualizarse al confirmarse cambios. No representan todos los lanzamientos del mercado. Cada evento puede exportarse como archivo de calendario `.ics`.
- Las notas internas se guardan localmente en `docs-local/`. Git también ignora las capturas de pruebas, datos locales y credenciales de entorno.

## Suscripciones, saldo y recargas

- `/api/membership-offers?region=MX` consulta tarifas públicas de Xbox/Microsoft, PS Plus y Nintendo Switch Online, además de tarjetas digitales Steam y Xbox cuando existen importes regionales verificables. Admite MX, US, ES, GB, BR y JP; una fuente puede no publicar precios legibles para un mercado.
- La caché compartida dura seis horas; una consulta parcial se reintenta tras cinco minutos. Las tarifas anteriores se conservan como tales hasta 24 horas, sin mezclar regiones ni convertir monedas.
- El comparador calcula el equivalente por mes e identifica el importe total y periodo que cobra la tienda. No estima una oferta anual a partir de doce pagos mensuales. Excluye pruebas y promociones condicionadas de Game Pass.
- Las fichas interactivas conservan sus beneficios de referencia; las condiciones oficiales de la región elegida prevalecen. Los enlaces de juegos incluidos abren el catálogo comprobado por plan y plataforma.
- Steam ofrece regalos digitales para otra cuenta; Xbox entrega códigos. Las guías de PlayStation y Nintendo se distinguen de las opciones con precio: no se inventan valores ni descuentos para completar la lista.

### Pases y carga de juegos incluidos

- Las tarjetas reúnen portada del pase, duración, cobro real, equivalente mensual, beneficios desplegables y acceso a juegos incluidos. Los pósteres de Game Pass vienen del catálogo oficial; los diseños vectoriales de los otros pases se generan con `node scripts/build-membership-art.cjs`. Las fichas de referencia no se repiten en pantalla.
- Los enlaces HTTP externos se abren en otra pestaña con `noopener noreferrer`. La navegación interna y los enlaces de correo conservan su comportamiento.
- El proceso normal del servidor guarda los catálogos de acceso en la tabla SQLite `access_snapshots`, dentro de `CATALOG_DB_PATH` (el mismo archivo del catálogo). En Render, esa ruta debe apuntar al disco persistente, por ejemplo `/var/data/catalog.sqlite`.
- Al iniciar se preparan las cuatro plataformas de México. Al visitar Suscripciones se prepara también la región elegida. Las consultas comparten trabajo, con hasta dos plataformas actualizándose en paralelo y una caché de seis horas. Si hay una consulta guardada de menos de 24 horas, se muestra con aviso mientras se actualiza en segundo plano; la primera carga sin datos guardados todavía necesita consultar las fuentes.
- Los catálogos se comprimen y revalidan con ETag. La intención de abrir los juegos de un plan precarga una sola consulta por plataforma y región; el navegador reutiliza una copia acotada en la sesión. La página distingue la espera de un catálogo vacío y comprueba la actualización en segundo plano con reintentos limitados.


## Lote 8: cobertura y cupones

`/cupones` muestra códigos, fuente, fecha de revisión, exclusiones y productos elegibles. Un cupón general no cambia el precio del comparador: solo los códigos asociados a un ID, plataforma, país y moneda exactos generan un subtotal. Los importes observados y el historial conservan el precio publicado sin cupón. Los botones de copiar funcionan en el escaparate, las fichas públicas y el comparador.

La colección de publicaciones se revisó el 7 de diciembre de 2026. Los códigos oficiales se retiran a los siete días de su revisión; los reportados por terceros, a los tres días. También se retiran al vencer o si la región no está admitida. Los códigos para varias plataformas se filtran sin duplicarlos. El origen y los requisitos de app, primera compra o suscripción de pago aparecen en cada tarjeta. No se afirma haberla probado en un carrito ni se actualiza su fecha por abrir la página. Las promociones personales que se reciben después de comprar no se presentan como códigos públicos.

### Activar el feed directo de Fanatical

1. Solicita acceso para RadarPlay al feed global `minimal-feed.jsonl` mediante el programa de afiliados: https://www.fanatical.com/feeds/docs/ . Describe el comparador, sus regiones y los enlaces que enviarán tráfico a Fanatical.
2. Guarda la clave concedida en `FANATICAL_FEED_API_KEY` en el entorno del servidor. No la incluyas en archivos públicos ni en Git. En local puede usarse `node --env-file=.env --watch server.cjs`.
3. Conserva `CATALOG_DB_PATH=/var/data/catalog.sqlite` en Render para usar el disco persistente. Esta integración requiere el código de este lote y un reinicio al activar la variable; crear el disco por sí solo no conecta el proveedor.

El conector descarga una sola copia compartida del feed global y almacena únicamente los campos usados en SQLite. Revalida con ETag cada 30 minutos cuando se necesita, sirve la copia anterior durante la actualización y respeta Retry-After. Tras 24 horas sin confirmar el feed deja de usar esos importes. No convierte otra moneda en un precio regional ni supone activación GLOBAL: exige país admitido y moneda publicada. Descarta cuentas, productos aleatorios y paquetes de precio variable. Conserva los enlaces proporcionados por el proveedor. Las páginas de 100, las búsquedas, el comparador y las fichas reutilizan la base; no descargan el feed por cada visitante. No existe una ruta pública de descarga del feed completo.

Los cupones del feed se actualizan con sus productos y conservan su subtotal nativo. Si el proveedor no publica vencimiento, aparece “Sin fecha de cierre publicada”; no se fabrica una fecha. La API pública del escaparate devuelve un máximo de 300 promociones, no el catálogo completo.

`RADAR_PARTNER_FEEDS_JSON` sigue admitiendo hasta tres fuentes autorizadas adicionales con formato JSON/CSV normalizado y dominios de compra permitidos. `RADAR_COUPONS_JSON` admite cupones específicos revisados recientemente. Estos conectores requieren datos y permisos reales del socio: que una tienda figure en el directorio no significa que su feed directo esté conectado. Para Fanatical se usa el feed de socios; su MCP no autoriza copiar o monitorizar catálogos completos.


### Actualización automática de publicaciones de cupones

El servidor programa una revisión al arrancar y después cada seis horas, sin necesidad de visitas ni un cron externo. Los visitantes reciben la última copia de SQLite; una visita también reactiva trabajo vencido, compartiendo una sola actualización. Hay como máximo dos consultas de fuentes simultáneas. En Render se activa con el arranque normal de `server.cjs`; `CATALOG_DB_PATH` debe apuntar al disco persistente para conservar las consultas tras reinicios.

`coupon-source-parser.cjs` define las páginas públicas y sus lectores. Se descubren códigos nuevos, porcentajes explícitos y vencimientos publicados en los bloques de cada promoción. No se deduce el descuento de los números del código, no se interpretan scripts y no se atribuyen a una tienda códigos de bloques de otras tiendas. Cuando no se publica un porcentaje aparece “Código”; si falta la plataforma, aparece “Según el producto”. La lectura de una publicación no confirma su aplicación al carrito.

Cada fuente tiene copia, ETag/Last-Modified, última consulta válida, último intento y próxima revisión en `commerce_snapshots`. Una respuesta 304 revalida una publicación conocida; una lista vacía explícita retira sus códigos. Un fallo o cambio de formato conserva la consulta anterior y su fecha, sin hacerla pasar por reciente. Las publicaciones anteriores se retiran al vencer o al superar su ventana de revisión: tres días para reportes de terceros y siete para tiendas. Los 403/401 tienen una pausa mínima de 24 horas; los 429 respetan Retry-After, también cuando contiene una fecha HTTP. No se eluden bloqueos ni se usan endpoints privados.

La página de cupones muestra la revisión automática, los estados por fuente y una opción de actualizar la vista. Mientras trabaja el servidor, hace comprobaciones acotadas del resultado compartido. Actualizar la vista no fuerza nuevas consultas a los proveedores ni evita sus pausas.

Se revisan fuentes concretas, no todo Internet. Las páginas que solo entregan una aplicación JavaScript, bloquean la lectura o requieren acceso aparecen sin actualización confirmada; sus publicaciones manuales no se vuelven a fechar. El feed directo de Fanatical sigue requiriendo su clave autorizada. Añadir otro sitio puede requerir un lector adicional; añadir códigos nuevos publicados en una fuente compatible no requiere desplegar de nuevo.


### Publicidad y bloques interactivos del HOME

- `#homeShowcase`, `#homeCalendarCallout` y `#homeAgenda` llevan `google-anno-skip`: exclusión oficial de AdSense para enlaces, chips y anclas de intención de anuncio. No desactiva todos los anuncios automáticos in-page.
- Para impedir anuncios in-page dentro de esos bloques: AdSense → Anuncios → editar el sitio → Áreas excluidas → seleccionar el bloque en la vista previa → Aplicar al sitio. Conservar estos identificadores al rediseñar el HOME y revisar las exclusiones en móvil y escritorio. Guía: https://support.google.com/adsense/answer/12626543?hl=es
- Si aparece el formato «Ver más» en espacios sin rellenar, se puede desactivar «Rellenar los anuncios in-page vacíos» en Seguridad de la marca → Contenido → Controles de bloqueo → Gestionar el servicio de anuncios. Esa opción afecta al formato en toda la cuenta; preferir la exclusión del área si se quiere preservar el resto de ubicaciones. Guía: https://support.google.com/adsense/answer/16302564?hl=es
- Las pruebas locales simulan la carga del script; no generan impresiones reales ni certifican las decisiones de ubicación de Google.


### Tiendas públicas del comparador

- K4G, Kinguin, Instant Gaming y Driffle se consultan por título y admiten las cuatro plataformas cuando publican una oferta compatible. YUPLAY aporta claves de PC y se omite en las consultas de consolas. K4G usa el buscador público del escaparate, con claves, oferta activa, edición y región declaradas; descarta cuentas, regalos, claves aleatorias y preventas. Se comprueban plataforma, edición, stock y países de activación declarados; los precios de membresía no sustituyen al precio normal. Driffle selecciona candidatos por plataforma y región antes de consultar sus fichas; las ofertas ROW se comprueban mediante su lista explícita de países. K4G, Kinguin e Instant Gaming combinan búsquedas generales con una búsqueda específica de PC, Xbox, PlayStation o Nintendo Switch. Se quitan duplicados por tienda e identificador y se comparte cada consulta en caché. Las dos primeras páginas de K4G y Kinguin se consultan cuando la fuente indica que hay más resultados. Si una de las búsquedas falla, se conservan las otras ofertas y se marca cobertura parcial en los metadatos.
- El comparador principal de PC también incorpora todas las tiendas que devuelva CheapShark para el juego exacto, sin limitarse a cuatro vendedores. Conserva el precio original en USD y señala la activación regional pendiente de confirmar. No duplica estas ofertas en el comparador clásico de CheapShark.
- Las divisas se convierten con un cambio compartido. Cada oferta conserva su importe original y la indicación de conversión. La moneda de visualización no determina dónde se activa una clave. Si falla la conversión, se omite esa cotización.
- Las consultas públicas comparten caché durante 15 minutos, hasta cuatro solicitudes simultáneas y una cola acotada; tras un fallo se espera dos minutos. Se puede reutilizar una copia anterior identificada durante seis horas. Hasta 60 respuestas de proveedores se persisten en `commerce_snapshots` usando `CATALOG_DB_PATH`; no requiere otra base ni variables nuevas en Render. CheapShark usa su caché de catálogo y una caché breve del comparador.
- Las fichas resumen seis ofertas y enlazan al comparador completo. Se eliminó el pie repetitivo de búsquedas externas y estados técnicos. G2A sigue sin precios integrados mientras no haya una fuente autorizada accesible; no se eluden sus bloqueos ni se presentan enlaces de búsqueda como ofertas verificadas. Las tiendas pueden cambiar su formato o disponibilidad: una consulta fallida no se sustituye por un precio estimado.


### Integridad regional y renovación del catálogo

- Las generaciones de SQLite se superponen mientras se renuevan: una oferta nueva sustituye de inmediato al registro de su fuente; las otras fuentes pendientes conservan su última copia con `refreshPending`. Al completar una fuente, sus productos retirados desaparecen sin esperar a las demás. Un 429 se reanuda desde su cursor; una fuente con cobertura limitada deja completar la generación y vuelve a intentarse en la próxima renovación. Las nuevas fuentes se añaden también a sincronizaciones que ya estaban en curso.
- PC consulta todas las fuentes y añade búsquedas de tiendas externas a los ámbitos por título. Las referencias estadounidenses de Steam y Epic no se incluyen como ofertas regionales: se buscan precios nativos. Los enlaces antiguos de CheapShark usan el comparador regional común; el resto de referencias se convierten con su importe y moneda originales identificados. Si no se confirma el precio de una tienda oficial para el país elegido, la selección dice «Precio regional pendiente de confirmar».
- La fuente pública de Epic usa metadatos públicos de Epic y precios regionales publicados por EGData. Se exige país y moneda exactos, elegibilidad, ausencia de preventa y una observación de precio de menos de 24 horas. Se descartan datos antiguos, aunque el endpoint responda hoy. Las campañas públicas recientes se recorren con una pausa de 13 segundos entre páginas, caché compartida y persistencia en `commerce_snapshots` dentro de `CATALOG_DB_PATH`; su cobertura se declara parcial y no equivale a todo Epic. No se eluden bloqueos ni se convierte un precio de EE. UU. para presentarlo como precio mexicano. La búsqueda autenticada de EGData no se utiliza sin acceso concedido.
- En la validación del 13 de diciembre de 2026, Epic bloqueó la consulta directa y la observación pública de Spider-Man 2 para México era de septiembre y no contenía la rebaja mostrada por el usuario. Se rechazó ese dato. Esta integración no puede garantizar todas las promociones de Epic sin una fuente accesible y actualizada. No se necesita otra variable de Render ni otra base SQLite para estas correcciones.
- Referencias de la fuente: https://docs.egdata.app/docs/price-availability y https://docs.egdata.app/docs/regions-pagination-errors.
