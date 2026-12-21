// Día de despacho calculado por el sistema (22-12, el dueño: «la IA mejore para todos»). Con HOY y lo que el vendedor
// cargó en Mi IA → Despacho (días, hora de corte o plazo), sin IA. Se le pasa a la IA de Mensajes como un dato más
// («DÍA DE DESPACHO: …») para que diga el día concreto, como contesta el equipo («sale mañana miércoles»), y el verificador
// lo acepta porque está escrito. Si algo no se entiende (días en texto libre raros, hora por agencia distinta, un feriado
// cerca), devuelve null y la IA contesta como antes: nunca inventa un día.
// Solo Venezuela por ahora: Colombia mueve sus festivos a lunes y no tenemos ese calendario.
import type { MiIA } from '@/lib/miIA'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const sinTildes = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const IDX: Record<string, number> = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 }

// Feriados de Venezuela con fecha fija (MM-DD) + los días alrededor de fin de año. Carnaval y Semana Santa cambian cada año:
// van por fecha exacta. Cerca de cualquiera de estos (hoy o el día calculado), no se da día.
const FIJOS = new Set(['01-01', '04-19', '05-01', '06-24', '07-05', '07-24', '10-12', '12-24', '12-25', '12-31'])
const MOVILES = new Set(['2027-02-08', '2027-02-09', '2027-03-25', '2027-03-26', '2028-02-28', '2028-02-29', '2028-04-13', '2028-04-14'])
const esFeriado = (f: string) => FIJOS.has(f.slice(5)) || MOVILES.has(f)

/** Días de la semana (0 = domingo) a partir del texto libre de Mi IA. null si no se entiende. */
export function diasDeDespacho(texto: string | undefined, sabados?: boolean): Set<number> | null {
  const t = sinTildes(texto ?? '')
  if (!t.trim()) return null
  const s = new Set<number>()
  const rango = t.match(/(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s*(?:a|al|hasta)\s*(lunes|martes|miercoles|jueves|viernes|sabado|domingo)/)
  if (rango) {
    const a = IDX[rango[1]], b = IDX[rango[2]]
    for (let i = a; ; i = (i + 1) % 7) { s.add(i); if (i === b) break }
  } else {
    for (const [k, v] of Object.entries(IDX)) if (new RegExp(`\\b${k}`).test(t)) s.add(v)
  }
  if (!s.size) return null
  if (sabados === true) s.add(6)
  if (sabados === false) s.delete(6)
  s.delete(0)
  return s.size ? s : null
}

const HORA = /^(\d{1,2}):(\d{2})$/
function partes(fecha: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short' })
    .formatToParts(fecha).map(x => [x.type, x.value]))
  return { ymd: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) }
}
const masDias = (ymd: string, n: number) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const diaSemana = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay()

/** La línea para la IA, o null si no se puede calcular con certeza. `ahora` = el momento del mensaje (en la prueba, el de entonces). */
export function lineaDiaDespacho(d: MiIA['despacho'] | undefined, pais: string, tz: string, ahora = new Date()): string | null {
  if (pais !== 'VE' || !d) return null
  const dias = diasDeDespacho(d.dias, d.sabados)
  if (!dias) return null
  // Hora por agencia distinta: hoy el texto de Mi IA ya lo explica por agencia; no se elige una.
  if (d.cortes?.length && new Set(d.cortes.map(x => x.corte)).size > 1) return null
  const corte = d.corte && HORA.test(d.corte) ? d.corte.match(HORA)! : null
  const { ymd: hoy, min } = partes(ahora, tz)
  // Feriado hoy, mañana o pasado: no se da día (fin de año, carnaval, Semana Santa…).
  if ([0, 1, 2].some(n => esFeriado(masDias(hoy, n)))) return null
  const habil = (f: string) => dias.has(diaSemana(f)) && !esFeriado(f)
  const siguiente = (desde: string, n: number) => { let f = desde; for (let k = 0; k < n; ) { f = masDias(f, 1); if (habil(f)) k++ } return f }
  let sale: string, condicion: string
  if (corte) {
    const limite = Number(corte[1]) * 60 + Number(corte[2])
    if (habil(hoy) && min < limite) { sale = hoy; condicion = `si el pago y el formulario quedan completos antes de las ${corte[1]}:${corte[2]} de hoy` }
    else { sale = siguiente(hoy, 1); condicion = `si el pago y el formulario quedan completos ahora (${habil(hoy) ? `ya pasó la hora de corte de las ${corte[1]}:${corte[2]}` : 'hoy no se despacha'})` }
  } else if (d.plazo === 0) {
    if (!habil(hoy)) { sale = siguiente(hoy, 1) } else sale = hoy
    condicion = 'si el pago y el formulario quedan completos hoy'
  } else if (d.plazo && d.plazo > 0) {
    sale = siguiente(hoy, d.plazo); condicion = 'si el pago y el formulario quedan completos hoy'
  } else return null
  const dif = Math.round((Date.parse(`${sale}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86400000)
  if (dif > 6) return null
  const nombre = DIAS[diaSemana(sale)]
  const cuando = dif === 0 ? `hoy ${nombre}` : dif === 1 ? `mañana ${nombre}` : `el ${nombre} ${Number(sale.slice(8))}`
  return `DÍA DE DESPACHO (calculado por el sistema con HOY y los días y la hora de despacho del vendedor): ${condicion}, sale ${cuando}. Úsalo tal cual si dice cuándo sale el envío; si en la CONVERSACIÓN el vendedor ya le dio otro día, manda lo del vendedor.`
}
