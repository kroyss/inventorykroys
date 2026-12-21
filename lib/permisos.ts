// Permisos por usuario (2026-10-12, migración 081).
//
// Antes todo era "admin ve todo / usuario ve lo de su rol", repartido en el código como
// `role === 'admin'`. Ahora cada usuario tiene una lista de permisos:
//   - admin: TODOS, siempre (no se le pueden quitar; Usuarios, Ajustes y Plataforma siguen
//     siendo solo de admin y no se otorgan).
//   - usuario: lo que el admin le marcó en Usuarios; si nunca se tocó (usuario_empresas.permisos
//     NULL), los de su rol = exactamente lo que veía antes de este cambio (PREDETERMINADO).
// Los módulos de la empresa mandan por encima: un permiso de una sección cuyo módulo la empresa
// no tiene no sirve de nada (ni se muestra en Usuarios).
import type { UserRole } from '@/lib/types'
import { tieneModulo, ventasDesdeML, inventarioFase1, type Modulo } from '@/lib/modulos'

interface DefPermiso {
  tipo: 'seccion' | 'accion'
  nombre: string
  detalle?: string
  usuario: boolean              // lo tiene un usuario normal por defecto (= lo que veía antes)
  modulo?: Modulo               // solo cuenta si la empresa tiene este módulo
  soloVE?: boolean
}

export const PERMISOS = {
  // ── Secciones (qué ve en el menú) ──
  ver_ventas:         { tipo: 'seccion', nombre: 'Ventas', usuario: true, modulo: 'inventario' },
  ver_pagos_me:       { tipo: 'seccion', nombre: 'Pagos ME', usuario: true, modulo: 'pagos_me', soloVE: true },
  ver_facturas:       { tipo: 'seccion', nombre: 'Facturas', usuario: true, modulo: 'facturas', soloVE: true },
  ver_inventario:     { tipo: 'seccion', nombre: 'Inventario', usuario: true, modulo: 'inventario' },
  ver_compras:        { tipo: 'seccion', nombre: 'Compras / Recepciones', usuario: true, modulo: 'inventario' },
  ver_productos:      { tipo: 'seccion', nombre: 'Productos', usuario: false, modulo: 'inventario' },
  ver_reportes:       { tipo: 'seccion', nombre: 'Reportes', usuario: false, modulo: 'inventario' },
  ver_finanzas:       { tipo: 'seccion', nombre: 'Finanzas', usuario: false, modulo: 'finanzas' },
  ver_preguntas:      { tipo: 'seccion', nombre: 'Preguntas', usuario: true, modulo: 'preguntas' },
  ver_mensajes:       { tipo: 'seccion', nombre: 'Mensajes', usuario: true, modulo: 'preguntas' },
  ver_calificaciones: { tipo: 'seccion', nombre: 'Calificaciones', usuario: true, modulo: 'preguntas' },
  ver_despachos:      { tipo: 'seccion', nombre: 'Despachos', usuario: true, modulo: 'despachos', soloVE: true },
  ver_reportador:     { tipo: 'seccion', nombre: 'Reportador', usuario: true, modulo: 'reportador', soloVE: true },
  // 21-12 [CO] (mig. 231): Despachos de Colombia (etiquetas Flex y drop-off de ML). Solo con el módulo despachos_ml.
  ver_despachos_ml:   { tipo: 'seccion', nombre: 'Despachos (Flex y drop-off)', usuario: true, modulo: 'despachos_ml' },
  ver_stock:          { tipo: 'seccion', nombre: 'Stock (publicaciones por agotarse)', usuario: true, modulo: 'alertas_stock' },
  ver_aprendizaje:    { tipo: 'seccion', nombre: 'Aprendizaje', usuario: true },
  // 14-12: Chats / Redes (Instagram y Messenger por la vía oficial de Meta). Conectar páginas pide además «Conectar cuentas».
  // 14-12 (el dueño: «de momento solo yo como admin»): NO viene por defecto; a un empleado se le marca en Usuarios.
  ver_chats:          { tipo: 'seccion', nombre: 'Redes (WhatsApp, Instagram y Messenger)', usuario: false, modulo: 'chats' },
  // 20-10 (mig. 109): solo la pantalla de unir publicación/variante ↔ producto, SIN ver Productos ni precios.
  vincular_ml:        { tipo: 'seccion', nombre: 'Vincular publicaciones de ML', usuario: true, modulo: 'inventario',
                        detalle: 'Unir cada publicación (o variante) de MercadoLibre con su producto. No ve precios ni costos' },
  // 29-10 (mig. 133): entrar al Radar de Oportunidades (otro sitio). El admin siempre; a un empleado se le marca aquí.
  ver_radar:          { tipo: 'seccion', nombre: 'Radar de Oportunidades', usuario: false, modulo: 'radar',
                        detalle: 'Entrar a radar.elcomerciantedigital.com con su mismo usuario' },
  // 07-11 (mig. 151): editar publicaciones de ML. Cambia lo que ven los compradores: el empleado, solo si se le marca.
  editar_publicaciones: { tipo: 'seccion', nombre: 'Publicaciones (editar en MercadoLibre)', usuario: false, modulo: 'publicaciones',
                          detalle: 'Cambiar precio, stock, fotos, características, variantes y descripción de las publicaciones' },
  // ── Acciones (dentro de las secciones) ──
  costos:                  { tipo: 'accion', nombre: 'Ver costos y ganancias', usuario: false, modulo: 'inventario',
                             detalle: 'Inicio completo (ventas, ganancia, bonos) y costos/totales en Compras e Importaciones' },
  compras_editar:          { tipo: 'accion', nombre: 'Crear y editar compras', usuario: false, modulo: 'inventario',
                             detalle: 'Crear, pagar y avanzar compras e importaciones, y los proveedores. Sin esto solo recibe la mercancía' },
  importaciones_archivos:  { tipo: 'accion', nombre: 'Ver todos los archivos de importaciones', usuario: false, modulo: 'importaciones',
                             detalle: 'Sin esto, solo los archivos marcados como visibles' },
  inventario_config:       { tipo: 'accion', nombre: 'Configurar inventario', usuario: false, modulo: 'inventario',
                             detalle: 'Mínimos y máximos, recomendados, ventas de 6 meses y la hoja de conteo' },
  ml_cuentas:              { tipo: 'accion', nombre: 'Conectar cuentas de MercadoLibre', usuario: false,
                             detalle: 'Conectar, reconectar y desconectar cuentas' },
  automatizaciones_config: { tipo: 'accion', nombre: 'Configurar automatizaciones', usuario: false,
                             detalle: 'Configuración de Preguntas, Calificaciones y Stock, respuestas rápidas de Mensajes, impresión y remitente de Despachos, equipos y textos del Reportador, guías Tealca' },
  reponer_stock:           { tipo: 'accion', nombre: 'Cambiar el stock en MercadoLibre', usuario: false, modulo: 'preguntas',
                             detalle: 'Reponer una publicación agotada desde Preguntas y actualizar cantidades desde Stock' },
  importar_ml:             { tipo: 'accion', nombre: 'Importar productos desde MercadoLibre', usuario: false, modulo: 'inventario',
                             detalle: 'Primeros pasos en Productos: crear y vincular productos a partir de las publicaciones (necesita ver Productos)' },
  promociones:             { tipo: 'accion', nombre: 'Promociones de MercadoLibre', usuario: false, modulo: 'promociones', soloVE: true,
                             detalle: 'Ver las campañas de ML, en cuáles está cada publicación y hasta dónde puede bajar el precio sin perder el envío gratis (necesita ver Productos)' },
  // 14-11 (mig. 178): la barra de bonos del Inicio, por empleado (antes la veían todos los de la empresa con el módulo).
  ver_bono:                { tipo: 'accion', nombre: 'Ver el bono del mes', usuario: true, modulo: 'bonos',
                             detalle: 'La barra de bonos por ventas del mes en el Inicio' },
  // 14-11: Productos → Costos ML (comisión, envío sin peso y colores de la ganancia), sin darle Ajustes.
  costos_ml_config:        { tipo: 'accion', nombre: 'Configurar costos ML', usuario: false, modulo: 'inventario',
                             detalle: 'Comisión de MercadoLibre, envío de los productos sin peso y desde qué % la ganancia es sana o ajustada (Productos → Costos ML)' },
  // 03-12 (el dueño: pasar al Completo sin cambiar opciones ni romper nada): permisos PROPIOS del Inventario Básico.
  // Mientras la empresa está en el Básico, puede(costos | ver_reportes | ver_productos) mira estos (BASICO_DE); con el
  // Completo, los de siempre. Así un empleado del Básico no ve costos al pasar, y si vuelve al Básico recupera lo suyo.
  basico_inicio:           { tipo: 'seccion', nombre: 'Inventario Básico: Inicio', usuario: false, modulo: 'negocio_ml',
                             detalle: 'Ventas de MercadoLibre del mes, más vendidos y cuentas (con montos)' },
  basico_reportes:         { tipo: 'seccion', nombre: 'Inventario Básico: Reportes', usuario: false, modulo: 'negocio_ml',
                             detalle: 'Agotadas que se vendían y cobros de envíos de MercadoEnvíos' },
  basico_publicaciones:    { tipo: 'seccion', nombre: 'Inventario Básico: Promociones, Catálogo PDF y Presupuestos', usuario: false, modulo: 'negocio_ml',
                             detalle: 'Las pestañas Promociones, Catálogo PDF y Presupuestos de Publicaciones' },
  pagos_me_config:         { tipo: 'accion', nombre: 'Configurar Pagos ME', usuario: false, modulo: 'pagos_me', soloVE: true,
                             detalle: 'Clave de MercadoEnvíos y horario automático' },
} as const satisfies Record<string, DefPermiso>

export type Permiso = keyof typeof PERMISOS
export const TODOS = Object.keys(PERMISOS) as Permiso[]
export const PREDETERMINADO_USUARIO = TODOS.filter(p => PERMISOS[p].usuario)

const esPermiso = (p: string): p is Permiso => p in PERMISOS

/** Los permisos con los que trabaja un usuario en una empresa (va en la sesión). */
export function permisosEfectivos(role: UserRole, guardados: string[] | null | undefined): Permiso[] {
  if (role === 'admin') return TODOS
  return guardados ? guardados.filter(esPermiso) : PREDETERMINADO_USUARIO
}

/** En el Inventario Básico, el permiso que hace las veces de cada uno del Completo (03-12). */
const BASICO_DE: Partial<Record<Permiso, Permiso>> = { costos: 'basico_inicio', ver_reportes: 'basico_reportes', ver_productos: 'basico_publicaciones' }
const ES_BASICO = new Set<string>(Object.values(BASICO_DE))

/** ¿Puede? Admin siempre. Sesiones de antes de este cambio (sin permisos): los de su rol.
 *  Con `modulos` y la empresa en el Inventario Básico, costos / ver_reportes / ver_productos se leen de sus pares
 *  basico_* (y basico_* fuera del Básico no da nada). */
export function puede(user: { role?: UserRole; permisos?: string[]; modulos?: string[] } | null | undefined, p: Permiso) {
  if (!user) return false
  if (user.role === 'admin') return true
  const lista = user.permisos ?? PREDETERMINADO_USUARIO as string[]
  if (user.modulos) {
    const basico = inventarioFase1(user)
    if (basico && BASICO_DE[p]) return lista.includes(BASICO_DE[p]!)
    if (!basico && ES_BASICO.has(p)) return false
  }
  return lista.includes(p)
}

/** 02-12 (el dueño: «que el admin de la empresa lo decida»): con el Inventario Básico (negocio_ml sin inventario) estos
 *  permisos del inventario también se dan en Usuarios, con el nombre de lo que abren ahí. Sin marcarlos, el empleado no
 *  ve el espacio Inventario (como antes). Las empresas con inventario completo los siguen viendo con su nombre de siempre. */
const EN_INVENTARIO_BASICO: Partial<Record<Permiso, { nombre: string; detalle: string }>> = {
  promociones:  { nombre: 'Promociones de MercadoLibre', detalle: 'Ver las campañas de ML y hasta dónde puede bajar el precio sin perder el envío gratis (necesita «Inventario Básico: Promociones, Catálogo PDF y Presupuestos»)' },
}

/** Permisos que aplican a una empresa (los que se muestran en Usuarios), con su nombre y detalle. */
export function permisosDeEmpresa(modulos: string[], country: string) {
  const basico = inventarioFase1({ modulos })
  return TODOS.filter(p => {
    const d: DefPermiso = PERMISOS[p]
    // 03-12: los basico_* solo mientras la empresa está en el Básico (con el Completo valen los de siempre).
    if (ES_BASICO.has(p)) return basico
    // 18-11: con lo que viene implícito con el Inventario (Editar publicaciones, Promociones), como el menú.
    return (!d.modulo || tieneModulo({ modulos }, d.modulo)) && (!d.soloVE || country === 'VE')
  }).map(clave => ({ clave, ...(PERMISOS[clave] as DefPermiso), ...(basico ? EN_INVENTARIO_BASICO[clave] : undefined) }))
}

/** ¿Este usuario entra al espacio Inventario del Inventario Básico? (algún permiso de los de arriba). */
export const veInventarioBasico = (user: { role?: UserRole; permisos?: string[]; modulos?: string[] }) =>
  inventarioFase1(user) && (['costos', 'ver_reportes', 'ver_productos'] as Permiso[]).some(p => puede(user, p))   // → basico_*

/** A dónde entra en el Inventario Básico quien no tiene el Inicio (empleado con solo Reportes o Catálogo). */
export const entradaInventarioBasico = (user: { role?: UserRole; permisos?: string[]; modulos?: string[] }) =>
  puede(user, 'costos') ? '/dashboard' : puede(user, 'ver_reportes') ? '/reportes'
    : puede(user, 'ver_productos') ? '/productos/catalogo' : '/automatizaciones'

// Página → permiso de sección (lo que no está aquí no pide permiso: Inicio, Automatizaciones…).
// Usuarios, Ajustes (/tasas) y Plataforma son solo de admin y se chequean por rol.
const SECCION_DE_RUTA: [string, Permiso][] = [
  ['/ventas', 'ver_ventas'], ['/pagos-me', 'ver_pagos_me'], ['/facturas', 'ver_facturas'],
  ['/inventario', 'ver_inventario'], ['/compras', 'ver_compras'], ['/productos', 'ver_productos'],
  ['/reportes', 'ver_reportes'], ['/finanzas', 'ver_finanzas'], ['/preguntas', 'ver_preguntas'],
  ['/mensajes', 'ver_mensajes'], ['/calificaciones', 'ver_calificaciones'], ['/despachos', 'ver_despachos'],
  ['/reportador', 'ver_reportador'], ['/alertas-stock', 'ver_stock'], ['/aprendizaje', 'ver_aprendizaje'],
  ['/vincular-ml', 'vincular_ml'], ['/chats', 'ver_chats'], ['/despachos-ml', 'ver_despachos_ml'],
]
const SOLO_ADMIN = ['/tasas', '/usuarios', '/plataforma']

export function seccionDeRuta(href: string): Permiso | null {
  return SECCION_DE_RUTA.find(([r]) => href === r || href.startsWith(r + '/'))?.[1] ?? null
}

/** ¿Este usuario ve esta ruta del menú? (los módulos se chequean aparte con rutaHabilitada) */
export function rutaPermitida(href: string, user: { role?: UserRole; permisos?: string[]; modulos?: string[] }) {
  if (SOLO_ADMIN.some(r => href === r || href.startsWith(r + '/'))) return user.role === 'admin'
  const p = seccionDeRuta(href)
  return !p || puede(user, p)
}

/** Compras e Importaciones: crear/editar (sin esto, solo recibe) y ver costos, por separado. */
export interface AccesoCompras { editar: boolean; costos: boolean }
export const accesoCompras = (user: Parameters<typeof puede>[0]): AccesoCompras =>
  ({ editar: puede(user, 'compras_editar'), costos: puede(user, 'costos') })

/** 18-11 (el dueño: «Pagos ME y Por confirmar son casi lo mismo»): con inventario y acceso a Ventas, la lista de pagos por
 *  confirmar vive SOLO en Ventas → Por confirmar, y Pagos ME queda como su conexión (PC, cuentas, programa) e historial.
 *  Sin inventario (o sin Ventas) Pagos ME sigue siendo la lista. Se calcula en cada visita: prender o apagar el inventario
 *  solo cambia dónde se ve; los pagos y su verificación son los mismos.
 *  21-11 (el dueño: «al activar inventario, Pagos ME desaparece y se pierden»): UNA lista, DOS puertas. Donde las ventas
 *  vienen de ML (clientes), Pagos ME sigue en Automatiza con la MISMA lista de Por confirmar y «Registrar venta» abre el
 *  formulario de Ventas ahí mismo. Solo la empresa que registra sus ventas en el sistema (despachos_ventas) la tiene
 *  únicamente en Ventas. */
export const listaPagosEnVentas = (user: { role?: UserRole; permisos?: string[]; modulos?: string[] } | null | undefined) =>
  !!user && tieneModulo(user, 'inventario') && puede(user, 'ver_ventas') && !ventasDesdeML(user)
