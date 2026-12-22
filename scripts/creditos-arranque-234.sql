-- Arranque de los créditos del plan (22-12-2026): a cada cliente con plan vigente, la cuota COMPLETA de su plan como si lo
-- hubiera contratado con las reglas nuevas (trimestral = 3 meses). Se corre UNA vez, después de subir la versión nueva.
-- Repetirlo no duplica: una cuota por pago (uq_ia_creditos_cuota) y se salta a quien ya tiene una vigente.
-- Montos = CUOTAS_IA de lib/planes.ts (scripts/sim-creditos.ts verifica que coincidan). No toca cuentas internas.
INSERT INTO ia_creditos (empresa_id, motivo, creditos, vence, pago_id, nota)
SELECT e.id, 'cuota',
       (CASE o.plan WHEN 'esencial'         THEN ARRAY[100, 200, 300, 500]
                    WHEN 'automatizaciones' THEN ARRAY[500, 1000, 1500, 2500]
                    WHEN 'completo'         THEN ARRAY[1000, 2000, 3000, 5000] END)[o.escalon + 1]
         * CASE WHEN o.ciclo = 'trimestral' THEN 3 ELSE 1 END,
       o.plan_hasta, p.id, 'Arranque de los créditos del plan (22-12)'
FROM organizaciones o
JOIN LATERAL (SELECT id FROM empresas WHERE organizacion_id = o.id ORDER BY id LIMIT 1) e ON TRUE
JOIN LATERAL (SELECT id FROM organizacion_pagos WHERE organizacion_id = o.id AND tipo = 'plan' ORDER BY fecha DESC, id DESC LIMIT 1) p ON TRUE
WHERE o.estado = 'activo' AND NOT o.interna AND o.plan IS NOT NULL AND o.escalon IS NOT NULL
  AND o.plan_hasta >= (NOW() AT TIME ZONE 'America/Caracas')::date
  AND NOT EXISTS (SELECT 1 FROM ia_creditos c WHERE c.empresa_id = e.id AND c.motivo = 'cuota' AND c.vence >= (NOW() AT TIME ZONE 'America/Caracas')::date)
ON CONFLICT DO NOTHING
RETURNING empresa_id, creditos, vence;
