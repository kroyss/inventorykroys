// Un solo peso por producto (13-11-2026, el dueño, mig. 174). El peso que manda para el envío gratis es el del portal de
// MercadoEnvíos (me_productos, lo trae la extensión de Pagos ME una vez al día). Pasa al producto por sus vínculos:
// si TODAS sus publicaciones de 1 unidad con peso en el portal pesan igual → ese peso (origen 'ml', no se edita a mano).
// Si pesan distinto (pack sin marcar «trae N u.» o vínculo mal hecho) no se toca y MercadoEnvíos lo muestra para revisar.
// Sin dato del portal: el peso cargado a mano. Así Promociones, precios, margen y Costos ML usan el mismo número.
import type { Pool } from 'pg'
import { estadoTraida, ocupada } from '@/lib/meTraida'
import { sinEnteraVieja } from '@/lib/vinculoEntero'

// 04-12: las publicaciones que ya no vienen en la lista del portal (pausadas o terminadas) quedan con su último peso,
// marcadas 'no_activa'. Para el producto mandan las ACTIVAS (si el dueño cambia el peso en el portal, se refleja en la
// siguiente traída aunque una pausada tenga el viejo). Las no activas cuentan solo si el producto no tiene ninguna activa
// Y todavía no tiene peso: llenan lo que falta, nunca cambian un peso que ya está (puesto a mano o traído antes).
// 04-12 (extensión 1.4.2, el dueño: «quiero automático»): la extensión trae también las PAUSADAS con su peso
// (estado 'paused'). Cuentan igual que las no activas: inactiva = todo estado que no sea 'active'.
// 04-12 (el dueño): si las publicaciones de un producto pesan distinto NO se elige un peso solo (ni promedio ni el mayor):
// casi siempre es un kit o pack vinculado como 1 unidad (Kit 4 Tintas 544, Chip LED 4 und) y cualquier cuenta automática
// toma el peso equivocado. Se sugiere corregir el vínculo (MercadoEnvíos → «Pesos distintos en ML»).
export const PESOS_VINCULADOS = `
  SELECT product_id, MIN(peso_kg) AS mn, MAX(peso_kg) AS mx,
         array_agg(DISTINCT peso_kg::float ORDER BY peso_kg::float) AS todos
  FROM (SELECT pm.product_id, mp.peso_kg, COALESCE(mp.estado, 'active') <> 'active' AS inactiva,
               bool_and(COALESCE(mp.estado, 'active') <> 'active') OVER (PARTITION BY pm.product_id) AS todas_inactivas,
               pd.weight_kg IS NULL OR pd.weight_kg <= 0 AS sin_peso
        FROM product_ml_codes pm
        JOIN products pd ON pd.id = pm.product_id
        JOIN me_productos mp ON mp.publicacion = 'MLV' || split_part(pm.ml_code, ':', 1)
        WHERE pm.is_active AND pm.unidades = 1 AND mp.peso_kg > 0 AND ${sinEnteraVieja('pm')}) v
  WHERE NOT inactiva OR (todas_inactivas AND sin_peso)
  GROUP BY product_id`

/** Pasa a los productos el peso del portal (después de cada traída de pesos). Devuelve cuántos cambiaron. */
export async function sincronizarPesos(db: Pick<Pool, 'query'>): Promise<number> {
  const { rowCount } = await db.query(`
    WITH pesos AS (${PESOS_VINCULADOS})
    UPDATE products p SET weight_kg = x.mn, peso_origen = 'ml'
    FROM pesos x
    WHERE x.product_id = p.id AND x.mn = x.mx AND (p.weight_kg IS DISTINCT FROM x.mn OR p.peso_origen IS DISTINCT FROM 'ml')`)
  return rowCount ?? 0
}

/** Para un LEFT JOIN (alias pv): los pesos distintos del portal cuando NO coinciden (float[]); NULL si coinciden o no hay. */
export const SQL_PESOS_DISTINTOS = `CASE WHEN pv.mn <> pv.mx THEN pv.todos END`

/** 14-11 (el dueño): el peso es SOLO el del portal de MercadoEnvíos (nunca el que declara la publicación). Se pasa a los
 *  productos al crear, importar o vincular, al leer el catálogo y con «Traer pesos de ML»; con `pedirME` además se
 *  piden al programa de Pagos ME los que falten. Nunca rompe a quien la llama. Devuelve cuántos productos cambiaron. */
export async function pasarPesos(db: Pick<Pool, 'query'>, opc: { pedirME?: number } = {}): Promise<{ portal: number; pedido: boolean }> {
  const portal = await sincronizarPesos(db).catch(e => { console.error('[pesos portal]', e instanceof Error ? e.message : e); return 0 })
  const pedido = opc.pedirME === undefined ? false
    : await pedirPesosSiFaltan(db, opc.pedirME).catch(e => { console.error('[pesos pedir ME]', e instanceof Error ? e.message : e); return false })
  return { portal, pedido }
}

/** Pide al programa de Pagos ME una traída CON pesos del portal (14-11, el dueño: el peso real solo llega así) cuando
 *  hay publicaciones vinculadas que todavía no tienen peso del portal. Solo empresas de Venezuela con Pagos ME, sin
 *  repetir: no si ya hay una traída en curso ni si se pidió una con pesos en los últimos 30 min. Al llegar los pesos,
 *  el vigilante (api/pagos-me/vigilante/productos) los pasa a los productos. Devuelve true si la pidió. */
export async function pedirPesosSiFaltan(db: Pick<Pool, 'query'>, usuarioId: number): Promise<boolean> {
  const { rows: [r] } = await db.query(`
    SELECT e.country = 'VE' AND 'pagos_me' = ANY(e.modulos) AS con_me,
           EXISTS (SELECT 1 FROM product_ml_codes pm JOIN products p ON p.id = pm.product_id
                   WHERE pm.is_active AND p.is_active AND pm.unidades = 1
                     AND NOT EXISTS (SELECT 1 FROM me_productos mp
                                     WHERE mp.publicacion = 'MLV' || split_part(pm.ml_code, ':', 1) AND mp.peso_kg > 0)) AS faltan,
           EXISTS (SELECT 1 FROM me_pedidos WHERE pesos AND pedido_at > NOW() - INTERVAL '30 minutes') AS reciente
    FROM empresas e WHERE e.id = NULLIF(current_setting('app.empresa_id', true), '')::int`)
  if (!r?.con_me || !r.faltan || r.reciente) return false
  if (ocupada(await estadoTraida(db))) return false
  await db.query(`INSERT INTO me_pedidos (pedido_por, pesos) VALUES ($1, TRUE)`, [usuarioId])
  return true
}

/** 18-11 (el dueño: «faltan 129» por productos huérfanos o que no vende en ML): el producto (alias p) está vinculado a
 *  una publicación ACTIVA de ML (copia local ml_catalogo, al día cada hora, con cada venta y con cada cambio de stock).
 *  El peso solo importa ahí: decide el envío gratis y el costo de envío. */
export const SQL_EN_ML_ACTIVA = (p = 'p') => `EXISTS (SELECT 1 FROM product_ml_codes mpa
    JOIN ml_catalogo cpa ON substring(cpa.item_id FROM 4) = split_part(mpa.ml_code, ':', 1)
   WHERE mpa.product_id = ${p}.id AND mpa.is_active AND cpa.estado = 'active')`
