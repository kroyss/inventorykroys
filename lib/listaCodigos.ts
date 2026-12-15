// 15-12 (el dueño): pegar en un buscador varios números de publicación (los que salen de Reponer, con o sin MLV/MCO,
// separados por espacio, coma o salto de línea) = mostrar exactamente esas publicaciones. Lo usan Promociones y Mis
// publicaciones. Devuelve los números (solo dígitos, sin repetir) o null si la búsqueda no es una lista de códigos.
export const MAX_CODIGOS = 200

export function listaCodigos(q: string): string[] | null {
  const partes = q.trim().split(/[\s,;]+/).filter(Boolean)
  if (partes.length < 2 || !partes.every(p => /^(ml[a-z])?\d{6,}$/i.test(p))) return null
  return [...new Set(partes.map(p => p.replace(/\D/g, '')))].slice(0, MAX_CODIGOS)
}

/** Solo los dígitos de un item_id (MLV123 → 123), para comparar con la lista. */
export const numeroItem = (id: string) => id.replace(/\D/g, '')

/** «3 de 12 no se encontraron: 861715162, 747874705, …» (o null si estaban todos). */
export function avisoNoEncontrados(pedidos: string[], noEncontrados: string[], donde: string) {
  if (!noEncontrados.length) return null
  const muestra = noEncontrados.slice(0, 15).join(', ') + (noEncontrados.length > 15 ? ', …' : '')
  return `${noEncontrados.length} de ${pedidos.length} no se encontraron ${donde}: ${muestra}`
}
