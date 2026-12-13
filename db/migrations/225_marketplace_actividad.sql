-- 225 · Marketplace → Mensajes (13-12-2026): qué está haciendo la PC de Marketplace ahora («Leyendo la bandeja…»,
-- «Abriendo el chat de X (1 de 2)…», «✓ Listo: …»). Lo manda el Asistente 0.2.5 en cada paso y se muestra en la tarjeta
-- de la PC (antes, al tocar «Revisar ahora» no se sabía si la PC lo tomó ni cómo terminó). Solo agrega. Idempotente.
BEGIN;
ALTER TABLE fb_pc ADD COLUMN IF NOT EXISTS actividad TEXT;
ALTER TABLE fb_pc ADD COLUMN IF NOT EXISTS actividad_at TIMESTAMPTZ;
COMMIT;
