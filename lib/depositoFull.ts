// [CO] Modo vacaciones, depósito en 0 (22-12-2026, el dueño; mig 239). Una publicación en Full puede tener TAMBIÉN stock en el
// depósito del vendedor (stock distribuido por user_product): si queda activa, le puede caer una venta a él. Aquí se guarda
// cuánto había en cada depósito, se pone en 0 y al volver se repone igual. El stock de Full (meli_facility) nunca se toca,
// ni el inventario del sistema. Regla: la cantidad se GUARDA antes de escribir en ML; si algo falla, no se pierde.
import type { Pool } from 'pg'
import { mlFetch, ErrorML } from '@/lib/ml'

export interface Ubicacion { type: string; store_id?: string; network_node_id?: string; quantity: number }
export const TIPOS_DEPOSITO = ['seller_warehouse', 'selling_address']
const clave = (u: Ubicacion) => `${u.type}|${u.store_id ?? ''}|${u.network_node_id ?? ''}`
export const unidades = (us: Ubicacion[]) => us.reduce((s, u) => s + u.quantity, 0)

/** Lo que hay en el depósito del vendedor (sin Full) y la versión para poder escribir. */
export async function leerDeposito(db: Pool, conexionId: number, up: string) {
  let version = ''
  const st = await mlFetch<{ locations?: (Omit<Ubicacion, 'quantity'> & { quantity?: number })[] }>(db, conexionId,
    `/user-products/${encodeURIComponent(up)}/stock`, { encabezados: h => { version = h.get('x-version') ?? '' } })
  const todas = (st.locations ?? []).map(u => ({ ...u, quantity: u.quantity ?? 0 }))
  return { version, propias: todas.filter(u => TIPOS_DEPOSITO.includes(u.type)), full: unidades(todas.filter(u => u.type === 'meli_facility')) }
}

/** Deja esas ubicaciones con esa cantidad y lo comprueba releyendo. Lanza error si no quedó. */
async function escribirDeposito(db: Pool, conexionId: number, up: string, metas: Ubicacion[]) {
  for (const tipo of TIPOS_DEPOSITO) {
    const suyas = metas.filter(m => m.type === tipo)
    if (!suyas.length) continue
    for (let intento = 0; ; intento++) {
      const { version, propias } = await leerDeposito(db, conexionId, up)   // la versión cambia con cada escritura
      const hoy = new Map(propias.map(u => [clave(u), u.quantity]))
      if (suyas.every(m => hoy.get(clave(m)) === m.quantity)) break
      if (intento >= 2) throw new Error('MercadoLibre no dejó el stock de tu depósito como se pidió')
      try {
        await mlFetch(db, conexionId, `/user-products/${encodeURIComponent(up)}/stock/type/${tipo}`, {
          method: 'PUT', headers: version ? { 'x-version': version } : undefined,
          body: tipo === 'selling_address' ? { quantity: suyas[0].quantity }
            : { locations: suyas.map(m => ({ store_id: m.store_id, network_node_id: m.network_node_id, quantity: m.quantity })) } })
      } catch (e) { if (!(e instanceof ErrorML) || e.status !== 409) throw e }   // 409: cambió mientras tanto → se relee
    }
  }
}

type Hecho = { ok: boolean; error?: string; detalle?: string }
const motivo = (e: unknown) => e instanceof Error ? e.message : String(e)

/** Un renglón 'deposito' de las vacaciones: 'paused' = guardar y poner en 0 · 'active' = reponer lo guardado. */
export async function cambiarDepositoVacaciones(db: Pool, vacacion: number, conexionId: number, up: string, estado: 'paused' | 'active', usuarioId: number | null): Promise<Hecho> {
  const { rows: [fila] } = await db.query(`SELECT ubicaciones, titulo FROM ml_vacaciones_items WHERE vacacion_id = $1 AND item_id = $2 AND tipo = 'deposito'`, [vacacion, up])
  if (!fila) return { ok: false, error: 'No se encontró en estas vacaciones' }
  const guardadas = (fila.ubicaciones ?? []) as Ubicacion[]
  const { registrarCambioStock } = await import('@/lib/stockML')
  const anotar = (antes: number, despues: number | null, error: string | null) => registrarCambioStock(db, { conexionId, itemId: up, varianteId: null,
    antes, despues, estadoAntes: null, estadoDespues: null, origen: 'vacaciones', error, usuarioId, motivo: 'Modo vacaciones (depósito)' })
  let antes = 0
  try {
    const { propias } = await leerDeposito(db, conexionId, up)
    antes = unidades(propias)
    if (estado === 'paused') {
      // Reintento: lo que ya está en 0 conserva lo guardado; lo que tiene stock ahora se guarda con lo de ahora.
      const previa = new Map(guardadas.map(u => [clave(u), u]))
      const foto = propias.map(u => u.quantity > 0 ? u : previa.get(clave(u)) ?? u).filter(u => u.quantity > 0)
      await db.query(`UPDATE ml_vacaciones_items SET ubicaciones = $3::jsonb WHERE vacacion_id = $1 AND item_id = $2`, [vacacion, up, JSON.stringify(foto)])
      const conStock = propias.filter(u => u.quantity > 0)
      if (!conStock.length) return { ok: true, detalle: 'Tu depósito ya estaba en 0' }
      // Se mandan todas las del tipo: ML reemplaza la lista completa de depósitos.
      const tipos = new Set(conStock.map(u => u.type))
      await escribirDeposito(db, conexionId, up, propias.filter(u => tipos.has(u.type)).map(u => ({ ...u, quantity: 0 })))
      await anotar(antes, 0, null)
      return { ok: true, detalle: `Tu depósito: ${antes} → 0 (guardado)` }
    }
    if (!guardadas.length) return { ok: true, detalle: 'No había nada que reponer' }
    const hoy = new Map(propias.map(u => [clave(u), u.quantity]))
    const falta = guardadas.filter(u => !hoy.has(clave(u)))
    if (falta.length) return { ok: false, error: `MercadoLibre ya no muestra ese depósito: ponle ${unidades(falta)} u. a mano` }
    // Si le cargaste stock durante las vacaciones, manda lo tuyo: no se pisa.
    const metas = propias.map(u => u.quantity > 0 ? u : { ...u, quantity: guardadas.find(g => clave(g) === clave(u))?.quantity ?? 0 })
    await escribirDeposito(db, conexionId, up, metas)
    await anotar(antes, unidades(metas), null)
    return { ok: true, detalle: `Tu depósito: ${antes} → ${unidades(metas)}` }
  } catch (e) {
    console.error('[vacaciones depósito]', estado, up, motivo(e))
    await anotar(antes, null, motivo(e).slice(0, 300))
    return { ok: false, error: estado === 'paused' ? `Tu depósito no quedó en 0 (${motivo(e)})`
      : `Tu depósito no se repuso: tenía ${unidades(guardadas)} u. (${motivo(e)})` }
  }
}

/** «Probar con una»: ida y vuelta en una sola publicación. La cantidad queda en el registro y en el mensaje, pase lo que pase. */
export async function probarDeposito(db: Pool, conexionId: number, up: string, usuarioId: number | null): Promise<Hecho> {
  const { registrarCambioStock } = await import('@/lib/stockML')
  const anotar = (antes: number, despues: number | null, error: string | null) => registrarCambioStock(db, { conexionId, itemId: up, varianteId: null,
    antes, despues, estadoAntes: null, estadoDespues: null, origen: 'vacaciones', error, usuarioId, motivo: 'Modo vacaciones: prueba con una' })
  let propias: Ubicacion[]
  try { ({ propias } = await leerDeposito(db, conexionId, up)) } catch (e) { return { ok: false, error: `No se tocó nada: MercadoLibre no dejó leer el stock (${motivo(e)})` } }
  const total = unidades(propias)
  if (!total) return { ok: false, error: 'No se tocó nada: ya no tiene stock en tu depósito' }
  await anotar(total, total, null)
  let fallo: string | null = null
  try { await escribirDeposito(db, conexionId, up, propias.map(u => ({ ...u, quantity: 0 }))) } catch (e) { fallo = motivo(e) }
  // Pase lo que pase con el 0, se deja como estaba.
  for (let i = 0; ; i++) {
    try { await escribirDeposito(db, conexionId, up, propias); break } catch (e) {
      if (i < 2) { await new Promise(r => setTimeout(r, 1500)); continue }
      await anotar(0, null, motivo(e).slice(0, 300))
      return { ok: false, error: `OJO: tu depósito quedó sin reponer. Tenía ${total} u.: ponlas a mano en MercadoLibre (${motivo(e)})` }
    }
  }
  if (fallo) return { ok: false, error: `MercadoLibre no dejó ponerlo en 0 (${fallo}). Quedó como estaba: ${total} u.` }
  await anotar(0, total, null)
  return { ok: true, detalle: `Tu depósito pasó de ${total} a 0 y volvió a ${total}` }
}
