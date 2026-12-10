-- 220 · Resumen por correo (10-12-2026, el dueño: «un cierre los sábados de cómo va el negocio, que llegue solo»;
-- después: «semanal, y quien quiera mensual», y sugerencias de mejora una vez al mes sin ser invasivos).
-- users.resumen_frecuencia: NULL = semanal (el predeterminado) · 'mensual' (primer sábado del mes, el mes anterior) · 'no'.
--   Aparte de correo_novedades (mig. 219): se puede querer el resumen y no las novedades, o al revés.
-- correos_enviados.sugerencia: qué sugerencia llevó ese resumen (para no repetirla: 2 veces sin hacerle caso = 6 meses
--   de pausa) y para contar en Plataforma cuántas se mandaron.
-- Los envíos van con tipo 'resumen' (clave u<persona>:e<empresa>:<s|m>:<sábado>). Solo agrega. Idempotente.
ALTER TABLE users ADD COLUMN IF NOT EXISTS resumen_frecuencia TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_resumen_frecuencia_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_resumen_frecuencia_check CHECK (resumen_frecuencia IN ('semanal', 'mensual', 'no'));
  END IF;
END $$;
ALTER TABLE correos_enviados ADD COLUMN IF NOT EXISTS sugerencia TEXT;
CREATE INDEX IF NOT EXISTS correos_enviados_sugerencia_idx ON correos_enviados (user_id, sugerencia) WHERE sugerencia IS NOT NULL;
