-- 242 · [Ambos] Redes: bandeja más cómoda (29-12-2026, el dueño: «altamente intuitivo y funcional… optimizar si es necesario»).
--  · adjuntos: fotos, audios, videos y archivos de cada mensaje, para verlos en Redes (el archivo no se guarda: se le pide a Meta).
--  · entrega: entregado / leído de lo enviado por WhatsApp.
--  · índice de lo que no salió: la lista cuenta «Enviando» y «No salió» sin recorrer todos los mensajes.
-- Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;
ALTER TABLE fb_mensajes ADD COLUMN IF NOT EXISTS adjuntos JSONB;   -- [{tipo, media_id | url, mime, nombre}]
ALTER TABLE fb_mensajes ADD COLUMN IF NOT EXISTS entrega  TEXT;    -- NULL · entregado · leido
ALTER TABLE fb_mensajes DROP CONSTRAINT IF EXISTS fb_mensajes_entrega_check;
ALTER TABLE fb_mensajes ADD CONSTRAINT fb_mensajes_entrega_check CHECK (entrega IS NULL OR entrega IN ('entregado', 'leido'));
CREATE INDEX IF NOT EXISTS fb_mensajes_sin_salir ON fb_mensajes (empresa_id, chat_id) WHERE estado IN ('pendiente', 'enviando', 'fallo');
COMMIT;
