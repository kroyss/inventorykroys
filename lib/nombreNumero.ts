// Cómo se llama un número de WhatsApp en pantalla y en los avisos (30-12, mig. 244): el nombre que le puso la empresa
// («Ventas») o, si no le puso, el teléfono. Sin base ni secretos: lo usan el navegador y el servidor.
export interface ConNombre { etiqueta?: string | null; numero?: string | null; nombre?: string | null }
export const ETIQUETA_MAX = 30
/** Corto, para la lista de chats y el filtro: «Ventas» o «+58 412-…». */
export const nombreNumero = (n: ConNombre) => n.etiqueta || n.numero || n.nombre || 'Número'
/** Con el teléfono al lado: «Ventas (+58 412-…)». */
export const nombreYNumero = (n: ConNombre) => n.etiqueta && n.numero ? `${n.etiqueta} (${n.numero})` : nombreNumero(n)
