-- 222 · Marketplace → Mensajes (10-12-2026, el dueño: «ese perfil se está iniciando en un computador que nadie usa… lo que
-- quiero es poder controlar responder desde la web»). Fase A: la PC de Marketplace (Chrome con la sesión de Facebook y el
-- «Asistente de Marketplace» 0.2+) lee cada pocos minutos la bandeja de Marketplace y sube los chats y mensajes nuevos;
-- desde el sistema se responde y el asistente escribe y envía la respuesta en Facebook (con pausas de persona). Ante una
-- verificación o captcha de Facebook se detiene y avisa. Facebook no tiene API para esto: es la sesión del vendedor.
-- Facebook no da un id de chat en la bandeja: el chat se identifica por «comprador · publicación» (como lo muestra Facebook).
-- Por empresa: empresa_id + RLS empresa_aislada (+ FK compuestas). La PC se autentica con una clave (como Pagos ME); la
-- clave no dice la empresa: función SECURITY DEFINER fb_pc_empresa(). Solo agrega. Idempotente.
BEGIN;

-- La PC de Marketplace de cada empresa (una).
CREATE TABLE IF NOT EXISTS fb_pc (
  empresa_id      INTEGER PRIMARY KEY DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  token_hash      TEXT    NOT NULL UNIQUE,         -- sha256 de la clave fb_… (se muestra una sola vez)
  creada_por      INTEGER,
  creada_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  latido_at       TIMESTAMPTZ,                     -- última vez que el asistente preguntó
  version         TEXT,
  revisado_at     TIMESTAMPTZ,                     -- última lectura buena de la bandeja
  estado          TEXT    NOT NULL DEFAULT 'nueva' -- nueva · ok · sin_sesion · verificacion · error
                  CHECK (estado IN ('nueva', 'ok', 'sin_sesion', 'verificacion', 'error')),
  estado_detalle  TEXT,
  estado_at       TIMESTAMPTZ,
  pausada         BOOLEAN NOT NULL DEFAULT FALSE,  -- pausada desde el sistema: no lee ni envía
  pedido_at       TIMESTAMPTZ                      -- «Revisar ahora» desde el sistema
);

CREATE TABLE IF NOT EXISTS fb_chats (
  id              SERIAL,
  empresa_id      INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  clave           TEXT    NOT NULL,                -- «comprador · publicación» normalizado
  comprador       TEXT    NOT NULL,
  publicacion     TEXT    NOT NULL,
  resumen         TEXT,                            -- la última línea que muestra la bandeja
  no_leido        BOOLEAN NOT NULL DEFAULT FALSE,  -- en Facebook (punto azul)
  pendiente       BOOLEAN NOT NULL DEFAULT FALSE,  -- el último mensaje es del comprador (falta responder)
  ultimo_in_at    TIMESTAMPTZ,
  ultimo_at       TIMESTAMPTZ,
  leido_sistema_at TIMESTAMPTZ,                    -- alguien lo abrió en el sistema
  creado_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actualizado_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS fb_chats_clave ON fb_chats (empresa_id, clave);
CREATE INDEX IF NOT EXISTS fb_chats_orden ON fb_chats (empresa_id, ultimo_at DESC);

CREATE TABLE IF NOT EXISTS fb_mensajes (
  id              SERIAL,
  empresa_id      INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  chat_id         INTEGER NOT NULL,
  direccion       TEXT    NOT NULL CHECK (direccion IN ('in', 'out')),
  autor           TEXT,
  texto           TEXT    NOT NULL,
  fecha_txt       TEXT,                            -- como lo escribe Facebook («18 de septiembre de 2026, 2:13 pm»)
  fecha           TIMESTAMPTZ,                     -- interpretada (hora del país)
  huella          TEXT,                            -- autor|fecha_txt|texto: no repetir al leer de nuevo
  -- Respuestas escritas en el sistema: pendiente → enviando → enviado · fallo (con error). Las leídas: recibido.
  estado          TEXT    NOT NULL DEFAULT 'recibido' CHECK (estado IN ('recibido', 'pendiente', 'enviando', 'enviado', 'fallo')),
  error           TEXT,
  intentos        INTEGER NOT NULL DEFAULT 0,
  user_id         INTEGER,
  creado_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  enviado_at      TIMESTAMPTZ,
  PRIMARY KEY (empresa_id, id),
  FOREIGN KEY (empresa_id, chat_id) REFERENCES fb_chats (empresa_id, id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS fb_mensajes_huella ON fb_mensajes (empresa_id, chat_id, huella) WHERE huella IS NOT NULL;
CREATE INDEX IF NOT EXISTS fb_mensajes_chat ON fb_mensajes (empresa_id, chat_id, id);
CREATE INDEX IF NOT EXISTS fb_mensajes_cola ON fb_mensajes (empresa_id, estado) WHERE estado IN ('pendiente', 'enviando');

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['fb_pc', 'fb_chats', 'fb_mensajes'] LOOP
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
GRANT SELECT, INSERT, UPDATE, DELETE ON fb_pc, fb_chats, fb_mensajes TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE fb_chats_id_seq, fb_mensajes_id_seq TO inventory_app;

-- La clave de la PC no dice la empresa (como Pagos ME, migración 076).
CREATE OR REPLACE FUNCTION fb_pc_empresa(p_hash TEXT)
  RETURNS TABLE (empresa_id INTEGER, country TEXT, modulos TEXT[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT e.id, e.country::text, e.modulos::text[] FROM fb_pc v JOIN empresas e ON e.id = v.empresa_id
   WHERE v.token_hash = p_hash $$;
REVOKE ALL ON FUNCTION fb_pc_empresa(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION fb_pc_empresa(TEXT) TO inventory_app;

COMMIT;
