-- 208 (04-12-2026, el dueño: «la idea es que la info sea como la vemos allá»): los CARGOS del portal de MercadoEnvíos
-- (vendedor/cargos-especiales), guía por guía, tal como los muestra ML: «Cargos por envíos» (tipo charge: peso real y
-- monto en dólares de cada guía) y «Cargos especiales» (tipo overweight: peso de la orden, peso final y sobrepeso).
-- Los trae la extensión de Pagos ME (1.4.2) con la sesión del vendedor, para el mes anterior y el de antes (ML publica
-- el mes cerrado hacia el día 6). Reportes → Cobros de envíos ME los muestra y los compara con Despachos guía por guía.
-- me_cargos_totales = la cabecera del portal (envíos confirmados, cargos por envíos, especiales, total por pagar).
-- Una lectura COMPLETA de un mes reemplaza todo lo de esa cuenta y ese mes (si quedó a medias no se toca lo anterior).
-- Por empresa: empresa_id + RLS empresa_aislada. Compatible con la versión anterior (solo agrega). Idempotente.
BEGIN;

CREATE TABLE IF NOT EXISTS me_cargos (
  id            BIGSERIAL PRIMARY KEY,
  empresa_id    INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                  REFERENCES empresas(id),
  cuenta        TEXT NOT NULL,             -- nombre de la cuenta en el portal (como me_productos.cuenta)
  seller_id     BIGINT,                    -- usuario de ML (CUS_CUST_ID = ml_conexiones.ml_user_id)
  periodo       TEXT NOT NULL,             -- AAAA-MM
  tipo          TEXT NOT NULL,             -- charge (Cargos por envíos) | overweight (Cargos especiales)
  guia          TEXT,                      -- tracking
  orden         TEXT,                      -- número de venta
  publicacion   TEXT,
  titulo        TEXT,
  carrier       TEXT,
  fecha         DATE,                      -- cierre de la orden (ORD_CLOSED_DT)
  peso_orden    NUMERIC(10,3),
  peso_final    NUMERIC(10,3),
  monto         NUMERIC(10,2),             -- charge: lo que cobra por la guía · overweight: el sobrepeso
  umbral        TEXT,                      -- escalón de la tabla («Umbral > 150»)
  venta_usd     NUMERIC(12,2),
  unidades      INTEGER,
  actualizado_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS me_cargos_periodo ON me_cargos (empresa_id, periodo, cuenta);
CREATE INDEX IF NOT EXISTS me_cargos_guia ON me_cargos (empresa_id, guia);

CREATE TABLE IF NOT EXISTS me_cargos_totales (
  empresa_id    INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                  REFERENCES empresas(id),
  cuenta        TEXT NOT NULL,
  periodo       TEXT NOT NULL,
  seller_id     BIGINT,
  envios        INTEGER,                   -- «Este mes has realizado N envíos que han sido confirmados»
  cargos        NUMERIC(12,2),             -- Cargos por envíos
  especiales    NUMERIC(12,2),             -- Cargos especiales
  total         NUMERIC(12,2),             -- Total por pagar
  leido_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, cuenta, periodo)
);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['me_cargos', 'me_cargos_totales'] LOOP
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
GRANT USAGE, SELECT ON SEQUENCE me_cargos_id_seq TO inventory_app;

COMMIT;
