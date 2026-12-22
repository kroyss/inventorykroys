import { metaPublica, JsonLd, ldMigas, ldPreguntas, COMUNIDAD, SITIO } from '@/lib/seo'
import { Cabecera, Pie } from '@/components/publico/Marco'

// /comunidad (19-12-2026, posicionamiento web; el dueño: «ya tengo comunidad en Telegram»). Página del grupo de
// Telegram de vendedores (lib/seo.ts → COMUNIDAD). «Comunidad de vendedores» casi no se busca en Google: esta página
// es para que quien SÍ la busca (o busca la marca) llegue al grupo, y para enlazarla desde las guías y /aprende.
// Sin login (proxy.ts: "comunidad"); en la raíz la deja pasar nginx (snippets/ecd_seo.conf).

export const metadata = metaPublica({
  titulo: 'Comunidad de vendedores de MercadoLibre Venezuela en Telegram',
  descripcion: 'Grupo gratis de Telegram para vendedores de MercadoLibre Venezuela: novedades, consejos y dudas entre vendedores. Únete.',
  ruta: '/comunidad',
})

const QUE = [
  { t: 'Novedades', d: 'Lo nuevo de El Comerciante Digital y lo que viene.' },
  { t: 'Consejos para vender', d: 'Lo que vamos aprendiendo vendiendo en MercadoLibre Venezuela todos los días.' },
  { t: 'Dudas entre vendedores', d: 'Pregunta y ayuda a otros: envíos, precios, reputación y más.' },
]

const PREGUNTAS = [
  { p: '¿La comunidad es gratis?', r: 'Sí. Es un grupo abierto de Telegram: entras con el enlace y sales cuando quieras.' },
  { p: '¿Tengo que usar El Comerciante Digital para entrar?', r: 'No. Es para cualquier vendedor de MercadoLibre Venezuela, uses o no el sistema.' },
]

export default function ComunidadPage() {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Comunidad', ruta: '/comunidad' }])} />
      <JsonLd data={ldPreguntas(PREGUNTAS)} />
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'WebPage', name: 'Comunidad de vendedores de MercadoLibre Venezuela', url: `${SITIO}/comunidad`, relatedLink: COMUNIDAD }} />
      <Cabecera />
      <section className="relative overflow-hidden bg-neutral-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-lime-400/15" />
        <div className="relative mx-auto max-w-4xl px-5 pb-12 pt-10 sm:px-8 sm:pb-14 sm:pt-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">Comunidad</p>
          <h1 className="mt-3 max-w-3xl text-[2rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">Comunidad de vendedores de MercadoLibre Venezuela</h1>
          <p className="mt-5 max-w-2xl leading-relaxed text-neutral-400 lg:text-lg">Un grupo gratis de Telegram para quienes venden en MercadoLibre Venezuela. Novedades, consejos y dudas entre vendedores.</p>
          <a href={COMUNIDAD} target="_blank" rel="noreferrer" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 shadow-[0_8px_30px_-8px_rgba(163,230,53,0.6)] transition hover:bg-lime-300">
            Unirme al grupo de Telegram <span aria-hidden="true">→</span>
          </a>
        </div>
      </section>
      <main className="mx-auto w-full max-w-4xl flex-1 space-y-10 px-5 py-10 sm:px-8 sm:py-14">
        <section>
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">Qué encuentras</h2>
          <ul className="mt-5 grid gap-4 sm:grid-cols-3">
            {QUE.map(q => (
              <li key={q.t} className="rounded-2xl border border-neutral-200 bg-white p-5">
                <p className="font-semibold text-neutral-900">{q.t}</p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-600">{q.d}</p>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Preguntas frecuentes</h2>
          <div className="mt-4 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
            {PREGUNTAS.map(x => (
              <details key={x.p} className="group px-5 py-4">
                <summary className="flex min-h-11 items-center cursor-pointer list-none font-medium text-neutral-900">
                  <span className="mr-2 inline-block text-lime-600 transition group-open:rotate-90">›</span>{x.p}
                </summary>
                <p className="mt-2 pl-5 text-sm leading-relaxed text-neutral-700">{x.r}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="grid gap-4 sm:grid-cols-2">
          <a href="/aprende" className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400">
            <p className="font-semibold text-neutral-900">Aprende a vender</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">La ruta gratis paso a paso para MercadoLibre Venezuela.</p>
          </a>
          <a href="/soluciones" className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400">
            <p className="font-semibold text-neutral-900">El sistema</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">IA, despachos, pagos de MercadoEnvíos e inventario para vendedores.</p>
          </a>
        </section>
      </main>
      <Pie />
    </div>
  )
}
