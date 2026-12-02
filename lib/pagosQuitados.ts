/**
 * Historial de pedidos de otra agencia / entrega personal quitados (mig 207, 02-12-2026, plan ZOOM/TEALCA del dueño).
 * Quitar, Cambió a MercadoEnvíos, Quitar retiro y «No se enviará» en Despachos ya no BORRAN el pago: la fila de me_pagos
 * pasa a me_pagos_quitados (con su comprobante y quién lo verificó) y sale de me_pagos como antes (la venta queda libre
 * para el pedido de MercadoEnvíos). Al volver a mandar la venta por otra agencia, el pago se recupera solo.
 */
import type { Pool } from 'pg'

type Q = Pick<Pool, 'query'>
export type MotivoQuitado = 'quitar' | 'cambio_me' | 'no_se_envia'

/** Pasa al historial los pedidos de otra agencia `ids` (me_pagos.id) y los saca de me_pagos. */
export async function archivarPagos(db: Q, ids: (number | string)[], motivo: MotivoQuitado, userId: number | null) {
  if (!ids.length) return
  await db.query(
    `INSERT INTO me_pagos_quitados (pago_id, venta, carrier, agencia_cobro, agencia_datos, comprobante_path, verificacion,
                                    verificado_por, verificado_at, pago, motivo, quitado_por)
     SELECT p.id, p.venta, p.carrier, p.agencia_cobro, p.agencia_datos, p.comprobante_path, p.verificacion,
            p.verificado_por, p.verificado_at, to_jsonb(p), $2, $3
     FROM me_pagos p WHERE p.id = ANY($1::bigint[]) AND p.origen = 'agencia'`, [ids, motivo, userId])
  await db.query(`DELETE FROM me_pagos WHERE id = ANY($1::bigint[]) AND origen = 'agencia'`, [ids])
}

export interface PagoAnterior {
  id: number; comprobantePath: string | null; verificacion: string; verificadoPor: number | null; verificadoAt: string | null
  quitadoAt: string; quitadoPor: string | null; agencia: string | null
}

/** El último pago quitado de la venta que todavía sirve (con comprobante o ya verificado, sin reusar, de los últimos
 *  30 días): al volver a mandarla por otra agencia se usa ese pago en vez de pedir el comprobante otra vez. */
export async function pagoAnterior(db: Q, ventas: string[]): Promise<PagoAnterior | null> {
  const { rows: [r] } = await db.query(
    `SELECT q.id, q.comprobante_path, q.verificacion, q.verificado_por, q.verificado_at, q.quitado_at, q.carrier,
            COALESCE(NULLIF(u.full_name, ''), u.username) AS por
     FROM me_pagos_quitados q LEFT JOIN users u ON u.id = q.quitado_por
     WHERE q.venta = ANY($1::text[]) AND q.reusado_at IS NULL AND q.quitado_at > NOW() - INTERVAL '30 days'
       AND (q.comprobante_path IS NOT NULL OR q.verificacion = 'valido')
     ORDER BY q.id DESC LIMIT 1`, [ventas])
  if (!r) return null
  return {
    id: Number(r.id), comprobantePath: r.comprobante_path ?? null, verificacion: r.verificacion ?? 'pendiente',
    verificadoPor: r.verificado_por ?? null, verificadoAt: r.verificado_at ? new Date(r.verificado_at).toISOString() : null,
    quitadoAt: new Date(r.quitado_at).toISOString(), quitadoPor: r.por ?? null, agencia: r.carrier ?? null,
  }
}
