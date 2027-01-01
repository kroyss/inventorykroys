// Registrar ventas de ML una tras otra (01-01-2027, el dueño): la lógica pura de la cadena de Por confirmar.
// La cola se congela al abrir la primera (el orden que se ve en la lista); cada venta la revisa y la guarda una persona.
export interface Hecha { numero: string; id: number; procesada: boolean }
export interface Cadena<F extends { numero: string }> { filas: F[]; i: number; hechas: Hecha[]; pausada: boolean }

/** `vivas`: los números que siguen en la lista (otra persona pudo registrar alguno entre tanto); null = no se sabe. */
const libre = <F extends { numero: string }>(c: Cadena<F>, k: number, vivas: Set<string> | null) =>
  !c.hechas.some(h => h.numero === c.filas[k].numero) && (!vivas || vivas.has(c.filas[k].numero))

/** La próxima hacia adelante (1) o hacia atrás (-1); -1 si no hay más en esa dirección. Nunca da la vuelta. */
export function mover<F extends { numero: string }>(c: Cadena<F>, paso: 1 | -1, vivas: Set<string> | null) {
  for (let k = c.i + paso; k >= 0 && k < c.filas.length; k += paso) if (libre(c, k, vivas)) return k
  return -1
}
/** Las que quedan sin registrar (saltadas incluidas). */
export const faltan = <F extends { numero: string }>(c: Cadena<F>, vivas: Set<string> | null) =>
  c.filas.map((_, k) => k).filter(k => libre(c, k, vivas))
/** Para «Seguir»: la próxima hacia adelante desde donde iba o, si no hay, la primera que se saltó. */
export function reanudar<F extends { numero: string }>(c: Cadena<F>, vivas: Set<string> | null) {
  const q = faltan(c, vivas)
  return q.find(k => k >= c.i) ?? q[0] ?? -1
}
