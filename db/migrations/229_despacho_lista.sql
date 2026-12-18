-- 229 · Despachos → «Pasar lista» (18-12-2026, el dueño, pedido de una clienta con mucho volumen).
-- Antes de cerrar la jornada se marca cada paquete impreso: 'ok' (empacado) o 'falta' (falta algo, con nota),
-- con quién y cuándo. No es obligatorio: si nadie marca nada, Despachos funciona igual que antes.
-- Solo VE (Despachos). Solo agrega columnas (compatible con la versión anterior). Idempotente.
BEGIN;

ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS lista_estado TEXT;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS lista_nota   TEXT;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS lista_por    INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE despacho_etiquetas ADD COLUMN IF NOT EXISTS lista_at     TIMESTAMPTZ;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'despacho_etiquetas_lista_estado_check') THEN
    ALTER TABLE despacho_etiquetas ADD CONSTRAINT despacho_etiquetas_lista_estado_check
      CHECK (lista_estado IN ('ok', 'falta'));
  END IF;
END $$;

COMMIT;
