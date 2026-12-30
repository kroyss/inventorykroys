// WhatsApp en Redes (14-12-2026, mig. 226). Vía OFICIAL: WhatsApp Cloud API como Tech Provider de Meta.
//  · Conectar: registro integrado de Meta (Embedded Signup v4, ventana de Facebook en el navegador). Devuelve un código
//    (5 min) + el id de la cuenta (WABA) y del número. Aquí: código → token del negocio, se suscribe la app a la WABA
//    (webhooks) y, si es un número NUEVO, se registra con un PIN. Con la app WhatsApp Business del celular
//    (coexistencia) no se registra: el número ya lo está y sigue funcionando en el celular.
//  · Recibir: el mismo webhook de Meta (/api/meta/webhook), objeto whatsapp_business_account, campo messages
//    (y smb_message_echoes: lo que se responde desde el celular, con coexistencia).
//  · Responder: POST /{phone_number_id}/messages. Regla de Meta: texto libre solo hasta 24 h después del último mensaje
//    del cliente; pasado eso, solo PLANTILLAS aprobadas por Meta (se crean y se envían desde Redes).
// Mismos chats que Instagram y Messenger (fb_chats / fb_mensajes) con canal = 'whatsapp'.
import type { Pool } from 'pg'
import { randomInt } from 'crypto'
import { cifrar, descifrar } from '@/lib/ml'
import { avisarMarketplace, botonMensajes, corto, esc } from '@/lib/marketplacePC'
import { nombreYNumero } from '@/lib/nombreNumero'
import type { AdjuntoGuardado } from '@/lib/chatsAdjuntos'
import { configMeta, ErrorMeta, graph, VENTANA_H } from '@/lib/metaMensajes'
import { pedirHistorial, permisoVencidoWA, PLAZO_HISTORIAL_H, venceToken } from '@/lib/whatsappSync'

export interface NumeroWA {
  phone_number_id: string; waba_id: string; numero: string | null; nombre: string | null
  /** mig. 244: el nombre que le puso la empresa («Ventas»); null = se muestra el teléfono. */
  etiqueta: string | null
  coexistencia: boolean; ultimo_evento_at: string | null
  /** mig. 241: lo que Meta avisó de la cuenta y cómo va el historial del celular (null = no se pidió). */
  estado: 'ok' | 'limitado' | 'desconectado'; estado_detalle: string | null; plantilla_aviso: string | null
  vence_en_dias: number | null
  historial: { estado: 'pedido' | 'trayendo' | 'listo' | 'no_compartido' | 'vacio' | 'error'; progreso: number; mensajes: number; error: string | null
    /** Todavía dentro de las 24 h en que Meta deja pedirlo. */
    reintentable: boolean } | null
}
export interface EstadoWA {
  /** El servidor tiene la configuración del registro integrado (META_WA_CONFIG_ID). */
  configurado: boolean
  /** Meta todavía no aprobó el acceso avanzado (META_WA_EN_REVISION=1): la tarjeta lo avisa junto al botón. */
  enRevision: boolean
  appId: string
  configId: string
  version: string
  numeros: NumeroWA[]
}

export function configWA() {
  const { appId, lista } = configMeta()
  const configId = process.env.META_WA_CONFIG_ID ?? ''
  return { appId, configId, version: process.env.META_GRAPH_VERSION || 'v24.0', lista: lista && !!configId }
}

export async function estadoWA(db: Pool): Promise<EstadoWA> {
  const c = configWA()
  const { rows } = await db.query(
    `SELECT phone_number_id, waba_id, numero, nombre, etiqueta, coexistencia, ultimo_evento_at, estado, estado_detalle, plantilla_aviso,
            CASE WHEN token_vence_at < NOW() + INTERVAL '10 days' THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM token_vence_at - NOW()) / 86400))::int END AS vence_en_dias,
            CASE WHEN historial_estado = 'pedido' AND historial_pedido_at < NOW() - INTERVAL '24 hours' THEN 'vacio' ELSE historial_estado END AS h_estado,
            historial_progreso, historial_mensajes, historial_error,
            (historial_pedido_at IS NULL OR contactos_pedido_at IS NULL) AND conectado_at > NOW() - make_interval(hours => $1) AS h_reintentable
     FROM wa_numeros ORDER BY id`, [PLAZO_HISTORIAL_H])
  return {
    configurado: c.lista, enRevision: process.env.META_WA_EN_REVISION === '1', appId: c.lista ? c.appId : '', configId: c.lista ? c.configId : '', version: c.version,
    numeros: rows.map(({ h_estado, h_reintentable, historial_progreso, historial_mensajes, historial_error, ...r }) => ({
      ...r, ultimo_evento_at: r.ultimo_evento_at ? new Date(r.ultimo_evento_at).toISOString() : null,
      historial: h_estado ? { estado: h_estado, progreso: historial_progreso, mensajes: historial_mensajes, error: historial_error, reintentable: h_reintentable } : null,
    })),
  }
}

// ── Conectar (después del registro integrado) ──────────────────────────────────
export async function conectarNumero(db: Pool, empresaId: number, d: { code: string; waba_id: string; phone_number_id?: string; coexistencia: boolean },
  userId: number | null) {
  const { appId, secreto } = configMeta()
  // 1. Código (vive 5 min) → token del negocio.
  const { access_token: token } = await graph<{ access_token: string }>('oauth/access_token', {
    query: { client_id: appId, client_secret: secreto, code: d.code },
  })
  // 2. El número: con coexistencia Meta solo devuelve la cuenta (WABA), así que se busca su número.
  type InfoNumero = { id: string; display_phone_number?: string; verified_name?: string }
  let info: InfoNumero
  if (d.phone_number_id) {
    info = await graph<InfoNumero>(d.phone_number_id, { token, query: { fields: 'id,display_phone_number,verified_name' } })
      .catch(err => { console.warn('[whatsapp] datos del número', err instanceof Error ? err.message : err); return { id: d.phone_number_id! } })
  } else {
    const l = await graph<{ data?: InfoNumero[] }>(`${d.waba_id}/phone_numbers`, { token, query: { fields: 'id,display_phone_number,verified_name' } })
    if (!l.data?.length) throw new ErrorMeta('Meta no devolvió ningún número en esa cuenta de WhatsApp: vuelve a conectar')
    if (l.data.length > 1) console.warn('[whatsapp] la cuenta trae varios números; se conecta el primero', d.waba_id, l.data.length)
    info = l.data[0]
  }
  const phoneId = info.id
  const { rows: [t] } = await db.query(`SELECT wa_numero_tomado($1, $2) AS tomado`, [phoneId, empresaId])
  if (t?.tomado) throw new ErrorMeta('Ese número de WhatsApp ya está conectado en otra empresa del sistema')
  // 3. Que Meta mande a nuestro webhook los mensajes de esa cuenta.
  await graph(`${d.waba_id}/subscribed_apps`, { token, metodo: 'POST' })
  // 4. Número nuevo: se registra en la Cloud API con un PIN de dos pasos. Con coexistencia ya está registrado.
  let pin: string | null = null
  if (!d.coexistencia) {
    pin = String(randomInt(100000, 1000000))
    try {
      await graph(`${phoneId}/register`, { token, metodo: 'POST', body: { messaging_product: 'whatsapp', pin } })
    } catch (err) {
      const e = err as ErrorMeta
      console.error('[whatsapp] registrar número', phoneId, e.codigo, e.message)
      throw new ErrorMeta(`Meta no dejó activar el número: ${e.message}`, e.codigo, e.subcodigo)
    }
  }
  const vence = await venceToken(token)
  await db.query(
    `INSERT INTO wa_numeros (waba_id, phone_number_id, numero, nombre, token, coexistencia, pin, conectado_por, token_vence_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     ON CONFLICT (phone_number_id) DO UPDATE SET waba_id = EXCLUDED.waba_id, numero = EXCLUDED.numero, nombre = EXCLUDED.nombre,
       token = EXCLUDED.token, coexistencia = EXCLUDED.coexistencia, pin = COALESCE(EXCLUDED.pin, wa_numeros.pin),
       conectado_por = EXCLUDED.conectado_por, conectado_at = NOW(), token_vence_at = EXCLUDED.token_vence_at,
       estado = 'ok', estado_detalle = NULL, estado_at = NULL, contactos_pedido_at = NULL, historial_pedido_at = NULL,
       historial_estado = NULL, historial_progreso = 0, historial_mensajes = 0, historial_error = NULL, sync_refs = NULL`,
    [d.waba_id, phoneId, info.display_phone_number ?? null, info.verified_name ?? null, cifrar(token),
     d.coexistencia, pin ? cifrar(pin) : null, userId, vence])
  // 5. (mig. 241) Con la app del celular: contactos e historial. Meta solo lo deja pedir ahora (24 h) y una vez.
  const historial = d.coexistencia ? (await pedirHistorial(db, empresaId, phoneId)).ok ? 'pedido' as const : 'error' as const : null
  return { historial, numero: info.display_phone_number ?? null, nombre: info.verified_name ?? null }
}

/** Desconectar: se quita la suscripción de la app a la cuenta (si falla, igual se borra aquí). Los chats quedan. */
export async function desconectarNumero(db: Pool, phoneId: string) {
  const { rows: [w] } = await db.query(`SELECT waba_id, token FROM wa_numeros WHERE phone_number_id = $1`, [phoneId])
  if (!w) return false
  const { rows: [otros] } = await db.query(`SELECT COUNT(*)::int AS n FROM wa_numeros WHERE waba_id = $1 AND phone_number_id <> $2`, [w.waba_id, phoneId])
  if (!otros.n) {
    await graph(`${w.waba_id}/subscribed_apps`, { token: descifrar(w.token), metodo: 'DELETE' })
      .catch(err => console.warn('[whatsapp] no pude quitar la suscripción', err instanceof Error ? err.message : err))
  }
  await db.query(`DELETE FROM wa_contactos WHERE phone_number_id = $1`, [phoneId])   // la agenda del celular no se queda aquí
  await db.query(`DELETE FROM wa_numeros WHERE phone_number_id = $1`, [phoneId])
  return true
}

// ── Mensajes que entrega Meta ─────────────────────────────────────────────────
interface MediaWA { id?: string; mime_type?: string; caption?: string }
export interface MensajeWA {
  from?: string; from_user_id?: string; to?: string; to_user_id?: string; id?: string; timestamp?: string; type?: string
  text?: { body?: string }; image?: MediaWA; video?: MediaWA; document?: MediaWA & { filename?: string }
  audio?: MediaWA; sticker?: MediaWA; location?: { name?: string; address?: string; latitude?: number; longitude?: number }
  contacts?: unknown[]; button?: { text?: string }; interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } }
  reaction?: { emoji?: string }
}
interface EstadoEnvioWA { id?: string; status?: string; errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[] }
export interface CambioWA {
  field?: string
  value?: {
    metadata?: { phone_number_id?: string; display_phone_number?: string }
    contacts?: { wa_id?: string; user_id?: string; profile?: { name?: string } }[]
    messages?: MensajeWA[]
    message_echoes?: MensajeWA[]
    statuses?: EstadoEnvioWA[]
    // mig. 241 (lib/whatsappSync.ts): historial, contactos del celular, avisos de la cuenta y de las plantillas.
    history?: { metadata?: { phase?: number; chunk_order?: number; progress?: number }; errors?: EstadoEnvioWA['errors']
      threads?: { id?: string; context?: { wa_id?: string; user_id?: string }; messages?: (MensajeWA & { history_context?: { status?: string } })[] }[] }[]
    state_sync?: { type?: string; action?: string; contact?: { full_name?: string; first_name?: string; phone_number?: string; user_id?: string } }[]
    event?: string; phone_number?: string; reason?: string
    waba_info?: { waba_id?: string; partner_app_id?: string }; disconnection_info?: { reason?: string }; ban_info?: { waba_ban_state?: string }
    message_template_id?: number | string; message_template_name?: string
  }
}

export function textoWA(m: MensajeWA) {
  switch (m.type) {
    case 'text': return m.text?.body ?? ''
    case 'image': return m.image?.caption ? `Una foto: ${m.image.caption}` : 'Una foto'
    case 'video': return m.video?.caption ? `Un video: ${m.video.caption}` : 'Un video'
    case 'audio': return 'Un audio'
    case 'document': return `Un archivo${m.document?.filename ? `: ${m.document.filename}` : ''}${m.document?.caption ? `\n${m.document.caption}` : ''}`
    case 'sticker': return 'Un sticker'
    case 'location': return `Una ubicación${m.location?.name ? `: ${m.location.name}` : ''}${m.location?.address ? ` (${m.location.address})` : ''}`
    case 'contacts': return 'Compartió un contacto'
    case 'button': return m.button?.text ?? '(botón)'
    case 'interactive': return m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? '(respuesta)'
    case 'reaction': return m.reaction?.emoji ? `Reaccionó ${m.reaction.emoji}` : ''
    default: return '(mensaje que el sistema todavía no muestra: míralo en WhatsApp)'
  }
}

/** El archivo de un mensaje (mig. 242): con el id se le pide a WhatsApp cuando alguien abre el chat. */
export function adjuntosWA(m: MensajeWA): AdjuntoGuardado[] | null {
  const t = m.type
  if (t !== 'image' && t !== 'audio' && t !== 'video' && t !== 'document' && t !== 'sticker') return null
  const a = m[t]
  return a?.id ? [{ tipo: t, media_id: a.id, mime: a.mime_type, ...(t === 'document' && m.document?.filename ? { nombre: m.document.filename } : {}) }] : null
}

const SIN_VENTANA = new Set([131047])   // fuera de las 24 h: solo plantillas

/** Un cambio del webhook de WhatsApp (ya con la empresa). Devuelve cuántos mensajes guardó. */
export async function guardarCambioWA(db: Pool, empresaId: number, c: CambioWA) {
  const v = c.value ?? {}
  const phoneId = v.metadata?.phone_number_id
  if (!phoneId) return
  // Estados de lo que se envió (enviado / entregado / leído / falló).
  for (const s of v.statuses ?? []) {
    if (!s.id) continue
    // Entregado / leído (mig. 242). Llegan en cualquier orden: «leído» no vuelve atrás.
    if (s.status === 'delivered' || s.status === 'read') {
      await db.query(`UPDATE fb_mensajes SET entrega = $2 WHERE huella = $1 AND direccion = 'out' AND entrega IS DISTINCT FROM 'leido'`,
        [`mid:${s.id}`, s.status === 'read' ? 'leido' : 'entregado'])
      continue
    }
    if (s.status !== 'failed') continue
    const e = s.errors?.[0]
    const motivo = e && SIN_VENTANA.has(e.code ?? 0)
      ? `WhatsApp no lo entregó: pasaron más de ${VENTANA_H} horas desde el último mensaje del cliente. Envíale una plantilla.`
      : `WhatsApp no lo entregó: ${e?.error_data?.details || e?.message || e?.title || 'sin motivo'}`
    console.warn('[whatsapp] no entregado', s.id, e?.code, e?.title)
    await db.query(`UPDATE fb_mensajes SET estado = 'fallo', error = $2 WHERE huella = $1`, [`mid:${s.id}`, motivo.slice(0, 500)])
  }
  const nombres = new Map((v.contacts ?? []).map(k => [k.wa_id ?? k.user_id ?? '', k.profile?.name ?? '']))
  for (const m of v.messages ?? []) await guardarMensajeWA(db, empresaId, phoneId, v.metadata?.display_phone_number, m, false, nombres)
  // Coexistencia: lo que el negocio mandó desde la app del celular.
  for (const m of v.message_echoes ?? []) await guardarMensajeWA(db, empresaId, phoneId, v.metadata?.display_phone_number, m, true, nombres)
}

const aJson = (a: AdjuntoGuardado[] | null) => a?.length ? JSON.stringify(a) : null

async function guardarMensajeWA(db: Pool, empresaId: number, phoneId: string, visible: string | undefined, m: MensajeWA, out: boolean,
  nombres: Map<string, string>) {
  if (!m.id) return
  const contacto = out ? m.to : (m.from ?? m.from_user_id)
  if (!contacto) return
  const texto = textoWA(m).slice(0, 5000)
  if (!texto) return
  const fecha = m.timestamp ? new Date(Number(m.timestamp) * 1000) : new Date()
  const huella = `mid:${m.id}`.slice(0, 1000)
  const clave = `whatsapp:${phoneId}:${contacto}`

  const { rows: [num] } = await db.query(`SELECT numero, nombre, etiqueta FROM wa_numeros WHERE phone_number_id = $1`, [phoneId])
  let { rows: [chat] } = await db.query(`SELECT id, comprador FROM fb_chats WHERE clave = $1`, [clave])
  if (!chat) {
    const tel = /^\d{6,}$/.test(contacto) ? `+${contacto}` : 'Cliente de WhatsApp'
    const { rows: [agenda] } = await db.query(`SELECT nombre FROM wa_contactos WHERE phone_number_id = $1 AND contacto_id = $2`, [phoneId, contacto])
    const suNombre = agenda?.nombre || nombres.get(contacto)
    const nombre = suNombre ? `${suNombre} (${tel})` : tel
    const donde = `WhatsApp · ${num?.numero ?? visible ?? num?.nombre ?? 'tu número'}`
    ;({ rows: [chat] } = await db.query(
      `INSERT INTO fb_chats (clave, comprador, publicacion, canal, contacto_id, cuenta_id, ultimo_at) VALUES ($1, $2, $3, 'whatsapp', $4, $5, $6)
       ON CONFLICT (empresa_id, clave) DO UPDATE SET actualizado_at = NOW() RETURNING id, comprador`,
      [clave, nombre.slice(0, 120), donde.slice(0, 200), contacto, phoneId, fecha]))
  }
  if (out) {
    // Lo enviado desde el sistema ya tiene su huella; desde el celular entra como «Desde el celular».
    const { rows: [ya] } = await db.query(`SELECT 1 FROM fb_mensajes WHERE chat_id = $1 AND huella = $2`, [chat.id, huella])
    if (ya) return
  }
  const { rowCount } = await db.query(
    `INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, fecha, huella, estado, creado_at, enviado_at, adjuntos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $5, CASE WHEN $2 = 'out' THEN $5::timestamptz END, $8::jsonb)
     ON CONFLICT (empresa_id, chat_id, huella) WHERE huella IS NOT NULL DO NOTHING`,
    [chat.id, out ? 'out' : 'in', out ? 'Desde el celular' : chat.comprador, texto, fecha, huella, out ? 'enviado' : 'recibido', aJson(adjuntosWA(m))])
  if (!rowCount) return
  const resumen = (out ? 'Tú: ' : '') + texto.replace(/\s+/g, ' ').slice(0, 200)
  await db.query(
    `UPDATE fb_chats SET resumen = $2, resumen_leido = $2, pendiente = $3, ultimo_at = GREATEST(COALESCE(ultimo_at, $4), $4),
       ultimo_in_at = CASE WHEN $3 THEN $4 ELSE ultimo_in_at END,
       leido_sistema_at = CASE WHEN $3 THEN NULL ELSE leido_sistema_at END, actualizado_at = NOW()
     WHERE id = $1`, [chat.id, resumen, !out, fecha])
  await db.query(`UPDATE wa_numeros SET ultimo_evento_at = NOW() WHERE phone_number_id = $1`, [phoneId])
  if (!out) {
    await avisarMarketplace(empresaId, 'fb_mensaje', `${chat.id}:${Math.floor(Date.now() / 600_000)}`,
      `💬 <b>Mensaje nuevo en WhatsApp</b>${num ? ` · ${esc(nombreYNumero(num))}` : ''}\n${esc(chat.comprador)}\n«${esc(corto(texto, 300))}»`, botonMensajes())
  }
}

// ── Responder (texto libre, dentro de las 24 h) ──────────────────────────────
/** Envía por la Cloud API una respuesta ya guardada «enviando». Queda «enviado» (con el wamid) o «fallo» con el motivo. */
export async function enviarWA(db: Pool, mensajeId: number) {
  const { rows: [m] } = await db.query(
    `SELECT m.texto, c.contacto_id, c.cuenta_id FROM fb_mensajes m JOIN fb_chats c ON c.id = m.chat_id WHERE m.id = $1`, [mensajeId])
  const { rows: [w] } = await db.query(`SELECT phone_number_id, token FROM wa_numeros WHERE phone_number_id = $1`, [m?.cuenta_id ?? ''])
  let error: string | null = null
  let id: string | null = null
  if (!w) error = 'Ese número de WhatsApp ya no está conectado: conéctalo de nuevo en «Conexiones»'
  else if (!m?.contacto_id) error = 'Este chat no tiene a quién responder'
  else {
    try {
      const r = await graph<{ messages?: { id?: string }[] }>(`${w.phone_number_id}/messages`, {
        token: descifrar(w.token), metodo: 'POST',
        body: { messaging_product: 'whatsapp', recipient_type: 'individual', to: m.contacto_id, type: 'text', text: { body: m.texto } },
      })
      id = r.messages?.[0]?.id ?? null
    } catch (err) {
      const e = err as ErrorMeta
      error = SIN_VENTANA.has(e.codigo ?? 0)
        ? `WhatsApp no deja responder con texto libre: pasaron más de ${VENTANA_H} horas desde el último mensaje del cliente. Envíale una plantilla.`
        : `WhatsApp no lo aceptó: ${e.message}`
      console.error('[whatsapp] envío', mensajeId, e.codigo, e.message)
      if (e.codigo === 190) await permisoVencidoWA(db, w.phone_number_id)
    }
  }
  return terminarEnvio(db, mensajeId, error, id, m?.texto ?? '')
}

async function terminarEnvio(db: Pool, mensajeId: number, error: string | null, id: string | null, texto: string) {
  if (error) {
    await db.query(`UPDATE fb_mensajes SET estado = 'fallo', error = $2 WHERE id = $1`, [mensajeId, error.slice(0, 500)])
    return { ok: false as const, error }
  }
  await db.query(
    `UPDATE fb_mensajes SET estado = 'enviado', error = NULL, enviado_at = NOW(),
       huella = CASE WHEN huella IS NULL AND $2::text IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM fb_mensajes x WHERE x.chat_id = fb_mensajes.chat_id AND x.huella = 'mid:' || $2)
                     THEN 'mid:' || $2 ELSE huella END
     WHERE id = $1`, [mensajeId, id])
  await db.query(
    `UPDATE fb_chats SET pendiente = FALSE, resumen = $2, resumen_leido = $2, ultimo_at = NOW(), actualizado_at = NOW()
     WHERE id = (SELECT chat_id FROM fb_mensajes WHERE id = $1)`, [mensajeId, ('Tú: ' + texto).replace(/\s+/g, ' ').slice(0, 200)])
  return { ok: true as const }
}

// ── Plantillas ────────────────────────────────────────────────────────────────
export interface PlantillaWA {
  id: string; nombre: string; idioma: string; categoria: string; estado: string; texto: string; variables: number
  motivo_rechazo: string | null; waba_id: string
}

async function numeroDe(db: Pool, phoneId?: string) {
  const { rows } = await db.query(
    `SELECT phone_number_id, waba_id, token, numero FROM wa_numeros ${phoneId ? 'WHERE phone_number_id = $1' : ''} ORDER BY id LIMIT 1`,
    phoneId ? [phoneId] : [])
  if (!rows[0]) throw new ErrorMeta(phoneId ? 'Ese número de WhatsApp ya no está conectado' : 'Primero conecta un número de WhatsApp')
  return { ...rows[0], token: descifrar(rows[0].token) as string } as { phone_number_id: string; waba_id: string; token: string; numero: string | null }
}

const variablesDe = (texto: string) => new Set(texto.match(/\{\{\s*\d+\s*\}\}/g) ?? []).size

/** Las plantillas de las cuentas conectadas (todas las cuentas distintas de la empresa). */
export async function listarPlantillas(db: Pool): Promise<PlantillaWA[]> {
  const { rows } = await db.query(`SELECT DISTINCT ON (waba_id) waba_id, token FROM wa_numeros ORDER BY waba_id, id`)
  const out: PlantillaWA[] = []
  for (const w of rows) {
    const d = await graph<{ data?: { id: string; name: string; language: string; category: string; status: string; rejected_reason?: string;
      components?: { type?: string; text?: string }[] }[] }>(`${w.waba_id}/message_templates`, {
      token: descifrar(w.token), query: { fields: 'id,name,language,category,status,rejected_reason,components', limit: '200' },
    })
    for (const t of d.data ?? []) {
      const cuerpo = t.components?.find(c => c.type?.toUpperCase() === 'BODY')?.text ?? ''
      out.push({ id: t.id, nombre: t.name, idioma: t.language, categoria: t.category, estado: t.status, texto: cuerpo,
        variables: variablesDe(cuerpo), motivo_rechazo: t.rejected_reason && t.rejected_reason !== 'NONE' ? t.rejected_reason : null, waba_id: w.waba_id })
    }
  }
  return out
}

/** Crear una plantilla (Meta la revisa: queda PENDING y pasa a APPROVED o REJECTED, normalmente en minutos). */
export async function crearPlantilla(db: Pool, p: { nombre: string; categoria: 'UTILITY' | 'MARKETING'; idioma: string; texto: string; ejemplos: string[]; phone_number_id?: string }) {
  const w = await numeroDe(db, p.phone_number_id)
  const n = variablesDe(p.texto)
  if (p.ejemplos.length < n) throw new ErrorMeta(`El texto usa ${n} variable${n === 1 ? '' : 's'} ({{1}}, {{2}}…): escribe un ejemplo para cada una`)
  const cuerpo: Record<string, unknown> = { type: 'BODY', text: p.texto }
  if (n) cuerpo.example = { body_text: [p.ejemplos.slice(0, n)] }
  return graph<{ id: string; status: string; category: string }>(`${w.waba_id}/message_templates`, {
    token: w.token, metodo: 'POST',
    body: { name: p.nombre, language: p.idioma, category: p.categoria, components: [cuerpo] },
  })
}

const conVariables = (texto: string, valores: string[]) => texto.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, i) => valores[Number(i) - 1] ?? '')
const soloDigitos = (t: string) => t.replace(/\D/g, '')

/**
 * Enviar una plantilla aprobada: a un chat de WhatsApp que ya existe (fuera de las 24 h) o a un número nuevo
 * (abre un chat). El texto que queda en el chat es el de la plantilla con los valores puestos.
 */
export async function enviarPlantilla(db: Pool, userId: number | null,
  p: { chat_id?: number; telefono?: string; phone_number_id?: string; nombre: string; idioma: string; valores: string[] }) {
  let phoneId = p.phone_number_id
  let destino = p.telefono ? soloDigitos(p.telefono) : ''
  let chatId = p.chat_id ?? null
  if (chatId) {
    const { rows: [c] } = await db.query(`SELECT canal, contacto_id, cuenta_id FROM fb_chats WHERE id = $1`, [chatId])
    if (!c || c.canal !== 'whatsapp') throw new ErrorMeta('Ese chat no es de WhatsApp')
    phoneId = c.cuenta_id; destino = c.contacto_id
  }
  if (!destino || destino.length < 8) throw new ErrorMeta('Escribe el número completo con el código del país (ej. 58 412 1234567)')
  const w = await numeroDe(db, phoneId)
  const plantillas = await listarPlantillas(db)
  const t = plantillas.find(x => x.nombre === p.nombre && x.idioma === p.idioma && x.waba_id === w.waba_id)
  if (!t) throw new ErrorMeta('Esa plantilla ya no existe en tu cuenta de WhatsApp')
  if (t.estado !== 'APPROVED') throw new ErrorMeta('Esa plantilla todavía no está aprobada por Meta')
  if (p.valores.slice(0, t.variables).some(v => !v.trim()) || p.valores.length < t.variables) throw new ErrorMeta('Completa todos los datos de la plantilla')
  const texto = conVariables(t.texto, p.valores).slice(0, 5000)

  if (!chatId) {
    const clave = `whatsapp:${w.phone_number_id}:${destino}`
    const { rows: [c] } = await db.query(
      `INSERT INTO fb_chats (clave, comprador, publicacion, canal, contacto_id, cuenta_id, ultimo_at) VALUES ($1, $2, $3, 'whatsapp', $4, $5, NOW())
       ON CONFLICT (empresa_id, clave) DO UPDATE SET actualizado_at = NOW() RETURNING id`,
      [clave, `+${destino}`, `WhatsApp · ${w.numero ?? 'tu número'}`.slice(0, 200), destino, w.phone_number_id])
    chatId = c.id as number
  }
  const { rows: [m] } = await db.query(
    `INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, estado, user_id, enviado_at, intentos)
     VALUES ($1, 'out', 'Tú', $2, 'enviando', $3, NOW(), 1) RETURNING id`, [chatId, texto, userId])
  let error: string | null = null
  let id: string | null = null
  try {
    const componentes = t.variables ? [{ type: 'body', parameters: p.valores.slice(0, t.variables).map(v => ({ type: 'text', text: v })) }] : []
    const r = await graph<{ messages?: { id?: string }[] }>(`${w.phone_number_id}/messages`, {
      token: w.token, metodo: 'POST',
      body: { messaging_product: 'whatsapp', recipient_type: 'individual', to: destino, type: 'template',
        template: { name: t.nombre, language: { code: t.idioma }, ...(componentes.length ? { components: componentes } : {}) } },
    })
    id = r.messages?.[0]?.id ?? null
  } catch (err) {
    const e = err as ErrorMeta
    error = `WhatsApp no lo aceptó: ${e.message}`
    console.error('[whatsapp] plantilla', t.nombre, e.codigo, e.message)
    if (e.codigo === 190) await permisoVencidoWA(db, w.phone_number_id)
  }
  const r = await terminarEnvio(db, m.id, error, id, texto)
  return { ...r, chat_id: chatId }
}
