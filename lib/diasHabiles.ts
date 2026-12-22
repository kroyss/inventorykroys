// Cuándo avisar un vencimiento (22-12-2026, el dueño: «hay gente que entra viernes y luego lunes»). Se avisa 3 días HÁBILES
// antes (lunes a viernes; los feriados no se miran), así quien no entra el fin de semana siempre lo ve antes de que venza.
// Fechas = texto 'YYYY-MM-DD' (hora Caracas, como todos los vencimientos). Sin base ni reloj: se prueba en scripts/sim-avisos.ts.
const mover = (f: string, dias: number) => { const d = new Date(`${f}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + dias); return d.toISOString().slice(0, 10) }
const dia = (f: string) => new Date(`${f}T12:00:00Z`).getUTCDay()   // 0 = domingo
const habil = (f: string) => dia(f) !== 0 && dia(f) !== 6

export const DIAS_HABILES_AVISO = 3
export const diaSiguiente = (f: string) => mover(f, 1)
export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 864e5)

/** Primer día en que se avisa: el tercer día hábil antes del vencimiento. */
export function inicioAviso(vence: string) {
  let f = vence
  for (let n = 0; n < DIAS_HABILES_AVISO;) { f = mover(f, -1); if (habil(f)) n++ }
  return f
}
export const enAviso = (vence: string, hoy: string) => hoy <= vence && hoy >= inicioAviso(vence)

/** Urgente: hoy o mañana; y desde el viernes si vence domingo o lunes. */
export function esUrgente(vence: string, hoy: string) {
  const q = diasEntre(hoy, vence)
  if (q < 0) return false
  return q <= 1 || (dia(vence) === 0 && q <= 2) || (dia(vence) === 1 && q <= 3)
}

/** Día del correo «vence en 3 días»; si cae sábado o domingo, sale el viernes. */
export function diaCorreo(vence: string) {
  let f = mover(vence, -3)
  while (!habil(f)) f = mover(f, -1)
  return f
}

const SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`
/** «hoy», «mañana», «el domingo» (urgente) o «el 28/12». */
export function cuandoVence(vence: string, hoy: string) {
  const q = diasEntre(hoy, vence)
  return q === 0 ? 'hoy' : q === 1 ? 'mañana' : esUrgente(vence, hoy) ? `el ${SEMANA[dia(vence)]}` : `el ${ddmm(vence)}`
}
