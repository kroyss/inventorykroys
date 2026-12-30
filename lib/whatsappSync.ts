// WhatsApp en Redes · lo que Meta manda además de los mensajes nuevos (29-12-2026, mig. 241):
//  · Al conectar un número de la app WhatsApp Business del celular se piden sus contactos y su historial (hasta 180 días).
//    Meta lo permite UNA vez y solo en las primeras 24 h (POST /{número}/smb_app_data). Llegan por el webhook:
//    smb_app_state_sync (contactos) e history (chats, en tandas de hasta miles de mensajes: se guardan en bloque).
//  · account_update: Meta desconectó, limitó o reactivó la cuenta. message_template_status_update: una plantilla cambió.
// El historial NO queda como «por responder», no avisa por Telegram y no abre la ventana de 24 h (Meta solo la abre con
// un mensaje que llega después de conectar).
import type { Pool } from 'pg'
import type { AdjuntoGuardado } from '@/lib/chatsAdjuntos'
import { descifrar } from '@/lib/ml'
import { nombreYNumero } from '@/lib/nombreNumero'
import { errorAuto } from '@/lib/errores'
import { anotarAuto } from '@/lib/uso'
import { avisarMarketplace, botonRedes, esc } from '@/lib/marketplacePC'
import { configMeta, graph, type ErrorMeta } from '@/lib/metaMensajes'
import { adjuntosWA, textoWA, type CambioWA, type MensajeWA } from '@/lib/whatsapp'

export const PLAZO_HISTORIAL_H = 24
const SIN_COMPARTIR = 2593109
const ADJUNTO = 'Una foto, video, audio o archivo (míralo en el celular)'
const digitos = (t: string | null | undefined) => (t ?? '').replace(/\D/g, '')
const limpio = (t: string) => t.replace(/\u0000/g, '')   // Postgres no acepta el carácter nulo

// ── Pedir (al conectar, o «Volver a pedir» si falló) ──────────────────────────
/** Pide a Meta los contactos y el historial. Lo que ya se pidió bien no se repite. Nunca lanza: el fallo queda en la tarjeta. */
export async function pedirHistorial(db: Pool, empresaId: number, phoneId: string): Promise<{ ok: boolean; error?: string }> {
  const { rows: [w] } = await db.query(
    `SELECT token, contactos_pedido_at, historial_pedido_at FROM wa_numeros WHERE phone_number_id = $1`, [phoneId])
  if (!w) return { ok: false, error: 'Ese número ya no está conectado' }
  const token = descifrar(w.token)
  const pedir = async (tipo: 'smb_app_state_sync' | 'history') => {
    const r = await graph<{ request_id?: string }>(`${phoneId}/smb_app_data`, { token, metodo: 'POST', body: { messaging_product: 'whatsapp', sync_type: tipo } })
    return `${tipo}:${r.request_id ?? '-'} `
  }
  const fallos: string[] = []
  if (!w.contactos_pedido_at) {
    try {
      const ref = await pedir('smb_app_state_sync')
      await db.query(`UPDATE wa_numeros SET contactos_pedido_at = NOW(), sync_refs = COALESCE(sync_refs, '') || $2 WHERE phone_number_id = $1`, [phoneId, ref])
    } catch (err) { fallos.push(`contactos: ${(err as ErrorMeta).message}`); fallo(err, empresaId, phoneId) }
  }
  if (!w.historial_pedido_at) {
    try {
      const ref = await pedir('history')
      // El webhook puede llegar antes que esta línea: no se pisa «trayendo» ni «listo».
      await db.query(
        `UPDATE wa_numeros SET historial_pedido_at = NOW(), sync_refs = COALESCE(sync_refs, '') || $2, historial_error = NULL,
           historial_estado = CASE WHEN historial_estado IS NULL OR historial_estado = 'error' THEN 'pedido' ELSE historial_estado END
         WHERE phone_number_id = $1`, [phoneId, ref])
    } catch (err) { fallos.push(`historial: ${(err as ErrorMeta).message}`); fallo(err, empresaId, phoneId) }
  }
  if (!fallos.length) return { ok: true }
  const error = fallos.join(' · ').slice(0, 400)
  await db.query(
    `UPDATE wa_numeros SET historial_error = $2, historial_estado = CASE WHEN historial_pedido_at IS NULL THEN 'error' ELSE historial_estado END
     WHERE phone_number_id = $1`, [phoneId, error])
  return { ok: false, error }
}
function fallo(err: unknown, empresaId: number, phoneId: string) {
  console.error('[whatsapp historial] pedir', phoneId, (err as ErrorMeta).codigo, (err as Error).message)
  errorAuto('whatsapp_historial', err, empresaId)
}

/** Cuándo vence el permiso que dio Meta (null = no vence, o Meta no contestó: queda en el log). */
export async function venceToken(token: string): Promise<Date | null> {
  const { appId, secreto } = configMeta()
  try {
    const d = await graph<{ data?: { expires_at?: number } }>('debug_token', { query: { input_token: token, access_token: `${appId}|${secreto}` } })
    return d.data?.expires_at ? new Date(d.data.expires_at * 1000) : null
  } catch (err) {
    console.warn('[whatsapp] no pude ver cuándo vence el permiso', err instanceof Error ? err.message : err)
    return null
  }
}

// ── Contactos ─────────────────────────────────────────────────────────────────
export async function guardarContactosWA(db: Pool, empresaId: number, c: CambioWA) {
  const phoneId = c.value?.metadata?.phone_number_id
  if (!phoneId) return
  const poner = new Map<string, string>(), quitar = new Set<string>()
  for (const s of c.value?.state_sync ?? []) {
    if (s.type !== 'contact' || !s.contact) continue
    const id = digitos(s.contact.phone_number) || s.contact.user_id
    if (!id) continue
    const nombre = limpio(s.contact.full_name || s.contact.first_name || '').trim().slice(0, 90)
    if (s.action === 'remove') { quitar.add(id); poner.delete(id) } else if (nombre) { poner.set(id, nombre); quitar.delete(id) }
  }
  if (quitar.size) await db.query(`DELETE FROM wa_contactos WHERE phone_number_id = $1 AND contacto_id = ANY($2::text[])`, [phoneId, [...quitar].sort()])
  if (!poner.size) return
  const ids = [...poner.keys()].sort()
  await db.query(
    `INSERT INTO wa_contactos (phone_number_id, contacto_id, nombre) SELECT $1, t.id, t.n FROM unnest($2::text[], $3::text[]) AS t(id, n)
     ON CONFLICT (empresa_id, phone_number_id, contacto_id) DO UPDATE SET nombre = EXCLUDED.nombre, actualizado_at = NOW()`,
    [phoneId, ids, ids.map(i => poner.get(i)!)])
  // Los chats que ya estaban toman el nombre de la agenda.
  await db.query(
    `UPDATE fb_chats c SET comprador = k.nombre || CASE WHEN k.contacto_id ~ '^[0-9]{6,}$' THEN ' (+' || k.contacto_id || ')' ELSE '' END
     FROM wa_contactos k WHERE k.phone_number_id = $1 AND k.contacto_id = ANY($2::text[])
       AND c.canal = 'whatsapp' AND c.cuenta_id = $1 AND c.contacto_id = k.contacto_id`, [phoneId, ids])
  anotarAuto('whatsapp_historial', empresaId, { items: poner.size })
}

// ── Historial ─────────────────────────────────────────────────────────────────
interface Fila { contacto: string; usuario: string | null; out: boolean; texto: string; fecha: Date; huella: string; adjuntos: AdjuntoGuardado[] | null }

/** Una tanda del historial. Idempotente: si Meta la repite no duplica (cada mensaje se guarda por su id). */
export async function guardarHistorialWA(db: Pool, empresaId: number, c: CambioWA) {
  const v = c.value ?? {}
  const phoneId = v.metadata?.phone_number_id
  if (!phoneId) return
  const propio = digitos(v.metadata?.display_phone_number)
  const filas = new Map<string, Fila>()
  let descartados = 0
  const sumar = (m: MensajeWA & { history_context?: { status?: string } }, contacto: string | undefined, usuario: string | null, out: boolean) => {
    const seg = Number(m.timestamp)
    if (!m.id || !contacto || !Number.isFinite(seg) || seg <= 0) { descartados++; return }
    let texto = limpio(m.type === 'media_placeholder' ? ADJUNTO : textoWA(m)).slice(0, 5000)
    if (!texto) return   // reacción quitada: no hay nada que mostrar
    if (out && m.history_context?.status === 'ERROR') texto = `(No salió desde el celular) ${texto}`
    const huella = `mid:${m.id}`.slice(0, 1000)
    const antes = filas.get(huella)
    if (antes && antes.texto !== ADJUNTO) return
    filas.set(huella, { contacto, usuario, out, texto, fecha: new Date(seg * 1000), huella, adjuntos: adjuntosWA(m) })
  }

  let progreso: number | null = null, negado = false, error: string | null = null
  for (const h of v.history ?? []) {
    const e = h.errors?.[0]
    if (e) { if (e.code === SIN_COMPARTIR) negado = true; else error = e.error_data?.details || e.message || e.title || 'error sin detalle' }
    if (typeof h.metadata?.progress === 'number') progreso = Math.max(progreso ?? 0, Math.min(100, Math.max(0, Math.round(h.metadata.progress))))
    for (const t of h.threads ?? []) {
      const usuario = t.context?.user_id ?? null
      const contacto = digitos(t.context?.wa_id ?? t.id) || usuario || undefined
      if (contacto && contacto === propio) continue   // las notas que uno se manda a sí mismo
      for (const m of t.messages ?? []) sumar(m, contacto, usuario, !m.from_user_id && digitos(m.from) !== contacto)
    }
  }
  // Fotos, videos y archivos de los últimos 14 días: llegan aparte, con su texto.
  for (const m of v.messages ?? []) sumar(m, digitos(m.from) || m.from_user_id, m.from_user_id ?? null, false)
  for (const m of v.message_echoes ?? []) sumar(m, digitos(m.to) || m.to_user_id, m.to_user_id ?? null, true)
  if (descartados) {
    console.warn('[whatsapp historial] mensajes sin id, contacto o fecha', phoneId, descartados)
    errorAuto('whatsapp_historial', new Error('Llegaron mensajes del historial sin id, contacto o fecha: no se guardaron'), empresaId)
  }

  const nuevos = filas.size ? await guardarFilas(db, phoneId, v.metadata?.display_phone_number, [...filas.values()]) : 0
  await db.query(
    `UPDATE wa_numeros SET historial_mensajes = historial_mensajes + $2,
       historial_progreso = GREATEST(historial_progreso, COALESCE($3::int, 0)),
       historial_error = COALESCE($5::text, historial_error),
       historial_estado = CASE WHEN $4::boolean THEN 'no_compartido' WHEN $5::text IS NOT NULL THEN 'error'
         WHEN historial_estado = 'listo' OR $3::int >= 100 THEN 'listo' WHEN $3::int IS NOT NULL THEN 'trayendo' ELSE historial_estado END
     WHERE phone_number_id = $1`, [phoneId, nuevos, progreso, negado, error?.slice(0, 400) ?? null])
  if (error) { console.error('[whatsapp historial] Meta', phoneId, error); errorAuto('whatsapp_historial', new Error(error), empresaId) }
  anotarAuto('whatsapp_historial', empresaId, { items: nuevos, fallos: error ? 1 : 0 })
}

async function guardarFilas(db: Pool, phoneId: string, visible: string | undefined, filas: Fila[]) {
  const { rows: [num] } = await db.query(`SELECT numero, nombre FROM wa_numeros WHERE phone_number_id = $1`, [phoneId])
  const donde = `WhatsApp · ${num?.numero ?? visible ?? num?.nombre ?? 'tu número'}`.slice(0, 200)
  const clave = (contacto: string) => `whatsapp:${phoneId}:${contacto}`
  // Siempre en el mismo orden: dos tandas a la vez no se traban entre ellas.
  const contactos = [...new Set(filas.map(f => f.contacto))].sort()
  const { rows: chats } = await db.query(
    `INSERT INTO fb_chats (clave, comprador, publicacion, canal, contacto_id, cuenta_id, ultimo_at)
     SELECT t.clave, COALESCE(k.nombre || CASE WHEN t.id ~ '^[0-9]{6,}$' THEN ' (+' || t.id || ')' ELSE '' END,
              CASE WHEN t.id ~ '^[0-9]{6,}$' THEN '+' || t.id ELSE 'Cliente de WhatsApp' END), $3, 'whatsapp', t.id, $4, to_timestamp(0)
     FROM unnest($1::text[], $2::text[]) AS t(clave, id)
     LEFT JOIN wa_contactos k ON k.phone_number_id = $4 AND k.contacto_id = t.id
     ORDER BY t.clave
     ON CONFLICT (empresa_id, clave) DO UPDATE SET actualizado_at = NOW() RETURNING id, clave, comprador`,
    [contactos.map(clave), contactos, donde, phoneId])
  const porClave = new Map(chats.map(x => [x.clave as string, x as { id: number; comprador: string }]))
  const f = filas.map(x => ({ ...x, chat: porClave.get(clave(x.contacto))! })).sort((a, b) => a.chat.id - b.chat.id || (a.huella < b.huella ? -1 : 1))
  const { rows: puestos } = await db.query(
    `INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, fecha, huella, estado, creado_at, enviado_at, adjuntos)
     SELECT t.chat, CASE WHEN t.o THEN 'out' ELSE 'in' END, t.autor, t.texto, t.fecha, t.huella,
            CASE WHEN t.o THEN 'enviado' ELSE 'recibido' END, t.fecha, CASE WHEN t.o THEN t.fecha END, t.adj::jsonb
     FROM unnest($1::int[], $2::boolean[], $3::text[], $4::text[], $5::timestamptz[], $6::text[], $8::text[]) AS t(chat, o, autor, texto, fecha, huella, adj)
     ON CONFLICT (empresa_id, chat_id, huella) WHERE huella IS NOT NULL
       DO UPDATE SET texto = EXCLUDED.texto, adjuntos = EXCLUDED.adjuntos WHERE fb_mensajes.texto = $7 AND EXCLUDED.texto <> $7
     RETURNING (xmax = 0) AS nuevo`,
    [f.map(x => x.chat.id), f.map(x => x.out), f.map(x => x.out ? 'Desde el celular' : x.chat.comprador), f.map(x => x.texto), f.map(x => x.fecha), f.map(x => x.huella), ADJUNTO, f.map(x => x.adjuntos ? JSON.stringify(x.adjuntos) : null)])
  // La línea de la lista = el último mensaje del chat por fecha (el historial no toca «por responder» ni la ventana de 24 h).
  await db.query(
    `UPDATE fb_chats c SET resumen = u.r, resumen_leido = u.r, ultimo_at = u.f
     FROM (SELECT DISTINCT ON (chat_id) chat_id, COALESCE(fecha, creado_at) AS f,
                  LEFT(CASE WHEN direccion = 'out' THEN 'Tú: ' ELSE '' END || regexp_replace(texto, '\\s+', ' ', 'g'), 200) AS r
           FROM fb_mensajes WHERE chat_id = ANY($1::int[]) ORDER BY chat_id, COALESCE(fecha, creado_at) DESC, id DESC) u
     WHERE c.id = u.chat_id`, [chats.map(x => x.id)])
  return puestos.filter(x => x.nuevo).length
}

// ── La cuenta: desconexión, límites, reconexión ───────────────────────────────
type EstadoCuenta = 'ok' | 'limitado' | 'desconectado'
const MOTIVO: Record<string, string> = {
  ACCOUNT_DISCONNECTED: 'la cuenta de WhatsApp se cerró o Meta la desconectó',
  BUSINESS_DOWNGRADE: 'el número se registró en la app normal de WhatsApp (tiene que ser WhatsApp Business)',
  CHANGE_NUMBER: 'se cambió el número en el celular',
  COMPANION_INACTIVITY: 'un dispositivo vinculado pasó unos 30 días sin uso',
  PRIMARY_INACTIVITY: 'el celular pasó unos 14 días sin abrir WhatsApp Business',
  USER_RE_REGISTERED: 'el número se registró en otro celular',
}

/** Qué significa un aviso de la cuenta (null = no cambia nada para el negocio). */
export function leerAvisoCuenta(v: NonNullable<CambioWA['value']>, appId: string): { estado: EstadoCuenta; detalle: string | null } | null {
  const desconectado = (d: string) => ({ estado: 'desconectado' as const, detalle: d })
  const limitado = (d: string) => ({ estado: 'limitado' as const, detalle: d })
  switch (v.event) {
    case 'PARTNER_REMOVED':
      return desconectado(MOTIVO[v.disconnection_info?.reason ?? ''] ?? 'se quitó el acceso del sistema a esta cuenta de WhatsApp')
    case 'PARTNER_APP_UNINSTALLED':
      return v.waba_info?.partner_app_id && v.waba_info.partner_app_id !== appId ? null : desconectado('se quitó el permiso del sistema en Meta')
    case 'ACCOUNT_DELETED': return desconectado('la cuenta de WhatsApp se eliminó')
    case 'ACCOUNT_OFFBOARDED': return desconectado('el número se registró de nuevo o cambió de celular')
    case 'DISABLED_UPDATE':
      if (v.ban_info?.waba_ban_state === 'REINSTATE') return { estado: 'ok', detalle: null }
      if (v.ban_info?.waba_ban_state === 'SCHEDULE_FOR_DISABLE') return limitado('Meta avisó que va a desactivar esta cuenta: revisa el Administrador de WhatsApp')
      return desconectado('Meta desactivó esta cuenta de WhatsApp: revisa el Administrador de WhatsApp')
    case 'ACCOUNT_RESTRICTION': return limitado('Meta limitó esta cuenta por sus políticas: revisa el Administrador de WhatsApp')
    case 'ACCOUNT_VIOLATION': return limitado('Meta avisó de una falta a sus políticas: revisa el Administrador de WhatsApp')
    case 'ACCOUNT_RECONNECTED': return { estado: 'ok', detalle: null }
    default: return null
  }
}

export async function guardarCuentaWA(db: Pool, empresaId: number, wabaId: string, c: CambioWA, cuando: Date) {
  const v = c.value ?? {}
  const a = leerAvisoCuenta(v, configMeta().appId)
  if (!a) { console.info('[whatsapp cuenta] sin efecto', v.event, wabaId); return }
  await ponerEstado(db, empresaId, a.estado, a.detalle, cuando, { wabaId, numero: digitos(v.phone_number) || null })
}

/** Al enviar, Meta dijo que el permiso ya no sirve (código 190): el número queda «desconectado» y se avisa. */
export async function permisoVencidoWA(db: Pool, phoneId: string) {
  const { rows: [w] } = await db.query(`SELECT empresa_id, waba_id FROM wa_numeros WHERE phone_number_id = $1`, [phoneId])
  if (w) await ponerEstado(db, w.empresa_id, 'desconectado', 'Meta ya no acepta el permiso de este número', new Date(), { wabaId: w.waba_id, phoneId })
}

async function ponerEstado(db: Pool, empresaId: number, estado: EstadoCuenta, detalle: string | null, cuando: Date,
  de: { wabaId: string; numero?: string | null; phoneId?: string }) {
  // Un aviso de ANTES de la última conexión (o más viejo que el último guardado) no cuenta: Meta los puede repetir o atrasar.
  const { rows } = await db.query(
    `UPDATE wa_numeros SET estado = $2, estado_detalle = $3, estado_at = $4
     WHERE waba_id = $1 AND $4 >= date_trunc('second', conectado_at) AND (estado_at IS NULL OR $4 >= estado_at)
       AND ($5::text IS NULL OR regexp_replace(COALESCE(numero, ''), '\\D', '', 'g') = $5) AND ($6::text IS NULL OR phone_number_id = $6)
       AND (estado <> $2 OR estado_detalle IS DISTINCT FROM $3) AND NOT (estado = 'desconectado' AND $2 = 'limitado')
     RETURNING phone_number_id, numero, etiqueta`, [de.wabaId, estado, detalle, cuando, de.numero ?? null, de.phoneId ?? null])
  for (const n of rows) {
    const cual = n.numero || n.etiqueta ? ` ${esc(nombreYNumero(n))}` : ''
    const html = estado === 'ok' ? `✅ <b>WhatsApp${cual} volvió a la normalidad</b>\nMeta reactivó la cuenta.`
      : estado === 'limitado' ? `⚠️ <b>WhatsApp${cual}: aviso de Meta</b>\n${esc(detalle ?? '')}`
      : `🔴 <b>WhatsApp${cual} se desconectó</b>\nMotivo: ${esc(detalle ?? '')}.\nSus mensajes ya no llegan al sistema. En Redes toca «Volver a conectar».`
    await avisarMarketplace(empresaId, 'wa_cuenta', `${n.phone_number_id}:${estado}:${cuando.getTime()}`, html, botonRedes())
  }
  if (rows.length) anotarAuto('whatsapp_avisos', empresaId, { items: rows.length })
}

/** «Entendido» en la tarjeta: quita el aviso de la plantilla y el de cuenta limitada (una desconexión no se puede ocultar). */
export async function vistoAvisosWA(db: Pool, phoneId: string) {
  const { rowCount } = await db.query(
    `UPDATE wa_numeros SET plantilla_aviso = NULL,
       estado_detalle = CASE WHEN estado = 'limitado' THEN NULL ELSE estado_detalle END,
       estado = CASE WHEN estado = 'limitado' THEN 'ok' ELSE estado END WHERE phone_number_id = $1`, [phoneId])
  return !!rowCount
}

// ── Plantillas ────────────────────────────────────────────────────────────────
const RECHAZO: Record<string, string> = {
  ABUSIVE_CONTENT: 'el contenido va contra las políticas de Meta', PROMOTIONAL: 'el contenido va contra las políticas de Meta',
  SCAM: 'Meta la vio como posible engaño', INCORRECT_CATEGORY: 'el texto no corresponde al tipo elegido (Servicio o Promoción)',
  TAG_CONTENT_MISMATCH: 'el texto no corresponde al tipo o al idioma elegido', INVALID_FORMAT: 'el formato no es válido',
}
/** Texto del aviso de una plantilla (null = no hace falta avisar). */
export function leerAvisoPlantilla(v: NonNullable<CambioWA['value']>): string | null {
  const n = `La plantilla «${v.message_template_name ?? 'sin nombre'}»`
  switch (v.event) {
    case 'REJECTED': return `${n} fue rechazada por Meta: ${RECHAZO[v.reason ?? ''] ?? 'Meta no dio un motivo claro'}. Corrígela y créala de nuevo con otro nombre.`
    case 'PAUSED': return `${n} quedó en pausa por Meta: varios clientes la marcaron como no deseada. No se puede enviar hasta que Meta la reactive.`
    case 'DISABLED': return `${n} fue desactivada por Meta por mala calidad: ya no se puede enviar.`
    default: return null
  }
}

export async function guardarPlantillaWA(db: Pool, empresaId: number, wabaId: string, c: CambioWA, cuando: Date) {
  const v = c.value ?? {}
  const texto = leerAvisoPlantilla(v)
  if (!texto) { console.info('[whatsapp plantilla]', v.event, v.message_template_name); return }
  // En la tarjeta queda el más reciente; por Telegram sale uno por plantilla (avisos_enviados evita repetirlo).
  await db.query(
    `UPDATE wa_numeros SET plantilla_aviso = $2, plantilla_aviso_at = $3
     WHERE waba_id = $1 AND (plantilla_aviso_at IS NULL OR $3 >= plantilla_aviso_at)`, [wabaId, texto.slice(0, 500), cuando])
  await avisarMarketplace(empresaId, 'wa_plantilla', `${v.message_template_id ?? v.message_template_name}:${v.event}:${cuando.getTime()}`,
    `⚠️ <b>Plantilla de WhatsApp</b>\n${esc(texto)}`, botonRedes())
  anotarAuto('whatsapp_avisos', empresaId, { items: 1 })
}
