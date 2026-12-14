// 05-12 (el dueño): Ayuda → pestaña Aprendizaje muestra el capítulo del manual de la pantalla donde está la persona.
// Se puede usar en el cliente (lib/manual.ts lee archivos y no). Mismos ids que CAPITULOS_INVENTARIO / CAPITULOS_BASICO /
// CAPITULOS_AUTOMATIZACIONES de lib/manual.ts: si se agrega un capítulo allá, sumarlo aquí.
export interface CapituloPantalla { href: string; titulo: string; manual: string }

const INVENTARIO: [string, string, string][] = [
  ['/dashboard', 'inicio', 'Inicio'],
  ['/productos', 'productos', 'Productos'],
  ['/publicaciones', 'publicaciones', 'Publicaciones'],
  ['/ventas', 'ventas', 'Ventas'],
  ['/inventario-completo', 'completo', 'Modo Completo'],
  ['/inventario', 'inventario', 'Inventario'],
  ['/compras', 'compras', 'Compras'],
  ['/reportes', 'reportes', 'Reportes'],
  ['/tasas', 'ajustes', 'Ajustes'],
]
const AUTOMATIZACIONES: [string, string, string][] = [
  ['/automatizaciones', 'empezar', 'Para empezar'],
  ['/cuentas-ml', 'cuentas', 'Cuentas de MercadoLibre'],
  ['/mi-ia', 'mi-ia', 'Mi IA'],
  ['/preguntas', 'preguntas', 'Preguntas'],
  ['/mensajes', 'mensajes', 'Mensajes'],
  ['/chats', 'chats', 'Chats'],
  ['/calificaciones', 'calificaciones', 'Calificaciones y reputación'],
  ['/alertas-stock', 'stock', 'Stock'],
  ['/pagos-me', 'pagosme', 'Pagos ME'],
  ['/despachos', 'despachos', 'Despachos'],
  ['/reportador', 'reportador', 'Reportador'],
]

const coincide = (ruta: string, base: string) => ruta === base || ruta.startsWith(base + '/')

/** Capítulo del manual para la pantalla, o null si la pantalla no tiene uno. */
export function capituloDePantalla(ruta: string): CapituloPantalla | null {
  const inv = INVENTARIO.find(([r]) => coincide(ruta, r))
  if (inv) return { href: `/aprendizaje/manual/inventario#${inv[1]}`, titulo: inv[2], manual: 'Manual del Inventario' }
  const auto = AUTOMATIZACIONES.find(([r]) => coincide(ruta, r))
  if (auto) return { href: `/aprendizaje/manual/automatizaciones#${auto[1]}`, titulo: auto[2], manual: 'Manual de Automatizaciones' }
  return null
}
