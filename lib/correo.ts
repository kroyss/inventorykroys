// Correo saliente (13-11-2026): Resend (resend.com), dominio elcomerciantedigital.com verificado en Cloudflare
// (registros resend._domainkey, send y rsend; DMARC p=reject). La clave va en RESEND_API_KEY (.env.production, la pone
// el dueño; es de «solo enviar»). Sin clave no se manda nada (correoConfigurado() = false).
// 10-12 (mig. 219): además del código de «Olvidé mi clave» (que sale directo), todos los correos pasan por la COLA
// correos_enviados: avisos del sistema (lib/correosSistema.ts) y boletines (lib/boletines.ts). La cola la mueve el cron
// de preguntas cada minuto y respeta el tope diario del plan gratis de Resend (100/día): lo que no entra sale al otro
// día, primero los avisos y después los boletines. Nada se pierde en silencio: lo que falla 3 veces queda «error» y se
// ve en Plataforma → Comunicación → Correos (y en el log [CORREO]).
// Staging (copia de producción con correos REALES de clientes): solo se manda al equipo de la plataforma.
import crypto from 'crypto'
import { dbGlobal } from '@/lib/db'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { ENTORNO, esc, urlSistema } from '@/lib/telegram'

const REMITENTE = process.env.CORREO_REMITENTE || 'El Comerciante Digital <no-responder@elcomerciantedigital.com>'
/** Tope diario de la cola (Resend gratis = 100/día; se deja margen para los códigos de «Olvidé mi clave»). */
export const TOPE_DIA = Number(process.env.CORREO_TOPE_DIA ?? 90)
const POR_PASADA = 20
const MAX_INTENTOS = 3

export const correoConfigurado = () => !!process.env.RESEND_API_KEY

export async function enviarCorreo(d: { para: string; asunto: string; html: string; texto: string; bajaUrl?: string | null }) {
  const key = process.env.RESEND_API_KEY
  if (!key) throw new Error('Correo sin configurar (falta RESEND_API_KEY)')
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: REMITENTE, to: [d.para], subject: d.asunto, html: d.html, text: d.texto,
      // Boletines: baja con un clic desde Gmail/Outlook (RFC 8058; Gmail y Yahoo lo exigen para envíos masivos).
      ...(d.bajaUrl ? { headers: { 'List-Unsubscribe': `<${d.bajaUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200)}`)
}

/** Correo a medio tapar, reconocible para su dueño (13-11): contrerasm@gmail.com → con•••@gmail.com */
export const correoOculto = (c: string) => {
  const [u, d] = c.split('@')
  if (!d) return '•••'
  return `${u.slice(0, Math.min(3, Math.ceil(u.length / 2)))}•••@${d}`
}

// ── Plantilla ──────────────────────────────────────────────────────────────

export interface Contenido {
  hola?: string | null            // nombre: «Hola X,» (sin nombre, «Hola,»)
  parrafos: string[]              // HTML YA escapado (se permite <b> y enlaces armados aquí)
  boton?: { texto: string; url: string } | null
  nota?: string | null            // letra chica bajo el botón (HTML escapado)
  bajaUrl?: string | null         // boletines: pie con «Darme de baja»
}

/** Para atributos (href): además de esc, las comillas. */
export const escA = (s: string) => esc(s).replace(/"/g, '&quot;')

const quitarTags = (h: string) => h.replace(/<br\s*\/?>/g, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2 ($1)')
  .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

/** HTML del correo con la marca (10-12, el dueño: «alinearlo al branding de la web»): franja negra con el logo y
 *  «El Comerciante Digital» (Digital en lima), línea lima, cuerpo blanco, botón lima con letra negra y pie negro con la
 *  dirección del sitio. Tablas e estilos en línea: así se ve igual en Gmail, Outlook y el celular. */
const LOGO = 'https://elcomerciantedigital.com/marca/ecd.png'
const LIMA = '#a3e635', LIMA_OSCURO = '#4d7c0f', NEGRO = '#0a0a0a'
const FUENTE = "font-family:'Segoe UI',system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif"
export function armarCorreo(c: Contenido): { html: string; texto: string } {
  const p = (h: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#262626">${h.replace(/<a href=/g, `<a style="color:${LIMA_OSCURO};font-weight:600" href=`)}</p>`
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head>
<body style="margin:0;padding:0;background:#f4f4f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;border-radius:16px;overflow:hidden;background:#ffffff;border:1px solid #e4e4e7">
<tr><td style="background:${NEGRO};padding:18px 24px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="vertical-align:middle;padding-right:12px"><img src="${LOGO}" width="40" height="40" alt="" style="display:block;border:0;border-radius:10px"></td>
    <td style="vertical-align:middle;${FUENTE};font-size:18px;font-weight:700;letter-spacing:-.2px;color:#ffffff">El Comerciante <span style="color:${LIMA}">Digital</span></td>
  </tr></table>
</td></tr>
<tr><td style="background:${LIMA};height:3px;line-height:3px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:28px 28px 12px;${FUENTE}">
${p(c.hola ? `Hola <b>${esc(c.hola)}</b>,` : 'Hola,')}
${c.parrafos.map(p).join('\n')}
${c.boton ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="border-radius:10px;background:${LIMA}"><a href="${escA(c.boton.url)}" style="display:inline-block;padding:13px 26px;${FUENTE};font-size:15px;font-weight:700;color:${NEGRO};text-decoration:none;border-radius:10px">${esc(c.boton.texto)} &rarr;</a></td></tr></table>` : ''}
${c.nota ? `<p style="margin:0 0 16px;font-size:13px;line-height:1.55;color:#71717a">${c.nota}</p>` : ''}
</td></tr>
<tr><td style="background:${NEGRO};padding:18px 28px;${FUENTE};font-size:12px;line-height:1.6;color:#a1a1aa">
  <a href="https://elcomerciantedigital.com" style="color:${LIMA};font-weight:700;text-decoration:none">elcomerciantedigital.com</a><br>
  Herramientas y acompañamiento para vender en MercadoLibre Venezuela.<br>
  ${c.bajaUrl ? `Recibes este correo porque tienes una cuenta con nosotros. <a href="${escA(c.bajaUrl)}" style="color:#d4d4d8;text-decoration:underline">Darme de baja</a>` : 'Es un aviso de tu cuenta: no respondas a este correo.'}
</td></tr>
</table></td></tr></table></body></html>`
  const texto = [
    c.hola ? `Hola ${c.hola},` : 'Hola,', '',
    ...c.parrafos.flatMap(h => [quitarTags(h), '']),
    ...(c.boton ? [`${c.boton.texto}: ${c.boton.url}`, ''] : []),
    ...(c.nota ? [quitarTags(c.nota), ''] : []),
    c.bajaUrl ? `Darme de baja: ${c.bajaUrl}` : 'El Comerciante Digital',
  ].join('\n')
  return { html, texto }
}

// ── Enlaces sin sesión (confirmar y baja) ─────────────────────────────────

/** Token fijo por persona para los enlaces del correo (se crea la primera vez). */
export async function tokenCorreo(userId: number): Promise<string> {
  const { rows: [u] } = await dbGlobal().query(
    `UPDATE users SET correo_token = COALESCE(correo_token, $2) WHERE id = $1 RETURNING correo_token`,
    [userId, crypto.randomBytes(18).toString('base64url')])
  if (!u) throw new Error(`Usuario ${userId} no existe`)
  return u.correo_token as string
}
export const urlConfirmar = (token: string) => urlSistema(`/api/correo/confirmar?t=${encodeURIComponent(token)}`)
export const urlBaja = (token: string) => urlSistema(`/correo/baja?t=${encodeURIComponent(token)}`)
export const urlBajaUnClic = (token: string) => urlSistema(`/api/correo/baja?t=${encodeURIComponent(token)}`)

// ── Cola ───────────────────────────────────────────────────────────────────

export interface CorreoCola {
  userId: number | null; para: string; tipo: string; clave: string; asunto: string
  contenido: Contenido; boletinId?: number | null
}

/** Deja el correo en la cola. Devuelve false si ese (tipo, clave) ya estaba: cada aviso sale UNA vez. */
export async function encolarCorreo(c: CorreoCola): Promise<boolean> {
  const { html, texto } = armarCorreo(c.contenido)
  const { rowCount } = await dbGlobal().query(
    `INSERT INTO correos_enviados (user_id, para, tipo, clave, asunto, html, texto, boletin_id, baja_url)
     VALUES ($1, lower($2), $3, $4, $5, $6, $7, $8, $9) ON CONFLICT (tipo, clave) DO NOTHING`,
    [c.userId, c.para, c.tipo, c.clave, c.asunto, html, texto, c.boletinId ?? null,
     c.contenido.bajaUrl ? c.contenido.bajaUrl.replace('/correo/baja?', '/api/correo/baja?') : null])
  return (rowCount ?? 0) > 0
}

/** Cuántos salieron hoy (hora de Caracas) y cuántos quedan del tope. */
export async function cupoHoy() {
  const { rows: [r] } = await dbGlobal().query(
    `SELECT count(*)::int AS n FROM correos_enviados
     WHERE enviado_at >= (date_trunc('day', NOW() AT TIME ZONE 'America/Caracas') AT TIME ZONE 'America/Caracas')`)
  return { enviados: r.n as number, quedan: Math.max(0, TOPE_DIA - r.n) }
}

/** Correos del equipo de la plataforma: en staging solo se les manda a ellos. */
async function correosEquipo(): Promise<Set<string>> {
  const { rows } = await dbGlobal().query(
    `SELECT DISTINCT lower(u.email) AS email FROM users u
     JOIN usuario_empresas ue ON ue.user_id = u.id AND ue.role = 'admin'
     JOIN empresas e ON e.id = ue.empresa_id AND e.organizacion_id = $1
     WHERE NULLIF(u.email, '') IS NOT NULL`, [ORGANIZACION_PLATAFORMA])
  return new Set(rows.map(r => r.email as string))
}

/** Mueve la cola: la llama el cron de preguntas cada minuto (y quien acaba de encolar algo urgente). */
export async function procesarCorreos() {
  const db = dbGlobal()
  // Lo que quedó «enviando» (se cortó el proceso a medias) vuelve a la cola.
  await db.query(`UPDATE correos_enviados SET estado = 'pendiente' WHERE estado = 'enviando' AND tomado_at < NOW() - interval '10 minutes'`)
  if (!correoConfigurado()) {
    const { rowCount } = await db.query(
      `UPDATE correos_enviados SET estado = 'omitido', error = 'Correo sin configurar en este servidor (falta RESEND_API_KEY)'
       WHERE estado = 'pendiente'`)
    if (rowCount) console.error(`[CORREO] ${rowCount} omitido(s): falta RESEND_API_KEY`)
    await cerrarBoletines()
    return rowCount ? { omitidos: rowCount } : null
  }
  const { quedan } = await cupoHoy()
  if (!quedan) return null
  const { rows } = await db.query(
    `UPDATE correos_enviados SET estado = 'enviando', tomado_at = NOW(), intentos = intentos + 1
     WHERE id IN (SELECT id FROM correos_enviados WHERE estado = 'pendiente'
                  ORDER BY (boletin_id IS NOT NULL), id LIMIT $1 FOR UPDATE SKIP LOCKED)
     RETURNING id, para, asunto, html, texto, baja_url, intentos`, [Math.min(POR_PASADA, quedan)])
  if (!rows.length) return null
  const equipo = ENTORNO === 'staging' ? await correosEquipo() : null
  let enviados = 0, errores = 0, omitidos = 0
  for (const c of rows) {
    if (equipo && !equipo.has(c.para)) {
      await db.query(`UPDATE correos_enviados SET estado = 'omitido', error = 'Staging: solo se manda al equipo de la plataforma' WHERE id = $1`, [c.id])
      omitidos++
      continue
    }
    try {
      await enviarCorreo({ para: c.para, asunto: c.asunto, html: c.html, texto: c.texto, bajaUrl: c.baja_url })
      await db.query(`UPDATE correos_enviados SET estado = 'enviado', enviado_at = NOW(), error = NULL WHERE id = $1`, [c.id])
      enviados++
    } catch (e) {
      const msg = (e instanceof Error ? e.message : String(e)).slice(0, 300)
      const final = c.intentos >= MAX_INTENTOS
      await db.query(`UPDATE correos_enviados SET estado = $2, error = $3 WHERE id = $1`, [c.id, final ? 'error' : 'pendiente', msg])
      console.error(`[CORREO] ${final ? 'falló' : 'reintento'} #${c.id} (${correoOculto(c.para)}): ${msg}`)
      if (final) errores++
    }
    await new Promise(r => setTimeout(r, 600))   // Resend: pocas por segundo
  }
  await cerrarBoletines()
  return { enviados, errores, omitidos }
}

/** Boletín sin nada pendiente = enviado. */
async function cerrarBoletines() {
  await dbGlobal().query(
    `UPDATE correo_boletines b SET estado = 'enviado'
     WHERE estado = 'enviando' AND NOT EXISTS (
       SELECT 1 FROM correos_enviados c WHERE c.boletin_id = b.id AND c.estado IN ('pendiente', 'enviando'))`)
}

/** Mueve la cola sin esperar (después de encolar algo que el usuario espera ya, como la confirmación). */
export function empujarCola() {
  procesarCorreos().catch(e => console.error('[CORREO] cola', e instanceof Error ? e.message : e))
}
