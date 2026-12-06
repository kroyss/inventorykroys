// 06-12-2026 (el dueño: «que sea efectivo para todos»): medición de los frenos de la IA de Mensajes, sin que nadie marque nada.
// Cuando la IA frena, el equipo termina respondiendo. Se compara lo que mandó el equipo con lo que había propuesto la IA:
//   - «sobró»: el equipo mandó prácticamente lo mismo (el freno no hacía falta);
//   - «cambió»: el equipo mandó otra cosa (el freno pudo servir). Los textos fijos que van a muchos compradores
//     (bienvenida, guía, recordatorios) no cuentan como respuesta: se toma el siguiente mensaje del equipo;
//   - «sin respuesta»: nadie del equipo escribió en las 24 h siguientes.
// Por cada freno se cuenta también cuando fue el ÚNICO motivo: ahí la culpa es solo suya. Lo ve el dueño en
// Plataforma → Interno → «Frenos de la IA de Mensajes» (app/api/plataforma/frenos-mensajes).
import type { Pool } from 'pg'

export interface FilaFreno { motivo: string; frenadas: number; unico: number; sobro: number; sobroUnico: number; cambio: number; sinRespuesta: number }
export interface MedicionFrenos { frenadas: number; sobro: number; cambio: number; sinRespuesta: number; motivos: FilaFreno[] }

/** Nombre corto del freno: lo de antes de «:» («Verificador» se separa en sus tres tipos). */
export function claveMotivo(m: string) {
  const [a, b] = m.split(':').map(x => x.trim())
  // «Verificador: No está en los datos: …» → «Verificador: No está en los datos» (lo de después cambia en cada caso).
  if (a === 'Verificador' && b) return `Verificador: ${b.slice(0, 40)}`
  return a.slice(0, 80)
}

const VACIAS = new Set(['buenas', 'buenos', 'buen', 'dia', 'dias', 'tardes', 'noches', 'hola', 'orden', 'quedo', 'quedamos', 'gracias',
  'saludos', 'para', 'que', 'con', 'por', 'los', 'las', 'del', 'una', 'uno', 'sus', 'este', 'esta', 'esto', 'muy', 'mas', 'nos',
  'usted', 'ustedes', 'atento', 'atentos', 'estamos', 'gusto', 'perfecto', 'amigo', 'amiga', 'cliente', 'estimado', 'estimada'])
const palabras = (t: string) => new Set(t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/https?:\/\/\S+/g, ' link ').split(/[^a-z0-9]+/).filter(w => (w.length >= 3 || /\d/.test(w)) && !VACIAS.has(w)))
/** ¿El equipo mandó prácticamente lo mismo que propuso la IA? (las dos cubren al menos el 60 % de las palabras de la otra) */
export function mismoContenido(ia: string, equipo: string) {
  const a = palabras(ia), b = palabras(equipo)
  // El equipo solo se despidió («A su orden»): sobró si la IA también decía poco más que eso.
  if (!b.size) return a.size <= 3
  if (!a.size) return false
  let comun = 0
  for (const w of a) if (b.has(w)) comun++
  return comun / a.size >= 0.6 && comun / b.size >= 0.6
}

/** Frenadas de los últimos `dias` días en la empresa de la conexión (RLS). */
export async function medirFrenosEmpresa(db: Pick<Pool, 'query'>, dias = 7) {
  const { rows } = await db.query(
    `WITH plantillas AS (
       -- Textos LARGOS iguales mandados a 5 o más compradores (bienvenida, guía, recordatorios): no son la respuesta del
       -- equipo a ESTE mensaje; se toma el siguiente mensaje propio. Los cortos («A su orden») sí cuentan: son del equipo.
       SELECT left(texto, 60) AS p FROM ml_mensajes WHERE propio AND length(texto) >= 100 AND fecha > NOW() - make_interval(days => $1 + 2)
       GROUP BY 1 HAVING count(DISTINCT pack_id) >= 5)
     SELECT i.respuesta, i.motivos,
            (SELECT m.texto FROM ml_mensajes m
             WHERE m.pack_id = i.pack_id AND m.propio AND m.fecha > i.mensaje_at AND m.fecha < i.mensaje_at + INTERVAL '24 hours'
               -- la frase de escape y lo que mandó la IA después (otra respuesta automática) no son del equipo
               AND (i.escape_at IS NULL OR ABS(EXTRACT(EPOCH FROM (m.fecha - i.escape_at))) > 90)
               AND NOT EXISTS (SELECT 1 FROM ml_mensajes_ia j WHERE j.pack_id = i.pack_id AND j.enviada_at IS NOT NULL AND j.respuesta = m.texto)
               AND left(m.texto, 60) NOT IN (SELECT p FROM plantillas)
             ORDER BY m.fecha LIMIT 1) AS equipo
     FROM ml_mensajes_ia i
     WHERE i.estado = 'listo' AND i.decision = 'revisar' AND i.respuesta IS NOT NULL
       AND i.creado_at > NOW() - make_interval(days => $1)`, [dias])
  return rows.map(r => ({ motivos: (r.motivos ?? []) as string[], resultado:
    r.equipo == null ? 'sin' as const : mismoContenido(String(r.respuesta), String(r.equipo)) ? 'sobro' as const : 'cambio' as const }))
}

export function resumirFrenos(casos: { motivos: string[]; resultado: 'sin' | 'sobro' | 'cambio' }[]): MedicionFrenos {
  const mapa = new Map<string, FilaFreno>()
  for (const c of casos) {
    const claves = [...new Set(c.motivos.map(claveMotivo))]
    for (const k of claves) {
      const f = mapa.get(k) ?? { motivo: k, frenadas: 0, unico: 0, sobro: 0, sobroUnico: 0, cambio: 0, sinRespuesta: 0 }
      f.frenadas++
      if (claves.length === 1) f.unico++
      if (c.resultado === 'sobro') { f.sobro++; if (claves.length === 1) f.sobroUnico++ }
      else if (c.resultado === 'cambio') f.cambio++
      else f.sinRespuesta++
      mapa.set(k, f)
    }
  }
  return {
    frenadas: casos.length,
    sobro: casos.filter(c => c.resultado === 'sobro').length,
    cambio: casos.filter(c => c.resultado === 'cambio').length,
    sinRespuesta: casos.filter(c => c.resultado === 'sin').length,
    motivos: [...mapa.values()].sort((a, b) => b.frenadas - a.frenadas),
  }
}
