// Duplicar publicaciones de una cuenta conectada a otra (29-12-2026, el dueño; mig 243). [VE] En prueba solo SolucionesMC VE.
//
// Validado contra ML antes de armarlo (POST /items/validate en VAPERK, sin crear): acepta por id las fotos de la otra cuenta
// y las variantes. Las características van con id Y nombre (solo con el id, ML dice «couldn't be resolved»).
// Cada copia: se crea → se PAUSA enseguida → descripción → vínculo al mismo producto. ML no deja crearla ya pausada.
// NUNCA dos veces: se anota en ml_publicaciones_copias ANTES de crear, y el alta no se reintenta sola si ML falla (5xx).
import type { Pool } from 'pg'
import { ErrorML, mlFetch, tokenVigente } from '@/lib/ml'
import { refrescarItems } from '@/lib/catalogoML'
import { cuentaDeVacaciones } from '@/lib/vacacionesML'
import { guardarSeparacion, plantillasDe, separacionDe } from '@/lib/lotesPublicaciones'
import { componer } from '@/lib/descripcionTexto'
import { registrarError } from '@/lib/errores'
import type { ItemTarea, LoteTarea, ResultadoTarea } from '@/lib/colaML'

export const MAX_POR_VEZ = 50        // publicaciones en un pedido
export const MAX_POR_DIA = 100       // copias por día en cada cuenta (para no llenarla de golpe)
export const LARGO_TITULO = 60

export type StockCopia = { modo: 'fijo' | 'igual'; n: number }
export interface ParametrosDuplicar { destino: number; cuenta: string; pct: number; stock: StockCopia }

/** Un dato que a la original le falta y la persona eligió en la ventana: va solo en la copia (01-01). */
export interface DatoPuesto { id: string; value_id?: string | null; value_name: string }

interface Attr { id?: string | null; name?: string | null; value_id?: string | null; value_name?: string | null }
export interface ItemOrigen {
  id: string; title: string; category_id: string; price: number; original_price?: number | null; currency_id: string; buying_mode: string
  listing_type_id: string; condition: string; status: string; catalog_listing?: boolean; video_id?: string | null; available_quantity?: number
  pictures?: { id: string; secure_url?: string; url?: string }[]
  attributes?: Attr[]; sale_terms?: Attr[]
  shipping?: { mode?: string; local_pick_up?: boolean; free_shipping?: boolean }
  variations?: { id: number; price?: number; available_quantity?: number; picture_ids?: string[]; attributes?: Attr[]; attribute_combinations?: Attr[] }[]
}

const limpio = (xs: Attr[] | undefined) => (xs ?? []).filter(a => a.value_id || a.value_name).map(a => ({
  ...(a.id ? { id: a.id } : { name: a.name }),
  ...(a.value_id ? { value_id: a.value_id } : {}), ...(a.value_name ? { value_name: a.value_name } : {}) }))

export const normal = (t: string | null | undefined) => (t ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
const dos = (n: number) => Math.round(n * 100) / 100
/** Para reconocer la misma variante en la copia (los ids cambian). */
const claveVariante = (cs: Attr[] | undefined) => (cs ?? []).map(c => `${normal(c.id ?? c.name)}=${normal(c.value_name)}`).sort().join('|')

/** Lo que se manda a POST /items. Precio: el de lista (sin la promoción que tenga la original). */
export function armarCopia(it: ItemOrigen, o: { titulo?: string | null; precio?: number | null; pct: number; stock: StockCopia; fotosPorUrl?: boolean; atributos?: DatoPuesto[] | null }) {
  const puestos = new Set((o.atributos ?? []).map(a => a.id))
  const precioDe = (p: number) => o.precio ?? dos(p * (1 + o.pct / 100))
  const foto = (id: string) => {
    const p = (it.pictures ?? []).find(x => x.id === id)
    return o.fotosPorUrl ? (p?.secure_url ?? p?.url ?? '').replace(/^http:/, 'https:').replace(/-[A-Z]\.(jpg|webp|png)$/i, '-F.$1') : id
  }
  const vs = it.variations ?? []
  const total = vs.length ? vs.reduce((s, v) => s + (v.available_quantity ?? 0), 0) : it.available_quantity ?? 0
  // La que está en 0 sigue en 0 (no se ofrece lo que no hay). Todo en 0: ML no deja crearla sin stock → 1, y se avisa.
  const cantidad = (q: number) => total <= 0 ? 1 : q <= 0 ? 0 : o.stock.modo === 'igual' ? q : Math.max(1, o.stock.n)
  return {
    sinStock: total <= 0,
    body: {
      title: (o.titulo ?? it.title).trim(), category_id: it.category_id, currency_id: it.currency_id, buying_mode: it.buying_mode,
      listing_type_id: it.listing_type_id, condition: it.condition,
      pictures: (it.pictures ?? []).map(p => o.fotosPorUrl ? { source: foto(p.id) } : { id: p.id }),
      attributes: [...limpio((it.attributes ?? []).filter(a => !puestos.has(a.id ?? ''))), ...limpio(o.atributos ?? undefined)],
      ...(it.sale_terms?.length ? { sale_terms: limpio(it.sale_terms) } : {}),
      ...(it.video_id ? { video_id: it.video_id } : {}),
      ...(it.shipping?.mode ? { shipping: { mode: it.shipping.mode, local_pick_up: !!it.shipping.local_pick_up, free_shipping: !!it.shipping.free_shipping } } : {}),
      ...(vs.length
        ? { variations: vs.map(v => ({
            price: precioDe(it.original_price ?? v.price ?? it.price), available_quantity: cantidad(v.available_quantity ?? 0),
            attribute_combinations: limpio(v.attribute_combinations), picture_ids: (v.picture_ids ?? []).map(foto),
            ...(limpio(v.attributes).length ? { attributes: limpio(v.attributes) } : {}) })) }
        : { price: precioDe(it.original_price ?? it.price), available_quantity: cantidad(it.available_quantity ?? 0) }),
    },
  }
}

type Causa = { type?: string; code?: string; message?: string }
export const causasDe = (e: ErrorML) => ((e.datos as { cause?: Causa[] } | null)?.cause ?? []).filter(c => c.type !== 'warning' && c.message)
/** Los datos obligatorios (ids de ML) que el rechazo dice que faltan, y las demás causas. */
export function leerRechazo(e: ErrorML) {
  const faltan = new Set<string>(), otras = new Set<string>()
  for (const c of causasDe(e)) {
    const m = /^(?:El campo "([^"]+)" es obligatorio|([A-Z_]+) is a required attribute|The attributes? \[([^\]]+)\] (?:is|are) required)/i.exec(c.message ?? '')
    if (m) for (const id of (m[1] ?? m[2] ?? m[3]).split(',')) faltan.add(id.trim())
    else otras.add(c.message!)
  }
  return { faltan: [...faltan], otras: [...otras] }
}
/** El rechazo de ML en palabras de la persona (lo que tiene que corregir). `nombres`: id → «Tipo de producto». */
export function motivoRechazo(e: ErrorML, orig?: ItemOrigen, nombres?: Map<string, string>) {
  const { faltan, otras } = leerRechazo(e)
  if (faltan.length) {
    const xs = faltan.map(id => `«${nombres?.get(id) ?? orig?.attributes?.find(a => a.id === id)?.name ?? id}»`).join(', ')
    return `A la original le falta ${xs}, que MercadoLibre hoy exige: duplícala de nuevo y complétalo en la ventana`
  }
  return `MercadoLibre no la aceptó: ${otras.slice(0, 3).join(' · ') || e.message}`
}

// ── Lo que MercadoLibre exige y a la original le falta (01-01, el dueño) ──
// Se le pregunta a ML con su comprobación previa (POST /items/validate: NO crea nada) antes de mandar las copias.
interface AtributoCat { id: string; name: string; value_type: string; values?: { id?: string; name?: string }[]; allowed_units?: { id?: string; name?: string }[]; default_unit?: string }
const categorias = new Map<string, { t: number; attrs: AtributoCat[] }>()
async function atributosDe(db: Pool, conexion: number, categoria: string) {
  const g = categorias.get(categoria)
  if (g && Date.now() - g.t < 12 * 3600_000) return g.attrs
  const attrs = await mlFetch<AtributoCat[]>(db, conexion, `/categories/${encodeURIComponent(categoria)}/attributes`)
  if (categorias.size > 300) categorias.clear()
  categorias.set(categoria, { t: Date.now(), attrs })
  return attrs
}
const nombresDe = (db: Pool, conexion: number, categoria: string) =>
  atributosDe(db, conexion, categoria).then(xs => new Map(xs.map(a => [a.id, a.name]))).catch(() => undefined)

export interface DatoFalta { id: string; nombre: string; tipo: string; valores: { id: string; nombre: string }[]; unidades: string[] }
/** `faltan`: se completan en la ventana. `motivo`: ML no la aceptaría por otra cosa. `sinRespuesta`: no se pudo comprobar. */
export interface Comprobada { item_id: string; categoria?: string; faltan: DatoFalta[]; motivo?: string; sinRespuesta?: boolean }

export async function comprobarDuplicar(db: Pool, destino: number, ids: string[]): Promise<Comprobada[]> {
  const { rows } = await db.query<{ item_id: string; conexion_id: number }>(
    `SELECT m.item_id, m.conexion_id FROM ml_catalogo m JOIN ml_conexiones k ON k.id = m.conexion_id AND k.estado = 'activa'
     WHERE m.item_id = ANY($1::text[]) AND m.conexion_id <> $2`, [ids, destino])
  // Los permisos se renuevan antes, de a uno: después van varias consultas a la vez por la misma conexión a la base.
  for (const c of new Set([destino, ...rows.map(r => r.conexion_id)])) await tokenVigente(db, c)
  const una = async (r: { item_id: string; conexion_id: number }): Promise<Comprobada> => {
    const base = { item_id: r.item_id, faltan: [] as DatoFalta[] }
    let orig: ItemOrigen
    try { orig = await mlFetch<ItemOrigen>(db, r.conexion_id, `/items/${r.item_id}?include_attributes=all`) }
    catch { return { ...base, sinRespuesta: true } }
    if (orig.catalog_listing) return { ...base, motivo: 'Es una publicación de catálogo: esas no se duplican' }
    if (orig.status !== 'active' && orig.status !== 'paused') return { ...base, motivo: 'La original está finalizada o en revisión de MercadoLibre' }
    const { body } = armarCopia(orig, { titulo: orig.title.slice(0, LARGO_TITULO), pct: 0, stock: { modo: 'fijo', n: 1 } })
    try { await mlFetch(db, destino, '/items/validate', { method: 'POST', body }); return base }
    catch (e) {
      // Con solo advertencias ML también contesta 400, pero la acepta (01-01: «User has not mode me1» y se creó igual).
      const causas = e instanceof ErrorML && e.status === 400 ? (e.datos as { cause?: Causa[] } | null)?.cause ?? [] : []
      if (causas.length && causas.every(c => c.type === 'warning')) return base
      if (!(e instanceof ErrorML) || e.status !== 400 || !causasDe(e).length) return { ...base, sinRespuesta: true }
      const { faltan, otras } = leerRechazo(e)
      const attrs = faltan.length ? await atributosDe(db, destino, orig.category_id).catch(() => [] as AtributoCat[]) : []
      const graves = otras.filter(m => !/picture/i.test(m))   // las fotos tienen su propio arreglo al crear
      return { item_id: r.item_id, categoria: orig.category_id,
        ...(graves.length ? { motivo: `MercadoLibre no la aceptaría: ${graves.slice(0, 2).join(' · ')}` } : {}),
        faltan: faltan.map(id => {
          const a = attrs.find(x => x.id === id)
          return { id, nombre: a?.name ?? orig.attributes?.find(x => x.id === id)?.name ?? id, tipo: a?.value_type ?? 'string',
            valores: (a?.values ?? []).filter(v => v.id && v.name).map(v => ({ id: String(v.id), nombre: String(v.name) })),
            unidades: a?.value_type === 'number_unit' ? [...(a.allowed_units ?? [])].sort((x, y) => Number(y.id === a.default_unit) - Number(x.id === a.default_unit)).map(u => String(u.name ?? u.id)) : [] }
        }) }
    }
  }
  const salida: Comprobada[] = [], cola = [...rows]
  await Promise.all(Array.from({ length: 6 }, async () => { for (let r = cola.shift(); r; r = cola.shift()) salida.push(await una(r)) }))
  return salida
}

// ── ¿Ya está en la otra cuenta? ──
/** Lo mismo que normal(), en SQL. */
const NORMAL = (c: string) => `lower(btrim(regexp_replace(COALESCE(${c}, ''), '\\s+', ' ', 'g')))`
/** SQL (sobre ml_catalogo m): la publicación NO está en la cuenta $n, ni por copia, ni por vínculo, ni por SKU, ni por título. */
export const sqlFaltaEn = (n: number) => `(m.conexion_id <> $${n}
  AND ${NORMAL('m.titulo')} NOT IN (SELECT ${NORMAL('d.titulo')} FROM ml_catalogo d WHERE d.conexion_id = $${n})
  AND (${NORMAL('m.sku')} = '' OR ${NORMAL('m.sku')} NOT IN (SELECT ${NORMAL('d.sku')} FROM ml_catalogo d WHERE d.conexion_id = $${n}))
  AND m.item_id NOT IN (SELECT c.origen_item FROM ml_publicaciones_copias c JOIN ml_catalogo d ON d.item_id = c.nuevo_item WHERE c.destino_id = $${n})
  AND SUBSTRING(m.item_id FROM 4) NOT IN (
    SELECT split_part(a.ml_code, ':', 1) FROM product_ml_codes a JOIN product_ml_codes b ON b.product_id = a.product_id AND b.is_active
      JOIN ml_catalogo d ON SUBSTRING(d.item_id FROM 4) = split_part(b.ml_code, ':', 1) AND d.conexion_id = $${n}
    WHERE a.is_active))`

export interface FilaDuplicar {
  item_id: string; titulo: string; cuenta: string; precio: number | null; moneda: string | null; disponible: number; variantes: number
  thumbnail: string | null; vinculada: boolean
  /** Por qué no se marca sola: ya está allá, repetida con otra de la lista, o no se puede (bloqueada). */
  aviso: { tipo: 'esta' | 'repetida' | 'bloqueada'; texto: string; item?: string } | null
}

export async function revisarDuplicar(db: Pool, destino: { id: number; nickname: string }, ids: string[]): Promise<FilaDuplicar[]> {
  const nums = ids.map(i => i.slice(3))
  const [{ rows }, { rows: alla }, { rows: cods }, { rows: copias }] = await Promise.all([
    db.query(`SELECT m.item_id, m.titulo, m.precio::float AS precio, m.moneda, m.disponible, m.thumbnail, m.sku, m.conexion_id, k.nickname AS cuenta,
                     COALESCE(jsonb_array_length(m.variantes), 0) AS variantes
              FROM ml_catalogo m JOIN ml_conexiones k ON k.id = m.conexion_id AND k.estado = 'activa' WHERE m.item_id = ANY($1::text[]) ORDER BY m.titulo`, [ids]),
    db.query(`SELECT item_id, titulo, sku FROM ml_catalogo WHERE conexion_id = $1`, [destino.id]),
    db.query(`SELECT a.num, a.product_id, (SELECT MIN(d.item_id) FROM product_ml_codes b JOIN ml_catalogo d ON SUBSTRING(d.item_id FROM 4) = split_part(b.ml_code, ':', 1)
                      AND d.conexion_id = $2 WHERE b.is_active AND b.product_id = a.product_id) AS alla
              FROM (SELECT DISTINCT split_part(ml_code, ':', 1) AS num, product_id FROM product_ml_codes WHERE is_active AND split_part(ml_code, ':', 1) = ANY($1::text[])) a`, [nums, destino.id]),
    db.query(`SELECT c.origen_item, c.nuevo_item FROM ml_publicaciones_copias c JOIN ml_catalogo d ON d.item_id = c.nuevo_item
              WHERE c.destino_id = $1 AND c.origen_item = ANY($2::text[])`, [destino.id, ids]),
  ])
  const porTitulo = new Map(alla.map(d => [normal(d.titulo), d.item_id as string]))
  const porSku = new Map(alla.filter(d => normal(d.sku)).map(d => [normal(d.sku), d.item_id as string]))
  const copiada = new Map(copias.map(c => [c.origen_item as string, c.nuevo_item as string]))
  const vistos = new Map<string, string>()
  return rows.map(r => {
    const suyos = cods.filter(c => c.num === r.item_id.slice(3))
    const claves = [`t:${normal(r.titulo)}`, ...(normal(r.sku) ? [`s:${normal(r.sku)}`] : []), ...suyos.map(c => `p:${c.product_id}`)]
    const previa = claves.map(c => vistos.get(c)).find(Boolean)
    const esta: [string, string] | null = copiada.has(r.item_id) ? ['ya la duplicaste', copiada.get(r.item_id)!]
      : suyos.find(c => c.alla) ? ['mismo producto', suyos.find(c => c.alla)!.alla as string]
      : porSku.has(normal(r.sku)) && normal(r.sku) ? ['mismo SKU', porSku.get(normal(r.sku))!]
      : porTitulo.has(normal(r.titulo)) ? ['mismo título', porTitulo.get(normal(r.titulo))!] : null
    const aviso: FilaDuplicar['aviso'] = r.conexion_id === destino.id ? { tipo: 'bloqueada', texto: `Es de ${destino.nickname}` }
      : esta ? { tipo: 'esta', texto: `Ya está en ${destino.nickname} (${esta[0]})`, item: esta[1] }
      : previa ? { tipo: 'repetida', texto: 'Mismo producto que otra de esta lista', item: previa } : null
    if (!aviso) for (const c of claves) vistos.set(c, r.item_id)
    return { item_id: r.item_id, titulo: r.titulo, cuenta: r.cuenta, precio: r.precio, moneda: r.moneda, disponible: r.disponible,
             variantes: r.variantes, thumbnail: r.thumbnail, vinculada: suyos.length > 0, aviso }
  })
}

/** SQL (sobre ml_catalogo m): copia recién duplicada que sigue pausada y nadie activó ni dio por revisada (mig 245). */
export const SQL_COPIA_PENDIENTE = `(m.estado <> 'active' AND EXISTS (SELECT 1 FROM ml_publicaciones_copias c WHERE c.nuevo_item = m.item_id AND c.revisada_at IS NULL))`
/** De cuál salió: { at, origen, cuenta }, o NULL si no está pendiente. */
export const SQL_COPIA = `CASE WHEN m.estado <> 'active' THEN (SELECT json_build_object('at', c.creado_at, 'origen', c.origen_item, 'cuenta',
    (SELECT k2.nickname FROM ml_catalogo o JOIN ml_conexiones k2 ON k2.id = o.conexion_id WHERE o.item_id = c.origen_item))
  FROM ml_publicaciones_copias c WHERE c.nuevo_item = m.item_id AND c.revisada_at IS NULL ORDER BY c.id DESC LIMIT 1) END`

/** Copias pedidas hoy (hechas o en cola) en una cuenta, para el tope diario. */
export async function copiasDeHoy(db: Pool, destino: number) {
  const { rows: [r] } = await db.query(
    `SELECT COUNT(*)::int AS n FROM ml_pub_lote_items i JOIN ml_pub_lotes l ON l.id = i.lote_id
     WHERE l.tipo = 'duplicar' AND (l.parametros->>'destino')::int = $1 AND l.creado_at >= CURRENT_DATE AND i.estado IN ('ok', 'pendiente', 'procesando')`, [destino])
  return r.n as number
}

// ── La cola (lib/colaML.ts) ──
const espera = (ms: number) => new Promise(r => setTimeout(r, ms))
const FALTA_SABER = (cuenta: string) => `Se cortó justo al crearla y no se sabe si quedó: búscala en ${cuenta} antes de repetirla (no se intentó otra vez para no crear dos)`

export async function procesarItemDuplicar(db: Pool, l: LoteTarea, it: ItemTarea): Promise<ResultadoTarea> {
  const p = l.parametros as unknown as ParametrosDuplicar
  const { rows: [dest] } = await db.query(`SELECT id, nickname FROM ml_conexiones WHERE id = $1 AND estado = 'activa'`, [p.destino])
  if (!dest) return { estado: 'error', mensaje: 'La cuenta de destino ya no está conectada' }
  const cerrada = await cuentaDeVacaciones(db, dest.id)
  if (cerrada) return { estado: 'saltada', mensaje: cerrada }

  const { rows: [ya] } = await db.query(
    `SELECT id, estado, nuevo_item FROM ml_publicaciones_copias WHERE lote_id = $1 AND origen_item = $2`, [it.lote_id, it.item_id])
  if (ya && !ya.nuevo_item && ya.estado !== 'rechazada') {
    await db.query(`UPDATE ml_publicaciones_copias SET estado = 'dudosa' WHERE id = $1`, [ya.id])
    return { estado: 'error', mensaje: FALTA_SABER(dest.nickname) }
  }
  const { rows: [org] } = await db.query(
    `SELECT m.conexion_id FROM ml_catalogo m JOIN ml_conexiones k ON k.id = m.conexion_id AND k.estado = 'activa' WHERE m.item_id = $1`, [it.item_id])
  if (!org) return { estado: 'error', mensaje: 'La original ya no está en una cuenta conectada' }

  let orig: ItemOrigen
  try { orig = await mlFetch<ItemOrigen>(db, org.conexion_id, `/items/${it.item_id}?include_attributes=all`) }
  catch (e) { return { estado: 'error', mensaje: `No se pudo leer la original: ${e instanceof Error ? e.message : e}` } }

  const avisos: string[] = []
  let nuevo: { id: string; permalink?: string; variations?: ItemOrigen['variations'] }
  if (ya?.nuevo_item) {   // ya creada en una pasada que se cortó: solo se termina lo que faltaba
    nuevo = await mlFetch(db, dest.id, `/items/${ya.nuevo_item}`)
  } else {
    if (orig.status !== 'active' && orig.status !== 'paused') return { estado: 'saltada', mensaje: 'La original está finalizada o en revisión de MercadoLibre' }
    if (orig.catalog_listing) return { estado: 'saltada', mensaje: 'Es una publicación de catálogo: esas no se duplican' }
    const { rows: [fila] } = await db.query(
      `INSERT INTO ml_publicaciones_copias (lote_id, origen_item, destino_id, user_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (empresa_id, lote_id, origen_item) DO UPDATE SET estado = 'creando' RETURNING id`, [it.lote_id, it.item_id, dest.id, l.user_id])
    const opc = { titulo: it.datos.titulo as string | undefined, precio: it.datos.precio as number | undefined, pct: p.pct, stock: p.stock,
                  atributos: it.datos.atributos as DatoPuesto[] | undefined }
    const crear = (fotosPorUrl: boolean) => mlFetch<typeof nuevo>(db, dest.id, '/items', { method: 'POST', unaVez: true, body: armarCopia(orig, { ...opc, fotosPorUrl }).body })
    try {
      try { nuevo = await crear(false) }
      catch (e) {
        // Las fotos se pasan por su id; si ML no las encuentra, las copia desde su dirección (la más grande).
        if (e instanceof ErrorML && e.status === 400 && causasDe(e).some(c => /picture/i.test(`${c.code} ${c.message}`))) nuevo = await crear(true)
        else throw e
      }
    } catch (e) {
      if (e instanceof ErrorML && e.status < 500) {   // ML dijo que no: seguro que no se creó
        await db.query(`UPDATE ml_publicaciones_copias SET estado = 'rechazada' WHERE id = $1`, [fila.id])
        return { estado: 'error', mensaje: e.status === 429 ? e.message : motivoRechazo(e, orig, leerRechazo(e).faltan.length ? await nombresDe(db, dest.id, orig.category_id) : undefined) }
      }
      await db.query(`UPDATE ml_publicaciones_copias SET estado = 'dudosa' WHERE id = $1`, [fila.id])
      registrarError({ origen: 'ml', modulo: 'stock', ruta: 'duplicar', mensaje: `Alta de copia sin confirmar: ${e instanceof Error ? e.message : e}` })
      return { estado: 'error', mensaje: FALTA_SABER(dest.nickname) }
    }
    await db.query(`UPDATE ml_publicaciones_copias SET estado = 'creada', nuevo_item = $2 WHERE id = $1`, [fila.id, nuevo.id])
    if (orig.original_price != null && !opc.precio) avisos.push(`La original está en promoción: la copia usa el precio de lista (${orig.original_price.toLocaleString('de-DE')}${p.pct ? ` ${p.pct > 0 ? '+' : ''}${p.pct}%` : ''}), sin la promoción`)
    if (armarCopia(orig, opc).sinStock) avisos.push('La original no tiene stock: la copia quedó con 1, ajústalo antes de activarla')
  }

  // Pausada cuanto antes (recién creada, ML a veces responde «conflict» un momento).
  let pausada = false
  for (let i = 0; i < 4 && !pausada; i++) {
    if (i) await espera(1200 * i)
    pausada = await mlFetch<{ status?: string }>(db, dest.id, `/items/${nuevo.id}`, { method: 'PUT', body: { status: 'paused' } }).then(() => true).catch(() => false)
  }
  if (!pausada) avisos.unshift('OJO: no se pudo pausar y puede estar ACTIVA: revísala ya')

  if (!await copiarDescripcion(db, org.conexion_id, dest.id, it.item_id, nuevo.id)) avisos.push('La descripción no se copió: ponla antes de activarla')
  const compat = await mlFetch<{ products?: unknown[] }>(db, org.conexion_id, `/items/${it.item_id}/compatibilities`).catch(() => null)
  if (compat?.products?.length) avisos.push('Los vehículos compatibles no se copian: agrégalos en MercadoLibre')
  const vinculo = await copiarVinculos(db, it.item_id, nuevo.id, dest.nickname, orig.variations, nuevo.variations, l.user_id)
  if (vinculo.faltan) avisos.push(`${vinculo.faltan} ${vinculo.faltan === 1 ? 'variante quedó' : 'variantes quedaron'} sin vincular`)
  await refrescarItems(db, dest.id, [nuevo.id]).catch(e => console.error('[duplicar] catálogo', nuevo.id, e))
  return { estado: 'ok', mensaje: avisos.join(' · ') || null,
           resultado: { nuevo: nuevo.id, permalink: nuevo.permalink ?? null, pausada, vinculada: vinculo.hechos > 0 } }
}

/** La misma descripción. Un encabezado, condiciones o pie guardado SOLO para la cuenta de origen no se lleva a la otra. */
async function copiarDescripcion(db: Pool, conOrigen: number, conDestino: number, origen: string, nuevo: string) {
  try {
    const texto = (await mlFetch<{ plain_text?: string }>(db, conOrigen, `/items/${origen}/description`).catch(e => {
      if (e instanceof ErrorML && e.status === 404) return { plain_text: '' }   // la original no tiene
      throw e
    })).plain_text ?? ''
    if (!texto.trim()) return true
    const [psO, psD] = [await plantillasDe(db, conOrigen), await plantillasDe(db, conDestino)]
    const s = await separacionDe(db, origen, conOrigen, texto, psO)
    const sirve = (id: number | null) => psD.find(x => x.id === id) ?? null
    const partes = { encabezadoId: sirve(s.encabezadoId)?.id ?? null, pieId: sirve(s.pieId)?.id ?? null, condicionesId: sirve(s.condicionesId)?.id ?? null, cuerpo: s.cuerpo }
    const final = s.separada ? componer(sirve(s.encabezadoId)?.texto, s.cuerpo, sirve(s.pieId)?.texto, sirve(s.condicionesId)?.texto) : texto
    if (!final.trim()) return true
    const ruta = `/items/${nuevo}/description`
    try { await mlFetch(db, conDestino, ruta, { method: 'POST', body: { plain_text: final } }) }
    catch { await mlFetch(db, conDestino, `${ruta}?api_version=2`, { method: 'PUT', body: { plain_text: final } }) }   // ya tenía una (retomada)
    if (s.separada) await guardarSeparacion(db, nuevo, conDestino, partes, final).catch(e => console.error('[duplicar] separación', nuevo, e))
    return true
  } catch (e) { console.error('[duplicar] descripción', origen, nuevo, e instanceof Error ? e.message : e); return false }
}

/** La copia queda vinculada a los mismos productos (entera, por variante, «trae N u.» y kits) y «pausada a mano». */
export async function copiarVinculos(db: Pool, origen: string, nuevo: string, cuenta: string, vsO: ItemOrigen['variations'], vsN: ItemOrigen['variations'], userId: number | null) {
  const { rows } = await db.query<{ product_id: number; ml_code: string; unidades: number; titulo: string | null; combo_revisado: boolean; kit: boolean }>(
    `SELECT product_id, ml_code, unidades, titulo, combo_revisado, kit FROM product_ml_codes WHERE is_active AND split_part(ml_code, ':', 1) = $1 ORDER BY id`, [origen.slice(3)])
  const porVariante = rows.filter(r => r.ml_code.includes(':'))
  const nuevas = new Map((vsN ?? []).map(v => [claveVariante(v.attribute_combinations), v.id]))
  let hechos = 0, faltan = 0
  for (const r of porVariante.length ? porVariante : rows) {   // con vínculos por variante, el viejo de la publicación entera no vale (lib/vinculoEntero.ts)
    const vid = r.ml_code.split(':')[1]
    const v = vid ? vsO?.find(x => String(x.id) === vid) : null
    const nv = v ? nuevas.get(claveVariante(v.attribute_combinations)) : null
    if (vid && !nv) { faltan++; continue }
    const { rowCount } = await db.query(
      `INSERT INTO product_ml_codes (product_id, ml_account, ml_code, is_active, unidades, titulo, combo_revisado, kit, vinculado_por, vinculado_at, pausa_mano_at, pausa_mano_por, pausa_mano_motivo)
       SELECT $1::int, $2, $3::varchar, TRUE, $4, $5, $6, $7, $8::int, NOW(), NOW(), $8::int, 'Duplicada: revisar y activar'
       WHERE NOT EXISTS (SELECT 1 FROM product_ml_codes x WHERE x.is_active AND x.product_id = $1::int AND x.ml_code = $3::varchar)`,
      [r.product_id, cuenta, `${nuevo.slice(3)}${nv ? `:${nv}` : ''}`, r.unidades, r.titulo, r.combo_revisado, r.kit, userId])
    if (rowCount) hechos++
  }
  return { hechos, faltan }
}
