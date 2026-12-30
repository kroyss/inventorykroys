import type { Pool } from 'pg'
import { listaCodigos } from '@/lib/listaCodigos'
import { sqlFaltaEn } from '@/lib/duplicarML'

// Filtro de la lista de Publicaciones (ml_catalogo de las cuentas conectadas): lo usan la lista y las acciones en
// lote («todas las de esta búsqueda»).
export interface FiltroPublicaciones { q?: string; cuenta?: number | null; cuentas?: number[] | null; estado?: string | null
  /** 29-12 (Duplicar): solo las que NO están en esta cuenta. */
  faltaEn?: number | null }

export function whereFiltro(f: FiltroPublicaciones) {
  const where = [`k.estado = 'activa'`]
  const args: unknown[] = []
  const q = (f.q ?? '').trim().slice(0, 3000)
  const lista = listaCodigos(q)   // 15-12: varios números pegados (de Reponer) = exactamente esas publicaciones
  if (lista) {
    args.push(lista)
    where.push(`regexp_replace(m.item_id, '[^0-9]', '', 'g') = ANY($${args.length}::text[])`)
  } else if (q) {
    const numero = q.replace(/[^0-9]/g, '')
    args.push(numero.length >= 6 ? numero : '-', `%${q}%`)
    const a = args.length
    where.push(`(regexp_replace(m.item_id, '[^0-9]', '', 'g') = $${a - 1} OR m.titulo ILIKE $${a} OR m.sku ILIKE $${a})`)
  }
  if (f.cuenta) { args.push(f.cuenta); where.push(`m.conexion_id = $${args.length}`) }
  // 08-12 (mig. 216/217): las cuentas que el usuario ve (lib/cuentaVista.ts); null = todas.
  if (f.cuentas) { args.push(f.cuentas); where.push(`m.conexion_id = ANY($${args.length}::int[])`) }
  if (f.estado === 'active' || f.estado === 'paused') { args.push(f.estado); where.push(`m.estado = $${args.length}`) }
  if (f.faltaEn) { args.push(f.faltaEn); where.push(sqlFaltaEn(args.length)) }
  return { sql: `FROM ml_catalogo m JOIN ml_conexiones k ON k.id = m.conexion_id WHERE ${where.join(' AND ')}`, args }
}

export const MAX_SELECCION = 3000

/** Las publicaciones elegidas: una lista de ids o «todas las de esta búsqueda» (hasta MAX_SELECCION).
 *  `cuentaVista` (08-12, mig. 216/217): con cuentas ocultas, «todas las de esta búsqueda» son solo las de las visibles,
 *  igual que la lista que se ve (si no, una acción en lote tocaría también las otras cuentas). */
export async function seleccion(db: Pool, s: { items?: string[]; filtro?: FiltroPublicaciones }, cuentaVista: number[] | null = null) {
  if (s.items?.length) {
    const { rows } = await db.query(
      `SELECT m.item_id, m.titulo, m.precio::float AS precio, m.moneda, m.conexion_id, k.nickname AS cuenta, m.estado
       FROM ml_catalogo m JOIN ml_conexiones k ON k.id = m.conexion_id
       WHERE k.estado = 'activa' AND m.item_id = ANY($1::text[]) ORDER BY m.titulo`, [s.items.slice(0, MAX_SELECCION)])
    return rows
  }
  const w = whereFiltro(cuentaVista ? { ...(s.filtro ?? {}), cuentas: cuentaVista } : s.filtro ?? {})
  const { rows } = await db.query(
    `SELECT m.item_id, m.titulo, m.precio::float AS precio, m.moneda, m.conexion_id, k.nickname AS cuenta, m.estado
     ${w.sql} ORDER BY m.titulo LIMIT ${MAX_SELECCION}`, w.args)
  return rows
}
