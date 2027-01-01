import { NextRequest, NextResponse } from 'next/server'
import { sesionPublicaciones } from '@/lib/preguntasSesion'
import { apiError } from '@/lib/apiError'
import { whereFiltro } from '@/lib/publicacionesLista'
import { listaCodigos } from '@/lib/listaCodigos'
import { actualizarCatalogo } from '@/lib/catalogoML'
import { puede } from '@/lib/permisos'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import { avisosStock, itemsEnPromo, SQL_SIN_PESO, SQL_SIN_VINCULAR, SQL_PARA_ACTIVAR, SQL_INVENTARIO_PUB, SQL_PRODUCTOS_PUB, SQL_LLEGO_PUB, type AvisoStock } from '@/lib/avisosPublicaciones'
import { SQL_POCA_VENTA } from '@/lib/visitasML'
import { SQL_COPIA, SQL_COPIA_PENDIENTE } from '@/lib/duplicarML'
import { puedeDuplicar } from '@/lib/colaPermisos'
import { leerCuentaVista, soloCuenta } from '@/lib/cuentaVista'

const POR_PAGINA = 40

// GET /api/publicaciones?q=&cuenta=&estado=&pagina=&aviso= → las publicaciones de las cuentas conectadas (ml_catalogo).
// Fase 4 (18-11): cada fila trae sus avisos (stock, vincular, peso, promo; lib/avisosPublicaciones.ts) y arriba el
// conteo de cada uno para los filtros. Cada aviso solo si el usuario ve esa pantalla. &fresco=1 recalcula el stock.
// 20-11 (mig. 192): «visitas» = muchas visitas y pocas ventas en 30 días (lib/visitasML.ts); lo ve todo el que entra aquí.
// 24-11: «activar» = con inventario y pausada, en 0 o recién llegada (lib/avisosPublicaciones.ts; el aviso «Entró mercancía» lleva aquí).
// 01-01 (mig. 245): «copias» = recién duplicadas que faltan activar (lib/duplicarML.ts); solo con ese módulo.
const AVISOS = ['copias', 'activar', 'stock', 'vincular', 'peso', 'promo', 'visitas'] as const
type Aviso = typeof AVISOS[number]

export async function GET(req: NextRequest) {
  const s = await sesionPublicaciones()
  if ('error' in s) return s.error
  const p = req.nextUrl.searchParams
  const pagina = Math.max(1, Number(p.get('pagina')) || 1)
  const u = s.session.user
  const ve: Record<Aviso, boolean> = {
    copias: puedeDuplicar(u),
    activar: tieneModulo(u, 'inventario') && puede(u, 'ver_inventario'),
    stock: tieneModulo(u, 'inventario') && puede(u, 'ver_inventario'),
    // 02-12: en la fase 1 del inventario no hay productos: «Sin vincular» sería todo (Vincular llega con la fase 2).
    vincular: !inventarioFase1(u) && (puede(u, 'vincular_ml') || (puede(u, 'ver_productos') && puede(u, 'importar_ml'))),
    peso: u.country === 'VE' && tieneModulo(u, 'inventario') && puede(u, 'ver_productos'),
    promo: u.country === 'VE' && tieneModulo(u, 'promociones') && puede(u, 'promociones') && puede(u, 'ver_productos'),
    visitas: true,
  }
  const avisoPedido = AVISOS.find(a => a === p.get('aviso') && ve[a]) ?? null
  try {
    const [stock, promo] = await Promise.all([
      ve.stock ? avisosStock(s.db, u.empresaId, u.country, p.get('fresco') === '1').catch(() => new Map<string, AvisoStock>()) : Promise.resolve(new Map<string, AvisoStock>()),
      ve.promo ? itemsEnPromo(s.db).catch(() => new Map<string, string[]>()) : Promise.resolve(new Map<string, string[]>()),
    ])
    // 08-12 (mig. 216/217): con cuentas ocultas, solo las visibles (además del filtro de cuenta de la pantalla).
    const cv = await leerCuentaVista(s.db, u)
    const duplicar = puedeDuplicar(u)
    const w = whereFiltro({ q: p.get('q') ?? '', cuenta: Number(p.get('cuenta')) || null, cuentas: cv?.ids ?? null, estado: p.get('estado'),
      faltaEn: duplicar ? Number(p.get('falta')) || null : null })
    // Los arrays de ids (stock, promo) van como parámetro solo si se ven: cada $n debe usarse en la consulta.
    const args = [...w.args]
    const cond: Partial<Record<Aviso, string>> = {}
    if (ve.stock) { args.push([...stock.keys()]); cond.stock = `m.item_id = ANY($${args.length}::text[])` }
    if (ve.promo) { args.push([...promo.keys()]); cond.promo = `m.item_id = ANY($${args.length}::text[])` }
    if (ve.vincular) cond.vincular = SQL_SIN_VINCULAR
    if (ve.peso) cond.peso = SQL_SIN_PESO
    cond.visitas = SQL_POCA_VENTA
    if (ve.copias) cond.copias = SQL_COPIA_PENDIENTE
    if (ve.activar) cond.activar = SQL_PARA_ACTIVAR
    const extra = avisoPedido ? ` AND ${cond[avisoPedido]}` : ''
    // 18-11 (caída de la lista en prod): Postgres exige que cada parámetro enviado aparezca en la consulta. Los arrays de
    // stock/promo se mandan siempre que se ven, así que la lista también los nombra (como columnas), haya filtro o no.
    const cols = `${ve.vincular ? SQL_SIN_VINCULAR : 'FALSE'} AS sin_vincular, ${ve.peso ? SQL_SIN_PESO : 'FALSE'} AS sin_peso`
      + `, COALESCE(${SQL_POCA_VENTA}, FALSE) AS poca_venta`
      + (ve.copias ? `, ${SQL_COPIA} AS copia` : '')
      + (cond.stock ? `, ${cond.stock} AS _st` : '') + (cond.promo ? `, ${cond.promo} AS _pr` : '')
      // Con «Para activar», cada fila dice cuánto hay en el inventario y si llegó mercancía (solo ahí: cuesta).
      + (avisoPedido === 'activar' ? `, ${SQL_INVENTARIO_PUB} AS inventario, ${SQL_PRODUCTOS_PUB} AS n_productos, ${SQL_LLEGO_PUB} AS llego_at` : '')
    const conteos = AVISOS.filter(a => cond[a]).map(a => `, COUNT(*) FILTER (WHERE ${cond[a]})::int AS ${a}`).join('')
    // Con un aviso pedido, la lista se filtra; los conteos de los filtros siguen siendo de toda la búsqueda.
    const [{ rows }, { rows: [t] }, { rows: cuentas }] = await Promise.all([
      s.db.query(
        `SELECT m.item_id, m.titulo, m.precio::float AS precio, m.moneda, m.disponible, m.estado, m.thumbnail, m.permalink, m.sku,
                k.nickname AS cuenta, COALESCE(jsonb_array_length(m.variantes), 0) AS variantes, m.visitas_30d, m.ventas_30d,
                (SELECT MAX(c.creado_at) FROM ml_publicacion_cambios c WHERE c.item_id = m.item_id AND c.ok) AS editada_at, ${cols}
         ${w.sql}${extra} ORDER BY ${avisoPedido === 'activar' ? `(m.estado = 'paused' OR m.disponible <= 0) DESC, ` : ''}m.sin_movimiento, m.estado, m.titulo LIMIT ${POR_PAGINA} OFFSET ${(pagina - 1) * POR_PAGINA}`, args),
      s.db.query(`SELECT COUNT(*)::int AS todas, COUNT(*) FILTER (WHERE TRUE${extra})::int AS n${conteos} ${w.sql}`, args),
      s.db.query(`SELECT id, nickname FROM ml_conexiones WHERE estado = 'activa'${soloCuenta('id', cv)} ORDER BY nickname`),
    ])
    const filas = rows.map(({ _st, _pr, ...r }) => {
      void _st; void _pr
      const st = stock.get(r.item_id)
      return { ...r, stock: st ? { nivel: st.nivel, code: st.code, disponible: st.disponible, pubs: st.pubs } : null, promo: promo.get(r.item_id) ?? null }
    })
    const { n, todas, ...avisos } = t
    // 15-12: con una lista de números pegada, cuáles no aparecen (otra cuenta, cuenta oculta, filtro de estado o ya no existe).
    const pedidos = listaCodigos(p.get('q') ?? '')
    let noEncontrados: string[] = []
    if (pedidos) {
      const { rows: hay } = await s.db.query(`SELECT DISTINCT regexp_replace(m.item_id, '[^0-9]', '', 'g') AS n ${w.sql}`, w.args)
      const vistos = new Set(hay.map(h => h.n as string))
      noEncontrados = pedidos.filter(x => !vistos.has(x))
      if (noEncontrados.length) console.warn(`[publicaciones] ${noEncontrados.length}/${pedidos.length} códigos pegados no encontrados (empresa ${u.empresaId})`)
    }
    return NextResponse.json({ filas, total: n, todas, pedidos: pedidos ?? [], noEncontrados, porPagina: POR_PAGINA, cuentas, puedeDuplicar: duplicar && cuentas.length > 1, cuentaVista: cv, avisos, aviso: avisoPedido,
                               puedeIgualar: ve.stock && puede(u, 'reponer_stock') })
  } catch (err) {
    return apiError(err)
  }
}

// POST /api/publicaciones → relee YA de MercadoLibre el catálogo de todas las cuentas (08-11, el dueño: las recién
// publicadas no salían hasta la vuelta automática de cada 6 horas).
export async function POST() {
  const s = await sesionPublicaciones()
  if ('error' in s) return s.error
  try {
    const { rows } = await s.db.query(`SELECT id FROM ml_conexiones WHERE estado = 'activa'`)
    let n = 0
    for (const c of rows) n += (await actualizarCatalogo(s.db, c.id, true).catch(() => null)) ?? 0
    return NextResponse.json({ ok: true, leidas: n })
  } catch (err) {
    return apiError(err)
  }
}
