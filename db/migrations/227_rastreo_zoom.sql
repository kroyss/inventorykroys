-- 227 · Rastreo ZOOM (16-12-2026, el dueño: Fase 1 A-C + atajo en Mensajes).
-- Cada guía ZOOM impresa en Despachos guarda lo último que dijo el servicio público de ZOOM
-- (api.zoom.red/canguroazul/getZoomTrackWs, sin clave): grupo (espera / transito / oficina / entregado / devuelto /
-- problema / no_existe), estado tal cual, oficina de destino, cuándo se movió por última vez y los eventos.
-- Lo llena el cron de preguntas (de a poco, cada hora por guía) y la consulta en vivo de Despachos y Mensajes
-- (lib/rastreoZoom.ts). Solo VE (en CO no hay guías ZOOM).
-- Solo agrega columnas (compatible con la versión anterior). Idempotente.
BEGIN;

ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_grupo         TEXT;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_estado        TEXT;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_estado_cod    INTEGER;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_oficina       TEXT;          -- oficina de destino
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_movido_at     TIMESTAMPTZ;   -- último evento (o creación)
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_consultado_at TIMESTAMPTZ;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_error         TEXT;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS zoom_eventos       JSONB;

-- Las que le tocan al cron: ZOOM impresas, por la más vieja consultada.
CREATE INDEX IF NOT EXISTS idx_despacho_etiquetas_zoom
  ON despacho_etiquetas (empresa_id, zoom_consultado_at NULLS FIRST)
  WHERE carrier = 'ZOOM' AND impresa;

COMMIT;
