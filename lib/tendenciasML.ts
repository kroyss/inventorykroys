// Tops y Tendencias por producto desde las ventas de MercadoLibre (03-12-2026, el dueño: «top de unidades y de monto,
// editable» y «qué va subiendo o bajando respecto a meses pasados, para comprar, como los pro»). Para todos (Básico y
// Completo), en Reportes. SOLO LECTURA.
// - Producto = NÚMERO de publicación (MLV/MCO) + variante (03-12, el dueño: el título puede cambiar, hasta por sugerencia de ML;
//   el número no). Cada venta guarda en `items` los números en el mismo orden que sus productos en `detalle` (más «MLV:variante»
//   detrás de los que tienen variante), así que el k-ésimo número sin «:» es el del k-ésimo producto: vale también para las
//   ventas viejas, sin tocar nada guardado. Se muestra el título de HOY de la publicación (o el último vendido).
// - El monto de una venta con varios productos se reparte por unidades (ML da un solo total por venta). VE: $ con el BCV
//   del día de cada venta (como el Inicio) y Bs; CO: pesos.
// - Rapidez: una sola pasada por las ventas del período + el de comparación; foto y stock de hoy se buscan al final,
//   solo para los productos que se muestran.
import type { Pool } from 'pg'
import { ENTRE, TASA, USD, UNIDADES, VALIDA } from '@/lib/negocioML'
import { MIN_TENDENCIA, type BaseTendencia, type ListaTendencia } from '@/lib/tendenciasConst'
export { BASES, TOPS, MIN_TENDENCIA, type BaseTendencia, type ListaTendencia } from '@/lib/tendenciasConst'

export interface ProductoML {
  item: string | null; cuenta: string | null; titulo: string; variante: string | null; foto: string | null; stock: number | null
  unidades: number; monto: number; usd: number | null; antes: number; antesMonto: number; antesUsd: number | null
}

const LINEAS = `
  lineas AS (
    SELECT (ARRAY(SELECT i FROM unnest(m.items) i WHERE i NOT LIKE '%:%'))[l.k] AS item,
           l.v->>'titulo' AS titulo, NULLIF(l.v->>'variante', '') AS variante, (l.v->>'cantidad')::int AS q, m.fecha, k.nickname AS cuenta,
           (${ENTRE('m.fecha', 1, 2)}) AS ahora,
           m.total * (l.v->>'cantidad')::numeric / NULLIF(${UNIDADES}, 0) AS monto,
           ${USD} * (l.v->>'cantidad')::numeric / NULLIF(${UNIDADES}, 0) AS usd, m.moneda
    FROM ml_ordenes m JOIN ml_conexiones k ON k.id = m.conexion_id ${TASA}
    CROSS JOIN LATERAL jsonb_array_elements(COALESCE(m.detalle, '[]'::jsonb)) WITH ORDINALITY l(v, k)
    WHERE ${VALIDA} AND ($5::text[] IS NULL OR k.nickname = ANY($5::text[]))
      AND ((${ENTRE('m.fecha', 1, 2)}) OR (${ENTRE('m.fecha', 3, 4)})) AND l.v->>'titulo' IS NOT NULL)`
/** Agrupar por publicación + variante (si una venta vieja no trae el número, por título). */
const CLAVE = `COALESCE(item, 'T:' || titulo), variante`
const DATOS = `MAX(item) AS item, (array_agg(titulo ORDER BY fecha DESC))[1] AS titulo, variante, MAX(cuenta) AS cuenta`

/** Foto (la de la variante si la hay), título de hoy y stock de hoy en ML de cada publicación (activa o pausada).
 *  Rapidez (03-12, medido con SolucionesMC): se trae UNA vez lo del catálogo de esas publicaciones (cat, por la clave
 *  primaria) en vez de buscar por cada fila. Va pegado al cierre del último CTE. */
const CON_FOTO = (tabla: string) => `,
  cat AS MATERIALIZED (
    SELECT item_id, titulo, thumbnail, variantes, disponible, estado IN ('active', 'paused') AS vigente FROM ml_catalogo
    WHERE item_id IN (SELECT item FROM ${tabla} WHERE item IS NOT NULL))
  SELECT x.*, COALESCE(c.titulo, x.titulo) AS titulo_hoy,
         COALESCE((SELECT v->>'foto' FROM jsonb_array_elements(c.variantes) v WHERE v->>'nombre' = x.variante LIMIT 1), c.thumbnail) AS foto,
         CASE WHEN NOT c.vigente THEN NULL WHEN x.variante IS NULL OR jsonb_array_length(COALESCE(c.variantes, '[]'::jsonb)) = 0 THEN c.disponible
              ELSE (SELECT (v->>'disponible')::int FROM jsonb_array_elements(c.variantes) v WHERE v->>'nombre' = x.variante LIMIT 1) END AS stock
  FROM ${tabla} x LEFT JOIN cat c ON c.item_id = x.item`

const fila = (r: Record<string, unknown>): ProductoML => ({
  item: (r.item as string | null) ?? null, cuenta: (r.cuenta as string | null) ?? null, titulo: (r.titulo_hoy ?? r.titulo) as string, variante: (r.variante as string | null) ?? null, foto: (r.foto as string | null) ?? null,
  stock: r.stock == null ? null : Number(r.stock), unidades: Number(r.unidades), monto: Number(r.monto), usd: r.usd == null ? null : Number(r.usd),
  antes: Number(r.antes), antesMonto: Number(r.antes_monto), antesUsd: r.antes_usd == null ? null : Number(r.antes_usd),
})
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10)

/** Top N por unidades y por monto entre `desde` y `hasta`, con lo del período anterior del mismo largo. */
export async function topsML(db: Pool, desde: string, hasta: string, cuenta: string[] | null, n: number) {
  const largo = Math.round((Date.parse(hasta) - Date.parse(desde)) / 864e5) + 1
  const antesHasta = new Date(Date.parse(desde) - 864e5).toISOString().slice(0, 10)
  const antesDesde = new Date(Date.parse(desde) - largo * 864e5).toISOString().slice(0, 10)
  const { rows } = await db.query(`
    WITH ${LINEAS},
    prod AS (
      SELECT ${DATOS},
             COALESCE(SUM(q) FILTER (WHERE ahora), 0)::int AS unidades, COALESCE(SUM(monto) FILTER (WHERE ahora), 0)::float AS monto,
             SUM(usd) FILTER (WHERE ahora AND moneda = 'VES')::float AS usd,
             COALESCE(SUM(q) FILTER (WHERE NOT ahora), 0)::float AS antes, COALESCE(SUM(monto) FILTER (WHERE NOT ahora), 0)::float AS antes_monto,
             SUM(usd) FILTER (WHERE NOT ahora AND moneda = 'VES')::float AS antes_usd,
             -- VE: ventas en Bs sin tasa BCV guardada para ese día (no suman en $; se avisa en pantalla).
             COUNT(*) FILTER (WHERE ahora AND moneda = 'VES' AND usd IS NULL)::int AS sin_tasa,
             bool_or(moneda = 'VES') AS ves
      FROM lineas GROUP BY ${CLAVE}),
    prod2 AS (SELECT *, CASE WHEN ves THEN usd ELSE monto END AS orden_monto, SUM(sin_tasa) OVER ()::int AS sin_tasa_total FROM prod),
    elegidos AS (
      (SELECT 'u'::text AS lista, * FROM prod2 WHERE unidades > 0 ORDER BY unidades DESC, orden_monto DESC NULLS LAST LIMIT $6)
      UNION ALL
      (SELECT 'm'::text AS lista, * FROM prod2 WHERE unidades > 0 AND orden_monto IS NOT NULL ORDER BY orden_monto DESC, unidades DESC LIMIT $6))
    ${CON_FOTO('elegidos')}`, [desde, hasta, antesDesde, antesHasta, cuenta, n])
  return {
    desde, hasta, antesDesde, antesHasta, n,
    sinTasa: rows.length ? Number(rows[0].sin_tasa_total) : 0,
    unidades: rows.filter(r => r.lista === 'u').map(fila),
    monto: rows.filter(r => r.lista === 'm').map(fila),
  }
}


/** Tendencias de un mes (YYYY-MM) contra la base elegida. Si es el mes en curso, la base se lleva al mismo ritmo
 *  (días corridos ÷ días del mes) para comparar parejo. Cuatro listas de hasta N productos y cuántos hay en cada una. */
export async function tendenciasML(db: Pool, mes: string, base: BaseTendencia, cuenta: string[] | null, n: number, hoy: string) {
  const [y, m] = mes.split('-').map(Number)
  const desde = iso(y, m, 1), finMes = iso(y, m + 1, 0)
  const enCurso = hoy >= desde && hoy <= finMes
  const hasta = enCurso ? hoy : finMes
  const diasMes = Number(finMes.slice(8, 10)), corridos = Number(hasta.slice(8, 10))
  const [bDesde, bHasta, meses] = base === 'prom3' ? [iso(y, m - 3, 1), iso(y, m, 0), 3]
    : base === 'anio' ? [iso(y - 1, m, 1), iso(y - 1, m + 1, 0), 1] : [iso(y, m - 1, 1), iso(y, m, 0), 1]
  const factor = (enCurso ? corridos / diasMes : 1) / meses   // la base llevada al largo del período elegido
  const sql = `
    WITH ${LINEAS},
    prod AS (
      SELECT ${DATOS},
             COALESCE(SUM(q) FILTER (WHERE ahora), 0)::int AS unidades, COALESCE(SUM(monto) FILTER (WHERE ahora), 0)::float AS monto,
             SUM(usd) FILTER (WHERE ahora AND moneda = 'VES')::float AS usd,
             ROUND(COALESCE(SUM(q) FILTER (WHERE NOT ahora), 0) * $6::numeric, 1)::float AS antes,
             (COALESCE(SUM(monto) FILTER (WHERE NOT ahora), 0) * $6::numeric)::float AS antes_monto,
             (SUM(usd) FILTER (WHERE NOT ahora AND moneda = 'VES') * $6::numeric)::float AS antes_usd
      FROM lineas GROUP BY ${CLAVE}),
    cl AS (
      SELECT CASE WHEN antes = 0 THEN 'nuevas' WHEN unidades = 0 THEN 'dejaron' WHEN unidades > antes THEN 'suben'
                  WHEN unidades < antes THEN 'bajan' END AS lista, *, unidades - antes AS dif
      FROM prod WHERE GREATEST(unidades, antes) >= $7),
    cl2 AS (SELECT *, COUNT(*) OVER (PARTITION BY lista)::int AS total_lista FROM cl)`
  const [{ rows }, { rows: cs }] = await Promise.all([db.query(`${sql},
    elegidos AS (
      (SELECT * FROM cl2 WHERE lista = 'suben'   ORDER BY dif DESC, unidades DESC LIMIT $8) UNION ALL
      (SELECT * FROM cl2 WHERE lista = 'bajan'   ORDER BY dif ASC, antes DESC LIMIT $8) UNION ALL
      (SELECT * FROM cl2 WHERE lista = 'nuevas'  ORDER BY unidades DESC LIMIT $8) UNION ALL
      (SELECT * FROM cl2 WHERE lista = 'dejaron' ORDER BY antes DESC LIMIT $8))
    ${CON_FOTO('elegidos')}`, [desde, hasta, bDesde, bHasta, cuenta, factor, MIN_TENDENCIA, n]),
    db.query(`SELECT nickname FROM ml_conexiones ORDER BY nickname`)])
  const listas: Record<ListaTendencia, ProductoML[]> = { suben: [], bajan: [], nuevas: [], dejaron: [] }
  for (const r of rows) listas[r.lista as ListaTendencia]?.push(fila(r))
  const totales: Record<ListaTendencia, number> = { suben: 0, bajan: 0, nuevas: 0, dejaron: 0 }
  for (const r of rows) totales[r.lista as ListaTendencia] = Number(r.total_lista)
  return { mes, desde, hasta, enCurso, corridos, diasMes, base, bDesde, bHasta, n, minimo: MIN_TENDENCIA, listas, totales,
    cuentas: cs.map(c => c.nickname as string) }
}
