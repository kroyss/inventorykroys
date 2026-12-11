-- 224 · Mensajes de Instagram y de la página de Facebook (11-12-2026, el dueño: «integración instagram y facebook…
-- lo hacemos también»). Vía OFICIAL de Meta (Messenger Platform + Instagram Messaging): Meta entrega cada mensaje al
-- servidor (webhook /api/meta/webhook) y las respuestas salen por la API. Sin PC ni extensión, sin costo por mensaje.
-- Van a la MISMA bandeja que Marketplace (fb_chats / fb_mensajes) con un `canal`. Varias páginas por empresa (el dueño
-- trabaja con dos Instagram: comerciantedigital.ve y vital.ve), cada una con su Instagram unido.
-- Solo agrega (compatible con la versión anterior: todo lo viejo queda canal = 'marketplace'). Idempotente.
BEGIN;

ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS canal TEXT NOT NULL DEFAULT 'marketplace';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fb_chats_canal_check') THEN
    ALTER TABLE fb_chats ADD CONSTRAINT fb_chats_canal_check CHECK (canal IN ('marketplace', 'messenger', 'instagram'));
  END IF;
END $$;
ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS contacto_id TEXT;   -- PSID (Messenger) o IGSID (Instagram)
ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS cuenta_id TEXT;     -- la página o el Instagram que recibió (se responde por ella)

-- Las páginas conectadas de cada empresa, cada una con su Instagram unido si tiene.
CREATE TABLE IF NOT EXISTS meta_paginas (
  id              SERIAL,
  empresa_id      INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  page_id         TEXT    NOT NULL,
  page_nombre     TEXT    NOT NULL,
  page_token      TEXT    NOT NULL,                -- cifrado (lib/ml.ts cifrar); el de página sacado de un token largo no vence
  ig_id           TEXT,
  ig_usuario      TEXT,
  conectada_por   INTEGER,
  conectada_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultimo_evento_at TIMESTAMPTZ,                    -- último mensaje que entregó Meta
  PRIMARY KEY (empresa_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS meta_paginas_page ON meta_paginas (page_id);
CREATE UNIQUE INDEX IF NOT EXISTS meta_paginas_ig ON meta_paginas (ig_id) WHERE ig_id IS NOT NULL;

-- El último «Conectar con Facebook» de la empresa: el token de la persona, para elegir qué páginas conectar.
CREATE TABLE IF NOT EXISTS meta_login (
  empresa_id      INTEGER PRIMARY KEY DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  user_token      TEXT    NOT NULL,                -- cifrado
  user_id         INTEGER,
  creado_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['meta_paginas', 'meta_login'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                   WHERE c.relname = t AND p.polname = 'empresa_aislada') THEN
      EXECUTE format('CREATE POLICY empresa_aislada ON %I
        USING (empresa_id = NULLIF(current_setting(''app.empresa_id'', true), '''')::int)
        WITH CHECK (empresa_id = NULLIF(current_setting(''app.empresa_id'', true), '''')::int)', t);
    END IF;
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON meta_paginas, meta_login TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE meta_paginas_id_seq TO inventory_app;

-- El webhook llega sin sesión: la empresa sale del id de la página o del Instagram (como fb_pc_empresa, mig. 222).
CREATE OR REPLACE FUNCTION meta_empresa(p_id TEXT)
  RETURNS TABLE (empresa_id INTEGER, country TEXT, modulos TEXT[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT e.id, e.country::text, e.modulos::text[] FROM meta_paginas m JOIN empresas e ON e.id = m.empresa_id
   WHERE m.page_id = p_id OR m.ig_id = p_id $$;
REVOKE ALL ON FUNCTION meta_empresa(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION meta_empresa(TEXT) TO inventory_app;

COMMIT;
