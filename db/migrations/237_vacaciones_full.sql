-- 237 · [CO] Modo vacaciones: las publicaciones en Full siguen activas (22-12-2026, el dueño: las despacha MercadoLibre).
-- Solo agrega columnas (compatible con la versión anterior). Venezuela: siempre 0 / false. Idempotente.
ALTER TABLE ml_vacaciones ADD COLUMN IF NOT EXISTS full_activas INTEGER NOT NULL DEFAULT 0;      -- cuántas de Full quedaron activas
ALTER TABLE ml_vacaciones ADD COLUMN IF NOT EXISTS pausar_full  BOOLEAN NOT NULL DEFAULT FALSE;  -- eligió pausar también las de Full
