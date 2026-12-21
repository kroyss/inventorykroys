-- 231 · [CO] Despachos ML (21-12-2026, el dueño): etiquetas Flex y drop-off de MercadoLibre Colombia con el producto
-- interno, la cantidad y la nota impresos, 4 por hoja, en tandas (se bajan varias veces al día).
-- En Colombia el envío vive dentro de ML: la API dice el tipo de logística (self_service = Flex, drop_off / xd_drop_off)
-- y entrega la etiqueta. Venezuela no usa estas tablas (Despachos VE sigue con despacho_lotes / despacho_etiquetas).
-- Por empresa: empresa_id + RLS empresa_aislada. Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;

-- Una tanda = una bajada de etiquetas (PDF guardado para reimprimir).
CREATE TABLE IF NOT EXISTS despachos_ml_tandas (
  id          SERIAL PRIMARY KEY,
  empresa_id  INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                REFERENCES empresas(id),
  cantidad    INTEGER NOT NULL DEFAULT 0,
  pdf_path    TEXT,
  creada_por  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS despachos_ml_tandas_fecha ON despachos_ml_tandas (empresa_id, created_at DESC);

-- Cada envío de ML visto (Flex / drop-off / Full…): se guarda para no preguntarle a ML en cada carga.
CREATE TABLE IF NOT EXISTS despachos_ml_envios (
  empresa_id   INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                 REFERENCES empresas(id),
  shipment_id  BIGINT NOT NULL,
  conexion_id  INTEGER NOT NULL,
  orden_id     BIGINT NOT NULL,            -- una de las órdenes del envío (la primera)
  venta        TEXT NOT NULL,              -- número de venta: pack_id si es carrito, si no la orden
  tipo         TEXT,                       -- logistic.type de ML (self_service, drop_off, xd_drop_off, fulfillment…)
  estado       TEXT,                       -- status de ML (ready_to_ship, shipped, cancelled…)
  subestado    TEXT,                       -- substatus de ML (ready_to_print, printed…)
  fecha_venta  TIMESTAMPTZ,
  ordenes      BIGINT[] NOT NULL DEFAULT '{}',    -- todas las órdenes del envío (carrito)
  productos    JSONB NOT NULL DEFAULT '[]',       -- [{item, variacion, titulo, variante, cantidad}] de esas órdenes
  leido_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tanda_id     INTEGER,                    -- la última tanda en la que salió
  impresa_at   TIMESTAMPTZ,
  impresa_por  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (empresa_id, shipment_id)
);
CREATE INDEX IF NOT EXISTS despachos_ml_envios_orden ON despachos_ml_envios (empresa_id, orden_id);
CREATE INDEX IF NOT EXISTS despachos_ml_envios_tanda ON despachos_ml_envios (empresa_id, tanda_id);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['despachos_ml_tandas', 'despachos_ml_envios'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                   WHERE c.relname = t AND p.polname = 'empresa_aislada') THEN
      EXECUTE format($p$CREATE POLICY empresa_aislada ON %I
        USING      (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
        WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)$p$, t);
    END IF;
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO inventory_app', t);
  END LOOP;
END $$;
GRANT USAGE, SELECT ON SEQUENCE despachos_ml_tandas_id_seq TO inventory_app;

COMMIT;
