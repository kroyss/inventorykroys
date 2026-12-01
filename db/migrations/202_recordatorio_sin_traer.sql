-- 202 (01-12-2026, el dueño, caso BUYBOOK): recordatorio de pago en un turno SIN «Traer pagos y guías».
-- Sale solo a quien no tiene en el chat el aviso automático de ML con el número de guía (= pagó MercadoEnvíos) y nunca
-- escribió; como máximo 1 por compra así. Este contador lo lleva. Solo agrega (compatible con la versión anterior).
ALTER TABLE ml_recordatorios ADD COLUMN IF NOT EXISTS sin_traer INT NOT NULL DEFAULT 0;
