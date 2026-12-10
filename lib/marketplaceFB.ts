// Publicaciones → Marketplace (10-12-2026, mig. 221, módulo marketplace_fb; en prueba solo SolucionesMC VE).
// Llevar una publicación de MercadoLibre a Facebook Marketplace. Meta NO tiene API para publicar en Marketplace (solo
// para clasificados de Europa), así que: el sistema arma el borrador (título, precio, descripción, fotos) y la extensión
// «Asistente de Marketplace» (tools/asistente-marketplace) llena el formulario de Facebook en el Chrome del vendedor. La
// persona elige categoría y estado y toca Publicar: nada se publica solo ni en masa (eso hace bloquear cuentas).
// Estados: borrador → abierto (se abrió en Facebook) → publicado (la persona confirma) → quitado.
// Agotada en ML (disponible 0 o publicación cerrada) estando publicada → aviso para quitarla de Marketplace.
import type { Pool } from 'pg'
import { mlFetch, type ErrorML } from '@/lib/ml'
import { cuentaDe, type ItemML } from '@/lib/publicacionesML'

export type EstadoFB = 'borrador' | 'abierto' | 'publicado' | 'quitado'
export const MAX_FOTOS_FB = 10        // Facebook Marketplace acepta hasta 10 fotos por artículo
export const MAX_TITULO_FB = 100
export const MAX_DESC_FB = 5000

/** Lo que la extensión pudo llenar en Facebook (lo manda al terminar; se muestra en la fila). */
export interface LlenadoFB {
  at: string
  ok: string[]          // titulo · precio · descripcion · fotos
  fallo: string[]       // lo que no encontró o no pudo poner (se avisa: nada falla en silencio)
  fotos: number         // cuántas fotos subió
  fotosFallidas: number // cuántas no pudo bajar de ML
  version: string | null
}

export interface FilaFB {
  id: number
  item_id: string
  titulo: string
  precio: number
  moneda: string | null
  descripcion: string
  fotos: string[]
  estado: EstadoFB
  fb_url: string | null
  llenado: LlenadoFB | null
  updated_at: string
  publicado_at: string | null
  // De ML ahora (ml_catalogo): para el aviso de agotada
  ml_titulo: string | null
  ml_precio: number | null
  ml_disponible: number | null
  ml_estado: string | null
  ml_permalink: string | null
  cuenta: string | null
  /** Publicada en Facebook y ya no hay en ML (0 disponible o la publicación no está activa). */
  agotada: boolean
}

export interface Candidata { item_id: string; titulo: string; precio: number | null; moneda: string | null; disponible: number; cuenta: string; permalink: string | null }

const agotadaSQL = `(f.estado IN ('publicado', 'abierto') AND (c.item_id IS NULL OR c.disponible <= 0 OR c.estado IS DISTINCT FROM 'active'))`

export async function listarFB(db: Pool): Promise<FilaFB[]> {
  const { rows } = await db.query(
    `SELECT f.id, f.item_id, f.titulo, f.precio::float AS precio, f.moneda, f.descripcion, f.fotos, f.estado, f.fb_url, f.llenado,
            f.updated_at, f.publicado_at,
            c.titulo AS ml_titulo, c.precio::float AS ml_precio, c.disponible AS ml_disponible, c.estado AS ml_estado,
            c.permalink AS ml_permalink, k.nickname AS cuenta,
            ${agotadaSQL} AS agotada
     FROM fb_marketplace f
     LEFT JOIN ml_catalogo c ON c.item_id = f.item_id
     LEFT JOIN ml_conexiones k ON k.id = c.conexion_id
     ORDER BY ${agotadaSQL} DESC,
              CASE f.estado WHEN 'abierto' THEN 0 WHEN 'borrador' THEN 1 WHEN 'publicado' THEN 2 ELSE 3 END,
              f.updated_at DESC`)
  return rows.map(r => ({
    ...r,
    fotos: Array.isArray(r.fotos) ? r.fotos : [],
    updated_at: new Date(r.updated_at).toISOString(),
    publicado_at: r.publicado_at ? new Date(r.publicado_at).toISOString() : null,
  }))
}

/** Cuántas están publicadas en Facebook y ya se agotaron en ML (numerito de la pestaña). */
export async function agotadasFB(db: Pool): Promise<number> {
  const { rows: [r] } = await db.query(
    `SELECT count(*)::int AS n FROM fb_marketplace f LEFT JOIN ml_catalogo c ON c.item_id = f.item_id WHERE ${agotadaSQL}`)
  return r?.n ?? 0
}

/** Publicaciones activas de ML con stock que todavía no están en Marketplace (para elegir). */
export async function buscarCandidatas(db: Pool, texto: string): Promise<Candidata[]> {
  const t = texto.trim()
  const esItem = /^M[A-Z]{2}\d{6,15}$/i.test(t)
  const { rows } = await db.query(
    `SELECT c.item_id, c.titulo, c.precio::float AS precio, c.moneda, c.disponible, k.nickname AS cuenta, c.permalink
     FROM ml_catalogo c JOIN ml_conexiones k ON k.id = c.conexion_id AND k.estado = 'activa'
     WHERE c.estado = 'active' AND c.disponible > 0
       AND NOT EXISTS (SELECT 1 FROM fb_marketplace f WHERE f.item_id = c.item_id AND f.estado <> 'quitado')
       AND ($1 = '' OR ${esItem ? 'upper(c.item_id) = upper($1)' : `c.titulo ILIKE '%' || $1 || '%'`})
     ORDER BY c.titulo
     LIMIT 30`, [t])
  return rows
}

/** Arma (o rearma, si estaba quitada) el borrador desde la publicación de ML tal como está AHORA en ML.
 *  La descripción va sin el encabezado y el pie guardados de ML (traen cosas de ML: MercadoEnvíos, reputación…) si
 *  la publicación ya está separada en partes; si no, el texto completo para que la persona lo recorte. */
export async function crearBorrador(db: Pool, itemId: string, userId: number | null):
  Promise<{ ok: true; id: number; yaEstaba: boolean } | { ok: false; error: string }> {
  const cuenta = await cuentaDe(db, itemId)
  if (!cuenta) return { ok: false, error: 'Esa publicación no es de tus cuentas conectadas (o la cuenta está desconectada)' }
  const { rows: [ya] } = await db.query(`SELECT id, estado FROM fb_marketplace WHERE item_id = $1`, [itemId])
  if (ya && ya.estado !== 'quitado') return { ok: true, id: ya.id, yaEstaba: true }

  const it = await mlFetch<ItemML>(db, cuenta.id, `/items/${encodeURIComponent(itemId)}`)
  const desc = await mlFetch<{ plain_text?: string }>(db, cuenta.id, `/items/${encodeURIComponent(itemId)}/description`)
    .catch((e: ErrorML) => { console.warn('[marketplace] sin descripción de ML', itemId, e?.message); return { plain_text: '' } })
  const { rows: [sep] } = await db.query(`SELECT cuerpo FROM ml_item_descripcion WHERE item_id = $1 AND cuerpo IS NOT NULL`, [itemId])
  const descripcion = String(sep?.cuerpo ?? desc.plain_text ?? '').trim().slice(0, MAX_DESC_FB)
  const fotos = (it.pictures ?? []).map(p => p.secure_url ?? p.url ?? '').filter(Boolean).slice(0, MAX_FOTOS_FB)
  const titulo = it.title.slice(0, MAX_TITULO_FB)

  const { rows: [r] } = await db.query(
    `INSERT INTO fb_marketplace (item_id, titulo, precio, moneda, descripcion, fotos, estado, creado_por)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, 'borrador', $7)
     ON CONFLICT (empresa_id, item_id) DO UPDATE SET
       titulo = EXCLUDED.titulo, precio = EXCLUDED.precio, moneda = EXCLUDED.moneda, descripcion = EXCLUDED.descripcion,
       fotos = EXCLUDED.fotos, estado = 'borrador', fb_url = NULL, llenado = NULL, updated_at = NOW(),
       abierto_at = NULL, publicado_at = NULL, quitado_at = NULL
     RETURNING id`,
    [itemId, titulo, it.price, it.currency_id, descripcion, JSON.stringify(fotos), userId])
  return { ok: true, id: r.id, yaEstaba: false }
}
