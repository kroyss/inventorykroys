-- 241 · [Ambos] WhatsApp en Redes: historial, contactos y avisos de Meta (29-12-2026, el dueño: «Sí, primera parte»).
-- Con un número de la app WhatsApp Business del celular (coexistencia), Meta deja pedir UNA vez y solo en las primeras
-- 24 h los contactos y hasta 180 días de chats; llegan por el mismo webhook (campos smb_app_state_sync e history).
-- También se guarda si Meta desconectó o limitó la cuenta (account_update) y el último aviso de una plantilla.
-- Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;

ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS contactos_pedido_at  TIMESTAMPTZ;
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS historial_pedido_at  TIMESTAMPTZ;
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS historial_estado     TEXT;                       -- NULL = no se pidió · pedido · trayendo · listo · no_compartido · error
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS historial_progreso   INTEGER NOT NULL DEFAULT 0; -- 0–100, lo dice Meta
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS historial_mensajes   INTEGER NOT NULL DEFAULT 0; -- guardados aquí
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS historial_error      TEXT;
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS sync_refs            TEXT;                       -- request_id de Meta (los pide su soporte)
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS estado               TEXT NOT NULL DEFAULT 'ok'; -- ok · limitado · desconectado
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS estado_detalle       TEXT;
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS estado_at            TIMESTAMPTZ;
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS token_vence_at       TIMESTAMPTZ;                -- NULL = no vence
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS plantilla_aviso      TEXT;
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS plantilla_aviso_at   TIMESTAMPTZ;
ALTER TABLE wa_numeros DROP CONSTRAINT IF EXISTS wa_numeros_estado_check;
ALTER TABLE wa_numeros ADD CONSTRAINT wa_numeros_estado_check CHECK (estado IN ('ok', 'limitado', 'desconectado'));
ALTER TABLE wa_numeros DROP CONSTRAINT IF EXISTS wa_numeros_historial_check;
ALTER TABLE wa_numeros ADD CONSTRAINT wa_numeros_historial_check
  CHECK (historial_estado IS NULL OR historial_estado IN ('pedido', 'trayendo', 'listo', 'no_compartido', 'error'));

-- Los contactos del celular: solo para ponerle nombre a los chats. Se borran al desconectar el número.
CREATE TABLE IF NOT EXISTS wa_contactos (
  empresa_id       INTEGER NOT NULL DEFAULT NULLIF(current_setting('app.empresa_id', true), '')::int REFERENCES empresas(id),
  phone_number_id  TEXT    NOT NULL,
  contacto_id      TEXT    NOT NULL,   -- teléfono en dígitos o, si no lo muestra, el id de usuario de Meta
  nombre           TEXT    NOT NULL,
  actualizado_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (empresa_id, phone_number_id, contacto_id)
);
ALTER TABLE wa_contactos ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_contactos FORCE ROW LEVEL SECURITY;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policy p JOIN pg_class c ON c.oid = p.polrelid
                 WHERE c.relname = 'wa_contactos' AND p.polname = 'empresa_aislada') THEN
    CREATE POLICY empresa_aislada ON wa_contactos
      USING (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int)
      WITH CHECK (empresa_id = NULLIF(current_setting('app.empresa_id', true), '')::int);
  END IF;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON wa_contactos TO inventory_app;

-- Los avisos de la cuenta y de las plantillas llegan por la cuenta (WABA), no por el número.
CREATE OR REPLACE FUNCTION wa_empresas_waba(p_waba TEXT)
  RETURNS TABLE (empresa_id INTEGER, country TEXT, modulos TEXT[])
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS
$$ SELECT DISTINCT e.id, e.country::text, e.modulos::text[] FROM wa_numeros w JOIN empresas e ON e.id = w.empresa_id
   WHERE w.waba_id = p_waba $$;
REVOKE ALL ON FUNCTION wa_empresas_waba(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION wa_empresas_waba(TEXT) TO inventory_app;

COMMIT;
