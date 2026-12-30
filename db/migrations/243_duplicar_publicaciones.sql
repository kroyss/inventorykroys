-- 243 · [VE] Duplicar publicaciones en otra cuenta conectada (29-12-2026, el dueño). En prueba solo SolucionesMC VE.
--   - ml_publicaciones_copias: cada copia creada (de cuál sale, en qué cuenta quedó). Se anota ANTES de crear en ML: si el
--     sistema se corta justo ahí, al retomar NO se crea otra vez (queda 'dudosa' y se avisa).
--   - tipo de lote 'duplicar' en la cola de ML y módulo `duplicar_publicaciones`, prendido solo en la empresa 1.
-- Por empresa (RLS). Solo agrega: compatible con la versión anterior. Colombia: no se prende. Idempotente.
BEGIN;

CREATE TABLE IF NOT EXISTS ml_publicaciones_copias (
  id            BIGSERIAL,
  empresa_id    INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  lote_id       BIGINT  NOT NULL,
  origen_item   TEXT    NOT NULL,
  destino_id    INTEGER NOT NULL,             -- ml_conexiones.id de la cuenta que recibe la copia
  nuevo_item    TEXT,                         -- NULL hasta que ML la crea
  estado        TEXT    NOT NULL DEFAULT 'creando' CHECK (estado IN ('creando', 'creada', 'rechazada', 'dudosa')),
  user_id       INTEGER REFERENCES users(id) ON DELETE SET NULL,
  creado_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, id),
  UNIQUE (empresa_id, lote_id, origen_item),
  FOREIGN KEY (empresa_id, destino_id) REFERENCES ml_conexiones (empresa_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_ml_copias_destino ON ml_publicaciones_copias (empresa_id, destino_id, origen_item);

ALTER TABLE ml_publicaciones_copias ENABLE ROW LEVEL SECURITY;
ALTER TABLE ml_publicaciones_copias FORCE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid WHERE c.relname = 'ml_publicaciones_copias' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON ml_publicaciones_copias
      USING      (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON ml_publicaciones_copias TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE ml_publicaciones_copias_id_seq TO inventory_app;

ALTER TABLE ml_pub_lotes DROP CONSTRAINT IF EXISTS ml_pub_lotes_tipo_check;
ALTER TABLE ml_pub_lotes ADD CONSTRAINT ml_pub_lotes_tipo_check
  CHECK (tipo IN ('descripcion', 'precio', 'leer', 'promocion', 'stock', 'estado', 'duplicar'));

UPDATE empresas SET modulos = array_append(modulos, 'duplicar_publicaciones')
WHERE id = 1 AND NOT ('duplicar_publicaciones' = ANY (modulos));

COMMIT;
