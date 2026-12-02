/**
 * «Otra agencia» (29-11, el dueño · mig 200). Ventas de MercadoLibre que el comprador pide enviar por MRW, Domesa u
 * otra agencia (cobro a destino o pagado en origen): no llenan el formulario de MercadoEnvíos, así que antes no
 * entraban a Pagos ME ni a Despachos y les seguían llegando los recordatorios de pago.
 *
 * Desde Mensajes (o Por confirmar, para corregir) se crea un pedido en `me_pagos` con origen = 'agencia':
 *   carrier = AGENCIA normalizada · envio_metodo = Cobro a destino / Pagado en origen · envio_opcion = Otra agencia
 *   guia_path = la etiqueta que arma el servicio de etiquetas · comprobante_path = imagen del chat o archivo subido.
 * Con eso, lo de siempre funciona solo: los recordatorios se cortan (ven el pedido en me_pagos), Pagos ME lo muestra
 * para verificar y `conectarVenta` mete la etiqueta en el lote de Despachos (carrier AGENCIA).
 * Sin el módulo Pagos ME el pedido nace verificado (el pago se vio en el chat) y entra directo a Despachos.
 */
import type { Pool, PoolClient } from 'pg'
import { etiquetaAgencia, remitenteConfigurado, sha256 } from '@/lib/despachos'
import { conectarVenta, guardarArchivoME, lotePendiente } from '@/lib/pagosME'
import { leerMiIA, MI_IA_KEY } from '@/lib/miIA'
import { ENTREGA_PERSONAL, esTextoRetiro } from '@/lib/entregaPersonal'
import { archivarPagos, pagoAnterior } from '@/lib/pagosQuitados'
export { ENTREGA_PERSONAL, SQL_ES_ENTREGA } from '@/lib/entregaPersonal'

/** 'entrega' (01-12, mig 205, pedido de SHOPIT_VE): ENTREGA PERSONAL ya pagada: el comprador pagó antes y pasa a buscarlo. */
export type Cobro = 'destino' | 'origen' | 'casillero' | 'entrega'
/** Lo que se guarda en me_pagos.envio_metodo (destino/origen = los textos del portal de MercadoEnvíos; no cambiarlos:
 *  Costos ML filtra por 'Cobro a destino'). */
export const COBRO_TEXTO: Record<Cobro, string> = { destino: 'Cobro a destino', origen: 'Pagado en origen', casillero: 'Casillero', entrega: 'Entrega personal' }
/** Cómo se muestra (01-12, el dueño: «Cobro Destino», «Pagado en Origen», «Casillero»). */
export const COBRO_ETIQUETA: Record<Cobro, string> = { destino: 'Cobro Destino', origen: 'Pagado en Origen', casillero: 'Casillero', entrega: 'Pagó antes' }
export const COBROS = ['destino', 'origen', 'casillero', 'entrega'] as const
export const leerCobro = (x: unknown): Cobro => x === 'origen' || x === 'casillero' || x === 'entrega' ? x : 'destino'
const MOTIVO_RETIRO = 'Está marcada como retiro personal (quítalo en Mensajes si va por agencia)'
export const OPCION_AGENCIA = 'Otra agencia'
export const MAX_DATOS = 600

/** «mrw », «Mrw» y «MRW» son la misma agencia (y caen en el mismo manifiesto). */
export function normalizarAgencia(s: string) {
  return s.replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 40)
}

export interface PedidoAgencia {
  id: number; agencia: string; cobro: Cobro; datos: string
  verificacion: 'pendiente' | 'valido' | 'invalido'; impresa: boolean; comprobante: boolean
  /** 29-11: se marcó «Pago ya confirmado» (verificado sin comprobante): quién lo confirmó. */
  confirmadoPor: string | null
}

export interface EstadoAgencia {
  /** Se puede crear (o editar) el pedido de otra agencia en esta venta. */
  disponible: boolean
  motivo: string | null
  pedido: PedidoAgencia | null
  sugerencias: string[]
  /** Marcada como retiro personal (paga al retirar) y sin pedido: solo se puede pasar a «Entrega personal · ya pagó». */
  soloEntrega: boolean
  /** 02-12 (mig 207): sin pedido, el pago de un pedido anterior que se quitó (con comprobante o verificado): al
   *  guardar se usa ese, sin pedir el comprobante otra vez. */
  pagoAnterior?: { comprobante: boolean; verificado: boolean; quitadoAt: string; quitadoPor: string | null; agencia: string | null } | null
}

/** La venta de ML del chat (pack o venta suelta): su cuenta y si sigue vigente. */
async function ventaML(db: Pick<Pool, 'query'>, pack: string) {
  const { rows: [o] } = await db.query(
    `SELECT o.id::text AS id, o.estado, o.fecha, o.conexion_id, x.nickname AS cuenta
     FROM ml_ordenes o JOIN ml_conexiones x ON x.id = o.conexion_id
     WHERE COALESCE(o.pack_id, o.id) = $1::bigint ORDER BY o.id LIMIT 1`, [pack])
  return o as { id: string; estado: string | null; fecha: string; conexion_id: number; cuenta: string } | undefined
}

/** Agencias ocultadas de los atajos (× en el chip, 01-12): por empresa. Vuelven solas si se usan otra vez. */
const OCULTAS_KEY = 'agencias_ocultas'
async function leerOcultas(db: Pick<Pool, 'query'>): Promise<string[]> {
  const { rows: [r] } = await db.query(`SELECT value FROM app_settings WHERE key = $1`, [OCULTAS_KEY])
  try { const v = JSON.parse(r?.value ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] }
  catch { return [] }
}
async function guardarOcultas(db: Pick<Pool, 'query'>, lista: string[]) {
  await db.query(
    `INSERT INTO app_settings (key, value) VALUES ($1, $2) ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value`,
    [OCULTAS_KEY, JSON.stringify([...new Set(lista)].slice(0, 100))])
}
/** Ocultar (o volver a mostrar) una agencia de los atajos del formulario. */
export async function ocultarAgencia(db: Pick<Pool, 'query'>, nombre: string, ocultar: boolean) {
  const a = normalizarAgencia(nombre)
  if (!a) return
  const lista = await leerOcultas(db)
  await guardarOcultas(db, ocultar ? [...lista, a] : lista.filter(x => x !== a))
}


/** Agencias para sugerir: las ya usadas (más usadas primero) y las de Mi IA, sin las ocultadas. Las 4 de siempre
 *  (MRW, DOMESA, ZOOM, TEALCA) solo cuando la empresa todavía no tiene ninguna (01-12, el dueño). */
async function sugerencias(db: Pick<Pool, 'query'>) {
  const { rows } = await db.query(
    `SELECT carrier FROM me_pagos WHERE origen = 'agencia' AND carrier IS NOT NULL AND carrier <> $1
     GROUP BY carrier ORDER BY COUNT(*) DESC, carrier LIMIT 12`, [ENTREGA_PERSONAL])
  const { rows: [mi] } = await db.query(`SELECT value FROM app_settings WHERE key = $1`, [MI_IA_KEY])
  const deMiIA = (leerMiIA(mi?.value)?.envio?.agencias ?? []).map(a => normalizarAgencia(a.nombre)).filter(Boolean)
  const ocultas = new Set(await leerOcultas(db))
  const propias = [...new Set([...rows.map(r => r.carrier as string), ...deMiIA])].filter(a => !ocultas.has(a) && a !== ENTREGA_PERSONAL)
  // Siempre hay opciones en pantalla (01-12, el dueño: con solo «Retiro personal» no se entiende): si quedan menos de 4
  // se completa con las de siempre que no estén ocultas, y si se ocultó todo, vuelven las de siempre.
  // ZOOM y TEALCA también (29-11): a veces se agenda por ellas fuera de MercadoLibre. Van en su propio manifiesto.
  const base = ['MRW', 'DOMESA', 'ZOOM', 'TEALCA']
  const lista = propias.length >= 4 ? propias : [...new Set([...propias, ...base.filter(a => !ocultas.has(a))])]
  return lista.length ? lista : base
}

export async function estadoAgencia(db: Pick<Pool, 'query'>, pack: string): Promise<EstadoAgencia> {
  const sug = await sugerencias(db)
  const o = await ventaML(db, pack)
  if (!o) return { disponible: false, motivo: 'No es una venta de MercadoLibre de tus cuentas', pedido: null, sugerencias: sug, soloEntrega: false, pagoAnterior: null }
  const { rows: [p] } = await db.query(
    `SELECT p.id, p.origen, p.carrier, p.agencia_cobro, p.agencia_datos, p.verificacion, p.comprobante_path IS NOT NULL AS comprobante,
            CASE WHEN p.verificacion = 'valido' AND p.comprobante_path IS NULL THEN COALESCE(NULLIF(u.full_name, ''), u.username) END AS confirmado_por
     FROM me_pagos p LEFT JOIN users u ON u.id = p.verificado_por
     WHERE p.venta = $1 OR p.venta = $2 ORDER BY (p.verificacion = 'invalido') LIMIT 1`, [pack, o.id])
  // 01-12 (mig 203): marcada como retiro personal (pasa a buscarla): no va por agencia.
  const { rows: [rt] } = await db.query(
    `SELECT bool_or(retiro_estado = 'espera') AS retiro, bool_or(retiro_estado IN ('entregado', 'no_retiro')) AS cerrado
     FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint`, [pack])
  const { rows: [e] } = await db.query(
    // 02-12: una etiqueta CANCELADA (Quitar, No retiró, Cambió a ME) no cuenta: si estaba impresa, la venta quedaba
    // trabada («el envío quedó fijo») y no se podía mandar por otra agencia.
    `SELECT bool_or(carrier <> 'AGENCIA') AS otra_guia,
            bool_or(impresa AND carrier = 'AGENCIA' AND apartado IS DISTINCT FROM 'cancelado') AS impresa,
            -- 02-12: con la guía de la agencia cargada o reportada el paquete ya salió: eso sí queda fijo.
            bool_or(carrier = 'AGENCIA' AND apartado IS DISTINCT FROM 'cancelado' AND (guia_final IS NOT NULL OR reportado_at IS NOT NULL)) AS salio
     FROM despacho_etiquetas WHERE venta = $1 OR venta = $2`, [pack, o.id])
  const pedido: PedidoAgencia | null = p?.origen === 'agencia' ? {
    id: Number(p.id), agencia: p.carrier, cobro: leerCobro(p.agencia_cobro), datos: p.agencia_datos ?? '',
    verificacion: p.verificacion, impresa: !!e?.impresa, comprobante: !!p.comprobante,
    confirmadoPor: p.confirmado_por ?? null,
  } : null
  let motivo: string | null = null
  if (o.estado === 'cancelled') motivo = 'La venta está cancelada en MercadoLibre'
  else if (rt?.cerrado && !pedido) motivo = 'El retiro personal de esta venta ya se cerró (Entregado o No retiró)'
  else if (p && p.origen !== 'agencia' && p.verificacion !== 'invalido') motivo = 'Esta venta ya tiene su pedido de MercadoEnvíos en Pagos ME'
  else if (e?.otra_guia) motivo = 'Esta venta ya tiene guía de MercadoEnvíos en Despachos'
  // 02-12 (plan ZOOM/TEALCA): impresa ya NO queda fija: al corregir sale una etiqueta nueva y la vieja queda cancelada
  // (como cuando ML emite otra guía). Solo queda fija si la guía de la agencia ya se cargó o se reportó.
  else if (pedido && e?.salio) motivo = 'La guía de la agencia ya se cargó o se reportó: ese envío ya salió'
  const ant = !pedido && !motivo ? await pagoAnterior(db, [pack, o.id]) : null
  // Marcada «Retiro personal» sin pedido: no puede ir por una agencia, pero sí pasar a «ya pagó» (entrega personal).
  return {
    disponible: !motivo, motivo, pedido, sugerencias: sug, soloEntrega: !motivo && !!rt?.retiro && !pedido,
    pagoAnterior: ant ? { comprobante: !!ant.comprobantePath, verificado: ant.verificacion === 'valido', quitadoAt: ant.quitadoAt, quitadoPor: ant.quitadoPor, agencia: ant.agencia } : null,
  }
}

export class ErrorAgencia extends Error {}

/**
 * Crea o corrige el pedido de otra agencia de la venta `pack`. `comprobante`: el archivo elegido (del chat o subido);
 * null = se deja el que tenía. Devuelve el estado nuevo.
 */
export async function guardarAgencia(db: Pool, d: {
  pack: string; agencia: string; cobro: Cobro; datos: string
  comprobante: { data: Buffer; ext: string } | null
  /** 29-11 (el dueño): casilla «Pago ya confirmado»: el pago ya se vio (en el banco) y no hay imagen. Entra a Pagos ME
   *  ya verificado, con quién y cuándo (verificado_por / verificado_at, sin comprobante). */
  pagoConfirmado: boolean
  userId: number; pagosME: boolean; desdeML: boolean
}) {
  // Entrega personal ya pagada (mig 205): agencia y cobro fijos (escrita a mano, también cuenta como entrega).
  const entrega = d.cobro === 'entrega' || normalizarAgencia(d.agencia) === ENTREGA_PERSONAL
  const agencia = entrega ? ENTREGA_PERSONAL : normalizarAgencia(d.agencia)
  const cobro: Cobro = entrega ? 'entrega' : d.cobro
  // Ya pagó (01-12, el dueño): lo escrito son observaciones OPCIONALES; la etiqueta lleva igual el comprador de ML.
  const datos = d.datos.trim().slice(0, MAX_DATOS)
  if (!agencia) throw new ErrorAgencia('Escribe la agencia')
  if (!entrega && esTextoRetiro(agencia)) throw new ErrorAgencia('Para un retiro personal elige «Retiro personal» (no se escribe como agencia)')
  if (!entrega && !datos) throw new ErrorAgencia('Pega los datos de envío del comprador')

  const antes = await estadoAgencia(db, d.pack)
  if (!antes.disponible) throw new ErrorAgencia(antes.motivo ?? 'No se puede en esta venta')
  if (antes.soloEntrega && !entrega) throw new ErrorAgencia(MOTIVO_RETIRO)
  // El comprobante es obligatorio con agencia; en «Ya pagó» es opcional (sin él entra a Pagos ME por verificar).
  const o = (await ventaML(db, d.pack))!
  // 02-12 (mig 207): sin pedido, el pago de un pedido anterior que se quitó se vuelve a usar (comprobante y verificación).
  const previo = antes.pedido ? null : await pagoAnterior(db, [d.pack, o.id])
  if (!entrega && !antes.pedido && !d.comprobante && !previo && d.pagosME && !d.pagoConfirmado) {
    throw new ErrorAgencia('Falta el comprobante de pago (del chat, un archivo o pegado con Ctrl+V), o marca «Pago ya confirmado»')
  }

  // La etiqueta y el comprobante se escriben antes de la transacción (si algo falla después, quedan sueltos en disco,
  // igual que con lo que trae el Vigilante; no cambian nada en la base).
  const remitente = await remitenteConfigurado(db)
  // Entrega personal: arriba el comprador de ML (nombre y apodo) y debajo las observaciones, si hay.
  const comprador = entrega ? await compradorDe(db, d.pack) : ''
  const datosEtiqueta = entrega ? [comprador, datos].filter(Boolean).join('\n').slice(0, MAX_DATOS) : datos
  const pdf = await etiquetaAgencia({ venta: d.pack, agencia, cobro, datos: datosEtiqueta, remitente })
  const guiaPath = await guardarArchivoME(pdf, 'pdf')
  const compPath = d.comprobante ? await guardarArchivoME(d.comprobante.data, d.comprobante.ext) : previo?.comprobantePath ?? null
  // El pago anterior ya verificado sigue verificado (con quién y cuándo), salvo que llegue un comprobante nuevo.
  const previoValido = !!previo && previo.verificacion === 'valido' && !d.comprobante

  const client: PoolClient = await db.connect()
  try {
    await client.query('BEGIN')
    const { rows: [p] } = await client.query(
      `SELECT id, origen FROM me_pagos WHERE venta = $1 OR venta = $2 FOR UPDATE`, [d.pack, o.id])
    if (p && p.origen !== 'agencia') {
      // Un pedido de MercadoEnvíos marcado inválido: se convierte (el comprador terminó yendo por otra agencia).
      await client.query(`DELETE FROM me_pagos WHERE id = $1 AND verificacion = 'invalido'`, [p.id])
    }
    const { rows: impresas } = await client.query(
      `SELECT id, (guia_final IS NOT NULL OR reportado_at IS NOT NULL) AS salio FROM despacho_etiquetas
       WHERE (venta = $1 OR venta = $2) AND impresa AND apartado IS DISTINCT FROM 'cancelado' FOR UPDATE`, [d.pack, o.id])
    if (impresas.some(x => x.salio)) throw new ErrorAgencia('La guía de la agencia ya se cargó o se reportó: ese envío ya salió')
    // 02-12 (plan ZOOM/TEALCA): corregir con la etiqueta ya impresa = como ML cuando emite otra guía: la impresa queda
    // cancelada (historial, fuera del manifiesto) y sale una nueva al lote pendiente (conectarVenta → guiaALote).
    if (impresas.length) await client.query(
      `UPDATE despacho_etiquetas SET apartado = 'cancelado', apartado_nota = 'Se corrigió el envío: sale una etiqueta nueva',
              apartado_por = $2, apartado_at = NOW()
       WHERE id = ANY($1::int[])`, [impresas.map(x => x.id), d.userId])

    const verifInicial = d.pagoConfirmado || !d.pagosME || previoValido ? 'valido' : 'pendiente'
    await client.query(
      `INSERT INTO me_pagos (venta, cuenta, fecha_orden, envio_metodo, envio_opcion, carrier, guia_path, comprobante_path,
                             origen, agencia_datos, agencia_cobro, agencia_por, verificacion, verificado_por, verificado_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'agencia', $9, $10, $11, $12,
               CASE WHEN $12 = 'valido' THEN COALESCE($14::int, $11::int) END, CASE WHEN $12 = 'valido' THEN COALESCE($15::timestamptz, NOW()) END)
       ON CONFLICT (empresa_id, venta) DO UPDATE SET
         envio_metodo = EXCLUDED.envio_metodo, carrier = EXCLUDED.carrier, guia_path = EXCLUDED.guia_path,
         comprobante_path = COALESCE(EXCLUDED.comprobante_path, me_pagos.comprobante_path),
         agencia_datos = EXCLUDED.agencia_datos, agencia_cobro = EXCLUDED.agencia_cobro, agencia_por = EXCLUDED.agencia_por,
         -- «Pago ya confirmado» al corregir: queda verificado (con quién y cuándo, si no lo estaba).
         -- Si no, marcado inválido y llega otro comprobante: vuelve a «por verificar».
         verificacion = CASE WHEN $13 THEN 'valido'
                             WHEN EXCLUDED.comprobante_path IS NOT NULL AND me_pagos.verificacion = 'invalido' THEN 'pendiente'
                             ELSE me_pagos.verificacion END,
         verificado_por = CASE WHEN $13 AND me_pagos.verificacion <> 'valido' THEN $11::int ELSE me_pagos.verificado_por END,
         verificado_at  = CASE WHEN $13 AND me_pagos.verificacion <> 'valido' THEN NOW() ELSE me_pagos.verificado_at END,
         actualizado_at = NOW()
       WHERE me_pagos.origen = 'agencia'`,
      [d.pack, o.cuenta, o.fecha, COBRO_TEXTO[cobro], OPCION_AGENCIA, agencia, guiaPath, compPath,
       datos, cobro, d.userId, verifInicial, d.pagoConfirmado,
       previoValido && !d.pagoConfirmado ? previo!.verificadoPor : null, previoValido && !d.pagoConfirmado ? previo!.verificadoAt : null])
    if (previo) await client.query(`UPDATE me_pagos_quitados SET reusado_at = NOW() WHERE id = $1`, [previo.id])

    // Entrega personal: además queda como retiro personal por retirar (se cierra con Entregado / No retiró, sin
    // recordatorios, la unidad apartada). Si una entrega pasa a ser otra agencia, deja de ser retiro.
    if (entrega) {
      await client.query(
        `UPDATE ml_ordenes o SET retiro_estado = 'espera', retiro_at = NOW(), retiro_por = $2,
                retiro_cerrado_at = NULL, retiro_cerrado_por = NULL
         WHERE COALESCE(o.pack_id, o.id) = $1::bigint AND o.retiro_estado IS NULL`, [d.pack, d.userId])
    } else if (antes.pedido?.cobro === 'entrega') {
      await client.query(
        `UPDATE ml_ordenes o SET retiro_estado = NULL, retiro_at = NULL, retiro_por = NULL, retiro_impreso_at = NULL
         WHERE COALESCE(o.pack_id, o.id) = $1::bigint AND o.retiro_estado = 'espera'`, [d.pack])
    }

    // Si ya estaba en un lote sin imprimir, su etiqueta se cambia por la nueva (la nota y el lote se conservan).
    // 01-12: UNA sola (la activa; si solo hay canceladas —«Quitar», «No retiró», «Cambió a MercadoEnvíos»— la más
    // reciente vuelve a estar activa). Antes se tocaban todas: la cancelada cambiaba de nombre y, como seguía
    // cancelada, al conectar entraba otra etiqueta y el lote la marcaba «Duplicada».
    const { rows: [reac] } = await client.query(
      `UPDATE despacho_etiquetas SET file_path = $3, sha256 = $4, agencia = $5,
              destinatario = $6, original_name = $7,
              -- Al cancelarla se sacó del PDF: al reactivarla vuelve a estar marcada (01-12: quedaba desmarcada y el
              -- lote decía «0 lista(s)» aunque el pago estuviera verificado).
              incluida      = CASE WHEN apartado = 'cancelado' THEN TRUE ELSE incluida END,
              -- Solo se levanta la cancelación (un «apartado» en espera o enviada se respeta).
              apartado_nota = CASE WHEN apartado = 'cancelado' THEN NULL ELSE apartado_nota END,
              apartado_por  = CASE WHEN apartado = 'cancelado' THEN NULL ELSE apartado_por END,
              apartado_at   = CASE WHEN apartado = 'cancelado' THEN NULL ELSE apartado_at END,
              apartado      = CASE WHEN apartado = 'cancelado' THEN NULL ELSE apartado END
       WHERE id = (SELECT id FROM despacho_etiquetas
                   WHERE (venta = $1 OR venta = $2) AND carrier = 'AGENCIA' AND NOT impresa
                   ORDER BY (apartado IS NOT DISTINCT FROM 'cancelado'), id DESC LIMIT 1)
       RETURNING id, (SELECT status FROM despacho_lotes l WHERE l.id = despacho_etiquetas.lote_id) AS lote_status`,
      [d.pack, o.id, guiaPath, sha256(pdf), agencia, primeraLinea(datosEtiqueta), `agencia-${d.pack}.pdf`])
    // Su lote ya se generó sin ella (estaba cancelada): pasa al lote pendiente para imprimirse con los próximos.
    // (Si el lote se descartó, la mueve conectarVenta → guiaALote, como a cualquier guía.)
    if (reac?.lote_status === 'GENERADO') {
      const loteId = await lotePendiente(client, d.userId)
      await client.query(`UPDATE despacho_etiquetas SET lote_id = $1, incluida = TRUE WHERE id = $2`, [loteId, reac.id])
    }
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }

  if (!entrega) await ocultarAgencia(db, agencia, false).catch(() => {})
  // Igual que un pago traído del portal: si corresponde, la etiqueta entra al lote pendiente de Despachos.
  await conectarVenta(db, d.pack, d.userId, d.desdeML).catch(err => console.error('[otra agencia] conectarVenta', d.pack, err))
  return estadoAgencia(db, d.pack)
}

/** Nombre y apodo del comprador de la venta (para la etiqueta de entrega personal). */
async function compradorDe(db: Pick<Pool, 'query'>, pack: string) {
  const { rows: [r] } = await db.query(
    `SELECT max(NULLIF(btrim(comprador_nombre), '')) AS nombre, max(NULLIF(btrim(comprador), '')) AS nick
     FROM ml_ordenes WHERE COALESCE(pack_id, id) = $1::bigint`, [pack])
  const nombre = r?.nombre as string | null, nick = r?.nick as string | null
  return [nombre ?? nick ?? 'Comprador', nombre && nick ? nick : null].filter(Boolean).join('\n')
}

/** El destinatario del manifiesto: la primera línea de los datos (casi siempre el nombre), sin acentos. */
function primeraLinea(datos: string) {
  const l = datos.split(/\r?\n/).map(x => x.trim()).find(Boolean) ?? ''
  return l.normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 60)
}

/**
 * «Cambió a MercadoEnvíos» (01-12, el dueño: el comprador pidió Zoom por fuera y al día siguiente llenó el formulario
 * de MercadoEnvíos; Pagos ME no tomaba la guía porque el pedido de otra agencia no se pisa). Quita el pedido de otra
 * agencia para que la próxima «Traer pagos y guías» traiga el de MercadoEnvíos con su guía (entra a Despachos como
 * cualquier otra). La etiqueta de la agencia queda como historial, cancelada en Despachos («El comprador cambió a
 * MercadoEnvíos»): no sale en manifiestos nuevos, ni en Guías de otras agencias, ni cuenta para Calificaciones.
 * La venta registrada en Ventas no se toca (es la misma venta y la misma unidad). No se puede si ya se reportó.
 */
/** «Quitar» (01-12, el dueño: «Descartar» en Despachos no deshacía el pedido): el mismo camino con modo 'quitar' quita el
 *  envío por fuera y la venta vuelve a ser normal; no se anota para traer el pago de MercadoEnvíos. */
export async function cambiarAMercadoEnvios(db: Pool, pack: string, userId: number, modo: 'me' | 'quitar' = 'me') {
  const o = await ventaML(db, pack)
  if (!o) throw new ErrorAgencia('No es una venta de MercadoLibre de tus cuentas')
  const client: PoolClient = await db.connect()
  try {
    await client.query('BEGIN')
    const { rows: [p] } = await client.query(
      `SELECT id FROM me_pagos WHERE (venta = $1 OR venta = $2) AND origen = 'agencia' FOR UPDATE`, [pack, o.id])
    if (!p) throw new ErrorAgencia('Esta venta no tiene pedido de otra agencia')
    const { rows: [rep] } = await client.query(
      `SELECT 1 FROM despacho_etiquetas WHERE (venta = $1 OR venta = $2) AND carrier = 'AGENCIA'
         AND (reportado_at IS NOT NULL OR guia_final IS NOT NULL) LIMIT 1`, [pack, o.id])
    if (rep) throw new ErrorAgencia('La guía de la agencia ya se cargó o se reportó: ese envío ya salió')
    await client.query(
      `UPDATE despacho_etiquetas SET apartado = 'cancelado', apartado_nota = $4,
              apartado_por = $3, apartado_at = NOW(), incluida = CASE WHEN impresa THEN incluida ELSE FALSE END
       WHERE (venta = $1 OR venta = $2) AND carrier = 'AGENCIA' AND apartado IS DISTINCT FROM 'cancelado'`,
      [pack, o.id, userId, modo === 'quitar' ? 'Se quitó el envío por fuera' : 'El comprador cambió a MercadoEnvíos'])
    // 02-12 (mig 207): el pago no se borra: pasa al historial con su comprobante (se recupera si vuelve a ir por agencia).
    await archivarPagos(client, [p.id], modo === 'quitar' ? 'quitar' : 'cambio_me', userId)
    // Si era una entrega personal ya pagada (mig 205), deja de estar por retirar: ahora va por MercadoEnvíos.
    await client.query(
      `UPDATE ml_ordenes o SET retiro_estado = NULL, retiro_at = NULL, retiro_por = NULL, retiro_impreso_at = NULL
       WHERE COALESCE(o.pack_id, o.id) = $1::bigint AND o.retiro_estado = 'espera'`, [pack])
    // 01-12 (venta 2000019825917286): el aviso del portal de esta venta ya se leyó cuando era de agencia (y se saltó), así
    // que la traída por avisos no la vuelve a ver. Se anota en seguimiento como hace el cuadre: la próxima «Traer pagos»
    // la pide por su número. Cuenta del portal = la del Vigilante conectado a esa cuenta de ML.
    if (modo === 'me') await client.query(
      `INSERT INTO me_seguimiento (cuenta, orden, venta, fecha_orden, motivo)
       SELECT COALESCE(l.cuenta, l.perfil), $1, $1, $2::timestamptz, 'cuadre'
       FROM me_latidos l WHERE l.conexion_id = $3 AND l.perfil <> 'DESPERTADOR'
       ORDER BY l.visto_at DESC LIMIT 1
       ON CONFLICT (empresa_id, cuenta, orden) DO UPDATE SET motivo = 'cuadre', caida_at = NULL, actualizado_at = NOW()`,
      [o.id, o.fecha, o.conexion_id])
    await client.query('COMMIT')
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
  return estadoAgencia(db, pack)
}
