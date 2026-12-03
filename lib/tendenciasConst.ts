// Constantes de Tops y Tendencias (lib/tendenciasML.ts) que usan también las pantallas (sin imports de servidor).
export const TOPS = [10, 20, 50, 100] as const
/** Contra qué se compara el mes en Tendencias (el primero es el de por defecto). */
export const BASES = { prom3: 'Promedio de los 3 meses anteriores', mes: 'Mes anterior', anio: 'Mismo mes del año pasado' } as const
export type BaseTendencia = keyof typeof BASES
/** Unidades mínimas en alguno de los dos lados para entrar a Tendencias (menos que eso es ruido). */
export const MIN_TENDENCIA = 3
export type ListaTendencia = 'suben' | 'bajan' | 'nuevas' | 'dejaron'
