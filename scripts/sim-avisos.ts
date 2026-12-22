// Prueba de cuándo se avisa un vencimiento (lib/diasHabiles.ts), sin base: npx tsx scripts/sim-avisos.ts
import { cuandoVence, diaCorreo, enAviso, esUrgente, inicioAviso } from '../lib/diasHabiles'
let mal = 0
const ok = (t: string, a: unknown, b: unknown) => { const v = a === b; if (!v) mal++; console.log(v ? '✓' : '✗', t, v ? '' : `→ ${a} ≠ ${b}`) }
// Semana del lunes 04-01-2027. vence → [primer día del aviso, primer día urgente, día del correo]
const casos: [string, string, string, string, string][] = [
  ['lunes',     '2027-01-11', '2027-01-06', '2027-01-08', '2027-01-08'],
  ['martes',    '2027-01-12', '2027-01-07', '2027-01-11', '2027-01-08'],
  ['miércoles', '2027-01-13', '2027-01-08', '2027-01-12', '2027-01-08'],
  ['jueves',    '2027-01-14', '2027-01-11', '2027-01-13', '2027-01-11'],
  ['viernes',   '2027-01-15', '2027-01-12', '2027-01-14', '2027-01-12'],
  ['sábado',    '2027-01-16', '2027-01-13', '2027-01-15', '2027-01-13'],
  ['domingo',   '2027-01-17', '2027-01-13', '2027-01-15', '2027-01-14'],
]
const mas = (f: string, n: number) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
for (const [d, v, ini, urg, correo] of casos) {
  ok(`${d}: empieza a avisar`, inicioAviso(v), ini)
  let u = mas(v, -10); while (!esUrgente(v, u)) u = mas(u, 1)
  ok(`${d}: urgente desde`, u, urg)
  ok(`${d}: correo`, diaCorreo(v), correo)
  ok(`${d}: el día antes de empezar no avisa`, enAviso(v, mas(ini, -1)), false)
  ok(`${d}: el mismo día avisa`, enAviso(v, v) && esUrgente(v, v), true)
  ok(`${d}: vencido ya no`, enAviso(v, mas(v, 1)) || esUrgente(v, mas(v, 1)), false)
  // Quien entra viernes y vuelve lunes lo ve al menos un día hábil antes de vencer.
  ok(`${d}: como mucho 5 días corridos`, Date.parse(v) - Date.parse(ini) <= 5 * 864e5, true)
}
ok('texto hoy', cuandoVence('2027-01-11', '2027-01-11'), 'hoy')
ok('texto mañana', cuandoVence('2027-01-11', '2027-01-10'), 'mañana')
ok('texto viernes → lunes', cuandoVence('2027-01-11', '2027-01-08'), 'el lunes')
ok('texto por vencer', cuandoVence('2027-01-11', '2027-01-06'), 'el 11/01')
ok('cruza el año', inicioAviso('2027-01-01'), '2026-12-29')
console.log(mal ? `FALLÓ: ${mal}` : 'TODO OK'); process.exit(mal ? 1 : 0)
