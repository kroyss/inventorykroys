// 05-12-2026 (el dueño: «que no haya inconsistencias en ningún lugar, lo más preciso y resumido posible»): lo que se
// ofrece del Modo Completo (Inventario), UNA sola lista. La usan la página Modo Completo (/inventario-completo), el plan
// Completo de /precios y Mi plan (lib/planes.ts), el inicio público (/inicio) y Cómo funciona (/como-funciona).
// Sale de la lista aprobada el 03-12, resumida; sin Conteos (05-12: eliminado, ya no se usa).
// Cada punto: [título, detalle]. Donde hay poco espacio se muestra solo el título.
export const MODO_COMPLETO: readonly (readonly [string, string])[] = [
  ['Stock real sincronizado con MercadoLibre', 'si vendes por fuera, ML se entera.'],
  // 05-12 (el dueño): las ventas de ML entran con un clic (Por confirmar), para el control real
  ['Ventas de MercadoLibre con un clic y ventas por fuera', 'cada venta de ML entra a tu inventario con un clic, para el control real; las de tienda, WhatsApp y redes descuentan del mismo stock.'],
  ['Ganancia y rentabilidad real', 'de cada venta y cada producto, después de comisión, envío y costo.'],
  // 05-12 (el dueño): la reposición, punto propio y con su nombre
  ['Análisis de reposición para que no te quedes sin stock', 'qué reponer y cuánto, según lo que vendes en todos tus canales y lo que tarda en llegar, con aviso antes de agotarte.'],
  ['Compras', 'lo que pediste y lo que llegó, con sus costos; al recibir te avisa qué publicaciones puedes reactivar.'],
  ['Kits, combos y presupuestos', 'el presupuesto aceptado pasa a venta con un clic.'],
  ['Reportes con Excel', 'ventas, compras, mercancía en tránsito e inventario valorizado.'],
  // 05-12 (el dueño: «que no se pierda nada de lo que vende»)
  ['«Para hoy» y análisis de tu negocio', 'ventas por despachar, compras por recibir y productos por reponer, con tus números reales de cada día.'],
]

/** Solo VE con Pagos ME (página Modo Completo): cómo cambia Pagos ME al tener inventario. */
export const MODO_COMPLETO_PAGOS_ME = ['Pagos ME dentro de Ventas', 'cada pago confirmado registra la venta y descuenta el stock.'] as const

/** 05-12 (el dueño): el Inventario Básico viene con Automatizaciones (y Completo), no con Esencial. Una sola frase para
 *  el plan Automatizaciones (/precios, Mi plan) y las etiquetas de Inventario del inicio y Cómo funciona. */
export const INVENTARIO_BASICO = 'Inventario Básico: tus ventas de MercadoLibre, publicaciones, promociones y reportes al día, sin cargar nada'
export const ETIQUETA_INVENTARIO = 'Básico con Automatizaciones · Completo'

/** Solo los títulos (tarjetas y listas cortas). */
export const TITULOS_MODO_COMPLETO = MODO_COMPLETO.map(([t]) => t)
