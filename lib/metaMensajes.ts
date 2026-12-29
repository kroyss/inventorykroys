// Mensajes de Instagram y de la página de Facebook (11-12-2026, mig. 224). Vía OFICIAL de Meta: Messenger Platform +
// Instagram Messaging (Instagram unido a la página, token de la página). Meta entrega cada mensaje al webhook
// (/api/meta/webhook, firmado con el secreto de la app) y las respuestas salen por la Send API. Sin PC ni extensión y
// sin costo por mensaje. Van a la misma bandeja que Marketplace (fb_chats / fb_mensajes) con `canal`.
// Regla de Meta: se responde hasta 24 h después del último mensaje del cliente (VENTANA_H); pasado eso, la bandeja lo dice.
import { createHmac, timingSafeEqual } from 'crypto'
import type { Pool } from 'pg'
import { cifrar, descifrar } from '@/lib/ml'
import type { AdjuntoGuardado } from '@/lib/chatsAdjuntos'
import { esDemo } from '@/lib/demo'
import { avisarMarketplace, botonMensajes, corto, esc } from '@/lib/marketplacePC'

export const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION || 'v24.0'}`
export const VENTANA_H = 24
/** Lo que se le pide a la persona al conectar (Facebook Login). */
export const PERMISOS_META = [
  'pages_show_list', 'pages_read_engagement', 'pages_manage_metadata', 'pages_messaging',
  'instagram_basic', 'instagram_manage_messages', 'business_management',
]

export const REGRESO = '/api/meta/regreso'

/** `state` de Facebook Login firmado: empresa.usuario.hora.firma (el regreso lo compara con la sesión). */
export function firmarEstado(empresaId: number, userId: number, ts = Date.now()) {
  const base = `${empresaId}.${userId}.${ts}`
  return `${base}.${createHmac('sha256', process.env.NEXTAUTH_SECRET ?? '').update('meta:' + base).digest('hex').slice(0, 32)}`
}

export type Canal = 'marketplace' | 'messenger' | 'instagram' | 'whatsapp'

export function configMeta() {
  const appId = process.env.META_APP_ID ?? ''
  const secreto = process.env.META_APP_SECRET ?? ''
  return { appId, secreto, verifyToken: process.env.META_VERIFY_TOKEN ?? '', lista: !!(appId && secreto) }
}

export class ErrorMeta extends Error {
  constructor(message: string, public codigo?: number, public subcodigo?: number) { super(message) }
}

/** Llamada a la Graph API. Los errores de Meta se devuelven con su mensaje (para mostrarlo y dejarlo en el log). */
export async function graph<T = Record<string, unknown>>(ruta: string, opciones: { token?: string; metodo?: 'GET' | 'POST' | 'DELETE';
  query?: Record<string, string>; body?: unknown } = {}): Promise<T> {
  const url = new URL(`${GRAPH}/${ruta.replace(/^\//, '')}`)
  for (const [k, v] of Object.entries(opciones.query ?? {})) url.searchParams.set(k, v)
  if (opciones.token) url.searchParams.set('access_token', opciones.token)
  const r = await fetch(url, {
    method: opciones.metodo ?? 'GET',
    headers: opciones.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
    signal: AbortSignal.timeout(15_000),
  })
  const d = await r.json().catch(() => ({})) as { error?: { message?: string; code?: number; error_subcode?: number } }
  if (!r.ok || d.error) {
    throw new ErrorMeta(d.error?.message ?? `Meta respondió ${r.status}`, d.error?.code, d.error?.error_subcode)
  }
  return d as T
}

/** Firma del webhook: X-Hub-Signature-256 = sha256 HMAC del cuerpo crudo con el secreto de la app. */
export function firmaValida(cuerpo: string, firma: string | null) {
  const { secreto } = configMeta()
  if (!secreto || !firma?.startsWith('sha256=')) return false
  const esperada = Buffer.from('sha256=' + createHmac('sha256', secreto).update(cuerpo).digest('hex'))
  const llegada = Buffer.from(firma)
  return esperada.length === llegada.length && timingSafeEqual(esperada, llegada)
}

// ── Conexión (varias páginas por empresa, cada una con su Instagram unido) ──────
export interface PaginaConectada {
  page_id: string; nombre: string; instagram: string | null; ultimo_evento_at: string | null
  /** 22-12: el Instagram tiene apagado «Permitir acceso a los mensajes» (Meta no entrega ninguno de esa cuenta). */
  ig_cerrado: boolean
}
export interface PaginaElegible { id: string; nombre: string; ig_usuario: string | null; conectada: boolean }
export interface EstadoMeta {
  configurada: boolean          // el servidor tiene la app de Meta (META_APP_ID / META_APP_SECRET)
  paginas: PaginaConectada[]
  /** Tras «Conectar con Facebook» (hasta 1 h): las páginas de la persona, para elegir cuáles conectar. */
  elegibles: PaginaElegible[] | null
  error: string | null
  /** 22-12: Meta todavía no aprueba la app (META_WA_EN_REVISION=1): solo entrega mensajes de personas con rol en ella. */
  enRevision: boolean
}

// ¿El Instagram de la página tiene apagado el acceso a los mensajes? Se le pregunta a Meta y se recuerda (la pantalla se
// refresca cada 15 s): 10 min si está bien, 1 min si está apagado, para que el aviso se vaya pronto al encenderlo.
const SUB_IG_CERRADO = 2534041
const accesoIg = new Map<string, { cerrado: boolean; hasta: number }>()
const consultandoIg = new Map<string, Promise<void>>()
async function consultarIg(pageId: string, tokenCifrado: string) {
  let cerrado = false
  try {
    await graph(`${pageId}/conversations`, { token: descifrar(tokenCifrado), query: { platform: 'instagram', fields: 'id', limit: '1' } })
  } catch (err) {
    cerrado = err instanceof ErrorMeta && err.subcodigo === SUB_IG_CERRADO
    if (!cerrado) console.warn('[meta] no pude revisar el acceso a mensajes de Instagram', pageId, err instanceof Error ? err.message : err)
  }
  accesoIg.set(pageId, { cerrado, hasta: Date.now() + (cerrado ? 60_000 : 600_000) })
}
/** Lo último que se sabe; si venció se vuelve a consultar sin frenar la pantalla más de `esperaMs`. */
export async function igCerrado(pageId: string, tokenCifrado: string, esperaMs = 1200) {
  const g = accesoIg.get(pageId)
  if (g && g.hasta > Date.now()) return g.cerrado
  let p = consultandoIg.get(pageId)
  if (!p) {
    p = consultarIg(pageId, tokenCifrado).finally(() => consultandoIg.delete(pageId))
    consultandoIg.set(pageId, p)
  }
  await Promise.race([p, new Promise(r => setTimeout(r, esperaMs))])
  return accesoIg.get(pageId)?.cerrado ?? false
}

interface CuentaMeta { id: string; name: string; access_token: string; instagram_business_account?: { id: string; username?: string } }

async function cuentas(userToken: string) {
  const d = await graph<{ data: CuentaMeta[] }>('me/accounts', {
    token: userToken, query: { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: '100' },
  })
  return d.data ?? []
}

export async function estadoMeta(db: Pool): Promise<EstadoMeta> {
  const configurada = configMeta().lista
  const { rows } = await db.query(
    `SELECT page_id, page_nombre, ig_usuario, ultimo_evento_at, page_token FROM meta_paginas ORDER BY id`)
  // La Demo es la que mira el revisor de Meta: ahí no van estos avisos.
  const demo = await esDemo(db)
  // Campo por campo: el token de la página nunca sale del servidor.
  const paginas: PaginaConectada[] = await Promise.all(rows.map(async r => ({
    page_id: r.page_id, nombre: r.page_nombre, instagram: r.ig_usuario,
    ultimo_evento_at: r.ultimo_evento_at ? new Date(r.ultimo_evento_at).toISOString() : null,
    ig_cerrado: !demo && !!r.ig_usuario && await igCerrado(r.page_id, r.page_token),
  })))
  const { rows: [l] } = await db.query(`SELECT user_token FROM meta_login WHERE creado_at > NOW() - INTERVAL '1 hour'`)
  let elegibles: PaginaElegible[] | null = null
  let error: string | null = null
  if (l) {
    try {
      const ya = new Set(paginas.map(p => p.page_id))
      elegibles = (await cuentas(descifrar(l.user_token))).map(c => ({
        id: c.id, nombre: c.name, ig_usuario: c.instagram_business_account?.username ?? null, conectada: ya.has(c.id) }))
    } catch (err) {
      error = `No pude leer tus páginas de Facebook: ${err instanceof Error ? err.message : err}. Vuelve a tocar «Conectar con Facebook».`
      console.error('[meta] leer páginas', err instanceof Error ? err.message : err)
    }
  }
  return { configurada, paginas, elegibles, error, enRevision: !demo && process.env.META_WA_EN_REVISION === '1' }
}

/** Regreso de Facebook Login: código → token de la persona (largo). Si tiene UNA sola página se conecta sola; si tiene
 *  varias, se eligen en la tarjeta (el token queda 1 h). Devuelve cuántas páginas tiene. */
export async function guardarLogin(db: Pool, code: string, redirectUri: string, userId: number | null) {
  const { appId, secreto } = configMeta()
  const corto = await graph<{ access_token: string }>('oauth/access_token', {
    query: { client_id: appId, client_secret: secreto, redirect_uri: redirectUri, code },
  })
  const largo = await graph<{ access_token: string }>('oauth/access_token', {
    query: { grant_type: 'fb_exchange_token', client_id: appId, client_secret: secreto, fb_exchange_token: corto.access_token },
  })
  await db.query(
    `INSERT INTO meta_login (user_token, user_id) VALUES ($1, $2)
     ON CONFLICT (empresa_id) DO UPDATE SET user_token = EXCLUDED.user_token, user_id = EXCLUDED.user_id, creado_at = NOW()`,
    [cifrar(largo.access_token), userId])
  const lista = await cuentas(largo.access_token)
  if (!lista.length) throw new ErrorMeta('Facebook no devolvió ninguna página: al conectar, marca las páginas (y sus Instagram) que quieres usar')
  if (lista.length === 1) await conectarPagina(db, lista[0].id, userId)
  return lista.length
}

/** Conecta una página: guarda su token, la suscribe a los mensajes y anota su Instagram unido. Reconectar la actualiza. */
export async function conectarPagina(db: Pool, pageId: string, userId: number | null) {
  const { rows: [l] } = await db.query(`SELECT user_token FROM meta_login WHERE creado_at > NOW() - INTERVAL '1 hour'`)
  if (!l) throw new ErrorMeta('Pasó mucho rato: vuelve a tocar «Conectar con Facebook»')
  const c = (await cuentas(descifrar(l.user_token))).find(x => x.id === pageId)
  if (!c) throw new ErrorMeta('Esa página ya no aparece en tu Facebook: vuelve a conectar')
  await graph(`${c.id}/subscribed_apps`, { token: c.access_token, metodo: 'POST',
    query: { subscribed_fields: 'messages,message_echoes,messaging_postbacks' } })
  const ig = c.instagram_business_account
  try {
    await db.query(
      `INSERT INTO meta_paginas (page_id, page_nombre, page_token, ig_id, ig_usuario, conectada_por) VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (page_id) DO UPDATE SET page_nombre = EXCLUDED.page_nombre, page_token = EXCLUDED.page_token,
         ig_id = EXCLUDED.ig_id, ig_usuario = EXCLUDED.ig_usuario, conectada_por = EXCLUDED.conectada_por, conectada_at = NOW()`,
      [c.id, c.name.slice(0, 200), cifrar(c.access_token), ig?.id ?? null, ig?.username ?? null, userId])
  } catch (err) {
    // Otra empresa ya la tiene (la fila no se ve por RLS) o su Instagram está en otra página conectada.
    if ((err as { code?: string }).code === '23505' || (err as { code?: string }).code === '42501') {
      throw new ErrorMeta('Esa página o su Instagram ya está conectado en otra empresa del sistema')
    }
    throw err
  }
  return { pagina: c.name, instagram: ig?.username ?? null }
}

/** Desconectar una página: se quita la suscripción en Meta (si falla, igual se borra aquí). Los chats quedan. */
export async function desconectarPagina(db: Pool, pageId: string) {
  const { rows: [m] } = await db.query(`SELECT page_id, page_token FROM meta_paginas WHERE page_id = $1`, [pageId])
  if (!m) return false
  await graph(`${m.page_id}/subscribed_apps`, { token: descifrar(m.page_token), metodo: 'DELETE' })
    .catch(err => console.warn('[meta] no pude quitar la suscripción', err instanceof Error ? err.message : err))
  await db.query(`DELETE FROM meta_paginas WHERE page_id = $1`, [pageId])
  return true
}

// ── Mensajes que entrega Meta ─────────────────────────────────────────────────
interface Adjunto { type?: string; payload?: { url?: string; title?: string } }
export interface EventoMeta {
  sender?: { id?: string }; recipient?: { id?: string }; timestamp?: number
  message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean; attachments?: Adjunto[] }
  postback?: { mid?: string; title?: string; payload?: string }
}

const NOMBRE_ADJUNTO: Record<string, string> = { image: 'Una foto', video: 'Un video', audio: 'Un audio', file: 'Un archivo', sticker: 'Un sticker' }
const TIPO_ADJUNTO: Record<string, AdjuntoGuardado['tipo']> = { image: 'image', video: 'video', audio: 'audio', file: 'document', sticker: 'sticker' }
const adjuntosDe = (e: EventoMeta): AdjuntoGuardado[] => (e.message?.attachments ?? []).flatMap(a =>
  a.payload?.url && TIPO_ADJUNTO[a.type ?? ''] ? [{ tipo: TIPO_ADJUNTO[a.type!], url: a.payload.url }] : [])
function textoDe(e: EventoMeta) {
  if (e.postback) return e.postback.title || e.postback.payload || '(botón)'
  const partes: string[] = []
  if (e.message?.text) partes.push(e.message.text)
  for (const a of e.message?.attachments ?? []) {
    const n = NOMBRE_ADJUNTO[a.type ?? ''] ?? (a.type === 'share' || a.type === 'ig_reel' || a.type === 'story_mention' ? 'Compartió una publicación' : 'Un adjunto')
    // El archivo se ve en el chat (mig. 242); lo que no es archivo (una publicación compartida) deja su enlace.
    partes.push(a.payload?.url && !TIPO_ADJUNTO[a.type ?? ''] ? `${n}: ${a.payload.url}` : n)
  }
  return partes.join('\n').trim() || '(mensaje sin texto)'
}

/** Nombre del cliente (una vez por chat). Si Meta no lo da, queda genérico. */
async function nombreContacto(canal: 'messenger' | 'instagram', id: string, token: string) {
  try {
    if (canal === 'instagram') {
      const d = await graph<{ name?: string; username?: string }>(id, { token, query: { fields: 'name,username' } })
      return d.name && d.username ? `${d.name} (@${d.username})` : d.username ? `@${d.username}` : d.name || 'Cliente de Instagram'
    }
    const d = await graph<{ first_name?: string; last_name?: string; name?: string }>(id, { token, query: { fields: 'first_name,last_name' } })
    return [d.first_name, d.last_name].filter(Boolean).join(' ') || d.name || 'Cliente de Messenger'
  } catch (err) {
    console.warn('[meta] nombre del contacto', canal, err instanceof Error ? err.message : err)
    return canal === 'instagram' ? 'Cliente de Instagram' : 'Cliente de Messenger'
  }
}

/**
 * Guarda un evento del webhook. `cuentaId` = la página (Messenger) o el Instagram que recibió. Los «echo» son lo que
 * mandó el negocio (desde el sistema, la app de Instagram o Meta Business Suite): se guardan como salidos y no se repiten.
 */
export async function guardarEvento(db: Pool, empresaId: number, canal: 'messenger' | 'instagram', cuentaId: string, e: EventoMeta) {
  const mid = e.message?.mid ?? e.postback?.mid
  if (!mid || e.message?.is_deleted) return
  const out = !!e.message?.is_echo
  const contacto = out ? e.recipient?.id : e.sender?.id
  if (!contacto || contacto === cuentaId) return
  const texto = textoDe(e).slice(0, 5000)
  const adjuntos = adjuntosDe(e)
  const fecha = e.timestamp ? new Date(e.timestamp) : new Date()
  const huella = `mid:${mid}`.slice(0, 1000)
  const clave = `${canal}:${cuentaId}:${contacto}`

  const { rows: [conex] } = await db.query(
    `SELECT page_token, page_nombre, ig_usuario FROM meta_paginas WHERE page_id = $1 OR ig_id = $1`, [cuentaId])
  let { rows: [chat] } = await db.query(`SELECT id, comprador FROM fb_chats WHERE clave = $1`, [clave])
  if (!chat) {
    // Si el token no se puede leer, el mensaje entra igual (con nombre genérico) y queda en el log.
    let token: string | null = null
    try { token = conex?.page_token ? descifrar(conex.page_token) : null } catch (err) { console.error('[meta] token de la página', cuentaId, err instanceof Error ? err.message : err) }
    const nombre = token ? await nombreContacto(canal, contacto, token) : (canal === 'instagram' ? 'Cliente de Instagram' : 'Cliente de Messenger')
    const donde = canal === 'instagram' ? (conex?.ig_usuario ? `Instagram · @${conex.ig_usuario}` : 'Instagram') : (conex?.page_nombre ? `Messenger · ${conex.page_nombre}` : 'Messenger')
    ;({ rows: [chat] } = await db.query(
      `INSERT INTO fb_chats (clave, comprador, publicacion, canal, contacto_id, cuenta_id, ultimo_at) VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (empresa_id, clave) DO UPDATE SET actualizado_at = NOW() RETURNING id, comprador`,
      [clave, nombre.slice(0, 120), donde.slice(0, 200), canal, contacto, cuentaId, fecha]))
  }

  if (out) {
    // Una respuesta escrita en el sistema que Meta devuelve como «echo»: se le pone el mid en vez de duplicarla.
    const { rowCount } = await db.query(
      `UPDATE fb_mensajes SET huella = $3
       WHERE id = (SELECT id FROM fb_mensajes WHERE chat_id = $1 AND direccion = 'out' AND huella IS NULL
                     AND estado IN ('enviando', 'enviado') AND texto = $2 ORDER BY id LIMIT 1)
         AND NOT EXISTS (SELECT 1 FROM fb_mensajes WHERE chat_id = $1 AND huella = $3)`,
      [chat.id, texto, huella])
    if (rowCount) return
  }
  const { rowCount } = await db.query(
    `INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, fecha, huella, estado, creado_at, enviado_at, adjuntos)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $5, CASE WHEN $2 = 'out' THEN $5::timestamptz END, $8::jsonb)
     ON CONFLICT (empresa_id, chat_id, huella) WHERE huella IS NOT NULL DO NOTHING`,
    [chat.id, out ? 'out' : 'in', out ? (canal === 'instagram' ? 'Desde Instagram' : 'Desde Meta') : chat.comprador, texto, fecha, huella, out ? 'enviado' : 'recibido', adjuntos.length ? JSON.stringify(adjuntos) : null])
  if (!rowCount) return
  const resumen = (out ? 'Tú: ' : '') + texto.replace(/\s+/g, ' ').slice(0, 200)
  await db.query(
    `UPDATE fb_chats SET resumen = $2, resumen_leido = $2, pendiente = $3, ultimo_at = GREATEST(COALESCE(ultimo_at, $4), $4),
       ultimo_in_at = CASE WHEN $3 THEN $4 ELSE ultimo_in_at END,
       leido_sistema_at = CASE WHEN $3 THEN NULL ELSE leido_sistema_at END, actualizado_at = NOW()
     WHERE id = $1`, [chat.id, resumen, !out, fecha])
  await db.query(`UPDATE meta_paginas SET ultimo_evento_at = NOW() WHERE page_id = $1 OR ig_id = $1`, [cuentaId])
  if (!out) {
    const red = canal === 'instagram' ? 'Instagram' : 'Messenger'
    await avisarMarketplace(empresaId, 'fb_mensaje', `${chat.id}:${Math.floor(Date.now() / 600_000)}`,
      `💬 <b>Mensaje nuevo en ${red}</b>${conex ? ` (${esc(canal === 'instagram' && conex.ig_usuario ? '@' + conex.ig_usuario : conex.page_nombre)})` : ''}\n${esc(chat.comprador)}\n«${esc(corto(texto, 300))}»`, botonMensajes())
  }
}

// ── Responder ─────────────────────────────────────────────────────────────────
/** Envía por la Send API una respuesta ya guardada «enviando». Queda «enviado» (con el mid) o «fallo» con el motivo. */
export async function enviarMeta(db: Pool, mensajeId: number) {
  const { rows: [m] } = await db.query(
    `SELECT m.texto, c.canal, c.contacto_id, c.cuenta_id, c.ultimo_in_at FROM fb_mensajes m JOIN fb_chats c ON c.id = m.chat_id WHERE m.id = $1`, [mensajeId])
  const { rows: [conex] } = await db.query(
    `SELECT page_id, page_token FROM meta_paginas WHERE page_id = $1 OR ig_id = $1`, [m?.cuenta_id ?? ''])
  let error: string | null = null
  let mid: string | null = null
  if (!conex) error = 'Esa cuenta ya no está conectada: conéctala de nuevo en «Conexiones»'
  else if (!m?.contacto_id) error = 'Este chat no tiene a quién responder'
  else {
    try {
      const r = await graph<{ message_id?: string }>(`${conex.page_id}/messages`, {
        token: descifrar(conex.page_token), metodo: 'POST',
        body: { recipient: { id: m.contacto_id }, messaging_type: 'RESPONSE', message: { text: m.texto } },
      })
      mid = r.message_id ?? null
    } catch (err) {
      const e = err as ErrorMeta
      error = e.codigo === 10 || e.subcodigo === 2018278 || e.subcodigo === 2534022
        ? `Meta no deja responder por aquí: pasaron más de ${VENTANA_H} horas desde el último mensaje del cliente. Respóndele desde ${m.canal === 'instagram' ? 'Instagram' : 'Messenger'}.`
        : `Meta no lo aceptó: ${e.message}`
      console.error('[meta] envío', mensajeId, e.codigo, e.subcodigo, e.message)
    }
  }
  if (error) {
    await db.query(`UPDATE fb_mensajes SET estado = 'fallo', error = $2 WHERE id = $1`, [mensajeId, error.slice(0, 500)])
    return { ok: false as const, error }
  }
  await db.query(
    `UPDATE fb_mensajes SET estado = 'enviado', error = NULL, enviado_at = NOW(),
       huella = CASE WHEN huella IS NULL AND $2::text IS NOT NULL
                      AND NOT EXISTS (SELECT 1 FROM fb_mensajes x WHERE x.chat_id = fb_mensajes.chat_id AND x.huella = 'mid:' || $2)
                     THEN 'mid:' || $2 ELSE huella END
     WHERE id = $1`, [mensajeId, mid])
  await db.query(
    `UPDATE fb_chats SET pendiente = FALSE, resumen = $2, resumen_leido = $2, ultimo_at = NOW(), actualizado_at = NOW()
     WHERE id = (SELECT chat_id FROM fb_mensajes WHERE id = $1)`, [mensajeId, ('Tú: ' + (m?.texto ?? '')).replace(/\s+/g, ' ').slice(0, 200)])
  return { ok: true as const }
}

/** ¿Se puede responder por la API? (ventana de 24 h desde el último mensaje del cliente). */
export const ventanaAbierta = (ultimoIn: Date | string | null) =>
  !!ultimoIn && Date.now() - new Date(ultimoIn).getTime() < VENTANA_H * 3_600_000
