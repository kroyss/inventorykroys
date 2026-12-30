// Módulos por empresa (empresas.modulos). Lo que no es módulo (Usuarios, Automatizaciones…) lo
// tienen todas; estos se prenden por empresa.
// Un módulo apagado no aparece en el menú, su página redirige y su API responde 403.
//
// Así se libera a los clientes de a poco: la empresa de la plataforma (SolucionesMC) tiene
// todo y a cada cliente se le prende lo que corresponda en Plataforma → Empresas. Lo nuevo o
// en pruebas entra como módulo propio (apagado para los clientes) y no como un "if" escondido.
export const MODULOS = {
  // El sistema de inventario entero (Inicio, Ventas, Inventario, Compras, Productos, Reportes,
  // Ajustes). Apagado = la empresa trabaja "todo desde MercadoLibre" (decidido con el dueño,
  // 2026-10-03): solo ve Automatizaciones y Despachos arma las etiquetas con las ventas que trae
  // de ML en vez de las cargadas a mano. Las empresas de antes lo tienen prendido (migración 056).
  inventario: 'Inventario (Inicio, Ventas, Inventario, Compras, Productos, Reportes, Ajustes). Apagado = todo desde MercadoLibre',
  despachos:  'Despachos (etiquetas Zoom/Tealca 4 por hoja y manifiesto)',
  reportador: 'Reportador (mensaje de guía al comprador)',
  facturas:   'Facturas',
  finanzas:   'Finanzas',
  bonos:      'Bonos del vendedor',
  preguntas:  'Preguntas de MercadoLibre con IA',
  alertas_stock: 'Stock: publicaciones de ML agotadas o por agotarse (vendidas en los últimos 30 días)',
  descuento_ml:   'Descuento ML: descuento global sobre el exceso, tope por MercadoEnvíos y Márgenes < $5 (VE)',
  importaciones:  'Importaciones: compras al exterior (pagos 50/100, fotos, aduana, contenedores)',
  analisis_stock: 'Análisis de stock y conteos: reposición, declive, remate y conteos físicos (Reportes)',
  // Migración 076 (SolucionesMC) y 093 (clientes): el programa de la PC trae pagos y guías del portal de
  // MercadoEnvíos; se verifican por lote y Despachos no imprime guías con el pago sin verificar.
  // Sin inventario (o sin "despachos_ventas") las guías entran solas a Despachos con las ventas de ML.
  pagos_me:       'Pagos MercadoEnvíos: el programa de la PC trae pagos y guías del portal; verificarlos por lote y guías solas a Despachos (VE)',
  // Inventario completo vs simple (2026-10-12, decidido con el dueño): UNA sola base; estas opciones
  // prendidas = como trabaja SolucionesMC (migración 083 las prende a las empresas que ya llevaban
  // inventario). Apagadas = el Inventario simple de los Fundadores. Lo de siempre, sin pantallas aparte.
  // Promociones de ML (2026-10-16, migración 094): Fase 1 solo lectura. Campañas de ML, en cuáles está
  // cada publicación y hasta dónde puede bajar el precio sin perder el envío gratis (ZOOM / TEALCA).
  // Etiquetas de productos (25-10, migración 122): imprimir etiquetas con código de barras desde Inventario.
  // Solo SolucionesMC (inventario completo); a un cliente se le prende en Plataforma si lo pide.
  etiquetas:      'Etiquetas de productos: imprimir etiquetas con código, nombre y código de barras desde Inventario',
  promociones:    'Promociones de MercadoLibre: campañas, publicaciones adentro o candidatas y envío gratis por transportista (VE, con inventario)',
  verificar_pagos:    'Ventas: verificar el pago antes de procesar (Borrador → Pago verificado → Procesada). Apagado: se procesa directo (VE; CO ya trabaja así)',
  despachos_ventas:   'Despachos y Calificaciones con las ventas CARGADAS en Ventas. Apagado: con las ventas de MercadoLibre, aunque lleve inventario',
  compras_etapas:     'Compras por etapas (pago, en camino, recepción, finalizar). Apagado: "Entró mercancía", en un paso',
  precios_categorias: 'Precios por categoría de ganancia y exceso ML. Apagado: el precio es lo publicado y el costo lo que se pagó',
  // 29-10 (migración 133, decisión del dueño: se vende por módulos): acceso al Radar de Oportunidades
  // (radar.elcomerciantedigital.com) para los usuarios de la empresa. El Radar lo lee en cuenta_para_login().
  // Una empresa con SOLO este módulo no entra al Sistema (lib/auth.ts): es la que se registró desde el Radar.
  radar:              'Radar de Oportunidades (radar.elcomerciantedigital.com): sus usuarios entran al Radar',
  // 30-10 (migración 135): va JUNTO con 'radar' y lo limita al día de prueba: el Radar mete a sus usuarios en el
  // grupo de prueba vigente (Radar → Admin → Grupos). En Plataforma no es un chip aparte: se elige al prender radar.
  radar_dia:          'Radar solo el día de prueba (va con radar): sus usuarios entran al Radar únicamente los días del grupo de prueba vigente',
  // 01-11 (migración 137): respuesta automática con IA en Preguntas (modo prueba / activa). En prueba solo con
  // SolucionesMC; a un cliente se le prende en Plataforma cuando el dueño lo decida.
  ia_automatica:      'Preguntas: respuesta automática con IA (modo prueba y activa; cada pregunta procesada usa 1 crédito)',
  // 06-11 (migración 144): Mi IA, el cuestionario de reglas del negocio para la IA de Preguntas y Mensajes (lib/miIA.ts).
  // En prueba solo SolucionesMC.
  mi_ia:              'Mi IA: cuestionario paso a paso con las reglas del negocio para la IA de Preguntas y Mensajes, la prueba con casos reales y el encendido de las respuestas automáticas',
  fotos_ia:           'Fotos para la IA: lee una vez las fotos de cada publicación que usa la IA y avisa si la publicación se contradice',
  // 07-11 (migración 151): editar publicaciones existentes de ML (precio, stock, fotos, características, variantes,
  // descripción). En prueba solo SolucionesMC.
  publicaciones:      'Publicaciones: editar las publicaciones de MercadoLibre desde el sistema (precio, stock, fotos, características, variantes, descripción)',
  // 08-11 (migración 151): Reportes → Atención ML y el bloque «Tu semana» del resumen de los lunes. En prueba solo SolucionesMC.
  atencion_ml:        'Atención ML: reporte de preguntas, respuestas, tiempo de respuesta y ventas de ML, y «Tu semana» en el resumen de Telegram de los lunes (desde 03-12 viene con Preguntas)',
  mensajes_ia:        'Mensajes con IA automática: con el automático encendido (Mi IA) responde sola lo seguro y deja escrito el resto (1 crédito cada una). En la plataforma, además, la pestaña IA en prueba',
  // 08-11 (migración 152): Productos → Catálogo PDF (logo, con o sin precio, elegir productos) para mandar por WhatsApp.
  catalogo_pdf:       'Catálogo PDF: armar un catálogo con logo, fotos y precios (o sin precios) para mandar por WhatsApp (Productos)',
  // 08-11 (migración 153): Ventas → Presupuestos (cotización imprimible; aceptado → venta) y Reportes → Resumen.
  presupuestos:       'Presupuestos: cotizaciones imprimibles con logo (cliente, productos, validez); aceptado se pasa a venta (Ventas)',
  metricas:           'Métricas: en el Inicio, con el período del gráfico contra el anterior: más vendidos, cuentas de ML, atención y calificaciones',
  // 22-11 (migración 195): Publicaciones → «Precio vs sistema». En prueba solo SolucionesMC.
  // 02-12 (el dueño): FASE 1 del inventario para los de Automatizaciones. Abre el MISMO espacio Inventario, recortado a lo
  // que se llena solo con MercadoLibre (Inicio, Reportes, Publicaciones), solo lectura. NO prende «inventario» (que
  // cambia Por confirmar, Pagos ME, la IA…): todo lo que pregunta por «inventario» sigue igual. Fase 2 = prender «inventario».
  // En prueba solo en DEMO y EmpresaPruebas. (La clave queda negocio_ml para no tocar la base.)
  negocio_ml:         'Inventario Básico (viene con Automatizaciones, 03-12): el espacio Inventario con lo que se llena solo desde MercadoLibre (Inicio, Reportes, Publicaciones), sin registrar ventas ni stock',
  // 21-12 [CO] (migración 231): Despachos de Colombia. Las etiquetas Flex y drop-off las entrega la API de ML; el sistema
  // les agrega el producto interno, la cantidad y la nota (4 por hoja). Solo empresas de Colombia (la página lo exige).
  despachos_ml:       'Despachos ML (Colombia): etiquetas Flex y drop-off de MercadoLibre con el producto, la cantidad y la nota, 4 por hoja, en tandas',
  precio_vs_ml:       'Precio vs sistema: el precio de cada publicación de ML contra el precio con exceso del sistema, y ponerlo en ML por la cola (VE, con inventario)',
  // 10-12 (migración 221): Publicaciones → Marketplace. Llevar publicaciones de ML a Facebook Marketplace con la extensión
  // «Asistente de Marketplace» (llena el formulario; la persona toca Publicar). En prueba solo SolucionesMC VE.
  marketplace_fb:     'Marketplace de Facebook: llevar publicaciones de ML a Facebook Marketplace (la extensión llena el formulario; la persona publica) y avisar cuando se agotan',
  // 29-12 (migración 243): Mis publicaciones → Duplicar en otra cuenta. En prueba solo SolucionesMC VE.
  duplicar_publicaciones: 'Duplicar publicaciones: copiar publicaciones de una cuenta de MercadoLibre a otra cuenta conectada (quedan pausadas; VE)',
  // 14-12: Chats. Bandeja propia (botón «Chats» del menú) con las redes por la vía OFICIAL de Meta: Instagram y Messenger
  // (y WhatsApp cuando se active). Con marketplace_fb, los chats de Marketplace también aparecen ahí (la PC sigue en Marketplace).
  chats:              'Chats: WhatsApp, Instagram y Messenger de la empresa (vía oficial de Meta), para leer y responder desde el sistema',
} as const

export type Modulo = keyof typeof MODULOS

// Página → módulo que la habilita (lo que no está aquí es del núcleo).
export const MODULO_DE_RUTA: Record<string, Modulo> = {
  '/dashboard':  'inventario',
  '/ventas':     'inventario',
  '/inventario': 'inventario',
  '/compras':    'inventario',
  '/productos':  'inventario',
  '/reportes':   'inventario',
  '/tasas':      'inventario',
  '/despachos': 'despachos',
  '/despachos-ml': 'despachos_ml',   // 21-12 [CO]
  '/reportador': 'reportador',
  '/facturas':  'facturas',
  '/finanzas':  'finanzas',
  '/preguntas': 'preguntas',
  '/mensajes':  'preguntas',
  '/calificaciones': 'preguntas',
  '/alertas-stock': 'alertas_stock',
  '/publicaciones': 'inventario',
  '/pagos-me':       'pagos_me',
  '/vincular-ml':    'inventario',
  '/productos/mercadoenvios': 'inventario',   // 14-11: los pesos son para todos (antes Descuento ML)
  '/productos/margenes':      'descuento_ml',
  '/productos/promociones':   'promociones',
  '/publicaciones/precios':   'precio_vs_ml',
  '/publicaciones/marketplace': 'marketplace_fb',
  '/publicaciones/marketplace/mensajes': 'marketplace_fb',
  '/chats': 'chats',
  '/productos/catalogo':      'catalogo_pdf',
  '/ventas/presupuestos':     'presupuestos',
  '/productos/presupuestos':  'presupuestos',   // 03-12: Presupuestos del Inventario Básico (pestaña de Publicaciones)
}

/** Empresa que solo tiene el Radar: no tiene nada que ver en el Sistema. */
export function soloRadar(modulos: string[]) {
  return modulos.length > 0 && modulos.every(m => m === 'radar' || m === 'radar_dia')
}

/** 14-11 (el dueño): Reportes → Resumen y → Stock (con sus reglas) vienen con el Inventario, para todas las empresas
 *  que lo llevan. No hace falta prenderlos aparte (siguen en la lista por las empresas viejas que ya los tenían). */
// 18-11 (el dueño, entrada de los Fundadores al inventario): también Editar publicaciones y Promociones vienen con el
// Inventario. OJO: el envío gratis por transportista en Preguntas, Mensajes y la IA (empresaConPromociones), la vigilancia
// de campañas del cron y sus avisos de Telegram siguen mirando el módulo PRENDIDO DE VERDAD (moduloPrendido): eso no
// cambia para nadie hasta que se prenda Promociones en Plataforma.
// 24-11 (el dueño): el Catálogo PDF también viene con el Inventario (antes solo SolucionesMC).
/** 02-12 (el dueño): lo que la FASE 1 del inventario trae de una vez, porque funciona solo con MercadoLibre. */
export const CON_FASE1: readonly Modulo[] = ['publicaciones', 'promociones', 'catalogo_pdf', 'presupuestos']
// 03-12 (el dueño): + presupuestos, que viene con el inventario para todos (antes solo SolucionesMC).
export const CON_INVENTARIO: readonly Modulo[] = ['analisis_stock', 'metricas', 'publicaciones', 'promociones', 'catalogo_pdf', 'presupuestos']

/** El módulo prendido en Plataforma (sin contar lo que viene implícito con el Inventario). */
export function moduloPrendido(user: { modulos?: string[] } | null | undefined, modulo: Modulo) {
  return !!user?.modulos?.includes(modulo)
}

// 05-12 (el dueño): Reportes → Conteos se eliminó (fue algo eventual, ya no se usa). La hoja de inventario sigue.

export function tieneModulo(user: { modulos?: string[] } | null | undefined, modulo: Modulo) {
  const m = user?.modulos
  return !!m && (m.includes(modulo) || (CON_INVENTARIO.includes(modulo) && m.includes('inventario'))
    || (CON_FASE1.includes(modulo) && m.includes('negocio_ml') && !m.includes('inventario'))   // 02-12: lo que trae la fase 1
    || (modulo === 'atencion_ml' && m.includes('preguntas')))   // 03-12 (el dueño): Atención ML viene con Automatizaciones
}

/** Fase 1 del inventario (02-12): el espacio Inventario recortado, sin el módulo «inventario». */
export const inventarioFase1 = (user: { modulos?: string[] } | null | undefined) =>
  !!user?.modulos?.includes('negocio_ml') && !user.modulos.includes('inventario')
/** Lo del espacio Inventario que en fase 1 NO aparece (registro de ventas, stock, compras, productos, finanzas, ajustes). */
const FUERA_DE_FASE1 = ['/ventas', '/facturas', '/inventario', '/compras', '/productos', '/finanzas', '/tasas', '/vincular-ml', '/recepcion', '/hoja-inventario']
// Dentro de /productos, lo que la fase 1 sí trae (Promociones y Catálogo PDF, desde las publicaciones de ML).
const EN_FASE1 = ['/productos/promociones', '/productos/catalogo', '/productos/presupuestos']
export const fueraDeFase1 = (ruta: string) => !EN_FASE1.some(r => ruta === r || ruta.startsWith(r + '/') || ruta.startsWith(r + '?'))
  && FUERA_DE_FASE1.some(r => ruta === r || ruta.startsWith(r + '/') || ruta.startsWith(r + '?'))

/** ¿La ruta del menú está habilitada para estos módulos? */
export function rutaHabilitada(href: string, modulos: string[]) {
  const m = MODULO_DE_RUTA[href]
  // 03-12: la página que explica el Inventario Completo, solo en el Inventario Básico.
  if (href === '/inventario-completo') return inventarioFase1({ modulos })
  // Fase 1: lo de la fase 2 no aparece; lo demás del espacio Inventario (Inicio, Reportes, Publicaciones) sí, aunque
  // la ruta pida «inventario».
  if (inventarioFase1({ modulos })) {
    if (fueraDeFase1(href)) return false
    if (m === 'inventario') return true
  }
  return !m || tieneModulo({ modulos }, m)
}

/** ¿La empresa lleva inventario? Si no, las ventas salen de MercadoLibre (ver MODULOS.inventario). */
export const llevaInventario = (user: { modulos?: string[] } | null | undefined) => tieneModulo(user, 'inventario')

/** ¿Despachos y Calificaciones trabajan con las ventas de MercadoLibre (y no con las cargadas en Ventas)?
 *  Sin inventario siempre; con inventario, salvo que tenga "despachos_ventas" (SolucionesMC). */
export const ventasDesdeML = (user: { modulos?: string[] } | null | undefined) =>
  !llevaInventario(user) || !tieneModulo(user, 'despachos_ventas')

/** Facturas: solo Venezuela (factura fiscal en Bs) y con el módulo prendido. */
export function facturasHabilitadas(user: { country?: string; modulos?: string[] }) {
  return user.country === 'VE' && tieneModulo(user, 'facturas')
}
