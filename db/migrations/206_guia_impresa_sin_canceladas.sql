-- 206 (02-12-2026): una etiqueta de OTRA AGENCIA cancelada después de imprimirse (Quitar / Cambió a MercadoEnvíos /
-- No retiró) ya no ocupa su número de guía. Todas las etiquetas de agencia de una venta llevan el mismo AG-<venta>:
-- al volver a mandar la venta por otra agencia, la etiqueta nueva no se podía imprimir (este índice la rechazaba y
-- «Generar PDF» fallaba con todo el lote). ZOOM y TEALCA siguen igual: su guía la da MercadoLibre.
-- Idempotente y compatible con la versión anterior (el índice nuevo solo es más permisivo con las canceladas).
-- IS NOT DISTINCT FROM / COALESCE: con «apartado = 'cancelado'» y apartado NULL el predicado daría NULL y las
-- etiquetas normales quedarían FUERA del índice.
BEGIN;
DROP INDEX IF EXISTS uq_despacho_guia_impresa;
CREATE UNIQUE INDEX uq_despacho_guia_impresa ON despacho_etiquetas (empresa_id, guia)
  WHERE impresa AND NOT (COALESCE(carrier, '') = 'AGENCIA' AND apartado IS NOT DISTINCT FROM 'cancelado');
COMMIT;
