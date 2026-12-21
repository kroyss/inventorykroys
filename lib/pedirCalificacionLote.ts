// Mensajes → Pedir calificación: ENVIAR VARIAS DE UNA VEZ (21-12-2026, pedido de Repuestos Antares con 153
// pendientes; decisión del dueño: puntos 1-5). Sigue siendo manual —una persona aprieta «Enviar las N»—, pero se
// aprieta una vez: el envío corre en el servidor (after() con su propia conexión), espaciado, venta por venta, y la
// pantalla solo mira el avance. Solo entran las «listas para enviar» (el comprador nunca escribió): las que tienen
// conversación se revisan y se envían una por una. Las reglas de quién se pide no cambian (lib/pedirCalificacion.ts)
// y se vuelven a comprobar en el momento de enviar cada una.
// Una tanda a la vez por empresa (toma atómica en app_settings 'pedir_cal_lote', igual que Actualizar). Si no
// termina en CORTADA_MIN (se reinició el sistema en una subida) se da por cortada y se puede volver a pedir.
import type { Pool } from 'pg'
import { ErrorML } from '@/lib/ml'
import { esDemo } from '@/lib/demo'
import { responderHilo } from '@/lib/mensajesML'
import { problemasDelTexto } from '@/lib/preguntasTexto'
import { registrarOrigen } from '@/lib/respuestasOrigen'
import { anotarAuto } from '@/lib/uso'
import { errorAuto } from '@/lib/errores'
import { SQL_PEDIBLES } from '@/lib/pedirCalificacion'

const CLAVE = 'pedir_cal_lote'
const CORTADA_MIN = 20
const PAUSA_MS = 1200          // entre un envío y otro: que MercadoLibre no lo vea como un envío masivo de golpe
export const LOTE_MAX = 400

export interface FallaLote { orden: string; nombre: string; motivo: string }
export interface ProgresoLote {
  inicio: string; fin: string | null; por: number
  total: number; enviadas: number; omitidas: number; fallas: FallaLote[]
  detener?: boolean; detenida?: boolean; cortada?: boolean
}

/** Resultado de pedir UNA venta (lo comparten el botón Enviar de cada fila y la tanda). */
export type ResultadoPedido = { ok: true } | { omitida: string } | { error: string; status: number }

/**
 * Envía el pedido de calificación de una venta y la marca pedida. Nunca lanza por un rechazo de MercadoLibre:
 * lo devuelve como `error` con el motivo. `soloListas`: la tanda no manda a quien tiene conversación.
 */
export async function pedirUna(db: Pool, orden: string, texto: string, userId: number,
  o: { soloListas?: boolean; cuentas?: string[] | null } = {}): Promise<ResultadoPedido> {
  const problemas = problemasDelTexto(texto, 'mensaje')
  if (problemas.length) return { error: `MercadoLibre rechazaría este mensaje: ${problemas.join(' · ')}`, status: 422 }
  // Sigue siendo pedible (no la pidió otro mientras tanto, no calificó, no escribió).
  const { rows: [v] } = await db.query(`SELECT * FROM (${SQL_PEDIBLES}) t WHERE orden = $1`, [orden])
  if (!v) return { omitida: 'Ya no estaba para pedir: alguien la pidió, el comprador calificó o escribió' }
  if (o.soloListas && v.con_mensajes) return { omitida: 'El comprador te escribió: revísala y envíala aparte' }
  if (o.cuentas && !o.cuentas.includes(v.cuenta)) return { omitida: 'Es de una cuenta que tienes oculta' }
  const { rows: [c] } = await db.query(`SELECT conexion_id FROM ml_ordenes WHERE id = $1`, [orden])

  if (!(await esDemo(db))) {
    // La conversación de la venta (puede no existir si el comprador nunca escribió): como Ventas → "Lo que se habló".
    await db.query(
      `INSERT INTO ml_conversaciones (pack_id, conexion_id, productos, comprador_nick, comprador_nombre)
       VALUES ($1::bigint, $2, $3, $4, $5) ON CONFLICT (empresa_id, pack_id) DO NOTHING`,
      [v.pack, c.conexion_id, v.productos, v.nick, v.nombre])
    try {
      await responderHilo(db, c.conexion_id, v.pack, texto)
    } catch (e) {
      if (e instanceof ErrorML) return { error: `MercadoLibre no lo dejó enviar: ${e.message}`, status: 422 }
      throw e
    }
    await registrarOrigen(db, { modulo: 'mensajes', ref: v.pack, texto, usuarioId: userId })
  }
  await db.query(`UPDATE ml_ordenes SET cal_pedida_at = NOW(), cal_pedida_por = $2 WHERE id = $1`, [orden, userId])
  return { ok: true }
}

const edadMin = (iso: string) => (Date.now() - new Date(iso).getTime()) / 60_000

/** La tanda en curso o la última (si terminó hace menos de 30 min). */
export async function leerLote(db: Pick<Pool, 'query'>): Promise<ProgresoLote | null> {
  const { rows: [r] } = await db.query(`SELECT value FROM app_settings WHERE key = $1`, [CLAVE])
  if (!r) return null
  try {
    const p = JSON.parse(r.value) as ProgresoLote
    if (p.fin) return edadMin(p.fin) <= 30 ? p : null
    return edadMin(p.inicio) >= CORTADA_MIN ? { ...p, cortada: true } : p
  } catch { return null }
}

/** Toma la tanda para esta empresa si no hay otra corriendo (o la anterior se cortó). null = ya hay una en curso. */
export async function tomarLote(db: Pick<Pool, 'query'>, total: number, por: number): Promise<ProgresoLote | null> {
  const p: ProgresoLote = { inicio: new Date().toISOString(), fin: null, por, total, enviadas: 0, omitidas: 0, fallas: [] }
  const { rowCount } = await db.query(
    `INSERT INTO app_settings (key, value) VALUES ($1, $2)
     ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
     WHERE (app_settings.value::jsonb ->> 'fin') IS NOT NULL
        OR (app_settings.value::jsonb ->> 'inicio')::timestamptz < NOW() - make_interval(mins => $3)`,
    [CLAVE, JSON.stringify(p), CORTADA_MIN])
  return rowCount ? p : null
}

/** «Detener»: la tanda frena antes de la próxima venta (las ya enviadas, enviadas quedan). */
export async function detenerLote(db: Pick<Pool, 'query'>) {
  const { rowCount } = await db.query(
    `UPDATE app_settings SET value = jsonb_set(value::jsonb, '{detener}', 'true')::text, updated_at = NOW()
     WHERE key = $1 AND (value::jsonb ->> 'fin') IS NULL`, [CLAVE])
  return !!rowCount
}

/** Corre la tanda venta por venta anotando el avance. Nunca lanza: los errores quedan en el avance y en el log. */
export async function correrLote(db: Pool, empresaId: number, p: ProgresoLote,
  items: { orden: string; texto: string; nombre: string }[], cuentas: string[] | null, soloListas = true) {
  const guardar = () => db.query(`UPDATE app_settings SET value = $2, updated_at = NOW() WHERE key = $1`, [CLAVE, JSON.stringify(p)])
  try {
    for (const [i, it] of items.entries()) {
      // ¿Alguien tocó Detener? (se relee en cada venta: lo escribe otra petición)
      const { rows: [r] } = await db.query(`SELECT value::jsonb ->> 'detener' AS d FROM app_settings WHERE key = $1`, [CLAVE])
      if (r?.d === 'true') { p.detenida = true; break }
      try {
        const res = await pedirUna(db, it.orden, it.texto, p.por, { soloListas, cuentas })
        if ('ok' in res) p.enviadas++
        else if ('omitida' in res) p.omitidas++
        else p.fallas.push({ orden: it.orden, nombre: it.nombre, motivo: res.error })
      } catch (e) {
        const motivo = (e instanceof Error ? e.message : String(e)).slice(0, 200)
        p.fallas.push({ orden: it.orden, nombre: it.nombre, motivo })
        errorAuto('pedir_calificacion_lote', e, empresaId)
      }
      await guardar()
      if (i < items.length - 1) await new Promise(res => setTimeout(res, PAUSA_MS))
    }
  } catch (e) {
    console.error('[pedir calificación] tanda', empresaId, e)
    errorAuto('pedir_calificacion_lote', e, empresaId)
  } finally {
    p.fin = new Date().toISOString()
    await guardar().catch(e => console.error('[pedir calificación] no se pudo cerrar la tanda', empresaId, e))
    if (p.fallas.length) console.warn('[pedir calificación] tanda con fallas', empresaId, p.fallas.map(f => `${f.orden}: ${f.motivo}`).join(' | '))
    anotarAuto('pedir_calificacion_lote', empresaId, { items: p.enviadas, fallos: p.fallas.length })
  }
}
