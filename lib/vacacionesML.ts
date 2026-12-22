// MODO VACACIONES (22-12-2026, el dueño; migración 235): pausar de una vez todas las publicaciones ACTIVAS de una cuenta
// de ML y, al volver (a mano o en la fecha programada), reactivar SOLO esas. ML no tiene un «modo vacaciones» en su API:
// se guarda la foto de lo que estaba activo (leído de ML en ese momento, no del catálogo guardado) y se pausa/activa una
// por una por la cola (lib/colaML.ts). Mientras dura, nada del sistema las activa: la guarda (cuentaDeVacaciones) está en
// cambiarEstadoML, aplicarCambio y guardarPublicacion, por donde pasan todas las pantallas.
import type { Pool } from 'pg'
import { esDemo } from '@/lib/demo'
import { errorAuto } from '@/lib/errores'
import { anotarAuto } from '@/lib/uso'

export const MOTIVO_VACACIONES = 'Modo vacaciones'
const SIN_SABER_FULL = 'MercadoLibre no dejó ver si está en Full: sigue activa. Prueba con Reintentar'

/** Mensaje si la cuenta está de vacaciones (no se activa nada), o null. Volviendo ya no bloquea. */
export async function cuentaDeVacaciones(db: Pick<Pool, 'query'>, conexionId: number): Promise<string | null> {
  const { rows: [v] } = await db.query(`SELECT cuenta FROM ml_vacaciones WHERE conexion_id = $1 AND estado = 'activa'`, [conexionId])
  return v ? `La cuenta ${v.cuenta} está en modo vacaciones: no se activa nada hasta que vuelvas (Publicaciones → Modo vacaciones)` : null
}

/** Ids activos ahora mismo. La demo no consulta ML: salen de su catálogo. */
export async function activasDe(db: Pool, conexionId: number, sellerId: number): Promise<string[]> {
  if (await esDemo(db)) {
    const { rows } = await db.query(`SELECT item_id FROM ml_catalogo WHERE conexion_id = $1 AND estado = 'active'`, [conexionId])
    return rows.map(r => r.item_id)
  }
  const { idsDe } = await import('@/lib/alertasStock')
  return [...new Set(await idsDe(db, conexionId, sellerId, 'active'))]
}

async function transaccion<T>(db: Pool, f: () => Promise<T>): Promise<T> {
  await db.query('BEGIN')   // db es la conexión dedicada de la empresa (dbEmpresa / conEmpresa)
  try { const r = await f(); await db.query('COMMIT'); return r } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e }
}

async function encolar(db: Pool, v: { id: number; conexion_id: number; cuenta: string }, estado: 'paused' | 'active', items: string[], usuarioId: number | null) {
  // [CO] Los renglones 'deposito' (mig 239) van en la misma tarea: poner en 0 / reponer el depósito de las de Full.
  const { rows: [{ dep }] } = await db.query(
    `SELECT COUNT(*)::int AS dep FROM ml_vacaciones_items WHERE vacacion_id = $1 AND tipo = 'deposito' AND item_id = ANY($2::text[])`, [v.id, items])
  const mas = dep ? (estado === 'paused' ? ` y poner en 0 el depósito de ${dep}` : ` y reponer el depósito de ${dep}`) : ''
  const { crearLote } = await import('@/lib/lotesPublicaciones')
  return crearLote(db, 'estado', `${estado === 'paused' ? 'Modo vacaciones: pausar' : 'Vuelta de vacaciones: activar'} ${items.length - dep}${mas} (${v.cuenta})`,
    { estado, motivo: MOTIVO_VACACIONES, vacaciones: v.id }, items.map(item => ({ item, conexionId: v.conexion_id })), usuarioId)
}

const agregarDepositos = (db: Pool, id: number, d: { up: string; titulo: string }[]) => db.query(
  `INSERT INTO ml_vacaciones_items (vacacion_id, item_id, titulo, tipo)
   SELECT $1, x.up, x.titulo, 'deposito' FROM jsonb_to_recordset($2::jsonb) AS x(up text, titulo text) ON CONFLICT DO NOTHING`, [id, JSON.stringify(d)])

/** Guarda la foto y manda a pausar. `regreso` = 'YYYY-MM-DDTHH:mm' en la hora del país de la empresa.
 *  22-12 [CO]: `full` = lo que se decidió con las de Full (repartirFull, lib/fullCO.ts); las sinLeer quedan a la vista. */
export async function iniciarVacaciones(db: Pool, c: { id: number; nickname: string }, items: string[], regreso: string | null, usuarioId: number | null,
  full: { activas: number; pausar: boolean; deposito: boolean; sinLeer: string[]; cero?: { up: string; titulo: string }[] | null } = { activas: 0, pausar: false, deposito: false, sinLeer: [] }) {
  return transaccion(db, async () => {
    const { rows: [v] } = await db.query(
      `INSERT INTO ml_vacaciones (conexion_id, cuenta, inicio_por, regreso_at, full_activas, pausar_full, pausar_deposito, deposito_cero)
       VALUES ($1, $2, $3, $4::timestamp::timestamptz, $5, $6, $7, $8)
       RETURNING id, conexion_id, cuenta`, [c.id, c.nickname, usuarioId, regreso, full.activas, full.pausar, full.deposito, !!full.cero])
    await db.query(`INSERT INTO ml_vacaciones_items (vacacion_id, item_id) SELECT $1, unnest($2::text[])`, [v.id, items])
    if (full.sinLeer.length) {
      await db.query(`INSERT INTO ml_vacaciones_items (vacacion_id, item_id, estado, mensaje) SELECT $1, unnest($2::text[]), 'no_pausada', $3`,
        [v.id, full.sinLeer, SIN_SABER_FULL])
    }
    const cero = full.cero ?? []
    await agregarDepositos(db, v.id, cero)
    const lote = await encolar(db, v, 'paused', [...items, ...cero.map(d => d.up)], usuarioId)
    await db.query(`UPDATE ml_vacaciones SET lote_pausar = $2 WHERE id = $1`, [v.id, lote])
    return { id: v.id as number, lote, total: items.length }
  })
}

/** Vuelta: si todavía se estaba pausando, frena eso; reactiva lo que se pausó. usuarioId null = programada. */
export async function volverVacaciones(db: Pool, id: number, usuarioId: number | null) {
  return transaccion(db, async () => {
    const { rows: [v] } = await db.query(
      `SELECT id, conexion_id, cuenta, lote_pausar FROM ml_vacaciones WHERE id = $1 AND estado = 'activa' FOR UPDATE`, [id])
    if (!v) return { error: 'Estas vacaciones ya terminaron o ya se están reactivando' } as const
    await db.query(`UPDATE ml_pub_lote_items SET estado = 'saltada', mensaje = 'Volviste antes de pausarla', hecho_at = NOW() WHERE lote_id = $1 AND estado = 'pendiente'`, [v.lote_pausar])
    await db.query(`UPDATE ml_pub_lotes SET estado = 'cancelado', terminado_at = NOW() WHERE id = $1 AND estado = 'en_curso'`, [v.lote_pausar])
    // La que se está pausando en este instante sí se reactiva, un minuto después para no cruzarse.
    const { rows: enCurso } = await db.query(`SELECT item_id FROM ml_pub_lote_items WHERE lote_id = $1 AND estado = 'procesando'`, [v.lote_pausar])
    const cruzadas = enCurso.map(r => r.item_id as string)
    await db.query(
      `UPDATE ml_vacaciones_items SET estado = 'sin_pausar', mensaje = NULL WHERE vacacion_id = $1 AND estado = 'pendiente' AND item_id <> ALL($2::text[])`, [id, cruzadas])
    const { rows } = await db.query(
      `UPDATE ml_vacaciones_items SET estado = 'volviendo', mensaje = NULL WHERE vacacion_id = $1 AND estado IN ('pausada', 'no_pausada', 'pendiente') RETURNING item_id`, [id])
    const items = rows.map(r => r.item_id as string)
    const lote = items.length ? await encolar(db, v, 'active', items, usuarioId) : null
    if (lote && cruzadas.length) {
      await db.query(`UPDATE ml_pub_lote_items SET no_antes = NOW() + INTERVAL '1 minute' WHERE lote_id = $1 AND item_id = ANY($2::text[])`, [lote, cruzadas])
    }
    await db.query(
      `UPDATE ml_vacaciones SET estado = $2, lote_volver = $3, vuelta_at = NOW(), vuelta_por = $4, fin_at = CASE WHEN $3::int IS NULL THEN NOW() END WHERE id = $1`,
      [id, lote ? 'volviendo' : 'terminada', lote, usuarioId])
    return { lote, total: items.length } as const
  })
}

/** Reintenta las que fallaron: al pausar (sigue de vacaciones) o al volver (ya terminó). */
export async function reintentarVacaciones(db: Pool, id: number, usuarioId: number | null) {
  // [CO] Al pausar, primero se vuelve a mirar cuáles están en Full (fuera de la transacción: renovar el token abre una).
  const { rows: [antes] } = await db.query(`SELECT conexion_id, estado, pausar_full, pausar_deposito, deposito_cero FROM ml_vacaciones WHERE id = $1`, [id])
  let full: string[] = [], sinLeer: string[] = [], cero: { up: string; titulo: string }[] = []
  if (antes?.estado === 'activa' && !antes.pausar_full) {
    const { rows } = await db.query(`SELECT item_id FROM ml_vacaciones_items WHERE vacacion_id = $1 AND estado = 'no_pausada' AND tipo = 'publicacion'`, [id])
    const { repartirFull } = await import('@/lib/fullCO')
    const f = await repartirFull(db, antes.conexion_id, rows.map(r => r.item_id), antes.pausar_deposito || antes.deposito_cero)
    sinLeer = f.sinLeer
    full = antes.deposito_cero ? [...f.full, ...f.conDeposito] : f.full
    if (antes.deposito_cero) cero = f.depositos
  }
  return transaccion(db, async () => {
    const { rows: [v] } = await db.query(`SELECT id, conexion_id, cuenta, estado FROM ml_vacaciones WHERE id = $1 FOR UPDATE`, [id])
    if (!v || v.estado === 'volviendo') return { error: 'Todavía se está reactivando: espera a que termine' } as const
    const pausar = v.estado === 'activa'
    if (!pausar) {
      const { rows: [otra] } = await db.query(`SELECT 1 FROM ml_vacaciones WHERE conexion_id = $1 AND estado <> 'terminada'`, [v.conexion_id])
      if (otra) return { error: `${v.cuenta} ya está otra vez en modo vacaciones` } as const
    }
    if (pausar && full.length) {   // están en Full: siguen activas, no hay nada que pausar ni reactivar
      const { rowCount } = await db.query(`DELETE FROM ml_vacaciones_items WHERE vacacion_id = $1 AND estado = 'no_pausada' AND item_id = ANY($2::text[])`, [id, full])
      await db.query(`UPDATE ml_vacaciones SET full_activas = full_activas + $2 WHERE id = $1`, [id, rowCount ?? 0])
      if (cero.length) {   // y su depósito, a 0: entran como fallidas para que las tome lo de abajo
        await agregarDepositos(db, id, cero)
        await db.query(`UPDATE ml_vacaciones_items SET estado = 'no_pausada' WHERE vacacion_id = $1 AND estado = 'pendiente' AND item_id = ANY($2::text[])`, [id, cero.map(d => d.up)])
      }
    }
    const { rows } = await db.query(
      `UPDATE ml_vacaciones_items SET estado = $2, mensaje = NULL WHERE vacacion_id = $1 AND estado = $3 AND item_id <> ALL($4::text[]) RETURNING item_id`,
      [id, pausar ? 'pendiente' : 'volviendo', pausar ? 'no_pausada' : 'no_reactivada', sinLeer])
    if (!rows.length && sinLeer.length) return { error: 'MercadoLibre sigue sin dejar ver si están en Full: prueba en unos minutos' } as const
    if (!rows.length && full.length) return { lote: null, total: 0 } as const
    if (!rows.length) return { error: 'No hay nada que reintentar' } as const
    const lote = await encolar(db, v, pausar ? 'paused' : 'active', rows.map(r => r.item_id), usuarioId)
    await db.query(pausar ? `UPDATE ml_vacaciones SET lote_pausar = $2 WHERE id = $1`
      : `UPDATE ml_vacaciones SET lote_volver = $2, estado = 'volviendo', fin_at = NULL WHERE id = $1`, [id, lote])
    return { lote, total: rows.length } as const
  })
}

/** La cola avisa cómo terminó cada publicación. */
export async function anotarVacaciones(db: Pool, id: number, item: string, estado: 'active' | 'paused', r: { ok: boolean; error?: string }) {
  if (estado === 'paused') {
    await db.query(
      `UPDATE ml_vacaciones_items SET estado = $3, mensaje = $4 WHERE vacacion_id = $1 AND item_id = $2 AND estado IN ('pendiente', 'pausada', 'no_pausada')`,
      [id, item, r.ok ? 'pausada' : 'no_pausada', r.ok ? null : r.error ?? 'No se pudo'])
    return
  }
  await db.query(`UPDATE ml_vacaciones_items SET estado = $3, mensaje = $4 WHERE vacacion_id = $1 AND item_id = $2`,
    [id, item, r.ok ? 'reactivada' : 'no_reactivada', r.ok ? null : r.error ?? 'No se pudo'])
  // No se pudo activar (p. ej. se quedó sin stock): deja de estar «pausada a mano», así el stock la puede activar después.
  if (!r.ok) {
    await db.query(
      `UPDATE product_ml_codes SET pausa_mano_at = NULL, pausa_mano_por = NULL, pausa_mano_motivo = NULL
       WHERE split_part(ml_code, ':', 1) = $1 AND pausa_mano_motivo = $2`, [item.replace(/^[A-Z]{3}/, ''), MOTIVO_VACACIONES])
  }
}

/** Cierra lo que la cola ya terminó. Lo que quedó sin hacer porque detuvieron la tarea queda dicho, no perdido. */
export async function cerrarVacaciones(db: Pool) {
  const { rows: vivas } = await db.query(`SELECT id, estado FROM ml_vacaciones WHERE estado <> 'terminada'`)
  if (!vivas.length) return false
  await db.query(
    `UPDATE ml_vacaciones_items i SET estado = 'no_pausada', mensaje = 'La tarea se detuvo antes de pausarla'
     FROM ml_vacaciones v JOIN ml_pub_lotes l ON l.id = v.lote_pausar
     WHERE i.vacacion_id = v.id AND i.estado = 'pendiente' AND v.estado = 'activa' AND l.estado <> 'en_curso'`)
  await db.query(
    `UPDATE ml_vacaciones_items i SET estado = 'no_reactivada', mensaje = 'La tarea se detuvo antes de activarla'
     FROM ml_vacaciones v JOIN ml_pub_lotes l ON l.id = v.lote_volver
     WHERE i.vacacion_id = v.id AND i.estado = 'volviendo' AND v.estado = 'volviendo' AND l.estado <> 'en_curso'`)
  await db.query(
    `UPDATE ml_vacaciones v SET estado = 'terminada', fin_at = NOW()
     WHERE v.estado = 'volviendo' AND NOT EXISTS (SELECT 1 FROM ml_vacaciones_items i WHERE i.vacacion_id = v.id AND i.estado = 'volviendo')`)
  return true
}

/** El cron de la cola, por empresa: cierra lo terminado y arranca las vueltas programadas que ya tocan. */
export async function revisarVacaciones(db: Pool, empresaId: number) {
  try {
    if (!await cerrarVacaciones(db)) return
    const { rows } = await db.query(`SELECT id FROM ml_vacaciones WHERE estado = 'activa' AND regreso_at <= NOW()`)
    for (const v of rows) {
      const r = await volverVacaciones(db, v.id, null)
      anotarAuto('vacaciones_volver', empresaId, 'error' in r ? { fallos: 1 } : { items: r.total })
    }
  } catch (e) {
    console.error('[vacaciones]', empresaId, e instanceof Error ? e.message : e)
    errorAuto('vacaciones_volver', e, empresaId)
  }
}
