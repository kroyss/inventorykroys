-- 234 · Créditos de IA incluidos en el plan (22-12-2026, decisión del dueño).
-- Cada pago de plan trae la cuota de su plan y escalón (lib/planes.ts CUOTAS_IA); el trimestral, los 3 meses juntos.
-- Vence al terminar el período pagado. Lo comprado, lo regalado y lo que cada cliente ya tenía NO vence (vence NULL).
-- Reemplaza el regalo único del primer plan (motivo 'plan', que ya no se da; las filas que existen quedan igual).
--   · ia_creditos.vence: último día en que sirve la entrega (inclusive, hora de Caracas). NULL = no vence.
--   · motivo 'cuota': los créditos del plan. Una sola entrega por pago y empresa (índice único).
-- Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;
ALTER TABLE ia_creditos ADD COLUMN IF NOT EXISTS vence DATE;
ALTER TABLE ia_creditos DROP CONSTRAINT IF EXISTS ia_creditos_motivo_check;
ALTER TABLE ia_creditos ADD CONSTRAINT ia_creditos_motivo_check
  CHECK (motivo IN ('prueba', 'plan', 'recarga', 'regalo', 'transicion', 'prueba_autom', 'cuota'));
ALTER TABLE ia_creditos DROP CONSTRAINT IF EXISTS ia_creditos_cuota_vence_check;
ALTER TABLE ia_creditos ADD CONSTRAINT ia_creditos_cuota_vence_check CHECK (motivo <> 'cuota' OR vence IS NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS uq_ia_creditos_cuota ON ia_creditos (empresa_id, pago_id) WHERE motivo = 'cuota';
COMMIT;
