// Qué tareas de la cola de MercadoLibre (lib/colaML.ts) puede ver cada usuario (08-11-2026): las de las secciones
// que tiene. Publicaciones → descripción/precio/lectura; Promociones → promoción.
import { puede } from '@/lib/permisos'
import { tieneModulo } from '@/lib/modulos'

type Usuario = { role?: import('@/lib/types').UserRole; permisos?: string[]; modulos?: string[]; country?: string } | null | undefined

/** Modo vacaciones (22-12, mig 235): el permiso de editar publicaciones, con el módulo Publicaciones o, si la empresa no lo
 *  tiene (SolucionesMC CO), con Inventario: ahí el botón sale en Stock vs inventario. */
export const puedeVacaciones = (u: Usuario) =>
  tieneModulo(u, 'preguntas') && (tieneModulo(u, 'publicaciones') || tieneModulo(u, 'inventario')) && puede(u, 'editar_publicaciones')

/** Duplicar publicaciones en otra cuenta (29-12, mig 243): [VE] por ahora solo SolucionesMC (módulo). */
export const puedeDuplicar = (u: Usuario) => u?.country === 'VE' && tieneModulo(u, 'duplicar_publicaciones') && tieneModulo(u, 'publicaciones')
  && tieneModulo(u, 'preguntas') && puede(u, 'editar_publicaciones')

export function tiposPermitidos(u: Usuario): string[] {
  const t: string[] = []
  if (tieneModulo(u, 'publicaciones') && tieneModulo(u, 'preguntas') && puede(u, 'editar_publicaciones')) t.push('descripcion', 'precio', 'leer', 'estado')   // 18-11: pausar/activar desde Mis publicaciones
  if (u?.country === 'VE' && tieneModulo(u, 'promociones') && puede(u, 'promociones') && puede(u, 'ver_productos')) t.push('promocion')
  if (puedeDuplicar(u)) t.push('duplicar')
  // 18-11: Stock en ML por la cola (mig 185, más de 10 publicaciones): quien puede cambiar el stock ve su avance.
  if (tieneModulo(u, 'inventario') && tieneModulo(u, 'preguntas') && puede(u, 'ver_inventario') && puede(u, 'reponer_stock')) t.push('stock', 'estado')
  return [...new Set(t)]
}
