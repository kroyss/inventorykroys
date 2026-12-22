// Prueba del reparto de créditos de IA (mig. 234), sin base: npx tsx scripts/sim-creditos.ts
import { readFileSync } from 'fs'
import { cortes, repartir, type Entrega } from '../lib/creditosIA'
import { textoCreditos } from '../lib/correosSistema'
import { nivelCreditos } from '../lib/ia'
import { CUOTAS_IA, creditosMejora, creditosPago, descuentoPlan, montoPlan } from '../lib/planes'

let mal = 0
const ok = (t: string, a: unknown, b: unknown) => { const v = JSON.stringify(a) === JSON.stringify(b); if (!v) mal++; console.log(v ? '✓' : '✗', t, v ? '' : `→ ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`) }
// usos = [momento, cantidad]; mismo reparto por tramos que width_bucket en SQL.
const calc = (e: Entrega[], usos: [number, number][], ahora: number) => {
  const c = cortes(e), u = Array<number>(c.length + 1).fill(0)
  for (const [t, n] of usos) u[c.filter(x => x <= t).length] += n
  const r = repartir(e, u, ahora); return [r.plan?.quedan ?? null, r.guardados]
}
const G = (creditos: number, desde = 0): Entrega => ({ creditos, desde, hasta: null })
const P = (creditos: number, desde: number, hasta: number): Entrega => ({ creditos, desde, hasta })
ok('sin cuota = igual que antes', calc([G(500), G(1000, 5)], [[3, 600]], 10), [null, 900])
ok('sin cuota, pasado de saldo → 0', calc([G(500)], [[3, 510]], 10), [null, 0])
ok('lo usado antes del arranque sale de lo guardado', calc([G(1500), P(1000, 10, 40)], [[5, 700]], 11), [1000, 800])
ok('primero el plan', calc([G(800), P(1000, 10, 40)], [[15, 300]], 20), [700, 800])
ok('se acaba el plan → guardados', calc([G(800), P(1000, 10, 40)], [[15, 1300]], 20), [0, 500])
ok('vence el plan: guardados intactos', calc([G(800), P(1000, 10, 40)], [[15, 300]], 41), [null, 800])
ok('después de vencer sale de guardados', calc([G(800), P(1000, 10, 40)], [[15, 300], [45, 100]], 50), [null, 700])
ok('renueva antes: conviven, gasta la que vence antes', calc([P(1000, 10, 40), P(1000, 35, 70)], [[15, 300], [36, 200]], 37), [1500, 0])
ok('renueva antes: cada parte con su fecha', repartir([P(1000, 10, 40), P(1000, 35, 70)], [0, 500, 0, 0, 0], 37).plan?.lotes, [{ quedan: 500, hasta: 40 }, { quedan: 1000, hasta: 70 }])
ok('al vencer la vieja queda la nueva entera', calc([P(1000, 10, 40), P(1000, 35, 70)], [[15, 300], [36, 200]], 41), [1000, 0])
ok('renueva tarde: cuota nueva completa', calc([G(50), P(1000, 10, 40), P(1000, 60, 90)], [[15, 900]], 61), [1000, 50])
ok('recarga con plan vigente', calc([P(500, 10, 40), G(500, 20)], [[15, 500], [25, 100]], 30), [0, 400])
ok('justo en el corte ya no sirve la vencida', calc([G(10), P(100, 10, 40)], [[40, 5]], 40), [null, 5])
ok('trimestral = 3 meses', creditosPago('automatizaciones', 1, 'trimestral'), 3000)
ok('mejora 15 días: mitad de la diferencia', creditosMejora('automatizaciones', 'completo', 1, 15), 500)
ok('mejora hacia abajo no resta', creditosMejora('completo', 'esencial', 1, 15), 0)
ok('Fundador 20/30, normal 0/10', [descuentoPlan(true, 'mensual'), descuentoPlan(true, 'trimestral'), descuentoPlan(false, 'mensual'), descuentoPlan(false, 'trimestral')], [20, 30, 0, 10])
ok('montos $15', [montoPlan('automatizaciones', 1, 'mensual', true).total, montoPlan('automatizaciones', 1, 'trimestral', true).total, montoPlan('automatizaciones', 1, 'trimestral', false).total], [12, 31.5, 40.5])
const niv = (quedan: number, limite: number, vencido = false) => nivelCreditos({ periodo: 'saldo', quedan, limite, vencido })
ok('avisos: 11 % nada, 10 % poco, 0 agotado, vencido nada', [niv(110, 1000), niv(100, 1000), niv(0, 1000), niv(0, 0, true)], [null, 'poco', 'agotado', null])
for (const n of ['poco', 'agotado'] as const) { const t = textoCreditos(n, 'Tienda <X>', 150); console.log('  ', t.asunto, '|', t.parrafos.join(' ')); ok('escapa el nombre', t.parrafos[0].includes('Tienda &lt;X&gt;'), true) }
const sql = readFileSync('scripts/creditos-arranque-234.sql', 'utf8')
for (const [p, l] of Object.entries(CUOTAS_IA)) ok(`arranque = CUOTAS_IA (${p})`, new RegExp(`'${p}'\\s+THEN ARRAY\\[${l.join(', ')}\\]`).test(sql), true)
console.log(mal ? `${mal} MAL` : 'Todo bien'); process.exit(mal ? 1 : 0)
