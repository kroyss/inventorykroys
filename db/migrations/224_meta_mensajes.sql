-- 224 · Mensajes de Instagram y de la página de Facebook (11-12-2026, el dueño: «integración instagram y facebook…
-- lo hacemos también»). Vía OFICIAL de Meta (Messenger Platform + Instagram Messaging): Meta entrega cada mensaje al
-- servidor (webhook /api/meta/webhook) y las respuestas salen por la API. Sin PC ni extensión, sin costo por mensaje.
-- Van a la MISMA bandeja que Marketplace (fb_chats / fb_mensajes) con un `canal`. Solo agrega (compatible con la
-- versión anterior: todo lo viejo queda canal = 'marketplace'). Idempotente.
BEGIN;

ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS canal TEXT NOT NULL DEFAULT 'marketplace';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fb_chats_canal_check') THEN
    ALTER TABLE fb_chats ADD CONSTRAINT fb_chats_canal_check CHECK (canal IN ('marketplace', 'messenger', 'instagram'));
  END IF;
END $$;
ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS contacto_id TEXT;   -- PSID (Messenger) o IGSID (Instagram)

-- La conexión con Meta de cada empresa (una página de Facebook y, si está unida, su Instagram profesional).
CREATE TABLE IF NOT EXISTS meta_conexion (
  empresa_id      INTEGER PRIMARY KEY DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  estado          TEXT    NOT NULL DEFAULT 'elegir' CHECK (estado IN ('elegir', 'ok', 'error')),
  user_token      TEXT,                            -- cifrado (lib/ml.ts cifrar): para elegir la página; se borra al conectar
  page_id         TEXT,
  page_nombre     TEXT,
  page_token      TEXT,                            -- cifrado; el de página sacado de un token largo no vence
  ig_id           TEXT,
  ig_usuario      TEXT,
  error           TEXT,
  conectada_por   INTEGER,
  conectada_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultimo_evento_at TIMESTAMPTZ                     -- último mensaje que entregó Meta
);
CREATE UNIQUE INDEX IF NOT EXISTS meta_conexion_page ON meta_conexion (page_id) WHERE page_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS meta_conexion_ig ON meta_conexion (ig_id) WHERE ig_id IS NOT NULL;

ALTER TABLE meta_conexion ENABLE ROW LEVEL SECURITY;
ALTER TABLE meta_conexion FORCE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'meta_conexion' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON meta_conexion
      USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON meta_conexion TO inventory_app;

-- El webhook llega sin sesión: la empresa sale del id de la página o del Instagram (como fb_pc_empresa, mig. 222).
CREATE OR REPLACE FUNCTION meta_empresa(p_id TEXT)
  RETURNS TABLE (empresa_id INTEGER, country TEXT, modulos TEXT[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT e.id, e.country::text, e.modulos::text[] FROM meta_conexion m JOIN empresas e ON e.id = m.empresa_id
   WHERE m.estado = 'ok' AND (m.page_id = p_id OR m.ig_id = p_id) $$;
REVOKE ALL ON FUNCTION meta_empresa(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION meta_empresa(TEXT) TO inventory_app;

COMMIT;
