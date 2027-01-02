// Colores de los gráficos y barras que se pintan por código (un <canvas> no entiende las clases de globals.css).
// Único lugar donde se escriben: el día del modo oscuro se cambian aquí.
export const GRAFICO = {
  ventas: '#2a78d6', ganancia: '#1f9d63', anterior: '#b5b5b0',
  ventasLavado: ['rgba(42,120,214,0.16)', 'rgba(42,120,214,0)'], gananciaLavado: ['rgba(235,104,52,0.16)', 'rgba(235,104,52,0)'],
  ventasRelleno: 'rgba(42,120,214,0.08)',
  referencias: ['#d4d4cf', '#a3a39e'], referenciaExtra: '#d1d5db',
  fondo: '#fff', cifra: '#262626', cifraSuave: '#737373', eje: '#8a8a85', rejilla: 'rgba(0,0,0,0.05)',
  globo: 'rgba(23,23,23,0.94)', globoPie: '#d4d4d4',
} as const
/** Barra de bonos: tramo cumplido y punto de inicio sin ventas. */
export const BARRA_BONO = { lleno: '#22c55e', vacio: '#d1d5db' } as const
/** Medidor de «Recargo sobre costo». */
export const MEDIDOR = { sinNivel: '#737373', sano: '#059669', ajustado: '#ea580c', bajo: '#dc2626' } as const
