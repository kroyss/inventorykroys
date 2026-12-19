import { z } from 'zod'

// Mi IA (06-11): el esquema del cuestionario (lo valida el PUT de /api/mi-ia y la sugerencia de la IA, lib/miIASugerir.ts).
const txt = (max = 300) => z.string().trim().max(max).optional()
const HORA = /^\d{1,2}:\d{2}( ?[ap]m)?$/i
export const ZONA_MAX = 100
export const EsquemaMiIA = z.object({
  version: z.literal(1),
  tono: z.object({ saludo: txt(60), despedida: txt(60), trato: z.enum(['tu', 'usted']).optional(), persona: z.enum(['nosotros', 'yo']).optional() }).optional(),
  oferta: z.object({ texto: txt(300), cuando: z.enum(['siempre', 'primera', 'precio']).optional() }).optional(),
  pago: z.object({
    tasa: txt(80), medios: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    divisas: z.object({ pct: z.number().min(0).max(90), medios: z.array(z.string().trim().max(40)).max(12).optional() }).nullable().optional(),
  }).optional(),
  envio: z.object({
    agencias: z.array(z.object({ nombre: z.string().trim().min(1).max(40), gratis: z.boolean() })).max(12).optional(),
    minimo: z.object({ precioMenor: z.number().positive().max(1000), unidades: z.number().int().min(2).max(50) }).nullable().optional(),
  }).optional(),
  despacho: z.object({ dias: txt(80), corte: z.string().regex(HORA).nullable().optional(), sabados: z.boolean().optional(), plazo: z.number().int().min(0).max(30).nullable().optional(),
    // 18-12 (pedido de una clienta): hora de corte distinta por agencia (ZOOM 9:00, TEALCA 15:00). Vacío = la misma para todas.
    cortes: z.array(z.object({ agencia: z.string().trim().min(1).max(40), corte: z.string().regex(HORA) })).max(12).optional() }).optional(),
  // 18-12: zona hasta 100 letras (antes 80; el campo muestra el contador).
  ubicacion: z.object({ zona: txt(ZONA_MAX), decir: z.boolean().optional(), retiro: z.enum(['no', 'acuerdo', 'horario']).optional(), retiroHorario: txt(80),
    retiroContacto: txt(150), retiroComo: txt(200) }).optional(),   // 21-11: solo para Mensajes
  factura: z.object({ tipo: z.enum(['fiscal', 'nota', 'no']).optional(), garantiaDias: z.number().int().min(0).max(3650).nullable().optional(), garantiaNoCubre: txt(150) }).optional(),
  desconocido: z.array(z.enum(['verificar', 'preguntar', 'recomendar', 'persona'])).max(4).optional(),
  persona: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  postventa: z.object({ pasos: z.array(z.string().trim().min(1).max(80)).max(6).optional(), datosPago: txt(400), noAplica: z.boolean().optional(),
    // 21-11: sin estos dos el PUT los descartaba (zod saca lo que no conoce) y el embalaje nunca quedaba guardado.
    mandaDatos: z.boolean().optional(), embalaje: z.object({ cobra: z.boolean(), monto: txt(80), incluye: txt(150) }).optional() }).optional(),
  cambios: z.object({ acepta: z.enum(['si', 'falla', 'no']).optional(), motivos: z.array(z.enum(['falla', 'error', 'cambio'])).max(3).optional(), dias: z.number().int().min(0).max(365).nullable().optional(),
    envio: z.enum(['comprador', 'nosotros', 'depende']).optional() }).optional(),
  negocio: z.object({ mayor: z.enum(['escribir', 'mismo']).optional(), mayorDesde: z.number().int().min(2).max(100000).nullable().optional(),
    regateo: z.enum(['fijo', 'consultar']).optional(), apartar: z.enum(['no', 'si']).optional(), apartarHoras: z.number().int().min(1).max(720).nullable().optional() }).optional(),
  atencion: z.object({ horario: txt(120) }).optional(),
  // 02-12: «Correcciones de mi equipo» admite 6.000 letras (lib/miIAPruebas.ts, LARGO_CORRECCIONES); las demás secciones 1.500.
  extras: z.array(z.object({ titulo: z.string().trim().min(1).max(60), texto: z.string().trim().min(1).max(6000), palabras: txt(200), siempre: z.boolean().optional() })
    .refine(x => x.titulo === 'Correcciones de mi equipo' || x.texto.length <= 1500, { message: 'Cada sección de Información extra admite hasta 1.500 letras', path: ['texto'] })).max(12).optional(),
  extrasNoAplica: z.boolean().optional(),
  catalogo: z.boolean().optional(),
})
export type EntradaMiIA = z.infer<typeof EsquemaMiIA>

// 18-12 (nada falla en silencio, en palabras): el error de zod llegaba crudo a la pantalla («too_big», «maximum»…).
const TEMAS: Record<string, string> = {
  tono: 'Tono', oferta: 'Oferta', pago: 'Pago', envio: 'Envío', despacho: 'Despacho', ubicacion: 'Ubicación y retiro',
  factura: 'Factura y garantía', postventa: 'Después de la compra', cambios: 'Cambios y devoluciones', negocio: 'Al mayor, rebajas y apartados',
  atencion: 'Horario de atención', extras: 'Información extra', persona: 'Siempre una persona',
}
const CAMPOS: Record<string, string> = {
  zona: 'ciudad y zona', retiroHorario: 'horario de retiro', retiroContacto: 'contacto para el retiro', retiroComo: 'cómo se coordina el retiro',
  dias: 'días de despacho', corte: 'hora de corte', cortes: 'hora por agencia', saludo: 'saludo', despedida: 'despedida', texto: 'texto',
  tasa: 'tasa', medios: 'medios de pago', nombre: 'nombre de la agencia', agencia: 'agencia', garantiaNoCubre: 'qué no cubre la garantía',
  datosPago: 'datos para pagar', monto: 'monto del embalaje', incluye: 'qué incluye el embalaje', horario: 'horario', titulo: 'título',
  palabras: 'palabras', pasos: 'pasos',
}
/** Mensaje en palabras para el primer error del cuestionario (ej. «Ubicación y retiro → ciudad y zona: admite hasta 100 letras (tienes 112).»). */
export function errorMiIA(err: z.ZodError, cuerpo: unknown): string {
  const i = err.issues[0]
  if (!i) return 'No se pudo guardar: revisa los datos.'
  const camino = i.path.map(String)
  const tema = TEMAS[camino[0]] ?? camino[0]
  const campo = [...camino].reverse().find(k => isNaN(Number(k)) && k !== camino[0])
  const donde = campo ? `${tema} → ${CAMPOS[campo] ?? campo}` : tema
  let valor: unknown = cuerpo
  for (const k of camino) valor = valor && typeof valor === 'object' ? (valor as Record<string, unknown>)[k] : undefined
  const largo = typeof valor === 'string' ? valor.trim().length : null
  const max = 'maximum' in i ? Number(i.maximum) : null
  const que = i.code === 'too_big' && max !== null
    ? (largo !== null ? `admite hasta ${max} letras (tienes ${largo})` : `admite hasta ${max}`)
    : i.code === 'too_small' ? 'no puede quedar vacío'
    : i.code === 'invalid_format' ? 'el formato no es válido'
    : 'el dato no es válido'
  const otros = err.issues.length > 1 ? ` (y ${err.issues.length - 1} dato${err.issues.length === 2 ? '' : 's'} más para revisar)` : ''
  return `${donde}: ${que}${otros}. Corrígelo y vuelve a guardar.`
}
