-- 239 · [CO] Modo vacaciones: en las de Full que también tienen stock en el depósito del vendedor, poner ese depósito en 0 y
-- reponerlo al volver (22-12-2026, el dueño). Van como un renglón más de ml_vacaciones_items: tipo 'deposito', item_id = el
-- user_product de ML, y en ubicaciones cuánto había en cada depósito ANTES de tocarlo (se guarda antes de escribir en ML).
-- Solo agrega (compatible con la versión anterior). Venezuela: nunca se usa. Idempotente.
ALTER TABLE ml_vacaciones       ADD COLUMN IF NOT EXISTS deposito_cero BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE ml_vacaciones_items ADD COLUMN IF NOT EXISTS tipo TEXT NOT NULL DEFAULT 'publicacion';
ALTER TABLE ml_vacaciones_items ADD COLUMN IF NOT EXISTS titulo TEXT;
ALTER TABLE ml_vacaciones_items ADD COLUMN IF NOT EXISTS ubicaciones JSONB;
