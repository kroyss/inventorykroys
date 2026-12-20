-- 230 · Notas de MercadoLibre en cuentas donde ML solo deja CREAR (20-12-2026, el dueño, caso SHOPIT_VE).
-- Desde el 18-12 MercadoLibre no deja editar ni borrar notas en algunas cuentas (ni desde su propia web): la API
-- responde 403 «Segmented sales notes API authorization denied». Para esas cuentas el sistema lleva la secuencia:
--   · editar = se crea una nota nueva con el texto corregido y la anterior queda OCULTA en el sistema;
--   · borrar = la nota queda OCULTA en el sistema (en MercadoLibre sigue; el comprador no la ve).
-- La cuenta se marca sola la primera vez que ML responde eso, y una vez al día se prueba si ML ya volvió a dejar
-- editar (se re-guarda la última nota con el mismo texto): si sí, se quita la marca sola. Las cuentas donde ML
-- deja editar no cambian en nada. Venezuela y Colombia por igual.
-- Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;

ALTER TABLE ml_conexiones ADD COLUMN IF NOT EXISTS notas_solo_crear_at TIMESTAMPTZ;  -- desde cuándo ML no deja editar
ALTER TABLE ml_conexiones ADD COLUMN IF NOT EXISTS notas_probado_at    TIMESTAMPTZ;  -- última prueba de si ya deja

-- Notas que el sistema ya no muestra (reemplazadas por una nueva o «borradas») porque ML no deja tocarlas.
CREATE TABLE IF NOT EXISTS ml_notas_ocultas (
  empresa_id  INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  conexion_id INTEGER NOT NULL,
  venta       TEXT    NOT NULL,                    -- número de la orden o del pack, como se lee en ML
  nota_id     TEXT    NOT NULL,                    -- id de la nota en ML
  motivo      TEXT    NOT NULL CHECK (motivo IN ('reemplazada', 'borrada')),
  creado_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, conexion_id, venta, nota_id),
  FOREIGN KEY (empresa_id, conexion_id) REFERENCES ml_conexiones (empresa_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS ml_notas_ocultas_reciente ON ml_notas_ocultas (empresa_id, conexion_id, creado_at DESC);

ALTER TABLE ml_notas_ocultas ENABLE ROW LEVEL SECURITY;
ALTER TABLE ml_notas_ocultas FORCE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'ml_notas_ocultas' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON ml_notas_ocultas
      USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON ml_notas_ocultas TO inventory_app;

COMMIT;
