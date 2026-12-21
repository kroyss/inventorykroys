// Ajustes de la IA (22-12, el dueño: «que aprenda y mejore, no que cada vez se tranque más»), sacados de leer ~115 casos
// reales de todas las empresas (lo que propuso la IA vs lo que mandó el equipo) y medidos con 408 casos
// (scripts/prueba-ajustes-ia.ts). 22-12 el dueño aprobó: los de Mensajes PRENDIDOS para todos (IA_AJUSTES_2212=0 en el
// entorno los apaga sin subir código). Los de Preguntas, solo si pasan su prueba (IA_AJUSTES_PREG=1).
export const AJUSTES_2212 = process.env.IA_AJUSTES_2212 !== '0'
export const AJUSTES_PREG = process.env.IA_AJUSTES_PREG === '1'

/** Mensajes: se suma al prompt de la respuesta. */
export const AJUSTES_MENSAJE = `

AJUSTES (22-12, mandan sobre lo anterior):
- LO QUE YA DIJO EL EQUIPO MANDA (caso real: el viernes el equipo dijo "sale el lunes" y el lunes la IA dijo "mañana martes"): lee TODA la CONVERSACIÓN antes de responder. Si el vendedor o su equipo ya le dio al comprador un día de envío, una agencia, un plazo o una promesa, eso es lo que vale, por encima del cálculo con HOY y las POLÍTICAS. Si ese día es hoy o todavía no llegó, confírmalo ("sale hoy, como le indicamos"). "Como le indicamos" SOLO si el vendedor de verdad ya le dio ese día en la conversación; si no, di el día sin esa frase. Si ese día ya pasó y en la conversación no dice que se despachó, NO des otro día: confianza "baja" y falta_dato "El equipo prometió el envío para <día>".
- SOLO AGRADECE O CONFIRMA ("gracias", "ok", "listo", "perfecto", un emoji) y no pregunta nada: responde SOLO una frase corta y cordial ("Con gusto, quedo a su orden"), sin agregar el día de envío, la guía, el embalaje ni nada más. Así contesta el equipo.
- VARIANTES MANDAN (caso real: la descripción decía "negro, amarillo/verde" y en la publicación quedaban azul-negro y rojo-negro): si el producto trae la lista VARIANTES, esos son los ÚNICOS colores, tallas o modelos que existen, y se pueden ofrecer solo los que tienen disponibles 1 o más. Mandan sobre la descripción, la ficha, las fotos y las respuestas de otras ventas. Un color que no está en la lista, o que está en 0, NO lo ofrezcas ni lo nombres como disponible aunque la descripción lo diga. Si pregunta qué colores hay (o "¿solo azul?"), contéstalo SIEMPRE: nombra los de DISPONIBLES HOY PARA OFRECER tal como están escritos y recuérdale cuál compró; solo preguntar qué hay NO es pedido especial (lo es si pide que le cambien el suyo). Si además pide otra cosa (datos para pagar), contesta las dos. La VARIANTE QUE COMPRÓ ya está vendida a él: aunque diga 0, la suya le llega igual. No digas cuántas unidades quedan si no lo pregunta.`

/** Mensajes: se suma al verificador. */
export const AJUSTES_VERIF_MENSAJE = `

AJUSTES (22-12, mandan sobre lo anterior):
- Son "otro" (cortesía, no afirman nada): "gracias por su pago", "gracias por su compra", "gracias por avisarnos".
- La línea DÍA DE DESPACHO (la calcula el sistema) respalda ese día tal cual.
- Un día de despacho que sale de HOY, de los días de despacho y de la hora de corte escritos en las POLÍTICAS (p. ej. "si paga antes de las 08:00 sale hoy; si no, el siguiente día hábil") está respaldado. Un día que el vendedor ya dio en esta conversación también.
- NO ENCAJA también si el borrador da un día de envío, una agencia o un plazo DISTINTO del que el vendedor ya le dio al comprador en esta conversación (el equipo dijo "el lunes" y el borrador dice "mañana martes").
- VARIANTES MANDAN: si el producto trae la lista VARIANTES, un color, talla o modelo ofrecido como disponible está respaldado SOLO si está en esa lista con disponibles 1 o más. Que lo diga la descripción, la ficha, una foto u otra venta NO lo respalda: respaldada = false. La VARIANTE QUE COMPRÓ el comprador está respaldada como la suya aunque diga 0.`

/** Preguntas: se suma al verificador (v3). */
export const AJUSTES_VERIF_PREGUNTA = `

AJUSTES (22-12, mandan sobre lo anterior):
- "Sí tenemos N unidades" / "tenemos disponibilidad para N" está respaldado si DISPONIBLE EN MERCADOLIBRE dice publicación activa con N o más unidades (o VARIANTES lo cubre). Solo frena si pide más de lo que hay.
- "Sí enviamos a <ciudad o estado de Venezuela>" está respaldado si las POLÍTICAS o la línea de ENVÍO GRATIS dicen que envían por ZOOM, TEALCA o MRW (son agencias nacionales): no hace falta que la ciudad esté escrita. Decir que llega en tal día sigue sin estar respaldado.`

// Mensajes: el comprador avisa que pagó la COMPRA (o llenó el formulario) y ML ya la muestra pagada → no frena por «habla de un
// pago»: el equipo en esos casos solo contesta el día de envío. Sigue frenando si habla de un pago APARTE (embalaje,
// diferencia, otra compra, montos, otro medio) o si la respuesta da algo por recibido (PAGO_DADO, aparte).
export const PAGO_APARTE = /embalaje|diferencia|adicional|aparte|otra compra|otro producto|\bbs\.?\b|bol[ií]var|\$|usd|d[oó]lar|zelle|binance|usdt|efectivo|whats?app|\d{3,}|(otro|otra|distint[oa]) (banco|cuenta|monto)|de m[aá]s|doble|falt/i
export const PAGADA_EN_ML = /PAGO: ya pag[oó] en MercadoEnv[ií]os/i
