import { JsonLd, ldVideo } from '@/lib/seo'
import type { Video } from '@/lib/videos'

// Video de YouTube dentro de una página pública (19-12-2026). Reproductor real (youtube-nocookie, carga diferida:
// no pesa hasta que se ve) + su marcado VideoObject para que Google lo muestre con la miniatura.
export function VideoYouTube({ v }: { v: Video }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <JsonLd data={ldVideo(v)} />
      <div className="relative aspect-video w-full bg-neutral-900">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${v.id}?rel=0`}
          title={v.titulo}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
        />
      </div>
      <figcaption className="px-4 py-3 text-sm font-medium leading-snug text-neutral-800">{v.titulo}</figcaption>
    </figure>
  )
}
