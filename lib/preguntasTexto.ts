import { variablesSinDato } from '@/lib/variablesTexto'
// ── Respuestas rápidas (app_settings `preguntas_plantillas`, JSON) ─────────
// Como las de MercadoLibre, con una condición opcional de precio del producto (USD):
// p. ej. "desde $3" → envío gratis; "menos de $3" → mínimo 2 unidades.
export interface Plantilla {
  /** Fijo aunque cambie el título: con él se cuentan sus usos (respuestas_origen.plantilla). */
  id?: string
  titulo: string; texto: string; precio_desde?: number | null; precio_hasta?: number | null
  /** Palabras propias que la activan (además de los temas que el sistema reconoce), p. ej. ["mrw"]. */
  palabras?: string[] | null
  /** Se publica sola cuando aplica (paso 4): solo si el vendedor la activó. */
  auto?: boolean
}

/** Id de una respuesta rápida: el guardado o, en las viejas, uno derivado del título. */
export const idPlantilla = (p: Pick<Plantilla, 'id' | 'titulo'>) =>
  p.id || 't_' + p.titulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40)

export function leerPlantillas(json: string | null | undefined): Plantilla[] {
  try {
    const v = JSON.parse(json ?? '[]')
    return Array.isArray(v)
      ? v.filter(p => p && typeof p.titulo === 'string' && typeof p.texto === 'string').map(p => ({ ...p, id: idPlantilla(p) }))
      : []
  } catch { return [] }
}

/** ¿La plantilla aplica a un producto de este precio? (sin precio conocido: aplica si no tiene condición) */
export function plantillaAplica(p: Plantilla, precio: number | null) {
  const desde = p.precio_desde ?? null, hasta = p.precio_hasta ?? null
  if (desde === null && hasta === null) return true
  if (precio === null) return false
  return (desde === null || precio >= desde) && (hasta === null || precio < hasta)
}

export function condicionPlantilla(p: Plantilla) {
  const d = p.precio_desde ?? null, h = p.precio_hasta ?? null
  if (d !== null && h !== null) return `productos de $${d} a menos de $${h}`
  if (d !== null) return `productos desde $${d}`
  if (h !== null) return `productos de menos de $${h}`
  return 'cualquier producto'
}

// ── Revisión del texto antes de enviarlo ───────────────────────────────────
// Dos niveles (corregido 2026-10-01 con la experiencia del dueño en MLV):
//   bloqueantes → correos, teléfonos, redes sociales: ML los borra; no se deja publicar.
//   avisos      → links que NO son de MercadoLibre: ML a veces los deja y a veces no (en la
//                 mensajería se rechazó Facebook, pasaron YouTube y Telegram). Se avisa,
//                 se puede publicar igual, y la relectura dice si ML la borró.
// Los links de MercadoLibre (artículo, listado, tienda) se permiten siempre.
const URL_RE = /(https?:\/\/[^\s]+|www\.[^\s]+|\b[\w-]+(\.[\w-]+)*\.(com|net|org|ve|co|ly|me|io|app|link)\b(\/[^\s]*)?)/gi
const ES_ML = /(^|\.|\/\/)(mercadolibre\.com(\.ve|\.co|\.ar|\.mx)?|mercadolibre\.co|meli\.la|mlstatic\.com)(\/|$|\b)/i
const ES_AGENCIA = /(^|\.|\/\/)(zoom\.red|tealca\.com)(\/|$|\b)/i

// `mensaje` = postventa (Mensajes): en MLV ahí SÍ se permiten teléfonos (pago móvil, etc.).
// Las preguntas son públicas y ML rechaza cualquier teléfono.
export function revisarTexto(t: string, tipo: 'pregunta' | 'mensaje' = 'pregunta'): { bloqueantes: string[]; avisos: string[] } {
  const bloqueantes: string[] = []
  const avisos: string[] = []
  const s = t.trim()
  if (!s) bloqueantes.push('La respuesta está vacía')
  if (s.length > 2000) bloqueantes.push('Pasa de 2000 caracteres (límite de MercadoLibre)')
  // Variables de respuestas rápidas sin su dato (lib/variablesTexto.ts): nunca sale un "{precio}" a ML.
  const sinDato = variablesSinDato(s)
  if (sinDato.length) bloqueantes.push(`Falta el dato de ${sinDato.join(', ')}: escríbelo a mano`)
  // Correos: en preguntas (públicas) ML los borra; en la mensajería postventa de MLV sí pasan (el dueño mandó uno
  // el 30-10). En mensajes ni bloquean ni cuentan como link ("gmail.com").
  const sinCorreos = tipo === 'mensaje' ? s.replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, ' ') : s
  const urls = sinCorreos.match(URL_RE) ?? []
  // Sin los links ni los códigos de publicación: así MLV-1011813036 no parece un teléfono.
  const sinUrls = sinCorreos.replace(URL_RE, ' ').replace(/\bM[A-Z]{2}-?\d+\b/g, ' ')
  // 16-12: el link de rastreo de ZOOM / TEALCA (atajo #guia de Mensajes) pasa sin aviso en la mensajería postventa.
  const permitido = (u: string) => ES_ML.test(u) || (tipo === 'mensaje' && ES_AGENCIA.test(u))
  if (urls.some(u => !permitido(u))) avisos.push('Tiene un link que no es de MercadoLibre: puede que ML no lo deje publicar')
  if (tipo === 'pregunta' && /[\w.+-]+@[\w-]+\.[\w.]+/.test(s)) bloqueantes.push('Tiene un correo')
  if (tipo === 'pregunta' && /(\+?\d[\d\s().-]{8,}\d)/.test(sinUrls.replace(/\b\d{1,3}([.,]\d{3})+([.,]\d+)?\b/g, ''))) bloqueantes.push('Parece tener un número de teléfono')
  // Redes sociales: en preguntas (públicas) se bloquea; en la mensajería postventa de MLV sí pasan
  // (p. ej. "al whatsapp 0414…"), así que solo se avisa (decisión del dueño, 2026-10-05).
  if (/\b(whats\s*app|wasap|instagram|insta|facebook|telegram|tiktok)\b|(^|\s)@\w{3,}/i.test(sinUrls)) {
    if (tipo === 'mensaje') avisos.push('Menciona una red social: MercadoLibre a veces modera estos mensajes')
    else bloqueantes.push('Menciona redes sociales o un usuario de contacto')
  }
  return { bloqueantes, avisos }
}

/** Lo que impide publicar (compatibilidad: los avisos no bloquean). */
export function problemasDelTexto(t: string, tipo: 'pregunta' | 'mensaje' = 'pregunta'): string[] {
  return revisarTexto(t, tipo).bloqueantes
}
