// Simulación de Kits en Stock vs inventario (24-11, mig 198): filasStockML con una base falsa.
// Uso: npx tsx scripts/sim-kits.ts
import { filasStockML } from '@/lib/stockConML'

type Fila = Record<string, unknown>
const base = { sin_sincronizar: false, combo_revisado: true, estado: 'active', precio: 20, variantes: null, actualizado_at: null,
  pausa_mano_at: null, pausa_mano_por: null, pausa_mano_motivo: null, sin_fisico_at: null, sin_fisico_por: null, peso: 0.1 }
let id = 1
const pub = (product_id: number, code: string, stock: number, ml_code: string, cuenta: string, disponible: number, extra: Fila = {}): Fila => ({
  ...base, product_id, code, name: code, stock, codigo_id: id++, ml_code, cuenta, unidades: 1, item_id: `MLV${ml_code}`, titulo: ml_code,
  disponible, kit: false, kit_n: null, ...extra })

async function correr(nombre: string, rows: Fila[]) {
  const db = { query: async (sql: string) => ({ rows: /FROM products p/.test(sql) && /product_ml_codes m/.test(sql) ? rows : [] }) }
  const filas = await filasStockML(db as never, 'VE')
  console.log(`\n== ${nombre}`)
  for (const f of filas) {
    console.log(`${f.code} stock ${f.stock} publicable ${f.publicable}`)
    for (const p of f.pubs) console.log(`   ${p.item_id} ${p.cuenta} hoy ${p.ml_disponible} → ${p.objetivo}${p.reactivar ? ' (reactivar)' : ''}${p.kit ? ` kit con ${p.kit.con.map(c => c.code).join('+')}${p.kit.incompleto ? ' INCOMPLETO' : ''}` : ''}${p.compartida ? ' compartida' : ''}`)
  }
}

async function main() {
const kit = (n: number, extra: Fila = {}) => ({ kit: true, kit_n: n, ...extra })
await correr('Kit 4 colores: negra 10, cian 3, magenta 5, amarilla 4 (reserva 2) + sueltas', [
  pub(1, 'NEGRA', 10, '100', 'A', 4), pub(1, 'NEGRA', 10, '900', 'A', 0, kit(4)),
  pub(2, 'CIAN', 3, '200', 'A', 2), pub(2, 'CIAN', 3, '900', 'A', 0, kit(4)),
  pub(3, 'MAGENTA', 5, '300', 'A', 2), pub(3, 'MAGENTA', 5, '900', 'A', 0, kit(4)),
  pub(4, 'AMARILLA', 4, '400', 'A', 1), pub(4, 'AMARILLA', 4, '900', 'A', 0, kit(4)),
])
await correr('Kit con un producto desactivado (kit_n 3, vienen 2)', [
  pub(1, 'NEGRA', 10, '900', 'A', 3, kit(3)), pub(2, 'CIAN', 10, '900', 'A', 3, kit(3)),
])
await correr('Kit pausado con stock: se reactiva', [
  pub(1, 'NEGRA', 10, '900', 'A', 0, kit(2, { estado: 'paused' })), pub(2, 'CIAN', 10, '900', 'A', 0, kit(2, { estado: 'paused' })),
])
await correr('Kit 2 negras + 1 cian (trae 2 u. de negra)', [
  pub(1, 'NEGRA', 12, '900', 'A', 0, kit(2, { unidades: 2 })), pub(2, 'CIAN', 12, '900', 'A', 0, kit(2)),
])
}
main()
