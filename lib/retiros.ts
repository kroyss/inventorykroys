/**
 * Retiro personal (01-12-2026, el dueño · mig 203). Ventas de MercadoLibre que el comprador pasa a buscar y paga al
 * retirar (no llenan el formulario de MercadoEnvíos ni van por agencia):
 *   1. Se marcan en Mensajes («Retiro personal»). Mientras esperan, la unidad cuenta como comprometida (no se vuelve a
 *      ofrecer en ML) sin el tope de 8 días, no les llegan recordatorios de pago y Calificaciones no las da por no
 *      concretadas solas (las pasa a «revisar»).
 *   2. Despachos → Retiros: la etiqueta («RETIRO PERSONAL · comprador · venta») para separar la mercancía.
 *   3. Se cierran con «Entregado» → concretada (Calificaciones). Con inventario la venta se registra en Por confirmar
 *      como siempre (ahí descuenta el stock; hasta entonces sigue comprometida). Sin inventario sale de pendientes
 *      igual que «Ya la despaché por fuera».
 *      O «No retiró» → «No se concretó» (motivo no_retiro): se libera la unidad y no se califica mal al comprador.
 * No pasa por Pagos ME ni por el Reportador. Todo va en TODAS las órdenes del pack.
 */
import type { Pool } from 'pg'
import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib'
import { ML_CONCRETA_SOLA_DIAS } from '@/lib/noConcretada'
import { SQL_ES_ENTREGA } from '@/lib/entregaPersonal'

export type EstadoRetiro = 'espera' | 'entregado' | 'no_retiro'

export interface InfoRetiro {
  /** Se puede marcar como retiro personal (si todavía no lo está). */
  disponible: boolean
  motivo: string | null
  estado: EstadoRetiro | null
  at: string | null
  por: string | null
  impreso: boolean
  /** Ya está registrada en Ventas (con inventario). */
  registrada: boolean
}

export class ErrorRetiro extends Error {}

const PACK_SQL = `COALESCE(o.pack_id, o.id) = $1::bigint`

/** Estado de la venta `pack` para la cabecera de Mensajes. */
export async function estadoRetiro(db: Pick<Pool, 'query'>, pack: string): Promise<InfoRetiro> {
  const { rows: [o] } = await db.query(
    `SELECT bool_or(o.estado = 'cancelled') AS cancelada, max(o.retiro_estado) AS estado, max(o.retiro_at) AS at,
            max(o.retiro_impreso_at) IS NOT NULL AS impreso, bool_or(o.no_concretada_at IS NOT NULL) AS no_concretada,
            bool_or(o.fuera_at IS NOT NULL) AS fuera, max(o.id)::text AS id,
            (SELECT COALESCE(NULLIF(u.full_name, ''), u.username) FROM users u WHERE u.id = max(o.retiro_por)) AS por
     FROM ml_ordenes o WHERE ${PACK_SQL}`, [pack])
  if (!o?.id) return { disponible: false, motivo: 'No es una venta de MercadoLibre de tus cuentas', estado: null, at: null, por: null, impreso: false, registrada: false }
  const { rows: [x] } = await db.query(
    `SELECT EXISTS (SELECT 1 FROM sales s WHERE s.ml_order_number = $1
                    OR s.ml_order_number IN (SELECT id::text FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint)
                    OR s.id IN (SELECT venta_local_id FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint)) AS registrada,
            EXISTS (SELECT 1 FROM me_pagos p WHERE (p.venta = $1 OR p.venta IN (SELECT id::text FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint))
                    AND p.verificacion <> 'invalido' AND p.agencia_cobro IS DISTINCT FROM 'entrega'   -- mig 205: la entrega ya pagada es un retiro
                    AND NOT (COALESCE(p.envio_metodo, '') ILIKE 'retiro en tienda%' OR COALESCE(p.carrier, '') ILIKE 'retiro en tienda%')) AS pedido,
            EXISTS (SELECT 1 FROM despacho_etiquetas e WHERE (e.venta = $1
                    OR e.venta IN (SELECT id::text FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint))
                    AND NOT ${SQL_ES_ENTREGA('e')} AND e.apartado IS DISTINCT FROM 'cancelado') AS guia`, [pack])
  let motivo: string | null = null
  if (!o.estado) {
    if (o.cancelada) motivo = 'La venta está cancelada en MercadoLibre'
    else if (o.no_concretada) motivo = 'Está marcada como «No se concretó»'
    else if (o.fuera) motivo = 'Ya está marcada como despachada por fuera'
    else if (x.pedido) motivo = 'Ya tiene su pedido de envío en Pagos ME (MercadoEnvíos u otra agencia)'
    else if (x.guia) motivo = 'Ya tiene guía en Despachos'
  }
  return {
    disponible: !o.estado && !motivo, motivo, estado: o.estado ?? null, at: o.at ?? null, por: o.por ?? null,
    impreso: !!o.impreso, registrada: !!x.registrada,
  }
}

/** Marca la venta como retiro personal (queda «por retirar»). */
export async function marcarRetiro(db: Pool, pack: string, userId: number) {
  const e = await estadoRetiro(db, pack)
  if (e.estado) throw new ErrorRetiro('Esta venta ya está marcada como retiro personal')
  if (!e.disponible) throw new ErrorRetiro(e.motivo ?? 'No se puede en esta venta')
  await db.query(
    `UPDATE ml_ordenes o SET retiro_estado = 'espera', retiro_at = NOW(), retiro_por = $2,
            retiro_cerrado_at = NULL, retiro_cerrado_por = NULL, retiro_impreso_at = NULL
     WHERE ${PACK_SQL} AND o.retiro_estado IS NULL`, [pack, userId])
  return estadoRetiro(db, pack)
}

/** Quita la marca (solo mientras espera): la venta vuelve a ser una venta normal. */
export async function quitarRetiro(db: Pool, pack: string, userId: number) {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const { rowCount } = await client.query(
      `UPDATE ml_ordenes o SET retiro_estado = NULL, retiro_at = NULL, retiro_por = NULL, retiro_impreso_at = NULL
       WHERE ${PACK_SQL} AND o.retiro_estado = 'espera'`, [pack])
    if (!rowCount) throw new ErrorRetiro('Solo se puede quitar mientras está por retirar')
    // Entrega personal ya pagada (mig 205): sin retiro deja de tener sentido su pedido; su etiqueta queda cancelada.
    await quitarEntregaPagada(client, pack, userId, 'Se quitó el retiro personal')
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
  return estadoRetiro(db, pack)
}

/** Quita el pedido «Entrega personal» ya pagado de la venta y deja su etiqueta cancelada en Despachos (historial). */
async function quitarEntregaPagada(client: Pick<Pool, 'query'>, pack: string, userId: number, nota: string) {
  const ids = `(SELECT id::text FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint)`
  await client.query(
    `UPDATE despacho_etiquetas e SET apartado = 'cancelado', apartado_nota = $2, apartado_por = $3, apartado_at = NOW(),
            incluida = CASE WHEN e.impresa THEN e.incluida ELSE FALSE END
     WHERE (e.venta = $1 OR e.venta IN ${ids}) AND ${SQL_ES_ENTREGA('e')} AND e.apartado IS DISTINCT FROM 'cancelado'`,
    [pack, nota, userId])
  await client.query(
    `DELETE FROM me_pagos WHERE (venta = $1 OR venta IN ${ids}) AND origen = 'agencia' AND agencia_cobro = 'entrega'`, [pack])
}

/**
 * Cierra el retiro. `conInventario`: con el módulo Inventario la venta se registra en Por confirmar (ahí descuenta
 * el stock); sin él, «Entregado» también la saca de pendientes como «Ya la despaché por fuera».
 */
export async function cerrarRetiro(db: Pool, pack: string, accion: 'entregado' | 'no_retiro', userId: number, conInventario: boolean) {
  const e = await estadoRetiro(db, pack)
  if (e.estado !== 'espera') throw new ErrorRetiro('Esta venta no está por retirar')
  if (accion === 'no_retiro' && e.registrada) {
    throw new ErrorRetiro('Está registrada en Ventas: primero reábrela o anúlala ahí (devuelve el stock) y luego marca «No retiró»')
  }
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const { rowCount } = await client.query(
      `UPDATE ml_ordenes o SET retiro_estado = $2, retiro_cerrado_at = NOW(), retiro_cerrado_por = $3
       WHERE ${PACK_SQL} AND o.retiro_estado = 'espera'`, [pack, accion, userId])
    if (!rowCount) throw new ErrorRetiro('Otra persona ya la cerró')
    if (accion === 'no_retiro') {
      // Entrega ya pagada (mig 205): su etiqueta queda cancelada (no sale del depósito); el pedido queda como historial
      // del pago (la devolución, si la hay, se hace por fuera).
      await client.query(
        `UPDATE despacho_etiquetas e SET apartado = 'cancelado', apartado_nota = 'No retiró (entrega personal)', apartado_por = $2,
                apartado_at = NOW(), incluida = CASE WHEN e.impresa THEN e.incluida ELSE FALSE END
         WHERE (e.venta = $1 OR e.venta IN (SELECT id::text FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint))
           AND ${SQL_ES_ENTREGA('e')} AND e.apartado IS DISTINCT FROM 'cancelado'`, [pack, userId])
      await client.query(
        `UPDATE ml_ordenes o SET no_concretada_at = NOW(), no_concretada_motivo = 'no_retiro',
                no_concretada_nota = 'No retiró (retiro personal)', no_concretada_por = $2
         WHERE ${PACK_SQL} AND o.no_concretada_at IS NULL`, [pack, userId])
    } else if (!conInventario) {
      await client.query(
        `UPDATE ml_ordenes o SET fuera_at = COALESCE(fuera_at, NOW()), fuera_por = COALESCE(fuera_por, $2)
         WHERE ${PACK_SQL} AND o.no_concretada_at IS NULL`, [pack, userId])
    }
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
  return estadoRetiro(db, pack)
}

export interface FilaRetiro {
  /** 'ml' = venta de MercadoLibre marcada como retiro · 'local' = venta LOCAL apartada (fase 2, mig 204). */
  tipo: 'ml' | 'local'
  /** Local: id de la venta (Entregado = verificar su pago; No retiró = borrar el borrador). */
  saleId: number | null
  /** Local: pasó la fecha de «apartado hasta» (no se libera sola: se decide). */
  vencida: boolean
  /** Entrega personal YA PAGADA (mig 205): su pago y su etiqueta van por Pagos ME y el lote de Despachos. */
  pagado: null | { verificacion: 'pendiente' | 'valido' | 'invalido'; etiqueta: 'sin_lote' | 'en_lote' | 'impresa' }
  pack: string; fecha: string; cuenta: string; comprador: string | null; nick: string | null
  total: number | null; moneda: string | null
  productos: { titulo: string; variante: string | null; cantidad: number }[]
  at: string; por: string | null; impreso: string | null
  /** Día en que ML la da por concretada sola (dd/mm): hasta ahí se aparta. */
  vence: string
  /** Ya tiene guía de MercadoEnvíos en Despachos o pedido en Pagos ME: el comprador cambió de idea (revisar). */
  conEnvio: boolean
  registrada: boolean
}

/** Las ventas por retirar (Despachos → Retiros), la más vieja primero. */
export async function listaRetiros(db: Pick<Pool, 'query'>): Promise<FilaRetiro[]> {
  const { rows } = await db.query(
    `WITH g AS (
       SELECT COALESCE(o.pack_id, o.id) AS pack_n, min(o.fecha) AS fecha, min(x.nickname) AS cuenta,
              max(NULLIF(o.comprador_nombre, '')) AS comprador, max(o.comprador) AS nick,
              sum(o.total)::float AS total, max(o.moneda) AS moneda,
              jsonb_agg(o.detalle) FILTER (WHERE o.detalle IS NOT NULL) AS detalles, string_agg(o.productos, ' · ') AS productos_txt,
              max(o.retiro_at) AS at, max(o.retiro_impreso_at) AS impreso, max(o.retiro_por) AS retiro_por,
              array_agg(o.id::text) AS ids, bool_or(o.venta_local_id IS NOT NULL) AS enlazada
       FROM ml_ordenes o JOIN ml_conexiones x ON x.id = o.conexion_id
       WHERE o.retiro_estado = 'espera'
       GROUP BY COALESCE(o.pack_id, o.id))
     SELECT g.pack_n::text AS pack, g.fecha, g.cuenta, g.comprador, g.nick, g.total, g.moneda, g.detalles, g.productos_txt,
            g.at, g.impreso,
            (SELECT COALESCE(NULLIF(u.full_name, ''), u.username) FROM users u WHERE u.id = g.retiro_por) AS por,
            to_char(g.fecha + make_interval(days => $1), 'DD/MM') AS vence,
            EXISTS (SELECT 1 FROM despacho_etiquetas e WHERE e.venta = ANY(g.ids || g.pack_n::text)
                      AND NOT ${SQL_ES_ENTREGA('e')} AND e.apartado IS DISTINCT FROM 'cancelado')
              OR EXISTS (SELECT 1 FROM me_pagos p WHERE p.venta = ANY(g.ids || g.pack_n::text) AND p.verificacion <> 'invalido'
                           AND p.agencia_cobro IS DISTINCT FROM 'entrega') AS con_envio,
            (SELECT p.verificacion FROM me_pagos p WHERE p.venta = ANY(g.ids || g.pack_n::text) AND p.agencia_cobro = 'entrega' LIMIT 1) AS pago_entrega,
            (SELECT CASE WHEN bool_or(e.impresa) THEN 'impresa' ELSE 'en_lote' END FROM despacho_etiquetas e
              WHERE e.venta = ANY(g.ids || g.pack_n::text) AND ${SQL_ES_ENTREGA('e')} AND e.apartado IS DISTINCT FROM 'cancelado') AS etiqueta_entrega,
            EXISTS (SELECT 1 FROM sales s WHERE s.ml_order_number = ANY(g.ids || g.pack_n::text)) OR g.enlazada AS registrada
     FROM g ORDER BY g.fecha`, [ML_CONCRETA_SOLA_DIAS - 1])
  return rows.map(r => {
    const lineas = ((r.detalles ?? []) as { titulo?: string; variante?: string | null; cantidad?: number }[][]).flat()
      .filter(d => d?.titulo).map(d => ({ titulo: d.titulo!, variante: d.variante ?? null, cantidad: Number(d.cantidad) || 1 }))
    return {
      pack: r.pack, fecha: r.fecha, cuenta: r.cuenta, comprador: r.comprador, nick: r.nick, total: r.total, moneda: r.moneda,
      tipo: 'ml' as const, saleId: null, vencida: false,
      pagado: r.pago_entrega ? { verificacion: r.pago_entrega, etiqueta: r.etiqueta_entrega ?? 'sin_lote' } : null,
      productos: lineas.length ? lineas : [{ titulo: r.productos_txt ?? 'Producto', variante: null, cantidad: 1 }],
      at: r.at, por: r.por, impreso: r.impreso, vence: r.vence, conEnvio: !!r.con_envio, registrada: !!r.registrada,
    }
  })
}

/** Fase 2 (mig 204): ventas LOCAL apartadas (en borrador, con apartado_hasta), la que vence antes primero. */
export async function listaApartadosLocales(db: Pick<Pool, 'query'>): Promise<FilaRetiro[]> {
  const { rows } = await db.query(
    `SELECT s.id, s.ml_order_number AS pack, s.created_at AS fecha, s.customer_name AS comprador,
            s.total_amount::float AS total, s.apartado_at AS at, s.apartado_impreso_at AS impreso,
            to_char(s.apartado_hasta, 'DD/MM') AS vence, s.apartado_hasta < CURRENT_DATE AS vencida,
            (SELECT COALESCE(NULLIF(u.full_name, ''), u.username) FROM users u WHERE u.id = s.apartado_por) AS por,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('titulo', p.name, 'cantidad', si.quantity) ORDER BY si.id)
                      FROM sale_items si JOIN products p ON p.id = si.product_id WHERE si.sale_id = s.id), '[]') AS productos
     FROM sales s
     WHERE s.apartado_hasta IS NOT NULL AND s.status = 'BORRADOR'
     ORDER BY s.apartado_hasta, s.id`)
  return rows.map(r => ({
    tipo: 'local' as const, saleId: Number(r.id), vencida: !!r.vencida, pagado: null,
    pack: r.pack, fecha: r.fecha, cuenta: 'Venta local', comprador: r.comprador, nick: null, total: r.total, moneda: null,
    productos: (r.productos as { titulo: string; cantidad: number }[]).map(p => ({ titulo: p.titulo, variante: null, cantidad: Number(p.cantidad) || 1 })),
    at: r.at, por: r.por, impreso: r.impreso, vence: r.vence, conEnvio: false, registrada: false,
  }))
}

/** Unidades apartadas por producto en ventas LOCAL (cuentan como comprometidas en Stock en ML, vencidas incluidas). */
export async function apartadosLocalesPorProducto(db: Pick<Pool, 'query'>): Promise<Map<number, number>> {
  const { rows } = await db.query(
    `SELECT si.product_id, SUM(si.quantity)::int AS n
     FROM sales s JOIN sale_items si ON si.sale_id = s.id
     WHERE s.apartado_hasta IS NOT NULL AND s.status = 'BORRADOR'
     GROUP BY si.product_id`)
  return new Map(rows.map(r => [Number(r.product_id), Number(r.n)]))
}

/** Marca como impresas las etiquetas de esos retiros. */
export async function marcarImpresos(db: Pick<Pool, 'query'>, packs: string[]) {
  await db.query(
    `UPDATE ml_ordenes SET retiro_impreso_at = COALESCE(retiro_impreso_at, NOW())
     WHERE COALESCE(pack_id, id)::text = ANY($1::text[]) AND retiro_estado = 'espera'`, [packs])
  const locales = packs.filter(p => p.startsWith('LOCAL-'))
  if (locales.length) await db.query(
    `UPDATE sales SET apartado_impreso_at = COALESCE(apartado_impreso_at, NOW())
     WHERE ml_order_number = ANY($1::text[]) AND apartado_hasta IS NOT NULL AND status = 'BORRADOR'`, [locales])
}

// ── Etiqueta (100 × 150 mm, como las de MercadoEnvíos y otra agencia: una por página) ─────────────────────────
const MM = 72 / 25.4
const ANCHO = 100 * MM, ALTO = 150 * MM, MARGEN = 12

/** Helvetica estándar solo dibuja WinAnsi (acentos y ñ sí; emojis no): lo demás (emojis) se quita. */
const latin1 = (s: string) => s.normalize('NFC').replace(/[^\x20-\x7E\xA0-\xFF\n]/gu, '').replace(/ {2,}/g, ' ').trim()

function envolver(texto: string, fuente: PDFFont, fs: number, ancho: number) {
  const lineas: string[] = []
  for (const parrafo of latin1(texto).split(/\r?\n/)) {
    let actual = ''
    for (const p of parrafo.split(/\s+/).filter(Boolean)) {
      const prueba = actual ? `${actual} ${p}` : p
      if (fuente.widthOfTextAtSize(prueba, fs) <= ancho) { actual = prueba; continue }
      if (actual) lineas.push(actual)
      let resto = p
      while (fuente.widthOfTextAtSize(resto, fs) > ancho && resto.length > 1) {
        let n = resto.length - 1
        while (n > 1 && fuente.widthOfTextAtSize(resto.slice(0, n), fs) > ancho) n--
        lineas.push(resto.slice(0, n)); resto = resto.slice(n)
      }
      actual = resto
    }
    lineas.push(actual)
  }
  return lineas
}

const fechaCorta = (s: string) => {
  const d = new Date(s)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** PDF con una etiqueta por retiro (para la térmica de 100 × 150 mm, igual que las demás de Despachos). */
export async function etiquetasRetiro(filas: FilaRetiro[]) {
  const pdf = await PDFDocument.create()
  pdf.setTitle('Retiros personales')
  pdf.setSubject('despacho-retiro-personal')
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold)
  const negro = rgb(0, 0, 0), blanco = rgb(1, 1, 1), gris = rgb(0.35, 0.35, 0.35)
  const util = ANCHO - 2 * MARGEN

  for (const f of filas) {
    const pag = pdf.addPage([ANCHO, ALTO])
    let y = ALTO - MARGEN

    // Franja negra: RETIRO PERSONAL
    const alto = 34
    pag.drawRectangle({ x: MARGEN, y: y - alto, width: util, height: alto, color: negro })
    const titulo = f.tipo === 'local' ? 'APARTADO · RETIRA' : 'RETIRO PERSONAL'
    let fsT = 22
    while (negrita.widthOfTextAtSize(titulo, fsT) > util - 12 && fsT > 12) fsT--
    pag.drawText(titulo, { x: MARGEN + (util - negrita.widthOfTextAtSize(titulo, fsT)) / 2, y: y - alto / 2 - fsT * 0.35, size: fsT, font: negrita, color: blanco })
    y -= alto + 16

    // Comprador (grande) y apodo
    const nombre = f.comprador || f.nick || 'Comprador'
    let fsN = 20
    let lineasN = envolver(nombre, negrita, fsN, util)
    while (lineasN.length > 2 && fsN > 12) { fsN--; lineasN = envolver(nombre, negrita, fsN, util) }
    for (const l of lineasN.slice(0, 2)) { pag.drawText(l, { x: MARGEN, y: y - fsN, size: fsN, font: negrita, color: negro }); y -= fsN + 4 }
    if (f.nick && f.comprador) { pag.drawText(latin1(f.nick), { x: MARGEN, y: y - 10, size: 10, font: normal, color: gris }); y -= 14 }
    y -= 6

    // Venta, cuenta, fechas
    const datos = f.tipo === 'local' ? [
      ['Venta', f.pack],
      ['Apartado', fechaCorta(f.at)],
      ['Apartado hasta', f.vence],
    ] : [
      ['Venta', f.pack],
      ['Cuenta', f.cuenta],
      ['Compra', fechaCorta(f.fecha)],
      ['Apartado hasta', f.vence],
    ]
    for (const [k, v] of datos) {
      pag.drawText(latin1(`${k}:`), { x: MARGEN, y: y - 11, size: 11, font: normal, color: gris })
      pag.drawText(latin1(v), { x: MARGEN + 92, y: y - 11, size: 11, font: negrita, color: negro })
      y -= 16
    }
    y -= 6
    pag.drawLine({ start: { x: MARGEN, y }, end: { x: ANCHO - MARGEN, y }, thickness: 1, color: negro })
    y -= 8

    // Productos (lo que se aparta)
    const lineasP: string[] = []
    for (const p of f.productos) {
      const txt = `${p.cantidad} × ${p.titulo}${p.variante ? ` (${p.variante})` : ''}`
      lineasP.push(...envolver(txt, normal, 11, util))
    }
    const reservaAbajo = 70
    const caben = Math.max(1, Math.floor((y - MARGEN - reservaAbajo) / 14))
    const visibles = lineasP.length > caben ? [...lineasP.slice(0, caben - 1), '...'] : lineasP
    for (const l of visibles) { pag.drawText(l, { x: MARGEN, y: y - 11, size: 11, font: normal, color: negro }); y -= 14 }

    // Abajo: espacio para escribir (entregado / pagó)
    const yNota = MARGEN + reservaAbajo - 10
    pag.drawLine({ start: { x: MARGEN, y: yNota }, end: { x: ANCHO - MARGEN, y: yNota }, thickness: 0.6, color: gris })
    pag.drawText('Entregado el ____/____   Pagó: ______________', { x: MARGEN, y: yNota - 22, size: 10, font: normal, color: negro })
    pag.drawText('Firma / nota: _____________________________', { x: MARGEN, y: yNota - 44, size: 10, font: normal, color: negro })
  }
  return Buffer.from(await pdf.save())
}
