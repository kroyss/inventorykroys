import type { Bloque } from '@/lib/guias'
import { CREDITOS_PRUEBA, CUOTAS_IA, CUENTAS_INCLUIDAS, ESCALONES } from '@/lib/planes'
import { MODO_COMPLETO, INVENTARIO_BASICO } from '@/lib/modoCompleto'

// Páginas por función (/soluciones, 19-12-2026, posicionamiento web; el dueño: «haz todo de manera estratégica»).
// Cada página responde a UN grupo de búsquedas que Google hoy contesta con herramientas de otros países y nada hecho
// para Venezuela (IA para MercadoLibre, despachos ZOOM/TEALCA, inventario, pagos de MercadoEnvíos). /como-funciona
// sigue siendo el recorrido completo; estas páginas profundizan una parte cada una y enlazan entre sí y con las guías.
// Reglas (las mismas de lib/guias.ts):
//  - Solo lo que el sistema hace HOY para clientes. Chats (WhatsApp/Instagram/Messenger) NO va: espera la revisión de
//    Meta y solo lo usa el equipo de SolucionesMC. El rastreo es de ZOOM (TEALCA todavía no da acceso).
//  - Sin nombrar a la competencia, sin logos ajenos. El Radar no aparece aquí (regla: discreto).
//  - Precios y créditos salen de lib/planes.ts: nunca quedan viejos.

export interface Punto { t: string; d: string }
export interface Solucion {
  slug: string
  /** Nombre corto para menús y tarjetas. */
  nombre: string
  /** <title> (lleva la búsqueda principal). */
  titulo: string
  /** meta description (≤ 160 caracteres). */
  descripcion: string
  h1: string
  bajada: string
  /** Desde qué plan (texto corto). */
  plan: string
  /** Captura de la cuenta Demo (public/manual/…; con su .webp al lado). */
  img: string
  puntos: Punto[]
  secciones: { h: string; b: Bloque[] }[]
  noHace: string[]
  preguntas: { p: string; r: string }[]
  /** Guías relacionadas (slugs de lib/guias.ts). */
  guias: string[]
}

const precio = (plan: 'esencial' | 'automatizaciones' | 'completo') => `$${ESCALONES[0].precios[plan]}`

export const SOLUCIONES: Solucion[] = [
  {
    slug: 'ia-para-mercadolibre',
    nombre: 'IA para MercadoLibre',
    titulo: 'IA para MercadoLibre Venezuela: responde preguntas y mensajes sola',
    descripcion: 'IA que responde las preguntas y mensajes de MercadoLibre Venezuela con los datos de tu negocio y te deja lo dudoso. Prueba 15 días gratis.',
    h1: 'IA para MercadoLibre Venezuela que responde con los datos de tu negocio',
    bajada: 'Responde sola las preguntas y los mensajes que sabe contestar, a cualquier hora, y te deja a ti lo dudoso. Hecha para vender en Venezuela: tasa BCV, ZOOM y TEALCA, retiro y pago.',
    plan: `Responde sola desde Automatizaciones · ${precio('automatizaciones')}/mes`,
    img: '/manual/automatizaciones/preguntas.png',
    puntos: [
      { t: 'Responde con lo tuyo', d: 'Lee la publicación y lo que cargas en «Mi IA»: cómo despachas, cómo cobras, garantía, horarios y retiro. No inventa lo que no está.' },
      { t: 'Una segunda revisión', d: 'Antes de enviar, otra revisión busca cada dato de la respuesta en la publicación. Si algo no está escrito, no sale sola: te avisa qué revisar.' },
      { t: 'Preguntas y mensajes', d: 'Las preguntas antes de la compra y los mensajes después de la venta, de todas tus cuentas, en un solo lugar.' },
      { t: 'Tú decides cuánto hace', d: 'Puede solo proponerte la respuesta para que la mandes tú, o responder sola lo que sabe. Lo prendes y lo apagas cuando quieras.' },
    ],
    secciones: [
      { h: 'Por qué importa responder rápido', b: [
        'Quien pregunta en MercadoLibre casi siempre está comparando varias publicaciones. El que responde primero y bien suele quedarse con la venta, y de noche o en fin de semana es cuando más preguntas quedan sin responder.',
        'Más en la guía [cómo responder preguntas en MercadoLibre más rápido](/guias/responder-preguntas-mercadolibre).',
      ] },
      { h: 'Cómo se ve en números', b: [
        'En nuestras mediciones con cuentas reales de MercadoLibre Venezuela, **cerca de 8 de cada 10 preguntas salieron solas**, y **más del 97 % de esas respuestas estaban bien**. Las demás quedaron para una persona, que es justo lo que debe pasar con lo dudoso.',
        { nota: 'Cada negocio es distinto: mientras más completo tengas «Mi IA» y mejores tus descripciones, más preguntas puede responder sola.' },
      ] },
      { h: 'Hecha para vender en Venezuela', b: [
        { lista: [
          '**Precio en bolívares** a la tasa BCV del día, cuando el comprador lo pide.',
          '**Envíos por ZOOM y TEALCA** y retiro, según lo que cargaste en «Mi IA».',
          '**Respeta las reglas de MercadoLibre:** no da teléfonos, correos ni redes en las preguntas.',
          '**Compatibilidad con cuidado:** si preguntan «¿sirve para mi modelo?» y la publicación no lo dice, no lo afirma: te lo deja a ti.',
        ] },
      ] },
      { h: 'Cómo empiezas', b: [
        { lista: [
          'Creas tu cuenta y conectas tu MercadoLibre (puedes conectar varias).',
          'Completas «Mi IA» con los datos de tu negocio: unos minutos, una sola vez.',
          'Miras cómo responde. Cuando te convenza, prendes las respuestas automáticas.',
        ] },
        `La prueba gratis trae ${CREDITOS_PRUEBA} créditos de IA para que la veas trabajar con tus propias preguntas.`,
      ] },
    ],
    noHace: [
      'No inventa precios, stock ni compatibilidades que no estén en la publicación o en «Mi IA».',
      'No da datos de contacto en las preguntas (MercadoLibre no lo permite).',
      'No responde sola si tú no la prendes.',
    ],
    preguntas: [
      { p: '¿La IA responde sola todas las preguntas?', r: 'No todas: responde sola las que puede contestar con los datos de la publicación y de tu negocio. Las dudosas te las deja a ti, con el motivo.' },
      { p: '¿Sirve para varias cuentas de MercadoLibre?', r: `Sí. Las preguntas y mensajes de todas tus cuentas llegan al mismo lugar. Los planes incluyen ${CUENTAS_INCLUIDAS} cuentas.` },
      { p: '¿Cuánto cuesta?', r: `La IA respondiendo sola viene con el plan Automatizaciones, desde ${precio('automatizaciones')} al mes según tus ventas, e incluye desde ${CUOTAS_IA.automatizaciones[0]} créditos de IA cada mes. Si se acaban, recargas más, y esas no vencen. La prueba de 15 días es gratis.` },
      { p: '¿Puedo revisar antes de que mande algo?', r: 'Sí. Sin las respuestas automáticas prendidas, la IA solo te propone la respuesta y tú decides si la mandas.' },
    ],
    guias: ['responder-preguntas-mercadolibre', 'como-ser-mercadolider', 'como-vender-en-mercadolibre-venezuela'],
  },

  {
    slug: 'despachos-zoom-tealca',
    nombre: 'Despachos ZOOM y TEALCA',
    titulo: 'Despachos ZOOM y TEALCA para MercadoLibre: etiquetas, manifiesto y rastreo',
    descripcion: 'Imprime las etiquetas de MercadoEnvíos con lo que va en cada paquete, arma el manifiesto ZOOM y TEALCA y avisa la guía a cada comprador.',
    h1: 'Despachos ZOOM y TEALCA sin errores para tus ventas de MercadoLibre',
    bajada: 'Etiquetas con lo que va en cada paquete, el manifiesto del día, la guía avisada a cada comprador y el estado de tus envíos ZOOM, todo en un solo lugar.',
    plan: `Desde Esencial · ${precio('esencial')}/mes · Venezuela`,
    img: '/manual/automatizaciones/despachos.png',
    puntos: [
      { t: 'Etiquetas que dicen qué va', d: 'Cada etiqueta de MercadoEnvíos con los productos, la cantidad y la nota del paquete. Si van 2 o más unidades, la cantidad sale bien grande.' },
      { t: 'A4 o impresora térmica', d: '4 etiquetas por hoja A4, o una por etiqueta en impresora térmica de 10 × 15 cm.' },
      { t: 'Manifiesto del día', d: 'Al cerrar la jornada, el manifiesto de lo que entregas en ZOOM y en TEALCA.' },
      { t: 'La guía a cada comprador', d: 'El sistema le escribe a cada comprador su número de guía por MercadoLibre, sin repetírsela a quien ya la tiene.' },
    ],
    secciones: [
      { h: 'Menos paquetes cambiados', b: [
        'El error más caro de un despacho es mandar el producto equivocado: un reclamo, un envío de vuelta y una calificación en riesgo. Con lo que va en cada paquete impreso en la misma etiqueta, quien empaca no tiene que adivinar.',
      ] },
      { h: 'Estado de tus envíos ZOOM', b: [
        'En Despachos ves en qué va cada guía ZOOM: sin procesar en origen, en tránsito, en la oficina de destino, entregada o con novedad. Así encuentras los paquetes trabados antes de que llegue el reclamo.',
        'Cuando un comprador pregunta «¿dónde está mi envío?», desde Mensajes cargas el estado de su guía en la respuesta con un toque. Tú revisas y la mandas.',
        { nota: 'El estado en vivo es de ZOOM. Para TEALCA, la guía se rastrea en tealca.com. Más en la guía [cómo rastrear un envío ZOOM o TEALCA](/guias/como-rastrear-envio-zoom-tealca).' },
      ] },
      { h: 'Con Pagos MercadoEnvíos, las guías llegan solas', b: [
        'Si usas [Pagos MercadoEnvíos](/soluciones/pagos-mercadoenvios), las guías que se generan en el portal pasan directo a Despachos, sin copiarlas a mano.',
      ] },
    ],
    noHace: [
      'No genera guías por su cuenta: las guías son las de MercadoEnvíos.',
      'No lee todavía el estado de TEALCA (esperamos su acceso).',
    ],
    preguntas: [
      { p: '¿Sirve con impresora térmica?', r: 'Sí: una etiqueta de 10 × 15 cm por página. También en hoja A4, 4 etiquetas por hoja.' },
      { p: '¿Funciona con varias cuentas de MercadoLibre?', r: `Sí. Los despachos de todas tus cuentas en la misma jornada. Los planes incluyen ${CUENTAS_INCLUIDAS} cuentas.` },
      { p: '¿Cómo recibe el comprador su guía?', r: 'Al cerrar la jornada, el sistema le escribe a cada comprador su número de guía por los mensajes de MercadoLibre, con el texto que tú revisaste una vez.' },
    ],
    guias: ['envio-gratis-mercadoenvios-venezuela', 'como-rastrear-envio-zoom-tealca', 'como-ser-mercadolider'],
  },

  {
    slug: 'inventario-para-vendedores-mercadolibre',
    nombre: 'Inventario',
    titulo: 'Programa de inventario para vendedores de MercadoLibre Venezuela',
    descripcion: 'Inventario conectado a MercadoLibre: stock real, ventas por fuera, compras, reposición y la ganancia de cada venta después de comisión y envío.',
    h1: 'Inventario conectado a MercadoLibre, sin cuaderno ni Excel',
    bajada: 'Tu stock real, tus ventas de MercadoLibre y las de tienda o WhatsApp, tus compras y la ganancia de cada venta, al día y en un solo lugar.',
    plan: `Completo desde ${precio('completo')}/mes · Básico con Automatizaciones`,
    img: '/manual/inventario/inventario.png',
    puntos: MODO_COMPLETO.slice(0, 4).map(([t, d]) => ({ t, d: d.charAt(0).toUpperCase() + d.slice(1) })),
    secciones: [
      { h: 'Todo lo que trae el Inventario Completo', b: [
        { lista: MODO_COMPLETO.map(([t, d]) => `**${t}:** ${d}`) },
      ] },
      { h: 'Si todavía llevas el inventario en Excel', b: [
        'Excel sirve para empezar, pero se queda corto cuando vendes en MercadoLibre y por fuera a la vez: el stock se descuadra, las ventas se cargan tarde y la ganancia real (después de comisión, envío y costo) nunca está clara.',
        'Te lo contamos en la guía [control de inventario en Excel](/guias/control-de-inventario-en-excel): una plantilla para empezar y las señales de que ya es hora de pasar a un sistema.',
      ] },
      { h: 'Básico o Completo', b: [
        `**${INVENTARIO_BASICO}.** Viene con el plan Automatizaciones.`,
        `**Completo:** todo lo de arriba, con tu stock, tus compras y tu ganancia real. Desde ${precio('completo')} al mes según tus ventas.`,
      ] },
    ],
    noHace: [
      'No cambia tus precios en MercadoLibre por su cuenta.',
      'No crea publicaciones nuevas.',
    ],
    preguntas: [
      { p: '¿Se sincroniza con MercadoLibre?', r: 'Sí. Si vendes por fuera (tienda, WhatsApp, redes), el stock se descuenta y MercadoLibre se entera.' },
      { p: '¿Calcula la ganancia real?', r: 'Sí: de cada venta y de cada producto, después de la comisión de MercadoLibre, el envío y el costo.' },
      { p: '¿Puedo empezar sin cargar nada?', r: 'Sí. El Inventario Básico muestra tus ventas, publicaciones, promociones y reportes de MercadoLibre sin cargar nada. Para el stock real y la ganancia se cargan tus productos y costos.' },
    ],
    guias: ['control-de-inventario-en-excel', 'comision-mercadolibre-venezuela', 'precio-en-dolares-mercadolibre-venezuela'],
  },

  {
    slug: 'pagos-mercadoenvios',
    nombre: 'Pagos MercadoEnvíos',
    titulo: 'Pagos de MercadoEnvíos: comprobantes y guías sin entrar al portal',
    descripcion: 'Los pagos de MercadoEnvíos de tus ventas llegan solos con su comprobante, los verificas de corrido y las guías pasan a despachos.',
    h1: 'Pagos de MercadoEnvíos verificados en minutos',
    bajada: 'Los pagos y comprobantes de tus ventas llegan solos desde el portal de MercadoEnvíos. Los verificas uno tras otro y las guías pasan directo a despachos.',
    plan: `Desde Automatizaciones · ${precio('automatizaciones')}/mes · Venezuela`,
    img: '/manual/automatizaciones/pagosme.png',
    puntos: [
      { t: 'Pagos y comprobantes solos', d: 'Se traen desde el portal de MercadoEnvíos, de todas tus cuentas, sin entrar orden por orden.' },
      { t: 'Verificas de corrido', d: 'Un pago tras otro, con su comprobante a la vista.' },
      { t: 'Con el estado de cuenta', d: 'Compruebas los pagos contra el estado de cuenta de tu banco.' },
      { t: 'Guías a despachos', d: 'Las guías del portal pasan directo a la jornada de despachos.' },
    ],
    secciones: [
      { h: 'Qué necesitas', b: [
        'Una computadora con Chrome y el programa de Pagos MercadoEnvíos, que trae los pagos de tus cuentas del portal. Lo instalas una vez y el sistema te guía paso a paso.',
      ] },
      { h: 'Con inventario, la venta se registra sola', b: [
        'Si tienes el [Inventario Completo](/soluciones/inventario-para-vendedores-mercadolibre), cada pago confirmado registra la venta y descuenta el stock.',
      ] },
    ],
    noHace: [
      'No paga ni mueve dinero: solo trae lo que ya está en el portal para que lo verifiques.',
      'No confirma pagos por ti: la verificación la haces tú.',
    ],
    preguntas: [
      { p: '¿Tengo que entrar al portal de MercadoEnvíos?', r: 'No para verificar: los pagos, comprobantes y guías llegan al sistema. Solo se necesita la computadora con el programa de Pagos MercadoEnvíos abierto.' },
      { p: '¿Sirve con varias cuentas?', r: `Sí, todas tus cuentas en la misma lista. Los planes incluyen ${CUENTAS_INCLUIDAS} cuentas.` },
    ],
    guias: ['envio-gratis-mercadoenvios-venezuela', 'como-rastrear-envio-zoom-tealca', 'como-vender-en-mercadolibre-venezuela'],
  },
]

export const solucionPorSlug = (slug: string) => SOLUCIONES.find(s => s.slug === slug)
