-- 220 · Resumen semanal por correo (10-12-2026, el dueño: «un cierre semanal los sábados de cómo va el negocio»).
-- users.correo_resumen: NULL = no eligió (lo recibe) · FALSE = lo apagó (Mi cuenta o el enlace del pie del correo).
-- Aparte de correo_novedades (mig. 219): se puede querer el resumen y no las novedades, o al revés.
-- Los envíos van a correos_enviados con tipo 'resumen' (clave u<persona>:e<empresa>:<sábado>): uno por semana.
-- Solo agrega (compatible con la versión anterior). Idempotente.
ALTER TABLE users ADD COLUMN IF NOT EXISTS correo_resumen BOOLEAN;
