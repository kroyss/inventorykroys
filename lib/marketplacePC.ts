// Marketplace → Mensajes (10-12-2026, mig. 222; Fase A). La «PC de Marketplace»: un Chrome con la sesión de Facebook y
// el Asistente de Marketplace 0.2+ (tools/asistente-marketplace) que nadie usa. Cada 30 s le pregunta al sistema
// (latido); cada pocos minutos lee la bandeja de Marketplace y sube chats y mensajes; las respuestas escritas en el
// sistema las escribe y envía en Facebook, una por vez y con pausas de persona. Ante una verificación, un captcha o la
// sesión cerrada se DETIENE (nunca intenta resolverlo) y avisa: sigue cuando alguien lo resuelve en la PC y toca
// «Ya lo resolví» en el sistema. Facebook no tiene API para esto: es la sesión del vendedor (riesgo aceptado por el dueño).
import { NextRequest, NextResponse } from 'next/server'
import { createHash, randomBytes } from 'crypto'
import type { Pool } from 'pg'
import { dbEmpresa, dbGlobal } from '@/lib/db'
import { enviarTelegram, ENTORNO, esc, corto, urlSistema, type Boton } from '@/lib/telegram'
import { leerPrefs } from '@/lib/avisosTelegram'
import { puede } from '@/lib/permisos'
import type { AdjuntoGuardado, TipoAdjunto } from '@/lib/chatsAdjuntos'

/** Cada cuánto se lee la bandeja (con «Revisar ahora» se lee al próximo latido). */
export const REVISAR_CADA_MIN = 4
/** Chats que se abren por lectura (cada uno se abre con pausas: no más que esto para parecer persona). */
export const ABRIR_POR_RONDA = 5
/** 13-12 (0.2.6): un chat que ya no está arriba en la bandeja (Facebook carga ~23 y el resto al bajar) se busca bajando;
 *  si después de estos intentos no aparece, deja de reintentarse y queda en rojo con su motivo. */
export const REINTENTOS_FUERA = 3
/** «En la bandeja que leyó la PC»: guardarBandeja toca actualizado_at de cada fila que ve (se lee cada ~4 min). */
const SQL_VISTO_RECIEN = `actualizado_at > NOW() - INTERVAL '10 minutes'`
/** Una respuesta «enviando» que el asistente no confirmó en esto queda en fallo (nunca se reenvía sola: podría duplicarse). */
export const ENVIANDO_MAX_MIN = 5
/** Sin latido en esto, la PC se muestra como apagada (y se avisa por Telegram). */
export const PC_APAGADA_MIN = 15

export const hashClave = (t: string) => createHash('sha256').update(t).digest('hex')
export const nuevaClave = () => `fb_${randomBytes(24).toString('hex')}`

/** «Comprador · publicación» como lo muestra Facebook, sin mayúsculas ni espacios de más: identifica el chat. */
export const claveChat = (comprador: string, publicacion: string) =>
  `${comprador} · ${publicacion}`.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 300)

/** La PC se autentica con `x-fb-clave: fb_…` (Authorization queda libre para la clave de nginx en staging). */
export async function autenticarPC(req: NextRequest): Promise<{ db: Pool; empresaId: number } | { error: NextResponse }> {
  const clave = (req.headers.get('x-fb-clave') ?? '').trim()
  if (!/^fb_[0-9a-f]{48}$/.test(clave)) return { error: NextResponse.json({ error: 'Clave de la PC inválida' }, { status: 401 }) }
  const { rows: [emp] } = await dbGlobal().query(`SELECT empresa_id, country, modulos FROM fb_pc_empresa($1)`, [hashClave(clave)])
  if (!emp) return { error: NextResponse.json({ error: 'Clave revocada: genera una nueva en el sistema (Marketplace → Mensajes)' }, { status: 401 }) }
  if (!emp.modulos?.includes('marketplace_fb')) return { error: NextResponse.json({ error: 'La empresa no tiene el módulo Marketplace' }, { status: 403 }) }
  return { db: dbEmpresa(emp.empresa_id, emp.country), empresaId: emp.empresa_id }
}

const MESES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12,
}
const DIAS: Record<string, number> = {
  domingo: 0, dom: 0, lunes: 1, lun: 1, martes: 2, mar: 2, miercoles: 3, mie: 3, jueves: 4, jue: 4, viernes: 5, vie: 5, sabado: 6, sab: 6,
  sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, friday: 5, fri: 5, saturday: 6, sat: 6,
}
/**
 * Fecha de un mensaje como la escribe Facebook, con la hora de la PC de Marketplace → «YYYY-MM-DD HH:MM» (hora de la PC).
 *  · «18 de septiembre de 2026, 2:13 pm» / «September 18, 2026 at 2:13 PM» (viejos)
 *  · «10 de diciembre, 11:05» (este año) · «miércoles 13:30» / «Wed 1:30 PM» (esta semana) · «ayer 9:10» · «7:18am» (hoy)
 * `hoy` = «YYYY-MM-DD» de la PC. Lo que no se entienda queda en null (se guarda igual, ordenado por llegada).
 */
export function fechaDeFacebook(txt: string, hoy?: string | null): string | null {
  const t = txt.toLowerCase().replace(/[  ]/g, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '')
  const hm = t.match(/(\d{1,2}):(\d{2})\s*([ap])\.?\s*m\b\.?/) ?? t.match(/(\d{1,2}):(\d{2})()/)
  if (!hm) return null
  let h = +hm[1]
  if (hm[3] === 'p' && h < 12) h += 12
  if (hm[3] === 'a' && h === 12) h = 0
  if (h > 23 || +hm[2] > 59) return null
  const p = (n: number) => String(n).padStart(2, '0')
  const sale = (y: number, m: number, d: number) => `${y}-${p(m)}-${p(d)} ${p(h)}:${hm[2]}`
  const ref = hoy && /^\d{4}-\d{2}-\d{2}$/.test(hoy) ? new Date(`${hoy}T12:00:00Z`) : null
  const corrida = (dias: number) => { const d = new Date(ref!.getTime() - dias * 86_400_000); return sale(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) }

  const es = t.match(/(\d{1,2}) de ([a-z]+)(?: de (\d{4}))?/)
  const en = t.match(/\b([a-z]+) (\d{1,2})(?:,? (\d{4}))?\b/)
  const conMes = es && MESES[es[2]] ? { d: +es[1], m: MESES[es[2]], y: es[3] } : en && MESES[en[1]] ? { d: +en[2], m: MESES[en[1]], y: en[3] } : null
  if (conMes) {
    if (conMes.y) return sale(+conMes.y, conMes.m, conMes.d)
    if (!ref) return null
    let y = ref.getUTCFullYear()
    if (conMes.m > ref.getUTCMonth() + 1 || (conMes.m === ref.getUTCMonth() + 1 && conMes.d > ref.getUTCDate())) y--   // «28 de diciembre» leído en enero
    return sale(y, conMes.m, conMes.d)
  }
  if (!ref) return null
  if (/\b(ayer|yesterday)\b/.test(t)) return corrida(1)
  const dia = t.match(/^([a-z]+)\.?\s/)
  if (dia && DIAS[dia[1]] !== undefined) {
    const atras = ((ref.getUTCDay() - DIAS[dia[1]]) + 7) % 7 || 7   // hoy Facebook no pone el día
    return corrida(atras)
  }
  if (/^\s*(\d{1,2}):(\d{2})/.test(t) || /^\s*(hoy|today)\b/.test(t)) return corrida(0)
  return null
}

/** Zona horaria que manda la PC (Intl); si no es válida, la del país. */
export function zonaPC(tz: string | null | undefined, porDefecto = 'America/Caracas') {
  if (!tz) return porDefecto
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz } catch { return porDefecto }
}

export interface EstadoPC {
  conectada: boolean
  estado: 'nueva' | 'ok' | 'sin_sesion' | 'verificacion' | 'error'
  detalle: string | null
  estado_at: string | null
  latido_at: string | null
  revisado_at: string | null
  version: string | null
  pausada: boolean
  apagada: boolean
  /** mig. 223: chats con algo que el sistema todavía no leyó, y los que la PC no pudo abrir (con el último motivo). */
  por_leer: number
  sin_poder_leer: number
  error_lectura: string | null
  /** mig. 225 (Asistente 0.2.5+): el paso en el que está la PC y cuándo lo dijo; pedido_at = último «Revisar ahora». */
  actividad: string | null
  actividad_at: string | null
  pedido_at: string | null
  /** Los chats que la PC no pudo abrir, con su motivo (para nombrarlos en la tarjeta); reintenta = se vuelve a probar. */
  fallidos: { id: number; comprador: string; error: string | null; reintenta: boolean }[]
}

export async function estadoPC(db: Pool): Promise<EstadoPC> {
  const { rows: [p] } = await db.query(
    `SELECT estado, estado_detalle, estado_at, latido_at, revisado_at, version, pausada, actividad, actividad_at, pedido_at,
            (latido_at IS NULL OR latido_at < NOW() - make_interval(mins => $1)) AS apagada
     FROM fb_pc`, [PC_APAGADA_MIN])
  if (!p) return { conectada: false, estado: 'nueva', detalle: null, estado_at: null, latido_at: null, revisado_at: null, version: null, pausada: false, apagada: true,
    por_leer: 0, sin_poder_leer: 0, error_lectura: null, actividad: null, actividad_at: null, pedido_at: null, fallidos: [] }
  const { rows: [l] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE resumen_leido IS DISTINCT FROM resumen AND (${SQL_VISTO_RECIEN} OR fallos_lectura < ${REINTENTOS_FUERA}))::int AS por_leer,
            COUNT(*) FILTER (WHERE resumen_leido IS DISTINCT FROM resumen AND fallos_lectura > 0 AND (${SQL_VISTO_RECIEN} OR fallos_lectura < ${REINTENTOS_FUERA}))::int AS sin_poder_leer,
            (ARRAY_AGG(error_lectura ORDER BY actualizado_at DESC) FILTER (WHERE fallos_lectura > 0 AND resumen_leido IS DISTINCT FROM resumen))[1] AS error_lectura
     FROM fb_chats WHERE resumen IS NOT NULL AND canal = 'marketplace'`)
  const { rows: fallidos } = await db.query(
    `SELECT id, comprador, error_lectura AS error, (${SQL_VISTO_RECIEN} OR fallos_lectura < ${REINTENTOS_FUERA}) AS reintenta FROM fb_chats
     WHERE canal = 'marketplace' AND resumen IS NOT NULL AND fallos_lectura > 0 AND resumen_leido IS DISTINCT FROM resumen
     ORDER BY actualizado_at DESC LIMIT 5`)
  const iso = (v: Date | null) => v ? new Date(v).toISOString() : null
  return { conectada: true, estado: p.estado, detalle: p.estado_detalle, estado_at: iso(p.estado_at), latido_at: iso(p.latido_at),
    revisado_at: iso(p.revisado_at), version: p.version, pausada: p.pausada, apagada: p.apagada,
    por_leer: l.por_leer, sin_poder_leer: l.sin_poder_leer, error_lectura: l.error_lectura,
    actividad: p.actividad, actividad_at: iso(p.actividad_at), pedido_at: iso(p.pedido_at), fallidos }
}

/** Respuestas que quedaron «enviando» sin confirmación: pasan a fallo (que la persona decida si reintenta). */
export async function vencerEnviando(db: Pool) {
  await db.query(
    `UPDATE fb_mensajes m SET estado = 'fallo',
       error = CASE WHEN c.canal = 'marketplace'
         THEN 'La PC no confirmó el envío: revisa en Facebook si salió antes de reintentar (para no mandarlo dos veces)'
         ELSE 'Meta no confirmó el envío: revisa en Instagram o Messenger si salió antes de reintentar' END
     FROM fb_chats c
     WHERE c.id = m.chat_id AND m.estado = 'enviando' AND m.enviado_at < NOW() - make_interval(mins => $1)`, [ENVIANDO_MAX_MIN])
}

// ── Lo que sube la PC ───────────────────────────────────────────────────────
export interface FilaBandeja {
  comprador: string; publicacion: string; resumen: string; no_leido: boolean; espera: boolean
}
export interface MensajeLeido { autor: string; out: boolean; texto: string; fecha_txt: string }

/** Guarda la bandeja (lo que se ve sin abrir los chats) y dice qué chats abrir para leer los mensajes: los que muestran
 *  algo que el sistema todavía no leyó (resumen ≠ resumen_leido, mig. 223). Un chat que no se pudo abrir se reintenta solo
 *  en la vuelta siguiente (los sin leer de Facebook primero, después los que menos fallaron, de arriba hacia abajo). */
export async function guardarBandeja(db: Pool, filas: FilaBandeja[]) {
  const claves: string[] = []
  for (const [i, f] of filas.entries()) {
    const clave = claveChat(f.comprador, f.publicacion)
    claves.push(clave)
    await db.query(
      `INSERT INTO fb_chats (clave, comprador, publicacion, resumen, no_leido, pendiente, ultimo_at, orden)
       VALUES ($1, $2, $3, $4, $5, $6, NOW(), $7)
       ON CONFLICT (empresa_id, clave) DO UPDATE SET
         resumen = EXCLUDED.resumen, no_leido = EXCLUDED.no_leido, orden = EXCLUDED.orden,
         pendiente = CASE WHEN fb_chats.resumen IS DISTINCT FROM EXCLUDED.resumen THEN EXCLUDED.pendiente ELSE fb_chats.pendiente END,
         ultimo_at = CASE WHEN fb_chats.resumen IS DISTINCT FROM EXCLUDED.resumen THEN NOW() ELSE fb_chats.ultimo_at END,
         actualizado_at = NOW()`,
      [clave, f.comprador.slice(0, 120), f.publicacion.slice(0, 200), f.resumen.slice(0, 500), f.no_leido, f.espera || f.no_leido, i])
  }
  if (!claves.length) return []
  // 13-12 (0.2.6): también los pendientes que ya no están arriba (Miguel, Aly: Facebook solo carga ~23 sin bajar); la PC
  // baja por la lista hasta encontrarlos. Primero los que se ven; los de afuera hasta REINTENTOS_FUERA intentos.
  const { rows } = await db.query(
    `SELECT comprador, publicacion FROM fb_chats
     WHERE canal = 'marketplace' AND resumen IS NOT NULL AND resumen_leido IS DISTINCT FROM resumen
       AND (clave = ANY($1) OR fallos_lectura < ${REINTENTOS_FUERA})
     ORDER BY (clave = ANY($1)) DESC, no_leido DESC, fallos_lectura, orden LIMIT $2`, [claves, ABRIR_POR_RONDA])
  return rows as { comprador: string; publicacion: string }[]
}

/** La PC no pudo abrir o leer un chat: se cuenta (se reintenta en la próxima vuelta) y queda en el log. */
export async function falloLectura(db: Pool, comprador: string, publicacion: string, error: string) {
  console.warn('[marketplace pc] no pude leer el chat', comprador, '·', publicacion, '·', error)
  await db.query(
    `UPDATE fb_chats SET fallos_lectura = fallos_lectura + 1, error_lectura = $2 WHERE clave = $1`,
    [claveChat(comprador, publicacion), error.slice(0, 300)])
}

/** Guarda los mensajes de un chat abierto. Devuelve los nuevos del comprador (para avisar). */
export async function guardarMensajes(db: Pool, comprador: string, publicacion: string, mensajes: MensajeLeido[],
  reloj: { hoy?: string | null; tz?: string | null } = {}) {
  const tz = zonaPC(reloj.tz)
  const clave = claveChat(comprador, publicacion)
  const { rows: [chat] } = await db.query(
    `INSERT INTO fb_chats (clave, comprador, publicacion) VALUES ($1, $2, $3)
     ON CONFLICT (empresa_id, clave) DO UPDATE SET actualizado_at = NOW() RETURNING id`,
    [clave, comprador.slice(0, 120), publicacion.slice(0, 200)])
  const nuevos: string[] = []
  for (const m of mensajes) {
    const texto = m.texto.slice(0, 5000)
    const fecha = fechaDeFacebook(m.fecha_txt, reloj.hoy)
    // 0.2.1: la huella va con la fecha REAL (Facebook escribe «7:18am» hoy y «jueves 7:18» mañana: el mismo mensaje).
    const huella = `${m.out ? 'out' : 'in'}|${fecha ?? m.fecha_txt}|${texto}`.slice(0, 1000)
    if (m.out) {
      // Una respuesta escrita en el sistema y ya enviada: se le pone la huella en vez de duplicarla.
      const { rowCount } = await db.query(
        `UPDATE fb_mensajes SET huella = $3, fecha_txt = $4, fecha = COALESCE($5::timestamp AT TIME ZONE $6, fecha)
         WHERE id = (SELECT id FROM fb_mensajes WHERE chat_id = $1 AND direccion = 'out' AND huella IS NULL
                       AND estado = 'enviado' AND texto = $2 ORDER BY id LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM fb_mensajes WHERE chat_id = $1 AND huella = $3)`,
        [chat.id, texto, huella, m.fecha_txt, fecha, tz])
      if (rowCount) continue
    }
    const { rowCount } = await db.query(
      `INSERT INTO fb_mensajes (chat_id, direccion, autor, texto, fecha_txt, fecha, huella, estado, creado_at)
       VALUES ($1, $2, $3, $4, $5, $6::timestamp AT TIME ZONE $8, $7, 'recibido', COALESCE($6::timestamp AT TIME ZONE $8, NOW()))
       ON CONFLICT (empresa_id, chat_id, huella) WHERE huella IS NOT NULL DO NOTHING`,
      [chat.id, m.out ? 'out' : 'in', m.autor.slice(0, 120), texto, m.fecha_txt.slice(0, 80), fecha, huella, tz])
    if (rowCount && !m.out) nuevos.push(texto)
  }
  await db.query(`UPDATE fb_chats SET resumen_leido = resumen, fallos_lectura = 0, error_lectura = NULL WHERE id = $1`, [chat.id])
  const ultimo = mensajes[mensajes.length - 1]
  if (ultimo) {
    await db.query(
      `UPDATE fb_chats SET pendiente = $2, no_leido = FALSE,
         ultimo_in_at = CASE WHEN $3 THEN NOW() ELSE ultimo_in_at END,
         ultimo_at = CASE WHEN $3 THEN NOW() ELSE ultimo_at END,
         leido_sistema_at = CASE WHEN $3 THEN NULL ELSE leido_sistema_at END, actualizado_at = NOW()
       WHERE id = $1`, [chat.id, !ultimo.out, nuevos.length > 0])
  }
  return { chatId: chat.id as number, nuevos }
}

// ── Telegram ────────────────────────────────────────────────────────────────
/** A quienes pueden responder en Marketplace (admins + permiso editar_publicaciones; con Chats, permiso ver_chats) con Telegram conectado.
 *  `ref` evita repetir (avisos_enviados). Falla de Telegram = queda en el log, no frena la lectura. */
export async function avisarMarketplace(empresaId: number, tipo: string, ref: string, html: string, boton: Boton) {
  try {
    const { rows } = await dbGlobal().query(
      `SELECT t.user_id, t.chat_id::text, ue.role, ue.permisos, ue.avisos, e.modulos
       FROM telegram_usuarios t
       JOIN users u ON u.id = t.user_id AND u.is_active
       JOIN usuario_empresas ue ON ue.user_id = t.user_id AND ue.empresa_id = $1
       JOIN empresas e ON e.id = ue.empresa_id
       WHERE t.chat_id IS NOT NULL AND t.entorno = $2`, [empresaId, ENTORNO])
    for (const d of rows) {
      // 14-12: con el módulo Chats, los mensajes (Instagram, Messenger y Marketplace) se responden en Chats: llega a quien
      // tiene «Chats» y el botón lleva ahí. Los avisos de la PC (verificación, sesión…) siguen yendo a Marketplace.
      // 29-12: los avisos de WhatsApp (cuenta y plantillas, lib/whatsappSync.ts) son siempre de Redes.
      const deWA = tipo.startsWith('wa_')
      const enChats = deWA || (tipo === 'fb_mensaje' && (d.modulos ?? []).includes('chats'))
      if (!puede({ role: d.role, permisos: d.permisos ?? undefined, modulos: d.modulos }, enChats ? 'ver_chats' : 'editar_publicaciones')) continue
      if (tipo === 'fb_mensaje' && !leerPrefs(d.avisos).mensaje) continue
      const { rowCount } = await dbGlobal().query(
        `INSERT INTO avisos_enviados (user_id, empresa_id, tipo, ref) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
        [d.user_id, empresaId, tipo, ref])
      if (!rowCount) continue
      await enviarTelegram(d.chat_id, html, [[enChats && !deWA ? botonMensajes(`${RUTA_CHATS}?chat=${ref.split(':')[0]}`) : boton]]).catch(err =>
        console.error('[marketplace telegram]', d.user_id, tipo, err instanceof Error ? err.message : err))
    }
  } catch (err) {
    console.error('[marketplace telegram]', tipo, err instanceof Error ? err.message : err)
  }
}

export const RUTA_MENSAJES = '/publicaciones/marketplace/mensajes'
/** 14-12: la bandeja «Chats» (módulo chats): Instagram y Messenger, y Marketplace si la empresa lo tiene. */
export const RUTA_CHATS = '/chats'
export const botonMensajes = (ruta: string = RUTA_MENSAJES): Boton => ({ texto: '💬 Responder en el sistema', url: urlSistema(ruta) })
export const botonRedes = (): Boton => ({ texto: 'Abrir Redes', url: urlSistema(RUTA_CHATS) })
export { esc, corto }

// ── Pantalla Marketplace → Mensajes ─────────────────────────────────────────
export interface ChatFB {
  id: number; comprador: string; publicacion: string; resumen: string | null
  pendiente: boolean; sin_ver: boolean; ultimo_at: string; por_enviar: number; fallidos: number
  /** mig. 224: de dónde viene; en Instagram/Messenger, si todavía se puede responder (24 h desde el último del cliente). */
  canal: 'marketplace' | 'messenger' | 'instagram' | 'whatsapp'; ventana_abierta: boolean
  /** Hasta cuándo se puede responder (null = Marketplace o el cliente no ha escrito). */
  responde_hasta: string | null
  /** WhatsApp: su número en dígitos, para abrir el chat en la app. */
  telefono: string | null
  /** WhatsApp: el número de la empresa por el que entra y sale este chat (phone_number_id; mig. 244 le pone nombre). */
  numero_id: string | null
  /** Solo al buscar: el mensaje donde aparece lo buscado. */
  coincide?: string | null
}
export interface MensajeFB {
  id: number; out: boolean; autor: string | null; texto: string; fecha_txt: string | null; creado_at: string
  estado: 'recibido' | 'pendiente' | 'enviando' | 'enviado' | 'fallo'; error: string | null
  entrega: 'entregado' | 'leido' | null; adjuntos: { tipo: TipoAdjunto; nombre: string | null }[]
}

/** 29-12: el tope es por red (antes 300 en total): el historial de WhatsApp puede traer miles y taparía a las demás. */
export const CHATS_POR_RED = 300
export const MENSAJES_POR_CHAT = 500
/** Cuántos chats quedan fuera de la lista, para decirlo en pantalla. */
export async function chatsFuera(db: Pool, conMarketplace: boolean): Promise<number> {
  const { rows: [r] } = await db.query(
    `SELECT COALESCE(SUM(GREATEST(n - ${CHATS_POR_RED}, 0)), 0)::int AS n
     FROM (SELECT COUNT(*) AS n FROM fb_chats WHERE ($1::boolean OR canal <> 'marketplace') GROUP BY canal) t`, [conMarketplace])
  return r?.n ?? 0
}

const COLUMNAS_CHAT = `c.id, c.comprador, c.publicacion, c.resumen, c.pendiente, c.canal,
            (c.canal = 'marketplace' OR c.ultimo_in_at > NOW() - INTERVAL '24 hours') AS ventana_abierta,
            CASE WHEN c.canal <> 'marketplace' THEN c.ultimo_in_at + INTERVAL '24 hours' END AS responde_hasta,
            CASE WHEN c.canal = 'whatsapp' AND c.contacto_id ~ '^[0-9]{6,}$' THEN c.contacto_id END AS telefono,
            CASE WHEN c.canal = 'whatsapp' THEN c.cuenta_id END AS numero_id,
            (c.ultimo_in_at IS NOT NULL AND (c.leido_sistema_at IS NULL OR c.leido_sistema_at < c.ultimo_in_at)) AS sin_ver,
            c.ultimo_at, COALESCE(k.por_enviar, 0) AS por_enviar, COALESCE(k.fallidos, 0) AS fallidos`
/** Lo que no ha salido, contado una sola vez para toda la lista (índice fb_mensajes_sin_salir, mig. 242). */
const SIN_SALIR = `LEFT JOIN (SELECT chat_id, COUNT(*) FILTER (WHERE estado <> 'fallo')::int AS por_enviar, COUNT(*) FILTER (WHERE estado = 'fallo')::int AS fallidos
       FROM fb_mensajes WHERE estado IN ('pendiente', 'enviando', 'fallo') GROUP BY chat_id) k ON k.chat_id = c.id`
const iso = (v: Date | string | null) => v ? new Date(v).toISOString() : null
const aChat = (r: ChatFB): ChatFB => ({ ...r, ultimo_at: iso(r.ultimo_at) ?? new Date(0).toISOString(), responde_hasta: iso(r.responde_hasta) })

/** `conMarketplace` = false: sin los chats de Marketplace (la bandeja Redes de una empresa sin ese módulo). */
export async function listarChats(db: Pool, conMarketplace = true): Promise<ChatFB[]> {
  const { rows } = await db.query(
    `SELECT ${COLUMNAS_CHAT}
     FROM (SELECT x.*, ROW_NUMBER() OVER (PARTITION BY x.canal ORDER BY x.ultimo_at DESC NULLS LAST, x.id DESC) AS n
           FROM fb_chats x WHERE ($1::boolean OR x.canal <> 'marketplace')) c ${SIN_SALIR}
     WHERE c.n <= ${CHATS_POR_RED} OR c.pendiente OR k.fallidos > 0
     ORDER BY c.ultimo_at DESC NULLS LAST, c.id DESC`, [conMarketplace])
  return rows.map(aChat)
}

/** Un chat, aunque no entre en la lista (abierto desde el buscador o desde Telegram). */
export async function unChat(db: Pool, chatId: number): Promise<ChatFB | null> {
  const { rows: [r] } = await db.query(`SELECT ${COLUMNAS_CHAT} FROM fb_chats c ${SIN_SALIR} WHERE c.id = $1`, [chatId])
  return r ? aChat(r) : null
}

const SIN_TILDES = (c: string) => `translate(lower(${c}), 'áéíóúüñ', 'aeiouun')`
export const BUSCAR_MAX = 50
/** Busca en TODOS los chats (también los viejos que no entran en la lista): nombre, teléfono, publicación y mensajes. */
export async function buscarChats(db: Pool, buscado: string, conMarketplace: boolean): Promise<ChatFB[]> {
  const q = '%' + buscado.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\\%_]/g, '\\$&') + '%'
  const numeros = buscado.replace(/\D/g, '').replace(/^0+/, '')
  const esNumero = numeros.length >= 4 && /^[\d\s()+.-]+$/.test(buscado.trim())
  const { rows } = await db.query(
    `WITH m AS (SELECT DISTINCT ON (chat_id) chat_id, texto FROM fb_mensajes WHERE ${SIN_TILDES('texto')} LIKE $2
                ORDER BY chat_id, COALESCE(fecha, creado_at) DESC, id DESC)
     SELECT ${COLUMNAS_CHAT}, LEFT(regexp_replace(m.texto, '\\s+', ' ', 'g'), 200) AS coincide
     FROM fb_chats c ${SIN_SALIR} LEFT JOIN m ON m.chat_id = c.id
     WHERE ($1::boolean OR c.canal <> 'marketplace')
       AND (m.chat_id IS NOT NULL OR ${SIN_TILDES('c.comprador')} LIKE $2 OR ${SIN_TILDES('c.publicacion')} LIKE $2
            OR ($3::text IS NOT NULL AND c.canal = 'whatsapp' AND c.contacto_id LIKE '%' || $3 || '%'))
     ORDER BY c.ultimo_at DESC NULLS LAST, c.id DESC LIMIT ${BUSCAR_MAX}`, [conMarketplace, q, esNumero ? numeros : null])
  return rows.map(aChat)
}

/** «Marcar atendido» (no hace falta responder un «gracias») y su vuelta atrás. Si el cliente escribe otra vez, vuelve solo. */
export async function marcarChat(db: Pool, chatId: number, pendiente: boolean) {
  const { rowCount } = await db.query(`UPDATE fb_chats SET pendiente = $2, actualizado_at = NOW() WHERE id = $1`, [chatId, pendiente])
  return !!rowCount
}

export async function leerChat(db: Pool, chatId: number): Promise<MensajeFB[]> {
  const { rows } = await db.query(
    `SELECT m.id, m.direccion = 'out' AS out, CASE WHEN m.user_id IS NOT NULL THEN COALESCE(NULLIF(u.full_name, ''), u.username, m.autor) ELSE m.autor END AS autor,
            m.texto, m.fecha_txt, m.creado_at, m.estado, m.error, m.entrega, m.adjuntos
     FROM (SELECT * FROM fb_mensajes WHERE chat_id = $1 ORDER BY COALESCE(fecha, creado_at) DESC, id DESC LIMIT ${MENSAJES_POR_CHAT}) m
     LEFT JOIN users u ON u.id = m.user_id
     ORDER BY COALESCE(m.fecha, m.creado_at), m.id`, [chatId])
  await db.query(`UPDATE fb_chats SET leido_sistema_at = NOW() WHERE id = $1`, [chatId])
  return rows.map(r => ({ ...r, creado_at: new Date(r.creado_at).toISOString(),
    adjuntos: ((r.adjuntos ?? []) as AdjuntoGuardado[]).map(a => ({ tipo: a.tipo, nombre: a.nombre ?? null })) }))   // el enlace no sale del servidor
}
