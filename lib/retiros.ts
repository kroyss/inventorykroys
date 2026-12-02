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
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { ML_CONCRETA_SOLA_DIAS } from '@/lib/noConcretada'
import { SQL_ES_ENTREGA } from '@/lib/entregaPersonal'
import { archivarPagos } from '@/lib/pagosQuitados'
import { conectarVenta } from '@/lib/pagosME'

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
  // 02-12 (QA): ya cerrado (Entregado / No retiró) no es «ya marcada»: decirlo como es.
  if (e.estado === 'entregado') throw new ErrorRetiro('Este retiro personal ya se cerró como «Entregado»')
  if (e.estado === 'no_retiro') throw new ErrorRetiro('Este retiro personal ya se cerró como «No retiró»: si fue un error, toca «Deshacer» en la conversación de Mensajes')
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
  // 02-12 (mig 207): el pago ya no se borra: pasa al historial con su comprobante (se recupera si vuelve a ir por fuera).
  const { rows } = await client.query(
    `SELECT id FROM me_pagos WHERE (venta = $1 OR venta IN ${ids}) AND origen = 'agencia' AND agencia_cobro = 'entrega'`, [pack])
  await archivarPagos(client, rows.map(r => r.id), 'quitar', userId)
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

/**
 * 02-12 (QA, el dueño): deshacer un «No retiró» marcado por error. La venta vuelve a «por retirar» (la unidad otra vez
 * apartada) y sale de «No se concretó». Si era una entrega ya pagada, su pedido seguía guardado (No retiró no lo borra):
 * su etiqueta vuelve a Despachos como una nueva (la cancelada queda de historial). No se puede si la venta ya se
 * calificó en MercadoLibre (ML no deja cambiar la calificación) ni si se canceló en ML.
 */
export async function deshacerNoRetiro(db: Pool, pack: string, userId: number, desdeML: boolean) {
  const e = await estadoRetiro(db, pack)
  if (e.estado !== 'no_retiro') throw new ErrorRetiro('Esta venta no está marcada como «No retiró»')
  const { rows: [o] } = await db.query(
    `SELECT bool_or(o.cal_vendedor IS NOT NULL) AS calificada, bool_or(o.estado = 'cancelled') AS cancelada
     FROM ml_ordenes o WHERE ${PACK_SQL}`, [pack])
  if (o?.cancelada) throw new ErrorRetiro('La venta está cancelada en MercadoLibre: no se puede deshacer')
  if (o?.calificada) throw new ErrorRetiro('Ya se calificó en MercadoLibre como no concretada: ML no deja cambiarlo')
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const { rowCount } = await client.query(
      `UPDATE ml_ordenes o SET retiro_estado = 'espera', retiro_cerrado_at = NULL, retiro_cerrado_por = NULL
       WHERE ${PACK_SQL} AND o.retiro_estado = 'no_retiro'`, [pack])
    if (!rowCount) throw new ErrorRetiro('Otra persona ya la cambió')
    // Solo la marca que puso «No retiró» (una «No se concretó» puesta a mano por otro motivo se respeta).
    await client.query(
      `UPDATE ml_ordenes o SET no_concretada_at = NULL, no_concretada_motivo = NULL, no_concretada_nota = NULL, no_concretada_por = NULL
       WHERE ${PACK_SQL} AND o.no_concretada_motivo = 'no_retiro' AND o.cal_vendedor IS NULL`, [pack])
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
  // Entrega ya pagada: su etiqueta vuelve al lote pendiente (guiaALote no mira las canceladas: entra una nueva).
  const { rows: [p] } = await db.query(
    `SELECT venta FROM me_pagos WHERE (venta = $1 OR venta IN (SELECT id::text FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint))
       AND origen = 'agencia' AND agencia_cobro = 'entrega' LIMIT 1`, [pack])
  if (p) await conectarVenta(db, p.venta, userId, desdeML).catch(err => console.error('[retiros] deshacer: conectarVenta', pack, err))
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
  /** La nota de la venta (la de ML; en las locales, la de la venta): va en la etiqueta como en ZOOM/TEALCA. */
  nota: string | null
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
              array_agg(o.id::text) AS ids, bool_or(o.venta_local_id IS NOT NULL) AS enlazada,
              string_agg(DISTINCT NULLIF(btrim(o.notas), ''), ' · ') AS nota
       FROM ml_ordenes o JOIN ml_conexiones x ON x.id = o.conexion_id
       WHERE o.retiro_estado = 'espera'
       GROUP BY COALESCE(o.pack_id, o.id))
     SELECT g.pack_n::text AS pack, g.fecha, g.cuenta, g.comprador, g.nick, g.total, g.moneda, g.detalles, g.productos_txt,
            g.at, g.impreso, g.nota,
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
      nota: r.nota ?? null,
    }
  })
}

/** Fase 2 (mig 204): ventas LOCAL apartadas (en borrador, con apartado_hasta), la que vence antes primero. */
export async function listaApartadosLocales(db: Pick<Pool, 'query'>): Promise<FilaRetiro[]> {
  const { rows } = await db.query(
    `SELECT s.id, s.ml_order_number AS pack, s.created_at AS fecha, s.customer_name AS comprador,
            s.total_amount::float AS total, NULLIF(btrim(s.notes), '') AS nota, s.apartado_at AS at, s.apartado_impreso_at AS impreso,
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
    at: r.at, por: r.por, impreso: r.impreso, vence: r.vence, conEnvio: false, registrada: false, nota: r.nota ?? null,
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

// ── Etiqueta de retiro (01-12: 8 o 6 por hoja A4, o térmica de 100 × 75 mm) ─────────────────────────────────
const MM = 72 / 25.4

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

/** Formatos de la etiqueta de retiro (01-12, el dueño): llevan poco texto, así que entran varias por hoja.
 *  '8' = A4 con 8 (2 × 4) · 'termica' = una por página de 100 × 75 mm (más chica que la guía ZOOM/TEALCA de 100 × 150).
 *  (El de 6 por hoja se quitó el mismo día: con 8 alcanza.) */
export const FORMATOS_RETIRO = ['8', 'termica'] as const
export type FormatoRetiro = typeof FORMATOS_RETIRO[number]

/** Qué se imprime además de la cantidad: la misma opción de la empresa que en ZOOM/TEALCA (solo ventas de ML). */
export interface ImpresionRetiro { sin_titulo: boolean; sin_nota: boolean }

const A4_W = 595.28, A4_H = 841.89, A4_MARGEN = 16, A4_HUECO = 8
const TERMICA_W = 100 * MM, TERMICA_H = 75 * MM

/** Una línea como la nota de ZOOM/TEALCA: 8 pt que se achica hasta 6,5 y, si aun así no cabe, se corta con "...". */
function unaLinea(texto: string, fuente: PDFFont, fs: number, fsMin: number, ancho: number) {
  let t = latin1(texto).replace(/\s*\n\s*/g, ' ')
  while (fs > fsMin && fuente.widthOfTextAtSize(t, fs) > ancho) fs -= 0.5
  if (fuente.widthOfTextAtSize(t, fs) > ancho) {
    while (t.length > 1 && fuente.widthOfTextAtSize(t.replace(/[\s.…]+$/, '') + '...', fs) > ancho) t = t.slice(0, -1)
    t = t.replace(/[\s.…]+$/, '') + '...'
  }
  return { t, fs }
}

/** La nota en hasta 2 líneas (01-12, el dueño: en las de retiro hay lugar): 8 pt; si no entra en 2, se achica hasta
 *  6,5 y, si aun así no entra, la 2ª línea se corta con "...". Los saltos de línea del texto se juntan. */
function notaEnDos(texto: string, fuente: PDFFont, ancho: number) {
  const plano = latin1(texto).replace(/\s*\n\s*/g, ' ')
  let fs = 8
  let lineas = envolver(plano, fuente, fs, ancho)
  while (lineas.length > 2 && fs > 6.5) { fs -= 0.5; lineas = envolver(plano, fuente, fs, ancho) }
  if (lineas.length > 2) {
    const resto = lineas.slice(1).join(' ')
    lineas = [lineas[0], unaLinea(resto, fuente, fs, fs, ancho).t]
  }
  return { lineas, fs }
}

/** Dibuja una etiqueta en el rectángulo (x, y = abajo a la izquierda, ancho a, alto h). */
function dibujarRetiro(pag: PDFPage, f: FilaRetiro, x: number, y0: number, a: number, h: number,
  fuentes: { normal: PDFFont; negrita: PDFFont }, imp: ImpresionRetiro, grande: boolean) {
  const { normal, negrita } = fuentes
  const negro = rgb(0, 0, 0), blanco = rgb(1, 1, 1), gris = rgb(0.35, 0.35, 0.35)
  const pad = 9, util = a - 2 * pad, izq = x + pad
  let y = y0 + h - pad

  // Franja negra: RETIRO PERSONAL / APARTADO · RETIRA
  const alto = grande ? 24 : 20
  pag.drawRectangle({ x: izq, y: y - alto, width: util, height: alto, color: negro })
  const titulo = f.tipo === 'local' ? 'APARTADO · RETIRA' : 'RETIRO PERSONAL'
  let fsT = grande ? 15 : 13
  while (negrita.widthOfTextAtSize(titulo, fsT) > util - 10 && fsT > 9) fsT--
  pag.drawText(titulo, { x: izq + (util - negrita.widthOfTextAtSize(titulo, fsT)) / 2, y: y - alto / 2 - fsT * 0.35, size: fsT, font: negrita, color: blanco })
  y -= alto + 6

  // Comprador (grande, una línea) y debajo venta · cuenta · hasta
  const nombre = unaLinea(f.comprador || f.nick || 'Comprador', negrita, grande ? 16 : 14, 9, util)
  pag.drawText(nombre.t, { x: izq, y: y - nombre.fs, size: nombre.fs, font: negrita, color: negro })
  y -= nombre.fs + 4
  const extra = f.tipo === 'local'
    ? `Venta ${f.pack} · hasta ${f.vence}`
    : `Venta ${f.pack} · ${f.cuenta}${f.nick && f.comprador ? ` · ${f.nick}` : ''} · hasta ${f.vence}`
  const linea2 = unaLinea(extra, normal, 8.5, 6.5, util)
  pag.drawText(linea2.t, { x: izq, y: y - linea2.fs, size: linea2.fs, font: normal, color: gris })
  y -= linea2.fs + 5
  pag.drawLine({ start: { x: izq, y }, end: { x: izq + util, y }, thickness: 0.8, color: negro })
  y -= 3

  // Abajo: línea para escribir al entregar.
  const yPie = y0 + pad
  pag.drawText('Entregado ____/____   Firma ____________________', { x: izq, y: yPie, size: 8, font: normal, color: gris })

  // Nota (igual que ZOOM/TEALCA, respeta «sin nota» de la empresa en las ventas de ML).
  const conNota = !!f.nota?.trim() && !(f.tipo === 'ml' && imp.sin_nota)
  const nota = conNota ? notaEnDos(f.nota!, normal, util) : null
  const yNota = yPie + 13
  const altoNota = nota ? nota.lineas.length * (nota.fs + 2) : 0

  // Productos: «N × título (variante)»; con «sin título» de la empresa, solo la cantidad.
  const sinTitulo = f.tipo === 'ml' && imp.sin_titulo
  const lineasP: string[] = []
  for (const p of f.productos) {
    const txt = sinTitulo ? `${p.cantidad} u.` : `${p.cantidad} × ${p.titulo}${p.variante ? ` (${p.variante})` : ''}`
    lineasP.push(...envolver(txt, normal, 9, util))
  }
  const paso = 11
  const tope = (nota ? yNota + altoNota + 2 : yPie + 12)
  const caben = Math.max(1, Math.floor((y - tope) / paso))
  const visibles = lineasP.length > caben ? [...lineasP.slice(0, caben - 1), `... y más (ver sistema)`] : lineasP
  for (const l of visibles) { pag.drawText(l, { x: izq, y: y - 9, size: 9, font: normal, color: negro }); y -= paso }

  // Como en ZOOM: la nota va justo debajo de los productos (el espacio ya quedó reservado arriba del pie).
  if (nota) {
    let yn = Math.max(yNota + altoNota - nota.fs - 2, y - nota.fs - 1)
    for (const l of nota.lineas) { pag.drawText(l, { x: izq, y: yn, size: nota.fs, font: normal, color: negro }); yn -= nota.fs + 2 }
  }
}

/** PDF con las etiquetas de retiro: 8 por hoja A4 o térmica de 100 × 75 mm (una por página). */
export async function etiquetasRetiro(filas: FilaRetiro[], formato: FormatoRetiro = '8',
  imp: ImpresionRetiro = { sin_titulo: false, sin_nota: false }) {
  const pdf = await PDFDocument.create()
  pdf.setTitle('Retiros personales')
  pdf.setSubject('despacho-retiro-personal')
  const fuentes = { normal: await pdf.embedFont(StandardFonts.Helvetica), negrita: await pdf.embedFont(StandardFonts.HelveticaBold) }

  if (formato === 'termica') {
    for (const f of filas) {
      const pag = pdf.addPage([TERMICA_W, TERMICA_H])
      dibujarRetiro(pag, f, 0, 0, TERMICA_W, TERMICA_H, fuentes, imp, false)
    }
    return Buffer.from(await pdf.save())
  }

  const filasHoja = 4
  const porHoja = filasHoja * 2
  const a = (A4_W - 2 * A4_MARGEN - A4_HUECO) / 2
  const h = (A4_H - 2 * A4_MARGEN - (filasHoja - 1) * A4_HUECO) / filasHoja
  const corte = rgb(0.75, 0.75, 0.75)
  let pag: PDFPage | null = null
  filas.forEach((f, i) => {
    if (i % porHoja === 0) pag = pdf.addPage([A4_W, A4_H])
    const k = i % porHoja, col = k % 2, fila = Math.floor(k / 2)
    const x = A4_MARGEN + col * (a + A4_HUECO)
    const y = A4_H - A4_MARGEN - (fila + 1) * h - fila * A4_HUECO
    // Borde punteado para recortar.
    pag!.drawRectangle({ x, y, width: a, height: h, borderColor: corte, borderWidth: 0.6, borderDashArray: [3, 3] })
    dibujarRetiro(pag!, f, x, y, a, h, fuentes, imp, false)
  })
  return Buffer.from(await pdf.save())
}
