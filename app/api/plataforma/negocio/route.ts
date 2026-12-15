import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { soloDueno } from '@/lib/plataforma'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'

// GET /api/plataforma/negocio (28-11, el dueño, Fase 3): los números para decidir, mes en curso contra el mes anterior
// (meses calendario, hora de Caracas). Sin filtros a propósito: pocas cifras que se lean de un vistazo.
// Fuera siempre: tu organización y las internas. Las que entraron por el Radar (origen 'radar') no cuentan en el embudo
// de la prueba de 15 días: son otro producto.
//   · Embudo del mes: personas que vieron /registro → cuentas nuevas → de esas, conectaron MercadoLibre →
//     primeros pagos del mes (cuentas que pasaron de prueba a pagar, evento 'activa').
//   · Dinero: cobrado en el mes (organizacion_pagos) y, hoy, cuánto entra al mes con los planes vigentes.
//   · Se quedan / se van: renovaron (evento 'renovada', o 'activa' de quien ya había pagado antes: volvió tras la pausa),
//     se fueron por plan vencido sin pagar (pausada por 'plan' y no volvió a pagar después) y
//     pruebas que terminaron en el mes sin pagar (siguen en 'prueba' con la fecha ya pasada).
//   · IA: lo pagado a Anthropic en el mes por el uso de las cuentas (ia_gasto_para + ia_gasto), aparte tus pruebas.
const TZ = `'America/Caracas'`
export async function GET() {
  const { error } = await soloDueno()
  if (error) return error
  try {
    const db = dbGlobal()
    const [{ rows: meses }, { rows: [hoy] }] = await Promise.all([
      db.query(`
        WITH r AS (
          SELECT k, desde, desde + INTERVAL '1 month' AS hasta FROM (
            SELECT k, date_trunc('month', NOW() AT TIME ZONE ${TZ}) - make_interval(months => k) AS desde FROM (VALUES (0), (1)) x(k)) m),
        o AS (SELECT * FROM organizaciones WHERE id <> $1 AND NOT interna),
        ev AS (SELECT v.organizacion_id, v.tipo, v.detalle, v.fecha AS ts, (v.fecha AT TIME ZONE ${TZ}) AS f,
                 -- Ya había pagado un plan antes de este evento (15-12): un 'activa' así es volver tras una pausa = renovó.
                 EXISTS (SELECT 1 FROM organizacion_pagos p WHERE p.organizacion_id = v.organizacion_id AND p.tipo IN ('plan', 'upgrade')
                           AND p.fecha < v.fecha - INTERVAL '1 minute') AS pago_antes,
                 -- Volvió a pagar después de la pausa (15-12): no se fue.
                 EXISTS (SELECT 1 FROM organizacion_eventos w WHERE w.organizacion_id = v.organizacion_id AND w.tipo IN ('activa', 'renovada')
                           AND w.fecha > v.fecha) AS volvio
               FROM organizacion_eventos v JOIN o ON o.id = v.organizacion_id),
        ia AS (SELECT dia, tipo, costo FROM ia_gasto_para UNION ALL SELECT dia, tipo, costo FROM ia_gasto)
        SELECT r.k,
          (SELECT COUNT(DISTINCT visitante) FROM registro_visitas v WHERE v.evento = 'vista'
             AND (v.creada_at AT TIME ZONE ${TZ}) >= r.desde AND (v.creada_at AT TIME ZONE ${TZ}) < r.hasta)::int AS visitantes,
          (SELECT COUNT(*) FROM o WHERE COALESCE(o.origen, '') <> 'radar'
             AND (o.created_at AT TIME ZONE ${TZ}) >= r.desde AND (o.created_at AT TIME ZONE ${TZ}) < r.hasta)::int AS cuentas,
          (SELECT COUNT(*) FROM o WHERE COALESCE(o.origen, '') <> 'radar'
             AND (o.created_at AT TIME ZONE ${TZ}) >= r.desde AND (o.created_at AT TIME ZONE ${TZ}) < r.hasta
             AND EXISTS (SELECT 1 FROM empresas e JOIN ml_conexiones c ON c.empresa_id = e.id WHERE e.organizacion_id = o.id))::int AS con_ml,
          (SELECT COUNT(DISTINCT organizacion_id) FROM ev WHERE tipo = 'activa' AND NOT pago_antes AND f >= r.desde AND f < r.hasta)::int AS pasaron_a_pagar,
          (SELECT COUNT(DISTINCT organizacion_id) FROM ev WHERE (tipo = 'renovada' OR (tipo = 'activa' AND pago_antes)) AND f >= r.desde AND f < r.hasta)::int AS renovaron,
          (SELECT COUNT(DISTINCT organizacion_id) FROM ev WHERE tipo = 'pausada' AND detalle = 'plan' AND NOT volvio AND f >= r.desde AND f < r.hasta)::int AS se_fueron,
          (SELECT COUNT(*) FROM o WHERE o.estado = 'prueba' AND COALESCE(o.origen, '') <> 'radar' AND o.prueba_hasta IS NOT NULL
             AND o.prueba_hasta >= r.desde::date AND o.prueba_hasta < LEAST(r.hasta, (NOW() AT TIME ZONE ${TZ}))::date)::int AS pruebas_sin_pagar,
          (SELECT COALESCE(SUM(p.monto), 0) FROM organizacion_pagos p JOIN o ON o.id = p.organizacion_id
             WHERE (p.fecha AT TIME ZONE ${TZ}) >= r.desde AND (p.fecha AT TIME ZONE ${TZ}) < r.hasta)::float AS cobrado,
          (SELECT COALESCE(SUM(costo), 0) FROM ia WHERE tipo <> 'interna' AND dia >= r.desde::date AND dia < r.hasta::date)::float AS ia_cuentas,
          (SELECT COALESCE(SUM(costo), 0) FROM ia WHERE tipo = 'interna' AND dia >= r.desde::date AND dia < r.hasta::date)::float AS ia_internas
        FROM r ORDER BY r.k`, [ORGANIZACION_PLATAFORMA]),
      // Hoy: cuántos pagan y cuánto entra al mes con sus planes (el último pago del plan, el trimestral dividido en 3), y
      // lo pagado hoy a Anthropic (todo; la línea de IA de Plataforma → Hoy, 28-11).
      db.query(`
        SELECT COUNT(*)::int AS pagando,
               COALESCE(SUM(ultimo / CASE WHEN o.ciclo = 'trimestral' THEN 3 ELSE 1 END), 0)::float AS al_mes,
               -- Falta cobrar este mes (15-12, el dueño): planes que vencen antes de fin de mes y todavía no pagaron en
               -- el mes; se cuenta lo que pagarían al renovar (su último pago, el trimestral entero).
               COUNT(*) FILTER (WHERE vence_mes AND NOT pago_mes)::int AS falta_n,
               COALESCE(SUM(ultimo) FILTER (WHERE vence_mes AND NOT pago_mes), 0)::float AS falta_cobrar,
               (SELECT COALESCE(SUM(costo), 0) FROM (SELECT dia, costo FROM ia_gasto_para UNION ALL SELECT dia, costo FROM ia_gasto) g
                 WHERE g.dia = (NOW() AT TIME ZONE ${TZ})::date)::float AS ia_hoy
        FROM organizaciones o
        CROSS JOIN LATERAL (SELECT COALESCE((SELECT p.monto FROM organizacion_pagos p WHERE p.organizacion_id = o.id AND p.tipo IN ('plan', 'upgrade')
                                              ORDER BY p.fecha DESC LIMIT 1), 0) AS ultimo,
                                   o.plan_hasta IS NOT NULL
                                     AND o.plan_hasta < (date_trunc('month', NOW() AT TIME ZONE ${TZ}) + INTERVAL '1 month')::date AS vence_mes,
                                   EXISTS (SELECT 1 FROM organizacion_pagos p WHERE p.organizacion_id = o.id AND p.tipo IN ('plan', 'upgrade')
                                             AND (p.fecha AT TIME ZONE ${TZ}) >= date_trunc('month', NOW() AT TIME ZONE ${TZ})) AS pago_mes) u
        WHERE o.id <> $1 AND NOT o.interna AND o.estado = 'activo'`, [ORGANIZACION_PLATAFORMA]),
    ])
    return NextResponse.json({ mes: meses.find(m => m.k === 0), anterior: meses.find(m => m.k === 1), hoy },
      { headers: { 'Cache-Control': 'no-store' } })
  } catch (err) {
    return apiError(err)
  }
}
