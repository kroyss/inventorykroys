-- 221 · Publicaciones → «Marketplace» (10-12-2026, el dueño: «enfocarnos en Marketplace de entrada… de momento solo para
-- mi equipo y vamos probando»). Llevar una publicación de MercadoLibre a Facebook Marketplace: el sistema arma el borrador
-- (título, precio, descripción, fotos) y la extensión «Asistente de Marketplace» llena el formulario de Facebook en el
-- Chrome del vendedor; la persona elige categoría y estado y toca Publicar (nada se publica solo: Meta no tiene API para
-- Marketplace y la automatización masiva hace bloquear cuentas). Se lleva el estado de cada una y se avisa cuando se agota
-- en ML para quitarla de Marketplace.
-- Módulo `marketplace_fb`: por ahora SOLO SolucionesMC VE (empresa 1); a un cliente se le prende en Plataforma → Empresas.
-- Por empresa: empresa_id + RLS empresa_aislada. Solo agrega: compatible con la versión anterior. Idempotente.
BEGIN;

CREATE TABLE IF NOT EXISTS fb_marketplace (
  id            SERIAL PRIMARY KEY,
  empresa_id    INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  item_id       TEXT    NOT NULL,                 -- publicación de ML de la que sale (MLV…)
  titulo        TEXT    NOT NULL,
  precio        NUMERIC(14,2) NOT NULL,
  moneda        TEXT,                             -- la de ML (en Facebook la moneda la pone la cuenta del vendedor)
  descripcion   TEXT    NOT NULL DEFAULT '',
  fotos         JSONB   NOT NULL DEFAULT '[]',     -- URLs de las fotos de ML, en orden (máx. 10)
  estado        TEXT    NOT NULL DEFAULT 'borrador'
                CHECK (estado IN ('borrador', 'abierto', 'publicado', 'quitado')),
  fb_url        TEXT,                             -- enlace de la publicación en Facebook (si lo pega)
  llenado       JSONB,                            -- lo que la extensión pudo llenar y lo que no (última vez)
  creado_por    INTEGER,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  abierto_at    TIMESTAMPTZ,
  publicado_at  TIMESTAMPTZ,
  quitado_at    TIMESTAMPTZ
);
-- Una por publicación de ML (si se quitó y se vuelve a llevar, se reusa la misma fila).
CREATE UNIQUE INDEX IF NOT EXISTS fb_marketplace_item ON fb_marketplace (empresa_id, item_id);
CREATE INDEX IF NOT EXISTS fb_marketplace_estado ON fb_marketplace (empresa_id, estado);

ALTER TABLE fb_marketplace ENABLE ROW LEVEL SECURITY;
ALTER TABLE fb_marketplace FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'fb_marketplace' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON fb_marketplace
      USING      (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON fb_marketplace TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE fb_marketplace_id_seq TO inventory_app;

UPDATE empresas SET modulos = array_append(modulos, 'marketplace_fb') WHERE id = 1 AND NOT ('marketplace_fb' = ANY (modulos));

COMMIT;
