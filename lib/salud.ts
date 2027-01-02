// Colores de la RENTABILIDAD (14-11-2026, el dueño): 3 niveles configurables por empresa en Productos → Costos ML.
//   Sana      ≥ rentab_sano      (verde,   por defecto 25 %)
//   Ajustada  ≥ rentab_ajustado  (naranja, por defecto 0 %)
//   Pérdida   por debajo         (rojo)
// Se miden sobre la RENTABILIDAD SOBRE COSTO = ganancia (después de comisión, envío, cambio y costo) ÷ costo del producto.
// No es el recargo (lo que se le suma al costo para el precio). Una sola fuente para ficha, catálogo, cascada y simuladores.
// Antes (mismo 14-11) eran sobre la venta, en `margen_sano`/`margen_ajustado`: si la empresa no tiene las claves nuevas,
// se convierten (m sobre venta = m ÷ (1 − m) sobre costo) para que ningún producto cambie de color.

export interface Umbrales { sano: number; ajustado: number }
export type Nivel = 'sano' | 'ajustado' | 'perdida'

export const UMBRALES_DEFECTO: Umbrales = { sano: 25, ajustado: 0 }

export const AYUDA_RENTABILIDAD = 'El recargo es lo que le sumas al costo. La rentabilidad es lo que de verdad te queda después de MercadoLibre' +
  ' (y del cambio en Venezuela). Los dos se miden sobre lo que te costó el producto: 45 % = ganas $45 por cada $100 que pusiste en mercancía.'

/** % sobre la venta → % sobre el costo (la misma ganancia). */
export const ventaACosto = (m: number) => m >= 99 ? 9900 : Math.round(m / (100 - m) * 1000) / 10

export function umbralesDe(ml: Record<string, string> | null | undefined): Umbrales {
  const v = (k: string) => { const x = parseFloat(ml?.[k] ?? ''); return isNaN(x) ? null : x }
  const viejo = (k: string) => { const x = v(k); return x == null ? null : ventaACosto(x) }
  const sano = v('rentab_sano') ?? viejo('margen_sano') ?? UMBRALES_DEFECTO.sano
  const ajustado = Math.min(v('rentab_ajustado') ?? viejo('margen_ajustado') ?? UMBRALES_DEFECTO.ajustado, sano)
  return { sano, ajustado }
}

export const nivelDe = (m: number, u: Umbrales): Nivel => m >= u.sano ? 'sano' : m >= u.ajustado ? 'ajustado' : 'perdida'

export const NIVEL: Record<Nivel, { nombre: string; icono: string; texto: string; fondo: string; barra: string }> = {
  sano:     { nombre: 'Sana',     icono: '✅', texto: 'text-bien-texto-suave', fondo: 'bg-bien-fondo border-bien-linea-media', barra: 'accent-bien-solido' },
  ajustado: { nombre: 'Ajustada', icono: '⚠️', texto: 'text-alerta-texto-suave',  fondo: 'bg-alerta-fondo border-alerta-linea-media',   barra: 'accent-alerta-vivo' },
  perdida:  { nombre: 'Pérdida',  icono: '🔴', texto: 'text-problema-texto-suave',     fondo: 'bg-problema-fondo border-problema-linea-media',         barra: 'accent-problema-solido' },
}

export const colorRentab = (m: number, u: Umbrales) => NIVEL[nivelDe(m, u)].texto
