import { NextResponse } from 'next/server'
import { apiError } from '@/lib/apiError'
import { SQL_ES_ENTREGA } from '@/lib/entregaPersonal'
import { getSessionDb, unauthorized } from '@/lib/session'
import { despachosForbidden } from '@/lib/despachos'
import { SQL_PENDIENTE } from '@/lib/reportador'

/** GET /api/despachos — jornada abierta (con sus lotes), lotes pendientes y jornadas cerradas recientes */
export async function GET() {
  const { session, db } = await getSessionDb()
  if (!session || !db) return unauthorized()
  const denied = despachosForbidden(session)
  if (denied) return denied

  try {
    const [abierta, lotes, pendientes, cerradas, lista] = await Promise.all([
      db.query(
        `SELECT j.id, j.opened_at, u.username AS opened_by
         FROM despacho_jornadas j LEFT JOIN users u ON u.id = j.opened_by
         WHERE j.status = 'ABIERTA'`),
      db.query(
        `SELECT l.id, l.generated_at, l.label_count, l.page_count, u.username AS generated_by,
                (l.page_count = 0 AND l.output_path IS NULL) AS ya_impreso,   -- "Sale hoy" de un apartado de otra jornada (sin PDF nuevo)
                (SELECT COUNT(*)::int FROM despacho_etiquetas x WHERE x.lote_id = l.id AND x.impresa AND x.apartado IS NOT NULL) AS apartados,
                -- 02-12 (QA): la entrega personal ya pagada no la lleva ningún transportista ni va a manifiestos: no es un envío.
                (SELECT COUNT(*)::int FROM despacho_etiquetas x WHERE x.lote_id = l.id AND x.impresa AND x.apartado IS NULL
                   AND ${SQL_ES_ENTREGA('x')}) AS entregas,
                -- 02-12 (el dueño): cuáles y de qué tipo. Una CANCELADA ya impresa es un paquete armado que no se despacha:
                -- antes todas decían «en espera (no sale)».
                (SELECT COALESCE(json_agg(json_build_object('venta', x.venta, 'tipo', x.apartado,
                          'quien', COALESCE(NULLIF(x.destinatario, ''), x.agencia, x.carrier)) ORDER BY x.id), '[]'::json)
                 FROM despacho_etiquetas x WHERE x.lote_id = l.id AND x.impresa AND x.apartado IS NOT NULL) AS apartados_det
         FROM despacho_lotes l
         JOIN despacho_jornadas j ON j.id = l.jornada_id AND j.status = 'ABIERTA'
         LEFT JOIN users u ON u.id = l.generated_by
         WHERE l.status = 'GENERADO'
         ORDER BY l.generated_at`),
      db.query(
        `SELECT l.id, l.created_at, u.username AS created_by, COUNT(e.id)::int AS etiquetas
         FROM despacho_lotes l
         LEFT JOIN users u ON u.id = l.created_by
         LEFT JOIN despacho_etiquetas e ON e.lote_id = l.id
         WHERE l.status = 'PENDIENTE'
         GROUP BY l.id, u.username
         ORDER BY l.created_at`),
      db.query(
        `SELECT j.id, j.opened_at, j.closed_at, j.total_envios, j.bot_csv_at, u.username AS closed_by,
                (j.manifest_path IS NOT NULL) AS tiene_manifiesto,
                (j.manifest_tealca_path IS NOT NULL) AS tiene_manifiesto_tealca,
                -- 29-11 (mig 200): agencias con manifiesto propio («Otra agencia»).
                COALESCE((SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(j.manifest_agencias) k), '{}') AS manifiestos_agencias,
                (SELECT COUNT(*)::int FROM despacho_lotes l WHERE l.jornada_id = j.id AND l.status = 'GENERADO') AS lotes,
                (SELECT COUNT(*)::int FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
                  WHERE l.jornada_id = j.id AND e.impresa AND e.reimpresion) AS reimpresiones,
                r.a_reportar, r.enviados, r.sin_chat, r.con_problema, r.por_csv, r.tealca_sin_guia
         FROM despacho_jornadas j LEFT JOIN users u ON u.id = j.closed_by
         LEFT JOIN LATERAL (
           SELECT
             COUNT(*) FILTER (WHERE (e.carrier = 'ZOOM' OR e.guia_final IS NOT NULL) AND ${SQL_PENDIENTE})::int                      AS a_reportar,
             COUNT(*) FILTER (WHERE e.reporte_estado = 'ENVIADO')::int          AS enviados,
             COUNT(*) FILTER (WHERE e.reporte_estado = 'SIN_CHAT')::int         AS sin_chat,
             COUNT(*) FILTER (WHERE e.reporte_estado IN ('RECHAZADO','ERROR'))::int AS con_problema,
             COUNT(*) FILTER (WHERE e.reporte_estado = 'CSV')::int              AS por_csv,
             COUNT(*) FILTER (WHERE e.carrier IN ('TEALCA', 'AGENCIA') AND NOT ${SQL_ES_ENTREGA('e')} AND e.guia_final IS NULL AND ${SQL_PENDIENTE})::int AS tealca_sin_guia
           FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
           WHERE l.jornada_id = j.id AND l.status = 'GENERADO' AND e.impresa AND NOT e.reimpresion
         ) r ON TRUE
         WHERE j.status = 'CERRADA'
         ORDER BY j.closed_at DESC
         LIMIT 15`),
      // 18-12 (mig. 229): «Pasar lista» de la jornada abierta (mismos paquetes que /api/despachos/lista).
      db.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE e.lista_estado = 'ok')::int AS ok,
                COUNT(*) FILTER (WHERE e.lista_estado = 'falta')::int AS falta
         FROM despacho_etiquetas e
         JOIN despacho_lotes l ON l.id = e.lote_id AND l.status = 'GENERADO'
         JOIN despacho_jornadas j ON j.id = l.jornada_id AND j.status = 'ABIERTA'
         WHERE e.impresa AND e.apartado IS NULL AND NOT e.reimpresion`),
    ])

    const jornada = abierta.rows[0]
      ? {
          ...abierta.rows[0],
          lotes: lotes.rows,
          lista: lista.rows[0] ?? { total: 0, ok: 0, falta: 0 },
          total_envios: lotes.rows.reduce((s, l) => s + (l.label_count ?? 0) - (l.apartados ?? 0) - (l.entregas ?? 0), 0),
        }
      : null

    return NextResponse.json({ jornada, pendientes: pendientes.rows, cerradas: cerradas.rows })
  } catch (err) {
    return apiError(err)
  }
}
