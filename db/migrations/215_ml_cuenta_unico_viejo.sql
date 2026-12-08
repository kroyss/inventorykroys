-- 215 · Segunda parte de la 214 (08-12-2026): se borra el único GLOBAL viejo por ml_user_id. Correr DESPUÉS de que el
-- código nuevo (ON CONFLICT (empresa_id, ml_user_id)) esté en las dos copias. Quedan uq_ml_conexiones_empresa_user y
-- uq_ml_conexiones_user_activa (una sola activa por cuenta). Idempotente.
DROP INDEX IF EXISTS uq_ml_conexiones_user;
