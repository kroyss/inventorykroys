import { LineaTitular } from '@/components/legal/PaginaLegal'
import { TELEGRAM_DESPEGUE } from '@/lib/despegue'
import { connection } from 'next/server'
import { currentDate } from '@/lib/tz'
import {
  precioRadarMes, CREDITOS_PRUEBA, CUENTA_EXTRA, CUOTAS_IA, CUENTAS_INCLUIDAS, DESCUENTO_TRIMESTRAL, ESCALONES, PLANES, PRECIO_DESDE, RADAR_PRO, RECARGA_IA, RECARGAS_IA,
} from '@/lib/planes'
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
  check: 'M20 6 9 17l-5-5',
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
    r: `Cada respuesta de la IA (una pregunta o un mensaje) usa un crédito. Las respuestas rápidas y las parecidas no gastan. La prueba gratis trae ${CREDITOS_PRUEBA} y tu plan incluye más con cada pago, según el plan y tus ventas. Los del plan se usan primero y vencen al terminar el período que pagaste. Los de la prueba y los que compras no vencen. Si se te acaban, recargas desde ${RECARGA_IA.creditos} por $${RECARGA_IA.precio}.` },
  { p: '¿Qué trae el Radar?',
    r: `Con los planes Automatizaciones y Completo tienes el Radar de Oportunidades Gratis todos los días: los productos que más se venden en MercadoLibre con su precio real, buscador y tu lista de productos investigados. Radar PRO (sellos, filtros, productos nuevos del mes, competencia y tendencias) es todos los días por $${RADAR_PRO.precio} al mes, y el primer mes va de regalo solo en tu primer plan: después se agrega al renovar a precio completo, sin descuento.` },
  { p: '¿Cómo pago?',
    r: 'En bolívares a tasa BCV del día. Sin permanencia: si un mes no sigues, no pagas el siguiente.' },
  { p: '¿Qué incluye la prueba gratis?',
    r: `15 días con preguntas, mensajes, calificaciones, guías, Pagos MercadoEnvíos y el Inventario Básico, con tus propias ventas, y ${CREDITOS_PRUEBA} créditos de IA. Los días corren desde que te registras.` },
]

const RADAR_PRECIOS = 'https://radar.elcomerciantedigital.com/precios'

export default async function PreciosPage() {
  await connection()   // 12-11: el precio del Radar mensual cambia con la fecha (promo −30% hasta el 31-01-2027)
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
            <a href={INICIO} className="text-sm font-semibold tracking-tight text-white">El Comerciante <span className="text-lime-400">Digital</span></a>
            <a href={`${APP}/login`} className="rounded-lg border border-white/20 px-3.5 py-1.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5">Entrar</a>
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
        </div>
      </section>

      <main className="mx-auto max-w-5xl space-y-12 px-5 py-10 sm:space-y-14 sm:px-8 sm:py-14">
        {/* ── Planes ── */}
        <section>
          <ul className="grid gap-4 lg:grid-cols-3">
            {PLANES.map(p => (
              <li key={p.id} className={`relative flex flex-col rounded-2xl border bg-white p-5 sm:p-6 ${p.destacado ? 'border-lime-400 shadow-[0_0_50px_-20px_rgba(163,230,53,0.7)]' : 'border-neutral-200'}`}>
                {p.destacado && (
                  <span className="absolute -top-3 left-5 rounded-full bg-lime-400 px-3 py-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-950">Recomendado</span>
                )}
                <p className="text-lg font-semibold text-neutral-900">{p.nombre}</p>
                <p className="mt-1 text-sm text-neutral-500">{p.resumen}</p>
                <p className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-xs text-neutral-500">desde</span>
                  <span className="text-3xl font-semibold tracking-tight text-neutral-900">${ESCALONES[0].precios[p.id]}</span>
                  <span className="text-sm text-neutral-500">/mes</span>
                </p>
                {p.base && <p className="mt-4 text-sm font-medium text-neutral-900">{p.base}</p>}
                <ul className={`${p.base ? 'mt-2' : 'mt-4'} flex-1 space-y-2`}>
                  {p.incluye.map(x => (
                    <li key={x} className="flex gap-2 text-sm text-neutral-700">
                      <Icono d={I.check} className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />{x}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Precio según ventas ── */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Precio según tus ventas</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Pagas según cuánto vendes.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-600">Ventas al mes de todas tus cuentas, sin las canceladas. Precio en dólares, pagadero en bolívares a tasa BCV.</p>
          <div className="mt-5 overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="bg-neutral-50 text-neutral-500">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Ventas al mes</th>
                  {PLANES.map(p => <th key={p.id} className={`px-4 py-3 text-right font-medium ${p.destacado ? 'text-lime-800' : ''}`}>{p.nombre}</th>)}
                </tr>
              </thead>
              <tbody>
                {ESCALONES.map((e, i) => (
                  <tr key={e.ventas} className="border-t border-neutral-100">
                    <td className="px-4 py-3 text-neutral-900">{e.ventas}{e.nombre && <span className="ml-2 rounded-full bg-lime-100 px-2 py-0.5 text-[11px] font-semibold text-lime-800">{e.nombre}</span>}</td>
                    {PLANES.map(p => (
                      <td key={p.id} className={`px-4 py-3 text-right font-semibold tabular-nums ${p.destacado ? 'bg-lime-50/60 text-neutral-900' : 'text-neutral-800'}`}>${e.precios[p.id]}<span className="block whitespace-nowrap text-xs font-normal text-neutral-500">{CUOTAS_IA[p.id][i].toLocaleString('de-DE')} créditos IA</span></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm text-neutral-500">Precio y créditos de IA <b className="text-neutral-700">por mes</b>. Si pagas trimestral, recibes los créditos de los 3 meses de una vez. 1 crédito = 1 respuesta de la IA, a pregunta o a mensaje.</p>
        </section>

        {/* ── Créditos de IA (22-12, mig. 234): los del plan vencen con el período; los comprados no ── */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Créditos de IA</p>
          <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Tu plan ya los incluye.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-neutral-600">
            1 crédito = 1 respuesta de la IA, a una pregunta o a un mensaje. Las respuestas rápidas y las parecidas no gastan.
            Primero se usan los de tu plan y después los guardados.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-neutral-200 p-4">
              <p className="text-sm text-neutral-500">Prueba gratis</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-900">{CREDITOS_PRUEBA}</p>
              <p className="text-xs text-neutral-500">créditos para probar · no vencen</p>
            </div>
            <div className="rounded-xl border border-lime-300 bg-lime-50/60 p-4">
              <p className="text-sm text-neutral-500">Con tu plan, cada mes</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-neutral-900">{CUOTAS_IA.esencial[0]} a {CUOTAS_IA.completo[CUOTAS_IA.completo.length - 1].toLocaleString('de-DE')}</p>
              <p className="text-xs text-neutral-500">según tu plan y tus ventas · vencen al terminar el período pagado</p>
            </div>
            <div className="rounded-xl border border-neutral-200 p-4">
              <p className="text-sm text-neutral-500">Recargas (no vencen)</p>
              <ul className="mt-1 space-y-0.5 text-sm text-neutral-700">
                {RECARGAS_IA.map(r => (
                  <li key={r.creditos} className="flex justify-between gap-3"><span className="tabular-nums">{r.creditos.toLocaleString('de-DE')} créditos</span><b className="text-neutral-900">${r.precio}</b></li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ── Incluido y extras ── */}
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
            <p className="font-semibold text-neutral-900">Incluido en todos los planes</p>
            <ul className="mt-3 space-y-2">
              {[`${CUENTAS_INCLUIDAS} cuentas de MercadoLibre`, 'Usuarios ilimitados para tu equipo', 'Prueba gratis de 15 días', 'Sin permanencia'].map(x => (
                <li key={x} className="flex gap-2 text-sm text-neutral-700"><Icono d={I.check} className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />{x}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
            <p className="font-semibold text-neutral-900">Extras</p>
            <ul className="mt-3 space-y-2 text-sm text-neutral-700">
              <li className="flex justify-between gap-4"><span>Cuenta de MercadoLibre adicional</span><b className="whitespace-nowrap text-neutral-900">+${CUENTA_EXTRA}/mes</b></li>
              <li className="flex justify-between gap-4"><span>Radar PRO todos los días, con Automatizaciones o Completo (1.<sup>er</sup> mes de regalo solo en tu primer plan, luego sin descuento)</span><b className="whitespace-nowrap text-neutral-900">+${RADAR_PRO.precio}/mes</b></li>
              <li className="flex justify-between gap-4"><span>Pago trimestral</span><b className="whitespace-nowrap text-lime-700">−{DESCUENTO_TRIMESTRAL}%</b></li>
            </ul>
          </div>
        </section>

        {/* ── Radar (12-11, el dueño): sus precios, con link a su propia página ── */}
        <section className="rounded-3xl bg-neutral-950 p-6 text-white sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">Radar de Oportunidades</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">Qué vender en MercadoLibre, con datos reales.</h2>
          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            <li className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs font-semibold text-neutral-400">Con Automatizaciones o Completo</p>
              <p className="mt-1 text-2xl font-semibold text-lime-400">Gratis</p>
              <p className="mt-1 text-sm text-neutral-400">El Radar incluido todos los días.</p>
            </li>
            <li className="rounded-2xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs font-semibold text-neutral-400">Radar PRO todos los días</p>
              <p className="mt-1 text-2xl font-semibold">+${RADAR_PRO.precio}<span className="text-sm font-normal text-neutral-400">/mes</span></p>
              <p className="mt-1 text-sm text-neutral-400">Sobre tu plan. El 1.<sup>er</sup> mes, de regalo.</p>
            </li>
            <li className="rounded-2xl border border-lime-400/40 bg-lime-400/10 p-4">
              <p className="text-xs font-semibold text-lime-300">Solo el Radar, sin plan</p>
              <p className="mt-1 text-2xl font-semibold">
                {radarMes.promo && <s className="mr-1.5 text-base font-normal text-neutral-500">${radarMes.lista}</s>}${radarMes.precio}<span className="text-sm font-normal text-neutral-400">/mes</span>
              </p>
              <p className="mt-1 text-sm text-neutral-400">PRO todos los días.{radarMes.promo ? <> <b className="text-lime-300">{radarMes.promo.texto}</b>.</> : null}</p>
            </li>
          </ul>
          <a href={RADAR_PRECIOS} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-lime-400 hover:text-lime-300">
            Ver precios y qué trae el Radar <span aria-hidden="true">→</span>
          </a>
        </section>

        {/* ── Preguntas ── */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Preguntas frecuentes</p>
          <ul className="mt-4 divide-y divide-neutral-200 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
            {PREGUNTAS.map(x => (
              <li key={x.p} className="p-5">
                <p className="font-medium text-neutral-900">{x.p}</p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-600">{x.r}</p>
              </li>
            ))}
          </ul>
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
        © {anio} El Comerciante Digital · <a href={INICIO} className="inline-block py-1.5 hover:text-neutral-700">Inicio</a> · <a href={`${APP}/login`} className="inline-block py-1.5 hover:text-neutral-700">Entrar</a>
        {' · '}<a href="/como-funciona" className="inline-block py-1.5 hover:text-neutral-700">Cómo funciona</a>
        {' · '}<a href="/soluciones" className="inline-block py-1.5 hover:text-neutral-700">Soluciones</a>
        {' · '}<a href="/guias" className="inline-block py-1.5 hover:text-neutral-700">Guías</a>
        {' · '}<a href="/aprende" className="inline-block py-1.5 hover:text-neutral-700">Aprende</a>
        {' · '}<a href={`${APP}/terminos`} className="inline-block py-1.5 hover:text-neutral-700">Términos</a>
        {' · '}<a href={`${APP}/privacidad`} className="inline-block py-1.5 hover:text-neutral-700">Privacidad</a>
        <LineaTitular />
      </footer>
    </div>
  )
}
