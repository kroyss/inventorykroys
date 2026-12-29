// Fotos, audios, videos y archivos de los chats de Redes (29-12, mig. 242). El sistema NO guarda los archivos: guarda con qué
// pedirlos (el id de WhatsApp o el enlace que mandó Meta) y los trae cuando alguien abre el chat. WhatsApp los conserva unos
// 30 días y los enlaces de Instagram/Messenger vencen antes: pasado eso se dice que se vean en la app.
import type { Pool } from 'pg'
import { descifrar } from '@/lib/ml'
import { graph } from '@/lib/metaMensajes'

export type TipoAdjunto = 'image' | 'audio' | 'video' | 'document' | 'sticker'
export interface AdjuntoGuardado { tipo: TipoAdjunto; media_id?: string; url?: string; mime?: string; nombre?: string }

/** Más grande que esto no se trae (se ve en la app). */
export const ADJUNTO_MAX = 25 * 1024 * 1024
/** Solo servidores de archivos de Meta: el enlace viene de afuera y nunca se pide a otro lado. */
const DE_META = /(^|\.)(fbcdn\.net|fbsbx\.com|cdninstagram\.com|facebook\.com|whatsapp\.net)$/
/** Lo que el navegador puede mostrar sin riesgo; lo demás se baja como archivo. */
const VISIBLE = /^(image\/(jpeg|png|webp|gif)|audio\/[\w.+-]+|video\/(mp4|3gpp|quicktime|webm|ogg))$/

export class SinAdjunto extends Error {}

export async function traerAdjunto(db: Pool, mensajeId: number, i: number, conMarketplace: boolean) {
  const { rows: [m] } = await db.query(
    `SELECT m.adjuntos, c.canal, c.cuenta_id FROM fb_mensajes m JOIN fb_chats c ON c.id = m.chat_id WHERE m.id = $1`, [mensajeId])
  const a = (m?.adjuntos as AdjuntoGuardado[] | null)?.[i]
  if (!a || (m.canal === 'marketplace' && !conMarketplace)) throw new SinAdjunto('Ese archivo ya no existe')
  let url = a.url
  let token: string | null = null
  if (a.media_id) {
    const { rows: [w] } = await db.query(`SELECT token FROM wa_numeros WHERE phone_number_id = $1`, [m.cuenta_id])
    if (!w) throw new SinAdjunto('El número de WhatsApp ya no está conectado')
    token = descifrar(w.token) as string
    const d = await graph<{ url?: string; file_size?: number }>(a.media_id, { token })
      .catch(err => { console.warn('[redes adjunto]', mensajeId, err instanceof Error ? err.message : err); throw new SinAdjunto('WhatsApp ya no tiene este archivo') })
    if ((d.file_size ?? 0) > ADJUNTO_MAX) throw new SinAdjunto('El archivo es muy grande')
    url = d.url
  }
  if (!url) throw new SinAdjunto('Meta no dio el archivo')
  const u = new URL(url)
  if (u.protocol !== 'https:' || !DE_META.test(u.hostname)) { console.error('[redes adjunto] servidor no permitido', u.hostname); throw new SinAdjunto('Meta no dio el archivo') }
  const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(20_000), headers: token ? { Authorization: `Bearer ${token}` } : undefined })
    .catch(err => { console.warn('[redes adjunto] bajar', mensajeId, err instanceof Error ? err.message : err); return null })
  if (!r?.ok) throw new SinAdjunto('Meta ya no tiene este archivo')
  if (Number(r.headers.get('content-length') ?? 0) > ADJUNTO_MAX) { await r.body?.cancel(); throw new SinAdjunto('El archivo es muy grande') }
  const datos = Buffer.from(await r.arrayBuffer())
  if (datos.length > ADJUNTO_MAX) throw new SinAdjunto('El archivo es muy grande')
  const tipo = (r.headers.get('content-type') ?? a.mime ?? '').split(';')[0].trim().toLowerCase()
  const visible = VISIBLE.test(tipo)
  return { datos, tipo: visible ? tipo : 'application/octet-stream', visible, nombre: (a.nombre ?? 'archivo').replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 120) }
}
