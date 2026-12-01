// Entrega personal ya pagada (01-12-2026, mig 205, pedido de SHOPIT_VE). Sin imports: lo usan Otra agencia, Retiros,
// Despachos (manifiestos, Guías Tealca y otras agencias) y Stock, sin crear dependencias circulares.
/** Nombre fijo de la «agencia»: así la reconocen el lote de Despachos, los manifiestos (no va), Guías Tealca y otras
 *  agencias (no va) y Retiros (sí va). */
export const ENTREGA_PERSONAL = 'ENTREGA PERSONAL'
/** SQL: la etiqueta `e` de despacho_etiquetas es una entrega personal (no la transporta nadie). */
export const SQL_ES_ENTREGA = (e: string) => `(${e}.carrier = 'AGENCIA' AND ${e}.agencia = '${ENTREGA_PERSONAL}')`

/** Lo escrito en «agencia» que en realidad es un retiro personal (01-12): no se crea una agencia falsa con su manifiesto. */
export const esTextoRetiro = (s: string) =>
  /^(RETIRO|RETIRA|ENTREGA|ENTREGO|PERSONAL|EN PERSONA)( (PERSONAL|EN PERSONA|EN TIENDA|EN LOCAL))?$/
    .test(s.replace(/\s+/g, ' ').trim().toUpperCase())
