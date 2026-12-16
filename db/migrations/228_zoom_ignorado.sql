-- 228 · Estado ZOOM: «Ignorar novedades y devoluciones» (16-12-2026, el dueño).
-- El botón «Estado ZOOM» de Despachos lleva un punto rojo si hay devoluciones y naranja si hay novedades (guías de los
-- últimos 30 días). «Ignorar» guarda en cada guía el estado que tenía al ignorarla (zoom_ignorado = zoom_estado, o el
-- grupo si ZOOM no da estado): deja de contar para el punto hasta que su estado en ZOOM cambie (novedad nueva o devolución).
-- Solo VE. Solo agrega una columna (compatible con la versión anterior). Idempotente.
BEGIN;

ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_ignorado TEXT;

COMMIT;
