-- 240 · [Ambos] Avisos de la cuenta (22-12-2026, el dueño): la tarjeta «por vencer» del Inicio se cierra por hoy y vale en
-- todos los equipos de esa persona. {id del aviso: último día (YYYY-MM-DD) en que está cerrado}. users es global.
-- Solo agrega (compatible con la versión anterior). Idempotente.
ALTER TABLE users ADD COLUMN IF NOT EXISTS avisos_cerrados JSONB NOT NULL DEFAULT '{}'::jsonb;
