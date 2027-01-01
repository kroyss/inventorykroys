// Cadena de Por confirmar (01-01-2027): la lógica pura. npx esbuild scripts/sim-cadena-ventas.ts --bundle --platform=node | node -
import { faltan, mover, reanudar, type Cadena } from '../lib/cadenaVentas'
let mal = 0
const ok = (n: string, a: unknown, b: unknown) => { const c = JSON.stringify(a) === JSON.stringify(b); console.log(c ? 'OK ' : 'MAL', n, c ? '' : `${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); if (!c) mal++ }
const c = (i: number, hechas: string[] = []): Cadena<{ numero: string }> => ({ filas: 'abcde'.split('').map(numero => ({ numero })), i, pausada: false, hechas: hechas.map(numero => ({ numero, id: 1, procesada: true })) })
ok('sigue en orden', mover(c(0, ['a']), 1, null), 1)
ok('salta las ya hechas', mover(c(0, ['a', 'b', 'c']), 1, null), 3)
ok('salta la que registró otra persona', mover(c(0, ['a']), 1, new Set(['c', 'd', 'e'])), 2)
ok('al final no da la vuelta', mover(c(4, ['e']), 1, null), -1)
ok('anterior', mover(c(3, ['c']), -1, null), 1)
ok('sin anterior', mover(c(0), -1, null), -1)
ok('faltan incluye las saltadas', faltan(c(4, ['a', 'c', 'e']), null), [1, 3])
ok('seguir: primero hacia adelante', reanudar(c(2, ['a', 'c']), null), 3)
ok('seguir al final: la primera saltada', reanudar(c(4, ['a', 'c', 'e']), null), 1)
ok('todo hecho', reanudar(c(4, ['a', 'b', 'c', 'd', 'e']), null), -1)
console.log(mal ? `${mal} MAL` : 'TODO OK'); process.exit(mal ? 1 : 0)
