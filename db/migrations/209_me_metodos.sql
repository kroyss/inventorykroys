-- 209 (04-12-2026, el dueño: «si son cobro a destino y ML no las cobra, ¿por qué el sistema las toma?»): el MÉTODO DE ENVÍO
-- de ventas viejas que Pagos ME nunca leyó (de antes de empezar a usarlo: solo lee los últimos 7 días). La extensión 1.4.3
-- le pregunta al portal de MercadoEnvíos por cada una (/api/v1/seller/orders/{id}/, solo lectura, de a 50 por traída) y
-- lo guarda aquí. Reportes → Cobros de envíos ME saca las de «Cobro a destino» (ML no las cobra), igual que con me_pagos.
-- Comprobado: las 14 guías de PIKEKE del 01–07/10 que ML no cobró son «Cobro a destino» en el portal.
-- encontrado = false → el portal no la tiene (no se vuelve a preguntar). Una sola fila por venta.
-- Por empresa: empresa_id + RLS empresa_aislada. Compatible con la versión anterior (solo agrega). Idempotente.
BEGIN;

CREATE TABLE IF NOT EXISTS me_metodos (
  empresa_id    INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                  REFERENCES empresas(id),
  venta         TEXT NOT NULL,             -- número de venta (como despacho_etiquetas.venta)
  cuenta        TEXT,                      -- cuenta del portal que respondió
  metodo        TEXT,                      -- Envío Gratis | Cobro a destino | Envío prepagado | Retiro en tienda | Donación
  carrier       TEXT,
  encontrado    BOOLEAN NOT NULL DEFAULT TRUE,
  consultado_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, venta)
);

ALTER TABLE me_metodos ENABLE ROW LEVEL SECURITY;
ALTER TABLE me_metodos FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'me_metodos' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON me_metodos
      USING      (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON me_metodos TO inventory_app;

COMMIT;
