import { LineaTitular } from '@/components/legal/PaginaLegal'
import { TELEGRAM_DESPEGUE } from '@/lib/despegue'
import { connection } from 'next/server'
import { currentDate } from '@/lib/tz'
import {
  precioRadarMes, CREDITOS_PRUEBA, CUENTA_EXTRA, CUENTAS_INCLUIDAS, ESCALONES, PRECIO_DESDE, RADAR_PRO, RECARGA_IA, RECARGAS_IA,
} from '@/lib/planes'
import { SelloMeta } from '@/components/publico/SelloMeta'
import PlanesPorVentas from '@/components/publico/PlanesPorVentas'
import { metaPublica, JsonLd, ldPreguntas, APP, SITIO, NOMBRE } from '@/lib/seo'

// 02-12 (posicionamiento web): canónica en la raíz + datos del producto y de las preguntas (lib/seo.tsx).
export const metadata = metaPublica({
  titulo: 'Planes y precios',
  descripcion: `Herramientas para vender en MercadoLibre Venezuela desde $${PRECIO_DESDE}/mes: preguntas con IA, mensajes, guías ZOOM y TEALCA, `
    + 'pagos de MercadoEnvíos e inventario. Precio fijo en bolívares a tasa BCV, sin porcentaje de tus ventas. Prueba 15 días gratis.',
  ruta: '/precios',
})

// Página pública de planes (27-10-2026; sin login, ver proxy.ts "precios$"). Los montos salen de lib/planes.ts.
// Mismo estilo que /inicio y /despegue. 02-12: se sirve también en el dominio raíz (su dirección canónica); por eso
// login, registro y legales van con la dirección completa de la app.

const REGISTRO = `${APP}/registro`
const INICIO = 'https://elcomerciantedigital.com'

const I = {
  rayo: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
}
function Icono({ d, className = 'h-5 w-5' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

const PREGUNTAS = [
  { p: '¿Cómo se cuentan las ventas?',
    r: 'Son las órdenes del mes de todas tus cuentas de MercadoLibre, sin las canceladas. Una compra de varios productos cuenta como una.' },
  { p: '¿Qué pasa si un mes vendo más?',
    r: 'Nada se bloquea. Cada mes tu escalón sale de las ventas del mes anterior: si vendiste más, pasas al siguiente; si vendiste menos, bajas.' },
  { p: '¿Qué son los créditos de IA?',
    r: `Cada respuesta de la IA (una pregunta o un mensaje) usa un crédito. Las respuestas rápidas y las parecidas no gastan. La prueba gratis trae ${CREDITOS_PRUEBA} y tu plan trae más cada mes, que se renuevan con cada pago y vencen al terminar el período que pagaste. Si pagas trimestral, recibes los de los 3 meses de una vez. Los que compras no vencen. Si se te acaban, recargas desde ${RECARGA_IA.creditos} por $${RECARGA_IA.precio}.` },
  { p: '¿Qué trae el Radar?',
    r: `Con los planes Automatizaciones y Completo tienes el Radar de Oportunidades Gratis todos los días: los productos que más se venden en MercadoLibre con su precio real, buscador y tu lista de productos investigados. Radar PRO (sellos, filtros, productos nuevos del mes, competencia y tendencias) es todos los días por $${RADAR_PRO.precio} al mes, y el primer mes va de regalo solo en tu primer plan: después se agrega al renovar a precio completo, sin descuento.` },
  { p: '¿Cómo pago?',
    r: 'En bolívares a tasa BCV del día. Sin permanencia: si un mes no sigues, no pagas el siguiente.' },
  { p: '¿Qué incluye la prueba gratis?',
    r: `15 días con preguntas, mensajes, calificaciones, guías, Pagos MercadoEnvíos y el Inventario Básico, con tus propias ventas, y ${CREDITOS_PRUEBA} créditos de IA. Los días corren desde que te registras.` },
]

const RADAR_PRECIOS = 'https://radar.elcomerciantedigital.com/precios'

export default async function PreciosPage() {
  await connection()   // 12-11: el precio del Radar mensual cambia con la fecha (promo −20% hasta el 28-02-2027)
  const radarMes = precioRadarMes(currentDate('America/Caracas'))
  const anio = new Date().getFullYear()
  // 02-12: el producto con su rango de precios (de lib/planes.ts) para buscadores y asistentes de IA.
  const todos = ESCALONES.flatMap(e => Object.values(e.precios))
  const producto = {
    '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: NOMBRE, url: `${SITIO}/`,
    applicationCategory: 'BusinessApplication', operatingSystem: 'Web', inLanguage: 'es-VE',
    description: 'Herramientas para vendedores de MercadoLibre Venezuela: preguntas y mensajes con IA, calificaciones, guías ZOOM y TEALCA, pagos de MercadoEnvíos e inventario.',
    offers: { '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: String(Math.min(...todos)), highPrice: String(Math.max(...todos)), offerCount: String(todos.length), url: `${SITIO}/precios` },
  }
  return (
    <div className="min-h-screen bg-neutral-50">
      <JsonLd data={producto} />
      <JsonLd data={ldPreguntas(PREGUNTAS)} />
      {/* ── Portada ── */}
      <section className="relative overflow-hidden bg-neutral-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-lime-400/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-[24rem] w-[24rem] rounded-full border border-lime-400/20" />
        <div className="relative mx-auto max-w-5xl px-5 pb-12 pt-6 sm:px-8 sm:pb-16">
          <div className="flex items-center justify-between">
            <a href={INICIO} className="py-2.5 text-sm font-semibold tracking-tight text-white">El Comerciante <span className="text-lime-400">Digital</span></a>
            <a href={`${APP}/login`} className="rounded-lg border border-white/20 px-3.5 py-2.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5">Entrar</a>
          </div>
          <p className="mt-12 text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">Planes y precios</p>
          <h1 className="mt-3 max-w-3xl text-[2rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Precio fijo, <span className="text-lime-400">sin porcentaje de tus ventas.</span>
          </h1>
          <p className="mt-4 max-w-2xl leading-relaxed text-neutral-400 lg:text-lg">
            Eliges el plan según las herramientas que usas, y el precio según cuánto vendes. En bolívares a tasa BCV del día.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href={REGISTRO} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 shadow-[0_8px_30px_-8px_rgba(163,230,53,0.6)] transition hover:bg-lime-300">
              <Icono d={I.rayo} className="h-4 w-4" /> Prueba 15 días gratis
            </a>
            {/* 02-12: lo que hace cada parte, con capturas (/como-funciona). */}
            <a href="/como-funciona" className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">
              Ver cómo funciona
            </a>
          </div>
          <p className="mt-3 text-sm text-neutral-400">Incluye {CREDITOS_PRUEBA} créditos de IA. Sin tarjeta.</p>
          <SelloMeta oscuro className="mt-4" />
        </div>
      </section>

      <main className="mx-auto max-w-5xl space-y-12 px-5 py-10 sm:space-y-14 sm:px-8 sm:py-14">
        {/* ── Planes (con la lista entera y la tabla de precios, que se abren al tocar) ── */}
        <section>
          <PlanesPorVentas registro={REGISTRO} />
        </section>

        {/* ── Si necesitas más (22-12: recargas, cuentas extra y Radar en un solo bloque) ── */}
        <section>
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Si necesitas más</h2>
          <ul className="mt-4 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
            <li className="p-5 sm:flex sm:items-start sm:justify-between sm:gap-8">
              <div>
                <p className="font-medium text-neutral-900">Más créditos de IA</p>
                <p className="mt-0.5 text-sm text-neutral-600">Recargas cuando quieras. No vencen.</p>
              </div>
              <ul className="mt-3 w-full shrink-0 space-y-1 text-sm text-neutral-700 sm:mt-0 sm:w-52">
                {RECARGAS_IA.map(r => (
                  <li key={r.creditos} className="flex justify-between gap-3 tabular-nums"><span>{r.creditos.toLocaleString('de-DE')} créditos</span><b className="text-neutral-900">${r.precio}</b></li>
                ))}
              </ul>
            </li>
            <li className="flex items-start justify-between gap-4 p-5">
              <div>
                <p className="font-medium text-neutral-900">Otra cuenta de MercadoLibre</p>
                <p className="mt-0.5 text-sm text-neutral-600">Tu plan ya incluye {CUENTAS_INCLUIDAS}.</p>
              </div>
              <b className="whitespace-nowrap text-sm text-neutral-900">+${CUENTA_EXTRA}/mes</b>
            </li>
            <li className="flex items-start justify-between gap-4 p-5">
              <div>
                <p className="font-medium text-neutral-900">Radar PRO todos los días</p>
                <p className="mt-0.5 text-sm text-neutral-600">Con Automatizaciones o Completo. El 1.<sup>er</sup> mes va de regalo en tu primer plan.</p>
              </div>
              <b className="whitespace-nowrap text-sm text-neutral-900">+${RADAR_PRO.precio}/mes</b>
            </li>
            <li className="flex items-start justify-between gap-4 p-5">
              <div>
                <p className="font-medium text-neutral-900">Solo el Radar, sin plan</p>
                <p className="mt-0.5 text-sm text-neutral-600">
                  PRO todos los días.{radarMes.promo ? <> <b className="text-lime-800">{radarMes.promo.texto}</b>.</> : null}{' '}
                  <a href={RADAR_PRECIOS} className="font-semibold text-lime-800 underline underline-offset-2 hover:text-lime-700">Qué trae el Radar</a>
                </p>
              </div>
              <b className="whitespace-nowrap text-sm text-neutral-900">
                {radarMes.promo && <s className="mr-1.5 font-normal text-neutral-500">${radarMes.lista}</s>}${radarMes.precio}/mes
              </b>
            </li>
          </ul>
        </section>

        {/* ── Preguntas (22-12: plegadas; el texto sigue en la página para los buscadores) ── */}
        <section>
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Preguntas frecuentes</h2>
          <div className="mt-4 divide-y divide-neutral-200 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            {PREGUNTAS.map(x => (
              <details key={x.p} className="group">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 p-5 font-medium text-neutral-900 hover:bg-neutral-50 [&::-webkit-details-marker]:hidden">
                  {x.p}<Icono d="m6 9 6 6 6-6" className="h-4 w-4 shrink-0 text-neutral-400 transition-transform group-open:rotate-180" />
                </summary>
                <p className="px-5 pb-5 text-sm leading-relaxed text-neutral-600">{x.r}</p>
              </details>
            ))}
          </div>
        </section>

        {/* ── Cierre ── */}
        <section className="rounded-3xl bg-neutral-950 p-6 text-white sm:p-9">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pruébalo con tus propias ventas.</h2>
          <p className="mt-2 text-neutral-400">15 días gratis. Al terminar, eliges tu plan.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={REGISTRO} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">
              <Icono d={I.rayo} className="h-4 w-4" /> Empezar mi prueba gratis
            </a>
            <a href={`https://t.me/${TELEGRAM_DESPEGUE}`} target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">
              <Icono d={I.enviar} className="h-4 w-4" /> Tengo dudas
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200 py-6 text-center text-xs text-neutral-400">
        © {anio} El Comerciante Digital · <a href={INICIO} className="inline-block py-2.5 hover:text-neutral-700">Inicio</a> · <a href={`${APP}/login`} className="inline-block py-2.5 hover:text-neutral-700">Entrar</a>
        {' · '}<a href="/como-funciona" className="inline-block py-2.5 hover:text-neutral-700">Cómo funciona</a>
        {' · '}<a href="/soluciones" className="inline-block py-2.5 hover:text-neutral-700">Soluciones</a>
        {' · '}<a href="/guias" className="inline-block py-2.5 hover:text-neutral-700">Guías</a>
        {' · '}<a href="/aprende" className="inline-block py-2.5 hover:text-neutral-700">Aprende</a>
        {' · '}<a href={`${APP}/terminos`} className="inline-block py-2.5 hover:text-neutral-700">Términos</a>
        {' · '}<a href={`${APP}/privacidad`} className="inline-block py-2.5 hover:text-neutral-700">Privacidad</a>
        <LineaTitular />
      </footer>
    </div>
  )
}
