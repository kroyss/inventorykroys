import { VIDEOS, CANAL_ID, type Video } from '@/lib/videos'

// Videos nuevos del canal, solos (19-12-2026; el dueño: «¿siempre tendré que actualizarlos en la web?» → no).
// Lee el feed público de YouTube (los últimos 15, sin clave) y devuelve los videos LARGOS que todavía no están en
// lib/videos.ts. Los shorts se saltan (su enlace es /shorts/). /videos lo vuelve a leer cada 6 horas (revalidate).
// Si YouTube no responde, la página sale igual con la lista base y queda el error en el log (nada falla en silencio).

const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${CANAL_ID}`

const desescapar = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

export async function videosNuevosDelCanal(): Promise<Video[]> {
  try {
    const r = await fetch(FEED, { next: { revalidate: 21600 } })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    const xml = await r.text()
    const conocidos = new Set(VIDEOS.map(v => v.id))
    const nuevos: Video[] = []
    for (const [, e] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
      const id = e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1]
      const link = e.match(/<link rel="alternate" href="([^"]+)"/)?.[1] ?? ''
      if (!id || conocidos.has(id) || link.includes('/shorts/')) continue
      const titulo = desescapar(e.match(/<title>([^<]*)<\/title>/)?.[1] ?? '')
      const fecha = e.match(/<published>([^<]+)<\/published>/)?.[1] ?? ''
      const desc = desescapar(e.match(/<media:description>([\s\S]*?)<\/media:description>/)?.[1] ?? '').split('\n')[0].trim()
      if (titulo && fecha) nuevos.push({ id, titulo, fecha, seg: 0, serie: 'mas', desc })
    }
    return nuevos
  } catch (err) {
    console.error('[videos] no se pudo leer el feed de YouTube; /videos sale con la lista base:', err instanceof Error ? err.message : err)
    return []
  }
}
