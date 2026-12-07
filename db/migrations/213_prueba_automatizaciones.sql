-- 213 · Prueba de Automatizaciones para las cuentas en Esencial (07-12-2026, el dueño).
-- Cuando a una cuenta en Esencial le sale el aviso de que su plan vence (5 días antes), se le ofrece probar
-- Automatizaciones gratis hasta ese vencimiento. Se ofrece SIEMPRE que esté en Esencial (cada mes, aunque ya la haya
-- usado: si hay novedades, que las pruebe y se pase). Trae 100 créditos de IA que NO se acumulan: si no contrata,
-- lo que quede de esos 100 se quita al terminar (lib/pruebaAutomatizaciones.ts).
--   · organizaciones.autom_prueba_hasta: último día con Automatizaciones (= vencimiento del plan al activarla).
--     NULL = sin prueba en curso (el cron la limpia al cerrarla).
--   · ia_creditos.motivo 'prueba_autom': los 100 de la prueba (+100) y lo que se quita al cerrarla (negativo).
-- Solo agrega (compatible con la versión anterior). Idempotente.
BEGIN;
ALTER TABLE organizaciones ADD COLUMN IF NOT EXISTS autom_prueba_hasta DATE;

ALTER TABLE ia_creditos DROP CONSTRAINT IF EXISTS ia_creditos_motivo_check;
ALTER TABLE ia_creditos ADD CONSTRAINT ia_creditos_motivo_check
  CHECK (motivo IN ('prueba', 'plan', 'recarga', 'regalo', 'transicion', 'prueba_autom'));
COMMIT;
