import { SOLUCIONES } from '@/lib/soluciones'
import { PLANES, CUOTAS_IA, ESCALONES, PRECIO_DESDE, CUENTAS_INCLUIDAS } from '@/lib/planes'
import { metaPublica, JsonLd, ldMigas, ldPreguntas, APP, SITIO } from '@/lib/seo'
import { Cabecera, Pie } from '@/components/publico/Marco'

// /soluciones (19-12-2026, posicionamiento web): la página «paraguas» para las búsquedas de sistema, programa,
// software o automatizaciones para vendedores de MercadoLibre Venezuela. Enlaza a cada página por función
// (lib/soluciones.ts), a /como-funciona (recorrido completo), a /aprende y a la comunidad.
// Sin login (proxy.ts: "soluciones"); en la raíz la deja pasar nginx (snippets/ecd_seo.conf).

export const metadata = metaPublica({
  titulo: 'Sistema para vendedores de MercadoLibre Venezuela: IA y automatizaciones',
  descripcion: `Sistema para vender en MercadoLibre Venezuela: IA que responde, despachos ZOOM y TEALCA, pagos de MercadoEnvíos e inventario. Desde $${PRECIO_DESDE}/mes.`,
  ruta: '/soluciones',
})

const CRITERIOS = [
  { t: 'Hecho para MercadoLibre Venezuela', d: 'Precios en bolívares a la tasa BCV, envíos por ZOOM y TEALCA y MercadoEnvíos. Un sistema pensado para otro país no conoce nada de eso.' },
  { t: 'Varias cuentas en un solo lugar', d: `Preguntas, mensajes, despachos y calificaciones de todas tus cuentas juntas. Los planes incluyen ${CUENTAS_INCLUIDAS} cuentas.` },
  { t: 'Nada se publica sin que lo decidas', d: 'El sistema propone y tú revisas, salvo en lo que tú mismo prendes como automático.' },
  { t: 'Precio fijo, sin porcentaje de tus ventas', d: `Desde $${PRECIO_DESDE} al mes según cuánto vendes, cobrado en bolívares a tasa BCV.` },
]

const PREGUNTAS = [
  { p: '¿Qué es un sistema para vendedores de MercadoLibre?', r: 'Un programa que se conecta a tus cuentas de MercadoLibre y te ayuda con el trabajo de todos los días: responder preguntas y mensajes, despachar, calificar, controlar el stock y saber cuánto ganas.' },
  { p: '¿Necesito instalar algo?', r: 'No: funciona en el navegador, en la computadora o el celular. Solo Pagos MercadoEnvíos usa un programa en una computadora con Chrome.' },
  { p: '¿Es parte de MercadoLibre?', r: 'No. Es un sistema independiente que se conecta a tu cuenta de MercadoLibre con tu permiso.' },
  { p: '¿Cuánto cuesta?', r: `Desde $${PRECIO_DESDE} al mes, según el plan y cuánto vendes, con créditos de IA incluidos cada mes. Puedes probarlo 15 días gratis.` },
]

export default function SolucionesPage() {
  const emprende = ESCALONES[0].precios
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Soluciones', ruta: '/soluciones' }])} />
      <JsonLd data={ldPreguntas(PREGUNTAS)} />
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'El Comerciante Digital',
        applicationCategory: 'BusinessApplication', operatingSystem: 'Web', url: `${SITIO}/soluciones`,
        offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: PRECIO_DESDE, offerCount: PLANES.length },
        areaServed: { '@type': 'Country', name: 'Venezuela' },
      }} />
      <Cabecera />

      <section className="relative overflow-hidden bg-neutral-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-lime-400/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-[14rem] w-[14rem] rounded-full bg-lime-400/10 blur-2xl" />
        <div className="relative mx-auto max-w-5xl px-5 pb-12 pt-10 sm:px-8 sm:pb-14 sm:pt-14">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">Soluciones</p>
          <h1 className="mt-3 max-w-3xl text-[2rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Sistema para vendedores de MercadoLibre Venezuela
          </h1>
          <p className="mt-5 max-w-2xl leading-relaxed text-neutral-400 lg:text-lg">
            IA que responde tus preguntas, despachos ZOOM y TEALCA, pagos de MercadoEnvíos e inventario conectado. Automatiza lo repetitivo y quédate con lo que necesita a una persona.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <a href={`${APP}/registro`} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">Prueba 15 días gratis</a>
            <a href="/como-funciona" className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">Ver el recorrido completo</a>
          </div>
        </div>
      </section>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-12 px-5 py-10 sm:px-8 sm:py-14">
        <section>
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Qué resuelve</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {SOLUCIONES.map(s => (
              <a key={s.slug} href={`/soluciones/${s.slug}`} className="group rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400 hover:shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-lime-700">{s.plan}</p>
                <h3 className="mt-2 text-lg font-semibold leading-snug text-neutral-900 group-hover:text-lime-800">{s.nombre}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-neutral-600">{s.bajada}</p>
                <span className="mt-3 inline-flex text-sm font-semibold text-lime-700">Ver más →</span>
              </a>
            ))}
          </div>
          <p className="mt-4 text-sm text-neutral-500">
            Y además: calificaciones en lote, alertas de stock y avisos por Telegram. Todo en <a href="/como-funciona" className="font-medium text-lime-700 underline underline-offset-2">cómo funciona</a>.
          </p>
        </section>

        <section className="rounded-3xl border border-neutral-200 bg-white p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Cómo elegir un sistema para vender en MercadoLibre</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-600">Antes de pagar cualquier herramienta, revisa estas cuatro cosas.</p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {CRITERIOS.map((c, n) => (
              <li key={c.t} className="rounded-2xl border border-neutral-200 p-4">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-lime-400 text-sm font-bold text-neutral-950">{n + 1}</span>
                <p className="mt-3 font-semibold text-neutral-900">{c.t}</p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-600">{c.d}</p>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Tres planes</h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {PLANES.map(p => (
              <div key={p.id} className={`rounded-2xl border bg-white p-5 ${p.destacado ? 'border-lime-400' : 'border-neutral-200'}`}>
                <p className="font-semibold text-neutral-900">{p.nombre}</p>
                <p className="mt-1 text-2xl font-semibold text-neutral-900">desde ${emprende[p.id]}<span className="text-sm font-normal text-neutral-500">/mes</span></p>
                <p className="mt-2 text-sm leading-relaxed text-neutral-600">{p.resumen}</p>
                <p className="mt-2 text-sm font-medium text-neutral-700">Desde {CUOTAS_IA[p.id][0].toLocaleString('de-DE')} créditos de IA al mes</p>
              </div>
            ))}
          </div>
          <a href="/precios" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-lime-700 underline underline-offset-2">Ver todos los precios y lo que trae cada plan →</a>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <a href="/aprende" className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400">
            <p className="font-semibold text-neutral-900">¿Estás empezando?</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">Aprende a vender en MercadoLibre Venezuela paso a paso, gratis.</p>
          </a>
          <a href="/comunidad" className="rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400">
            <p className="font-semibold text-neutral-900">Comunidad de vendedores</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">Únete al grupo de Telegram de vendedores de MercadoLibre Venezuela.</p>
          </a>
        </section>

        <section className="max-w-3xl">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Preguntas frecuentes</h2>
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
      </main>
      <Pie />
    </div>
  )
}
