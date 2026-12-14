// Quién usa qué (06-12-2026): nombre legible de cada pantalla y momento clave que registra lib/uso.ts. Sin imports de
// servidor: lo usan las pantallas de Plataforma. Una pantalla NUEVA sale sola con su dirección (/algo); agregarla aquí
// solo le pone un nombre más lindo. Un momento clave nuevo SÍ hay que agregarlo a ACCIONES_USO (si no, se descarta).

/** Momentos clave que se aceptan (lib/usoCliente.ts anotarUso). Lo que no está aquí no se guarda. */
export const ACCIONES_USO: Record<string, string> = {
  ayuda_soporte: 'Abrió Ayuda → Soporte',
  ayuda_preguntar: 'Abrió Ayuda → Preguntar',
  ayuda_aprendizaje: 'Abrió Ayuda → Aprendizaje',
  actualizar_ml: 'Tocó Actualizar desde MercadoLibre',
  catalogo_pdf: 'Guardó el Catálogo PDF',
  cuenta_vista_una: 'Ocultó alguna cuenta de ML (ojos)',
  cuenta_vista_todas: 'Volvió a ver todas las cuentas de ML',
}

const PANTALLAS: [string, string][] = [
  ['/automatizaciones', 'Automatiza · Inicio'],
  ['/preguntas', 'Preguntas'], ['/mensajes', 'Mensajes'], ['/chats', 'Chats'], ['/calificaciones', 'Calificaciones'], ['/reputacion', 'Reputación'],
  ['/alertas-stock', 'Stock'], ['/pagos-me', 'Pagos ME'], ['/despachos', 'Despachos'], ['/reportador', 'Reportador'],
  ['/cuentas-ml', 'Cuentas de ML'], ['/mi-ia', 'Mi IA'], ['/mi-plan', 'Mi plan'], ['/mi-cuenta', 'Mi cuenta'],
  ['/mis-avisos', 'Mis avisos'], ['/novedades', 'Novedades'], ['/aprendizaje/manual', 'Aprendizaje · Manual'],
  ['/aprendizaje', 'Aprendizaje'], ['/dashboard', 'Inventario · Inicio'], ['/publicaciones', 'Publicaciones'],
  ['/productos/catalogo', 'Catálogo PDF'], ['/productos/presupuestos', 'Presupuestos'], ['/productos/mercadoenvios', 'MercadoEnvíos (pesos)'],
  ['/productos/margenes', 'Revisión de márgenes'], ['/productos', 'Productos'], ['/inventario-completo', 'Modo Completo ✦'],
  ['/inventario', 'Inventario'], ['/ventas', 'Ventas'], ['/compras', 'Compras'], ['/reportes', 'Reportes'],
  ['/tasas', 'Ajustes'], ['/usuarios', 'Usuarios'], ['/finanzas', 'Finanzas'], ['/facturas', 'Facturas'],
  ['/hoja-inventario', 'Hoja de inventario'],
]

// Radar (mig. 212): pantallas y filtros que usa cada cuenta (los anota el Radar con radar_uso_anotar).
const RADAR_PANTALLAS: Record<string, string> = { '/': 'Catálogo', '/tendencias': 'Tendencias', '/ayuda': 'Ayuda', '/precios': 'Precios' }
const RADAR_FILTROS: Record<string, string> = {
  q: 'buscar', categoria: 'categoría', estado: 'estado', orden: 'ordenar por', minVentas: 'ventas', maxVentas: 'escalón exacto',
  minPrecio: 'precio desde', maxPrecio: 'precio hasta', techoMin: 'ganancia posible', demanda: 'demanda', minPreguntas: 'preguntas al mes',
  minVisitas: 'visitas', estrellas: 'estrellas', soloSostenido: 'sostenido', soloBajoPrecio: 'bajó de precio', soloVigente: 'solo vigentes',
  soloMomentum: 'en alza', soloFuerte: 'candidatos fuertes', soloSubiendo: 'subiendo', soloConfirmado: 'demanda confirmada',
  soloMalCalificados: 'mal calificados', conAlibaba: 'con Alibaba', conTendencia: 'con tendencia', tendencia: 'tendencia', pagina: 'página siguiente',
}

/** «/reportes?tab=envios» → «Reportes · envios»; un momento clave → su frase. */
export function nombreUso(tipo: string, clave: string): string {
  if (tipo === 'accion') return ACCIONES_USO[clave] ?? clave
  if (tipo === 'radar') {
    if (clave.startsWith('filtro:')) { const k = clave.slice(7); return `Radar · filtro ${RADAR_FILTROS[k] ?? k}` }
    return `Radar · ${RADAR_PANTALLAS[clave] ?? clave}`
  }
  const [ruta, q] = clave.split('?')
  const p = PANTALLAS.find(([r]) => ruta === r || ruta.startsWith(r + '/'))
  const base = p ? (p[0] === ruta ? p[1] : `${p[1]} ${ruta.slice(p[0].length)}`) : ruta
  const extra = q ? new URLSearchParams(q).get('tab') ?? new URLSearchParams(q).get('vista') : null
  return extra ? `${base} · ${extra}` : base
}
