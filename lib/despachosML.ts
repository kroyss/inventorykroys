// [CO] DESPACHOS ML (21-12-2026, el dueño, mig. 231): etiquetas Flex y drop-off de MercadoLibre Colombia con el
// producto INTERNO, la cantidad y la nota impresos, 4 por hoja, en tandas (se bajan varias veces al día).
//
// En Colombia el envío vive dentro de ML (probado 21-12 en solo lectura con VENTAS KROYS / VENTAS VAPERK):
//   - /orders/{id} trae shipping.id; /shipments/{id} (x-format-new) trae logistic.type: self_service = Flex,
//     fulfillment = Full (lo despacha ML), drop_off / xd_drop_off = drop-off;
//   - /shipment_labels?shipment_ids=X&response_type=pdf da la etiqueta (A4 apaisada, recuadro arriba a la izquierda).
//     Bajarla la marca «impresa» en ML, igual que desde el panel de ML.
// Venezuela NO pasa por aquí: todo filtra cuentas que no son MLV y las rutas exigen empresa de Colombia. Despachos VE
// (lib/despachos.ts, despacho_lotes, el servicio ZOOM/TEALCA) no se toca; del servicio de etiquetas se usa /armar-ml.
import path from 'path'
import { mkdir, writeFile } from 'fs/promises'
import type { Pool } from 'pg'
import { ML_API, mlFetch, tokenVigente, ErrorML } from '@/lib/ml'

/** Tipos de logística que despacha el vendedor y que salen en esta pantalla. */
export const TIPOS_DESPACHO = ['self_service', 'drop_off', 'xd_drop_off'] as const
export const NOMBRE_TIPO: Record<string, string> = {
  self_service: 'Flex', drop_off: 'Drop-off', xd_drop_off: 'Drop-off', fulfillment: 'Full', cross_docking: 'Colecta',
}
const DIAS = 10              // ventas de los últimos N días
const MAX_NUEVAS = 40        // envíos nuevos que se leen de ML por pasada (el resto en la siguiente)
const REFRESCO_MIN = 3       // no se relee un envío pendiente más seguido que esto
const ETIQUETAS_URL = process.env.ETIQUETAS_URL ?? 'http://inventory_etiquetas:8000'
const DIR = path.join(process.env.UPLOAD_DIR ?? './uploads', 'despachos-ml')

interface ItemOrden { item: { id: string; title: string; variation_id?: number | null
  variation_attributes?: { name?: string; value_name?: string | null }[] }; quantity: number }
interface Orden { id: number; pack_id: number | null; date_created: string; status: string
  shipping?: { id?: number | null } | null; order_items: ItemOrden[] }
interface Envio { id: number; status?: string; substatus?: string | null; logistic?: { type?: string } }
export interface LineaML { item: string; variacion: number | null; titulo: string; variante: string | null; cantidad: number }

const lineas = (o: Orden): LineaML[] => o.order_items.map(i => ({
  item: i.item.id, variacion: i.item.variation_id ?? null, titulo: i.item.title, cantidad: i.quantity,
  variante: (i.item.variation_attributes ?? []).filter(a => a.value_name).map(a => `${a.name}: ${a.value_name}`).join(' · ') || null,
}))

async function enGrupos<T>(xs: T[], n: number, f: (x: T) => Promise<void>) {
  for (let i = 0; i < xs.length; i += n) await Promise.all(xs.slice(i, i + n).map(f))
}

/** Lee de ML los envíos de las ventas recientes que todavía no conoce y relee los pendientes (para ver si ya se
 *  despacharon o se cancelaron). Devuelve los errores (cuenta y motivo): nada falla en silencio. */
export async function sincronizar(db: Pool): Promise<string[]> {
  const errores: string[] = []
  const { rows: nuevas } = await db.query(
    `SELECT o.id::text AS id, o.conexion_id, x.nickname
     FROM ml_ordenes o JOIN ml_conexiones x ON x.id = o.conexion_id
     WHERE x.site_id IS NOT NULL AND x.site_id <> 'MLV' AND x.estado = 'activa'
       AND o.fecha > NOW() - make_interval(days => $1) AND COALESCE(o.estado, '') <> 'cancelled'
       AND NOT EXISTS (SELECT 1 FROM despachos_ml_envios e
                       WHERE o.id = ANY(e.ordenes) OR e.venta = COALESCE(o.pack_id, o.id)::text)
     ORDER BY o.fecha DESC LIMIT $2`, [DIAS, MAX_NUEVAS])
  await enGrupos(nuevas, 4, async n => {
    try {
      const o = await mlFetch<Orden>(db, n.conexion_id, `/orders/${n.id}`)
      const venta = String(o.pack_id ?? o.id)
      const sid = o.shipping?.id
      if (!sid) {
        // Sin envío de ML (acordado con el comprador): se anota para no volver a preguntar. id negativo = sin envío.
        await db.query(
          `INSERT INTO despachos_ml_envios (shipment_id, conexion_id, orden_id, venta, tipo, fecha_venta, ordenes, productos)
           VALUES ($1,$2,$3,$4,'sin_envio',$5,$6,$7) ON CONFLICT DO NOTHING`,
          [-o.id, n.conexion_id, o.id, venta, o.date_created, [o.id], JSON.stringify(lineas(o))])
        return
      }
      const s = await mlFetch<Envio>(db, n.conexion_id, `/shipments/${sid}`, { headers: { 'x-format-new': 'true' } })
      // Un carrito: varias órdenes, un solo envío. Cada orden suma sus productos una sola vez.
      await db.query(
        `INSERT INTO despachos_ml_envios (shipment_id, conexion_id, orden_id, venta, tipo, estado, subestado, fecha_venta, ordenes, productos)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (empresa_id, shipment_id) DO UPDATE SET
           tipo = EXCLUDED.tipo, estado = EXCLUDED.estado, subestado = EXCLUDED.subestado, leido_at = NOW(),
           ordenes   = CASE WHEN $3 = ANY(despachos_ml_envios.ordenes) THEN despachos_ml_envios.ordenes ELSE despachos_ml_envios.ordenes || $3::bigint END,
           productos = CASE WHEN $3 = ANY(despachos_ml_envios.ordenes) THEN despachos_ml_envios.productos ELSE despachos_ml_envios.productos || EXCLUDED.productos END`,
        [sid, n.conexion_id, o.id, venta, s.logistic?.type ?? null, s.status ?? null, s.substatus ?? null,
         o.date_created, [o.id], JSON.stringify(lineas(o))])
    } catch (e) {
      errores.push(`${n.nickname}: venta ${n.id} — ${e instanceof Error ? e.message : String(e)}`)
    }
  })
  // Pendientes por despachar: se releen (cancelada en ML, ya despachada, impresa desde el panel de ML…).
  const { rows: pend } = await db.query(
    `SELECT e.shipment_id::text AS id, e.conexion_id, x.nickname FROM despachos_ml_envios e
     JOIN ml_conexiones x ON x.id = e.conexion_id
     WHERE e.tipo = ANY($1) AND e.estado IN ('pending', 'handling', 'ready_to_ship')
       AND e.leido_at < NOW() - make_interval(mins => $2) AND x.estado = 'activa'`,
    [TIPOS_DESPACHO, REFRESCO_MIN])
  await enGrupos(pend, 4, async p => {
    try {
      const s = await mlFetch<Envio>(db, p.conexion_id, `/shipments/${p.id}`, { headers: { 'x-format-new': 'true' } })
      await db.query(`UPDATE despachos_ml_envios SET estado = $2, subestado = $3, leido_at = NOW() WHERE shipment_id = $1`,
        [p.id, s.status ?? null, s.substatus ?? null])
    } catch (e) {
      errores.push(`${p.nickname}: envío ${p.id} — ${e instanceof Error ? e.message : String(e)}`)
    }
  })
  if (errores.length) console.error('[despachos ml] sincronizar', errores.slice(0, 5))
  return errores
}

// ── Productos internos de cada línea (como Nuevas ventas: variante → publicación; kits y «trae N u.») ─────────
export interface ProductoEtiqueta { nombre: string; cantidad: number; vinculado: boolean }

export async function productosDe(db: Pool, filas: LineaML[][]): Promise<ProductoEtiqueta[][]> {
  const sin = (id: string) => id.replace(/^[A-Z]{3}/, '')
  const pubs = [...new Set(filas.flat().map(l => sin(l.item)))]
  const { rows } = pubs.length ? await db.query(
    `SELECT m.ml_code, split_part(m.ml_code, ':', 1) AS pub, p.name, COALESCE(m.unidades, 1)::int AS unidades, COALESCE(m.kit, FALSE) AS kit
     FROM product_ml_codes m JOIN products p ON p.id = m.product_id
     WHERE m.is_active AND p.is_active AND split_part(m.ml_code, ':', 1) = ANY($1::text[])`, [pubs]) : { rows: [] }
  return filas.map(ls => ls.flatMap((l): ProductoEtiqueta[] => {
    const pub = sin(l.item)
    const exactas = l.variacion ? rows.filter(r => r.ml_code === `${pub}:${l.variacion}`) : []
    const dePub = rows.filter(r => r.ml_code === pub)
    const otras = rows.filter(r => r.pub === pub && String(r.ml_code).includes(':'))
    const base = exactas.length ? exactas : (dePub.length && !otras.length ? dePub : [])
    if (base.length >= 2 && base.every(r => r.kit)) {
      return base.map(r => ({ nombre: r.name as string, cantidad: l.cantidad * (r.unidades as number), vinculado: true }))
    }
    if (base.length === 1) return [{ nombre: base[0].name as string, cantidad: l.cantidad * (base[0].unidades as number), vinculado: true }]
    return [{ nombre: l.variante ? `${l.titulo} (${l.variante})` : l.titulo, cantidad: l.cantidad, vinculado: false }]
  }))
}

// 21-12 (el dueño): la etiqueta lleva lo que compró el comprador en ML (con el producto interno si está vinculado). Si la
// venta ya está registrada en Ventas con otras cantidades, se AVISA (caso real: se registraron 2 y en ML era 1): así
// se corrige el registro (Corregir pedido) antes de que el inventario quede mal.
interface FilaProductos { venta: string; ordenes: string[]; productos: LineaML[] }
export interface ProductosEnvio { productos: ProductoEtiqueta[]; difiereML: string | null }

export async function productosEnvios(db: Pool, filas: FilaProductos[]): Promise<ProductosEnvio[]> {
  const deML = await productosDe(db, filas.map(f => f.productos))
  const numeros = [...new Set(filas.flatMap(f => [f.venta, ...f.ordenes]))]
  const { rows } = numeros.length ? await db.query(
    `SELECT s.ml_order_number AS numero, SUM(si.quantity)::int AS unidades
     FROM sales s JOIN sale_items si ON si.sale_id = s.id
     WHERE s.ml_order_number = ANY($1::text[]) GROUP BY s.ml_order_number`, [numeros]) : { rows: [] }
  return filas.map((f, i) => {
    const nums = new Set([f.venta, ...f.ordenes])
    const reg = rows.filter(r => nums.has(r.numero))
    if (!reg.length) return { productos: deML[i], difiereML: null }
    const tVentas = reg.reduce((a, r) => a + (r.unidades as number), 0)
    const tML = deML[i].reduce((a, p) => a + p.cantidad, 0)
    return { productos: deML[i], difiereML: tVentas !== tML
      ? `En Ventas registraste ${tVentas} u. y en MercadoLibre son ${tML} u. La etiqueta lleva lo de MercadoLibre: si Ventas está mal, corrígela con «Corregir pedido».`
      : null }
  })
}

// ── Lista de la pantalla ──────────────────────────────────────────────────────────────────────────────────────
export interface FilaDespacho {
  shipment: string; venta: string; cuenta: string; tipo: string; nombreTipo: string
  estado: string | null; subestado: string | null; fecha: string; comprador: string | null
  productos: ProductoEtiqueta[]; nota: string | null
  impresa: string | null; tanda: number | null; registrada: boolean
  difiereML: string | null
}

export async function listar(db: Pool) {
  const { rows } = await db.query(
    `SELECT e.shipment_id::text AS shipment, e.venta, x.nickname AS cuenta, e.tipo, e.estado, e.subestado,
            e.fecha_venta AS fecha, e.productos, e.ordenes::text[] AS ordenes, e.impresa_at, e.tanda_id,
            (SELECT COALESCE(o.comprador_nombre, o.comprador) FROM ml_ordenes o WHERE o.id = e.orden_id) AS comprador,
            COALESCE(NULLIF(c.notas, ''), (SELECT NULLIF(o.notas, '') FROM ml_ordenes o WHERE o.id = e.orden_id)) AS nota,
            s.id IS NOT NULL AS registrada
     FROM despachos_ml_envios e
     JOIN ml_conexiones x ON x.id = e.conexion_id
     LEFT JOIN ml_conversaciones c ON c.pack_id = e.venta::bigint
     LEFT JOIN LATERAL (SELECT s.id FROM sales s WHERE s.ml_order_number = e.venta
                        OR s.ml_order_number = ANY(SELECT unnest(e.ordenes)::text) LIMIT 1) s ON TRUE
     WHERE e.tipo = ANY($1)
       AND (e.estado IN ('pending', 'handling', 'ready_to_ship')
            OR (e.impresa_at > NOW() - INTERVAL '3 days' AND e.estado = 'cancelled'))
     ORDER BY e.fecha_venta`, [TIPOS_DESPACHO])
  const prods = await productosEnvios(db, rows as FilaProductos[])
  const filas: FilaDespacho[] = rows.map((r, i) => ({
    shipment: r.shipment, venta: r.venta, cuenta: r.cuenta, tipo: r.tipo, nombreTipo: NOMBRE_TIPO[r.tipo] ?? r.tipo,
    estado: r.estado, subestado: r.subestado, fecha: r.fecha, comprador: r.comprador ?? null,
    productos: prods[i].productos, difiereML: prods[i].difiereML,
    nota: r.nota ?? null, impresa: r.impresa_at, tanda: r.tanda_id, registrada: !!r.registrada,
  }))
  const { rows: tandas } = await db.query(
    `SELECT t.id, t.cantidad, t.created_at, COALESCE(NULLIF(u.full_name, ''), u.username) AS por
     FROM despachos_ml_tandas t LEFT JOIN users u ON u.id = t.creada_por
     ORDER BY t.created_at DESC LIMIT 20`)
  return { filas, tandas }
}

// ── Bajar etiquetas: una tanda ────────────────────────────────────────────────────────────────────────────────
async function etiquetaPdf(db: Pool, conexionId: number, shipment: string): Promise<Buffer> {
  for (let intento = 0; intento < 2; intento++) {
    const token = await tokenVigente(db, conexionId, intento > 0)
    const r = await fetch(`${ML_API}/shipment_labels?shipment_ids=${encodeURIComponent(shipment)}&response_type=pdf`,
      { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
    if (r.status === 401 && intento === 0) continue
    const b = Buffer.from(await r.arrayBuffer())
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('pdf')) {
      let msg = ''
      try { const d = JSON.parse(b.toString('utf8')); msg = d.message ?? d.error ?? '' } catch { /* no es JSON */ }
      throw new ErrorML(r.status, null, `MercadoLibre no entregó la etiqueta (${r.status}${msg ? `: ${msg}` : ''})`)
    }
    return b
  }
  throw new Error('MercadoLibre no aceptó el acceso a la cuenta')
}

export async function bajarTanda(db: Pool, shipments: string[], userId: number) {
  const { rows } = await db.query(
    `SELECT e.shipment_id::text AS shipment, e.conexion_id, e.venta, e.productos, e.ordenes::text[] AS ordenes, x.nickname AS cuenta,
            COALESCE(NULLIF(c.notas, ''), (SELECT NULLIF(o.notas, '') FROM ml_ordenes o WHERE o.id = e.orden_id)) AS nota
     FROM despachos_ml_envios e
     JOIN ml_conexiones x ON x.id = e.conexion_id
     LEFT JOIN ml_conversaciones c ON c.pack_id = e.venta::bigint
     WHERE e.shipment_id = ANY($1::bigint[]) AND e.tipo = ANY($2) AND e.estado = 'ready_to_ship'
     ORDER BY e.fecha_venta`, [shipments, TIPOS_DESPACHO])
  const errores: string[] = shipments.filter(s => !rows.some(r => r.shipment === s))
    .map(s => `Envío ${s}: ya no está listo para despachar (despachado o cancelado en ML)`)
  const prods = (await productosEnvios(db, rows as FilaProductos[])).map(p => p.productos)
  const listas: { r: typeof rows[number]; pdf: Buffer; productos: ProductoEtiqueta[] }[] = []
  for (const [i, r] of rows.entries()) {
    try {
      listas.push({ r, pdf: await etiquetaPdf(db, r.conexion_id, r.shipment), productos: prods[i] })
    } catch (e) {
      errores.push(`${r.cuenta} · venta ${r.venta}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  if (!listas.length) return { tanda: null, cantidad: 0, errores }

  const res = await fetch(`${ETIQUETAS_URL}/armar-ml`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(120_000),
    body: JSON.stringify({ etiquetas: listas.map(x => ({
      pdf: x.pdf.toString('base64'), venta: x.r.venta, nota: x.r.nota ?? '',
      productos: x.productos.map(p => ({ nombre: p.nombre, cantidad: p.cantidad })),
    })) }),
  }).catch(e => { throw new Error(`El servicio de etiquetas no responde (${(e as Error).message})`) })
  if (!res.ok) throw new Error(`El servicio de etiquetas falló (${res.status}): ${(await res.text()).slice(0, 300)}`)
  const { pdf } = await res.json() as { pdf: string }

  const { rows: [{ empresa }] } = await db.query(`SELECT current_setting('app.empresa_id') AS empresa`)
  const { rows: [t] } = await db.query(
    `INSERT INTO despachos_ml_tandas (cantidad, creada_por) VALUES ($1, $2) RETURNING id`, [listas.length, userId])
  const dir = path.join(DIR, String(empresa))
  await mkdir(dir, { recursive: true })
  const archivo = path.join(dir, `tanda-${t.id}.pdf`)
  await writeFile(archivo, Buffer.from(pdf, 'base64'))
  await db.query(`UPDATE despachos_ml_tandas SET pdf_path = $2 WHERE id = $1`, [t.id, archivo])
  await db.query(
    `UPDATE despachos_ml_envios SET tanda_id = $2, impresa_at = NOW(), impresa_por = $3, subestado = 'printed'
     WHERE shipment_id = ANY($1::bigint[])`, [listas.map(x => x.r.shipment), t.id, userId])
  if (errores.length) console.error('[despachos ml] tanda', t.id, errores)
  return { tanda: t.id as number, cantidad: listas.length, errores }
}

// ── Al registrar una venta: ¿es Flex? ─────────────────────────────────────────────────────────────────────────
/** Tipo de envío de una venta de Colombia (self_service, fulfillment…), o null si no se sabe. Primero lo guardado;
 *  si no, se pregunta a ML con la cuenta de esa venta. Venezuela: siempre null (no se consulta). */
export async function tipoEnvioVenta(db: Pool, numero: string, cuenta: string): Promise<string | null> {
  const { rows: [g] } = await db.query(
    `SELECT tipo FROM despachos_ml_envios WHERE venta = $1 OR $1::bigint = ANY(ordenes) LIMIT 1`, [numero])
  if (g?.tipo) return g.tipo === 'sin_envio' ? null : g.tipo
  const { rows: [c] } = await db.query(
    `SELECT id FROM ml_conexiones WHERE nickname = $1 AND site_id IS NOT NULL AND site_id <> 'MLV' AND estado = 'activa'`, [cuenta])
  if (!c) return null
  try {
    let orden: Orden
    try {
      orden = await mlFetch<Orden>(db, c.id, `/orders/${numero}`)
    } catch (e) {
      if (!(e instanceof ErrorML) || e.status !== 404) throw e
      const p = await mlFetch<{ orders: { id: number }[] }>(db, c.id, `/packs/${numero}`)
      if (!p.orders?.length) return null
      orden = await mlFetch<Orden>(db, c.id, `/orders/${p.orders[0].id}`)
    }
    if (!orden.shipping?.id) return null
    const s = await mlFetch<Envio>(db, c.id, `/shipments/${orden.shipping.id}`, { headers: { 'x-format-new': 'true' } })
    return s.logistic?.type ?? null
  } catch (e) {
    console.error('[despachos ml] tipo de envío', numero, e instanceof Error ? e.message : e)
    return null
  }
}
