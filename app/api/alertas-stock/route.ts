import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { leerInventarioAlDia } from '@/lib/inventarioAlDia'
import { filasStockML, type FilaStockML, type PubStockML } from '@/lib/stockConML'
import { apiError } from '@/lib/apiError'
import { sesionStock } from '@/lib/preguntasSesion'
import { SQL_LLEGO_AT, SQL_LLEGO_REF, SQL_VENDIDA, sqlCaliente, sqlLlegada, umbralStock } from '@/lib/alertasStock'
import { puede } from '@/lib/permisos'
import { tieneModulo } from '@/lib/modulos'
import { leerCuentaVista, soloCuenta } from '@/lib/cuentaVista'

// GET /api/alertas-stock?vista=agotadas|bajas → publicaciones (y variantes) de ML vendidas en los
// últimos 30 días que están agotadas o por agotarse (menos del límite). `caliente`: de los últimos 7 días y
// sin quitar (lo único que cuentan los contadores y el aviso); el resto va a "En el olvido".
// PUT { umbral } (admin) → el límite de "por agotarse" de la empresa.
const FRESCA = `a.actualizado_at > NOW() - INTERVAL '1 day' AND a.estado <> 'pausada' AND ${SQL_VENDIDA}`
// Pausadas a mano (migración 101): todas las que el sistema ve pausadas con stock, vendidas o no. "En la lista"
// = sin quitar con "Quitar de la lista" después de pausarse; al reactivarla en ML sale sola.
// 26-10: también las que ML pausó al quedar en 0 cuando el inventario SÍ tiene (publicación sin variantes vinculada
// a un producto con stock): tienes en el depósito y la publicación está apagada sin avisar. Desde = cuando se agotó.
const SQL_INVENTARIO = `(SELECT MAX(i.quantity)::int FROM product_ml_codes m
    JOIN products p ON p.id = m.product_id AND p.is_active JOIN inventory i ON i.product_id = p.id
   WHERE m.is_active AND split_part(m.ml_code, ':', 1) = substring(a.item_id FROM 4))`
const PAUSADA = `a.actualizado_at > NOW() - INTERVAL '1 day' AND (a.estado = 'pausada'
  OR (a.estado = 'paused' AND a.disponible <= 0 AND a.variante_id = 0 AND ${SQL_INVENTARIO} > 0))`
// 28-10: lo que hay en el inventario para CADA fila (Agotadas, Por agotarse y Pausadas), solo en empresas con el
// módulo inventario (sin él la columna ni se calcula). La variante busca su vínculo propio ("item:variante") y, si no
// tiene, el de la publicación; combos ("trae N u."): alcanza para inventario ÷ N publicaciones.
// 17-11: publicación compartida por varios productos (modelos) → la SUMA de lo que hay de cada uno (antes el mayor).
const VINCULO_VARIANTE = `EXISTS (SELECT 1 FROM product_ml_codes v WHERE v.is_active
            AND v.ml_code = substring(a.item_id FROM 4) || ':' || a.variante_id)`
const CODIGO_FILA = `CASE WHEN a.variante_id <> 0 AND ${VINCULO_VARIANTE}
     THEN substring(a.item_id FROM 4) || ':' || a.variante_id ELSE substring(a.item_id FROM 4) END`
const SQL_INVENTARIO_FILA = `(SELECT SUM(FLOOR(GREATEST(i.quantity, 0) / GREATEST(COALESCE(m.unidades, 1), 1)))::int FROM product_ml_codes m
    JOIN products p ON p.id = m.product_id AND p.is_active JOIN inventory i ON i.product_id = p.id
   WHERE m.is_active AND m.ml_code = ${CODIGO_FILA})`
// 18-11 (el dueño: «sugerido 57» en la variante Gris de una publicación vinculada ENTERA a la bolsa Blanca): la variante
// sin vínculo propio en una publicación vinculada entera NO es ese producto → no se muestra su inventario ni se sugiere.
const SQL_ENTERA_VARIANTES = `(a.variante_id <> 0 AND NOT ${VINCULO_VARIANTE} AND EXISTS (SELECT 1 FROM product_ml_codes w
    WHERE w.is_active AND w.ml_code = substring(a.item_id FROM 4)))`
// 18-11: en cuántas publicaciones (o variantes) está el producto: con más de una, «sugerido» solo sale del reparto.
const SQL_N_PUBS = `(SELECT COUNT(DISTINCT m2.ml_code)::int FROM product_ml_codes m2
   WHERE m2.is_active AND m2.product_id IN (SELECT m.product_id FROM product_ml_codes m WHERE m.is_active AND m.ml_code = ${CODIGO_FILA}))`
const PAUSADA_EN_LISTA = `(a.descartada_at IS NULL OR a.descartada_at < COALESCE(a.pausada_desde, a.agotada_desde))`

export async function GET(req: NextRequest) {
  const s = await sesionStock()
  if ('error' in s) return s.error
  const vista = new URL(req.url).searchParams.get('vista') ?? 'agotadas'
  try {
    const umbral = await umbralStock(s.db)
    // 08-12 (mig. 216): «Qué cuentas ver» (ojos, mig. 217) → la lista y los contadores solo de esa (lib/cuentaVista.ts).
    const cv = await leerCuentaVista(s.db, s.session.user)
    const conInventario = tieneModulo(s.session.user, 'inventario')
    // 24-11: «Llegó mercancía» (con Inventario): en 0 o pausadas cuyo producto recibió mercancía; van en un desplegable
    // cerrado arriba y NO suman a los contadores (el dueño: «que no le quite importancia a la lista del día a día»).
    const llegada = conInventario && vista !== 'bajas' ? sqlLlegada(vista === 'pausadas' ? 'pausadas' : 'agotadas') : 'FALSE'
    const base = vista === 'pausadas' ? PAUSADA
      : vista === 'bajas' ? `${FRESCA} AND a.disponible > 0 AND a.disponible < $1` : `${FRESCA} AND a.disponible <= 0`
    const filtro = `((${base}) OR ${llegada})`
    // Sin Inventario `llegada` es la constante FALSE y Postgres no acepta una constante en ORDER BY (24-11: la pantalla fallaba).
    const conLlegada = llegada !== 'FALSE'
    const orden = vista === 'pausadas' ? 'COALESCE(a.pausada_desde, a.agotada_desde) DESC' : vista === 'bajas' ? 'a.disponible, a.bajo_desde' : 'a.agotada_desde DESC'
    const caliente = vista === 'pausadas' ? PAUSADA_EN_LISTA : vista === 'bajas' ? sqlCaliente('a.bajo_desde') : sqlCaliente('a.agotada_desde')
    const [{ rows }, { rows: [n] }, { rows: [rev] }, alDia] = await Promise.all([
      s.db.query(
        `SELECT a.item_id, a.variante_id::text, a.titulo, a.variante, a.disponible, a.estado, a.permalink, a.imagen,
                a.agotada_desde, a.bajo_desde, a.ultima_agotada_at, a.pausada_desde, a.sub_status, a.en_full, c.nickname AS cuenta,
                ${caliente} AS caliente, a.descartada_at, ${llegada} AS llegada${conInventario ? `, ${SQL_LLEGO_AT} AS llego_at, ${SQL_LLEGO_REF} AS llego_ref` : ''}${conInventario ? `, ${SQL_INVENTARIO_FILA} AS inventario, ${SQL_ENTERA_VARIANTES} AS entera_variantes, ${SQL_N_PUBS} AS n_pubs` : ''}
         FROM ml_stock_alertas a JOIN ml_conexiones c ON c.id = a.conexion_id
         WHERE ${filtro} AND ($1::int IS NOT NULL)${soloCuenta('a.conexion_id', cv)} ORDER BY ${conLlegada ? `${llegada} DESC, ` : ''}${caliente} DESC, ${orden}, a.titulo LIMIT 500`, [umbral]),
      s.db.query(
        `SELECT COUNT(*) FILTER (WHERE (${FRESCA} AND a.disponible <= 0 AND ${sqlCaliente('a.agotada_desde')}))::int AS agotadas,
                COUNT(*) FILTER (WHERE ${FRESCA} AND a.disponible > 0 AND a.disponible < $1 AND ${sqlCaliente('a.bajo_desde')})::int AS bajas,
                COUNT(*) FILTER (WHERE (${PAUSADA} AND ${PAUSADA_EN_LISTA}))::int AS pausadas
         FROM ml_stock_alertas a WHERE TRUE${soloCuenta('a.conexion_id', cv)}`, [umbral]),
      s.db.query(`SELECT MIN(stock_alertas_at) AS desde, MAX(stock_alertas_at) AS hasta, COUNT(*)::int AS cuentas
                  FROM ml_conexiones WHERE estado = 'activa'${soloCuenta('id', cv)}`),
      conInventario ? leerInventarioAlDia(s.db) : Promise.resolve(false),
    ])
    for (const r of rows) if (r.entera_variantes) r.inventario = null   // ese número es de OTRO producto (ver arriba)
    // 17-11 (el dueño: «las dos pantallas chocan»): con el inventario al día, cada fila trae lo que sugiere Stock en ML
    // (el mismo reparto entre cuentas): «usar» pone eso y no todo el inventario, y la que está en 0 a propósito lo dice.
    if (alDia && rows.length) {
      const pubs = new Map<string, { f: FilaStockML; p: PubStockML }>()
      for (const f of await filasStockML(s.db, s.session.user.country)) for (const p of f.pubs) {
        const k = `${p.item_id}:${p.variante_id ?? ''}`
        if (!pubs.has(k)) pubs.set(k, { f, p })
      }
      for (const r of rows) {
        if (r.entera_variantes) continue
        const x = pubs.get(`${r.item_id}:${r.variante_id === '0' ? '' : r.variante_id}`) ?? pubs.get(`${r.item_id}:`)
        if (!x) continue
        r.sugerido = x.p.objetivo
        // 18-11: envío gratis por cantidad (lo calcula Stock en ML con el peso y el precio de hoy, con la promo si tiene).
        r.envio_cantidad = x.p.envio_cantidad
        if (x.p.objetivo === 0 && x.f.disponible > 0) {
          const otras = x.f.pubs.filter(q => q !== x.p && (q.objetivo ?? q.ml_disponible ?? 0) > 0)
            .map(q => `${q.cuenta}${q.variante ? ` ${q.variante}` : ''} ${q.objetivo ?? q.ml_disponible}`)
          r.en_otras = otras.length ? otras.join(', ') : null
        }
      }
    }
    return NextResponse.json({ filas: rows, cuentaVista: cv, contadores: n, umbral, revision: rev, esAdmin: puede(s.session.user, 'automatizaciones_config'), puedeStock: puede(s.session.user, 'reponer_stock'), conInventario, alDia,
      // 20-11: «Vincular por color» en panel (mismo permiso que /api/vincular-ml).
      puedeVincular: conInventario && (puede(s.session.user, 'vincular_ml') || (puede(s.session.user, 'ver_productos') && puede(s.session.user, 'importar_ml'))) })
  } catch (err) {
    return apiError(err)
  }
}

export async function PUT(req: NextRequest) {
  const s = await sesionStock('automatizaciones_config')
  if ('error' in s) return s.error
  try {
    const { umbral } = z.object({ umbral: z.number().int().min(1).max(100) }).parse(await req.json())
    await s.db.query(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ('stock_alerta_umbral', $1, NOW())
       ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`, [String(umbral)])
    return NextResponse.json({ ok: true })
  } catch (err) {
    if (err instanceof z.ZodError) return NextResponse.json({ error: 'El límite va de 1 a 100' }, { status: 400 })
    return apiError(err)
  }
}
