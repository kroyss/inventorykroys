-- 223 · Marketplace → Mensajes (10-12-2026): un chat se da por leído solo cuando sus mensajes llegaron al sistema.
-- Antes la última línea de la bandeja se anotaba al leer la bandeja aunque el chat no se pudiera abrir (pestaña en
-- segundo plano): quedaba olvidado. Ahora se abren los que tienen resumen ≠ resumen_leido (se reintentan solos) y se
-- cuenta cuántas veces seguidas falló cada uno (se muestra en la tarjeta de la PC). Solo agrega. Idempotente.
BEGIN;
ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS resumen_leido TEXT;
ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS orden INTEGER;            -- posición en la bandeja (0 = arriba)
ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS fallos_lectura INTEGER NOT NULL DEFAULT 0;
ALTER TABLE fb_chats ADD COLUMN IF NOT EXISTS error_lectura TEXT;
-- Los que ya tienen mensajes se dan por leídos con su resumen actual; los demás quedan para leer.
UPDATE fb_chats c SET resumen_leido = c.resumen
WHERE c.resumen_leido IS NULL AND EXISTS (SELECT 1 FROM fb_mensajes m WHERE m.chat_id = c.id AND m.estado = 'recibido');
COMMIT;
