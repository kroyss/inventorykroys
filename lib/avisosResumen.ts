// Resumen de «Mis avisos en Telegram» en una línea (Mi cuenta, 30-11-2026): cuántos avisos tiene prendidos de los que
// puede recibir y el horario de silencio. Sin dependencias de servidor: lo usan /api/mi-cuenta y la pantalla (al
// cambiar un interruptor el resumen de la sección se actualiza solo). Misma lista que las filas de MisAvisosClient.

interface Prefs {
  desconectada: boolean; pregunta: boolean; mensaje: boolean; negativa: boolean; contradictoria: boolean
  concreta_sola: boolean; agotada: boolean; vende_de_mas: boolean; tienes_no_vendes: boolean; promos: boolean
  resumen: boolean; cierre: boolean; silencio: boolean; silencio_desde: number; silencio_hasta: number
}
interface Disponibles {
  desconectada: boolean; pregunta: boolean; mensaje: boolean; negativa: boolean; stock: boolean
  vende?: boolean; sinFisico?: boolean; promos: boolean
}

export interface ResumenAvisos { activos: number; total: number; silencio: [number, number] | null }

export function resumenAvisos(p: Prefs, d: Disponibles): ResumenAvisos {
  const filas: [boolean, boolean][] = [
    [d.desconectada, p.desconectada], [d.pregunta, p.pregunta], [d.mensaje, p.mensaje],
    [d.negativa, p.negativa], [d.negativa, p.contradictoria], [d.negativa, p.concreta_sola],
    [d.stock, p.agotada], [!!(d.vende || d.sinFisico), p.vende_de_mas], [!!d.vende, p.tienes_no_vendes],
    [d.promos, p.promos], [true, p.resumen], [true, p.cierre],
  ]
  const visibles = filas.filter(([ve]) => ve)
  return {
    activos: visibles.filter(([, on]) => on).length,
    total: visibles.length,
    silencio: p.silencio ? [p.silencio_desde, p.silencio_hasta] : null,
  }
}
