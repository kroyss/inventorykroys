// Reportes → Cobros de envíos ME (antes Finanzas → Costos ML, 07-11-2026; se mudó el 04-12): lo que MercadoLibre Venezuela cobra por los envíos gratis, por cuenta y por MES
// CALENDARIO, calculado desde las guías cargadas en Despachos, para compararlo con lo que ML factura.
//
// Regla de ML (tabla vigente oct-2026): a fin de mes cuentan los envíos de la cuenta y suman el costo unitario de cada
// uno según su PESO y la cantidad de envíos del mes (3–50 / 51–150 con 20% desc. / más de 150 con 50% desc.). Se cobra
// a tasa BCV en los primeros 7 días del mes siguiente como "Cargo Especial" (facturación ML, subtipo CS). Una guía
// generada se cobra aunque la venta se cancele → la diferencia con lo facturado suele ser de guías que no se subieron.
// "Mi página" (~$13) viene aparte como CESM. Solo cuentas VE.
import type { Pool } from 'pg'
import { mlFetch } from '@/lib/ml'
import { sqlPesoPublicacion } from '@/lib/promocionesSesion'

export interface TramoCosto { maxKg: number; c1: number; c2: number; c3: number }

export const CLAVE_TABLA = 'ml_envios_costos'
const CLAVE_CACHE = 'ml_facturacion_cache'

// Tabla publicada por ML Venezuela (vigente desde oct-2026). c1 = 3–50 envíos, c2 = 51–150, c3 = más de 150.
export const TABLA_COSTOS_DEFAULT: TramoCosto[] = [
  { maxKg: 0.5, c1: 1.30, c2: 1.04, c3: 0.65 },
  { maxKg: 1, c1: 1.33, c2: 1.06, c3: 0.66 },
  { maxKg: 1.5, c1: 1.35, c2: 1.08, c3: 0.68 },
  { maxKg: 2, c1: 1.38, c2: 1.10, c3: 0.69 },
  { maxKg: 4, c1: 1.40, c2: 1.12, c3: 0.70 },
  { maxKg: 6, c1: 1.43, c2: 1.14, c3: 0.71 },
  { maxKg: 8, c1: 1.45, c2: 1.16, c3: 0.73 },
  { maxKg: 10, c1: 1.48, c2: 1.18, c3: 0.74 },
  { maxKg: 20, c1: 1.50, c2: 1.20, c3: 0.75 },
  { maxKg: 30, c1: 3.90, c2: 3.12, c3: 1.95 },
  { maxKg: 40, c1: 9.05, c2: 7.24, c3: 4.52 },
  { maxKg: 50, c1: 9.64, c2: 7.72, c3: 4.82 },
  { maxKg: 60, c1: 15.48, c2: 12.39, c3: 7.74 },
  { maxKg: 70, c1: 15.51, c2: 12.41, c3: 7.75 },
  { maxKg: 80, c1: 19.78, c2: 15.82, c3: 9.89 },
  { maxKg: 100, c1: 30.45, c2: 24.36, c3: 15.22 },
]

export function leerTabla(raw: string | null | undefined): TramoCosto[] {
  if (!raw) return TABLA_COSTOS_DEFAULT
  try {
    const t = (JSON.parse(raw) as TramoCosto[])
      .map(x => ({ maxKg: Number(x.maxKg), c1: Number(x.c1), c2: Number(x.c2), c3: Number(x.c3) }))
      .filter(x => x.maxKg > 0 && [x.c1, x.c2, x.c3].every(v => v >= 0))
      .sort((a, b) => a.maxKg - b.maxKg)
    return t.length ? t : TABLA_COSTOS_DEFAULT
  } catch { return TABLA_COSTOS_DEFAULT }
}

/** Columna de la tabla según los envíos del mes de la cuenta (menos de 3: la tabla de ML no indica costo). */
export function columna(envios: number): 'c1' | 'c2' | 'c3' | null {
  return envios < 3 ? null : envios <= 50 ? 'c1' : envios <= 150 ? 'c2' : 'c3'
}

export function tramo(pesoKg: number, tabla: TramoCosto[]) {
  return tabla.find(t => pesoKg <= t.maxKg) ?? tabla[tabla.length - 1]
}

export interface GuiaCosto {
  guia: string; venta: string | null; fecha: string; carrier: string; productos: string | null
  peso: number | null; sinPeso: boolean; rango: string; usd: number; estimado: boolean
  /** 04-12 (`conPagosME`): la guía no se subió a Despachos, la trajo Pagos ME del portal. */
  soloPagos?: boolean
  /** 04-12: fecha de la ORDEN (YYYY-MM-DD, la que usa ML para la tasa BCV y el cierre del mes); sin orden, la de la guía. */
  dia: string
}
export interface CargoML { fecha: string; tipo: 'envios' | 'mi_pagina' | 'otro'; detalle: string; bs: number }
export interface CuentaCostos {
  conexionId: number; cuenta: string; envios: number; columna: string
  usd: number; usdEstimado: number; sinPeso: number; guias: GuiaCosto[]
  /** 04-12 (`conPagosME`): cuántas de esas guías no pasaron por Despachos (las trajo Pagos ME). */
  soloPagos?: number
  facturado: { cargos: CargoML[]; error?: string; consultado?: string } | null
}

const COL_TXT = { c1: '3 a 50 envíos', c2: '51 a 150 envíos (20% desc.)', c3: 'más de 150 envíos (50% desc.)' }
const finMes = (mes: string) => { const [y, m] = mes.split('-').map(Number); return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01` }

/** `pesoDesdeML` (02-12, «Tu negocio», sin inventario): la guía sin venta registrada toma el peso de la ORDEN de ML con el
 *  peso del portal de MercadoEnvíos (me_productos). Apagado (Finanzas → Costos ML de siempre) no cambia nada. */
/** `conPagosME` (04-12, el dueño): suma las guías de «Envío Gratis» que trajo Pagos ME del portal y no están en Despachos
 *  (ML cobra cada guía generada: en nov-2026 SolucionesMC tenía 11 así). Apagado (Finanzas → Costos ML) no cambia nada. */
export async function costosEnviosML(db: Pool, mes: string, conFactura: boolean, opciones: { pesoDesdeML?: boolean; conPagosME?: boolean } = {}) {
  const desde = `${mes}-01`, hasta = finMes(mes)
  const { rows: [cfg] } = await db.query(`SELECT value FROM app_settings WHERE key = $1`, [CLAVE_TABLA])
  const tabla = leerTabla(cfg?.value)
  const { rows: [tasa] } = await db.query(
    `SELECT official_rate::float AS bcv, to_char(rate_date, 'YYYY-MM-DD') AS fecha FROM venezuela_exchange_rates
     WHERE rate_date < $1::date ORDER BY rate_date DESC, id DESC LIMIT 1`, [hasta])

  // Una fila por guía (la primera vez que se subió), su cuenta ML (por la orden) y el peso del paquete (Σ cantidad × peso).
  // 12-11 (el dueño, comparado con MercadoEnvíos → Cargos especiales): ML cuenta cada envío en el mes en que se CERRÓ LA
  // ORDEN, no el día que se subió la guía (las órdenes del 31 se suben el 1 y van al mes anterior). Se buscan guías
  // subidas 20 días antes y después y se queda con las de órdenes del mes (sin orden conocida: la fecha de la guía).
  const { rows } = await db.query(`
    WITH g AS (
      SELECT DISTINCT ON (e.guia) e.guia, e.venta, e.sale_id, e.carrier, e.created_at,
             CASE WHEN e.venta ~ '^[0-9]{1,18}$' THEN e.venta::bigint END AS venta_num
      FROM despacho_etiquetas e JOIN despacho_lotes l ON l.id = e.lote_id
      WHERE e.guia IS NOT NULL AND e.guia <> '' AND e.created_at >= $1::date - 20 AND e.created_at < $2::date + 20
      ORDER BY e.guia, e.created_at),
    g2 AS (SELECT g.*, coalesce(g.sale_id, (SELECT s.id FROM sales s WHERE s.ml_order_number = g.venta LIMIT 1)) AS sid FROM g),
    -- 22-11 (rapidez, 6,3 s → 0,1 s): los cobros a destino se leen UNA vez (antes se recorrían los ~2.400 pagos por guía).
    -- 04-12 (mig. 209, extensión 1.4.3): también las ventas viejas cuyo método preguntó la extensión al portal.
    cd AS MATERIALIZED (SELECT guia, venta FROM me_pagos WHERE envio_metodo = 'Cobro a destino'
                        UNION ALL SELECT NULL, venta FROM me_metodos WHERE metodo = 'Cobro a destino')
    SELECT g.guia, g.venta, g.carrier, to_char(g.created_at, 'YYYY-MM-DD') AS fecha, o.conexion_id, g.sid,
           to_char(COALESCE(o.fecha, g.created_at), 'YYYY-MM-DD') AS dia
    FROM g2 g
    LEFT JOIN LATERAL (SELECT conexion_id, fecha FROM ml_ordenes o WHERE o.id = g.venta_num OR o.pack_id = g.venta_num ORDER BY fecha LIMIT 1) o ON true
    WHERE COALESCE(o.fecha, g.created_at) >= $1::date AND COALESCE(o.fecha, g.created_at) < $2::date
      -- «Cobro a destino» (lo paga el comprador al retirar): ML no se lo cobra al vendedor (Pagos ME lo sabe).
      AND NOT EXISTS (SELECT 1 FROM cd WHERE cd.guia = g.guia) AND NOT EXISTS (SELECT 1 FROM cd WHERE cd.venta = g.venta)
    ORDER BY g.created_at`, [desde, hasta])
  if (opciones.conPagosME) {
    // Por la fecha de la ORDEN (como cierra ML el mes). La misma guía o la misma venta ya subida a Despachos (en cualquier
    // mes: si allá cayó en otro, no se cuenta dos veces) no se repite.
    const { rows: extra } = await db.query(
      `SELECT DISTINCT ON (p.guia) p.guia, p.venta, COALESCE(p.carrier, '') AS carrier, to_char(p.fecha_orden, 'YYYY-MM-DD') AS fecha,
              to_char(p.fecha_orden, 'YYYY-MM-DD') AS dia,
              COALESCE(o.conexion_id, (SELECT l.conexion_id FROM me_latidos l WHERE l.cuenta = p.cuenta AND l.conexion_id IS NOT NULL LIMIT 1)) AS conexion_id,
              (SELECT s.id FROM sales s WHERE s.ml_order_number = p.venta LIMIT 1) AS sid, TRUE AS solo_pagos
       FROM me_pagos p
       LEFT JOIN LATERAL (SELECT conexion_id FROM ml_ordenes o
                          WHERE o.id = CASE WHEN p.venta ~ '^[0-9]{1,18}$' THEN p.venta::bigint END
                             OR o.pack_id = CASE WHEN p.venta ~ '^[0-9]{1,18}$' THEN p.venta::bigint END
                          ORDER BY o.fecha LIMIT 1) o ON true
       WHERE p.envio_metodo = 'Envío Gratis' AND p.guia IS NOT NULL AND p.guia <> ''
         AND p.fecha_orden >= $1::date AND p.fecha_orden < $2::date
         -- 04-12 (rapidez, 4,3 s → 25 ms en SolucionesMC): NOT IN con las guías y ventas leídas UNA vez (hashed). El NOT EXISTS
         -- con «guía OR venta» recorría todas las etiquetas por cada pago (no hay índice por guía y el plan esperaba 1 pago).
         AND p.guia NOT IN (SELECT e.guia FROM despacho_etiquetas e WHERE e.guia IS NOT NULL)
         AND (p.venta IS NULL OR p.venta NOT IN (SELECT e.venta FROM despacho_etiquetas e WHERE e.venta IS NOT NULL))
       ORDER BY p.guia, p.fecha_orden`, [desde, hasta])
    rows.push(...extra)
  }
  // El peso del paquete (Σ cantidad × peso) en una consulta aparte: unida arriba, Postgres la recalculaba por cada guía.
  const sids = [...new Set(rows.map(r => r.sid).filter((x): x is number => x != null))]
  const { rows: pesos } = sids.length ? await db.query(
    `SELECT si.sale_id, sum(si.quantity * pr.weight_kg)::float AS peso, bool_or(pr.weight_kg IS NULL OR pr.weight_kg <= 0) AS sin_peso,
            string_agg(si.quantity || '× ' || pr.name, ' · ') AS productos
     FROM sale_items si JOIN products pr ON pr.id = si.product_id
     WHERE si.sale_id = ANY($1::int[]) GROUP BY si.sale_id`, [sids]) : { rows: [] }
  const pesoDe = new Map(pesos.map(p => [p.sale_id as number, p]))
  for (const r of rows) {
    const p = r.sid != null ? pesoDe.get(r.sid) : undefined
    r.peso = p?.peso ?? null; r.sin_peso = p?.sin_peso ?? true; r.productos = p?.productos ?? null
  }
  if (opciones.pesoDesdeML) {
    // Por orden (o paquete): una sola publicación → peso × unidades; varias → suma de sus pesos (aproximado).
    // Si a alguna publicación le falta el peso (del portal y del producto vinculado), la guía queda «sin peso» (se estima con el promedio).
    // 04-12 (el dueño): también las ventas registradas cuyo producto no tiene peso: toman el de su publicación.
    const nums = [...new Set(rows.filter(r => (r.sid == null || r.sin_peso) && r.venta && /^[0-9]{1,18}$/.test(r.venta)).map(r => r.venta as string))]
    const { rows: pm } = nums.length ? await db.query(
      `WITH v AS (SELECT unnest($1::text[]) AS venta),
       o AS (SELECT v.venta, (SELECT array_agg(x) FROM unnest(o.items) x WHERE x NOT LIKE '%:%') AS base,
                    (SELECT COALESCE(SUM((d->>'cantidad')::int), 1) FROM jsonb_array_elements(o.detalle) d) AS unidades,
                    o.detalle
             FROM v JOIN ml_ordenes o ON o.id = v.venta::bigint OR o.pack_id = v.venta::bigint)
       -- 04-12 (el dueño): el peso del portal o, si no está, el del producto vinculado (Inventario), igual que Promociones.
       SELECT o.venta,
              SUM(CASE WHEN cardinality(o.base) = 1 THEN ${sqlPesoPublicacion('o.base[1]')} * o.unidades
                       ELSE (SELECT SUM(${sqlPesoPublicacion('b')}) FROM unnest(o.base) b) END)::float AS peso,
              bool_or(o.base IS NULL OR EXISTS (SELECT 1 FROM unnest(o.base) b WHERE ${sqlPesoPublicacion('b')} IS NULL)) AS sin_peso,
              string_agg((SELECT string_agg((d->>'cantidad') || '× ' || (d->>'titulo'), ' · ') FROM jsonb_array_elements(o.detalle) d), ' · ') AS productos
       FROM o GROUP BY o.venta`, [nums]) : { rows: [] }
    const deML = new Map(pm.map(x => [x.venta as string, x]))
    for (const r of rows) {
      if (r.sid != null && !r.sin_peso) continue
      const x = deML.get(r.venta)
      if (!x) continue
      if (r.sid != null && (x.sin_peso || !(x.peso > 0))) continue   // la publicación tampoco tiene: queda como estaba
      r.peso = x.peso ?? null; r.sin_peso = !!x.sin_peso || !(x.peso > 0); r.productos = r.productos ?? x.productos ?? null
    }
  }

  const { rows: conexiones } = await db.query(
    `SELECT id, nickname FROM ml_conexiones WHERE site_id = 'MLV' AND estado = 'activa' ORDER BY id`)
  const nombre = new Map<number, string>(conexiones.map(c => [c.id, c.nickname]))

  const porCuenta = new Map<number, typeof rows>()
  for (const r of rows) { const k = r.conexion_id ?? 0; porCuenta.set(k, [...(porCuenta.get(k) ?? []), r]) }

  const cuentas: CuentaCostos[] = []
  for (const [conexionId, gs] of porCuenta) {
    const col = columna(gs.length)
    const conPeso = gs.filter(g => !g.sin_peso && g.peso > 0)
    const guias: GuiaCosto[] = gs.map(g => {
      const ok = !g.sin_peso && g.peso > 0
      const t = ok ? tramo(g.peso, tabla) : null
      const prev = t ? tabla[tabla.indexOf(t) - 1] : null
      return {
        guia: g.guia, venta: g.venta, fecha: g.fecha, dia: g.dia, carrier: g.carrier, productos: g.productos,
        peso: ok ? Math.round(g.peso * 1000) / 1000 : null, sinPeso: !ok,
        rango: t ? `${prev ? prev.maxKg : 0}–${t.maxKg} kg` : 'Sin peso',
        usd: t && col ? t[col] : 0, estimado: !ok, ...(g.solo_pagos ? { soloPagos: true } : {}),
      }
    })
    const usd = guias.reduce((s, g) => s + g.usd, 0)
    const prom = conPeso.length ? usd / conPeso.length : (col ? tabla[0][col] : 0)
    for (const g of guias) if (g.estimado) g.usd = Math.round(prom * 100) / 100
    cuentas.push({
      conexionId, cuenta: nombre.get(conexionId) ?? (conexionId ? `Cuenta ${conexionId}` : 'Sin cuenta identificada'),
      envios: gs.length, columna: col ? COL_TXT[col] : 'menos de 3 envíos (la tabla de ML no indica costo)',
      usd: Math.round(usd * 100) / 100,
      usdEstimado: Math.round(guias.reduce((s, g) => s + g.usd, 0) * 100) / 100,
      sinPeso: gs.length - conPeso.length, guias, facturado: null,
      ...(opciones.conPagosME ? { soloPagos: gs.filter(g => g.solo_pagos).length } : {}),
    })
  }
  // Cuentas sin guías en el mes igual aparecen (para ver su factura).
  for (const c of conexiones) if (!porCuenta.has(c.id))
    cuentas.push({ conexionId: c.id, cuenta: c.nickname, envios: 0, columna: '—', usd: 0, usdEstimado: 0, sinPeso: 0, guias: [], facturado: null })

  if (conFactura) for (const c of cuentas) if (c.conexionId) c.facturado = await facturaML(db, c.conexionId, hasta)

  return { mes, tabla, bcv: tasa?.bcv ?? null, bcvFecha: tasa?.fecha ?? null, cuentas: cuentas.sort((a, b) => b.envios - a.envios) }
}

// ── Lo que ML facturó: cargos especiales (envíos y otros) y Mi página, del período que arranca el mes siguiente ──
// La API de facturación permite 5 consultas por minuto: se guarda en app_settings y se vuelve a pedir a lo sumo cada
// 6 horas mientras el período pueda cambiar (los meses viejos quedan fijos).
type Cache = Record<string, { at: string; cargos: CargoML[] }>

async function facturaML(db: Pool, conexionId: number, periodo: string): Promise<{ cargos: CargoML[]; error?: string; consultado?: string }> {
  const k = `${conexionId}:${periodo}`
  const { rows: [c] } = await db.query(`SELECT value FROM app_settings WHERE key = $1`, [CLAVE_CACHE])
  let cache: Cache = {}
  try { cache = JSON.parse(c?.value ?? '{}') } catch { /* vacía */ }
  const guardado = cache[k]
  const viejo = Date.now() - new Date(periodo).getTime() > 40 * 86_400_000 // el período ya cerró hace rato
  if (guardado && (viejo || Date.now() - new Date(guardado.at).getTime() < 6 * 3_600_000)) return { cargos: guardado.cargos, consultado: guardado.at }

  try {
    type Det = { charge_info: { creation_date_time: string; transaction_detail: string; detail_amount: number; detail_sub_type: string } }
    const pedir = (sub: string) => mlFetch<{ results: Det[] }>(db, conexionId,
      `/billing/integration/periods/key/${periodo}/group/ML/details?document_type=BILL&limit=50&detail_sub_types=${sub}`)
    const [cs, cesm] = [await pedir('CS'), await pedir('CESM')]
    const especiales = cs.results.map(x => x.charge_info)
    // El cobro de envíos es el cargo especial más grande de los primeros 7 días; los demás quedan como "otro".
    const enPlazo = especiales.filter(x => Number(x.creation_date_time.slice(8, 10)) <= 7)
    const mayor = enPlazo.reduce<typeof especiales[number] | null>((m, x) => !m || x.detail_amount > m.detail_amount ? x : m, null)
    const cargos: CargoML[] = [
      ...especiales.map(x => ({ fecha: x.creation_date_time.slice(0, 10), tipo: (x === mayor ? 'envios' : 'otro') as CargoML['tipo'], detalle: x.transaction_detail, bs: x.detail_amount })),
      ...cesm.results.map(x => ({ fecha: x.charge_info.creation_date_time.slice(0, 10), tipo: 'mi_pagina' as const, detalle: x.charge_info.transaction_detail, bs: x.charge_info.detail_amount })),
    ]
    const at = new Date().toISOString()
    cache[k] = { at, cargos }
    await db.query(
      `INSERT INTO app_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [CLAVE_CACHE, JSON.stringify(cache)])
    return { cargos, consultado: at }
  } catch (e) {
    if (guardado) return { cargos: guardado.cargos, consultado: guardado.at }
    const m = (e as Error).message
    return { cargos: [], error: /429/.test(m) ? 'MercadoLibre pide esperar un minuto para volver a consultar la facturación' : m }
  }
}
