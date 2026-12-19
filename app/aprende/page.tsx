import { GUIAS } from '@/lib/guias'
import { metaPublica, JsonLd, ldMigas, SITIO, COMUNIDAD } from '@/lib/seo'
import { Cabecera, Pie } from '@/components/publico/Marco'
import { VIDEOS, miniatura, enlaceVideo, duracion } from '@/lib/videos'

// /aprende (19-12-2026, posicionamiento web): para quien busca «curso» o «aprender a vender en MercadoLibre
// Venezuela» (Google solo muestra cursos pagos de otros países). Es una RUTA: las guías gratis en orden, de empezar a
// crecer. No se llama «curso» para no prometer lo que no es (no hay clases ni certificado).
// Sin login (proxy.ts: "aprende"); en la raíz la deja pasar nginx (snippets/ecd_seo.conf).

export const metadata = metaPublica({
  titulo: 'Aprende a vender en MercadoLibre Venezuela: ruta gratis paso a paso',
  descripcion: 'Todo lo que necesitas para vender en MercadoLibre Venezuela, en orden y gratis: empezar, precios y comisiones, mercancía, envíos y cómo crecer.',
  ruta: '/aprende',
})

const ETAPAS: { t: string; d: string; guias: string[] }[] = [
  { t: 'Empieza', d: 'Abre tu cuenta, entiende cómo funciona y elige qué vender.',
    guias: ['como-vender-en-mercadolibre-venezuela', 'que-vender-en-mercadolibre-venezuela'] },
  { t: 'Pon bien tus precios', d: 'Lo que cobra MercadoLibre y cómo publicar en dólares sin perder.',
    guias: ['comision-mercadolibre-venezuela', 'precio-en-dolares-mercadolibre-venezuela'] },
  { t: 'Consigue mercancía', d: 'Al mayor, importando o por casillero: cuánto sumar al costo.',
    guias: ['comprar-al-mayor-para-revender', 'como-importar-de-china-a-venezuela', 'casillero-para-traer-mercancia-a-venezuela', 'comprar-en-alibaba-taobao-shein-temu-desde-venezuela', 'ahorrar-en-compras-online-desde-venezuela', 'dropshipping-en-venezuela'] },
  { t: 'Envía bien', d: 'Envío gratis por peso y cómo seguir cada paquete.',
    guias: ['envio-gratis-mercadoenvios-venezuela', 'como-rastrear-envio-zoom-tealca'] },
  { t: 'Atiende y crece', d: 'Responde rápido, cuida tu reputación y ordena tu inventario.',
    guias: ['responder-preguntas-mercadolibre', 'como-ser-mercadolider', 'control-de-inventario-en-excel', 'vender-con-cashea'] },
]

export default function AprendePage() {
  const etapas = ETAPAS.map(e => ({ ...e, lista: e.guias.map(s => GUIAS.find(g => g.slug === s)).filter(g => g !== undefined) }))
  const todas = etapas.flatMap(e => e.lista)
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Aprende', ruta: '/aprende' }])} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'ItemList', name: 'Aprende a vender en MercadoLibre Venezuela',
        itemListElement: todas.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITIO}/guias/${g.slug}`, name: g.titulo })),
      }} />
      <Cabecera />
      <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Aprende gratis</p>
        <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-neutral-900 sm:text-4xl">Aprende a vender en MercadoLibre Venezuela, paso a paso</h1>
        <p className="mt-4 max-w-2xl leading-relaxed text-neutral-600">
          Una ruta gratis, en orden: de abrir tu cuenta a vender todos los días. Cada paso es una guía corta, escrita para Venezuela: bolívares, tasa BCV, ZOOM, TEALCA y MercadoEnvíos.
        </p>

        <ol className="mt-10 space-y-8">
          {etapas.map((e, n) => (
            <li key={e.t} className="relative rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
              <div className="flex items-start gap-4">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lime-400 text-sm font-bold text-neutral-950">{n + 1}</span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-xl font-semibold tracking-tight text-neutral-900">{e.t}</h2>
                  <p className="mt-1 text-sm text-neutral-600">{e.d}</p>
                  <ul className="mt-4 space-y-2">
                    {e.lista.map(g => (
                      <li key={g.slug}>
                        <a href={`/guias/${g.slug}`} className="group flex items-center justify-between gap-3 rounded-xl border border-neutral-200 px-4 py-3 transition hover:border-lime-400">
                          <span className="text-sm font-medium leading-snug text-neutral-800 group-hover:text-lime-800">{g.titulo}</span>
                          <span className="shrink-0 text-xs text-neutral-400">{g.lectura} min</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </li>
          ))}
        </ol>

        {/* 19-12: el Curso Vendedor del canal, en orden (todos los videos en /videos). */}
        <section className="mt-12">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">El Curso Vendedor, en video</h2>
          <p className="mt-1 text-sm text-neutral-600">Cinco clases gratis en YouTube: cuenta segura, publicar, fotos, propiedad intelectual y envíos.</p>
          <ol className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {VIDEOS.filter(v => v.serie === 'curso').reverse().map(v => (
              <li key={v.id}>
                <a href={enlaceVideo(v.id)} target="_blank" rel="noreferrer" className="group block overflow-hidden rounded-xl border border-neutral-200 bg-white transition hover:border-lime-400">
                  <span className="relative block aspect-video bg-neutral-900">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={miniatura(v.id)} alt={v.titulo} width={480} height={360} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-semibold text-white">{duracion(v.seg)}</span>
                  </span>
                  <span className="block p-3 text-sm font-medium leading-snug text-neutral-800 group-hover:text-lime-800">{v.titulo}</span>
                </a>
              </li>
            ))}
          </ol>
          <a href="/videos" className="mt-4 inline-flex text-sm font-semibold text-lime-700 underline underline-offset-2">Ver todos los videos, incluida la serie Vendedor Desde Cero →</a>
        </section>

        <section className="mt-12 grid gap-4 sm:grid-cols-3">
          <a href="/videos" className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400">
            <p className="font-semibold text-neutral-900">Videos</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">El curso y la serie Desde Cero, gratis.</p>
          </a>
          <a href="/comunidad" className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400">
            <p className="font-semibold text-neutral-900">Comunidad</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">Pregunta y aprende con otros vendedores en Telegram.</p>
          </a>
          <a href="/despegue" className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400">
            <p className="font-semibold text-neutral-900">Con acompañamiento</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">Programa Despegue: 8 semanas con nosotros para arrancar en serio.</p>
          </a>
        </section>
        <p className="mt-6 text-sm text-neutral-500">
          ¿Ya vendes y quieres ahorrar tiempo? Mira el <a href="/soluciones" className="font-medium text-lime-700 underline underline-offset-2">sistema para vendedores de MercadoLibre Venezuela</a>. La comunidad está en <a href={COMUNIDAD} target="_blank" rel="noreferrer" className="font-medium text-lime-700 underline underline-offset-2">Telegram</a>.
        </p>
      </main>
      <Pie />
    </div>
  )
}
