# Precios públicos de Epic para México

Integración local, sin credenciales de partner. Los precios alternativos se leen del
HTML público de `https://www.epicdb.org/offer/{offerId}`, no de su API ni de una
conversión de dólares. Solo está habilitada para México (región Epic `MX2`, `MXN`).
La identidad, tipo y restricciones del producto siguen contrastándose con los
metadatos públicos de Epic/EGData. Si no se conoce el slug de Epic, se descubren
identificadores en el buscador público de EpicDB.

Se distingue la tabla actual del mínimo histórico. Una rebaja debe tener fechas
vigentes y una observación posterior al inicio de la promoción. Un registro antiguo
sin promoción verificable se descarta. La interfaz identifica EpicDB, fecha del
registro y vencimiento; no afirma que sea una cotización directa de Epic.

Consultas compartidas y caché persistente de cinco minutos en la SQLite existente
(`CATALOG_DB_PATH`), con límites de tamaño/concurrencia y pausas ante 403/429.
No requiere variables nuevas. Se invalida la cotización al vencer y el índice
SQLite deja de mostrarla aunque siga pendiente una actualización.

Validación local del 13 de diciembre de 2026, frente a tablas regionales públicas:

| Producto | MXN | Descuento |
| --- | ---: | ---: |
| Marvel’s Spider-Man 2 | 669.33 | 33% |
| Planet Zoo 2 | 612.79 | 20% |
| Planet Zoo 2: Deluxe Edition | 795.99 | 20% |
| God of War | 331.60 | 60% |

La consulta por título alimenta búsqueda, ficha y comparador. El recorrido general
de campañas sigue siendo parcial: usa el catálogo público disponible de EGData y
descarta precios que no consigue verificar. No se promete cobertura completa de
Epic ni actualización instantánea; EpicDB puede retrasarse o cambiar su HTML.
No se eluden bloqueos de Epic ni se insertan precios manuales de capturas.

Comprobaciones: `node --test tests/epic-public-prices.cjs
tests/regional-refresh.cjs tests/catalog-index.cjs`, y navegador local con la ficha
de Spider-Man 2 y el comparador en escritorio/móvil. Sin publicación en main.
