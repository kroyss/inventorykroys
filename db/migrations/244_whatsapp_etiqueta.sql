-- 244 · [Ambos] Redes: nombre opcional para cada número de WhatsApp (30-12-2026, el dueño: «personalizar y saber de qué
-- teléfono están saliendo o recibiendo los mensajes»). NULL = se muestra el teléfono. Lo pone el usuario; `nombre` sigue
-- siendo el que verificó Meta. Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;
ALTER TABLE wa_numeros ADD COLUMN IF NOT EXISTS etiqueta TEXT;
ALTER TABLE wa_numeros DROP CONSTRAINT IF EXISTS wa_numeros_etiqueta_check;
ALTER TABLE wa_numeros ADD CONSTRAINT wa_numeros_etiqueta_check CHECK (etiqueta IS NULL OR char_length(etiqueta) BETWEEN 1 AND 30);
COMMIT;
