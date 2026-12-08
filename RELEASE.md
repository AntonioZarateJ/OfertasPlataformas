# Lote 9: preparación de los ocho lotes para producción

Revisión del 7 de diciembre de 2026. Mantiene el diseño aprobado y los commits separados de cada lote.

## Verificación

- Suite final con el sitemap ajustado y el CSS recompilado: 173 pruebas aprobadas, sin fallos. Incluye las cuatro plataformas, filtros, paginación global, fichas, historial unificado, modalidades de acceso, agenda, noticias, suscripciones, tiendas y cupones.
- Prueba adicional de publicación: comprueba nueve páginas, cuatro archivos JavaScript comparados por SHA-256 con el checkout (normalizando únicamente CRLF a LF entre Windows y Linux), sitemap y bloqueo HTTP de archivos privados. Detecta una versión anterior aunque responda con HTTP 200. No consulta tiendas ni Firebase.
- Navegador local: páginas principales revisadas a 320, 390 y 1366 píxeles, sin desbordamiento horizontal ni errores de JavaScript. Los carruseles de portadas y calendario conservan su desplazamiento interno en móvil.
- Corrección: se incorpora `/novedades` al sitemap para que la sección pública de actualidad pueda descubrirse junto con el calendario.

## Rendimiento observado

La prueba local aislada usa tiendas simuladas con 250 ms de latencia. Con 40 solicitudes simultáneas del mismo catálogo, el p95 fue aproximadamente 302 ms; con 50 solicitudes de catálogo en caché, aproximadamente 21 ms. Son medidas de este equipo, no una capacidad garantizada en Render.

Con 20 búsquedas diferentes simultáneas desde una misma IP, diez recibieron HTTP 429. Se mantienen la cola, los límites y las pausas existentes para proteger proveedores; no se presenta este escenario como una prueba sin errores. Los navegadores muestran el estado y respetan la espera. No se realizó carga masiva contra tiendas, Firebase ni producción.

## Configuración de producción

El commit de producción anterior a esta publicación es `84c27ec6b72b5d6710546499138775a986c68945`.

El servicio existente `SalesPlataforms` despliega `main` automáticamente y tiene un disco de 1 GB montado en `/var/data`. El Dashboard es la configuración del servicio existente; no se debe crear otro servicio ni aplicar el ejemplo antiguo de `render.yaml` para publicar esta versión.

```text
CATALOG_DB_PATH=/var/data/catalog.sqlite
PRICE_HISTORY_PATH=/var/data/price-history.json
HOST=0.0.0.0
TRUST_PROXY=1
NODE_VERSION=24.22.1
```

Conservar las variables y el archivo secreto de Firebase existentes. No subir bases locales ni credenciales al repositorio. Los catálogos y las tablas de acceso/comercio se crean en el mismo SQLite. La primera consulta puede estar en preparación hasta que haya una copia válida. Las fuentes bloqueadas o parciales se identifican; no se garantiza cobertura completa ni aplicación de cupones en el carrito.

## Comprobar la publicación

Después de que Render marque el nuevo commit como `live`, ejecutar desde el mismo checkout publicado:

```powershell
npm run test:release -- https://salesplataforms.onrender.com
```

El comando sale con error si las páginas, los archivos desplegados o las rutas privadas no coinciden con lo esperado. Esta comprobación HTTP no inicia sesión ni acredita por sí sola acceso correcto a Firestore: la conexión del historial puede revisarse con `node scripts/verificar-historial.cjs` en el servicio.

El disco implica una breve interrupción al cambiar la instancia. Conservar el commit anterior para volver a desplegarlo si la comprobación falla, sin restaurar ni borrar la base de datos.
