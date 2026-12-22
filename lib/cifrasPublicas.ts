// Cifras de la portada pública (22-12-2026, mig. 236): totales REALES de la base, sin las empresas internas. Se leen cada
// 5 minutos por copia del servidor, así suben solas durante el día. Si la consulta falla se usa la última lectura; si no
// hay ninguna, la portada no muestra el bloque (nunca un número inventado) y queda en el log.
import { dbGlobal } from '@/lib/db'

export interface Cifra { total: number; semana: number; texto: string }
let guardadas: { at: number; cifras: Cifra[] } | null = null

export async function cifrasPublicas(): Promise<Cifra[]> {
  if (guardadas && Date.now() - guardadas.at < 300_000) return guardadas.cifras
  try {
    const { rows: [c] } = await dbGlobal().query(`SELECT * FROM cifras_publicas()`)
    guardadas = { at: Date.now(), cifras: [
      { total: c.guias, semana: c.guias_7d, texto: 'guías procesadas' },
      { total: c.pagos, semana: c.pagos_7d, texto: 'pagos de MercadoEnvíos traídos solos' },
      { total: c.respuestas, semana: c.respuestas_7d, texto: 'respuestas escritas con IA' },
    ] }
    return guardadas.cifras
  } catch (e) {
    console.error('[inicio] cifras', e instanceof Error ? e.message : e)
    return guardadas?.cifras ?? []
  }
}
