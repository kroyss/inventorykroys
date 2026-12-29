// Precio del Programa Despegue por fecha (29-12): npx tsx scripts/sim-precio-despegue.ts
import { precioDespegue } from '../lib/despegue'
import { currentDate } from '../lib/tz'
let mal = 0
const ok = (n: string, c: boolean) => { console.log(c ? 'OK ' : 'MAL', n); if (!c) mal++ }
const p = (f: string) => { const x = precioDespegue(f); return `${x.precio}/${x.normal}/${x.promo?.hasta ?? '-'}` }
ok('hoy en promo', p('2026-12-29') === '99/119/28 de febrero')
ok('28-02 todavía en promo', p('2027-02-28') === '99/119/28 de febrero')
ok('01-03 precio normal sin promo', p('2027-03-01') === '119/119/-')
ok('2028 sigue normal', p('2028-01-15') === '119/119/-')
// La medianoche es la de Venezuela (UTC−4), no la del servidor.
const real = Date
const enFecha = (iso: string) => { globalThis.Date = class extends real { constructor(...a: []) { super(...(a.length ? a : [iso] as unknown as [])) } } as DateConstructor
  try { return p(currentDate('America/Caracas')) } finally { globalThis.Date = real } }
ok('23:59 del 28-02 en Caracas: promo', enFecha('2027-03-01T03:59:00Z').startsWith('99'))
ok('00:00 del 01-03 en Caracas: normal', enFecha('2027-03-01T04:00:00Z').startsWith('119'))
console.log(mal ? `${mal} FALLAS` : 'TODO OK'); process.exit(mal ? 1 : 0)
