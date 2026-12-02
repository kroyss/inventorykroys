import { notFound } from 'next/navigation'
import { GUIAS, guiaPorSlug, type Bloque } from '@/lib/guias'
import { metaPublica, JsonLd, ldMigas, ldPreguntas, SITIO, NOMBRE, LOGO } from '@/lib/seo'
import { Cabecera, Pie, Texto } from '@/components/publico/Marco'

// Una guía pública (02-12-2026). Solo existen las de lib/guias.ts (dynamicParams = false: cualquier otra da 404).
export const dynamicParams = false
export function generateStaticParams() {
  return GUIAS.map(g => ({ slug: g.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const g = guiaPorSlug((await params).slug)
  if (!g) return {}
  return metaPublica({ titulo: g.titulo, descripcion: g.descripcion, ruta: `/guias/${g.slug}`, tipo: 'article' })
}

const fecha = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString('es-VE', { day: 'numeric', month: 'long', year: 'numeric' })

function Bloques({ b }: { b: Bloque[] }) {
  return <>{b.map((x, i) => {
    if (typeof x === 'string') return <p key={i} className="leading-relaxed text-neutral-700"><Texto t={x} /></p>
    if ('lista' in x) return (
      <ul key={i} className="list-disc space-y-1.5 pl-5 text-neutral-700 marker:text-lime-600">
        {x.lista.map((l, j) => <li key={j} className="leading-relaxed"><Texto t={l} /></li>)}
      </ul>
    )
    if ('tabla' in x) return (
      <div key={i} className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100 text-left text-neutral-600"><tr>{x.tabla.cab.map(c => <th key={c} className="px-4 py-2 font-semibold">{c}</th>)}</tr></thead>
          <tbody>{x.tabla.filas.map((f, j) => <tr key={j} className="border-t border-neutral-100">{f.map((c, k) => <td key={k} className="px-4 py-2 tabular-nums text-neutral-800">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )
    return <p key={i} className="rounded-xl border border-lime-300 bg-lime-50 px-4 py-3 text-sm leading-relaxed text-neutral-800"><Texto t={x.nota} /></p>
  })}</>
}

export default async function GuiaPage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guiaPorSlug((await params).slug)
  if (!g) notFound()
  const url = `${SITIO}/guias/${g.slug}`
  const otras = GUIAS.filter(x => x.slug !== g.slug).slice(0, 3)
  const articulo = {
    '@context': 'https://schema.org', '@type': 'Article', headline: g.titulo, description: g.descripcion,
    datePublished: g.actualizada, dateModified: g.actualizada, inLanguage: 'es-VE', mainEntityOfPage: url,
    author: { '@type': 'Organization', name: NOMBRE, url: `${SITIO}/` },
    publisher: { '@type': 'Organization', name: NOMBRE, logo: { '@type': 'ImageObject', url: LOGO } },
  }
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={articulo} />
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Guías', ruta: '/guias' }, { nombre: g.titulo, ruta: `/guias/${g.slug}` }])} />
      {g.preguntas.length > 0 && <JsonLd data={ldPreguntas(g.preguntas)} />}
      <Cabecera />
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-8 sm:px-8 sm:py-12">
        <nav aria-label="Migas" className="text-xs text-neutral-500">
          <a href={`${SITIO}/`} className="inline-block py-1.5 hover:text-neutral-800">Inicio</a> <span className="mx-1">›</span>
          <a href="/guias" className="inline-block py-1.5 hover:text-neutral-800">Guías</a>
        </nav>
        <article className="mt-4">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight text-neutral-900 sm:text-4xl">{g.titulo}</h1>
          <p className="mt-3 text-xs text-neutral-500">Actualizada el {fecha(g.actualizada)} · {g.lectura} min de lectura</p>
          <div className="mt-6 rounded-2xl border-l-4 border-lime-400 bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-lime-700">En corto</p>
            <p className="mt-2 leading-relaxed text-neutral-800">{g.resumen}</p>
          </div>
          {g.secciones.map(s => (
            <section key={s.h} className="mt-9 space-y-4">
              <h2 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">{s.h}</h2>
              <Bloques b={s.b} />
            </section>
          ))}
          {g.preguntas.length > 0 && (
            <section className="mt-10">
              <h2 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Preguntas frecuentes</h2>
              <div className="mt-4 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
                {g.preguntas.map(x => (
                  <details key={x.p} className="group px-5 py-4">
                    <summary className="cursor-pointer list-none font-medium text-neutral-900 marker:hidden">
                      <span className="mr-2 inline-block text-lime-600 transition group-open:rotate-90">›</span>{x.p}
                    </summary>
                    <p className="mt-2 pl-5 text-sm leading-relaxed text-neutral-700">{x.r}</p>
                  </details>
                ))}
              </div>
            </section>
          )}
        </article>
        <div className="mt-10 rounded-2xl bg-neutral-950 p-6 text-white">
          <p className="font-semibold">{g.accion.texto}</p>
          <a href={g.accion.ruta} className="mt-4 inline-flex rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">{g.accion.boton}</a>
        </div>
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-neutral-500">Sigue leyendo</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {otras.map(o => (
              <a key={o.slug} href={`/guias/${o.slug}`} className="rounded-xl border border-neutral-200 bg-white p-4 text-sm font-medium leading-snug text-neutral-800 transition hover:border-lime-400">{o.titulo}</a>
            ))}
          </div>
        </section>
      </main>
      <Pie />
    </div>
  )
}
