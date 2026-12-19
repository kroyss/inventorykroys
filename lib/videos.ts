// Videos largos del canal de YouTube (19-12-2026, posicionamiento: que los videos salgan también en Google).
// Esta lista es la BASE (títulos, fecha y duración leídos del canal el 19-12). Los videos NUEVOS no hace falta
// agregarlos: /videos lee el feed público del canal (lib/videosCanal.ts) y los suma solos. Aquí solo se agrega un
// video cuando se quiere ponerlo dentro de una guía (Guia.videos en lib/guias.ts) o en una serie de /aprende.
// Fuera a propósito: «Cómo borrar la caché» (no es del tema del sitio). Rakuten entró el 19-12 con la guía de ahorrar en compras. Los shorts no van.

export const CANAL_ID = 'UCdvzmLA4djLtAv2MYV5HuFA'

export interface Video {
  id: string
  titulo: string
  /** Fecha de subida (ISO con zona, como la da YouTube). */
  fecha: string
  /** Duración en segundos. */
  seg: number
  serie: 'curso' | 'cero' | 'mas'
  /** Primera línea de la descripción de YouTube. */
  desc: string
}

export const SERIES: Record<Video['serie'], string> = {
  curso: 'Curso Vendedor',
  cero: 'Vendedor Desde Cero: de cero a MercadoLíder en 60 días',
  mas: 'Más videos',
}

export const VIDEOS: Video[] = [
  { id: 'rGK9ObP06sQ', titulo: '¡Ya somos MercadoLíderes! +80 ventas en 60 días (Vendedor Desde Cero Ep. 9)', fecha: '2026-11-16T08:45:34-08:00', seg: 557, serie: 'cero',
    desc: '¡Lo logramos! Después de 60 días con esta cuenta que arrancó desde cero, sin reputación y sin ventas, hoy somos oficialmente MercadoLíderes 🏆 con más de 80 ventas en el camino.' },
  { id: 'xE61iNhTSKo', titulo: '55 días, 40 ventas: activamos promociones para seguir creciendo (Vendedor Desde Cero Ep. 8)', fecha: '2026-11-09T10:02:37-08:00', seg: 519, serie: 'cero',
    desc: '¡55 días con nuestra cuenta desde cero y ya vamos por 40 ventas! 🚀 En este video revisamos el panel de métricas, analizamos qué estrategias nos están funcionando y activamos promociones con descuentos para seguir potenciando las ventas — todo esto en el camino hacia ser MercadoLíder.' },
  { id: 'CRZioF_klPA', titulo: '13 ventas en 3 días: así avanzamos hacia ser MercadoLíder (Vendedor Desde Cero Ep. 7)', fecha: '2026-10-23T11:54:26-07:00', seg: 287, serie: 'cero',
    desc: '¡13 ventas en solo 3 días! 🚀 Todo gracias a la activación de MercadoEnvíos, seguimos avanzando con nuestra cuenta desde cero — que arrancó con cero reputación y cero ventas — y ahora estamos cada vez más cerca de alcanzar el siguiente nivel: ser MercadoLíder.' },
  { id: 'xuTrI3AiR68', titulo: '35 días: activé MercadoEnvíos y llegaron 4 ventas el mismo día (Ep. 6)', fecha: '2026-10-21T11:52:57-07:00', seg: 447, serie: 'cero',
    desc: '35 días desde que empezamos esta cuenta desde cero, y nos activaron MercadoEnvíos — tardó 10 días en activarse desde que lo solicité. Lo interesante: el mismo día de la activación entraron 4 ventas nuevas. Ya vamos en 11 ventas totales, y el siguiente paso es cumplir los requisitos para subir a MercadoLíder.' },
  { id: 'HDb7QVVhOPA', titulo: '25 días vendiendo: varias ventas, MercadoEnvíos y mi primera factura (Vendedor Desde Cero Ep. 5)', fecha: '2026-10-10T08:00:26-07:00', seg: 434, serie: 'cero',
    desc: 'Ya pasaron 25 días desde que empezamos esta cuenta desde cero, y ya hemos logrado varias ventas. En este episodio hacemos un repaso completo: revisamos la postventa y cómo han mejorado nuestras publicaciones, solicitamos la activación de MercadoEnvíos, y te muestro paso a paso cómo es el proceso de pago de la factura a Mercado Libre.' },
  { id: 'BmgUERYc7z0', titulo: 'Primera venta lograda: así llegamos hasta aquí (Vendedor Desde Cero Ep. 4)', fecha: '2026-10-03T07:00:35-07:00', seg: 1389, serie: 'cero',
    desc: '¡Lo logramos! Primera venta con la cuenta desde cero. En este cuarto episodio hacemos un repaso completo: el resumen general de la cuenta, revisamos y mejoramos las publicaciones anteriores, y publicamos un producto nuevo con análisis de competencia incluido.' },
  { id: 'va9MVbzsM6w', titulo: 'Me pidieron validar mi identidad justo al publicar (Vendedor Desde Cero Ep. 3)', fecha: '2026-09-26T09:54:32-07:00', seg: 1148, serie: 'cero',
    desc: 'Tercer episodio de "Vendedor Desde Cero". Venimos de dos videos haciendo ajustes (precio y envío gratis), y en este repasamos cómo quedaron esos cambios, publicamos productos nuevos y nos encontramos con algo que le puede pasar a cualquier vendedor: justo al publicar, Mercado Libre nos pidió validar la identidad de la cuenta.' },
  { id: 'YZFuVA-MFQo', titulo: 'Así cambia MercadoEnvíos Venezuela el 1 de octubre: ventajas, desventajas y qué debes ajustar', fecha: '2026-09-22T12:51:13-07:00', seg: 825, serie: 'mas',
    desc: 'El 1 de octubre de 2026 cambian las condiciones de MercadoEnvíos en Venezuela: nuevos mínimos para envío gratis y un nuevo cálculo de costo según el peso y la cantidad de envíos que hagas al mes. En este video analizo el comunicado oficial completo, tabla por tabla, para que sepas exactamente qué cambia, quién sale beneficiado, quién sale perjudicado y qué debes ajustar en tus publicaciones antes de que entre en vigencia.' },
  { id: 'qyQZsNFupWs', titulo: 'Cero ventas, pocas vistas: así voy a mejorar mi publicación (Vendedor Desde Cero Ep. 2)', fecha: '2026-09-21T05:58:59-07:00', seg: 833, serie: 'cero',
    desc: 'Segundo episodio de la serie "Vendedor Desde Cero" y toca ser honestos: muy pocas vistas, ninguna compra todavía. En este video reviso qué está fallando en mi publicación y qué voy a mejorar para aumentar las posibilidades de conseguir mi primera venta y captar más compradores potenciales.' },
  { id: 'Cc1Hnr-qdm8', titulo: 'Vendiendo en Mercado Libre desde cero: ¿qué tan rápido puedo vender? (Vendedor Desde Cero Ep. 1)', fecha: '2026-09-15T10:51:06-07:00', seg: 1560, serie: 'cero',
    desc: 'Vendedor desde cero. En este video te muestro el proceso completo de mi primera publicación: configuración completa, características, descripción, precio, envíos y garantía, basado en 20 años de experiencia vendiendo en la plataforma.' },
  { id: 'RkwTd5tnWRM', titulo: 'Así evitas que Mercado Libre te rechace tus paquetes (guía de envíos) — (Curso Vendedor #5)', fecha: '2026-09-11T06:59:31-07:00', seg: 1381, serie: 'curso',
    desc: 'Elegir mal tu modelo de envío o embalar tus productos de forma incorrecta puede hacer que Mercado Libre te rechace paquetes — y eso afecta directo tu reputación como vendedor. En este video te explico cómo elegir el mejor modelo logístico según tu operación, cómo embalar correctamente cada tipo de producto, cómo etiquetar tus paquetes para que no te los rechacen, y qué tan rápido debes despachar para cuidar tu reputación. Al final te muestro cómo embalo yo mis productos en la práctica, y hablamos de hacia dónde va MercadoEnvíos en otros países.' },
  { id: 'KUNIv0LpdHU', titulo: 'Me denunciaron por propiedad intelectual en Mercado Libre (así lo resolví) — (Curso Vendedor #4)', fecha: '2026-09-08T16:52:51-07:00', seg: 1328, serie: 'curso',
    desc: 'Me denunciaron por propiedad intelectual en Mercado Libre (así lo resolví) — Curso Vendedor #4' },
  { id: '5sHEqdHp5HY', titulo: 'Así se ven las fotos que sí venden en Mercado Libre (+ IA gratis) — (Curso Vendedor #3)', fecha: '2026-09-06T15:37:51-07:00', seg: 2056, serie: 'curso',
    desc: 'Fotos que venden: cómo mejorar tus publicaciones con fotografía — Curso Vendedor #3' },
  { id: 'lK5Km9KvySI', titulo: 'Cómo publicar en Mercado Libre sin que te bloqueen (y vender más) — (Curso Vendedor #2)', fecha: '2026-08-27T11:18:26-07:00', seg: 2630, serie: 'curso',
    desc: '¿Ya te bloquearon o suprimieron una publicación en Mercado Libre? En este video 2 de mi serie "Central de Aprendizaje" te explico cómo publicar correctamente desde cero, cómo mejorar tus publicaciones con las características y descripción de tu producto, y los errores más comunes al completar características (incluyendo temas de propiedad intelectual) que te pueden generar una sanción o bloqueo en tu cuenta.' },
  { id: '0pnKn2Fgfvk', titulo: 'Cómo proteger tu cuenta de Mercado Libre en Venezuela (Curso Vendedor #1)', fecha: '2026-08-26T08:45:06-07:00', seg: 1107, serie: 'curso',
    desc: '¿Vas a empezar a vender en Mercado Libre? Antes de publicar tu primer producto necesitas tener esto resuelto: cómo funciona el ecosistema de Mercado Libre y sobre todo cómo proteger tu cuenta — el robo de cuentas y el phishing son de los problemas más comunes para un vendedor.' },
  { id: 'dttyKRxjiec', titulo: 'Sistema de Inventario GRATIS en Excel — Nunca Más Pierdas Stock', fecha: '2026-08-21T13:28:31-07:00', seg: 1144, serie: 'mas',
    desc: '¿Sabes exactamente cuánto stock tienes de cada producto ahora mismo? La mayoría de vendedores no lo sabe hasta que ya perdieron una venta o compraron de más.' },
  { id: '3LD4Juc2o2M', titulo: 'Reputación en Mercado Libre Venezuela: el error que te quita visibilidad y ventas', fecha: '2026-08-10T08:09:46-07:00', seg: 530, serie: 'mas',
    desc: '¿Sabías que tu reputación en Mercado Libre Venezuela afecta directamente cuántas personas ven tu producto? En este video analizamos casos reales: cómo un vendedor con baja reputación pierde exposición en las búsquedas, por qué sus ventas caen aunque tenga buen precio, y el tema que nadie habla — las calificaciones contradictorias y cómo destruyen tu historial sin que puedas hacer mucho.' },
  { id: 'vtukSvpJ1tE', titulo: 'Por qué los productos baratos en Mercado Libre Venezuela te pueden quebrar', fecha: '2026-08-08T04:58:00-07:00', seg: 606, serie: 'mas',
    desc: '¿Crees que vender productos baratos en Mercado Libre Venezuela es más fácil? En este video te muestro con números reales por qué un producto menor a $5 puede convertirse en una trampa que te hace trabajar gratis — o peor, perder dinero.' },
  { id: '9gXgOaKSlK0', titulo: 'Rakuten: Gana Dinero de Regreso en tus Compras Online (Cashback REAL)', fecha: '2026-08-16T04:33:21-07:00', seg: 574, serie: 'mas',
    desc: '¿Sabías que puedes recibir dinero de regreso cada vez que compras online? En este video te muestro cómo funciona Rakuten, una plataforma de cashback real — y te muestro los pagos reales que he recibido en mi cuenta.' },
  { id: 'i8c5EndoOtY', titulo: 'Alibaba Lens: Cómo Buscar Productos por IMAGEN y Encontrar Proveedores Reales', fecha: '2026-08-02T15:07:26-07:00', seg: 341, serie: 'mas',
    desc: '¿Buscas un producto en Alibaba escribiendo el nombre y te salen mil resultados que NO son lo que necesitas? En este video te muestro cómo usar la extensión Alibaba Lens para buscar por IMAGEN y encontrar el producto EXACTO, con sus proveedores reales, precios y cantidades mínimas.' },
  { id: '0Tjyy0PQX14', titulo: 'MercadoEnvíos Venezuela: Cómo se Calcula el Precio por Peso y Solicitar Activación a MercadoLibre', fecha: '2026-07-30T13:08:21-07:00', seg: 623, serie: 'mas',
    desc: '¿No entiendes cómo Mercado Libre calcula el costo de MercadoEnvíos según el peso de tu producto? En este video te explico paso a paso cómo funciona la tabla de peso y precio de MercadoEnvíos en Venezuela, para que sepas exactamente cuánto te va a costar cada envío antes de publicar. Además, te muestro cómo solicitar la activación de MercadoEnvíos si todavía no lo tienes habilitado en tu cuenta.' },
  { id: 'ozc_2WXk9hU', titulo: 'Cómo agendar tu envío en Mercado Envíos - MercadoLibre Venezuela paso a paso 2026', fecha: '2026-07-25T05:00:36-07:00', seg: 310, serie: 'mas',
    desc: 'Ya hiciste tu compra en MercadoLibre Venezuela...' },
]

export const videoPorId = (id: string) => VIDEOS.find(v => v.id === id)
export const miniatura = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
export const enlaceVideo = (id: string) => `https://www.youtube.com/watch?v=${id}`
/** 557 → «9:17». */
export const duracion = (seg: number) => `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`
