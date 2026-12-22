// Publicaciones en FULL (09-12-2026, mig. 218) — SOLO cuentas de Colombia (cualquier site que no sea MLV).
// En Full el stock es lo que hay en la bodega de MercadoLibre y solo cambia al mandar mercancía a Full: ML rechaza
// cambiarlo por la API ("Cannot update item"). Antes el sistema lo intentaba y mostraba ese error en inglés.
// Ahora: la revisión de Stock marca las que están en Full (ml_stock_alertas.en_full) y, antes de mandar un cambio de
// stock, se pregunta a ML si está en Full para no intentarlo y explicar por qué.
// Venezuela NO pasa por aquí: toda función sale de inmediato si la cuenta es MLV (allá no existe Full).
import type { Pool } from 'pg'
import { mlFetch, leerItems, ErrorML } from '@/lib/ml'
import { leerDeposito, unidades } from '@/lib/depositoFull'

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

export const MENSAJE_SOLO_FULL = 'Está solo en Full (sin stock en tu depósito): el stock lo maneja MercadoLibre y cambia cuando envías mercancía a Full.'

type Ubicacion = { type: string; store_id?: string; network_node_id?: string; quantity?: number }

/** 12-12 (el dueño: «en CO algunas no nos deja reponer Full pero sí el stock de depósito»): con stock distribuido una
 *  publicación en Full puede tener TAMBIÉN stock en el depósito del vendedor. El de Full (meli_facility) no se toca; el del
 *  depósito sí, pero no con available_quantity (ML responde «Cannot update item»): va por
 *  PUT /user-products/{id}/stock/type/seller_warehouse (o selling_address en Full + Flex) con el x-version de la lectura.
 *  Solo se llama para publicaciones en Full (cuentas de Colombia). Devuelve ok o el motivo en español. */
export async function ponerStockDeposito(db: Pool, conexionId: number, item: string, variante: string | null, cantidad: number)
  : Promise<{ ok: true } | { ok: false; error: string }> {
  // 22-12 Modo vacaciones con el depósito en 0 (mig 239): mientras dure no se sube, aquí pasan todas las pantallas.
  if (cantidad > 0) {
    const { rows: [v] } = await db.query(`SELECT cuenta FROM ml_vacaciones WHERE conexion_id = $1 AND estado = 'activa' AND deposito_cero`, [conexionId])
    if (v) return { ok: false, error: `La cuenta ${v.cuenta} está en modo vacaciones con tu depósito en 0: se repone solo cuando vuelvas` }
  }
  const conVariante = !!variante && variante !== '0'
  const it = await mlFetch<{ user_product_id?: string; variations?: { id: number | string; user_product_id?: string }[] }>(
    db, conexionId, `/items/${encodeURIComponent(item)}?attributes=user_product_id,variations`)
  const up = conVariante ? it.variations?.find(v => String(v.id) === variante)?.user_product_id : it.user_product_id
  if (!up) return { ok: false, error: MENSAJE_FULL }
  let version = ''
  let ubic: Ubicacion[] = []
  try {
    const st = await mlFetch<{ locations?: Ubicacion[] }>(db, conexionId, `/user-products/${encodeURIComponent(up)}/stock`,
      { encabezados: h => { version = h.get('x-version') ?? '' } })
    ubic = st.locations ?? []
  } catch (e) {
    console.error('[full co] stock distribuido sin leer', item, e instanceof Error ? e.message : e)
    return { ok: false, error: MENSAJE_FULL }
  }
  const depositos = ubic.filter(u => u.type === 'seller_warehouse')
  const direccion = ubic.find(u => u.type === 'selling_address')
  const headers = version ? { 'x-version': version } : undefined
  try {
    if (depositos.length === 1) {
      const d = depositos[0]
      await mlFetch(db, conexionId, `/user-products/${encodeURIComponent(up)}/stock/type/seller_warehouse`, {
        method: 'PUT', headers, body: { locations: [{ store_id: d.store_id, network_node_id: d.network_node_id, quantity: cantidad }] } })
      return { ok: true }
    }
    if (depositos.length > 1) return { ok: false, error: 'Tiene stock en varios depósitos: cámbialo en MercadoLibre (aquí no sabemos en cuál).' }
    if (direccion) {
      await mlFetch(db, conexionId, `/user-products/${encodeURIComponent(up)}/stock/type/selling_address`, {
        method: 'PUT', headers, body: { quantity: cantidad } })
      return { ok: true }
    }
    return { ok: false, error: MENSAJE_SOLO_FULL }
  } catch (e) {
    console.error('[full co] stock depósito', item, e instanceof Error ? e.message : e)
    return { ok: false, error: `MercadoLibre no dejó cambiar el stock de tu depósito (${e instanceof Error ? e.message : 'error'})` }
  }
}

export interface DepositoFull { up: string; titulo: string; cantidad: number; enFull: number }
export interface ReparteFull { full: string[]; conDeposito: string[]; pausar: string[]; sinLeer: string[]; depositos: DepositoFull[] }

/** 22-12 [CO] Modo vacaciones: cuáles están en Full (las despacha ML: siguen activas) y cuáles despacha el vendedor (pausar).
 *  conDeposito = las de Full con stock TAMBIÉN en su depósito (le puede caer una venta a él): siguen activas salvo que pida
 *  pausarlas; solo se separan con mirarDeposito (una lectura más por publicación), si no van en full. Lo que ML no dejó leer
 *  va en sinLeer: no se adivina. depositos = el stock propio de las conDeposito, por user_product (para ponerlo en 0). En Venezuela todas a pausar, sin preguntar nada a ML. */
export async function repartirFull(db: Pool, conexionId: number, ids: string[], mirarDeposito: boolean): Promise<ReparteFull> {
  const r: ReparteFull = { full: [], conDeposito: [], pausar: [], sinLeer: [], depositos: [] }
  if (!await cuentaConFull(db, conexionId)) return { ...r, pausar: ids }
  const tieneDeposito = async (it: { title?: string; user_product_id?: string; variations?: { user_product_id?: string }[] }) => {
    const ups = [...new Set([it.user_product_id, ...(it.variations ?? []).map(v => v.user_product_id)].filter((u): u is string => !!u))]
    const suyos: DepositoFull[] = []
    for (const up of ups) {
      try {
        const { propias, full } = await leerDeposito(db, conexionId, up)
        if (unidades(propias) > 0) suyos.push({ up, titulo: it.title ?? up, cantidad: unidades(propias), enFull: full })
      } catch (e) { if (!(e instanceof ErrorML) || e.status !== 404) throw e }   // 404 = sin stock distribuido: solo Full
    }
    for (const d of suyos) if (!r.depositos.some(x => x.up === d.up)) r.depositos.push(d)   // dos publicaciones pueden compartirlo
    return suyos.length > 0
  }
  const mirar = async (id: string) => {
    try {
      const it = await mlFetch<{ title?: string; shipping?: { logistic_type?: string }; user_product_id?: string; variations?: { user_product_id?: string }[] }>(
        db, conexionId, `/items/${encodeURIComponent(id)}?attributes=title,shipping,user_product_id,variations`)
      if (it.shipping?.logistic_type !== 'fulfillment') r.pausar.push(id)
      else if (mirarDeposito && await tieneDeposito(it)) r.conDeposito.push(id)
      else r.full.push(id)
    } catch (e) {
      console.error('[full co] vacaciones, sin leer', id, e instanceof Error ? e.message : e)
      r.sinLeer.push(id)
    }
  }
  const cola = [...ids]
  await Promise.all(Array.from({ length: 5 }, async () => { for (let id = cola.shift(); id; id = cola.shift()) await mirar(id) }))
  return r
}
