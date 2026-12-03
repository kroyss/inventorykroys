// FASE 1 del inventario (02-12, el dueño): el espacio Inventario se llena con lo que ya se sincroniza de MercadoLibre
// (ml_ordenes, ml_conexiones, ml_stock_alertas) y las guías de Despachos. SOLO LECTURA: no escribe nada.
// Lo usan el Inicio (chart-data, bloques) y Reportes (agotadas, cobros de envíos). En fase 2 vuelven las ventas registradas.
import type { Pool } from 'pg'
import { SQL_NO_PRACTICA_DEMO } from '@/lib/demo'
import { DIAS_VENDIDAS, SQL_VENDIDA } from '@/lib/alertasStock'
import { costosEnviosML } from '@/lib/costosEnviosML'
import type { RangoInicio } from '@/lib/rangoInicio'

const ENTRE = (col: string, a: number, b: number) => `${col} >= $${a}::date AND ${col} < $${b}::date + 1`
// En VE el monto de ML viene en Bs: a $ con la tasa oficial (BCV) del día de cada venta, como el Inicio (bloques).
const TASA = `LEFT JOIN LATERAL (SELECT r.official_rate::float AS bcv FROM venezuela_exchange_rates r
                WHERE m.moneda = 'VES' AND r.rate_date <= m.fecha::date ORDER BY r.rate_date DESC, r.created_at DESC LIMIT 1) t ON TRUE`
const USD = `(CASE WHEN m.moneda = 'VES' THEN m.total / NULLIF(t.bcv, 0) ELSE m.total END)`
const UNIDADES = `(SELECT COALESCE(SUM((d->>'cantidad')::int), 0) FROM jsonb_array_elements(COALESCE(m.detalle, '[]'::jsonb)) d)`
const VALIDA = `COALESCE(m.estado, '') <> 'cancelled' AND ${SQL_NO_PRACTICA_DEMO('m.id')}`
const NO_CONCRETADA = `(m.no_concretada_at IS NOT NULL OR m.cal_concretada IS FALSE)`

/** Fase 1 (02-12): las ventas de ML con las columnas que usan las consultas del Inicio sobre «sales s» (id, fechas,
 *  total en $, estado y unidades), para que el MISMO Inicio se llene sin ventas registradas. Sin costos (no hay). */
export const SQL_VENTAS_ML_COMO_SALES = `SELECT m.id, NULL::timestamptz AS processed_at, m.fecha AS created_at,
    ${USD} AS total_amount, 'PROCESADA'::text AS status, ${UNIDADES} AS unidades
  FROM ml_ordenes m ${TASA} WHERE ${VALIDA}`
/** Reemplaza en una consulta del Inicio la tabla de ventas y el detalle de costos por las ventas de ML. */
export function comoVentasML(sql: string) {
  return sql
    .replace(/FROM sales s\s+LEFT JOIN \([\s\S]*?\) si_cost ON si_cost\.sale_id = s\.id/g,
      `FROM (${SQL_VENTAS_ML_COMO_SALES}) s CROSS JOIN LATERAL (SELECT 0::numeric AS costo, 0::numeric AS mercancia,
         s.total_amount AS bruto, NULL::numeric AS estimado, s.unidades) si_cost`)
}

/** Fase 1: los 5 más vendidos por publicación (el «producto» es lo que se vende en ML), con la foto de la publicación
 *  si está en Stock. Misma forma que los más vendidos del Inicio. */
export async function topPublicaciones(db: Pool, r: RangoInicio, limite = 5) {
  const P = [r.desde, r.hasta, r.antesDesde, r.antesHasta]
  const { rows } = await db.query(
    `SELECT x.titulo AS nombre, x.unidades, x.monto, x.antes,
            (SELECT a.imagen FROM ml_stock_alertas a WHERE a.titulo = x.titulo AND a.imagen IS NOT NULL ORDER BY a.actualizado_at DESC LIMIT 1) AS foto
     FROM (SELECT d->>'titulo' AS titulo,
                  COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0)::int AS unidades,
                  0::float AS monto,
                  COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 3, 4)}), 0)::int AS antes
           FROM ml_ordenes m, jsonb_array_elements(COALESCE(m.detalle, '[]'::jsonb)) d
           WHERE ${VALIDA} AND (${ENTRE('m.fecha', 1, 2)} OR ${ENTRE('m.fecha', 3, 4)}) AND d->>'titulo' IS NOT NULL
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
export async function agotadasNegocio(db: Pool): Promise<Agotada[]> {
  const { rows } = await db.query(
    `SELECT a.titulo, a.variante, a.permalink, a.imagen,
            GREATEST(1, LEAST(${DIAS_VENDIDAS}, CEIL(EXTRACT(EPOCH FROM NOW() - a.agotada_desde) / 86400)))::int AS dias,
            (SELECT COUNT(*) FROM ml_ordenes o WHERE o.fecha > NOW() - INTERVAL '${DIAS_VENDIDAS} days' AND COALESCE(o.estado, '') <> 'cancelled'
               AND (CASE WHEN a.variante_id = 0 THEN a.item_id ELSE a.item_id || ':' || a.variante_id END) = ANY(o.items))::int AS ventas30
     FROM ml_stock_alertas a
     WHERE a.disponible <= 0 AND a.estado <> 'pausada' AND a.agotada_desde IS NOT NULL
       AND a.actualizado_at > NOW() - INTERVAL '1 day' AND ${SQL_VENDIDA}
     ORDER BY ventas30 DESC, a.agotada_desde LIMIT 50`)
  return rows.map(x => {
    const conStock = Math.max(1, DIAS_VENDIDAS - x.dias)
    const perdidas = Math.round((x.ventas30 / conStock) * x.dias)
    return { titulo: x.titulo, variante: x.variante, permalink: x.permalink, imagen: x.imagen, dias: x.dias, ventas30: x.ventas30, perdidas }
  }).sort((p, q) => q.perdidas - p.perdidas || q.ventas30 - p.ventas30).slice(0, 10)
}

export interface EnviosCuenta {
  cuenta: string; envios: number; calculadoUsd: number; sinPeso: number
  facturadoBs: number | null; facturadoUsd: number | null; error: string | null
  /** ML todavía no emitió los cargos de envíos de ese mes (sin cargos de envíos en la factura). */
  sinFacturar: boolean
}

/** Cobros de envíos del mes (cerrado): lo que ML debió cobrar por las guías de Despachos contra lo que facturó.
 *  Reutiliza Finanzas → Costos ML con el peso de la orden de ML (sin inventario). Consulta la facturación de ML
 *  (con caché de 6 h): por eso se pide a mano desde la pantalla, no en cada visita. */
export async function enviosNegocio(db: Pool, mes: string) {
  const d = await costosEnviosML(db, mes, true, { pesoDesdeML: true })
  const cuentas: EnviosCuenta[] = d.cuentas.filter(c => c.conexionId && (c.envios > 0 || c.facturado?.cargos.length)).map(c => {
    const env = c.facturado?.cargos.filter(x => x.tipo === 'envios').reduce((s, x) => s + x.bs, 0) ?? 0
    const leida = !!c.facturado && !c.facturado.error
    const hay = !!c.facturado?.cargos.some(x => x.tipo === 'envios')
    const fact = leida && hay ? env : null
    return {
      cuenta: c.cuenta, envios: c.envios, calculadoUsd: c.usdEstimado, sinPeso: c.sinPeso,
      facturadoBs: fact, facturadoUsd: fact != null && d.bcv ? Math.round((fact / d.bcv) * 100) / 100 : null,
      error: c.facturado?.error ?? null, sinFacturar: leida && !hay,
    }
  })
  return { mes, bcv: d.bcv, bcvFecha: d.bcvFecha, cuentas }
}
