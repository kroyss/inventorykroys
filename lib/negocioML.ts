// FASE 1 del inventario (02-12, el dueño): el espacio Inventario se llena con lo que ya se sincroniza de MercadoLibre
// (ml_ordenes, ml_conexiones, ml_stock_alertas) y las guías de Despachos. SOLO LECTURA: no escribe nada.
// Lo usan el Inicio (chart-data, bloques) y Reportes (agotadas, cobros de envíos). En fase 2 vuelven las ventas registradas.
import type { Pool } from 'pg'
import { SQL_NO_PRACTICA_DEMO } from '@/lib/demo'
import { DIAS_VENDIDAS, SQL_VENDIDA } from '@/lib/alertasStock'
import { columna, costosEnviosML, type GuiaCosto } from '@/lib/costosEnviosML'
import type { RangoInicio } from '@/lib/rangoInicio'

export const ENTRE = (col: string, a: number, b: number) => `${col} >= $${a}::date AND ${col} < $${b}::date + 1`
// En VE el monto de ML viene en Bs: a $ con la tasa oficial (BCV) del día de cada venta, como el Inicio (bloques).
export const TASA = `LEFT JOIN LATERAL (SELECT r.official_rate::float AS bcv FROM venezuela_exchange_rates r
                WHERE m.moneda = 'VES' AND r.rate_date <= m.fecha::date ORDER BY r.rate_date DESC, r.created_at DESC LIMIT 1) t ON TRUE`
export const USD = `(CASE WHEN m.moneda = 'VES' THEN m.total / NULLIF(t.bcv, 0) ELSE m.total END)`
export const UNIDADES = `(SELECT COALESCE(SUM((d->>'cantidad')::int), 0) FROM jsonb_array_elements(COALESCE(m.detalle, '[]'::jsonb)) d)`
export const VALIDA = `COALESCE(m.estado, '') <> 'cancelled' AND ${SQL_NO_PRACTICA_DEMO('m.id')}`
const NO_CONCRETADA = `(m.no_concretada_at IS NOT NULL OR m.cal_concretada IS FALSE)`

/** Fase 1 (02-12): las ventas de ML con las columnas que usan las consultas del Inicio sobre «sales s» (id, fechas,
 *  total en $, estado y unidades), para que el MISMO Inicio se llene sin ventas registradas. Sin costos (no hay). */
export const SQL_VENTAS_ML_COMO_SALES = `SELECT m.id, NULL::timestamptz AS processed_at, m.fecha AS created_at,
    ${USD} AS total_amount, 'PROCESADA'::text AS status, ${UNIDADES} AS unidades
  FROM ml_ordenes m ${TASA} WHERE ${VALIDA}`
/** ` AND m.conexion_id IN (…)` con cuentas ocultas (08-12, mig. 216/217, lib/cuentaVista.ts); '' con todas. */
const deCuenta = (cx: number[] | null) => (cx?.length ? ` AND m.conexion_id IN (${cx.filter(Number.isInteger).join(',')})` : '')
/** Reemplaza en una consulta del Inicio la tabla de ventas y el detalle de costos por las ventas de ML.
 *  `cx`: solo las de esa cuenta (con «Qué cuentas ver» (ojos, mig. 217)). */
export function comoVentasML(sql: string, cx: number[] | null = null) {
  return sql
    .replace(/FROM sales s\s+LEFT JOIN \([\s\S]*?\) si_cost ON si_cost\.sale_id = s\.id/g,
      `FROM (${SQL_VENTAS_ML_COMO_SALES}${deCuenta(cx)}) s CROSS JOIN LATERAL (SELECT 0::numeric AS costo, 0::numeric AS mercancia,
         s.total_amount AS bruto, NULL::numeric AS estimado, s.unidades) si_cost`)
}

/** Fase 1: los 5 más vendidos por publicación (el «producto» es lo que se vende en ML), con la foto de la publicación
 *  si está en Stock. Misma forma que los más vendidos del Inicio. */
export async function topPublicaciones(db: Pool, r: RangoInicio, limite = 5, cx: number[] | null = null) {
  const P = [r.desde, r.hasta, r.antesDesde, r.antesHasta]
  const { rows } = await db.query(
    `SELECT x.titulo AS nombre, x.unidades, x.monto, x.antes,
            (SELECT a.imagen FROM ml_stock_alertas a WHERE a.titulo = x.titulo AND a.imagen IS NOT NULL ORDER BY a.actualizado_at DESC LIMIT 1) AS foto
     FROM (SELECT d->>'titulo' AS titulo,
                  COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0)::int AS unidades,
                  0::float AS monto,
                  COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 3, 4)}), 0)::int AS antes
           FROM ml_ordenes m, jsonb_array_elements(COALESCE(m.detalle, '[]'::jsonb)) d
           WHERE ${VALIDA}${deCuenta(cx)} AND (${ENTRE('m.fecha', 1, 2)} OR ${ENTRE('m.fecha', 3, 4)}) AND d->>'titulo' IS NOT NULL
           GROUP BY 1 HAVING COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0) > 0
           ORDER BY unidades DESC, titulo LIMIT ${Number(limite)}) x
     ORDER BY x.unidades DESC, x.titulo`, P)
  return rows.map((x, i) => ({ id: -(i + 1), nombre: x.nombre as string, unidades: x.unidades as number, monto: 0, antes: x.antes as number, foto: (x.foto as string | null) ?? null }))
}

export interface Agotada {
  titulo: string; variante: string | null; permalink: string | null; imagen: string | null
  dias: number; ventas30: number; perdidas: number
}

/** Agotadas en ML que se vendían (últimos 30 días) y una estimación de lo que se dejó de vender:
 *  ritmo = ventas de los días que tuvo stock; perdidas ≈ ritmo × días agotada (máx. 30). Es una estimación. */
export async function agotadasNegocio(db: Pool, cx: number[] | null = null): Promise<Agotada[]> {
  const { rows } = await db.query(
    `SELECT a.titulo, a.variante, a.permalink, a.imagen,
            GREATEST(1, LEAST(${DIAS_VENDIDAS}, CEIL(EXTRACT(EPOCH FROM NOW() - a.agotada_desde) / 86400)))::int AS dias,
            (SELECT COUNT(*) FROM ml_ordenes o WHERE o.fecha > NOW() - INTERVAL '${DIAS_VENDIDAS} days' AND COALESCE(o.estado, '') <> 'cancelled'
               AND (CASE WHEN a.variante_id = 0 THEN a.item_id ELSE a.item_id || ':' || a.variante_id END) = ANY(o.items))::int AS ventas30
     FROM ml_stock_alertas a
     WHERE a.disponible <= 0 AND a.estado <> 'pausada' AND a.agotada_desde IS NOT NULL
       AND a.actualizado_at > NOW() - INTERVAL '1 day' AND ${SQL_VENDIDA}${cx?.length ? ` AND a.conexion_id IN (${cx.filter(Number.isInteger).join(',')})` : ''}
     ORDER BY ventas30 DESC, a.agotada_desde LIMIT 50`)
  return rows.map(x => {
    const conStock = Math.max(1, DIAS_VENDIDAS - x.dias)
    const perdidas = Math.round((x.ventas30 / conStock) * x.dias)
    return { titulo: x.titulo, variante: x.variante, permalink: x.permalink, imagen: x.imagen, dias: x.dias, ventas30: x.ventas30, perdidas }
  }).sort((p, q) => q.perdidas - p.perdidas || q.ventas30 - p.ventas30).slice(0, 10)
}

export interface EnviosCuenta {
  cuenta: string; envios: number; calculadoUsd: number; sinPeso: number
  /** 04-12 noche (comprobado con los Cargos del portal: Bs 436.313 = $486,88 × 896,14 en PIKEKE y Bs 403.730 = $450,52 ×
   *  896,14 en SOLUCIONES_MC): ML pasa el mes a bolívares con UNA tasa, la BCV del día en que factura (el «Cargo especial»
   *  de envíos, hacia el 6 del mes siguiente), no la de cada venta. Con factura: `tasaFactura` (y `fechaFactura`) y
   *  calculadoBs = calculadoUsd × esa tasa. Sin factura todavía (mes en curso o sin leer): estimado con la tasa de cada día.
   *  `tasaPromedio` = la que se usó para pasar a dólares. `sinTasa`: guías sin tasa de su día (solo en el estimado). */
  calculadoBs: number | null; tasaPromedio: number | null; sinTasa: number
  tasaFactura: number | null; fechaFactura: string | null
  /** 04-12 noche (el dueño: «los montos cuadran menos»): de dónde sale la diferencia con lo que cobra MercadoEnvíos.
   *  noCobradas* = guías nuestras que ML no cobró (sinPagos = de días que Pagos ME no cubría: casi siempre cobro a destino);
   *  faltan* = cobradas por ML que no tenemos; pesos = lo que mueven los pesos o montos distintos en las que coinciden. */
  explica: { noCobradasUsd: number; noCobradasN: number; sinPagosN: number; especiales: number;
             faltanUsd: number; faltanN: number; pesos: number } | null
  /** 05-12 (el dueño: «los números deben cuadrar, nivel contador y auditor»): la conciliación línea por línea, con cada
   *  línea calculada por separado y «sin explicar» = lo que no cierra (debe dar 0). null = sin cargos del portal. */
  concilia: Conciliacion | null
  /** `tasaFactura` es la BCV con decimales (official_exacta, mig 210); false = solo la redondeada de ese día. */
  tasaExacta: boolean
  /** Cierre congelado del mes (me_cierres, mig 210), si lo hay. */
  cierre: { datos: Conciliacion; cerradoAt: string; cerradoPor: string | null } | null
  /** 04-12 (el dueño): la columna de la tabla de MercadoEnvíos que le toca por los envíos del mes (se resalta). */
  columna: 'c1' | 'c2' | 'c3' | null
  /** 04-12 (el dueño: «los excesos»): los demás «Cargo especial» del período (no son de la tabla de envíos; suelen ser
   *  excesos de peso). La API no dice qué son ni de qué guía: se muestran aparte y no entran en la diferencia. */
  otros: { fecha: string; bs: number; usd: number | null }[]
  /** 04-12 (el dueño: «llévalo a Reportes y sácalo de Finanzas»): lo que tenía Finanzas → Costos ML. */
  miPaginaBs: number; miPaginaUsd: number | null
  guias: GuiaCosto[]
  facturadoBs: number | null; facturadoUsd: number | null; error: string | null
  /** ML todavía no emitió los cargos de envíos de ese mes (sin cargos de envíos en la factura). */
  sinFacturar: boolean
  /** 04-12 (el dueño: «validar si las guías del mes pasaron por Despachos»). Si Pagos ME tiene las ventas de TODO el mes
   *  calendario: 'ok' = sí; 'parcial' = le faltan días (`faltan`: rangos «dd/mm–dd/mm»); 'sin_pagos' = no trae pagos. */
  cobertura: 'ok' | 'parcial' | 'sin_pagos'
  faltan: string[]
  /** 05-12 (el dueño): la cuenta empezó a traer pagos DENTRO de este mes (los días de antes no se pueden recuperar:
   *  el portal guarda solo 7 días). Para no decirle «trae cada semana» cuando no hay nada que hacer. */
  empezoEnElMes: boolean
  /** Guías que trajo Pagos ME y no se subieron a Despachos (igual se cuentan). */
  soloPagos: number
  /** 04-12 (el dueño: «que la info sea como la vemos allá»): los Cargos del portal de MercadoEnvíos (extensión 1.4.2),
   *  guía por guía y en dólares, comparados con lo nuestro. null = la extensión todavía no los trajo para ese mes. */
  portal: PortalCargos | null
}

export interface Conciliacion {
  nuestroUsd: number; nuestroN: number
  /** Guías nuestras que ML no cobró (montos positivos; restan). */
  noCobradasUsd: number; noCobradasN: number
  /** En las que están en los dos lados: lo que cobró ML − lo nuestro (neto) y cuántas difieren. */
  distintasUsd: number; distintasN: number
  /** Cobradas por ML que no tenemos (suman). */
  faltanUsd: number; faltanN: number
  /** Guías nuestras que ML no puso en Cargos por envíos sino solo en Cargos especiales (restan aquí: su cobro va con los especiales). */
  enEspecialesUsd: number; enEspecialesN: number
  enEspeciales: { guia: string; orden: string | null; fecha: string | null; nuestroUsd: number; mlEspecialUsd: number | null }[]
  /** Cargos por envíos del portal (cabecera) y la suma de su detalle guía por guía (la cadena cierra contra el detalle;
   *  la diferencia con la cabecera es el redondeo del portal y va como su propia línea). */
  portalEnviosUsd: number; portalDetalleUsd: number
  sinExplicar: number
  especiales: number; portalTotal: number
  /** Factura de ML (Bs) contra Cargos del portal × BCV del día en que factura. */
  factura: { bs: number; fecha: string | null; tasaBcv: number | null; exacta: boolean; esperadoBs: number | null; difBs: number | null; tasaML: number | null } | null
  noCobradas: { guia: string; venta: string | null; fecha: string; ventaFecha: string | null; metodo: string | null; usd: number }[]
  distintas: { guia: string | null; orden: string | null; fecha: string | null; pesoNuestro: number | null; pesoML: number | null; nuestroUsd: number; mlUsd: number; dif: number }[]
  faltan: { guia: string | null; orden: string | null; fecha: string | null; mlUsd: number }[]
  generado: string
}

export interface PortalFila {
  tipo: 'charge' | 'overweight'
  guia: string | null; orden: string | null; fecha: string | null; titulo: string | null; carrier: string | null
  pesoOrden: number | null; pesoFinal: number | null; monto: number | null; umbral: string | null
  /** Lo nuestro para esa guía (Despachos / Pagos ME con la tabla): null si no la tenemos o se estimó. */
  nuestroPeso: number | null; nuestroUsd: number | null
  /** igual · peso (pesos distintos) · monto (mismo peso, otro monto) · estimada (nuestra sin peso) · falta (no la tenemos) */
  estado: 'igual' | 'peso' | 'monto' | 'estimada' | 'falta'
  /** 05-12: lo nuestro para esa guía aunque sea estimada (para la conciliación). */
  usdNuestro?: number | null; pesoNuestro?: number | null; nuestraGuia?: string | null
}
export interface PortalCargos {
  envios: number | null; cargos: number | null; especiales: number | null; total: number | null; leidoAt: string
  filas: PortalFila[]
  /** Guías nuestras del mes que MercadoEnvíos no cobró (cobro a destino no detectado, otra cuenta, anulada…). */
  noCobradas: { guia: string; venta: string | null; fecha: string; productos: string | null; usd: number }[]
}

/** Pagos ME guarda las órdenes de los últimos ~7 días en cada traída (vencen a los 7 en el portal): un día del mes queda
 *  cubierto si hubo una traída entre ese día y 7 días después. Devuelve los rangos de días SIN cubrir de cada conexión. */
async function coberturaPagos(db: Pool, mes: string, enCurso: boolean): Promise<Map<number, Map<string, boolean>>> {
  const desde = `${mes}-01`
  const { rows } = await db.query(
    `WITH c AS (SELECT DISTINCT cuenta, conexion_id FROM me_latidos WHERE conexion_id IS NOT NULL AND cuenta IS NOT NULL),
     dias AS (SELECT d::date AS dia FROM generate_series($1::date, LEAST(($1::date + INTERVAL '1 month' - INTERVAL '1 day')::date,
                                                         CASE WHEN $2 THEN CURRENT_DATE - 1 ELSE '9999-12-31'::date END), '1 day') d),
     -- 04-12 (rapidez, 1,9 s → 12 ms en SolucionesMC; mismo resultado comprobado en sep–dic y en otras empresas): los pagos y
     -- las traídas del mes (+ 8 días) se leen UNA vez; antes se recorrían por cada día y cuenta.
     pg AS MATERIALIZED (SELECT cuenta, fecha_orden::date AS fo, creado_at FROM me_pagos
                         WHERE creado_at >= $1::date AND creado_at < $1::date + INTERVAL '1 month' + INTERVAL '8 days'),
     primero AS MATERIALIZED (SELECT cuenta, MIN(creado_at) AS at FROM me_pagos GROUP BY cuenta),
     ok AS MATERIALIZED (SELECT l.cuenta, m.pedido_at FROM me_pedidos m JOIN me_latidos l ON m.resultados->l.perfil->>'ok' = 'true'
                         WHERE m.pedido_at >= $1::date AND m.pedido_at < $1::date + INTERVAL '1 month' + INTERVAL '8 days')
     SELECT c.conexion_id, to_char(d.dia, 'DD/MM') AS dia,
            EXISTS (SELECT 1 FROM pg p WHERE p.cuenta = c.cuenta AND p.fo <= d.dia AND p.creado_at >= d.dia AND p.creado_at < d.dia + 8)
            -- o una traída buena de un perfil de esa cuenta en esos 7 días (aunque no hubiera ventas nuevas), si la cuenta
            -- ya tenía algún pago traído para entonces
            OR EXISTS (SELECT 1 FROM ok m JOIN primero f ON f.cuenta = m.cuenta
                       WHERE m.cuenta = c.cuenta AND m.pedido_at >= d.dia AND m.pedido_at < d.dia + 8
                         AND f.at <= m.pedido_at + INTERVAL '1 day') AS cubierto
     FROM c CROSS JOIN dias d ORDER BY c.conexion_id, d.dia`, [desde, enCurso])
  // Una conexión puede tener varios perfiles/cuentas del portal: el día cuenta si alguno lo cubre.
  const porCx = new Map<number, Map<string, boolean>>()
  for (const r of rows) {
    const m = porCx.get(r.conexion_id) ?? new Map<string, boolean>()
    m.set(r.dia, (m.get(r.dia) ?? false) || r.cubierto)
    porCx.set(r.conexion_id, m)
  }
  return porCx
}

/** Rangos «dd/mm–dd/mm» de los días sin cubrir. 04-12 (el dueño: «mi equipo debería estar bien»): un día que Pagos ME no
 *  cubre (p. ej. antes de empezar a usarlo) igual cuenta si ese día se subieron guías a Despachos: la cuenta despachaba
 *  por el sistema. Faltan solo los días sin ninguna de las dos fuentes. */
function diasSinCubrir(m: Map<string, boolean>, conDespachos: Set<string>): string[] {
  const rangos: string[] = []
  let ini: string | null = null, ult: string | null = null
  for (const [dia, ok] of m) {
    if (!ok && !conDespachos.has(dia)) { ini ??= dia; ult = dia }
    else if (ini) { rangos.push(ini === ult ? ini : `${ini}–${ult}`); ini = null }
  }
  if (ini) rangos.push(ini === ult ? ini : `${ini}–${ult}`)
  return rangos
}

type FilaPortalDb = {
  tipo: 'charge' | 'overweight'; guia: string | null; orden: string | null; fecha: string | null; titulo: string | null
  carrier: string | null; peso_orden: number | null; peso_final: number | null; monto: number | null; umbral: string | null
}
type CabeceraPortal = { envios: number | null; cargos: number | null; especiales: number | null; total: number | null; leido_at: string; filas: FilaPortalDb[] }

/** 04-12: los Cargos del portal de MercadoEnvíos del mes, por conexión de ML. La cuenta del portal se ata a la conexión por
 *  el usuario de ML (seller_id = ml_user_id) y, si no vino, por el nombre de la cuenta en los latidos de Pagos ME. Si una
 *  conexión tiene varias cuentas del portal (no debería), se suman. */
async function cargosPortal(db: Pool, mes: string): Promise<Map<number, CabeceraPortal>> {
  const { rows: cab } = await db.query(
    `SELECT t.cuenta, t.envios, t.cargos::float AS cargos, t.especiales::float AS especiales, t.total::float AS total,
            to_char(t.leido_at, 'YYYY-MM-DD HH24:MI') AS leido_at,
            COALESCE((SELECT c.id FROM ml_conexiones c WHERE c.ml_user_id = t.seller_id LIMIT 1),
                     (SELECT l.conexion_id FROM me_latidos l WHERE l.cuenta = t.cuenta AND l.conexion_id IS NOT NULL LIMIT 1)) AS conexion_id
     FROM me_cargos_totales t WHERE t.periodo = $1`, [mes])
  const porCx = new Map<number, CabeceraPortal>()
  if (!cab.length) return porCx
  const { rows: filas } = await db.query(
    `SELECT cuenta, tipo, guia, orden, to_char(fecha, 'YYYY-MM-DD') AS fecha, titulo, carrier,
            peso_orden::float AS peso_orden, peso_final::float AS peso_final, monto::float AS monto, umbral
     FROM me_cargos WHERE periodo = $1 ORDER BY fecha, id`, [mes])
  for (const c of cab) {
    if (!c.conexion_id) { console.warn('[cargos ME] cuenta del portal sin conexión de ML:', c.cuenta, mes); continue }
    const suyas = filas.filter(f => f.cuenta === c.cuenta) as FilaPortalDb[]
    const prev = porCx.get(c.conexion_id)
    const suma = (a: number | null | undefined, b: number | null) => (a == null && b == null ? null : (a ?? 0) + (b ?? 0))
    porCx.set(c.conexion_id, prev
      ? { envios: suma(prev.envios, c.envios), cargos: suma(prev.cargos, c.cargos), especiales: suma(prev.especiales, c.especiales),
          total: suma(prev.total, c.total), leido_at: prev.leido_at > c.leido_at ? prev.leido_at : c.leido_at, filas: [...prev.filas, ...suyas] }
      : { envios: c.envios, cargos: c.cargos, especiales: c.especiales, total: c.total, leido_at: c.leido_at, filas: suyas })
  }
  return porCx
}

/** Cruza los Cargos del portal con nuestras guías del mes (por guía y, si no, por número de venta). */
function compararPortal(p: CabeceraPortal | undefined, guias: GuiaCosto[]): PortalCargos | null {
  if (!p) return null
  const porGuia = new Map(guias.map(g => [g.guia, g]))
  const porVenta = new Map(guias.filter(g => g.venta).map(g => [g.venta as string, g]))
  const usadas = new Set<string>()
  const filas: PortalFila[] = p.filas.map(f => {
    const g = (f.guia && porGuia.get(f.guia)) || (f.orden && porVenta.get(f.orden)) || null
    if (g) usadas.add(g.guia)
    const base = {
      tipo: f.tipo, guia: f.guia, orden: f.orden, fecha: f.fecha, titulo: f.titulo, carrier: f.carrier,
      pesoOrden: f.peso_orden, pesoFinal: f.peso_final, monto: f.monto, umbral: f.umbral,
      nuestroPeso: g && !g.estimado ? g.peso : null, nuestroUsd: g && !g.estimado ? g.usd : null,
      usdNuestro: g ? g.usd : null, pesoNuestro: g ? g.peso : null, nuestraGuia: g ? g.guia : null,
    }
    if (f.tipo === 'overweight') return { ...base, estado: g ? 'igual' as const : 'falta' as const }
    if (!g) return { ...base, estado: 'falta' as const }
    if (g.estimado) return { ...base, estado: 'estimada' as const }
    if (f.peso_final != null && g.peso != null && Math.abs(f.peso_final - g.peso) > 0.005) return { ...base, estado: 'peso' as const }
    if (f.monto != null && Math.abs(f.monto - g.usd) > 0.005) return { ...base, estado: 'monto' as const }
    return { ...base, estado: 'igual' as const }
  })
  const noCobradas = guias.filter(g => !usadas.has(g.guia))
    .map(g => ({ guia: g.guia, venta: g.venta, fecha: g.dia, productos: g.productos ?? null, usd: g.usd }))
  return { envios: p.envios, cargos: p.cargos, especiales: p.especiales, total: p.total, leidoAt: p.leido_at, filas, noCobradas }
}

const r2 = (v: number) => Math.round(v * 100) / 100

/** 05-12 (el dueño: «nivel contador y auditor»): conciliación de lo nuestro contra los Cargos del portal. Cada línea se
 *  calcula por su lado (no por diferencia) y «sin explicar» es lo que no cierra: si la cuenta está bien, da 0.
 *  nuestro − no cobradas + (ML − nuestro en las que difieren) + cobradas que no tenemos = Cargos por envíos del portal. */
function conciliar(nuestroUsd: number, nuestroN: number, pt: PortalCargos | null, facturaBs: number | null, fechaFactura: string | null,
                   tasa: number | null, exacta: boolean): Conciliacion | null {
  if (!pt || pt.cargos == null) return null
  const charges = pt.filas.filter(f => f.tipo === 'charge')
  const distintas = charges.filter(f => f.estado !== 'falta' && f.usdNuestro != null && f.monto != null)
    .map(f => ({ guia: f.guia, orden: f.orden, fecha: f.fecha, pesoNuestro: f.pesoNuestro ?? null, pesoML: f.pesoFinal,
                 nuestroUsd: f.usdNuestro as number, mlUsd: f.monto as number, dif: r2((f.monto as number) - (f.usdNuestro as number)) }))
    .filter(x => Math.abs(x.dif) >= 0.005)
  // Las que coinciden también restan su monto nuestro y suman el de ML (iguales): se incluyen en el neto vía suma completa.
  const matched = charges.filter(f => f.estado !== 'falta' && f.usdNuestro != null)
  const distintasUsd = matched.reduce((a, f) => a + ((f.monto ?? 0) - (f.usdNuestro as number)), 0)
  const faltan = charges.filter(f => f.estado === 'falta').map(f => ({ guia: f.guia, orden: f.orden, fecha: f.fecha, mlUsd: f.monto ?? 0 }))
  const faltanUsd = faltan.reduce((a, f) => a + f.mlUsd, 0)
  const noCobradasUsd = pt.noCobradas.reduce((a, g) => a + g.usd, 0)
  // Guías que solo aparecen en Cargos especiales (sobrepeso) y no en Cargos por envíos.
  const enCharge = new Set(charges.map(f => f.nuestraGuia).filter(Boolean))
  const vistas = new Set<string>()
  const enEspeciales = pt.filas.filter(f => f.tipo === 'overweight' && f.nuestraGuia && !enCharge.has(f.nuestraGuia))
    .filter(f => { if (vistas.has(f.nuestraGuia!)) return false; vistas.add(f.nuestraGuia!); return true })
    .map(f => ({ guia: f.nuestraGuia!, orden: f.orden, fecha: f.fecha, nuestroUsd: f.usdNuestro ?? 0, mlEspecialUsd: f.monto }))
  const enEspecialesUsd = enEspeciales.reduce((a, g) => a + g.nuestroUsd, 0)
  const portalDetalleUsd = charges.reduce((a, f) => a + (f.monto ?? 0), 0)
  const portalEnviosUsd = pt.cargos
  const sinExplicar = r2(portalDetalleUsd - (nuestroUsd - noCobradasUsd - enEspecialesUsd + distintasUsd + faltanUsd))
  const esperadoBs = tasa ? Math.round(portalEnviosUsd * tasa) : null
  return {
    nuestroUsd: r2(nuestroUsd), nuestroN,
    noCobradasUsd: r2(noCobradasUsd), noCobradasN: pt.noCobradas.length,
    distintasUsd: r2(distintasUsd), distintasN: distintas.length,
    faltanUsd: r2(faltanUsd), faltanN: faltan.length,
    enEspecialesUsd: r2(enEspecialesUsd), enEspecialesN: enEspeciales.length, enEspeciales,
    portalEnviosUsd: r2(portalEnviosUsd), portalDetalleUsd: r2(portalDetalleUsd),
    sinExplicar: Object.is(sinExplicar, -0) ? 0 : sinExplicar,
    especiales: r2(pt.especiales ?? 0), portalTotal: r2(pt.total ?? portalEnviosUsd + (pt.especiales ?? 0)),
    factura: facturaBs == null ? null : {
      bs: facturaBs, fecha: fechaFactura, tasaBcv: tasa, exacta, esperadoBs,
      difBs: esperadoBs == null ? null : Math.round(facturaBs - esperadoBs),
      tasaML: portalEnviosUsd > 0 ? Math.round((facturaBs / portalEnviosUsd) * 10000) / 10000 : null,
    },
    noCobradas: pt.noCobradas.map(g => ({ guia: g.guia, venta: g.venta, fecha: g.fecha, ventaFecha: null, metodo: null, usd: g.usd })),
    distintas, faltan,
    generado: new Date().toISOString(),
  }
}

/** Cobros de envíos del mes (cerrado): lo que ML debió cobrar por las guías de Despachos contra lo que facturó.
 *  Reutiliza Finanzas → Costos ML con el peso de la orden de ML (sin inventario). Consulta la facturación de ML
 *  (con caché de 6 h): por eso se pide a mano desde la pantalla, no en cada visita. */
export async function enviosNegocio(db: Pool, mes: string, enCurso = false) {
  // 04-12 (selector de meses): el mes en curso todavía no tiene factura (ML factura hacia el día 7 del siguiente): no se consulta.
  const d = await costosEnviosML(db, mes, !enCurso, { pesoDesdeML: true, conPagosME: true })
  const cob = await coberturaPagos(db, mes, enCurso)
  // 05-12: primer pago traído de cada conexión (para «empezaste a usar Pagos ME a mitad de mes»).
  const { rows: inicios } = await db.query(
    `SELECT l.conexion_id, to_char(MIN(p.creado_at), 'YYYY-MM') AS mes FROM me_pagos p
       JOIN (SELECT DISTINCT cuenta, conexion_id FROM me_latidos WHERE conexion_id IS NOT NULL AND cuenta IS NOT NULL) l ON l.cuenta = p.cuenta
      GROUP BY l.conexion_id`)
  const inicioCx = new Map<number, string>(inicios.map((r: { conexion_id: number; mes: string }) => [r.conexion_id, r.mes]))
  // Tasas BCV del mes (y unos días antes: un sábado o domingo usa la del último día con tasa) y del mes siguiente hasta el
  // 25, donde cae la factura (ML convierte con la tasa del día en que factura).
  const { rows: tasas } = await db.query(
    `SELECT DISTINCT ON (rate_date) to_char(rate_date, 'YYYY-MM-DD') AS dia, official_rate::float AS bcv,
            official_exacta::float AS exacta
     FROM venezuela_exchange_rates WHERE rate_date >= $1::date - 10 AND rate_date < ($1::date + INTERVAL '1 month' + INTERVAL '25 days')
     ORDER BY rate_date, id DESC`, [`${mes}-01`])
  const tasaDel = (dia: string): number | null => {
    let t: number | null = null
    for (const x of tasas) { if (x.dia <= dia) t = x.bcv; else break }
    return t
  }
  // 05-12 (mig 210): la BCV con decimales para la factura (la redondeada deja centavos sueltos: 896 en vez de 896,1225).
  const exactaDel = (dia: string): number | null => {
    let t: number | null = null
    for (const x of tasas) { if (x.dia <= dia) { if (x.exacta != null) t = x.exacta } else break }
    return t
  }
  const portal = await cargosPortal(db, mes)
  const { rows: cierresRows } = await db.query(
    `SELECT c.cuenta, c.datos, to_char(c.cerrado_at, 'YYYY-MM-DD HH24:MI') AS at, u.full_name AS por
     FROM me_cierres c LEFT JOIN users u ON u.id = c.cerrado_por
     WHERE c.periodo = $1 AND c.anulado_at IS NULL`, [mes])
  const cierres = new Map(cierresRows.map(r => [r.cuenta as string, { datos: r.datos as Conciliacion, cerradoAt: r.at as string, cerradoPor: (r.por as string | null) ?? null }]))
  const cuentas: EnviosCuenta[] = d.cuentas.filter(c => c.conexionId && (c.envios > 0 || c.facturado?.cargos.length)).map(c => {
    const env = c.facturado?.cargos.filter(x => x.tipo === 'envios').reduce((s, x) => s + x.bs, 0) ?? 0
    const leida = !!c.facturado && !c.facturado.error
    const hay = !!c.facturado?.cargos.some(x => x.tipo === 'envios')
    const fact = leida && hay ? env : null
    const fechaFactura = fact != null ? c.facturado!.cargos.find(x => x.tipo === 'envios')?.fecha ?? null : null
    const exacta = fechaFactura ? exactaDel(fechaFactura) : null
    const tasaFactura = exacta ?? (fechaFactura ? tasaDel(fechaFactura) : null)
    let bs = 0, sinTasa = 0
    if (tasaFactura) bs = c.usdEstimado * tasaFactura
    else for (const g of c.guias) {
      const t = tasaDel(g.dia) ?? d.bcv
      if (tasaDel(g.dia) == null) sinTasa++
      if (t) bs += g.usd * t
    }
    const calculadoBs = c.guias.length && (bs > 0) ? Math.round(bs) : null
    const tasaPromedio = tasaFactura ?? (calculadoBs && c.usdEstimado > 0 ? calculadoBs / c.usdEstimado : d.bcv)
    const tasaDe = (fecha: string) => tasaDel(fecha) ?? d.bcv
    const portalC = compararPortal(portal.get(c.conexionId), c.guias)
    return {
      cuenta: c.cuenta, envios: c.envios, calculadoUsd: c.usdEstimado, sinPeso: c.sinPeso,
      calculadoBs, tasaPromedio: tasaPromedio ? Math.round(tasaPromedio * 10000) / 10000 : null, sinTasa,
      columna: columna(c.envios),
      otros: (c.facturado?.cargos ?? []).filter(x => x.tipo === 'otro')
        .map(x => { const t = tasaDe(x.fecha); return { fecha: x.fecha, bs: x.bs, usd: t ? Math.round((x.bs / t) * 100) / 100 : null } }),
      ...(() => {
        const mps = (c.facturado?.cargos ?? []).filter(x => x.tipo === 'mi_pagina')
        const mp = mps.reduce((a, x) => a + x.bs, 0)
        const mpUsd = mps.reduce<number | null>((a, x) => { const t = tasaDe(x.fecha); return a == null || !t ? null : a + x.bs / t }, 0)
        return { miPaginaBs: mp, miPaginaUsd: mp && mpUsd != null ? Math.round(mpUsd * 100) / 100 : null }
      })(),
      tasaFactura: tasaFactura ?? null, fechaFactura, tasaExacta: exacta != null,
      cierre: cierres.get(c.cuenta) ?? null,
      guias: c.guias,
      facturadoBs: fact, facturadoUsd: fact != null && tasaPromedio ? Math.round((fact / tasaPromedio) * 100) / 100 : null,
      error: c.facturado?.error ?? null, sinFacturar: leida && !hay,
      empezoEnElMes: inicioCx.get(c.conexionId) === mes,
      ...((): Pick<EnviosCuenta, 'cobertura' | 'faltan'> => {
        const m = cob.get(c.conexionId)
        // Ningún día cubierto por Pagos ME = no trae pagos de esa cuenta en ese mes (Despachos solo no alcanza para validar).
        if (!m || ![...m.values()].some(Boolean)) return { cobertura: 'sin_pagos', faltan: [] }
        const conDespachos = new Set(c.guias.filter(g => !g.soloPagos).map(g => g.dia.split('-').reverse().slice(0, 2).join('/')))
        const f = diasSinCubrir(m, conDespachos)
        return f.length ? { cobertura: 'parcial', faltan: f } : { cobertura: 'ok', faltan: [] }
      })(),
      soloPagos: c.soloPagos ?? 0,
      portal: portalC,
      concilia: conciliar(c.usdEstimado, c.guias.length, portalC, fact, fechaFactura, tasaFactura, exacta != null),
      explica: (() => {
        if (!portalC || portalC.total == null) return null
        const m = cob.get(c.conexionId)
        const ddmm = (f: string) => f.split('-').reverse().slice(0, 2).join('/')
        const noCobradasUsd = portalC.noCobradas.reduce((a, g) => a + g.usd, 0)
        const faltan = portalC.filas.filter(f => f.tipo === 'charge' && f.estado === 'falta')
        const faltanUsd = faltan.reduce((a, f) => a + (f.monto ?? 0), 0)
        const especiales = portalC.especiales ?? 0
        const r2 = (v: number) => Math.round(v * 100) / 100
        return {
          noCobradasUsd: r2(noCobradasUsd), noCobradasN: portalC.noCobradas.length,
          sinPagosN: portalC.noCobradas.filter(g => !m?.get(ddmm(g.fecha))).length,
          especiales: r2(especiales), faltanUsd: r2(faltanUsd), faltanN: faltan.length,
          // Lo que queda: pesos o montos distintos en las guías que están en los dos lados.
          pesos: r2(portalC.total - c.usdEstimado + noCobradasUsd - especiales - faltanUsd),
        }
      })(),
    }
  })
  // 05-12: de las guías que ML no cobró, la fecha de la venta y el método de envío del portal (evidencia para el auditor).
  const ventasNC = [...new Set(cuentas.flatMap(c => c.concilia?.noCobradas.map(g => g.venta) ?? []).filter((v): v is string => !!v && /^\d{10,18}$/.test(v)))]
  if (ventasNC.length) {
    const { rows: ev } = await db.query(
      `SELECT v.venta,
              to_char(COALESCE((SELECT o.fecha FROM ml_ordenes o WHERE o.id = v.venta::bigint),
                               (SELECT min(o.fecha) FROM ml_ordenes o WHERE o.pack_id = v.venta::bigint)), 'YYYY-MM-DD') AS fecha,
              COALESCE((SELECT t.metodo FROM me_metodos t WHERE t.venta = v.venta),
                       (SELECT m.envio_metodo FROM me_pagos m WHERE m.venta = v.venta LIMIT 1)) AS metodo
       FROM unnest($1::text[]) AS v(venta)`, [ventasNC])
    const porVenta = new Map(ev.map(r => [r.venta as string, r]))
    for (const c of cuentas) for (const g of c.concilia?.noCobradas ?? []) {
      const r = g.venta ? porVenta.get(g.venta) : null
      if (r) { g.ventaFecha = r.fecha ?? null; g.metodo = r.metodo ?? null }
    }
  }
  // 04-12 (el dueño: «habrá quien no haya configurado Pagos ME o tenga tiempo sin traer»): de dónde salen los pesos, para avisar.
  const { rows: [p] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE peso_kg > 0)::int AS publicaciones, to_char(MAX(actualizado_at), 'YYYY-MM-DD') AS al,
            EXISTS (SELECT 1 FROM me_latidos) AS extension
     FROM me_productos`)
  const pesos = { publicaciones: Number(p.publicaciones), al: (p.al as string | null) ?? null, extension: !!p.extension }
  return { mes, enCurso, bcv: d.bcv, bcvFecha: d.bcvFecha, cuentas, pesos, tabla: d.tabla }
}

/** 04-12 (el dueño: «un selector de los meses disponibles, por año»): los meses (YYYY-MM, del más nuevo al más viejo) en que
 *  se subieron guías a Despachos o las trajo Pagos ME, en la hora del país (la conexión ya la trae). Son los únicos donde el reporte tiene algo. */
export async function mesesEnvios(db: Pool): Promise<string[]> {
  const { rows } = await db.query(
    `SELECT to_char(e.created_at, 'YYYY-MM') AS mes FROM despacho_etiquetas e WHERE e.guia IS NOT NULL AND e.guia <> ''
     UNION   -- 04-12: también los meses con guías que trajo Pagos ME
     SELECT to_char(p.fecha_orden, 'YYYY-MM') FROM me_pagos p WHERE p.envio_metodo = 'Envío Gratis' AND p.guia IS NOT NULL AND p.guia <> ''
     ORDER BY 1 DESC`)
  return rows.map(r => r.mes as string)
}

/** Reportes → «Ventas en ML» del Inventario Básico (03-12, el dueño: «un desglose general de ventas»). Todas las ventas
 *  de MercadoLibre no canceladas entre `desde` y `hasta` (fechas del país), con el resumen contra el período anterior
 *  del mismo largo, el desglose por cuenta y la lista paginada (`porPagina` por hoja). VE: montos en $ con el BCV del día
 *  (como el Inicio) y también en Bs; CO: en pesos. */
export const VENTAS_POR_PAGINA = 50
export interface VentaML { id: string; numero: string; fecha: string; cuenta: string; comprador: string | null; productos: string; unidades: number; monto: number; usd: number | null; moneda: string; foto: string | null }
export async function ventasML(db: Pool, desde: string, hasta: string, pagina: number, cuenta: string[] | null) {
  const largo = Math.round((Date.parse(hasta) - Date.parse(desde)) / 864e5) + 1
  const antesHasta = new Date(Date.parse(desde) - 864e5).toISOString().slice(0, 10)
  const antesDesde = new Date(Date.parse(desde) - largo * 864e5).toISOString().slice(0, 10)
  const P = [desde, hasta, antesDesde, antesHasta, cuenta]
  const CUENTA = `($5::text[] IS NULL OR k.nickname = ANY($5::text[]))`
  const [res, cuentas, lista] = await Promise.all([
    db.query(
      `SELECT COUNT(*) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)})::int AS ventas,
              COALESCE(SUM(${UNIDADES}) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0)::int AS unidades,
              COALESCE(SUM(m.total) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0)::float AS monto,
              SUM(${USD}) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)} AND m.moneda = 'VES')::float AS usd,
              COUNT(*) FILTER (WHERE ${ENTRE('m.fecha', 3, 4)})::int AS antes_ventas,
              SUM(${USD}) FILTER (WHERE ${ENTRE('m.fecha', 3, 4)} AND m.moneda = 'VES')::float AS antes_usd,
              COALESCE(SUM(m.total) FILTER (WHERE ${ENTRE('m.fecha', 3, 4)}), 0)::float AS antes_monto,
              MAX(m.moneda) AS moneda
       FROM ml_ordenes m JOIN ml_conexiones k ON k.id = m.conexion_id ${TASA}
       WHERE ${VALIDA} AND ${CUENTA} AND (${ENTRE('m.fecha', 1, 2)} OR ${ENTRE('m.fecha', 3, 4)})`, P),
    db.query(
      `SELECT k.nickname AS cuenta, COUNT(*)::int AS ventas, COALESCE(SUM(${UNIDADES}), 0)::int AS unidades,
              COALESCE(SUM(m.total), 0)::float AS monto, SUM(${USD}) FILTER (WHERE m.moneda = 'VES')::float AS usd
       FROM ml_ordenes m JOIN ml_conexiones k ON k.id = m.conexion_id ${TASA}
       WHERE ${VALIDA} AND ${ENTRE('m.fecha', 1, 2)}
       GROUP BY k.nickname ORDER BY ventas DESC, k.nickname`, [desde, hasta]),
    db.query(
      `SELECT m.id::text, COALESCE(m.pack_id, m.id)::text AS numero, to_char(m.fecha, 'YYYY-MM-DD"T"HH24:MI') AS fecha,
              k.nickname AS cuenta, m.comprador, m.productos, ${UNIDADES}::int AS unidades, m.total::float AS monto,
              CASE WHEN m.moneda = 'VES' THEN (${USD})::float END AS usd, m.moneda,
              (SELECT c.thumbnail FROM ml_catalogo c WHERE c.item_id = (SELECT i FROM unnest(m.items) i WHERE i NOT LIKE '%:%' LIMIT 1)
                 AND c.thumbnail IS NOT NULL LIMIT 1) AS foto
       FROM ml_ordenes m JOIN ml_conexiones k ON k.id = m.conexion_id ${TASA}
       WHERE ${VALIDA} AND ($3::text[] IS NULL OR k.nickname = ANY($3::text[])) AND ${ENTRE('m.fecha', 1, 2)}
       ORDER BY m.fecha DESC, m.id DESC LIMIT ${VENTAS_POR_PAGINA} OFFSET ${Math.max(0, pagina - 1) * VENTAS_POR_PAGINA}`,
      [desde, hasta, cuenta]),
  ])
  const r = res.rows[0]
  return {
    desde, hasta, antesDesde, antesHasta, pagina, porPagina: VENTAS_POR_PAGINA,
    paginas: Math.max(1, Math.ceil((r.ventas as number) / VENTAS_POR_PAGINA)),
    resumen: { ventas: r.ventas as number, unidades: r.unidades as number, monto: r.monto as number, usd: r.usd as number | null,
      moneda: (r.moneda as string | null) ?? null, antesVentas: r.antes_ventas as number, antesUsd: r.antes_usd as number | null, antesMonto: r.antes_monto as number },
    cuentas: cuentas.rows as { cuenta: string; ventas: number; unidades: number; monto: number; usd: number | null }[],
    ventas: lista.rows as VentaML[],
  }
}
