// Planes y precios de El Comerciante Digital (27-10-2026, definidos por el dueño). Única fuente: los muestran
// /precios y el cuadro del inicio. Precio = plan (qué herramientas) × escalón (ventas al mes de todas sus cuentas,
// sin las canceladas); los créditos de IA de cada mes van por plan y escalón (CUOTAS_IA). Fundadores: −20% mensual / −30% trimestral sobre su casilla (no se muestra en la página pública).
// Reglas internas (no van en la página): escalón exacto, mes a mes, por las ventas del último mes cerrado (25-11:
// sin margen ni regla de 2 meses); créditos de IA (22-12, mig. 234): 500 en la prueba y una cuota con cada pago, que vencen con su período; solo las recargas no vencen; la cuenta se pausa al día siguiente del vencimiento (aviso 3 días antes; no se pausa si reportó su pago en Mi plan antes de vencer, mig. 141) y los datos se guardan 60 días.

import { INVENTARIO_BASICO, TITULOS_MODO_COMPLETO } from '@/lib/modoCompleto'

export interface Plan { id: 'esencial' | 'automatizaciones' | 'completo'; nombre: string; resumen: string; base?: string; incluye: string[]
  /** 22-12: lo principal, en corto, para las tarjetas de /precios (la lista entera es `incluye`). */
  destacados: string[]; destacado?: boolean }

export const PLANES: Plan[] = [
  {
    id: 'esencial', nombre: 'Esencial',
    resumen: 'Todo lo del día a día de tus ventas, en un solo lugar.',
    destacados: ['Preguntas con IA y tus propias respuestas', 'Todos tus mensajes en una sola bandeja', 'Guías ZOOM y TEALCA', 'Calificaciones en lote'],
    incluye: [
      'Preguntas con IA y tus propias respuestas',
      'Todos tus mensajes en una sola bandeja',
      'Calificaciones en lote',
      'Alertas de stock y avisos por Telegram',
      'Guías: etiquetas con los productos de cada paquete y manifiestos ZOOM y TEALCA',
      'Reporte de guías: cada comprador recibe su número de guía',
    ],
  },
  {
    id: 'automatizaciones', nombre: 'Automatizaciones', destacado: true,
    resumen: 'Lo de Esencial, más la IA respondiendo sola, tus pagos de MercadoEnvíos resueltos solos y el Inventario Básico.',
    base: 'Todo lo de Esencial, más:',
    destacados: ['La IA responde sola preguntas y mensajes', 'Pagos MercadoEnvíos listos para verificar', 'Inventario Básico', 'Radar de Oportunidades Gratis'],
    incluye: [
      'Respuestas automáticas con IA en preguntas y mensajes (las activas tú; usan tus créditos de IA)',
      'Pagos MercadoEnvíos: pagos y comprobantes llegan solos, listos para verificar',
      'Comprobación con el estado de cuenta de tu banco',
      'Las guías pasan directo a despachos',
      'Radar de Oportunidades Gratis todos los días (PRO todos los días, +$6)',
      // 05-12 (el dueño): el Básico viene con Automatizaciones (y Completo), no con Esencial (lib/inventarioBasico.ts).
      INVENTARIO_BASICO,
    ],
  },
  {
    id: 'completo', nombre: 'Completo',
    resumen: 'Todo, más el inventario completo: tu stock real, tus compras y la ganancia de cada venta.',
    base: 'Todo lo de Automatizaciones, más:',
    destacados: ['Stock real sincronizado con MercadoLibre', 'Ganancia real de cada venta', 'Qué reponer y cuánto', 'Compras, kits y presupuestos'],
    incluye: [
      // 05-12 (el dueño): la misma lista del Modo Completo en todo el sistema (lib/modoCompleto.ts).
      ...TITULOS_MODO_COMPLETO,   // (las promociones en lote ya vienen con el Básico de Automatizaciones)
    ],
  },
]

/** 15-11 (el dueño): lo que se deja de tener al pasar de `desde` a un plan menor `hacia` (vacío si no baja). Sin datos de
 *  uso: solo la diferencia entre los planes, para decidir sabiendo. Sin el paréntesis de precios («+$6», etc.). */
const sinParentesis = (t: string) => t.replace(/\s*\([^)]*\)\s*$/, '')
export function pierdeAlBajar(desde: string | null | undefined, hacia: string): string[] {
  const a = PLANES.findIndex(p => p.id === desde), b = PLANES.findIndex(p => p.id === hacia)
  if (a < 0 || b < 0 || b >= a) return []
  return PLANES.slice(b + 1, a + 1).flatMap(p => p.incluye).map(sinParentesis)
}
/** 15-11: lo que se suma al pasar de `desde` a un plan mayor `hacia` (vacío si no sube). */
export function ganaAlSubir(desde: string | null | undefined, hacia: string): string[] {
  const a = PLANES.findIndex(p => p.id === desde), b = PLANES.findIndex(p => p.id === hacia)
  if (a < 0 || b < 0 || b <= a) return []
  return PLANES.slice(a + 1, b + 1).flatMap(p => p.incluye).map(sinParentesis)
}
/** El plan inmediatamente superior que se puede contratar (no «Próximamente»), o null. */
export function planSiguiente(desde: string | null | undefined, disponibles?: readonly string[]): Plan['id'] | null {
  const a = PLANES.findIndex(p => p.id === desde)
  const sig = a >= 0 ? PLANES[a + 1] : undefined
  // 21-11 (mig. 193): `disponibles` = los planes que ESA cuenta puede contratar (Completo con la oferta de Inventario).
  return sig && (disponibles ? disponibles.includes(sig.id) : !PLANES_PROXIMAMENTE.includes(sig.id)) ? sig.id : null
}

/** Escalones por ventas al mes (todas tus cuentas, sin canceladas): precio en USD de cada plan. */
// 12-11 (el dueño): Completo 15/23/33/45 (antes 14/20/27/35); Automatizaciones 301–1.000 $23 (antes 22) y +1.000 $35
// (antes 30); Esencial +1.000 $27 (antes 25).
export const ESCALONES: { nombre?: string; ventas: string; precios: Record<Plan['id'], number> }[] = [
  { nombre: 'Emprende', ventas: 'Hasta 50', precios: { esencial: 8, automatizaciones: 10, completo: 15 } },
  { ventas: '51 a 300', precios: { esencial: 12, automatizaciones: 15, completo: 23 } },
  { ventas: '301 a 1.000', precios: { esencial: 18, automatizaciones: 23, completo: 33 } },
  { ventas: 'Más de 1.000', precios: { esencial: 27, automatizaciones: 35, completo: 45 } },
]

/** 22-12 (el dueño, mig. 234): créditos de IA que trae cada plan POR MES, por escalón. Llegan con cada pago (el trimestral,
 *  los 3 meses juntos) y vencen al terminar el período pagado; se usan antes que los comprados, que no vencen. Reemplaza
 *  el regalo único del primer plan (09-11). El arranque está en scripts/creditos-arranque-234.sql (mismos montos). */
export const CUOTAS_IA: Record<Plan['id'], readonly number[]> = {
  esencial: [100, 200, 300, 500],
  automatizaciones: [500, 1000, 1500, 2500],
  completo: [1000, 2000, 3000, 5000],
}
/** La explicación corta, igual en todas las pantallas. */
export const NOTA_CREDITOS = 'Se renuevan con cada pago de tu plan. Si se acaban, recargas más, y esas no vencen.'
export const mesesDe = (ciclo: string | null | undefined) => (ciclo === 'trimestral' ? 3 : 1)
/** Créditos que trae un pago de plan. */
export const creditosPago = (plan: Plan['id'], escalon: number, ciclo: string | null | undefined) =>
  (CUOTAS_IA[plan]?.[escalon] ?? 0) * mesesDe(ciclo)
/** Créditos que suma pasar a un plan mayor a mitad de período: la diferencia por mes × los días que quedan / 30. */
export const creditosMejora = (actual: string, nuevo: Plan['id'], escalon: number, dias: number) =>
  Math.max(0, Math.round(((CUOTAS_IA[nuevo]?.[escalon] ?? 0) - (CUOTAS_IA[actual as Plan['id']]?.[escalon] ?? 0)) * dias / 30))

export const PRECIO_DESDE = Math.min(...ESCALONES.flatMap(e => Object.values(e.precios)))
export const CUENTAS_INCLUIDAS = 2
export const CUENTA_EXTRA = 3
/** Créditos de la prueba gratis (una vez, al registrarse). */
export const CREDITOS_PRUEBA = 500
/** Paquetes de recarga (09-11): no vencen. 1 crédito = 1 respuesta de la IA (pregunta o mensaje). */
/** 12-11 (el dueño): planes que se ven en Mi plan pero todavía no se pueden contratar («Próximamente»).
 *  21-11 (el dueño: «si alguien quiere contratar, que lo contrate y se le active automáticamente»): Completo abierto a
 *  todos; al aprobar el pago se prende Inventario (modulosDelPlan). La prueba de 15 días sigue siendo a mano (Plataforma). */
export const PLANES_PROXIMAMENTE: readonly string[] = []

// 22-12 (el dueño): 500 $4 · 2.000 $12 · 5.000 $25 (antes $4/$15/$35; y $3/$10/$23 unas horas). Sin paquete de 10.000: deja muy poco.
export const RECARGAS_IA = [
  { creditos: 500, precio: 4 },
  { creditos: 2000, precio: 12 },
  { creditos: 5000, precio: 25 },
] as const
/** El paquete chico (el que se nombra en textos cortos). */
export const RECARGA_IA = RECARGAS_IA[0]
export const DESCUENTO_TRIMESTRAL = 10

// ── Asignar planes en Plataforma (01-11-2026, migración 138) ─────────────────────────────────────────────────────
// Módulos que el plan prende o apaga. Lo demás (inventario, ia_automatica, etiquetas…) no lo toca el plan:
// inventario se prende a mano mientras no esté listo para clientes (decisión del dueño, 01-11).
// Radar: solo Automatizaciones y Completo (dueño, 01-11); Esencial no lo trae. radar_dia (solo el día de prueba) se
// apaga siempre al pagar.
// 09-11 (mig. 158, el dueño): Automatizaciones y Completo traen la IA automática (Mi IA, fotos, Preguntas y Mensajes).
// El módulo solo la deja DISPONIBLE: queda apagada hasta que el cliente la enciende en Mi IA.
export const MODULOS_IA = ['mi_ia', 'fotos_ia', 'ia_automatica', 'mensajes_ia'] as const
export const MODULOS_CONTROLADOS = ['despachos', 'reportador', 'preguntas', 'alertas_stock', 'pagos_me', 'radar', 'radar_dia', ...MODULOS_IA] as const
export const MODULOS_PLAN: Record<Plan['id'], readonly string[]> = {
  esencial: ['despachos', 'reportador', 'preguntas', 'alertas_stock'],
  automatizaciones: ['despachos', 'reportador', 'preguntas', 'alertas_stock', 'pagos_me', 'radar', ...MODULOS_IA],
  completo: ['despachos', 'reportador', 'preguntas', 'alertas_stock', 'pagos_me', 'radar', ...MODULOS_IA],
}
/** ¿El plan trae el Radar? */
export const planConRadar = (plan: string | null | undefined) => !!plan && (MODULOS_PLAN[plan as Plan['id']] ?? []).includes('radar')
/** 22-12 (el dueño): Fundador −20% mensual y −30% trimestral (antes −30% en los dos). Vale desde su próximo pago. */
export const DESCUENTO_FUNDADOR = { mensual: 20, trimestral: 30 } as const
/** El descuento del plan: el mayor entre el de Fundador y el trimestral (no se suman). */
export const descuentoPlan = (fundador: boolean, ciclo: string | null | undefined) => {
  const c = ciclo === 'trimestral' ? 'trimestral' : 'mensual'
  return Math.max(fundador ? DESCUENTO_FUNDADOR[c] : 0, c === 'trimestral' ? DESCUENTO_TRIMESTRAL : 0)
}
export const RADAR_PRO = { precio: 6 }        // Radar PRO, por mes (1er mes gratis al contratar). 05-12: todos los días (antes solo fin de semana)
/** Radar mensual (09-11, mig. 159): para quien quiere SOLO el Radar. PRO todos los días del mes pagado. Solo mensual.
 *  Promoción: −50% para los pagos reportados hasta el 30-11-2026 (hora de Venezuela). */
export const RADAR_MES = { precio: 20, promo: { precio: 16, hasta: '2027-02-28', texto: '−20% hasta el 28 de febrero' } }   // 22-12 (el dueño): −20% hasta fin de febrero 2027 (dic: −30%, $14)
/** Lo que cuesta el Radar mensual el día `hoy` (YYYY-MM-DD, hora de Venezuela). */
export function precioRadarMes(hoy: string) {
  const promo = hoy <= RADAR_MES.promo.hasta
  return { precio: promo ? RADAR_MES.promo.precio : RADAR_MES.precio, lista: RADAR_MES.precio, promo: promo ? RADAR_MES.promo : null }
}

/** Monto a cobrar: (precio del escalón + cuentas extra) × meses, con el mayor descuento (Fundador o trimestral, no se suman). */
export function montoPlan(plan: Plan['id'], escalon: number, ciclo: 'mensual' | 'trimestral', fundador: boolean, cuentasExtra = 0) {
  // El descuento (fundador o trimestral, no se suman) es solo del plan: cuentas extra, Radar PRO y recargas van completos.
  const base = ESCALONES[escalon]?.precios[plan] ?? 0
  const extras = Math.max(0, cuentasExtra) * CUENTA_EXTRA
  const meses = mesesDe(ciclo)
  const descuento = descuentoPlan(fundador, ciclo)
  return { base, extras, meses, descuento, total: Math.round(base * meses * (100 - descuento) + extras * meses * 100) / 100 }
}

/** Suma meses a una fecha YYYY-MM-DD (el 31 pasa al último día del mes siguiente). */
export function sumarMeses(fecha: string, meses: number) {
  const [a, m, d] = fecha.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate()
  return new Date(Date.UTC(a, m - 1 + meses, Math.min(d, ultimo))).toISOString().slice(0, 10)
}
