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
    // Una vez por día en cada copia: fuera lo de más de 12 meses (índice por día: es instantáneo).
    const hoy = new Date().toISOString().slice(0, 10)
    if (limpiadoDia !== hoy) {
      limpiadoDia = hoy
      await dbGlobal().query(`DELETE FROM uso_eventos WHERE dia < CURRENT_DATE - 365`)
    }
  } catch (err) {
    if (ahora - ultimoError > 60_000) { ultimoError = ahora; console.error('[USO] no se pudo anotar:', (err as Error).message) }
  }
}
