-- 238 · [CO] Modo vacaciones: TODAS las de Full siguen activas (22-12-2026, el dueño: casi todas sus Full tienen también stock
-- en su depósito y se le pausaban). Pausar esas es una casilla. Solo agrega (compatible). Venezuela: siempre false. Idempotente.
ALTER TABLE ml_vacaciones ADD COLUMN IF NOT EXISTS pausar_deposito BOOLEAN NOT NULL DEFAULT FALSE;  -- eligió pausar las de Full con stock en su depósito
