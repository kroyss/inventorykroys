import { VIDEOS, SERIES, miniatura, enlaceVideo, duracion, type Video } from '@/lib/videos'
import { videosNuevosDelCanal } from '@/lib/videosCanal'
import { metaPublica, JsonLd, ldMigas, ldVideo, YOUTUBE } from '@/lib/seo'
import { GUIAS } from '@/lib/guias'
import { Cabecera, Pie } from '@/components/publico/Marco'

// /videos (19-12-2026, posicionamiento: que los videos del canal salgan también en Google). Lista base en
// lib/videos.ts + los videos largos nuevos del canal, que se suman solos (lib/videosCanal.ts, cada 6 horas).
// Cada video con su marcado VideoObject. Si un video está dentro de una guía, la tarjeta lleva a esa guía.
// Sin login (proxy.ts: "videos"); en la raíz la deja pasar nginx (snippets/ecd_seo.conf).

export const revalidate = 21600

export const metadata = metaPublica({
  titulo: 'Videos para vender en MercadoLibre Venezuela: curso gratis y casos reales',
  descripcion: 'Videos gratis para vender en MercadoLibre Venezuela: el Curso Vendedor, la serie Vendedor Desde Cero (de cero a MercadoLíder en 60 días), envíos, reputación e inventario.',
  ruta: '/videos',
})

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })

function Tarjeta({ v }: { v: Video }) {
  const guia = GUIAS.find(g => g.videos?.includes(v.id))
  return (
    <li className="flex flex-col overflow-hidden rounded-2xl border border-neutral-200 bg-white transition hover:border-lime-400 hover:shadow-sm">
      <a href={enlaceVideo(v.id)} target="_blank" rel="noreferrer" className="relative block aspect-video bg-neutral-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={miniatura(v.id)} alt={v.titulo} width={480} height={360} loading="lazy" decoding="async" className="h-full w-full object-cover" />
        {v.seg > 0 && <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-semibold text-white">{duracion(v.seg)}</span>}
      </a>
      <div className="flex flex-1 flex-col p-4">
        <a href={enlaceVideo(v.id)} target="_blank" rel="noreferrer" className="text-sm font-semibold leading-snug text-neutral-900 hover:text-lime-800">{v.titulo}</a>
        <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-neutral-600">{v.desc}</p>
        <p className="mt-auto pt-3 text-[11px] text-neutral-400">
          {fecha(v.fecha)}
          {guia && <> · <a href={`/guias/${guia.slug}`} className="font-medium text-lime-700 underline underline-offset-2">Leer la guía</a></>}
        </p>
      </div>
    </li>
  )
}

export default async function VideosPage() {
  const nuevos = await videosNuevosDelCanal()
  const grupos: { t: string; lista: Video[] }[] = [
    ...(nuevos.length ? [{ t: 'Lo más nuevo', lista: nuevos }] : []),
    { t: SERIES.curso, lista: VIDEOS.filter(v => v.serie === 'curso').reverse() },
    { t: SERIES.cero, lista: VIDEOS.filter(v => v.serie === 'cero').reverse() },
    { t: SERIES.mas, lista: VIDEOS.filter(v => v.serie === 'mas') },
  ]
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Videos', ruta: '/videos' }])} />
      {[...nuevos, ...VIDEOS].map(v => <JsonLd key={v.id} data={ldVideo(v)} />)}
      <Cabecera />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Videos</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold leading-tight tracking-tight text-neutral-900 sm:text-4xl">Videos para vender en MercadoLibre Venezuela</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-neutral-600">
          El Curso Vendedor, la serie Vendedor Desde Cero (una cuenta nueva que llegó a MercadoLíder en 60 días) y lo que vamos aprendiendo vendiendo todos los días. Gratis, en nuestro canal de YouTube.
        </p>
        <a href={YOUTUBE} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-lime-400 transition hover:bg-neutral-800">Suscríbete al canal →</a>

        {grupos.filter(g => g.lista.length).map(g => (
          <section key={g.t} className="mt-12">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">{g.t}</h2>
            <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {g.lista.map(v => <Tarjeta key={v.id} v={v} />)}
            </ul>
          </section>
        ))}

        <p className="mt-12 text-sm text-neutral-500">
          ¿Prefieres leer? Están las <a href="/guias" className="font-medium text-lime-700 underline underline-offset-2">guías</a>, y la ruta para <a href="/aprende" className="font-medium text-lime-700 underline underline-offset-2">aprender paso a paso</a>.
        </p>
      </main>
      <Pie />
    </div>
  )
}
