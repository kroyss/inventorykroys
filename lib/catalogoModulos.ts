// Catálogo de producto → módulo → función (21-12-2026, el dueño: Centro de control, Fase 1). ÚNICA fuente para saber a qué
// producto y módulo pertenece una pantalla, una automatización o un error; la usan Errores, Quién usa qué y, después, Salud.
// Sin imports de servidor (lo usan pantallas de Plataforma).
// REGLA: todo lo nuevo se declara AQUÍ — pantalla nueva → `rutas` de su módulo; automatización nueva → `autos` (y su nombre en
// AUTOMATICAS_USO de lib/usoNombres.ts); módulo nuevo → una entrada. `npm run verificar:catalogo` (scripts/verificar-catalogo.mjs)
// avisa de lo que falte.

export type Producto = 'automatizaciones' | 'inv_basico' | 'inv_completo' | 'despachos' | 'radar' | 'plataforma'

export const PRODUCTOS: Record<Producto, string> = {
  automatizaciones: 'Automatizaciones',
  inv_basico: 'Inventario básico',
  inv_completo: 'Inventario completo',
  despachos: 'Despachos y Pagos ME',
  radar: 'Radar',
  plataforma: 'Plataforma y sistema',
}

export interface ModuloCat {
  nombre: string
  producto: Producto
  /** Pantallas (prefijos de ruta) que pertenecen al módulo. */
  rutas?: string[]
  /** Claves de anotarAuto / errorAuto (lib/uso.ts) que pertenecen al módulo. */
  autos?: string[]
}

export const MODULOS_CAT: Record<string, ModuloCat> = {
  // ── Automatizaciones ──
  preguntas:      { nombre: 'Preguntas', producto: 'automatizaciones', rutas: ['/preguntas', '/automatizaciones'], autos: ['preguntas_rapidas', 'preguntas_ia', 'aviso_ml_pregunta'] },
  mensajes:       { nombre: 'Mensajes', producto: 'automatizaciones', rutas: ['/mensajes', '/chats'], autos: ['mensajes_ia', 'pedir_calificacion_lote', 'whatsapp_historial', 'whatsapp_avisos'] },
  calificaciones: { nombre: 'Calificaciones', producto: 'automatizaciones', rutas: ['/calificaciones', '/reputacion'], autos: ['calificaciones_auto', 'no_concretadas_auto'] },
  mi_ia:          { nombre: 'Mi IA', producto: 'automatizaciones', rutas: ['/mi-ia'] },
  stock:          { nombre: 'Stock', producto: 'automatizaciones', rutas: ['/alertas-stock', '/publicaciones'], autos: ['promociones', 'stock', 'vacaciones_volver'] },
  cuentas_ml:     { nombre: 'Cuentas de ML', producto: 'automatizaciones', rutas: ['/cuentas-ml'] },
  avisos:         { nombre: 'Avisos y Telegram', producto: 'automatizaciones', rutas: ['/mis-avisos'], autos: ['avisos_telegram', 'aviso_ml_venta'] },
  // ── Inventario básico ──
  inicio:         { nombre: 'Inicio', producto: 'inv_basico', rutas: ['/dashboard'] },
  ventas:         { nombre: 'Ventas', producto: 'inv_basico', rutas: ['/ventas'] },
  inventario:     { nombre: 'Inventario', producto: 'inv_basico', rutas: ['/inventario', '/hoja-inventario'] },
  productos:      { nombre: 'Productos', producto: 'inv_basico', rutas: ['/productos'] },
  reportes:       { nombre: 'Reportes', producto: 'inv_basico', rutas: ['/reportes'] },
  ajustes:        { nombre: 'Ajustes y tasas', producto: 'inv_basico', rutas: ['/tasas'], autos: ['tasas_cron'] },
  // ── Inventario completo ──
  compras:        { nombre: 'Compras e importaciones', producto: 'inv_completo', rutas: ['/compras'] },
  finanzas:       { nombre: 'Finanzas y facturas', producto: 'inv_completo', rutas: ['/finanzas', '/facturas'] },
  modo_completo:  { nombre: 'Modo completo', producto: 'inv_completo', rutas: ['/inventario-completo'] },
  // ── Despachos y Pagos ME ──
  despachos:      { nombre: 'Despachos', producto: 'despachos', rutas: ['/despachos', '/despachos-ml'] },
  pagos_me:       { nombre: 'Pagos ME', producto: 'despachos', rutas: ['/pagos-me'], autos: ['cuadre_pagos_me'] },
  reportador:     { nombre: 'Reportador', producto: 'despachos', rutas: ['/reportador'] },
  // ── Radar (otra aplicación: sus errores llegan por radar_error_anotar) ──
  radar_catalogo: { nombre: 'Radar · Catálogo y búsquedas', producto: 'radar' },
  radar_maquina:  { nombre: 'Radar · Máquina y datos', producto: 'radar' },
  // ── Plataforma y sistema ──
  ml_api:         { nombre: 'API de MercadoLibre', producto: 'plataforma', autos: ['cola_ml'] },
  cuenta:         { nombre: 'Cuenta, plan y usuarios', producto: 'plataforma', rutas: ['/mi-plan', '/mi-cuenta', '/usuarios', '/novedades', '/aprendizaje'], autos: ['correos'] },
  panel:          { nombre: 'Panel de Plataforma y Demo', producto: 'plataforma', rutas: ['/plataforma', '/demo'], autos: ['alertas_errores'] },
  sistema:        { nombre: 'Sistema (sin módulo claro)', producto: 'plataforma' },
}

/** Módulo de una pantalla (por prefijo de ruta); 'sistema' si no se reconoce. */
export function moduloDeRuta(ruta: string | null | undefined): string {
  if (!ruta) return 'sistema'
  const r = ruta.split('?')[0].replace(/\/+$/, '') || '/'
  let mejor = '', largo = 0
  for (const [id, m] of Object.entries(MODULOS_CAT))
    for (const p of m.rutas ?? []) if ((r === p || r.startsWith(p + '/')) && p.length > largo) { mejor = id; largo = p.length }
  return mejor || 'sistema'
}

/** Módulo de una automatización (clave de anotarAuto / errorAuto); 'sistema' si no está en el catálogo. */
export function moduloDeAuto(clave: string): string {
  for (const [id, m] of Object.entries(MODULOS_CAT)) if (m.autos?.includes(clave)) return id
  return 'sistema'
}

export const productoDe = (modulo: string): Producto => MODULOS_CAT[modulo]?.producto ?? 'plataforma'
export const nombreModulo = (modulo: string) => MODULOS_CAT[modulo]?.nombre ?? modulo
