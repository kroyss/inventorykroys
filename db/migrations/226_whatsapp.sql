-- 226 · WhatsApp en Redes (14-12-2026, el dueño: «implementa WhatsApp» para pedir todo junto en la revisión de Meta).
-- Vía OFICIAL: WhatsApp Cloud API como Tech Provider. La empresa conecta su número con el registro integrado de Meta
-- (Embedded Signup): un número nuevo, o el de la app WhatsApp Business del celular (coexistencia: sigue funcionando
-- en el celular y los mensajes llegan también aquí). Meta entrega cada mensaje al mismo webhook (/api/meta/webhook,
-- objeto whatsapp_business_account) y las respuestas salen por la Cloud API. Mismos chats que Instagram y Messenger
-- (fb_chats / fb_mensajes) con canal = 'whatsapp'.
-- Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;

-- El canal admite 'whatsapp' (se reemplaza la restricción por una más amplia).
ALTER TABLE fb_chats DROP CONSTRAINT IF EXISTS fb_chats_canal_check;
ALTER TABLE fb_chats ADD CONSTRAINT fb_chats_canal_check CHECK (canal IN ('marketplace', 'messenger', 'instagram', 'whatsapp'));

-- Los números de WhatsApp conectados de cada empresa.
CREATE TABLE IF NOT EXISTS wa_numeros (
  id               SERIAL,
  empresa_id       INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  waba_id          TEXT    NOT NULL,                -- la cuenta de WhatsApp Business (WABA)
  phone_number_id  TEXT    NOT NULL,                -- el id del número en la Cloud API (se responde por él)
  numero           TEXT,                            -- como se ve: +58 412-…
  nombre           TEXT,                            -- nombre verificado del negocio en WhatsApp
  token            TEXT    NOT NULL,                -- cifrado (lib/ml.ts cifrar): token del negocio que da el registro
  coexistencia     BOOLEAN NOT NULL DEFAULT FALSE,  -- el número sigue en la app WhatsApp Business del celular
  pin              TEXT,                            -- cifrado: PIN de verificación en dos pasos (solo números nuevos)
  conectado_por    INTEGER,
  conectado_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ultimo_evento_at TIMESTAMPTZ,                     -- último mensaje que entregó Meta
  PRIMARY KEY (empresa_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS wa_numeros_phone ON wa_numeros (phone_number_id);
CREATE INDEX IF NOT EXISTS wa_numeros_empresa ON wa_numeros (empresa_id);

ALTER TABLE wa_numeros ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_numeros FORCE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'wa_numeros' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON wa_numeros
      USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON wa_numeros TO inventory_app;
GRANT USAGE, SELECT ON SEQUENCE wa_numeros_id_seq TO inventory_app;

-- El webhook llega sin sesión: la empresa sale del id del número (como meta_empresa, mig. 224).
CREATE OR REPLACE FUNCTION wa_empresa(p_phone TEXT)
  RETURNS TABLE (empresa_id INTEGER, country TEXT, modulos TEXT[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT e.id, e.country::text, e.modulos::text[] FROM wa_numeros w JOIN empresas e ON e.id = w.empresa_id
   WHERE w.phone_number_id = p_phone $$;
REVOKE ALL ON FUNCTION wa_empresa(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wa_empresa(TEXT) TO inventory_app;

-- ¿Este número ya está conectado en OTRA empresa? (con RLS no se ve; para avisar en vez de fallar mudo)
CREATE OR REPLACE FUNCTION wa_numero_tomado(p_phone TEXT, p_empresa INTEGER)
  RETURNS BOOLEAN
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT EXISTS (SELECT 1 FROM wa_numeros WHERE phone_number_id = p_phone AND empresa_id <> p_empresa) $$;
REVOKE ALL ON FUNCTION wa_numero_tomado(TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wa_numero_tomado(TEXT, INTEGER) TO inventory_app;

COMMIT;
