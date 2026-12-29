// ¿Usó de verdad el Inventario Completo durante la prueba? (29-12-2026, el dueño). Muchos lo prenden solo para mirar: si
// Mi plan les propone Completo de entrada, el precio los espanta por algo que no usaron. Se decide por lo que hicieron:
// productos cargados Y además (una venta registrada O movimientos de stock en 3 días distintos). Importar una vez no cuenta.
import { conEmpresa, dbGlobal } from '@/lib/db'
import { registrarError } from '@/lib/errores'
import type { Country } from '@/lib/types'

export const DIAS_MOVIMIENTO = 3
export interface UsoInventario { productos: boolean; venta: boolean; dias: number }
export type PruebaInventario = 'usado' | 'sin_usar'

export const esUsoReal = (u: UsoInventario) => u.productos && (u.venta || u.dias >= DIAS_MOVIMIENTO)

/** Mira todas las empresas de la organización; basta con que una lo use. Si no se pudo medir, 'usado': se propone
 *  Completo como siempre (peor sería que alguien que lo usa pague de menos y lo pierda sin querer). */
export async function usoInventario(organizacionId: number): Promise<PruebaInventario> {
  try {
    const { rows } = await dbGlobal().query<{ id: number; country: Country }>(
      `SELECT id, country FROM empresas WHERE organizacion_id = $1 AND is_active ORDER BY id`, [organizacionId])
    for (const e of rows) {
      const u = await conEmpresa(e.id, e.country, async db => (await db.query<UsoInventario>(
        `SELECT EXISTS (SELECT 1 FROM products) AS productos, EXISTS (SELECT 1 FROM sales) AS venta,
                (SELECT COUNT(DISTINCT created_at::date)::int FROM inventory_movements) AS dias`)).rows[0])
      if (esUsoReal(u)) return 'usado'
    }
    return 'sin_usar'
  } catch (err) {
    console.error('[uso inventario]', organizacionId, err instanceof Error ? err.message : err)
    registrarError({ origen: 'servidor', ruta: '/mi-plan', mensaje: `No se pudo medir el uso de Inventario: ${err instanceof Error ? err.message : String(err)}`, stack: err instanceof Error ? err.stack : null })
    return 'usado'
  }
}
