-- 210 (05-12-2026, el dueño: «los números deben cuadrar, nivel contador y auditor»): Reportes → Cobros de envíos ME.
-- 1) official_exacta: la tasa BCV con sus decimales (official_rate se guarda redondeada: 896 en vez de 896,1225). Solo la usa
--    la conciliación de la factura de ML; precios, Bs y todo lo demás siguen con official_rate (no cambia nada). Tabla GLOBAL.
--    El cron la llena desde ahora; el histórico se carga aparte desde ve.dolarapi.com/v1/historicos/dolares/oficial.
-- 2) me_cierres: el cierre de un mes de una cuenta, congelado (conciliación + guías + tasa + factura). Una traída posterior no
--    cambia un mes cerrado: si algo se mueve, el reporte lo muestra como «cambió después del cierre». Reabrir no borra:
--    marca anulado_at (queda el historial). Por empresa: empresa_id + RLS empresa_aislada.
-- Compatible con la versión anterior (solo agrega). Idempotente.
BEGIN;

ALTER TABLE venezuela_exchange_rates ADD COLUMN IF NOT EXISTS official_exacta NUMERIC(14,4);

CREATE TABLE IF NOT EXISTS me_cierres (
  id           SERIAL PRIMARY KEY,
  empresa_id   INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  cuenta       TEXT NOT NULL,              -- cuenta de ML (como en el reporte)
  periodo      TEXT NOT NULL,              -- YYYY-MM
  datos        JSONB NOT NULL,             -- la conciliación tal cual se cerró
  cerrado_por  INTEGER,
  cerrado_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  anulado_por  INTEGER,
  anulado_at   TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS me_cierres_vigente ON me_cierres (empresa_id, cuenta, periodo) WHERE anulado_at IS NULL;
CREATE INDEX IF NOT EXISTS me_cierres_empresa ON me_cierres (empresa_id, periodo);

ALTER TABLE me_cierres ENABLE ROW LEVEL SECURITY;
ALTER TABLE me_cierres FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'me_cierres' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON me_cierres
      USING      (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE ON me_cierres TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE me_cierres_id_seq TO inventory_app;

COMMIT;
