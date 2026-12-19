import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { SQL_ES_ENTREGA } from '@/lib/entregaPersonal'
import { getSessionDb, unauthorized } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { SIGUE_EN_ESPERA } from '@/lib/despachosApartados'

/** GET /api/despachos/por-despachar → { jornada, pendiente, espera, total }
 *  19-12 (el dueño: «por despachar son 44, más nada»): el «Por despachar» del Inicio cuenta lo que está metido en
 *  Despachos, no las ventas registradas sin guía (esas se acumulaban: salieron por fuera y nadie las cerró).
 *  jornada = el mismo número que «Jornada abierta · N envío(s)» (GET /api/despachos: etiquetas de los lotes generados,
 *  sin las apartadas ni las entregas personales); espera = el botón «En espera (N)» (GET /api/despachos/apartados). */
export async function GET() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    const { rows: [r] } = await db.query(
      `SELECT
         (SELECT COALESCE(SUM(l.label_count
             - (SELECT COUNT(*) FROM despacho_etiquetas x WHERE x.lote_id = l.id AND x.impresa AND x.apartado IS NOT NULL)
             - (SELECT COUNT(*) FROM despacho_etiquetas x WHERE x.lote_id = l.id AND x.impresa AND x.apartado IS NULL
                  AND ${SQL_ES_ENTREGA('x')})), 0)::int
          FROM despacho_lotes l JOIN despacho_jornadas j ON j.id = l.jornada_id AND j.status = 'ABIERTA'
          WHERE l.status = 'GENERADO') AS jornada,
         -- 19-12 (el dueño: «44 + 5 + los en espera»): lo subido al lote pendiente ya está metido en Despachos aunque
         -- falte generar su PDF. Mismo número que «Lote pendiente · N etiqueta(s)», sin las apartadas (van en espera).
         (SELECT COUNT(*)::int FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
          WHERE l.status = 'PENDIENTE' AND e.apartado IS NULL) AS pendiente,
         (SELECT COUNT(*)::int FROM despacho_etiquetas e
            JOIN despacho_lotes l ON l.id = e.lote_id
            LEFT JOIN despacho_jornadas j ON j.id = l.jornada_id
          WHERE e.apartado = 'espera' AND ${SIGUE_EN_ESPERA}) AS espera`)
    return NextResponse.json({ jornada: r.jornada, pendiente: r.pendiente, espera: r.espera, total: r.jornada + r.pendiente + r.espera })
  } catch (err) {
    return apiError(err)
  }
}
