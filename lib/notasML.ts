// Notas de la venta en MercadoLibre (las de "Notas" en el detalle de la venta en ML).
//
// ML tiene dos APIs: /orders/{id}/notes y /packs/{id}/notes (ventas con varios productos).
// Verificado en MLV (01/10): se leen. Se leen las dos (sin repetir por id) y cada nota
// recuerda de cuál vino, para editarla/borrarla por el mismo camino. Una nota nueva va a
// la orden; si el número es de un pack (la orden no existe), va al pack. Máx. 300 caracteres.
//
// Quién escribe: Mensajes (la conversación) y Ventas (al cargar o editar la nota de la venta).
// La fuente de verdad es ML; ml_conversaciones.notas es solo una copia para la bandeja.
import type { Pool } from 'pg'
import { mlFetch, ErrorML } from '@/lib/ml'

export const LARGO_NOTA = 300
const X_PUBLIC = { 'X-Public': 'true' }

export interface NotaML { id: string; texto: string; fecha: string; fuente: 'orden' | 'pack' }
type NotaApi = { id: string; note: string; date_created: string; date_last_updated?: string }

const aNota = (n: NotaApi, fuente: NotaML['fuente']): NotaML =>
  ({ id: String(n.id), texto: n.note, fecha: n.date_last_updated ?? n.date_created, fuente })

/** Todas las notas de una venta (orden o pack), de la más vieja a la más nueva. */
export async function leerNotas(db: Pool, conexionId: number, venta: string) {
  const notas: NotaML[] = []
  const errores: string[] = []
  try {
    const r = await mlFetch<NotaApi[] | { results?: NotaApi[] }[] | { results?: NotaApi[] }>(db, conexionId, `/orders/${venta}/notes`)
    const lista = Array.isArray(r) ? r.flatMap(g => ('results' in g ? (g.results ?? []) : [g as NotaApi])) : (r.results ?? [])
    notas.push(...lista.map(n => aNota(n, 'orden')))
  } catch (e) { if (!(e instanceof ErrorML && e.status === 404)) errores.push(`orden: ${e instanceof Error ? e.message : e}`) }
  try {
    const r = await mlFetch<{ results?: NotaApi[] }[] | { results?: NotaApi[] }>(db, conexionId, `/packs/${venta}/notes`, { headers: X_PUBLIC })
    for (const g of Array.isArray(r) ? r : [r]) for (const n of g.results ?? [])
      if (!notas.some(x => x.id === String(n.id))) notas.push(aNota(n, 'pack'))
  } catch (e) { if (!(e instanceof ErrorML && e.status === 404)) errores.push(`pack: ${e instanceof Error ? e.message : e}`) }
  notas.sort((a, b) => a.fecha.localeCompare(b.fecha))
  const error = notas.length === 0 && errores.length === 2 ? errores.join(' · ') : null
  // 20-12: en cuentas donde ML solo deja crear, las notas reemplazadas o «borradas» no se muestran (mig 230).
  const ocultas = notas.length ? await idsOcultos(db, conexionId, venta) : null
  return { notas: ocultas?.size ? notas.filter(n => !ocultas.has(n.id)) : notas, error }
}

// ── Cuentas donde MercadoLibre solo deja CREAR notas (20-12-2026, mig 230) ──────────────────────
// Desde el 18-12 ML no deja editar ni borrar notas en algunas cuentas (ni desde su propia web): responde 403
// «Segmented sales notes API authorization denied» (y 404 por la ruta de la orden). En esas cuentas el sistema
// lleva la secuencia: editar = nota nueva + la anterior oculta; borrar = oculta (en ML sigue, el comprador no la ve).
// La cuenta se marca sola con esa respuesta (cualquier otro error NO la marca) y una vez al día se prueba si ML
// ya volvió a dejar (probarNotasSoloCrear): si sí, se desmarca sola. Las demás cuentas no cambian en nada.
export const AVISO_SOLO_CREAR = {
  editar: 'MercadoLibre no deja editar notas en esta cuenta: se guardó como nota nueva y en el sistema se ve solo la última (en MercadoLibre quedan las dos; el comprador no las ve).',
  borrar: 'MercadoLibre no deja borrar notas en esta cuenta: se quitó del sistema, pero en MercadoLibre sigue (el comprador no la ve).',
}
const esSoloCrear = (e: unknown) => e instanceof ErrorML && e.status === 403 && /segmented/i.test(e.message)

async function idsOcultos(db: Pool, conexionId: number, venta: string) {
  try {
    const { rows } = await db.query<{ nota_id: string }>(
      `SELECT nota_id FROM ml_notas_ocultas WHERE conexion_id = $1 AND venta = $2`, [conexionId, venta])
    return new Set(rows.map(r => r.nota_id))
  } catch (e) {
    console.error('[notas ML] no se pudieron leer las notas ocultas', venta, e instanceof Error ? e.message : e)
    return null
  }
}

async function cuentaSoloCrear(db: Pool, conexionId: number) {
  const { rows: [c] } = await db.query(`SELECT notas_solo_crear_at IS NOT NULL AS sc FROM ml_conexiones WHERE id = $1`, [conexionId])
  return !!c?.sc
}

async function marcarSoloCrear(db: Pool, conexionId: number, venta: string) {
  const { rowCount } = await db.query(
    `UPDATE ml_conexiones SET notas_solo_crear_at = NOW(), notas_probado_at = NOW() WHERE id = $1 AND notas_solo_crear_at IS NULL`, [conexionId])
  if (rowCount) console.warn('[notas ML] cuenta', conexionId, 'venta', venta, ': MercadoLibre no deja editar ni borrar notas («Segmented sales notes API authorization denied»). Desde ahora se guardan como nota nueva.')
}

async function ocultarNota(db: Pool, conexionId: number, venta: string, notaId: string, motivo: 'reemplazada' | 'borrada') {
  await db.query(
    `INSERT INTO ml_notas_ocultas (conexion_id, venta, nota_id, motivo) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
    [conexionId, venta, notaId, motivo])
}

/** Cambia (o borra) la nota en ML. Por la orden; si ML dice que no existe, por el pack. Lanza el error de ML. */
async function tocarEnML(db: Pool, conexionId: number, venta: string, nota: Pick<NotaML, 'id' | 'fuente'>, metodo: 'PUT' | 'DELETE', texto?: string) {
  const body = metodo === 'PUT' ? { note: (texto ?? '').slice(0, LARGO_NOTA) } : undefined
  const porPack = () => mlFetch(db, conexionId, `/packs/${venta}/notes/${nota.id}`, { method: metodo, body, headers: X_PUBLIC })
  if (nota.fuente === 'pack') { await porPack(); return }
  try {
    await mlFetch(db, conexionId, `/orders/${venta}/notes/${nota.id}`, { method: metodo, body })
  } catch (e) {
    if (!(e instanceof ErrorML && e.status === 404)) throw e
    // 20-12: en las cuentas «segmentadas» la orden responde 404 y el pack dice por qué. Si el pack tampoco, el error original.
    try { await porPack() } catch (e2) { throw esSoloCrear(e2) ? e2 : e }
  }
}

/** Crea una nota (en la orden; si no existe como orden, en el pack). */
export async function crearNota(db: Pool, conexionId: number, venta: string, texto: string) {
  const body = { note: texto.slice(0, LARGO_NOTA) }
  try {
    await mlFetch(db, conexionId, `/orders/${venta}/notes`, { method: 'POST', body })
  } catch (e) {
    if (!(e instanceof ErrorML && e.status === 404)) throw e
    await mlFetch(db, conexionId, `/packs/${venta}/notes`, { method: 'POST', body, headers: X_PUBLIC })
  }
}

/** Cambia una nota. En una cuenta donde ML solo deja crear: crea una nota nueva y oculta la anterior ('reemplazada'). */
export async function editarNota(db: Pool, conexionId: number, venta: string, nota: Pick<NotaML, 'id' | 'fuente'>, texto: string): Promise<'editada' | 'reemplazada'> {
  if (!await cuentaSoloCrear(db, conexionId)) {
    try { await tocarEnML(db, conexionId, venta, nota, 'PUT', texto); return 'editada' }
    catch (e) { if (!esSoloCrear(e)) throw e; await marcarSoloCrear(db, conexionId, venta) }
  }
  await crearNota(db, conexionId, venta, texto)
  if (nota.id !== 'pendiente') await ocultarNota(db, conexionId, venta, nota.id, 'reemplazada')
  return 'reemplazada'
}

/** Borra una nota. En una cuenta donde ML solo deja crear: la oculta en el sistema ('oculta'; en ML sigue). */
export async function borrarNota(db: Pool, conexionId: number, venta: string, nota: Pick<NotaML, 'id' | 'fuente'>): Promise<'borrada' | 'oculta'> {
  if (!await cuentaSoloCrear(db, conexionId)) {
    try { await tocarEnML(db, conexionId, venta, nota, 'DELETE'); return 'borrada' }
    catch (e) { if (!esSoloCrear(e)) throw e; await marcarSoloCrear(db, conexionId, venta) }
  }
  if (nota.id !== 'pendiente') await ocultarNota(db, conexionId, venta, nota.id, 'borrada')
  return 'oculta'
}

/** Una vez al día por cuenta marcada: re-guarda en ML su última nota visible con el MISMO texto (no cambia nada).
 *  Si ML la acepta, ya volvió a dejar editar → se quita la marca (lo ya ocultado sigue oculto). Lo usa el cron. */
export async function probarNotasSoloCrear(db: Pool) {
  const { rows: cuentas } = await db.query<{ id: number; nickname: string }>(
    `SELECT id, nickname FROM ml_conexiones
     WHERE estado = 'activa' AND notas_solo_crear_at IS NOT NULL
       AND (notas_probado_at IS NULL OR notas_probado_at < NOW() - INTERVAL '20 hours')`)
  for (const c of cuentas) {
    await db.query(`UPDATE ml_conexiones SET notas_probado_at = NOW() WHERE id = $1`, [c.id])
    try {
      const { rows: [o] } = await db.query<{ venta: string }>(
        `SELECT venta FROM ml_notas_ocultas WHERE conexion_id = $1 ORDER BY creado_at DESC LIMIT 1`, [c.id])
      if (!o) continue
      const { notas, error } = await leerNotas(db, c.id, o.venta)
      const ultima = notas[notas.length - 1]
      if (error || !ultima) continue
      await tocarEnML(db, c.id, o.venta, ultima, 'PUT', ultima.texto)
      await db.query(`UPDATE ml_conexiones SET notas_solo_crear_at = NULL WHERE id = $1`, [c.id])
      console.log('[notas ML] cuenta', c.nickname, ': MercadoLibre volvió a dejar editar notas; se edita normal otra vez')
    } catch (e) {
      if (!esSoloCrear(e)) console.warn('[notas ML] prueba diaria', c.nickname, e instanceof Error ? e.message : e)
    }
  }
}

/** Texto único de las notas (para la copia en la bandeja y para Ventas). */
export const unirNotas = (notas: NotaML[]) => notas.map(n => n.texto.trim()).filter(Boolean).join(' · ') || null

/** Guarda la copia de las notas en la conversación (si existe). */
export async function copiarNotas(db: Pool, venta: string, notas: NotaML[]) {
  // 19-11: por número (usa el índice); antes pack_id::text recorría toda la tabla. Si no es un número, no toca nada.
  await db.query(`UPDATE ml_conversaciones SET notas = $2, notas_at = NOW()
                  WHERE pack_id = (CASE WHEN $1::text ~ '^[0-9]{1,18}$' THEN $1::text::bigint END)`, [venta, unirNotas(notas)])
}

/** A qué cuenta conectada pertenece una venta: primero por su conversación, si no
 *  preguntando a ML en cada cuenta (como orden y como pack). */
export async function conexionDeVenta(db: Pool, venta: string): Promise<number | null> {
  if (!/^\d+$/.test(venta)) return null
  const { rows: [c] } = await db.query(
    `SELECT c.conexion_id FROM ml_conversaciones c JOIN ml_conexiones x ON x.id = c.conexion_id
     WHERE c.pack_id::text = $1 AND x.estado = 'activa'`, [venta])
  if (c) return c.conexion_id
  const { rows: cuentas } = await db.query(`SELECT id FROM ml_conexiones WHERE estado = 'activa' ORDER BY id`)
  for (const x of cuentas) {
    for (const ruta of [`/orders/${venta}`, `/packs/${venta}`]) {
      try { await mlFetch(db, x.id, ruta); return x.id }
      catch (e) { if (!(e instanceof ErrorML && [401, 403, 404].includes(e.status))) throw e }
    }
  }
  return null
}

/** Deja en ML el texto de la nota de la venta (lo que se escribió en Ventas, el último paso):
 *  queda UNA nota con ese texto (se cambia la más reciente y se borran las demás, cuyo texto
 *  ya venía incluido al traerlas a la venta); si no hay, se crea. Vacío = no toca nada.
 *  Devuelve si quedó en ML (false = venta de ninguna cuenta conectada). */
export async function sincronizarNotaDeVenta(db: Pool, venta: string, texto: string, conexion?: number | null) {
  const t = texto.trim()
  if (!t) return false
  const conexionId = conexion ?? await conexionDeVenta(db, venta)
  if (!conexionId) return false
  const { notas, error } = await leerNotas(db, conexionId, venta)
  if (error) throw new Error(error)                 // sin leer, crear una nota podría duplicarla
  if (unirNotas(notas) === t) return true
  const ultima = notas[notas.length - 1]
  if (ultima) {
    await editarNota(db, conexionId, venta, ultima, t)
    for (const n of notas.slice(0, -1)) await borrarNota(db, conexionId, venta, n)
  } else await crearNota(db, conexionId, venta, t)
  // ML tarda unos segundos en mostrar el cambio: la copia de la bandeja queda con lo escrito.
  await db.query(`UPDATE ml_conversaciones SET notas = $2, notas_at = NOW() WHERE pack_id::text = $1`, [venta, t])
  return true
}

/** Las notas de ML de una venta, en un solo texto (para traerlas al cargar la venta). */
export async function notaDeVentaEnML(db: Pool, venta: string) {
  const conexionId = await conexionDeVenta(db, venta)
  if (!conexionId) return null
  const { notas } = await leerNotas(db, conexionId, venta)
  await copiarNotas(db, venta, notas)
  return unirNotas(notas)
}

/** Ventas → al guardar una venta de ML (BORRADOR o editada), su nota y la de ML quedan iguales:
 *   - si la venta trae nota nueva o cambiada → se escribe en ML (Ventas es el último paso);
 *   - si la venta no tiene nota (ni tenía) → se trae la de ML (la que se dejó en Mensajes).
 *  Borrar la nota en Ventas NO borra la de ML. Nunca hace fallar el guardado (máx. ~6 s). */
export async function notaAlGuardarVenta(db: Pool, saleId: number | string, venta: string, nota: string | null, antes: string | null) {
  if (!/^\d+$/.test(venta)) return null          // LOCAL-… y números raros: no son de ML
  const actual = nota?.trim() ?? ''
  const trabajo = (async () => {
    if (actual && actual !== (antes?.trim() ?? '')) {
      await sincronizarNotaDeVenta(db, venta, actual)
      return null
    }
    if (actual || antes?.trim()) return null
    const deML = await notaDeVentaEnML(db, venta)
    if (!deML) return null
    await db.query(`UPDATE sales SET notes = $2 WHERE id = $1 AND COALESCE(TRIM(notes), '') = ''`, [saleId, deML])
    return deML
  })()
  const tope = new Promise<null>(r => setTimeout(() => r(null), 6000))
  try { return await Promise.race([trabajo.catch(e => { console.error('[notas ML]', venta, e); return null }), tope]) }
  catch { return null }
}

/** 12-11 (el dueño): ML no avisa cuando se escribe una nota y «Traer ML» no las trae (vienen aparte, venta por venta).
 *  Pagos ME / Por confirmar relee en segundo plano las notas de las ventas de su lista cuya copia tiene más de
 *  `edadMin` minutos (máx. 60 por vez, de a 6). Solo lee. Devuelve qué ventas tienen nota ahora (las releídas). */
export async function refrescarNotasVentas(db: Pool, numeros: string[], edadMin = 5) {
  const validos = [...new Set(numeros.filter(n => /^\d{1,18}$/.test(n)))].slice(0, 300)
  if (!validos.length) return {} as Record<string, boolean>
  const { rows } = await db.query<{ numero: string; conexion_id: number }>(
    `SELECT v.numero, o.conexion_id FROM unnest($1::text[]) AS v(numero)
     CROSS JOIN LATERAL (SELECT o.conexion_id, max(o.notas_at) AS notas_at FROM ml_ordenes o
                         WHERE o.id = v.numero::bigint OR o.pack_id = v.numero::bigint GROUP BY o.conexion_id LIMIT 1) o
     LEFT JOIN ml_conversaciones c ON c.pack_id = v.numero::bigint
     WHERE GREATEST(o.notas_at, c.notas_at) IS NULL OR GREATEST(o.notas_at, c.notas_at) < NOW() - make_interval(mins => $2)
     LIMIT 60`, [validos, edadMin])
  const tiene: Record<string, boolean> = {}
  // 19-11 (rapidez): de ML se lee de a 6 como antes, pero se guarda TODO junto al final (antes 2-3 consultas por venta,
  // ~240 por lista, y la de conversaciones comparaba pack_id como texto: recorría toda la tabla cada vez).
  const leidas: { numero: string; texto: string | null }[] = []
  const uno = async (r: { numero: string; conexion_id: number }) => {
    const { notas, error } = await leerNotas(db, r.conexion_id, r.numero)
    if (error) return
    leidas.push({ numero: r.numero, texto: unirNotas(notas) })
  }
  for (let i = 0; i < rows.length; i += 6) {
    await Promise.all(rows.slice(i, i + 6).map(r => uno(r).catch(e => console.error('[notas ML]', r.numero, e instanceof Error ? e.message : e))))
  }
  if (!leidas.length) return tiene
  const nums = leidas.map(l => l.numero), textos = leidas.map(l => l.texto)
  try {
    await db.query(`UPDATE ml_conversaciones c SET notas = v.texto, notas_at = NOW()
                    FROM unnest($1::text[], $2::text[]) AS v(numero, texto) WHERE c.pack_id = v.numero::bigint`, [nums, textos])
    await db.query(`UPDATE ml_ordenes o SET notas = v.texto, notas_at = NOW()
                    FROM unnest($1::text[], $2::text[]) AS v(numero, texto) WHERE o.id = v.numero::bigint`, [nums, textos])
    await db.query(`UPDATE ml_ordenes o SET notas = v.texto, notas_at = NOW()
                    FROM unnest($1::text[], $2::text[]) AS v(numero, texto) WHERE o.pack_id = v.numero::bigint`, [nums, textos])
    for (const l of leidas) tiene[l.numero] = !!l.texto
  } catch (e) { console.error('[notas ML] guardar', e instanceof Error ? e.message : e) }
  return tiene
}
