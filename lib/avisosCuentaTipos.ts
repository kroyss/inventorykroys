// Un aviso de la cuenta, como DATO (22-12-2026): de aquí salen la franja, la tarjeta del Inicio y el panel de la campana.
//  · urgente = algo ya se detuvo o se detiene si no hace nada hoy → franja (una sola) + panel
//  · pronto  = por vencer → tarjeta en Inicio (se cierra por hoy) + panel
//  · info    = solo panel
export type NivelAviso = 'urgente' | 'pronto' | 'info'
export interface AvisoCuenta {
  id: string
  nivel: NivelAviso
  orden: number                 // menor = más importante
  icono: 'reloj' | 'desconectado' | 'ia' | 'listo'
  titulo: string
  corto?: string                // título para el celular
  detalle?: string              // consecuencia, muy corta
  accion?: { texto: string; corto?: string; href: string }
  sinPermiso?: boolean          // lo resuelve el administrador
  creditos?: { quedan: number; total: number }
  ofertaAutomatizaciones?: string   // fecha hasta la que la tendría gratis
  cerrado?: boolean             // cerró la tarjeta por hoy
}
export const porOrden = (a: AvisoCuenta, b: AvisoCuenta) => a.orden - b.orden
