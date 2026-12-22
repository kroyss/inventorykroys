import { DEFAULT_SHIPPING_TABLE, TABLA_ZOOM } from '@/lib/mlShipping'
import { CASO_FINAL } from '@/lib/despegue'

// Guías públicas (/guias, 02-12-2026, posicionamiento web). Cada guía responde UNA búsqueda real de vendedores de
// MercadoLibre Venezuela. Reglas al escribir:
//  - Nada inventado: los números salen del sistema (comisión, tabla de MercadoEnvíos, caso Despegue) y lo que depende
//    de MercadoLibre se dice como referencia («revisa tu facturación»), porque ML cambia sus condiciones.
//  - Sin «paralelo» ni cotizaciones no oficiales: se habla de la tasa BCV y de «la tasa a la que repones».
//  - Texto en segunda persona («tú»), párrafos cortos. Formato: **negrita** y [texto](/ruta).
// Para sumar una guía: agregarla acá (entra sola al índice, al sitemap y a llms.txt).

export type Bloque = string | { lista: string[] } | { tabla: { cab: string[]; filas: string[][] } } | { nota: string }
export interface Seccion { h: string; b: Bloque[] }
export interface Guia {
  slug: string
  titulo: string          // h1 y tarjetas
  tituloSeo: string       // <title> (≤ 60 letras: más largo, Google lo corta)
  descripcion: string     // meta description (≤ 160 caracteres)
  resumen: string         // la respuesta corta, arriba de todo (la que suelen citar Google y las IA)
  actualizada: string     // AAAA-MM-DD
  lectura: number         // minutos
  secciones: Seccion[]
  preguntas: { p: string; r: string }[]
  accion: { texto: string; ruta: string; boton: string }
  /** 19-12: videos de YouTube del mismo tema (ids de lib/videos.ts); van debajo del «En corto», con su marcado. */
  videos?: string[]
}

const fmt = (n: number) => n.toLocaleString('de-DE')
// 08-12 (refuerzo de la guía de envío gratis): TEALCA y ZOOM lado a lado, de las mismas tablas que usa el sistema.
const TABLA_ENVIO_DOBLE = DEFAULT_SHIPPING_TABLE.map((t, i, a) => [
  t.maxKg >= 999 ? `Más de ${fmt(a[i - 1].maxKg)} kg` : `Hasta ${fmt(t.maxKg)} kg`,
  `$${fmt(t.minPrice)}`,
  `$${fmt(TABLA_ZOOM[i]?.minPrice ?? t.minPrice)}`,
])

export const GUIAS: Guia[] = [
  {
    slug: 'como-vender-en-mercadolibre-venezuela',
    titulo: 'Cómo vender en MercadoLibre Venezuela: guía paso a paso',
    tituloSeo: 'Cómo vender en MercadoLibre Venezuela: guía paso a paso',
    descripcion: 'Qué necesitas para empezar a vender en MercadoLibre Venezuela, cómo publicar, poner el precio, responder, despachar y cuidar tu reputación.',
    resumen: 'Para vender en MercadoLibre Venezuela necesitas una cuenta verificada, publicaciones completas (título claro, buenas fotos y ficha técnica), un precio que cubra la comisión y el envío, responder rápido y despachar a tiempo. Las primeras ventas construyen la reputación que después te da visibilidad.',
    actualizada: '2026-12-19',
    lectura: 6,
    secciones: [
      { h: '1. Prepara tu cuenta', b: [
        'Crea tu cuenta y completa la verificación de identidad que pide MercadoLibre. Una cuenta con datos completos genera más confianza y evita bloqueos al momento de publicar.',
        'Si vas a vender en serio, piensa desde el principio en tu nombre de vendedor: es lo que ven los compradores y lo que vas a usar en tus redes.',
      ] },
      { h: '2. Elige qué vender', b: [
        'Antes de comprar mercancía, mira qué se vende de verdad: cuántas ventas tienen las publicaciones de ese producto, a qué precio y cuántos vendedores compiten. Vender lo que ya tiene demanda es más fácil que crearla.',
        { lista: [
          'Productos livianos y pequeños: el envío es más barato y es más fácil mantener el envío gratis.',
          'Que aguante la comisión y el envío y todavía te deje ganancia (lo vemos en el paso 4).',
          'Que puedas reponer: quedarte sin stock con ventas encaminadas frena la publicación.',
        ] },
      ] },
      { h: '3. Publica bien desde el primer día', b: [
        '**Título:** lo que el comprador escribe en el buscador. Producto + marca + modelo + la característica clave. Sin palabras como «oferta» o «el mejor».',
        '**Fotos:** fondo claro, el producto completo y varias fotos de detalle. La primera foto es la que decide el clic.',
        '**Ficha técnica:** complétala toda. MercadoLibre la usa para los filtros: un campo vacío puede sacarte de una búsqueda.',
        '**Descripción:** responde de entrada las dudas que más se repiten (medidas, compatibilidad, qué trae la caja, garantía).',
      ] },
      { h: '4. Pon un precio que te deje ganancia', b: [
        'El error más común al empezar es publicar al precio de la competencia sin hacer la cuenta. Del precio publicado hay que restar la **comisión de MercadoLibre**, el **costo de envío** que te toque y el **costo de la mercancía**. Lo que queda es tu ganancia real.',
        'La cuenta completa, con ejemplo, está en [comisión de MercadoLibre Venezuela](/guias/comision-mercadolibre-venezuela).',
      ] },
      { h: '5. Responde rápido', b: [
        'Una pregunta sin responder es una venta que se va a otra publicación. Responder en minutos, no en horas, se nota en las ventas. Mira [cómo responder preguntas más rápido](/guias/responder-preguntas-mercadolibre).',
      ] },
      { h: '6. Despacha a tiempo y cuida tu reputación', b: [
        'Cada venta concretada, a tiempo y sin reclamo, suma reputación. Las demoras, las cancelaciones y los reclamos restan. Con buena reputación llega más visibilidad y, con el tiempo, MercadoLíder: [cómo llegar a MercadoLíder](/guias/como-ser-mercadolider).',
        'Revisa también [cómo mantener el envío gratis de MercadoEnvíos](/guias/envio-gratis-mercadoenvios-venezuela): es de lo que más pesa en la decisión del comprador.',
      ] },
    ],
    preguntas: [
      { p: '¿Cuánto cuesta vender en MercadoLibre Venezuela?', r: 'Publicar es gratis; MercadoLibre cobra una comisión por cada venta (en las cuentas que manejamos ronda el 12 %) y, según el producto, una parte del envío. Confirma la tuya en tu facturación de MercadoLibre.' },
      { p: '¿Puedo vender en MercadoLibre sin tener tienda física?', r: 'Sí. Muchos vendedores empiezan desde su casa con pocos productos y crecen a medida que suben las ventas y la reputación.' },
      { p: '¿Qué hago si no tengo ventas?', r: 'Revisa en este orden: que el producto tenga demanda, que el título tenga las palabras que la gente busca, que las fotos sean buenas, que el precio sea competitivo y que estés respondiendo rápido.' },
    ],
    videos: ['0pnKn2Fgfvk', 'lK5Km9KvySI'],
    accion: { texto: '¿Empiezas de cero o tu cuenta está parada? El Programa Despegue te acompaña 8 semanas.', ruta: '/despegue', boton: 'Ver el Programa Despegue' },
  },

  {
    slug: 'comision-mercadolibre-venezuela',
    titulo: 'Comisión de MercadoLibre Venezuela: cuánto te queda de cada venta',
    tituloSeo: 'Comisión de MercadoLibre Venezuela: cuánto te queda',
    descripcion: 'Cómo calcular lo que realmente te queda al vender en MercadoLibre Venezuela: comisión, envío, tasa de cambio y costo del producto, con un ejemplo paso a paso.',
    resumen: 'De cada venta en MercadoLibre Venezuela te queda: el precio cobrado, menos la comisión de MercadoLibre (en las cuentas que manejamos ronda el 12 %), menos el envío que te toque, menos lo que te costó el producto. Si repones mercancía a una tasa distinta a la BCV, también hay que restar esa diferencia.',
    actualizada: '2026-12-19',
    lectura: 5,
    secciones: [
      { h: 'La cuenta completa', b: [
        { lista: [
          '**Precio cobrado:** lo que paga el comprador (el publicado, menos el descuento si tiene promoción).',
          '**Comisión de MercadoLibre:** un porcentaje del precio. En las cuentas que manejamos es del 12 %; revisa tu facturación porque puede cambiar.',
          '**Envío:** si el producto tiene envío gratis, una parte del costo la pagas tú.',
          '**Costo del producto:** lo que te costó la unidad, con el flete hasta tu depósito.',
          '**Diferencia de cambio:** si cobras en bolívares a tasa BCV y repones la mercancía a otra tasa, ese pedazo también sale de tu ganancia.',
        ] },
      ] },
      { h: 'Ejemplo', b: [
        'Un producto que te costó **$10** y publicas a **$20**. La comisión del 12 % son $2,40. Si el envío te cuesta $0,65, te quedan $20 − $2,40 − $0,65 − $10 = **$6,95**.',
        'Le sumaste un 100 % al costo, pero tu rentabilidad real es de 69,5 %: los otros 30,5 puntos se los llevaron la comisión y el envío. Y si además repones a una tasa más alta que la BCV, la ganancia baja todavía más.',
        { nota: 'Por eso conviene mirar la **rentabilidad sobre costo** (ganancia ÷ costo) después de MercadoLibre, no el recargo que le pusiste.' },
      ] },
      { h: 'Para todo tu catálogo', b: [
        'Hacer esta cuenta producto por producto toma tiempo. Con el Inventario del plan Completo ves la rentabilidad real de cada producto después de comisión, envío y cambio: [mira cómo funciona](/como-funciona#inventario).',
      ] },
      { h: 'Errores que se comen la ganancia', b: [
        { lista: [
          'Copiar el precio de la competencia sin hacer la cuenta.',
          'Meter un descuento que deja el precio por debajo del mínimo del envío gratis (ver [envío gratis por peso](/guias/envio-gratis-mercadoenvios-venezuela)).',
          'No actualizar los precios cuando sube el costo de reposición.',
        ] },
      ] },
    ],
    preguntas: [
      { p: '¿Cuál es la comisión de MercadoLibre Venezuela?', r: 'En las cuentas que manejamos la comisión por venta es del 12 % del precio. MercadoLibre puede cambiarla según la categoría o el momento: confírmala en el detalle de facturación de tu cuenta.' },
      { p: '¿La comisión se cobra sobre el precio con descuento?', r: 'Se calcula sobre lo que paga el comprador, es decir, sobre el precio final después del descuento.' },
      { p: '¿Qué es la rentabilidad sobre costo?', r: 'Es lo que ganas por cada dólar que pusiste en mercancía: ganancia ÷ costo del producto. Si ganas $5 en un producto que te costó $10, tu rentabilidad es del 50 %.' },
    ],
    videos: ['vtukSvpJ1tE'],
    accion: { texto: 'Rentabilidad real de cada producto, después de comisión, envío y cambio.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'envio-gratis-mercadoenvios-venezuela',
    titulo: 'Envío gratis en MercadoLibre Venezuela: precio mínimo por peso (ZOOM y TEALCA)',
    tituloSeo: 'Envío gratis en MercadoLibre Venezuela: tabla por peso',
    descripcion: 'Tabla de MercadoEnvíos Venezuela: desde qué precio tu producto tiene envío gratis según su peso, por ZOOM y por TEALCA, y cómo no perderlo en promoción.',
    resumen: 'En MercadoEnvíos Venezuela el envío gratis depende del peso del paquete y del precio final: cada rango de peso tiene un precio mínimo, y ZOOM pide igual o más que TEALCA. Si el precio final (con descuento) queda por debajo del mínimo, la publicación pierde el envío gratis con esa empresa, y si no llega a ninguna, el comprador paga el envío al recibir (cobro a destino).',
    actualizada: '2026-12-22',
    lectura: 6,
    secciones: [
      { h: 'Tabla de precio mínimo por peso: TEALCA y ZOOM', b: [
        'Esta es la tabla que usamos (vigente desde octubre de 2026). En algunos rangos ZOOM pide más que TEALCA. MercadoLibre la actualiza de vez en cuando: si tu cuenta muestra otra, guíate por la de tu cuenta.',
        { tabla: { cab: ['Peso del paquete', 'Mínimo TEALCA', 'Mínimo ZOOM'], filas: TABLA_ENVIO_DOBLE } },
        'Ejemplo: un paquete de 0,8 kg entra en «Hasta 1 kg»: con precio final de $7 sale con envío gratis por TEALCA, y desde $10 también por ZOOM. Por eso una publicación puede quedar en tres estados: **envío gratis por ZOOM y TEALCA**, **envío gratis solo por TEALCA** (no llega al mínimo de ZOOM), o **sin envío gratis**.',
      ] },
      { h: 'Cómo funciona el envío gratis en MercadoEnvíos Venezuela', b: [
        'MercadoLibre Venezuela no da el envío gratis por un monto fijo: lo da según **el peso del paquete** y **el precio final** de la publicación. Cada rango de peso tiene su precio mínimo. Si tu precio llega a ese mínimo, el comprador ve «Envío gratis».',
        'Cuenta el precio **final**, el que paga el comprador después de cualquier descuento o promoción. Un descuento puede quitarte el envío gratis sin que te des cuenta.',
      ] },
      { h: 'Qué pasa si no llegas al mínimo', b: [
        'Si el precio final no llega a ningún mínimo, el envío deja de ser gratis y lo paga el comprador al recibir (**cobro a destino**). La publicación se sigue vendiendo, pero compite peor contra las que sí tienen envío gratis.',
        { nota: 'Si el comprador prefiere ZOOM y tu publicación solo llega al mínimo de TEALCA, díselo en las preguntas: con TEALCA sí tiene el envío gratis.' },
      ] },
      { h: 'El envío gratis también es un costo para ti', b: [
        'Que el comprador no pague el envío no quiere decir que sea gratis para ti: MercadoLibre te cobra un costo por cada envío gratis. Súmalo, junto con la comisión, cuando calculas el precio y la ganancia de cada producto.',
      ] },
      { h: 'Por qué importa tanto', b: [
        'El envío gratis es de lo que más pesa cuando el comprador elige entre dos publicaciones parecidas. Perderlo por unos centavos de descuento suele costar más ventas de las que gana la promoción.',
      ] },
      { h: 'Promociones sin perder el envío gratis', b: [
        'Antes de aplicar un descuento, calcula el **descuento máximo** que aguanta cada producto: el que deja el precio final justo en el mínimo de su rango de peso. Ejemplo: un producto de 0,8 kg publicado a $9 está en el rango «hasta 1 kg» (mínimo $7 en TEALCA). El descuento máximo es de 22 %: con más, pierde el envío gratis.',
        'Si quieres conservar también ZOOM, haz la cuenta con el mínimo de ZOOM, que en ese rango es más alto.',
        { nota: 'Pesa bien tus productos con el empaque. Un paquete de 1,05 kg ya está en el rango siguiente, con un mínimo más alto.' },
      ] },
      { h: 'Más unidades, más chances', b: [
        'Si un producto está por debajo del mínimo, a veces el carrito de 2 o 3 unidades sí lo alcanza. Pero ojo: al sumar unidades también sube el peso y puede saltar de rango. Hay que calcularlo unidad por unidad, no dividiendo.',
      ] },
      { h: 'Errores comunes', b: [
        { lista: [
          '**Pesar el producto sin el empaque:** el rango lo decide el paquete como sale despachado.',
          '**Hacer un descuento en lote sin mirar el peso:** a unos productos no les pasa nada y otros pierden el envío gratis.',
          '**Olvidar que la promoción baja el precio:** mientras dura, puedes estar vendiendo sin envío gratis; cuando termina, el precio vuelve y el envío gratis también.',
          '**Armar kits o packs sin recalcular:** el paquete pesa más y puede caer en un rango con un mínimo más alto.',
        ] },
      ] },
    ],
    preguntas: [
      { p: '¿Cuándo pierdo el envío gratis en MercadoEnvíos?', r: 'Cuando el precio final del producto (con el descuento aplicado) queda por debajo del precio mínimo que corresponde a su rango de peso.' },
      { p: '¿Por qué tengo envío gratis por TEALCA y no por ZOOM?', r: 'Porque en algunos rangos de peso ZOOM pide un precio mínimo más alto que TEALCA. Si tu precio queda entre los dos mínimos, el envío gratis solo sale por TEALCA.' },
      { p: '¿Quién paga el envío gratis en MercadoLibre Venezuela?', r: 'El comprador no paga el envío, pero MercadoLibre te cobra a ti un costo por ese envío. Por eso hay que sumarlo al calcular el precio.' },
      { p: '¿Qué es cobro a destino?', r: 'Es cuando el envío no es gratis y el comprador lo paga al recibir el paquete. Pasa cuando el precio final no llega a ningún mínimo de envío gratis.' },
      { p: '¿El peso es el del producto o el del paquete?', r: 'El del paquete como sale despachado, con su empaque. Pesa siempre con la caja o la bolsa incluida.' },
      { p: '¿Cada cuánto cambia la tabla?', r: 'MercadoLibre la ajusta cada cierto tiempo. Esta es la que usamos desde octubre de 2026; si tu cuenta muestra otra, guíate por la de tu cuenta.' },
    ],
    videos: ['YZFuVA-MFQo'],
    accion: { texto: 'Promociones en lote sin perder el envío gratis, con el plan Completo.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'responder-preguntas-mercadolibre',
    titulo: 'Cómo responder preguntas en MercadoLibre más rápido (y vender más)',
    tituloSeo: 'Cómo responder preguntas en MercadoLibre más rápido',
    descripcion: 'Por qué la rapidez para responder preguntas en MercadoLibre decide ventas, qué no puedes escribir y cómo responder en segundos con plantillas e IA.',
    resumen: 'Responder las preguntas en minutos, de forma completa y amable, es de lo que más convierte visitas en ventas en MercadoLibre. Lo que más ayuda: respuestas guardadas para las dudas que se repiten, una descripción que ya las conteste y, si tienes muchas, responder con IA usando los datos reales de tu negocio.',
    actualizada: '2026-12-02',
    lectura: 4,
    secciones: [
      { h: 'Por qué la rapidez vende', b: [
        'Quien pregunta suele estar comparando varias publicaciones al mismo tiempo. El primero que le responde bien, muchas veces, se queda con la venta.',
      ] },
      { h: 'Qué no puedes poner en una respuesta', b: [
        'MercadoLibre no permite compartir datos de contacto en las preguntas: teléfonos, correos, redes sociales o enlaces para comprar por fuera. Una respuesta así puede ser moderada y afectar tu cuenta.',
      ] },
      { h: 'Cómo responder en segundos', b: [
        { lista: [
          '**Mejora la descripción:** si 5 personas preguntan lo mismo, la respuesta va en la descripción.',
          '**Respuestas guardadas:** horarios, despacho, garantía, formas de pago. Las usas con un clic.',
          '**Responde con la ficha a la vista:** medidas, compatibilidad y stock a mano evitan errores.',
          '**Con IA:** si recibes muchas preguntas, una IA que conoce tu catálogo y tus condiciones puede responder sola las fáciles y dejarte a ti las delicadas.',
        ] },
      ] },
      { h: 'Una buena respuesta', b: [
        'Saluda, responde exactamente lo que te preguntaron, agrega un dato útil y cierra invitando a comprar. Corta y sin errores.',
      ] },
    ],
    preguntas: [
      { p: '¿Puedo dar mi número de teléfono en una pregunta de MercadoLibre?', r: 'No. MercadoLibre no permite datos de contacto en las preguntas. Después de la compra, la conversación sigue por los mensajes de la venta.' },
      { p: '¿Es seguro responder con IA?', r: 'Sí, si la IA responde solo con los datos de tu negocio y deja las preguntas dudosas para que las respondas tú. Lo importante es revisar cómo responde antes de dejarla sola.' },
    ],
    accion: { texto: 'Mira cómo responde la IA las preguntas de tus cuentas, con los datos de tu negocio.', ruta: '/soluciones/ia-para-mercadolibre', boton: 'Ver la IA para MercadoLibre' },
  },

  {
    slug: 'como-ser-mercadolider',
    titulo: 'Cómo llegar a MercadoLíder en MercadoLibre Venezuela',
    tituloSeo: 'Cómo llegar a MercadoLíder en MercadoLibre Venezuela',
    descripcion: 'Qué mide la reputación de MercadoLibre, qué te baja el termómetro y qué hacer para llegar a MercadoLíder. Con un caso real: de cero a MercadoLíder en 60 días.',
    resumen: `Para llegar a MercadoLíder necesitas vender con constancia y mantener la reputación en verde: entregar a tiempo, no cancelar y tener pocos reclamos. Es posible hacerlo rápido: llevamos una cuenta nueva, con reputación gris, a MercadoLíder en ${CASO_FINAL.dias} días con más de ${CASO_FINAL.ventas} ventas.`,
    actualizada: '2026-12-19',
    lectura: 5,
    secciones: [
      { h: 'Qué mira MercadoLibre', b: [
        'Tu reputación (el termómetro de colores) se arma con tus ventas recientes y con cómo las atendiste. Lo que más la baja:',
        { lista: [
          '**Reclamos** de los compradores.',
          '**Cancelaciones** de tu lado (por ejemplo, vender algo que no tenías en stock).',
          '**Demoras** en despachar.',
        ] },
        'MercadoLíder llega cuando, además de buena reputación, alcanzas un volumen de ventas sostenido. Los requisitos exactos los publica MercadoLibre en tu cuenta.',
      ] },
      { h: 'Qué hacer cada día', b: [
        { lista: [
          'Mantén el stock al día: vender sin tener es la forma más rápida de perder reputación.',
          'Despacha el mismo día o al siguiente.',
          'Responde preguntas y mensajes rápido, también después de la venta.',
          'Ante un problema, habla con el comprador antes de que abra un reclamo.',
        ] },
      ] },
      { h: 'Caso real', b: [
        `Una cuenta nueva, sin ventas y con reputación gris: primera venta a los ${CASO_FINAL.primera} días, reputación verde a los ${CASO_FINAL.verde} días y MercadoLíder a los ${CASO_FINAL.dias} días, con más de ${CASO_FINAL.ventas} ventas. Es el caso con el que armamos el [Programa Despegue](/despegue).`,
      ] },
    ],
    preguntas: [
      { p: '¿Cuánto se tarda en llegar a MercadoLíder?', r: `Depende del producto y de la constancia. En el caso que acompañamos, una cuenta nueva llegó en ${CASO_FINAL.dias} días.` },
      { p: '¿Qué baja más la reputación?', r: 'Los reclamos, las cancelaciones por falta de stock y las demoras en el despacho.' },
      { p: '¿Se recupera una reputación en rojo?', r: 'Sí: la reputación se calcula con las ventas recientes, así que vendiendo bien durante un tiempo vuelve a subir.' },
    ],
    videos: ['3LD4Juc2o2M', 'rGK9ObP06sQ'],
    accion: { texto: '8 semanas de acompañamiento para que tu cuenta despegue.', ruta: '/despegue', boton: 'Ver el Programa Despegue' },
  },

  {
    slug: 'precio-en-dolares-mercadolibre-venezuela',
    titulo: 'Precios en dólares y bolívares en MercadoLibre Venezuela: tasa BCV',
    tituloSeo: 'Precios en dólares y bolívares en MercadoLibre Venezuela',
    descripcion: 'Cómo poner el precio en MercadoLibre Venezuela cuando cobras en bolívares a tasa BCV y repones mercancía en dólares, sin perder ganancia.',
    resumen: 'Si publicas en dólares y cobras en bolívares a la tasa BCV del día, pero repones la mercancía a una tasa más alta, una parte de tu ganancia se va en la diferencia. Para no perder, el precio tiene que cubrir esa diferencia además de la comisión y el envío.',
    actualizada: '2026-12-02',
    lectura: 4,
    secciones: [
      { h: 'Dónde se pierde la plata', b: [
        'Cobras $20 a tasa BCV y recibes los bolívares equivalentes. Si para reponer necesitas cambiar esos bolívares a una tasa más alta, con lo que cobraste te alcanza para menos dólares de los que publicaste. Esa diferencia no aparece en ninguna factura, pero sale de tu ganancia.',
      ] },
      { h: 'Cómo protegerte', b: [
        { lista: [
          '**Calcula con la tasa a la que repones**, no solo con la BCV.',
          '**Revisa los precios cada vez que la diferencia cambia** de forma importante, no una vez al mes.',
          '**Ajusta el recargo, no solo el descuento:** si la diferencia sube, publicar más alto y dar un descuento más chico suele funcionar mejor que dejar todo igual.',
        ] },
      ] },
      { h: 'La tasa BCV de hoy', b: [
        'Puedes ver la [tasa BCV del día](/tasa), actualizada varias veces al día.',
      ] },
    ],
    preguntas: [
      { p: '¿Puedo publicar en dólares en MercadoLibre Venezuela?', r: 'Sí. Lo habitual es publicar en dólares y cobrar el equivalente en bolívares a la tasa BCV del día.' },
      { p: '¿Con qué tasa calculo mi ganancia?', r: 'Con la tasa a la que realmente repones tu mercancía. Si calculas solo con la BCV y repones a otra, tu ganancia real será menor de lo que crees.' },
    ],
    accion: { texto: 'Rentabilidad real de cada producto, después de comisión, envío y cambio.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  // ── 08-12-2026: guías salidas del barrido de Google Trends (docs/SEO-palabras.md). Regla del dueño: el Radar se
  //    nombra como herramienta, sin explicar cómo obtiene los datos.
  {
    slug: 'que-vender-en-mercadolibre-venezuela',
    titulo: 'Qué vender en MercadoLibre Venezuela: cómo elegir productos que se venden',
    tituloSeo: 'Qué vender en MercadoLibre Venezuela: cómo elegir bien',
    descripcion: 'Cómo decidir qué vender en MercadoLibre Venezuela antes de comprar mercancía: demanda, competencia, ganancia después de comisión y envío, y errores comunes.',
    resumen: 'Para saber qué vender en MercadoLibre Venezuela no alcanza con lo que te gusta o lo que vende un conocido: mira si el producto ya tiene ventas, cuántos vendedores compiten, si el precio aguanta la comisión y el envío y si lo puedes reponer. Empieza con pocas unidades, prueba y recién después compra más.',
    actualizada: '2026-12-08',
    lectura: 6,
    secciones: [
      { h: 'Las 4 preguntas antes de comprar mercancía', b: [
        { lista: [
          '**¿Ya se vende?** Busca el producto en MercadoLibre y mira cuántas ventas tienen las publicaciones de los primeros lugares. Si nadie lo vende, puede ser una oportunidad… o que nadie lo quiere.',
          '**¿Cuántos compiten?** Muchos vendedores con el mismo producto y el mismo precio es guerra de precios. Mejor una variante, un tamaño, un color o un kit que pocos tienen.',
          '**¿Te deja ganancia?** Al precio que se vende hoy, resta la comisión, el envío y tu costo. Si queda poco o nada, no es para ti aunque se venda mucho (la cuenta está en [comisión de MercadoLibre](/guias/comision-mercadolibre-venezuela)).',
          '**¿Lo puedes reponer?** Un producto que se agota y tarda meses en volver frena la publicación justo cuando estaba vendiendo.',
        ] },
      ] },
      { h: 'Qué suele funcionar mejor al empezar', b: [
        { lista: [
          '**Livianos y pequeños:** el envío es más barato y es más fácil mantener el [envío gratis](/guias/envio-gratis-mercadoenvios-venezuela).',
          '**Repuestos, accesorios y consumibles:** la gente los busca por nombre y modelo, y vuelve a comprar.',
          '**Lo que conoces:** si sabes de un rubro (repuestos, belleza, herramientas, mascotas) respondes mejor las preguntas y eliges mejor qué traer.',
          '**Productos con temporada clara** (útiles escolares, Navidad, Día de las Madres), comprando con tiempo y sin pasarte de cantidad.',
        ] },
      ] },
      { h: 'Lo que conviene evitar', b: [
        { lista: [
          'Comprar mucho de un solo producto sin haberlo probado.',
          'Productos frágiles, muy pesados o voluminosos al principio: el envío se come la ganancia y los reclamos pesan en tu reputación.',
          'Imitaciones de marcas: MercadoLibre las saca y pueden suspender tu cuenta.',
          'Elegir solo por «lo que está de moda» sin hacer la cuenta de la ganancia.',
        ] },
      ] },
      { h: 'Prueba chico, después crece', b: [
        'Compra pocas unidades de varios productos, publícalos bien ([cómo publicar](/guias/como-vender-en-mercadolibre-venezuela)) y mira cuáles se mueven en las primeras semanas. Repón lo que vende y suelta lo que no. Así decides con tus propias ventas y no con suposiciones.',
        'Si vas a traer mercancía de afuera, mira también [cómo importar de China](/guias/como-importar-de-china-a-venezuela) o [comprar al mayor](/guias/comprar-al-mayor-para-revender).',
      ] },
      { h: 'Para buscar ideas con datos', b: [
        'En el **Radar de Oportunidades** puedes buscar productos y categorías para ver qué tiene demanda antes de comprar. Tiene prueba gratis.',
      ] },
    ],
    preguntas: [
      { p: '¿Qué es lo que más se vende en MercadoLibre Venezuela?', r: 'Cambia según la temporada, pero en general se mueven mucho los repuestos y accesorios, la tecnología pequeña, el hogar y la belleza. Más que la categoría, importa que el producto tenga ventas, poca competencia y te deje ganancia.' },
      { p: '¿Con cuánto dinero puedo empezar a vender?', r: 'Puedes empezar con pocas unidades de 3 o 4 productos para probar. Lo importante es no meter todo el capital en un solo producto sin saber si se vende.' },
      { p: '¿Puedo vender productos de marca?', r: 'Sí, si son originales. Las imitaciones están prohibidas y pueden hacer que MercadoLibre suspenda tu cuenta.' },
    ],
    accion: { texto: 'Busca qué tiene demanda antes de comprar mercancía.', ruta: 'https://radar.elcomerciantedigital.com/registro', boton: 'Probar el Radar gratis' },
  },

  {
    slug: 'como-importar-de-china-a-venezuela',
    titulo: 'Cómo importar de China a Venezuela para vender en MercadoLibre',
    tituloSeo: 'Cómo importar de China a Venezuela para vender',
    descripcion: 'Paso a paso para importar mercancía de China a Venezuela y revenderla: Alibaba o 1688, cómo cotizar, casillero o carga, costos que se suman y cómo saber si te deja ganancia.',
    resumen: 'Para importar de China a Venezuela y revender: elige un producto que ya se venda, cotiza con varios proveedores (Alibaba, 1688 o Made-in-China), pide muestras, decide si lo traes por casillero o como carga, suma todos los costos hasta tu depósito y recién ahí calcula el precio. La ganancia se decide antes de comprar, no después.',
    actualizada: '2026-12-19',
    lectura: 7,
    secciones: [
      { h: '1. Elige el producto antes que el proveedor', b: [
        'El error más caro es comprar algo porque estaba barato en China. Primero confirma que en Venezuela se vende y a qué precio ([qué vender en MercadoLibre](/guias/que-vender-en-mercadolibre-venezuela)); después busca quién te lo fabrica o vende.',
      ] },
      { h: '2. Dónde buscar proveedores', b: [
        { tabla: { cab: ['Plataforma', 'Para qué sirve', 'Ojo con'], filas: [
          ['Alibaba', 'Fábricas y mayoristas que venden al exterior, en inglés', 'Pedidos mínimos (MOQ); compara varios proveedores'],
          ['1688', 'El mercado mayorista interno de China, precios más bajos', 'Está en chino y casi siempre necesitas un agente de compras'],
          ['Made-in-China', 'Fábricas, parecido a Alibaba', 'Igual: verifica al proveedor y pide muestra'],
          ['AliExpress / Temu', 'Compras al detal, de a pocas unidades', 'Sirven para probar o pedir muestras, no para revender con margen'],
        ] } },
        { nota: 'Precios en 1688 vienen en yuanes (CNY): conviértelos a dólares y súmale la comisión del agente antes de comparar.' },
        'Cómo comprar en cada una (Alibaba, Taobao, 1688, Shein y Temu) y cómo pagar: [comprar en Alibaba, Taobao, Shein y Temu desde Venezuela](/guias/comprar-en-alibaba-taobao-shein-temu-desde-venezuela).',
      ] },
      { h: '3. Cotiza bien y pide muestra', b: [
        { lista: [
          'Pide precio por cantidad (por ejemplo 100, 300 y 500 unidades), el **peso y la medida de la caja** y el tiempo de fabricación.',
          'Compara al menos 3 proveedores. El más barato no siempre es el mejor: mira años en la plataforma, valoraciones y si responde claro.',
          'Pide una muestra antes del pedido grande. Te ahorra recibir 300 unidades que no son lo que viste en la foto.',
          'Paga por métodos que protejan la compra (por ejemplo la protección de pagos de la plataforma) y guarda todo por escrito.',
        ] },
      ] },
      { h: '4. Cómo traerlo: casillero o carga', b: [
        '**Casillero (courier):** para pocas cajas y productos livianos. Te dan una dirección afuera, el proveedor envía ahí y el courier lo trae a Venezuela cobrando por peso o volumen. Más detalle en [casillero para traer mercancía](/guias/casillero-para-traer-mercancia-a-venezuela).',
        '**Carga consolidada o contenedor:** para volúmenes grandes. Sale más barato por unidad pero tarda más y conviene hacerlo con un agente de carga o de aduanas que te explique el proceso y los documentos.',
        { nota: 'Los aranceles y requisitos de aduana cambian y dependen del producto. Antes de un pedido grande, consúltalo con tu courier o con un agente de aduanas: no lo calcules a ojo.' },
      ] },
      { h: '5. Suma todos los costos hasta tu depósito', b: [
        { lista: [
          'Precio del producto (más la comisión del agente, si usas uno).',
          'Envío dentro de China hasta el almacén del courier o del agente.',
          'Flete internacional (por kilo, volumen o contenedor).',
          'Impuestos y gastos de aduana.',
          'Traslado hasta tu casa o depósito en Venezuela.',
          'La diferencia de cambio si pagas con dólares que repones a otra tasa.',
        ] },
        'Divide el total entre las unidades: ese es tu **costo real por unidad**. Con ese número (no con el precio de la fábrica) calculas si te deja ganancia después de la comisión y el envío de MercadoLibre ([cómo hacer la cuenta](/guias/comision-mercadolibre-venezuela)).',
      ] },
      { h: '6. Lleva la cuenta de cada importación', b: [
        'Cuando traes mercancía seguido, se mezclan pedidos, pagos, lo que está en camino y lo que llegó. Con el Inventario del plan Completo registras cada compra con sus costos, sabes qué está por llegar y ves la ganancia real de cada producto: [mira cómo funciona](/como-funciona#inventario).',
      ] },
    ],
    preguntas: [
      { p: '¿Qué es mejor, Alibaba o 1688?', r: '1688 suele tener precios más bajos, pero está en chino y casi siempre necesitas un agente de compras. Alibaba es más fácil para empezar porque los proveedores venden al exterior y hablan inglés.' },
      { p: '¿Cuánto tarda en llegar una importación de China a Venezuela?', r: 'Depende de cómo la traigas: por casillero aéreo puede ser cuestión de semanas, y por carga marítima puede llevar varios meses. Pregunta los tiempos a tu courier o agente antes de comprar.' },
      { p: '¿Cuánto pago de impuestos por importar?', r: 'Depende del producto, el valor y la vía de entrada. Pregúntalo a tu courier o a un agente de aduanas antes de hacer el pedido.' },
      { p: '¿Puedo importar poca cantidad?', r: 'Sí. Para probar, puedes pedir pocas unidades por AliExpress o a un proveedor con pedido mínimo bajo, y traerlas por casillero.' },
    ],
    videos: ['i8c5EndoOtY'],
    accion: { texto: 'Cada compra con sus costos, lo que está en camino y la ganancia real de cada producto.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'comprar-en-alibaba-taobao-shein-temu-desde-venezuela',
    titulo: 'Comprar en Alibaba, Taobao, Shein y Temu desde Venezuela: cómo llega y cómo se paga',
    tituloSeo: 'Comprar en Alibaba, Taobao, Shein y Temu desde Venezuela',
    descripcion: 'Cómo comprar en Alibaba, Taobao, 1688, Shein y Temu desde Venezuela: si llega directo o con casillero, cómo pagar, cuánto tarda y cuál sirve para revender.',
    resumen: 'Desde Venezuela puedes comprar en Alibaba, Taobao, 1688, Shein y Temu, pero no todas llegan igual: Shein y Temu son para comprar al detal y el envío directo, cuando la tienda lo ofrece, es lento; casi siempre conviene un casillero en Miami o en China. Alibaba es para comprar al mayor a fábricas y se paga dentro de la plataforma para quedar protegido. Taobao y 1688 están pensadas para China y casi siempre necesitas un agente de compras. Para revender, la cuenta se hace con el costo puesto en Venezuela, no con el precio de la página.',
    actualizada: '2026-12-19',
    lectura: 6,
    secciones: [
      { h: 'Cuál usar según lo que buscas', b: [
        { tabla: { cab: ['Tienda', 'Para qué sirve', 'Cómo llega a Venezuela'], filas: [
          ['Alibaba', 'Comprar al mayor a fábricas y mayoristas (pedido mínimo)', 'El proveedor envía a tu casillero o agente de carga; para volumen, carga consolidada'],
          ['1688', 'Mayorista interno de China, precios más bajos', 'Casi siempre con agente de compras y casillero en China'],
          ['Taobao', 'Compras al detal dentro de China, mucha variedad', 'Con agente de compras o casillero en China que junte tus pedidos'],
          ['Shein', 'Ropa y accesorios al detal', 'Revisa en el pago si ofrece envío a Venezuela; si no, a un casillero en Miami'],
          ['Temu', 'Artículos variados al detal, precios bajos', 'Revisa en el pago si acepta tu dirección; si no, a un casillero'],
        ] } },
        { nota: 'Qué países atiende cada tienda cambia seguido. Antes de comprar, pon tu dirección en el carrito y mira si la acepta y cuánto cobra de envío.' },
      ] },
      { h: 'Comprar en Alibaba desde Venezuela', b: [
        { lista: [
          'Busca el producto (si tienes una foto, búscalo **por imagen**: te muestra el producto exacto y sus proveedores; lo explico en el video de arriba).',
          'Compara al menos 3 proveedores: años en la plataforma, valoraciones, pedido mínimo (MOQ) y si responde claro.',
          'Pide el precio por cantidad, el peso y la medida de la caja, y una **muestra** antes del pedido grande.',
          'Paga **dentro de Alibaba** (tarjeta, PayPal o transferencia, según lo que te ofrezca el pago). Así tu pedido queda cubierto por Trade Assurance, la protección de pagos de Alibaba. Si le pagas directo al proveedor por fuera, pierdes esa protección.',
          'Como dirección de envío pon la de tu casillero o la de tu agente de carga.',
        ] },
        'El paso a paso completo para traer mercancía y calcular si te deja ganancia está en [cómo importar de China a Venezuela](/guias/como-importar-de-china-a-venezuela).',
      ] },
      { h: 'Comprar en Taobao o 1688 desde Venezuela', b: [
        'Las dos están pensadas para compradores dentro de China: en chino, con pagos chinos y envíos dentro del país. Por eso la forma habitual es un **agente de compras**: tú le pasas los enlaces, él compra, recibe todo en su almacén, revisa, junta los paquetes y te los manda.',
        { lista: [
          'Pregunta cuánto cobra de comisión, si revisa la mercancía y si consolida varios pedidos en una sola caja.',
          'Los precios vienen en yuanes (CNY): conviértelos a dólares y súmales la comisión antes de comparar.',
          'Baterías, líquidos, cosméticos y alimentos suelen tener restricciones de envío: pregúntalo antes de comprar.',
        ] },
      ] },
      { h: 'Comprar en Shein o Temu desde Venezuela', b: [
        'Son tiendas al detal: precios bajos por unidad y muchas ofertas para cuentas nuevas. Si la tienda envía directo a Venezuela, suele tardar semanas y puede quedar retenido en aduana; con un **casillero en Miami** normalmente llega antes y lo puedes rastrear mejor.',
        'Para revender sirven para **probar** un producto o pedir pocas unidades. Para tener margen en MercadoLibre, casi siempre te conviene comprar al mayor ([comprar al mayor para revender](/guias/comprar-al-mayor-para-revender)).',
      ] },
      { h: 'El costo real puesto en Venezuela', b: [
        'Al precio de la página súmale: el envío hasta el casillero o el agente, la comisión del agente, el courier hasta Venezuela (por peso o volumen), los impuestos y el traslado final. Ese es tu costo real.',
        'Cómo cobra un courier y qué es el peso volumétrico: [casillero para traer mercancía a Venezuela](/guias/casillero-para-traer-mercancia-a-venezuela). Y para pagar menos en cada compra: [cómo ahorrar en compras online desde Venezuela](/guias/ahorrar-en-compras-online-desde-venezuela).',
      ] },
    ],
    preguntas: [
      { p: '¿Se puede comprar en Alibaba desde Venezuela?', r: 'Sí. Te registras como comprador, contactas al proveedor, pagas dentro de Alibaba para quedar protegido y pones como dirección la de tu casillero o agente de carga, que lo trae a Venezuela.' },
      { p: '¿Shein envía directo a Venezuela?', r: 'Depende del momento: pon tu dirección en el carrito y mira si la acepta. Cuando hay envío directo suele tardar varias semanas; muchos compradores usan un casillero en Miami para que llegue antes.' },
      { p: '¿Cómo compro en Taobao desde Venezuela?', r: 'Lo más práctico es un agente de compras: le pasas los enlaces, compra por ti, junta los paquetes en su almacén de China y te los envía por courier.' },
      { p: '¿Qué es mejor para revender, Alibaba o Shein?', r: 'Alibaba, porque compras al mayor a precio de fábrica. Shein y Temu sirven para probar un producto o comprar pocas unidades, pero el margen para revender suele ser muy corto.' },
    ],
    videos: ['i8c5EndoOtY'],
    accion: { texto: 'Cada compra con sus costos, lo que está en camino y la ganancia real de cada producto.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'ahorrar-en-compras-online-desde-venezuela',
    titulo: 'Cómo ahorrar en compras online desde Venezuela: Rakuten, cupones y ofertas',
    tituloSeo: 'Ahorrar en compras online desde Venezuela: Rakuten y más',
    descripcion: 'Cómo ahorrar al comprar en línea desde Venezuela: dinero de regreso con Rakuten, cupones de Shein, Temu y Alibaba, fechas de ofertas y cómo cobrarlo.',
    resumen: 'Para pagar menos en tus compras en línea desde Venezuela: usa Rakuten para recibir parte de lo que gastas de regreso (cashback) en tiendas afiliadas, aprovecha los cupones y descuentos de primera compra de cada tienda, junta tus compras en las temporadas de ofertas y consolida los paquetes en el casillero. Rakuten paga cada tres meses por PayPal o cheque, a partir de unos 5 dólares confirmados.',
    actualizada: '2026-12-19',
    lectura: 5,
    secciones: [
      { h: 'Rakuten: dinero de regreso en tus compras', b: [
        'Rakuten es una plataforma de **cashback**: entras a la tienda desde Rakuten (su página o su extensión del navegador), compras normal y la tienda le paga una comisión a Rakuten, que te devuelve una parte. En el video de arriba muestro cómo se instala la extensión y pagos reales recibidos.',
        { lista: [
          'Crea tu cuenta e instala la extensión: te avisa cuando una tienda da cashback y lo activa con un clic.',
          'El porcentaje cambia por tienda y por temporada; míralo antes de comprar.',
          'El cashback queda **pendiente** hasta que la tienda confirma la compra (si devuelves el producto, se descuenta).',
        ] },
      ] },
      { h: 'Cómo cobrar lo de Rakuten desde Venezuela', b: [
        'Rakuten paga cada tres meses si tienes más de **$5,01 confirmados**, y puedes elegir **PayPal** o cheque. Desde Venezuela lo práctico es PayPal: un cheque de Estados Unidos es difícil de cobrar aquí. También deja canjear el saldo por tarjetas de regalo, según las que tenga disponibles para tu cuenta.',
        { nota: 'Las condiciones de pago y las tiendas afiliadas las define Rakuten y pueden cambiar. Revísalas en su centro de ayuda antes de contar con ese dinero.' },
      ] },
      { h: 'Cupones y descuentos de cada tienda', b: [
        { lista: [
          '**Primera compra:** Shein, Temu y AliExpress suelen dar descuentos fuertes a cuentas nuevas. Úsalos en algo que de verdad necesites.',
          '**Cupones dentro de la app:** casi siempre están en la propia tienda (sección de cupones o al pagar). Desconfía de páginas que prometen códigos «secretos».',
          '**Alibaba:** negocia. Al pedir más cantidad baja el precio por unidad, y muchos proveedores descuentan la muestra del pedido grande.',
          '**Envío gratis por monto:** a veces conviene completar el mínimo con algo útil en vez de pagar el envío.',
        ] },
      ] },
      { h: 'Temporadas de ofertas', b: [
        'Las rebajas grandes se concentran en fechas como el **11.11** (Día del Soltero, muy fuerte en tiendas chinas), el **Black Friday** y el **Cyber Monday** en noviembre, y las ofertas de fin de año. Si puedes esperar, planifica tus compras para esas fechas y júntalas en un solo envío.',
      ] },
      { h: 'Ahorra también en el envío', b: [
        'Muchas veces el ahorro se va en el courier. **Consolida** varios paquetes en uno en el casillero y pide que quiten cajas de más: pagas menos peso volumétrico. Cómo cobra un casillero: [casillero para traer mercancía a Venezuela](/guias/casillero-para-traer-mercancia-a-venezuela).',
        'Si compras para revender, lo que ahorras es ganancia: [comprar en Alibaba, Taobao, Shein y Temu desde Venezuela](/guias/comprar-en-alibaba-taobao-shein-temu-desde-venezuela).',
      ] },
    ],
    preguntas: [
      { p: '¿Rakuten funciona desde Venezuela?', r: 'Rakuten trabaja con tiendas en línea (sobre todo de Estados Unidos) y paga por PayPal o cheque. Muchos venezolanos lo usan comprando con dirección de casillero y cobrando por PayPal; confirma las condiciones vigentes en la ayuda de Rakuten.' },
      { p: '¿Cuándo paga Rakuten?', r: 'Cada tres meses, si tienes más de $5,01 de cashback confirmado. El pago va por PayPal o cheque, según lo que elijas en tu cuenta.' },
      { p: '¿Dónde consigo cupones de Shein o Temu?', r: 'En la propia app o página de la tienda: sección de cupones, descuentos de primera compra y promociones al pagar. Evita los sitios que piden datos a cambio de códigos.' },
      { p: '¿Cuándo es más barato comprar en tiendas chinas?', r: 'En el 11.11 (11 de noviembre) y en Black Friday y Cyber Monday. Fuera de esas fechas también hay ofertas, pero menos fuertes.' },
    ],
    videos: ['9gXgOaKSlK0'],
    accion: { texto: 'Si compras para revender: cada compra con sus costos y la ganancia real de cada producto.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'control-de-inventario-en-excel',
    titulo: 'Control de inventario en Excel: qué columnas usar y cuándo pasar a un sistema',
    tituloSeo: 'Control de inventario en Excel: qué columnas usar',
    descripcion: 'Cómo armar un control de inventario en Excel para tu negocio (columnas, entradas, salidas, stock mínimo) y las señales de que ya necesitas un sistema.',
    resumen: 'Un control de inventario en Excel necesita, como mínimo, una hoja de productos (código, nombre, costo, precio y stock mínimo) y una hoja de movimientos (fecha, producto, entrada o salida y cantidad). El stock de cada producto es la suma de las entradas menos las salidas. Sirve al empezar; cuando vendes por varios canales o tienes muchos productos, los errores se acumulan y conviene un sistema.',
    actualizada: '2026-12-19',
    lectura: 5,
    secciones: [
      { h: 'Hoja 1: productos', b: [
        { tabla: { cab: ['Columna', 'Para qué'], filas: [
          ['Código', 'Uno por producto, que no se repita (ej. COD-0001)'],
          ['Nombre', 'Igual al que usas en tus publicaciones'],
          ['Costo', 'Lo que te costó la unidad, con el flete'],
          ['Precio de venta', 'El que cobras'],
          ['Stock mínimo', 'Cuando bajes de aquí, toca reponer'],
          ['Stock actual', 'Fórmula: entradas − salidas (de la hoja 2)'],
        ] } },
      ] },
      { h: 'Hoja 2: movimientos', b: [
        'Cada vez que entra o sale mercancía, una fila: **fecha, código, tipo (entrada o salida), cantidad y nota** (compra, venta, devolución, ajuste).',
        'El stock actual de cada producto se calcula con SUMAR.SI.CONJUNTO: la suma de las entradas de ese código menos la suma de sus salidas. Así no escribes el stock a mano y queda la historia de cada movimiento.',
        { nota: 'Nunca corrijas el stock borrando o cambiando el número: anota un movimiento de «ajuste» con la diferencia. Si no, no sabrás por qué cambió.' },
      ] },
      { h: 'Tres costumbres que lo hacen funcionar', b: [
        { lista: [
          '**Anotar todo el mismo día**, sobre todo las ventas por fuera (tienda, WhatsApp, redes).',
          '**Contar físico una vez al mes** y cargar la diferencia como ajuste. Si un producto siempre sale distinto, el problema es de proceso, no del conteo.',
          '**Una sola persona responsable** del archivo, o una copia compartida: dos Excel distintos es la receta del desorden.',
        ] },
      ] },
      { h: 'Cuándo el Excel ya no alcanza', b: [
        { lista: [
          'Vendes en MercadoLibre **y** por fuera y el stock de tus publicaciones no coincide con lo que tienes.',
          'Te pasó vender algo que ya no tenías.',
          'Pasas horas copiando ventas al archivo.',
          'No sabes cuánto ganas de verdad por producto después de comisión y envío.',
        ] },
        'En ese punto conviene un sistema. Con el Inventario del plan Completo, el stock se sincroniza con MercadoLibre, las ventas de ML entran con un clic, las de tienda y redes descuentan del mismo stock y ves la ganancia real de cada producto. Y si te gusta el Excel, los reportes se descargan en Excel: [mira cómo funciona](/como-funciona#inventario).',
      ] },
    ],
    preguntas: [
      { p: '¿Cómo calculo el stock en Excel automáticamente?', r: 'Con una hoja de movimientos y la función SUMAR.SI.CONJUNTO: suma las entradas del producto y réstale la suma de sus salidas. Así el stock se actualiza solo cada vez que anotas un movimiento.' },
      { p: '¿Cada cuánto debo contar el inventario?', r: 'Al menos una vez al mes los productos que más se mueven. Las diferencias se cargan como ajuste, nunca borrando el número.' },
      { p: '¿Excel sirve para vender en MercadoLibre?', r: 'Sirve al empezar. Cuando tienes muchas ventas o vendes también por fuera, mantenerlo al día a mano se vuelve lento y aparecen diferencias con el stock de tus publicaciones.' },
    ],
    videos: ['dttyKRxjiec'],
    accion: { texto: 'Tu stock sincronizado con MercadoLibre y la ganancia real de cada producto, sin copiar ventas a mano.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'comprar-al-mayor-para-revender',
    titulo: 'Comprar al mayor para revender en MercadoLibre: cómo empezar sin perder',
    tituloSeo: 'Comprar al mayor para revender en MercadoLibre',
    descripcion: 'Cómo comprar mercancía al mayor en Venezuela para revender en MercadoLibre: dónde buscar mayoristas, cuánto comprar, cómo negociar y cómo calcular el precio.',
    resumen: 'Para comprar al mayor y revender en MercadoLibre: elige primero productos que ya se vendan, compara varios mayoristas, empieza con la cantidad mínima, y calcula tu precio desde el costo por unidad más comisión, envío y la ganancia que quieres. Repón solo lo que se vendió.',
    actualizada: '2026-12-08',
    lectura: 5,
    secciones: [
      { h: 'Dónde conseguir mercancía al mayor', b: [
        { lista: [
          '**Mayoristas y distribuidores locales:** en las zonas comerciales de las ciudades grandes y en los mercados mayoristas. Ventaja: ves el producto y te lo llevas el mismo día.',
          '**Importadores** que venden por caja o por bulto (ropa, perfumes, maquillaje, accesorios de celular, repuestos).',
          '**Fabricantes nacionales**, para productos donde no necesitas importar.',
          '**Importar tú mismo** cuando ya tienes volumen: [cómo importar de China](/guias/como-importar-de-china-a-venezuela).',
        ] },
      ] },
      { h: 'Antes de pagar', b: [
        { lista: [
          'Compara precio, mínimo de compra y si te dan factura.',
          'Revisa la mercancía (o una muestra) antes de llevarte el lote.',
          'Pregunta si cambian lo que venga defectuoso.',
          'Desconfía de precios muy por debajo de todos los demás: puede ser imitación o mercancía con problemas.',
        ] },
      ] },
      { h: 'Cuánto comprar la primera vez', b: [
        'Lo mínimo que te acepten, de varios productos distintos, para ver cuál se mueve. Comprar mucho de uno solo para conseguir mejor precio es la forma más común de quedarse con mercancía parada.',
        'Cuando un producto ya se vende solo, ahí sí negocia mejor precio por más cantidad.',
      ] },
      { h: 'Cómo poner el precio', b: [
        'Parte del **costo por unidad** (lo que pagaste ÷ unidades, más el traslado). Súmale la ganancia que quieres y verifica que, después de la **comisión de MercadoLibre** y el **envío**, te quede. La cuenta paso a paso está en [comisión de MercadoLibre](/guias/comision-mercadolibre-venezuela).',
        'Después compara con la competencia. Si a ese precio no puedes competir, mejor saberlo antes de comprar el siguiente lote.',
      ] },
      { h: 'Cuando ya revendes varios productos', b: [
        'Saber qué reponer y cuánto se vuelve difícil a ojo. El Inventario del plan Completo te dice qué reponer según lo que vendes en todos tus canales, y ves la ganancia real de cada producto: [mira cómo funciona](/como-funciona#inventario).',
      ] },
    ],
    preguntas: [
      { p: '¿Qué es lo más rentable para comprar al mayor y revender?', r: 'Lo que ya tiene ventas, poca competencia y aguanta la comisión y el envío dejándote ganancia. Ropa, perfumes, maquillaje y accesorios se buscan mucho al mayor, pero también tienen mucha competencia: haz la cuenta antes.' },
      { p: '¿Necesito RIF para comprar al mayor?', r: 'Muchos mayoristas venden sin pedirlo, pero si quieres factura a tu nombre normalmente te lo piden. Pregunta al mayorista antes.' },
      { p: '¿Cuánto debo ganar al revender?', r: 'Depende del producto y la competencia. Lo importante es que, después de comisión, envío y costo, te quede una ganancia que valga tu tiempo. Mírala como rentabilidad sobre lo que invertiste.' },
    ],
    accion: { texto: 'Qué reponer, cuánto y cuánto ganas de verdad con cada producto.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'casillero-para-traer-mercancia-a-venezuela',
    titulo: 'Casillero para traer mercancía a Venezuela: cómo funciona y qué sumar al costo',
    tituloSeo: 'Casillero para traer mercancía a Venezuela: cómo funciona',
    descripcion: 'Cómo funciona un casillero (courier) para traer mercancía de Estados Unidos o China a Venezuela, cómo se cobra y qué sumar al costo para revender con ganancia.',
    resumen: 'Un casillero es una dirección en el exterior (por ejemplo en Miami o en China) que te da un courier. Compras en línea, envías a esa dirección y el courier lo trae a Venezuela cobrando por peso o por volumen. Para revender, suma ese costo y los impuestos a cada unidad antes de poner el precio.',
    actualizada: '2026-12-08',
    lectura: 4,
    secciones: [
      { h: 'Cómo funciona', b: [
        { lista: [
          'Te registras con un courier y te da una **dirección a tu nombre** en el exterior.',
          'Compras en la tienda o al proveedor y pones esa dirección de envío.',
          'El courier recibe, pesa y mide el paquete, y te avisa cuánto cuesta traerlo.',
          'Pagas y lo traen a Venezuela, a su oficina o a tu dirección.',
        ] },
      ] },
      { h: 'Cómo se cobra', b: [
        'Normalmente por **kilo** o por **peso volumétrico** (cuánto espacio ocupa), el que sea mayor. Por eso una caja grande y liviana puede salir cara.',
        { lista: [
          '**Consolida:** junta varios paquetes en uno antes de que lo envíen. Suele salir más barato.',
          '**Pide quitar cajas de más** si el courier lo permite: menos volumen, menos costo.',
          '**Aéreo o marítimo:** el aéreo llega antes y cuesta más; el marítimo es más barato y tarda más.',
        ] },
        { nota: 'Las tarifas, los impuestos y los productos permitidos cambian según el courier. Compáralos y pregúntalos antes de comprar.' },
      ] },
      { h: 'Qué sumar al costo para revender', b: [
        'Al precio del producto súmale: el envío hasta el casillero, el costo del courier, los impuestos o gastos de aduana y el traslado final. Divide entre las unidades: ese es tu costo real.',
        'Con ese costo haces la cuenta de [lo que te queda en MercadoLibre](/guias/comision-mercadolibre-venezuela). Si no cierra, prueba con más cantidad por envío o con otra vía ([importar como carga](/guias/como-importar-de-china-a-venezuela)).',
      ] },
      { h: 'Llevar la cuenta', b: [
        'Si traes mercancía seguido, registra cada compra con todos sus costos para saber tu ganancia real. Con el Inventario del plan Completo ves lo que pediste, lo que llegó y lo que ganas de cada producto: [mira cómo funciona](/como-funciona#inventario).',
      ] },
    ],
    preguntas: [
      { p: '¿Qué es un casillero internacional?', r: 'Es una dirección en otro país (por ejemplo en Estados Unidos o China) que te da una empresa de courier para que tus compras lleguen ahí y luego te las envíen a Venezuela.' },
      { p: '¿Qué es el peso volumétrico?', r: 'Es un peso calculado según el tamaño de la caja. Si la caja es grande y liviana, te cobran por ese peso y no por el real.' },
      { p: '¿Conviene casillero para revender?', r: 'Sí para pocas cajas y productos livianos o de valor alto. Para volúmenes grandes suele convenir más la carga consolidada o el contenedor.' },
    ],
    accion: { texto: 'Lo que pediste, lo que llegó y lo que ganas de cada producto.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'vender-con-cashea',
    titulo: 'Cashea para comercios (Cashea Merchant): portal de aliados, costos y cómo afiliarte',
    tituloSeo: 'Cashea Merchant: portal de aliados, costos y afiliación',
    descripcion: 'Qué es Cashea Merchant, cómo entrar al portal web de aliados, cuánto cobra Cashea a los comercios, qué documentos pide y cómo afiliar tu negocio.',
    resumen: 'Cashea Merchant es el portal web de Cashea para comercios aliados: se entra en merchants.cashea.app y ahí se manejan las órdenes, los usuarios y los pagos. Para afiliarte, Cashea pide el RIF, el documento de tu negocio y la cédula de quienes firman. Según su página, cobra $50 + IVA una sola vez, 2 % o 5 % de cada venta y entre 2 % y 4 % por el adelanto semanal de las cuotas (diciembre de 2026).',
    actualizada: '2026-12-22',
    lectura: 5,
    secciones: [
      { h: 'Cashea Merchant: cómo entrar al portal de aliados', b: [
        'El portal web de aliados está en [merchants.cashea.app](https://merchants.cashea.app/). Es solo para comercios: si lo que quieres es comprar en cuotas, eso se hace en la app de Cashea para usuarios.',
        'Según Cashea, en el portal puedes:',
        { lista: [
          'Ver el historial de transacciones y gestionar las órdenes abiertas y los cambios.',
          'Validar la identidad del cliente.',
          'Ver los pagos que Cashea le hizo a tu comercio y tu saldo a favor, y descargarlos en CSV o PDF.',
          'Agregar o quitar usuarios y decidir qué puede hacer cada uno.',
        ] },
        { nota: 'Nosotros no somos parte de Cashea y no podemos ayudarte con tu cuenta. Si no puedes entrar, escríbeles a ellos; y revisa siempre que la dirección termine en cashea.app antes de poner tu clave.' },
      ] },
      { h: 'Usuarios del portal: administrador y cajero', b: [
        'El administrador invita a cada persona desde la sección Usuarios, con su correo y su rol (**Administrador** o **Cajero**). A la persona le llega un correo para crear su contraseña.',
        'Si alguien deja de trabajar contigo, se desactiva su usuario en la misma sección. Si el que se fue era el único administrador, el cambio lo tiene que pedir a Cashea quien firmó el contrato.',
      ] },
      { h: 'Cómo funciona Cashea para el comercio', b: [
        'El cliente te paga una inicial al comprar y el resto en cuotas cada 14 días, sin interés. Cashea se encarga de cobrar las cuotas y te adelanta cada semana el dinero de tus ventas en cuotas. Si el cliente se atrasa o no paga, el riesgo lo asume Cashea.',
        'Cashea no permite subir el precio cuando el cliente paga con Cashea: tiene que ser el mismo que con otras formas de pago. Por eso conviene sumar sus costos antes de afiliarte y ver si tu ganancia los aguanta.',
      ] },
      { h: 'Cuánto cobra Cashea a los comercios', b: [
        'Esto es lo que publica Cashea en su página para comercios (consultado en diciembre de 2026):',
        { tabla: { cab: ['Costo', 'Cuánto'], filas: [
          ['Activación', '$50 + IVA, un solo pago antes de tu primera venta'],
          ['Servicio tecnológico', '2 % o 5 % de cada venta con Cashea, según tu tipo de negocio'],
          ['Tarifa por adelanto', 'Entre 2 % y 4 % de lo que te adelantan, según tu tipo de negocio'],
        ] } },
        { nota: 'Las condiciones pueden cambiar y las tuyas son las de tu contrato. Confírmalas en [cashea.app/comercios](https://www.cashea.app/comercios) antes de decidir.' },
      ] },
      { h: 'Qué piden para afiliarte', b: [
        'La afiliación se hace en línea: creas tu cuenta, pones los datos de tu negocio y subes los documentos. Cambian según el tipo de negocio:',
        { tabla: { cab: ['Tipo de negocio', 'Documentos'], filas: [
          ['Empresa', 'RIF, acta constitutiva y cédula de los firmantes'],
          ['Emprendimiento', 'RIF, certificado del registro nacional de emprendimiento y cédula de los firmantes'],
          ['Firma personal', 'RIF, documento constitutivo y cédula de los firmantes'],
        ] } },
        'Cashea evalúa cada solicitud y puede tardar varios días. No afilia negocios de tabaco, cigarrillos electrónicos, armas, tarjetas de regalo, apuestas ni suscripciones, entre otros.',
      ] },
      { h: 'Cashea y MercadoLibre', b: [
        'Son cosas distintas: MercadoLibre es donde publicas y te encuentran; Cashea es una forma de pago que ofrece tu negocio (en tu tienda física o en línea). Muchos comercios usan los dos.',
        'Algunos marketplaces nuevos de Venezuela, como Yummy Marketplace, ya aceptan pagos con Cashea. Antes de abrir otro canal, piensa en el stock: si vendes en varios lados, necesitas que el inventario esté al día en todos para no vender lo que no tienes.',
      ] },
      { h: 'Si vendes en varios canales', b: [
        'Con el Inventario del plan Completo las ventas de tu tienda, WhatsApp y redes descuentan del mismo stock que MercadoLibre, y MercadoLibre se entera: [mira cómo funciona](/como-funciona#inventario).',
      ] },
    ],
    preguntas: [
      { p: '¿Qué es Cashea Merchant?', r: 'Es el portal web de Cashea para los comercios aliados. Ahí el negocio ve sus órdenes, sus pagos y sus usuarios. La dirección es merchants.cashea.app.' },
      { p: '¿Cuánto cobra Cashea a los comercios?', r: 'Según su página para comercios (diciembre de 2026): $50 + IVA una sola vez, 2 % o 5 % de cada venta según el tipo de negocio, y entre 2 % y 4 % de lo que te adelanta cada semana.' },
      { p: '¿Puedo afiliar un emprendimiento sin empresa registrada?', r: 'Cashea acepta emprendimientos con RIF y certificado del registro nacional de emprendimiento, además de empresas y firmas personales. Ellos evalúan cada solicitud.' },
      { p: '¿Qué pasa si el cliente no paga las cuotas?', r: 'Según Cashea, ese riesgo lo asume Cashea: el comercio recibe igual el dinero de sus ventas en cuotas.' },
      { p: '¿Puedo usar Cashea en MercadoLibre?', r: 'No: MercadoLibre tiene sus propias formas de pago. Cashea es para las ventas de tu propio negocio (tienda física o en línea) y algunos marketplaces que lo aceptan.' },
    ],
    accion: { texto: 'Un solo stock para MercadoLibre, tu tienda, WhatsApp y redes.', ruta: '/soluciones/inventario-para-vendedores-mercadolibre', boton: 'Ver el inventario' },
  },

  {
    slug: 'dropshipping-en-venezuela',
    titulo: 'Dropshipping en Venezuela: qué es y si funciona con MercadoLibre',
    tituloSeo: 'Dropshipping en Venezuela: ¿funciona con MercadoLibre?',
    descripcion: 'Qué es el dropshipping, cómo funciona en Venezuela, si se puede hacer en MercadoLibre y qué riesgos tiene para tu reputación.',
    resumen: 'El dropshipping es vender sin tener el producto: publicas, el cliente paga y un proveedor despacha por ti. En Venezuela funciona mejor con proveedores locales que tienen el stock aquí. Traer cada pedido desde el exterior tarda demasiado para MercadoLibre, que exige despachar a tiempo: las demoras y cancelaciones dañan tu reputación.',
    actualizada: '2026-12-08',
    lectura: 4,
    secciones: [
      { h: 'Cómo funciona', b: [
        { lista: [
          'Publicas productos de un proveedor que tiene el stock.',
          'El cliente te compra y te paga.',
          'Tú le pides el producto al proveedor y él lo despacha (o te lo entrega para que despaches).',
          'Tu ganancia es la diferencia entre lo que cobraste y lo que le pagas al proveedor, menos comisiones y envío.',
        ] },
      ] },
      { h: '¿Funciona con MercadoLibre?', b: [
        'MercadoLibre te mide por **despachar a tiempo** y por **no cancelar**. Si el producto viene de afuera y tarda semanas, o el proveedor se queda sin stock, el que pierde reputación eres tú.',
        { lista: [
          '**Puede funcionar:** con un proveedor local de confianza, con stock real y que te avise al momento si algo se agota.',
          '**Suele salir mal:** traer cada pedido desde China o Estados Unidos después de la venta.',
        ] },
        { nota: 'Lee las condiciones de MercadoLibre sobre tiempos de despacho y disponibilidad antes de publicar productos que no tienes.' },
      ] },
      { h: 'Riesgos', b: [
        { lista: [
          'Vender algo que el proveedor ya no tiene.',
          'Poco control de la calidad y del empaque.',
          'Márgenes chicos: el proveedor también gana.',
          'Reclamos que caen sobre tu cuenta, no sobre la del proveedor.',
        ] },
      ] },
      { h: 'El paso siguiente', b: [
        'Muchos empiezan así y, cuando un producto ya se vende, compran unidades para tenerlas ([comprar al mayor](/guias/comprar-al-mayor-para-revender)). Con stock propio controlas tiempos, calidad y ganancia.',
        'Si tienes stock en varios lugares (tuyo y de un proveedor), el Inventario del plan Completo te ayuda a que el stock de tus publicaciones no se descuadre: [mira cómo funciona](/como-funciona#inventario).',
      ] },
    ],
    preguntas: [
      { p: '¿Qué es el dropshipping?', r: 'Es un modelo en el que vendes productos sin tenerlos: cuando alguien compra, el proveedor despacha el pedido y tú te quedas con la diferencia de precio.' },
      { p: '¿Se puede hacer dropshipping en MercadoLibre Venezuela?', r: 'Se puede con proveedores locales que tengan stock real y despachen a tiempo. Traer cada pedido desde el exterior suele terminar en demoras y cancelaciones que dañan tu reputación.' },
      { p: '¿Qué es Dropi?', r: 'Es una de las plataformas de dropshipping que conectan vendedores con proveedores en Latinoamérica. Revisa si opera en tu zona y con qué tiempos de entrega antes de usarla.' },
    ],
    accion: { texto: '¿Empiezas de cero? El Programa Despegue te acompaña 8 semanas.', ruta: '/despegue', boton: 'Ver el Programa Despegue' },
  },
  // 19-12 (posicionamiento: «tealca» es la búsqueda más grande de lo nuestro, 211 y +66 % en Trends). Datos del rastreo
  // ZOOM que usa el sistema (lib/rastreoZoom.ts); TEALCA solo lo público (su página de rastreo con el número de guía).
  {
    slug: 'como-rastrear-envio-zoom-tealca',
    titulo: 'Cómo rastrear un envío ZOOM o TEALCA de MercadoLibre Venezuela',
    tituloSeo: 'Cómo rastrear un envío ZOOM o TEALCA de MercadoLibre',
    descripcion: 'Dónde está el número de guía de tu compra o venta en MercadoLibre, cómo rastrearla en ZOOM o TEALCA y qué significa cada estado.',
    resumen: 'Para rastrear un envío de MercadoLibre Venezuela necesitas el número de guía de la agencia (no el número de la venta). Con ZOOM lo consultas en zoom.red y con TEALCA en tealca.com. Si la guía no aparece, puede que el paquete todavía no se haya procesado en la oficina de origen: suele aparecer en unas horas.',
    actualizada: '2026-12-19',
    lectura: 5,
    secciones: [
      { h: 'Qué necesitas: el número de guía', b: [
        'El número de la venta de MercadoLibre **no sirve** para rastrear. Lo que necesitas es el **número de guía** que genera la agencia (ZOOM o TEALCA) cuando se despacha el paquete.',
        { lista: [
          '**Si compraste:** el vendedor suele enviarte la guía por los mensajes de la venta. Si no la tienes, pídesela por ahí.',
          '**Si vendiste:** la guía sale en la etiqueta que imprimes y en el portal de MercadoEnvíos.',
        ] },
      ] },
      { h: 'Cómo rastrear en ZOOM', b: [
        'Entra en la página de rastreo de ZOOM (zoom.red), escribe el número de guía y verás el recorrido completo del paquete: cada oficina por la que pasó, con fecha y hora, y la oficina de destino donde se retira.',
      ] },
      { h: 'Cómo rastrear en TEALCA', b: [
        'Entra en tealca.com, busca la opción de rastreo y escribe el número de guía. Verás el estado del envío y su recorrido.',
      ] },
      { h: 'Qué significa cada estado', b: [
        { tabla: { cab: ['Estado', 'Qué quiere decir'], filas: [
          ['Sin procesar en origen', 'La guía se creó, pero el paquete todavía no se registró en la oficina. Pasa por unas horas, a veces hasta el día siguiente.'],
          ['En tránsito', 'El paquete va camino a la oficina de destino.'],
          ['En oficina de destino', 'Llegó: ya se puede retirar en esa oficina con la cédula del destinatario.'],
          ['Entregado', 'El paquete se retiró o se entregó.'],
          ['Con novedad', 'Algo lo detuvo: retraso, dirección o datos que revisar. Conviene llamar a la agencia.'],
          ['Devuelto', 'El paquete vuelve a la oficina de origen.'],
          ['No encontrada', 'El número está mal escrito o todavía no existe en el sistema de la agencia.'],
        ] } },
        { nota: 'Cada agencia usa sus propios nombres para los estados. La tabla agrupa los más comunes para que sepas qué está pasando.' },
      ] },
      { h: 'Si el paquete está trabado', b: [
        { lista: [
          '**Revisa la fecha del último movimiento:** si pasaron varios días sin cambios, ya vale la pena preguntar.',
          '**Si compraste:** escríbele al vendedor por la venta; él puede reclamar a la agencia con sus datos.',
          '**Si vendiste:** llama a la agencia con el número de guía antes de que el comprador abra un reclamo. Un aviso a tiempo al comprador cuida tu calificación.',
          '**En oficina y sin retirar:** recuérdale al comprador que lo retire. Los paquetes que nadie busca terminan devueltos.',
        ] },
      ] },
      { h: 'Para vendedores: menos «¿dónde está mi envío?»', b: [
        'Esa pregunta llega todos los días. Se evita casi siempre mandando la guía apenas despachas y revisando los envíos que se quedan quietos antes de que el comprador pregunte.',
        'Con [Despachos ZOOM y TEALCA](/soluciones/despachos-zoom-tealca) el sistema le escribe a cada comprador su guía por MercadoLibre y te muestra en qué va cada envío ZOOM, para encontrar los trabados a tiempo.',
      ] },
    ],
    preguntas: [
      { p: '¿Puedo rastrear con el número de venta de MercadoLibre?', r: 'No. ZOOM y TEALCA rastrean con su propio número de guía. Lo tiene el vendedor y suele enviarlo por los mensajes de la venta.' },
      { p: '¿Por qué mi guía de ZOOM no aparece?', r: 'Lo más común es que el paquete todavía no se haya procesado en la oficina de origen: aparece en unas horas. Si pasa más de un día, revisa el número con el vendedor.' },
      { p: '¿Qué necesito para retirar en la oficina?', r: 'Normalmente la cédula del destinatario y el número de guía. Confirma con la agencia si va a retirar otra persona.' },
      { p: '¿Cuánto tarda un envío de ZOOM o TEALCA?', r: 'Depende de la ruta. Entre ciudades grandes suele llegar en pocos días hábiles; a zonas lejanas puede tardar más. El rastreo te dice en qué oficina va.' },
    ],
    videos: ['ozc_2WXk9hU'],
    accion: { texto: '¿Vendes en MercadoLibre? Avisa la guía a cada comprador y encuentra los envíos trabados antes del reclamo.', ruta: '/soluciones/despachos-zoom-tealca', boton: 'Ver Despachos ZOOM y TEALCA' },
  },
]

export const guiaPorSlug = (slug: string) => GUIAS.find(g => g.slug === slug) ?? null
