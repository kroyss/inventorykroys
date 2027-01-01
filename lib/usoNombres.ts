// Quién usa qué (06-12-2026): nombre legible de cada pantalla y momento clave que registra lib/uso.ts. Sin imports de
// servidor: lo usan las pantallas de Plataforma. Una pantalla NUEVA sale sola con su dirección (/algo); agregarla aquí
// solo le pone un nombre más lindo. Un momento clave nuevo SÍ hay que agregarlo a ACCIONES_USO (si no, se descarta).

/** Nombre lindo de los botones con data-uso="clave" (opcional: sin nombre se muestra la clave). */
export const BOTONES_USO: Record<string, string> = {
  plan_elegir_completo: 'Mi plan: Elegir Completo (probó Inventario sin usarlo)',
  plan_ver_automatizaciones: 'Mi plan: Ver Automatizaciones (usó Inventario)',
  redes_atendido: 'Redes: Marcar atendido',
  redes_por_responder: 'Redes: Dejar por responder',
  redes_respuestas: 'Redes: Respuestas rápidas',
  redes_respuesta_usar: 'Redes: Usar una respuesta rápida',
  redes_respuesta_nueva: 'Redes: Nueva respuesta rápida',
  redes_abrir_whatsapp: 'Redes: Abrir en WhatsApp',
  redes_conexiones: 'Redes: Conexiones',
  redes_plantillas: 'Redes: Plantillas',
  redes_wa_otro: 'Redes: Conectar otro número',
  redes_wa_nombre: 'Redes: Poner nombre a un número de WhatsApp',
  redes_filtro: 'Redes: Filtrar por red o número',
  redes_wa_reconectar: 'Redes: Volver a conectar WhatsApp',
  redes_wa_historial: 'Redes: Volver a pedir el historial de WhatsApp',
  redes_wa_entendido: 'Redes: Entendido (aviso de Meta)',
  redes_marketplace_resolver: 'Redes: Resolver (Marketplace detenido)',
  pedir_cal_enviar_todas: 'Pedir calificación: Enviar las N',
  pedir_cal_confirmar: 'Pedir calificación: confirmó Enviar las N',
  pedir_cal_detener: 'Pedir calificación: Detener el envío',
  pedir_cal_enviar_una: 'Pedir calificación: Enviar solo esta (con ✎)',
  pedir_cal_enviar_revisar: 'Pedir calificación: Enviar las N de «Revisa antes»',
  pedir_cal_confirmar_revisar: 'Pedir calificación: confirmó Enviar las N de «Revisa antes»',
  lista_check: 'Pasar lista: marcar como listo',
  lista_novedad: 'Pasar lista: anotar novedad',
  lista_falta: 'Pasar lista: anotar que falta',
  desp_cerrar_jornada: 'Despachos: Cerrar jornada',
  desp_revalidar: 'Despachos: Revalidar lote',
  desp_descartar_lote: 'Despachos: Descartar lote',
  desp_generar: 'Despachos: Generar etiquetas',
  desp_apartar: 'Despachos: Apartar de un despacho',
  desp_validacion_manual: 'Despachos: Validación manual de pago',
  desp_validacion_deshacer: 'Despachos: Deshacer validación manual',
  desp_reimprimir: 'Despachos: Reimprimir',
  desp_quitar: 'Despachos: Quitar de un lote',
  desp_csv_viejo: 'Despachos: CSV para el Reportador viejo',
  despml_actualizar: 'Despachos ML: Actualizar',
  calif_calificar: 'Calificaciones: Calificar las N',
  banco_aprobar_todos: 'Comprobador de pagos: Aprobar los N seguros',
  banco_aprobar: 'Comprobador de pagos: Aprobar uno',
  vincular_confirmar: 'Vincular con ML: Vincular',
  vincular_abrir: 'Vincular con ML: abrir Vincular publicación',
  preg_enviar_lote: 'Preguntas/Mensajes: Enviar las listas en lote',
  preg_enviar: 'Preguntas/Mensajes: Enviar respuesta',
  preg_rapida: 'Preguntas/Mensajes: usar respuesta rápida',
  ventas_procesar: 'Ventas: Procesar',
  ventas_verificar_pago: 'Ventas: Verificar pago',
  ventas_reabrir: 'Ventas: Reabrir',
  ventas_crear_procesar: 'Ventas: Crear y procesar',
  ventas_cadena_procesar: 'Ventas: Procesar y siguiente',
  ventas_cadena_saltar: 'Ventas: Saltar a la siguiente',
  ventas_cadena_seguir: 'Ventas: Seguir con las que faltan',
  pago_correcto: 'Por confirmar: Pago correcto',
  pago_invalido: 'Por confirmar: Pago inválido',
  pago_correcto_comprobante: 'Comprobante: Pago correcto',
  pago_invalido_comprobante: 'Comprobante: Pago inválido',
  usuarios_guardar_permisos: 'Usuarios: Guardar permisos',
  despml_bajar: 'Despachos ML: Bajar etiquetas',
  avisos_campana: 'Avisos y novedades: abrir la campana',
  avisos_franja: 'Avisos: botón de la franja urgente',
  avisos_tarjeta: 'Avisos: botón de la tarjeta del Inicio',
  avisos_cerrar_hoy: 'Avisos: Cerrar por hoy la tarjeta',
  avisos_ver_mas: 'Avisos: «y N más»',
  avisos_panel: 'Avisos: botón dentro del panel',
  duplicar_abrir: 'Mis publicaciones: Duplicar en otra cuenta',
  duplicar_crear: 'Duplicar: Crear las copias',
  duplicar_dato_a_todas: 'Duplicar: poner el dato que falta en todas',
  duplicar_revisada: 'Mis publicaciones: copia «Ya la revisé»',
  duplicar_ver_copias: 'Duplicar: Revisar las copias',
  duplicar_faltan: 'Mis publicaciones: filtro «Que faltan en…»',
  vacaciones_abrir: 'Modo vacaciones: abrir',
  vacaciones_empezar: 'Modo vacaciones: Pausar todo',
  vacaciones_volver: 'Modo vacaciones: Reactivar ahora',
  vacaciones_solo_mio: 'Modo vacaciones: solo lo que despacho yo',
  vacaciones_pausar_full: 'Modo vacaciones: todo, también las de Full',
  vacaciones_programar: 'Modo vacaciones: programar o cambiar el regreso',
  vacaciones_reintentar: 'Modo vacaciones: Reintentar las que fallaron',
}

/** Automatizaciones que anotan con anotarAuto (lib/uso.ts). Una nueva se agrega aquí (sin nombre sale su clave). */
export const AUTOMATICAS_USO: Record<string, string> = {
  preguntas_rapidas: 'Respuestas rápidas automáticas (Preguntas)',
  preguntas_ia: 'IA automática de Preguntas',
  mensajes_ia: 'IA automática de Mensajes',
  calificaciones_auto: 'Calificación automática de ventas',
  no_concretadas_auto: 'No concretadas automáticas',
  cuadre_pagos_me: 'Cuadre diario de Pagos ME',
  aviso_ml_venta: 'Aviso de ML: venta nueva',
  aviso_ml_pregunta: 'Aviso de ML: pregunta nueva',
  avisos_telegram: 'Avisos por Telegram',
  tasas_cron: 'Actualización automática de tasas',
  alertas_errores: 'Alerta por Telegram de errores graves',
  cola_ml: 'Cola de tareas hacia MercadoLibre',
  vacaciones_volver: 'Modo vacaciones: vuelta programada',
  correos: 'Correos a usuarios (cola)',
  whatsapp_historial: 'WhatsApp: contactos e historial del celular',
  whatsapp_avisos: 'WhatsApp: avisos de la cuenta y plantillas',
  pedir_calificacion_lote: 'Pedir calificación: envío de varias (Enviar las N)',
}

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

/** Pantallas conocidas del sistema (para «Nunca usado» y los nombres). Una pantalla NUEVA se agrega aquí. */
export const PANTALLAS: [string, string][] = [
  ['/automatizaciones', 'Automatiza · Inicio'],
  ['/preguntas', 'Preguntas'], ['/mensajes', 'Mensajes'], ['/chats', 'Redes'], ['/calificaciones', 'Calificaciones'], ['/reputacion', 'Reputación'],
  ['/alertas-stock', 'Stock'], ['/pagos-me', 'Pagos ME'], ['/despachos', 'Despachos'], ['/reportador', 'Reportador'],
  ['/cuentas-ml', 'Cuentas de ML'], ['/mi-ia', 'Mi IA'], ['/mi-plan', 'Mi plan'], ['/mi-cuenta', 'Mi cuenta'],
  ['/mis-avisos', 'Mis avisos'], ['/novedades', 'Avisos y novedades'], ['/aprendizaje/manual', 'Aprendizaje · Manual'],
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
  if (tipo === 'clic' || tipo === 'boton') {
    const i = clave.indexOf('#')
    const ruta = i < 0 ? clave : clave.slice(0, i)
    const b = i < 0 ? '' : clave.slice(i + 1)
    return `${nombreUso('vista', ruta)} → ${b.startsWith('@') ? (BOTONES_USO[b.slice(1)] ?? b.slice(1)) : `«${b}»`}`
  }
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
