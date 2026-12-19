// Mi IA (06-11-2026, plan acordado con el dueño): las REGLAS DEL NEGOCIO que usa la IA en Preguntas y en Mensajes,
// contestadas en un cuestionario paso a paso (núcleo de 10 pantallas) en vez de un texto libre.
//
// Tres cajones (cada dato vive en uno solo):
//   1. Mi IA (esto)                  → reglas del negocio: envío, pago, tono, límites. Manda en lo del negocio.
//   2. Respuestas rápidas / Al comprar → textos listos de cada módulo (ejemplo de cómo escribe el vendedor).
//   3. Lo de cada producto           → descripción, ficha, lo aprendido. Manda en lo del producto.
//
// Se guarda en app_settings.mi_ia (JSON, por empresa). Las "Políticas para la IA" (preguntas_politicas, texto libre)
// siguen valiendo: van después como "otras indicaciones". Sin mi_ia guardado, todo funciona como antes.
// En prueba solo con el módulo 'mi_ia' (SolucionesMC); la IA lo lee si está guardado.
import type { Pool } from 'pg'

export type Agencia = { nombre: string; gratis: boolean }

export interface MiIA {
  version: 1
  actualizado?: string
  tono?: { saludo?: string; despedida?: string; trato?: 'tu' | 'usted'; persona?: 'nosotros' | 'yo' }   // persona (10-11): cómo habla de sí
  oferta?: { texto?: string; cuando?: 'siempre' | 'primera' | 'precio' }
  pago?: { tasa?: string; medios?: string[]; divisas?: { pct: number; medios?: string[] } | null }
  envio?: { agencias?: Agencia[]; minimo?: { precioMenor: number; unidades: number } | null }
  despacho?: { dias?: string; corte?: string | null; sabados?: boolean; plazo?: number | null   // plazo (10-11): días hábiles hasta que sale
    /** 18-12: hora de corte por agencia (vacío o sin = la misma `corte` para todas). */
    cortes?: { agencia: string; corte: string }[] }
  /** retiroContacto / retiroComo (21-11, el dueño): teléfono o WhatsApp y cómo se coordina el retiro. SOLO en Mensajes
   *  (después de la compra, MLV lo permite); en Preguntas nunca (son públicas y ML borra los teléfonos). */
  ubicacion?: { zona?: string; decir?: boolean; retiro?: 'no' | 'acuerdo' | 'horario'; retiroHorario?: string; retiroContacto?: string; retiroComo?: string }
  factura?: { tipo?: 'fiscal' | 'nota' | 'no'; garantiaDias?: number | null; garantiaNoCubre?: string }
  /** Qué hace si no sabe un dato técnico, en orden de preferencia. */
  desconocido?: ('verificar' | 'preguntar' | 'recomendar' | 'persona')[]
  /** Temas que van siempre a una persona. */
  persona?: string[]
  postventa?: { pasos?: string[]; datosPago?: string; noAplica?: boolean   // noAplica: "no hace falta nada" (cuenta como completo)
    /** 21-11 (el dueño): ¿la IA puede mandar los datos para pagar cuando el comprador los pide? Sin guardar = sí si hay datos. */
    mandaDatos?: boolean
    /** 21-11 (el dueño): embalaje u otro adicional opcional. Sin guardar = «dato nuevo» (se avisa en Mi IA, no frena). */
    embalaje?: { cobra: boolean; monto?: string; incluye?: string }
  }
  // 07-11 (Fase 2 de docs/analisis-mercasist.md): temas que en VE se preguntan mucho y no tenían dónde ir.
  cambios?: { acepta?: 'si' | 'falla' | 'no'; motivos?: MotivoCambio[]; dias?: number | null; envio?: 'comprador' | 'nosotros' | 'depende' }
  negocio?: { mayor?: 'escribir' | 'mismo'; mayorDesde?: number | null; regateo?: 'fijo' | 'consultar'; apartar?: 'no' | 'si'; apartarHoras?: number | null }
  atencion?: { horario?: string }
  /** Información extra por secciones: la IA la recibe SOLO si la pregunta o el mensaje trata de eso (título o palabras). */
  extras?: { titulo: string; texto: string; palabras?: string; siempre?: boolean }[]   // siempre: indicaciones generales, van en todas
  extrasNoAplica?: boolean
  /** 10-11 (competencia): si no tiene lo que piden o no sabe cuál es, invita a ver el catálogo de la tienda. Sin guardar = sí. */
  catalogo?: boolean
}

export const MI_IA_KEY = 'mi_ia'

// Los temas del cuestionario y cuándo cuenta cada uno como completo (09-11: la respuesta automática de Preguntas y
// Mensajes solo se puede activar con TODOS completos; misma regla que el "te faltan N temas" de la pantalla).
export const TEMAS_MI_IA: { id: string; tema: string; lleno: (c: MiIA) => boolean }[] = [
  { id: 'tono', tema: 'Tono', lleno: c => !!(c.tono?.saludo || c.tono?.despedida) },
  { id: 'oferta', tema: 'Oferta fija', lleno: c => c.oferta !== undefined },
  { id: 'pago', tema: 'Pago', lleno: c => !!c.pago?.medios?.length },
  { id: 'envio', tema: 'Envío', lleno: c => !!c.envio?.agencias?.length },
  // 10-11 (el dueño): sin el plazo la IA decía «en el menor tiempo posible»: el tema se completa solo con días + cuándo sale.
  { id: 'despacho', tema: 'Despacho', lleno: c => !!c.despacho?.dias && (!!c.despacho?.corte || (c.despacho?.plazo ?? null) !== null) },
  { id: 'ubicacion', tema: 'Ubicación y retiro', lleno: c => !!(c.ubicacion?.zona || c.ubicacion?.retiro) },
  { id: 'factura', tema: 'Factura y garantía', lleno: c => !!(c.factura?.tipo || c.factura?.garantiaDias) },
  { id: 'cambios', tema: 'Cambios y devoluciones', lleno: c => !!c.cambios?.acepta },
  { id: 'negocio', tema: 'Al mayor, rebajas y apartados', lleno: c => !!(c.negocio?.mayor || c.negocio?.regateo || c.negocio?.apartar) },
  { id: 'atencion', tema: 'Horario de atención', lleno: c => !!c.atencion?.horario?.trim() },
  { id: 'desconocido', tema: 'Si no sabe algo', lleno: c => !!c.desconocido?.length },
  { id: 'persona', tema: 'Siempre una persona', lleno: c => !!c.persona?.length },
  { id: 'extras', tema: 'Información extra', lleno: c => !!(c.extrasNoAplica || c.extras?.length) },
  { id: 'postventa', tema: 'Después de la compra', lleno: c => !!(c.postventa?.noAplica || c.postventa?.pasos?.length || c.postventa?.datosPago) },
]

/** Los temas de Mi IA que faltan (nombres). Sin Mi IA guardado: todos. */
export function temasFaltan(c: MiIA | null): string[] {
  return TEMAS_MI_IA.filter(t => !c || !t.lleno(c)).map(t => t.tema)
}

/** 21-11 (el dueño): lo que hay que contestar ANTES de encender la IA en MENSAJES (Preguntas no lo pide). Quien ya la
 *  tenía encendida no se apaga: lo ve como «dato nuevo» hasta llenarlo. `ir` = el tema de Mi IA donde se contesta. */
export const TEMAS_MENSAJES: { id: string; tema: string; ir: string; lleno: (c: MiIA) => boolean }[] = [
  { id: 'datosPago', tema: 'Datos para pagar', ir: 'postventa', lleno: c => c.postventa?.mandaDatos === false || !!limpio(c.postventa?.datosPago) },
  { id: 'embalaje', tema: 'Embalaje', ir: 'postventa', lleno: c => c.postventa?.embalaje !== undefined },
  { id: 'retiro', tema: 'Contacto para el retiro', ir: 'ubicacion',
    lleno: c => !c.ubicacion?.retiro || c.ubicacion.retiro === 'no' || !!limpio(c.ubicacion.retiroContacto) },
]
export function temasFaltanMensajes(c: MiIA | null) {
  return TEMAS_MENSAJES.filter(t => !c || !t.lleno(c))
}

/** Lo mismo leyendo Mi IA de la base (para frenar el encendido en el servidor). Con 'mensajes' suma los 3 de Mensajes. */
export async function faltanMiIA(db: Pick<Pool, 'query'>, modulo: 'preguntas' | 'mensajes' = 'preguntas'): Promise<string[]> {
  const { rows: [r] } = await db.query(`SELECT value FROM app_settings WHERE key = $1`, [MI_IA_KEY])
  const c = leerMiIA(r?.value)
  return [...temasFaltan(c), ...(modulo === 'mensajes' ? temasFaltanMensajes(c).map(t => t.tema) : [])]
}

/** Texto del error al querer encender sin Mi IA completo. */
export function errorFaltanMiIA(faltan: string[]) {
  return `Para activarla, primero completa Mi IA. Te ${faltan.length === 1 ? 'falta 1 tema' : `faltan ${faltan.length} temas`}: ${faltan.join(', ')}.`
}

export function leerMiIA(json: string | null | undefined): MiIA | null {
  try {
    const v = JSON.parse(json ?? '')
    return v && typeof v === 'object' && v.version === 1 ? v as MiIA : null
  } catch { return null }
}


/** Teléfono, correo o link (MercadoLibre borra o sanciona las respuestas que los tienen). */
export const datoDeContacto = (s?: string | null) =>
  !!s && (/\d[\d\s.-]{8,}\d/.test(s) || /@|https?:|www\.|\.com\b|wa\.me|whats?app|instagram|telegram/i.test(s))

/** Un número de teléfono o de cuenta, un correo o un link (no la palabra «WhatsApp» sola: «no des el WhatsApp» vale en Preguntas). */
export const lineaConContacto = (s: string) => /\d[\d\s.-]{8,}\d|[\w.-]+@[\w-]+\.|https?:|www\.|wa\.me/i.test(s)

const lista = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`
const limpio = (s?: string | null) => (s ?? '').trim()

const DESCONOCIDO: Record<NonNullable<MiIA['desconocido']>[number], string> = {
  // 10-11 (el dueño): «lo verificamos y te confirmamos» no sirve: publicada la respuesta, no se puede volver a contestar.
  verificar: 'decir lo que sí sabemos y recomendarle verificarlo con un técnico o en su equipo antes de comprar (nunca prometas "lo verificamos y te confirmamos": después de publicar no se puede volver a responder)',
  preguntar: 'preguntarle el modelo o para qué lo necesita',
  recomendar: 'recomendar otra publicación nuestra que sí lo cumpla (solo si cumple con certeza)',
  persona: 'dejarla para una persona (confianza "baja")',
}

/** Mi IA escrita como políticas para la IA. `modulo` decide si va la parte post-venta. */
const sinTildes = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
/** ¿La sección extra trata de lo que preguntan? Sus palabras (separadas por coma) o las palabras de 4+ letras del título. */
export function extraAplica(x: { titulo: string; palabras?: string; siempre?: boolean }, consulta: string) {
  if (x.siempre) return true
  const q = sinTildes(consulta)
  const claves = [...(x.palabras ?? '').split(','), ...x.titulo.split(/\s+/)].map(w => sinTildes(w.trim())).filter(w => w.length >= 4)
  return claves.some(w => q.includes(w))
}

/** Mi IA escrita como políticas para la IA. `modulo` decide si va la parte post-venta. `consulta` (la pregunta o el mensaje)
 *  elige las secciones de información extra; sin ella van todas. */
// `total` (10-11, el dueño): en Modo Total la IA responde todo, así que no recibe «Siempre una persona» ni «Dejarla para
// una persona» (esas solo valen en Modo Seguro). Si «Dejarla para una persona» era la única opción, recomienda verificar.
export function textoMiIA(c: MiIA, modulo: 'preguntas' | 'mensajes', consulta?: string, total = false): string {
  const S: string[] = []
  const sec = (titulo: string, ls: (string | number | null | false | undefined)[]) => {
    const l = ls.filter((x): x is string => typeof x === "string" && !!x)
    if (l.length) S.push(`${titulo}\n${l.map(x => `- ${x}`).join('\n')}`)
  }
  const t = c.tono ?? {}
  sec('CÓMO RESPONDER', [
    limpio(t.saludo) && `Empieza con "${limpio(t.saludo)}".`,
    limpio(t.despedida) && `Termina con "${limpio(t.despedida)}".`,
    t.trato && (t.trato === 'usted' ? 'Trata al comprador de usted.' : 'Tutea al comprador.'),
    t.persona === 'yo' ? 'Habla en primera persona del singular ("tengo", "te confirmo"), como el vendedor.' : 'Habla en primera persona del plural, como el equipo ("tenemos", "te confirmamos"). Nunca como alguien de afuera que lee la publicación ("según la descripción", "la publicación indica").',
    'Sin emojis.',
  ])
  const o = c.oferta
  if (limpio(o?.texto)) sec('MENCIONAR SIEMPRE', [
    `"${limpio(o!.texto)}" — ` + (o!.cuando === 'primera' ? 'solo en la primera respuesta a ese comprador.'
      : o!.cuando === 'precio' ? 'solo si pregunta por precio o pago.' : 'en todas las respuestas, en pocas palabras.'),
  ])
  const p = c.pago ?? {}
  sec('PRECIO Y PAGO', [
    limpio(p.tasa) && `El precio es el publicado, a ${limpio(p.tasa)}.`,
    p.medios?.length && `Medios de pago: ${lista(p.medios)}.`,
    p.medios?.length && 'Si preguntan por un medio de pago que NO está en esa lista (p. ej. Cashea), di que no trabajamos con ese y nombra los que sí aceptamos.',
    p.divisas && p.divisas.pct > 0 && `Descuento de ${p.divisas.pct}% pagando en divisas${p.divisas.medios?.length ? ` (${lista(p.divisas.medios)})` : ''}.`,
  ])
  const e = c.envio ?? {}
  const gratis = (e.agencias ?? []).filter(a => a.gratis).map(a => a.nombre)
  const destino = (e.agencias ?? []).filter(a => !a.gratis).map(a => a.nombre)
  const d = c.despacho ?? {}
  sec('ENVÍOS', [
    gratis.length && `Envío gratis por ${lista(gratis)}, al llenar el formulario de MercadoLibre.`,
    destino.length && `${lista(destino)}: cobro a destino.`,
    e.minimo && `Productos de menos de $${e.minimo.precioMenor}: mínimo ${e.minimo.unidades} unidades para que se active el envío gratis. Dilo SIEMPRE al confirmar disponibilidad, precio o envío de esos productos, aunque no lo pregunten.`,
    limpio(d.dias) && `Despachamos ${limpio(d.dias)}${d.sabados === false ? ' (los sábados no)' : ''}.`,
    d.corte ? textoCorte(d, e.agencias ?? [])
      : d.plazo === 0 ? 'Sale el mismo día de confirmado el pago y llenado el formulario.'
      : d.plazo ? `Sale ${d.plazo === 1 ? 'al siguiente día hábil' : `a los ${d.plazo} días hábiles`} de confirmado el pago y llenado el formulario. Si preguntan cuándo sale o cuánto tarda, dilo así (el tiempo de la agencia no lo sabemos con exactitud).` : null,
  ])
  const u = c.ubicacion ?? {}
  sec('UBICACIÓN Y RETIRO', [
    limpio(u.zona) && (u.decir === false ? 'No digas dónde estamos (ni ciudad ni zona).' : `Estamos en ${limpio(u.zona)}. Nunca des la dirección exacta.`),
    u.retiro === 'no' ? 'No hay retiro personal: solo envíos.'
      : !u.retiro ? null
      : `Retiro personal ${u.retiro === 'acuerdo' ? 'disponible previo acuerdo' : `disponible${limpio(u.retiroHorario) ? ` en este horario: ${limpio(u.retiroHorario)}` : ''}`}` +
        (modulo === 'preguntas' ? '; al comprar recibe nuestros datos (nunca des teléfonos ni contactos aquí).' : '.'),
    // 21-11 (el dueño): en Mensajes (ya compró) SÍ se da el contacto para coordinar; en Preguntas nunca.
    modulo === 'mensajes' && u.retiro && u.retiro !== 'no' && (limpio(u.retiroContacto)
      ? `Si el comprador quiere retirar en persona: confírmale que se puede, recuérdale también la opción de envío de la sección ENVÍO por si le conviene, y dale este contacto para coordinar el retiro (cópialo EXACTO, sin cambiar nada): ${limpio(u.retiroContacto)}.${limpio(u.retiroComo) ? ` Cómo se coordina: ${limpio(u.retiroComo)}.` : ''} Nunca des la dirección exacta.`
      : 'Si el comprador quiere retirar en persona: confírmale que se puede; el contacto para coordinar lo da una persona: deja la respuesta VACÍA con confianza "baja" y falta_dato "Pide coordinar el retiro: el contacto lo da el equipo".'),
  ])
  const f = c.factura ?? {}
  sec('FACTURA Y GARANTÍA', [
    f.tipo === 'fiscal' ? 'Sí emitimos factura fiscal.' : f.tipo === 'nota' ? 'Emitimos nota de entrega (no factura fiscal).' : f.tipo === 'no' ? 'No emitimos factura.' : null,
    f.garantiaDias ? `Garantía de ${f.garantiaDias} días${limpio(f.garantiaNoCubre) ? `; no cubre ${limpio(f.garantiaNoCubre)}` : ''}.` : null,
  ])
  const desc = total ? (c.desconocido ?? []).filter(x => x !== 'persona') : (c.desconocido ?? [])
  if (total && c.desconocido?.length && !desc.length) desc.push('verificar')
  if (desc.length) sec('SI NO SABES UN DATO DEL PRODUCTO', [
    `En este orden de preferencia: ${desc.map(x => DESCONOCIDO[x]).join('; si no aplica, ')}.`,
    'Nunca inventes el dato.',
  ])
  if (c.persona?.length && !total) sec('SIEMPRE LO RESPONDE UNA PERSONA', [
    `${lista(c.persona).replace(/^./, x => x.toUpperCase())}: no lo respondas tú, deja confianza "baja".`,
  ])
  const cb = c.cambios ?? {}
  const mot = motivosCambio(cb)
  sec('CAMBIOS Y DEVOLUCIONES', [
    cb.acepta === 'si' ? `Aceptamos cambios o devoluciones${cb.dias ? ` dentro de ${cb.dias} días de recibido` : ''}.`
      : cb.acepta === 'falla' ? `Solo aceptamos cambios o devoluciones en estos casos: ${mot.map(m => MOTIVOS_CAMBIO[m].prompt).join('; ')}${cb.dias ? ` (dentro de ${cb.dias} días de recibido)` : ''}. En otros casos no.`
      : cb.acepta === 'no' ? 'No aceptamos cambios ni devoluciones, salvo lo que cubre MercadoLibre.' : null,
    cb.acepta && cb.acepta !== 'no' && cb.envio ? (cb.envio === 'comprador' ? 'El envío del cambio o la devolución lo paga el comprador.'
      : cb.envio === 'nosotros' ? 'El envío del cambio o la devolución lo pagamos nosotros.' : 'Quién paga el envío del cambio se ve en cada caso.') : null,
  ])
  const ng = c.negocio ?? {}
  sec('AL MAYOR, REBAJAS Y APARTADOS', [
    ng.mayor === 'escribir' ? `Ventas al mayor${ng.mayorDesde ? ` (desde ${ng.mayorDesde} unidades)` : ''}: dile que con gusto, que pregunte por la cantidad que necesita y lo coordinamos.`
      : ng.mayor === 'mismo' ? 'No hay precio al mayor: el precio es el mismo por unidad.' : null,
    ng.regateo === 'fijo' ? 'El precio es fijo: no hay rebaja. Nunca inventes descuentos.'
      : ng.regateo === 'consultar' ? 'Si pide rebaja, no prometas ninguna: dile que lo consultamos.' : null,
    ng.apartar === 'no' ? 'No apartamos productos: se asegura comprando.'
      : ng.apartar === 'si' ? `Se puede apartar un producto${ng.apartarHoras ? ` por ${ng.apartarHoras} horas` : ''}.` : null,
  ])
  if (limpio(c.atencion?.horario)) sec('HORARIO DE ATENCIÓN', [
    `Atendemos ${limpio(c.atencion!.horario)}. Si preguntan cuándo respondemos o escriben fuera de ese horario, dilo.`,
  ])
  // 28-11 (el dueño): Preguntas no lee las líneas con teléfono, correo o link (sirven para Mensajes, después de la compra).
  const paraModulo = (t: string) => modulo === 'mensajes' ? t : t.split('\n').filter(l => !lineaConContacto(l)).join('\n')
  const gen = (c.extras ?? []).map(x => ({ ...x, texto: paraModulo(x.texto ?? '') })).filter(x => x.siempre && limpio(x.titulo) && limpio(x.texto))
  if (gen.length) S.push(`INDICACIONES GENERALES DEL VENDEDOR (síguelas siempre)\n${gen.map(x => `- ${limpio(x.titulo)}: ${limpio(x.texto)}`).join('\n')}`)
  const ex = (c.extras ?? []).map(x => ({ ...x, texto: paraModulo(x.texto ?? '') })).filter(x => !x.siempre && limpio(x.titulo) && limpio(x.texto) && (consulta === undefined || extraAplica(x, consulta)))
  if (ex.length) S.push(`INFORMACIÓN EXTRA DEL VENDEDOR (úsala solo si responde lo que preguntan)\n${ex.map(x => `- ${limpio(x.titulo)}: ${limpio(x.texto)}`).join('\n')}`)
  const emb = c.postventa?.embalaje
  const lineaEmbalaje = !emb ? null : !emb.cobra ? 'No cobramos embalaje ni otro adicional: no lo ofrezcas.'
    : `Embalaje OPCIONAL${limpio(emb.monto) ? `: ${limpio(emb.monto)}` : ''}${limpio(emb.incluye) ? ` (incluye ${limpio(emb.incluye)})` : ''}. Es el monto vigente: si un mensaje o respuesta vieja dice otro, manda este (salvo que el vendedor ya le haya dicho otro monto a ESTE comprador en la conversación: respeta lo que le dijo).`
  if (modulo === 'preguntas' && lineaEmbalaje) sec('EMBALAJE', [lineaEmbalaje + ' Menciónalo solo si preguntan por el embalaje o el empaque.'])
  if (modulo === 'mensajes') {
    const pv = c.postventa ?? {}
    const manda = pv.mandaDatos !== false
    sec('DESPUÉS DE LA COMPRA', [
      pv.pasos?.length && `Lo que tiene que hacer el comprador: ${lista(pv.pasos)}.`,
      lineaEmbalaje,
      manda && limpio(pv.datosPago) && `Datos para pagar (cópialos EXACTOS, sin cambiar nada; dalos si el comprador los pide, para pagar la compra —y que suba el comprobante en el formulario de MercadoEnvíos— o el embalaje u otro adicional): ${limpio(pv.datosPago)}`,
      !manda && 'Los datos para pagar (cuentas, pago móvil) los manda una persona: si los pide, deja la respuesta VACÍA con confianza "baja" y falta_dato "Pide datos de pago: los da el equipo".',
    ])
  }
  return S.join('\n\n')
}

/** Lo que la IA recibe como POLÍTICAS DEL VENDEDOR. 12-11 (el dueño): Mi IA reemplaza las «Políticas para la IA» de
 *  texto libre. El texto viejo SOLO se usa si la empresa nunca guardó Mi IA; con Mi IA guardado no se lee nunca más
 *  (y al guardar Mi IA se borra: PUT /api/mi-ia). */
export async function politicasIA(db: Pick<Pool, 'query'>, modulo: 'preguntas' | 'mensajes', consulta?: string): Promise<{ texto: string; miIA: MiIA | null }> {
  const claveAuto = modulo === 'preguntas' ? 'preguntas_ia_auto' : 'mensajes_ia_auto'
  const { rows } = await db.query(`SELECT key, value FROM app_settings WHERE key = ANY($1)`, [[MI_IA_KEY, 'preguntas_politicas', claveAuto]])
  const libre = limpio(rows.find(r => r.key === 'preguntas_politicas')?.value)
  const miIA = leerMiIA(rows.find(r => r.key === MI_IA_KEY)?.value)
  let total = false
  try { const v = JSON.parse(rows.find(r => r.key === claveAuto)?.value ?? '{}'); total = v.modo === 'real' && v.todo === true } catch { /* sin config */ }
  const estructurado = miIA ? textoMiIA(miIA, modulo, consulta, total) : ''
  const texto = miIA ? estructurado : libre
  return { texto, miIA }
}

// Cambios "solo en algunos casos" (acepta = 'falla'; el nombre quedó de cuando era solo falla de fábrica).
// Sin motivos guardados = falla de fábrica, que era lo único que significaba antes.
export type MotivoCambio = 'falla' | 'error' | 'cambio'
export const MOTIVOS_CAMBIO: Record<MotivoCambio, { texto: string; prompt: string }> = {
  falla: { texto: 'Falla de fábrica', prompt: 'falla de fábrica' },
  error: { texto: 'Error nuestro en el envío (otro producto, modelo, talla o color)', prompt: 'error nuestro en el envío (le llegó otro producto, modelo, talla o color)' },
  cambio: { texto: 'Cambio por otro producto, talla o color que pide el comprador', prompt: 'cambio por otro producto, talla o color que pide el comprador' },
}
export function motivosCambio(cb: { motivos?: MotivoCambio[] }): MotivoCambio[] {
  return cb.motivos?.length ? cb.motivos : ['falla']
}

/** Hora del corte para leer (13:00 → «1:00 p. m.»; las horas viejas con am/pm quedan como están). */
function horaLegible(h: string) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(h.trim())
  if (!m) return h
  const hh = Number(m[1]), mm = m[2]
  return `${hh % 12 === 0 ? 12 : hh % 12}:${mm} ${hh < 12 ? 'a. m.' : 'p. m.'}`
}

/** 18-12: el corte del mismo día, uno para todas o uno por agencia (ZOOM antes de las 9:00, TEALCA antes de las 3:00 p. m.).
 *  Solo cuentan las agencias que siguen cargadas en Envío; la que no tiene hora propia usa la general. */
export function cortesPorAgencia(d: NonNullable<MiIA['despacho']>, agencias: Agencia[]): { agencia: string; corte: string }[] {
  if (!d.corte || !d.cortes?.length) return []
  const propias = new Map(d.cortes.map(x => [x.agencia.toLowerCase(), x.corte]))
  // Solo las de envío gratis (formulario de MercadoEnvíos: hoy ZOOM y TEALCA); cobro a destino (MRW…) no tiene este corte.
  const lista = agencias.filter(a => a.gratis).map(a => ({ agencia: a.nombre, corte: propias.get(a.nombre.toLowerCase()) ?? d.corte! }))
  return new Set(lista.map(x => x.corte)).size > 1 ? lista : []
}

function textoCorte(d: NonNullable<MiIA['despacho']>, agencias: Agencia[]) {
  const cortes = cortesPorAgencia(d, agencias)
  // Una sola hora: el texto de siempre, sin tocar (es lo que usan todos hoy).
  if (!cortes.length) return `Si paga y llena el formulario antes de las ${d.corte}, sale el mismo día; si no, al siguiente día hábil.`
  return `Sale el mismo día si paga y llena el formulario antes de la hora de corte de su agencia: ${cortes.map(x => `${x.agencia} antes de las ${horaLegible(x.corte)}`).join('; ')}; después de esa hora, sale al siguiente día hábil. Usa la hora de la agencia que nombre el comprador; si no dice cuál, da las horas de cada una.`
}
