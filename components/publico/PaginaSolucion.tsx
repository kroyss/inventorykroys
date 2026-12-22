import { GUIAS } from '@/lib/guias'
import { SOLUCIONES, type Solucion } from '@/lib/soluciones'
import { APP, JsonLd, ldMigas, ldPreguntas, TELEGRAM } from '@/lib/seo'
import { Cabecera, Pie, Bloques } from '@/components/publico/Marco'

// Una página de /soluciones (19-12-2026). Mismo estilo que /como-funciona: portada oscura, lo que hace con su
// captura (cuenta Demo), el detalle, lo que no hace, preguntas, guías relacionadas y las otras soluciones.

const check = 'M20 6 9 17l-5-5'
const equis = 'M18 6 6 18M6 6l12 12'
function Icono({ d, className = 'h-4 w-4' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  )
}

/** Captura con su WebP (la mitad de peso) y el PNG de respaldo. */
export function Captura({ img, alt }: { img: string; alt: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
      <div className="flex gap-1.5 border-b border-neutral-100 px-3 py-2" aria-hidden="true">
        <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><span className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
      </div>
      <picture>
        <source srcSet={img.replace(/\.png$/, '.webp')} type="image/webp" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt={alt} width={1360} height={860} loading="lazy" decoding="async" className="block h-auto w-full" />
      </picture>
    </figure>
  )
}

export function PaginaSolucion({ s }: { s: Solucion }) {
  const ruta = `/soluciones/${s.slug}`
  const guias = s.guias.map(g => GUIAS.find(x => x.slug === g)).filter(g => g !== undefined)
  const otras = SOLUCIONES.filter(x => x.slug !== s.slug)
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Soluciones', ruta: '/soluciones' }, { nombre: s.nombre, ruta }])} />
      <JsonLd data={ldPreguntas(s.preguntas)} />
      <Cabecera />

      <section className="relative overflow-hidden bg-neutral-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-lime-400/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-[14rem] w-[14rem] rounded-full bg-lime-400/10 blur-2xl" />
        <div className="relative mx-auto max-w-5xl px-5 pb-12 pt-8 sm:px-8 sm:pb-14 sm:pt-12">
          <nav aria-label="Migas" className="text-xs text-neutral-400">
            <a href="/soluciones" className="inline-block py-1.5 hover:text-white">Soluciones</a> <span className="mx-1">›</span> {s.nombre}
          </nav>
          <h1 className="mt-3 max-w-3xl text-[2rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">{s.h1}</h1>
          <p className="mt-5 max-w-2xl leading-relaxed text-neutral-400 lg:text-lg">{s.bajada}</p>
          <p className="mt-5 inline-block rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-lime-400">{s.plan}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href={`${APP}/registro`} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 shadow-[0_8px_30px_-8px_rgba(163,230,53,0.6)] transition hover:bg-lime-300">Prueba 15 días gratis</a>
            <a href="/precios" className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">Ver planes y precios</a>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-12 px-5 py-10 sm:px-8 sm:py-14">
        <section className="grid gap-6 lg:grid-cols-2 lg:items-center lg:gap-10">
          <ul className="space-y-4">
            {s.puntos.map(p => (
              <li key={p.t} className="flex gap-3">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lime-100 text-lime-800"><Icono d={check} /></span>
                <span>
                  <span className="block font-semibold text-neutral-900">{p.t}</span>
                  <span className="block text-sm leading-relaxed text-neutral-600">{p.d}</span>
                </span>
              </li>
            ))}
          </ul>
          <Captura img={s.img} alt={`${s.nombre} en El Comerciante Digital`} />
        </section>

        <div className="max-w-3xl space-y-10">
          {s.secciones.map(x => (
            <section key={x.h} className="space-y-4">
              <h2 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">{x.h}</h2>
              <Bloques b={x.b} />
            </section>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Lo que no hace</h2>
            <p className="mt-1 text-sm text-neutral-500">Para que sepas desde el principio.</p>
            <ul className="mt-4 space-y-2">
              {s.noHace.map(x => (
                <li key={x} className="flex gap-2 text-sm leading-relaxed text-neutral-700"><Icono d={equis} className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />{x}</li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Preguntas frecuentes</h2>
            <div className="mt-3 divide-y divide-neutral-100">
              {s.preguntas.map(x => (
                <details key={x.p} className="group py-3">
                  <summary className="flex min-h-11 items-center cursor-pointer list-none text-sm font-medium text-neutral-900">
                    <span className="mr-2 inline-block text-lime-600 transition group-open:rotate-90">›</span>{x.p}
                  </summary>
                  <p className="mt-2 pl-5 text-sm leading-relaxed text-neutral-600">{x.r}</p>
                </details>
              ))}
            </div>
          </section>
        </div>

        {guias.length > 0 && (
          <section>
            <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-neutral-500">Guías relacionadas</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {guias.map(g => (
                <a key={g.slug} href={`/guias/${g.slug}`} className="rounded-xl border border-neutral-200 bg-white p-4 text-sm font-medium leading-snug text-neutral-800 transition hover:border-lime-400">{g.titulo}</a>
              ))}
            </div>
          </section>
        )}

        <section>
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-neutral-500">También en El Comerciante Digital</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {otras.map(o => (
              <a key={o.slug} href={`/soluciones/${o.slug}`} className="rounded-xl border border-neutral-200 bg-white p-4 transition hover:border-lime-400">
                <span className="block text-sm font-semibold text-neutral-900">{o.nombre}</span>
                <span className="mt-1 block text-xs leading-relaxed text-neutral-500">{o.bajada.split('. ')[0]}.</span>
              </a>
            ))}
          </div>
        </section>

        <section className="relative overflow-hidden rounded-3xl border border-lime-400/50 bg-neutral-950 p-6 text-center text-white shadow-[0_0_70px_-25px_rgba(163,230,53,0.55)] sm:p-10">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pruébalo 15 días gratis</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-neutral-400">Con tus propias cuentas y tus propias ventas. ¿Dudas? Escríbenos por Telegram.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href={`${APP}/registro`} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">Empezar la prueba gratis</a>
            <a href={TELEGRAM} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">Escríbenos</a>
          </div>
        </section>
      </main>
      <Pie />
    </div>
  )
}
