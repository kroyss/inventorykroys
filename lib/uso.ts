import { dbGlobal } from '@/lib/db'
import { ACCIONES_USO } from '@/lib/usoNombres'

// Quién usa qué (06-12-2026, el dueño, mig. 211): anota cada pantalla que abre cada usuario y los momentos clave.
// Pensado para NO pesar: una fila por usuario + pantalla + día (UPSERT), y la misma pantalla del mismo usuario no se
// vuelve a escribir antes de 3 minutos (memoria de esta copia). Si la base falla, se loguea [USO] y la pantalla del
// cliente sigue igual (nunca espera esto: lo manda components/layout/RegistroUso.tsx con sendBeacon).

const ESPERA_MS = 3 * 60_000
const vistos = new Map<string, number>()
let limpiadoDia = ''
let ultimoError = 0

/** Dirección guardable: sin números de orden/publicación (→ :id) y solo ?tab= o ?vista=. null = no se guarda. */
export function normalizarRuta(path: string, search: string): string | null {
  if (typeof path !== 'string' || !path.startsWith('/') || path.length > 200) return null
  let p = path.replace(/\/+$/, '') || '/'
  p = p.split('/').map(s => /^\d+$|^[A-Z]{3}\d+$|^[0-9a-f-]{16,}$/i.test(s) ? ':id' : s).join('/')
  if (p.startsWith('/plataforma') || p.startsWith('/demo') || p.startsWith('/api')) return null
  const q = new URLSearchParams(typeof search === 'string' ? search.slice(0, 300) : '')
  const tab = q.get('tab') ?? q.get('vista')
  const clave = tab && /^[a-z0-9_-]{1,30}$/i.test(tab) ? `${p}?${q.has('tab') ? 'tab' : 'vista'}=${tab}` : p
  return clave.slice(0, 120)
}

export function accionValida(k: unknown): k is string {
  return typeof k === 'string' && Object.prototype.hasOwnProperty.call(ACCIONES_USO, k)
}

export async function anotarUso(empresaId: number, userId: number, tipo: 'vista' | 'accion', clave: string) {
  const llave = `${userId}|${empresaId}|${tipo}|${clave}`
  const ahora = Date.now()
  if (ahora - (vistos.get(llave) ?? 0) < ESPERA_MS) return
  vistos.set(llave, ahora)
  if (vistos.size > 20_000) vistos.clear()
  try {
    await dbGlobal().query(
      `INSERT INTO uso_eventos (empresa_id, user_id, tipo, clave, dia)
       VALUES ($1, $2, $3, $4, (NOW() AT TIME ZONE 'America/Caracas')::date)
       ON CONFLICT (empresa_id, user_id, tipo, clave, dia) DO UPDATE SET veces = uso_eventos.veces + 1, ultima = NOW()`,
      [empresaId, userId, tipo, clave])
    await limpiarUso()
  } catch (err) {
    if (ahora - ultimoError > 60_000) { ultimoError = ahora; console.error('[USO] no se pudo anotar:', (err as Error).message) }
  }
}

// Una vez por día en cada copia: fuera lo de más de 12 meses (los clics, de más de 6) — índice por día: es instantáneo.
async function limpiarUso() {
  const hoy = new Date().toISOString().slice(0, 10)
  if (limpiadoDia === hoy) return
  limpiadoDia = hoy
  await dbGlobal().query(`DELETE FROM uso_eventos WHERE dia < CURRENT_DATE - 365 OR (tipo IN ('clic', 'boton') AND dia < CURRENT_DATE - 180)`)
}

// ── Gestor de eventos: clics por botón (21-12-2026, mig. 232) ────────────────────────────────────────────────────────
// El navegador junta los clics y manda un solo lote (components/layout/RegistroClics.tsx). Aquí: un solo INSERT por
// lote, con tope por minuto y por día para que ni un error ni un abuso llenen la tabla. Nunca lanza.
const MAX_LOTES_MIN = 30          // lotes por usuario por minuto
const MAX_BOTONES_DIA = 600       // botones distintos por usuario por día
const ritmo = new Map<number, { desde: number; n: number }>()
const distintos = new Map<string, Set<string>>()

/** Etiqueta guardable: sin saltos ni caracteres de control, máx. 40. null = se descarta. */
export function etiquetaValida(e: unknown): string | null {
  if (typeof e !== 'string') return null
  // eslint-disable-next-line no-control-regex
  const t = e.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40)
  return t.length ? t : null
}

export async function anotarClics(empresaId: number, userId: number, lote: [string, string, number][], tipo: 'clic' | 'boton' = 'clic') {
  try {
    const ahora = Date.now()
    const r = ritmo.get(userId)
    if (!r || ahora - r.desde > 60_000) ritmo.set(userId, { desde: ahora, n: 1 })
    else if (++r.n > MAX_LOTES_MIN) return
    if (ritmo.size > 5_000) ritmo.clear()

    const dia = new Date().toISOString().slice(0, 10)
    const llaveDia = `${userId}|${empresaId}|${dia}|${tipo}`
    let set = distintos.get(llaveDia)
    if (!set) { if (distintos.size > 5_000) distintos.clear(); set = new Set(); distintos.set(llaveDia, set) }

    const suma = new Map<string, number>()
    for (const [p, e, n] of lote) {
      const ruta = normalizarRuta(p, '')
      const etq = etiquetaValida(e)
      if (!ruta || !etq) continue
      const clave = `${ruta.slice(0, 78)}#${etq}`
      if (!set.has(clave) && set.size >= MAX_BOTONES_DIA) continue
      set.add(clave)
      suma.set(clave, tipo === 'boton' ? 1 : (suma.get(clave) ?? 0) + Math.max(1, Math.min(50, Math.trunc(n) || 1)))
    }
    if (!suma.size) return
    await dbGlobal().query(
      `INSERT INTO uso_eventos (empresa_id, user_id, tipo, clave, dia, veces)
       SELECT $1, $2, $5, t.k, (NOW() AT TIME ZONE 'America/Caracas')::date, t.n
       FROM unnest($3::text[], $4::int[]) AS t(k, n)
       ON CONFLICT (empresa_id, user_id, tipo, clave, dia) DO UPDATE SET veces = uso_eventos.veces + EXCLUDED.veces, ultima = NOW()`,
      [empresaId, userId, [...suma.keys()], [...suma.values()], tipo])
    await limpiarUso()
  } catch (err) {
    if (Date.now() - ultimoError > 60_000) { ultimoError = Date.now(); console.error('[USO] no se pudieron anotar clics:', (err as Error).message) }
  }
}

// ── Automatizaciones: cuántas veces corrió cada una (mig. 232, uso_automaticos) ─────────────────────────────────────
// anotarAuto('preguntas_ia', empresaId, { items: solas, fallos }) desde donde la automatización termina una pasada.
// Se junta en memoria y se escribe UNA vez cada 30 s (un solo INSERT para todo lo acumulado): el cron de cada minuto
// no suma carga. Solo anotar cuando la pasada HIZO algo (items o fallos > 0) o es una corrida diaria (siempre: true);
// una pasada vacía no se cuenta. Nunca lanza ni espera. Lo que quede sin escribir al reiniciar se pierde (es medición).
const pendientesAuto = new Map<string, { e: number; c: string; ej: number; it: number; fa: number }>()
let timerAuto: ReturnType<typeof setTimeout> | null = null

export function anotarAuto(clave: string, empresaId: number | null, r: { items?: number; fallos?: number; siempre?: boolean } = {}) {
  try {
    const it = Math.max(0, Math.trunc(r.items ?? 0) || 0)
    const fa = Math.max(0, Math.trunc(r.fallos ?? 0) || 0)
    if (!r.siempre && !it && !fa) return
    const e = empresaId ?? 0
    const k = `${e}|${clave}`
    const p = pendientesAuto.get(k) ?? { e, c: clave.slice(0, 60), ej: 0, it: 0, fa: 0 }
    p.ej++; p.it += it; p.fa += fa
    pendientesAuto.set(k, p)
    if (!timerAuto) {
      timerAuto = setTimeout(() => { timerAuto = null; void escribirAuto() }, 30_000)
      timerAuto.unref?.()
    }
  } catch { /* medir nunca rompe la automatización */ }
}

async function escribirAuto() {
  const filas = [...pendientesAuto.values()]
  pendientesAuto.clear()
  if (!filas.length) return
  try {
    await dbGlobal().query(
      `INSERT INTO uso_automaticos (empresa_id, clave, dia, ejecuciones, items, fallos)
       SELECT t.e, t.c, (NOW() AT TIME ZONE 'America/Caracas')::date, t.ej, t.it, t.fa
       FROM unnest($1::int[], $2::text[], $3::int[], $4::int[], $5::int[]) AS t(e, c, ej, it, fa)
       ON CONFLICT (empresa_id, clave, dia) DO UPDATE SET ejecuciones = uso_automaticos.ejecuciones + EXCLUDED.ejecuciones,
         items = uso_automaticos.items + EXCLUDED.items, fallos = uso_automaticos.fallos + EXCLUDED.fallos, ultima = NOW()`,
      [filas.map(x => x.e), filas.map(x => x.c), filas.map(x => x.ej), filas.map(x => x.it), filas.map(x => x.fa)])
    await dbGlobal().query(`DELETE FROM uso_automaticos WHERE dia < CURRENT_DATE - 365`).catch(() => {})
  } catch (err) {
    if (Date.now() - ultimoError > 60_000) { ultimoError = Date.now(); console.error('[USO] no se pudieron anotar automatizaciones:', (err as Error).message) }
  }
}
