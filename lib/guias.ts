import { DEFAULT_SHIPPING_TABLE } from '@/lib/mlShipping'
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
  titulo: string          // <title> y h1
  descripcion: string     // meta description (≤ 160 caracteres)
  resumen: string         // la respuesta corta, arriba de todo (la que suelen citar Google y las IA)
  actualizada: string     // AAAA-MM-DD
  lectura: number         // minutos
  secciones: Seccion[]
  preguntas: { p: string; r: string }[]
  accion: { texto: string; ruta: string; boton: string }
}

const fmt = (n: number) => n.toLocaleString('de-DE')
const TABLA_ENVIO = DEFAULT_SHIPPING_TABLE.map((t, i, a) => [
  t.maxKg >= 999 ? `Más de ${fmt(a[i - 1].maxKg)} kg` : `Hasta ${fmt(t.maxKg)} kg`,
  `$${fmt(t.minPrice)}`,
])

export const GUIAS: Guia[] = [
  {
    slug: 'como-vender-en-mercadolibre-venezuela',
    titulo: 'Cómo vender en MercadoLibre Venezuela: guía paso a paso',
    descripcion: 'Qué necesitas para empezar a vender en MercadoLibre Venezuela, cómo publicar, poner el precio, responder, despachar y cuidar tu reputación.',
    resumen: 'Para vender en MercadoLibre Venezuela necesitas una cuenta verificada, publicaciones completas (título claro, buenas fotos y ficha técnica), un precio que cubra la comisión y el envío, responder rápido y despachar a tiempo. Las primeras ventas construyen la reputación que después te da visibilidad.',
    actualizada: '2026-12-02',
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
    accion: { texto: '¿Empiezas de cero o tu cuenta está parada? El Programa Despegue te acompaña 8 semanas.', ruta: '/despegue', boton: 'Ver el Programa Despegue' },
  },

  {
    slug: 'comision-mercadolibre-venezuela',
    titulo: 'Comisión de MercadoLibre Venezuela: cuánto te queda de cada venta',
    descripcion: 'Cómo calcular lo que realmente te queda al vender en MercadoLibre Venezuela: comisión, envío, tasa de cambio y costo del producto, con un ejemplo paso a paso.',
    resumen: 'De cada venta en MercadoLibre Venezuela te queda: el precio cobrado, menos la comisión de MercadoLibre (en las cuentas que manejamos ronda el 12 %), menos el envío que te toque, menos lo que te costó el producto. Si repones mercancía a una tasa distinta a la BCV, también hay que restar esa diferencia.',
    actualizada: '2026-12-02',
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
    accion: { texto: 'Rentabilidad real de cada producto, después de comisión, envío y cambio.', ruta: '/como-funciona#inventario', boton: 'Ver cómo funciona' },
  },

  {
    slug: 'envio-gratis-mercadoenvios-venezuela',
    titulo: 'Envío gratis en MercadoEnvíos Venezuela: precio mínimo por peso',
    descripcion: 'Tabla de precio mínimo por peso para mantener el envío gratis en MercadoEnvíos Venezuela, y cómo hacer promociones sin perderlo.',
    resumen: 'En MercadoEnvíos Venezuela el envío gratis depende del peso del paquete y del precio: cada rango de peso tiene un precio mínimo. Si el precio final (con descuento) queda por debajo de ese mínimo, la publicación pierde el envío gratis.',
    actualizada: '2026-12-02',
    lectura: 4,
    secciones: [
      { h: 'Tabla de referencia', b: [
        'Esta es la tabla que usamos (vigente desde octubre de 2026). MercadoLibre la actualiza de vez en cuando: si notas una diferencia, manda la de tu cuenta.',
        { tabla: { cab: ['Peso del paquete', 'Precio mínimo para envío gratis'], filas: TABLA_ENVIO } },
      ] },
      { h: 'Por qué importa tanto', b: [
        'El envío gratis es de lo que más pesa cuando el comprador elige entre dos publicaciones parecidas. Perderlo por unos centavos de descuento suele costar más ventas de las que gana la promoción.',
      ] },
      { h: 'Promociones sin perder el envío gratis', b: [
        'Antes de aplicar un descuento, calcula el **descuento máximo** que aguanta cada producto: el que deja el precio final justo en el mínimo de su rango de peso. Ejemplo: un producto de 0,8 kg publicado a $9 está en el rango «hasta 1 kg» (mínimo $7). El descuento máximo es de 22 %: con más, pierde el envío gratis.',
        { nota: 'Pesa bien tus productos con el empaque. Un paquete de 1,05 kg ya está en el rango siguiente, con un mínimo más alto.' },
      ] },
      { h: 'Más unidades, más chances', b: [
        'Si un producto está por debajo del mínimo, a veces el carrito de 2 o 3 unidades sí lo alcanza. Pero ojo: al sumar unidades también sube el peso y puede saltar de rango. Hay que calcularlo unidad por unidad, no dividiendo.',
      ] },
    ],
    preguntas: [
      { p: '¿Cuándo pierdo el envío gratis en MercadoEnvíos?', r: 'Cuando el precio final del producto (con el descuento aplicado) queda por debajo del precio mínimo que corresponde a su rango de peso.' },
      { p: '¿El peso es el del producto o el del paquete?', r: 'El del paquete como sale despachado, con su empaque. Pesa siempre con la caja o la bolsa incluida.' },
      { p: '¿Cada cuánto cambia la tabla?', r: 'MercadoLibre la ajusta cada cierto tiempo. Esta es la que usamos desde octubre de 2026; si tu cuenta muestra otra, guíate por la de tu cuenta.' },
    ],
    accion: { texto: 'Promociones en lote sin perder el envío gratis, con el plan Completo.', ruta: '/como-funciona#inventario', boton: 'Ver cómo funciona' },
  },

  {
    slug: 'responder-preguntas-mercadolibre',
    titulo: 'Cómo responder preguntas en MercadoLibre más rápido (y vender más)',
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
    accion: { texto: 'Mira cómo responde la IA las preguntas de tus cuentas, con los datos de tu negocio.', ruta: '/como-funciona#preguntas', boton: 'Ver cómo funciona' },
  },

  {
    slug: 'como-ser-mercadolider',
    titulo: 'Cómo llegar a MercadoLíder en MercadoLibre Venezuela',
    descripcion: 'Qué mide la reputación de MercadoLibre, qué te baja el termómetro y qué hacer para llegar a MercadoLíder. Con un caso real: de cero a MercadoLíder en 60 días.',
    resumen: `Para llegar a MercadoLíder necesitas vender con constancia y mantener la reputación en verde: entregar a tiempo, no cancelar y tener pocos reclamos. Es posible hacerlo rápido: llevamos una cuenta nueva, con reputación gris, a MercadoLíder en ${CASO_FINAL.dias} días con más de ${CASO_FINAL.ventas} ventas.`,
    actualizada: '2026-12-02',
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
    accion: { texto: '8 semanas de acompañamiento para que tu cuenta despegue.', ruta: '/despegue', boton: 'Ver el Programa Despegue' },
  },

  {
    slug: 'precio-en-dolares-mercadolibre-venezuela',
    titulo: 'Precios en dólares y bolívares en MercadoLibre Venezuela: tasa BCV',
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
    accion: { texto: 'Rentabilidad real de cada producto, después de comisión, envío y cambio.', ruta: '/como-funciona#inventario', boton: 'Ver cómo funciona' },
  },
]

export const guiaPorSlug = (slug: string) => GUIAS.find(g => g.slug === slug) ?? null
