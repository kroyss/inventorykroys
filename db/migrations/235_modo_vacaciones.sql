-- 235 · [Ambos] Modo vacaciones (22-12-2026, el dueño): pausar de una vez todas las publicaciones ACTIVAS de una cuenta de
-- MercadoLibre y, al volver, reactivar solo esas. Aquí queda la foto de lo que estaba activo al pausar (lib/vacacionesML.ts).
-- Una fila por cuenta y por vez. Vuelta a mano o programada (regreso_at). Pausar y activar van por la cola (ml_pub_lotes).
-- Por empresa: empresa_id + RLS empresa_aislada. Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;

CREATE TABLE IF NOT EXISTS ml_vacaciones (
  id           SERIAL PRIMARY KEY,
  empresa_id   INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                 REFERENCES empresas(id),
  conexion_id  INTEGER NOT NULL,           -- cuenta de ML (sin FK: si la desconectan, la foto se conserva)
  cuenta       TEXT NOT NULL,              -- su nombre en ese momento
  estado       TEXT NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'volviendo', 'terminada')),
  inicio_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  inicio_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  regreso_at   TIMESTAMPTZ,                -- vuelta programada (vacío = a mano)
  vuelta_at    TIMESTAMPTZ,
  vuelta_por   INTEGER REFERENCES users(id) ON DELETE SET NULL,   -- vacío con vuelta_at = volvió sola
  lote_pausar  INTEGER,
  lote_volver  INTEGER,
  fin_at       TIMESTAMPTZ,
  visto_at     TIMESTAMPTZ,                -- «Entendido» en el resumen de la vuelta
  UNIQUE (empresa_id, id)
);
-- Una sola a la vez por cuenta.
CREATE UNIQUE INDEX IF NOT EXISTS ml_vacaciones_una ON ml_vacaciones (empresa_id, conexion_id) WHERE estado <> 'terminada';

CREATE TABLE IF NOT EXISTS ml_vacaciones_items (
  empresa_id   INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int
                 REFERENCES empresas(id),
  vacacion_id  INTEGER NOT NULL,
  item_id      TEXT NOT NULL,
  estado       TEXT NOT NULL DEFAULT 'pendiente'
                 CHECK (estado IN ('pendiente', 'pausada', 'no_pausada', 'sin_pausar', 'volviendo', 'reactivada', 'no_reactivada')),
  mensaje      TEXT,
  PRIMARY KEY (empresa_id, vacacion_id, item_id),
  FOREIGN KEY (empresa_id, vacacion_id) REFERENCES ml_vacaciones (empresa_id, id) ON DELETE CASCADE
);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['ml_vacaciones', 'ml_vacaciones_items'] LOOP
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
GRANT USAGE, SELECT ON SEQUENCE ml_vacaciones_id_seq TO inventory_app;

COMMIT;
