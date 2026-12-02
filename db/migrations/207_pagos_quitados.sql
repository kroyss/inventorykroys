-- 207 (02-12-2026, el dueño: «que todo trabaje como ZOOM/TEALCA»): el pedido de OTRA AGENCIA / entrega personal ya no
-- se borra al quitarlo (Quitar, Cambió a MercadoEnvíos, «No se enviará» en Despachos). Antes se perdía el pago
-- verificado y su comprobante: si el comprador volvía a pedir el envío había que pedirle el comprobante otra vez.
-- Ahora la fila de me_pagos pasa a este historial (con su comprobante, quién lo verificó y quién lo quitó). Al volver a
-- mandar esa venta por otra agencia, el pago y el comprobante se recuperan solos (reusado_at).
-- me_pagos no cambia (la fila sale de ahí igual que antes: la venta queda libre para el pedido de MercadoEnvíos).
-- Por empresa: empresa_id + RLS empresa_aislada. Compatible con la versión anterior (solo agrega). Idempotente.
BEGIN;

CREATE TABLE IF NOT EXISTS me_pagos_quitados (
  id              SERIAL PRIMARY KEY,
  empresa_id      INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                    REFERENCES empresas(id),
  pago_id         BIGINT,                    -- id que tenía en me_pagos
  venta           TEXT NOT NULL,
  carrier         TEXT,                      -- agencia (MRW, DOMESA… o ENTREGA PERSONAL)
  agencia_cobro   TEXT,
  agencia_datos   TEXT,
  comprobante_path TEXT,
  verificacion    TEXT,
  verificado_por  INTEGER REFERENCES users(id),
  verificado_at   TIMESTAMPTZ,
  pago            JSONB NOT NULL,            -- la fila completa, tal cual estaba
  motivo          TEXT NOT NULL,             -- quitar | cambio_me | no_se_envia
  quitado_por     INTEGER REFERENCES users(id),
  quitado_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reusado_at      TIMESTAMPTZ                -- se recuperó al volver a mandarla por otra agencia
);
CREATE INDEX IF NOT EXISTS me_pagos_quitados_venta ON me_pagos_quitados (empresa_id, venta);

ALTER TABLE me_pagos_quitados ENABLE ROW LEVEL SECURITY;
ALTER TABLE me_pagos_quitados FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'me_pagos_quitados' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON me_pagos_quitados
      USING      (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON me_pagos_quitados TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE me_pagos_quitados_id_seq TO inventory_app;

COMMIT;
