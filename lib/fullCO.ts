// Publicaciones en FULL (09-12-2026, mig. 218) — SOLO cuentas de Colombia (cualquier site que no sea MLV).
// En Full el stock es lo que hay en la bodega de MercadoLibre y solo cambia al mandar mercancía a Full: ML rechaza
// cambiarlo por la API ("Cannot update item"). Antes el sistema lo intentaba y mostraba ese error en inglés.
// Ahora: la revisión de Stock marca las que están en Full (ml_stock_alertas.en_full) y, antes de mandar un cambio de
// stock, se pregunta a ML si está en Full para no intentarlo y explicar por qué.
// Venezuela NO pasa por aquí: toda función sale de inmediato si la cuenta es MLV (allá no existe Full).
import type { Pool } from 'pg'
import { mlFetch, leerItems } from '@/lib/ml'

export const MENSAJE_FULL = 'Está en Full: el stock lo maneja MercadoLibre y cambia cuando envías mercancía a Full. No se puede cambiar desde aquí.'

/** true solo para cuentas que no son de Venezuela (MLV). Sin site guardado = se trata como Venezuela (no se toca). */
export async function cuentaConFull(db: Pool, conexionId: number): Promise<boolean> {
  const { rows: [c] } = await db.query(`SELECT site_id FROM ml_conexiones WHERE id = $1`, [conexionId])
  return !!c?.site_id && c.site_id !== 'MLV'
}

/** ¿Esta publicación está en Full ahora? Solo pregunta a ML en cuentas de Colombia; en Venezuela siempre false.
 *  Si ML no responde, false: se intenta el cambio como siempre y, si falla, se ve el error de ML. */
export async function publicacionEnFull(db: Pool, conexionId: number, item: string): Promise<boolean> {
  if (!await cuentaConFull(db, conexionId)) return false
  try {
    const it = await mlFetch<{ shipping?: { logistic_type?: string } }>(db, conexionId, `/items/${encodeURIComponent(item)}?attributes=shipping`)
    return it.shipping?.logistic_type === 'fulfillment'
  } catch (e) {
    console.error('[full co] no se pudo leer', item, e instanceof Error ? e.message : e)
    return false
  }
}

/** Al final de la revisión de Stock de una cuenta de Colombia: marca cuáles están en Full (una lectura más, solo del
 *  envío, de a 20). En Venezuela no hace nada. Lo que no se pudo leer se queda como estaba. */
export async function marcarFullCuenta(db: Pool, conexionId: number) {
  if (!await cuentaConFull(db, conexionId)) return
  const { rows } = await db.query(`SELECT DISTINCT item_id FROM ml_stock_alertas WHERE conexion_id = $1`, [conexionId])
  const ids = rows.map(r => String(r.item_id))
  if (!ids.length) return
  const leidos = await leerItems<{ id: string; shipping?: { logistic_type?: string } }>(db, conexionId, ids, 'id,shipping')
  const ok = leidos.filter(x => x.code === 200 && x.body)
  const full = ok.filter(x => x.body!.shipping?.logistic_type === 'fulfillment').map(x => x.id)
  await db.query(
    `UPDATE ml_stock_alertas SET en_full = (item_id = ANY($3::text[]))
     WHERE conexion_id = $1 AND item_id = ANY($2::text[])`, [conexionId, ok.map(x => x.id), full])
  if (ok.length < ids.length) console.error('[full co] sin leer', conexionId, ids.length - ok.length)
}
