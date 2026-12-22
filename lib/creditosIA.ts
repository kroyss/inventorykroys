// Reparto de los créditos de IA (22-12-2026, migración 234). Dos saldos:
//   · del plan   → cada entrega vence al terminar su período (ia_creditos.vence); se usan primero, la que vence antes.
//   · guardados  → comprados, regalados y los que ya se tenían: no vencen; se usan cuando no queda ninguno del plan.
// No se marca nada al gastar: el saldo se calcula de lo entregado y de lo usado EN CADA TRAMO de tiempo (ia_uso), así una
// respuesta solo puede salir de una entrega que ya existía y no había vencido en ese momento.
// Sin entregas con vencimiento da lo mismo que antes (mig. 156): todo lo otorgado menos todo lo usado.

export interface Entrega { creditos: number; /** epoch ms */ desde: number; /** epoch ms, ya no sirve desde aquí; null = no vence */ hasta: number | null }
export interface Reparto {
  /** Lo que queda y lo que traían las entregas del plan vigentes; hasta = la que vence primero con saldo (o la última). */
  plan: { quedan: number; total: number; hasta: number; /** cada entrega vigente con saldo, la que vence antes primero */ lotes: { quedan: number; hasta: number }[] } | null
  /** Lo que queda de lo que no vence. */
  guardados: number
}

/** Los momentos en que cambia qué entregas sirven (ordenados, sin repetir). El uso se suma por tramo entre ellos. */
export function cortes(entregas: Entrega[]): number[] {
  const s = new Set<number>()
  for (const e of entregas) if (e.hasta != null) { s.add(e.desde); s.add(e.hasta) }
  return [...s].sort((a, b) => a - b)
}

/** usos[i] = lo usado en el tramo i: 0 = antes del primer corte, i = desde cortes[i-1] hasta el siguiente. */
export function repartir(entregas: Entrega[], usos: number[], ahora: number): Reparto {
  const c = cortes(entregas)
  const conFin = entregas.filter(e => e.hasta != null).map(e => ({ ...e, hasta: e.hasta as number, queda: e.creditos }))
    .sort((a, b) => a.hasta - b.hasta || a.desde - b.desde)
  let fuera = 0   // lo que no cupo en las del plan: sale de los guardados
  usos.forEach((n, i) => {
    let falta = n
    if (i > 0) for (const e of conFin) {
      if (!falta) break
      if (e.desde > c[i - 1] || e.hasta <= c[i - 1]) continue
      const toma = Math.min(e.queda, falta)
      e.queda -= toma; falta -= toma
    }
    fuera += falta
  })
  const vivas = conFin.filter(e => e.desde <= ahora && e.hasta > ahora)
  const guardados = entregas.filter(e => e.hasta == null).reduce((a, e) => a + e.creditos, 0)
  return {
    plan: vivas.length ? {
      quedan: vivas.reduce((a, e) => a + e.queda, 0), total: vivas.reduce((a, e) => a + e.creditos, 0),
      lotes: vivas.filter(e => e.queda > 0).map(e => ({ quedan: e.queda, hasta: e.hasta })),
      hasta: (vivas.find(e => e.queda > 0) ?? vivas[vivas.length - 1]).hasta,
    } : null,
    guardados: Math.max(0, guardados - fuera),
  }
}
