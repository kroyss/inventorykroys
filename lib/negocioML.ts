// «Tu negocio» (02-12, el dueño: fase 1 del inventario para los de Automatizaciones). SOLO LECTURA sobre lo que ya se
// sincroniza de MercadoLibre (ml_ordenes, ml_conexiones, ml_stock_alertas) y las guías de Despachos. No escribe nada.
// Cuando la empresa pase al Inventario (fase 2), el Inicio muestra lo mismo con las ventas registradas.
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

export interface Cifras { ventas: number; unidades: number; monto: number; noConcretadas: number }
export interface ResumenNegocio {
  actual: Cifras; anterior: Cifras
  serie: { dia: number; actual: number | null; anterior: number | null }[]
  cuentas: { cuenta: string; ventas: number; monto: number; antes: number }[]
  top: { titulo: string; unidades: number; antes: number }[]
  historial: boolean
}

export async function resumenNegocio(db: Pool, r: RangoInicio): Promise<ResumenNegocio> {
  const P = [r.desde, r.hasta, r.antesDesde, r.antesHasta]
  const [cifras, serie, cuentas, top, hist] = await Promise.all([
    db.query(
      `SELECT p, COUNT(*) FILTER (WHERE ${VALIDA})::int AS ventas,
              COALESCE(SUM(${UNIDADES}) FILTER (WHERE ${VALIDA}), 0)::int AS unidades,
              COALESCE(SUM(${USD}) FILTER (WHERE ${VALIDA}), 0)::float AS monto,
              COUNT(*) FILTER (WHERE ${VALIDA} AND ${NO_CONCRETADA})::int AS no_concretadas
       FROM (SELECT m.*, CASE WHEN ${ENTRE('m.fecha', 1, 2)} THEN 'a' ELSE 'b' END AS p FROM ml_ordenes m
             WHERE ${ENTRE('m.fecha', 1, 2)} OR ${ENTRE('m.fecha', 3, 4)}) m ${TASA}
       GROUP BY p`, P),
    // Facturación por día (para el gráfico acumulado): el día 1 del período actual contra el día 1 del anterior.
    db.query(
      `SELECT CASE WHEN ${ENTRE('m.fecha', 1, 2)} THEN 'a' ELSE 'b' END AS p,
              (m.fecha::date - CASE WHEN ${ENTRE('m.fecha', 1, 2)} THEN $1::date ELSE $3::date END)::int AS dia,
              SUM(${USD})::float AS monto
       FROM ml_ordenes m ${TASA}
       WHERE ${VALIDA} AND (${ENTRE('m.fecha', 1, 2)} OR ${ENTRE('m.fecha', 3, 4)})
       GROUP BY 1, 2`, P),
    db.query(
      `SELECT k.nickname AS cuenta,
              COUNT(*) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)})::int AS ventas,
              COALESCE(SUM(${USD}) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0)::float AS monto,
              COUNT(*) FILTER (WHERE ${ENTRE('m.fecha', 3, 4)})::int AS antes
       FROM ml_ordenes m JOIN ml_conexiones k ON k.id = m.conexion_id ${TASA}
       WHERE ${VALIDA} AND (${ENTRE('m.fecha', 1, 2)} OR ${ENTRE('m.fecha', 3, 4)})
       GROUP BY k.nickname ORDER BY ventas DESC`, P),
    // Más vendidos por título de la publicación (sin inventario no hay «producto»: es lo que vende en ML).
    db.query(
      `SELECT d->>'titulo' AS titulo,
              COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0)::int AS unidades,
              COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 3, 4)}), 0)::int AS antes
       FROM ml_ordenes m, jsonb_array_elements(COALESCE(m.detalle, '[]'::jsonb)) d
       WHERE ${VALIDA} AND (${ENTRE('m.fecha', 1, 2)} OR ${ENTRE('m.fecha', 3, 4)}) AND d->>'titulo' IS NOT NULL
       GROUP BY 1 HAVING COALESCE(SUM((d->>'cantidad')::int) FILTER (WHERE ${ENTRE('m.fecha', 1, 2)}), 0) > 0
       ORDER BY unidades DESC, titulo LIMIT 10`, P),
    // ¿Las ventas guardadas llegan al inicio del período anterior? (si no, la comparación sale corta y se avisa).
    db.query(`SELECT MIN(fecha) <= $1::date AS alcanza FROM ml_ordenes`, [r.antesDesde]),
  ])
  const vacio: Cifras = { ventas: 0, unidades: 0, monto: 0, noConcretadas: 0 }
  const de = (p: 'a' | 'b'): Cifras => {
    const x = cifras.rows.find(f => f.p === p)
    return x ? { ventas: x.ventas, unidades: x.unidades, monto: x.monto, noConcretadas: x.no_concretadas } : vacio
  }
  // Serie acumulada: tantos días como el período actual (hasta hoy) y el anterior completo hasta el mismo largo.
  const dias = Math.round((Date.parse(r.hasta) - Date.parse(r.desde)) / 864e5) + 1
  const diasAntes = Math.round((Date.parse(r.antesHasta) - Date.parse(r.antesDesde)) / 864e5) + 1
  const largo = Math.max(dias, diasAntes)
  const a = new Array(largo).fill(0), b = new Array(largo).fill(0)
  for (const f of serie.rows) {
    if (f.dia < 0 || f.dia >= largo) continue
    if (f.p === 'a') a[f.dia] += f.monto; else b[f.dia] += f.monto
  }
  let sa = 0, sb = 0
  const puntos = a.map((_, i) => {
    sa += a[i]; sb += b[i]
    return { dia: i + 1, actual: i < dias ? Math.round(sa * 100) / 100 : null, anterior: i < diasAntes ? Math.round(sb * 100) / 100 : null }
  })
  return { actual: de('a'), anterior: de('b'), serie: puntos, cuentas: cuentas.rows, top: top.rows, historial: !!hist.rows[0]?.alcanza }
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
