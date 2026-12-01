-- 203 · Retiro personal (01-12-2026, el dueño): ventas de MercadoLibre que el comprador pasa a buscar y paga al retirar.
-- Se marcan en Mensajes, la mercancía se aparta (cuenta como comprometida mientras espera), la etiqueta se imprime en
-- Despachos → Retiros y se cierra con «Entregado» (concretada) o «No retiró» (no concretada, se libera la unidad).
-- Va en TODAS las órdenes del pack (como fuera_at). Solo agrega columnas: compatible con la versión anterior.
ALTER TABLE ml_ordenes ADD COLUMN IF NOT EXISTS retiro_estado TEXT;
ALTER TABLE ml_ordenes ADD COLUMN IF NOT EXISTS retiro_at TIMESTAMPTZ;
ALTER TABLE ml_ordenes ADD COLUMN IF NOT EXISTS retiro_por INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE ml_ordenes ADD COLUMN IF NOT EXISTS retiro_cerrado_at TIMESTAMPTZ;
ALTER TABLE ml_ordenes ADD COLUMN IF NOT EXISTS retiro_cerrado_por INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE ml_ordenes ADD COLUMN IF NOT EXISTS retiro_impreso_at TIMESTAMPTZ;
DO $$ BEGIN
  ALTER TABLE ml_ordenes ADD CONSTRAINT ml_ordenes_retiro_estado_check
    CHECK (retiro_estado IS NULL OR retiro_estado IN ('espera', 'entregado', 'no_retiro'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS idx_ml_ordenes_retiro ON ml_ordenes (empresa_id, retiro_estado) WHERE retiro_estado IS NOT NULL;
