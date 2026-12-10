// Prueba del lector de fechas de Facebook (lib/marketplacePC.ts). Uso: npx tsx scripts/sim-fechas-fb.ts
import { fechaDeFacebook as f } from '../lib/marketplacePC'
const hoy = '2026-12-10'   // jueves
const casos: [string, string | null][] = [
  ['18 de septiembre de 2026, 2:13 pm', '2026-09-18 14:13'],
  ['18 de septiembre de 2026, 2:13 p. m.', '2026-09-18 14:13'],
  ['September 18, 2026 at 2:13 PM', '2026-09-18 14:13'],
  ['10 de diciembre, 11:05', '2026-12-10 11:05'],
  ['28 de diciembre, 9:00', '2025-12-28 09:00'],
  ['miércoles 13:30', '2026-12-09 13:30'],
  ['Mié 1:30 pm', '2026-12-09 13:30'],
  ['jueves 7:18', '2026-12-03 07:18'],
  ['Wed 1:30 PM', '2026-12-09 13:30'],
  ['ayer 9:10', '2026-12-09 09:10'],
  ['7:18am', '2026-12-10 07:18'],
  ['7:18 a. m.', '2026-12-10 07:18'],
  ['12:05 am', '2026-12-10 00:05'],
  ['13:45', '2026-12-10 13:45'],
  ['algo raro', null],
]
let mal = 0
for (const [t, esperado] of casos) {
  const r = f(t, hoy)
  if (r !== esperado) { mal++; console.log('MAL', JSON.stringify(t), '→', r, 'esperado', esperado) }
}
console.log(mal ? `${mal} mal` : `OK ${casos.length} casos`)
process.exit(mal ? 1 : 0)
