import { LineaTitular } from '@/components/legal/PaginaLegal'
import { connection } from 'next/server'
import { COMUNIDAD_TELEGRAM, cifrasRadar, TELEGRAM_DESPEGUE, PRECIO, PRECIO_DESPUES, CASO_FINAL } from '@/lib/despegue'
import { CREDITOS_PRUEBA, ESCALONES, PLANES, PRECIO_DESDE, precioRadarMes } from '@/lib/planes'
import { currentDate } from '@/lib/tz'
import { dbGlobal } from '@/lib/db'
import { metaPublica, JsonLd, ldOrganizacion } from '@/lib/seo'
import { cifrasPublicas } from '@/lib/cifrasPublicas'
import Contador from '@/components/publico/Contador'
import DemoPortada from '@/components/publico/DemoPortada'
import BotonFijo from '@/components/publico/BotonFijo'

const TITULO = 'El Comerciante Digital · MercadoLibre Venezuela'
const DESCRIPCION = 'Herramientas y acompañamiento para vender en MercadoLibre Venezuela: automatizaciones, pagos de '
  + 'MercadoEnvíos, inventario, Radar de Oportunidades y el Programa Despegue.'
// 29-11: imagen para compartir (og:image, 1200×630) que pide el depurador de Meta; se ve al pegar el enlace en
// WhatsApp, Facebook o Instagram. URL absoluta: esta página se sirve en la raíz de elcomerciantedigital.com.
const IMAGEN_COMPARTIR = 'https://elcomerciantedigital.com/marca/ecd-compartir.png'

// 02-12 (posicionamiento web): canónica en la raíz + datos de la organización (lib/seo.tsx).
export const metadata = metaPublica({ titulo: TITULO, descripcion: DESCRIPCION, ruta: '/', absoluto: true, imagen: IMAGEN_COMPARTIR })

// Página de inicio pública de elcomerciantedigital.com (21-10-2026; sin login, ver proxy.ts; nginx sirve la raíz con
// esta página). Qué hacemos, la prueba gratis de 15 días (26-10, /registro), el Programa Despegue y cómo contactarnos.
// 22-12 (el dueño: «nivel pro, que enganche»): un solo llamado a la acción (la prueba), demostración con datos de ejemplo,
// cifras reales que suben solas (lib/cifrasPublicas.ts), antes y ahora, 3 pasos; Radar y Despegue en un bloque corto. Los
// botones a /registro llevan utm_source=inicio y utm_campaign=<dónde>: se ven en Plataforma con el embudo del registro.
// Sin correo: el contacto es por Telegram e Instagram (decisión del dueño). Precios (27-10): cuadro corto → /precios.

const INSTAGRAM = 'https://www.instagram.com/comerciantedigital.ve/'
const LOGIN = 'https://app.elcomerciantedigital.com/login'
const registro = (donde: 'portada' | 'pasos' | 'cierre' | 'fijo') => `https://app.elcomerciantedigital.com/registro?utm_source=inicio&utm_campaign=${donde}`   // prueba gratis de 15 días (26-10)
const CTA = 'Probar gratis 15 días'
const RADAR_REGISTRO = 'https://radar.elcomerciantedigital.com/registro'
const PRECIOS = '/precios'     // planes (27-10; lib/planes.ts). 02-12: se sirve en la raíz (posicionamiento web, docs/SEO.md)

// Íconos de trazo (24×24).
const I = {
  rayo: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  caja: 'M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8',
  radar: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0-1 6-6',
  enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  cohete: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09zM12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
  grupo: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm14 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  camara: 'M3 7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zm9 9a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm5.5-9.5h.01',
}
function Icono({ d, className = 'h-5 w-5' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

// Antes y ahora. `a` = su sección en /como-funciona. Capturas de la cuenta Demo; la de Preguntas es una conversación de
// ejemplo hecha aquí mismo.
const CAMBIOS: { t: string; antes: string; ahora: string; img?: string; alt?: string; zoom?: string; a: string }[] = [
  { t: 'Tus pagos llegan solos', a: 'pagos-me', img: '/manual/automatizaciones/pagosme', alt: 'Pagos MercadoEnvíos con el pago, el comprobante y la guía de cada venta', zoom: 'max-sm:-top-[117%]',
    antes: 'Entrabas al portal a buscar cada pago y cada comprobante.', ahora: 'El pago, el comprobante y la guía de cada venta te esperan en una lista. Tú solo confirmas.' },
  { t: 'Nadie se queda sin respuesta', a: 'preguntas',
    antes: 'Respondías de noche, o perdías la venta.', ahora: 'La IA responde con los datos de tu negocio. Tú decides cuándo está encendida.' },
  { t: 'Cada comprador recibe su guía', a: 'reportador', img: '/manual/automatizaciones/reportador', alt: 'Reportador con las guías listas para enviar a cada comprador', zoom: 'max-sm:-top-[73%]',
    antes: 'Copiabas y pegabas los números de guía, uno por uno.', ahora: 'Se le escribe a cada comprador por MercadoLibre, aunque cierres la pantalla.' },
]
const CHAT = [
  { h: '11:42 p. m.', p: '¿Sirve para carro y moto?', r: 'Sí, sirve para los dos. Trae el soporte para manubrio y el de rejilla.' },
  { h: '11:58 p. m.', p: '¿Cuánto tarda en llegar a Mérida?', r: 'Despachamos mañana. Por ZOOM o TEALCA suele llegar en 2 a 3 días hábiles.' },
]
const TAMBIEN = [
  { t: 'Mensajes y calificaciones', d: 'De todas tus cuentas, en una sola bandeja', i: I.enviar, a: 'mensajes' },
  { t: 'Inventario', d: 'Tu stock y la ganancia real de cada venta', i: I.caja, a: 'inventario' },
  { t: 'Alertas de stock', d: 'Aviso por Telegram antes de agotarte', i: I.rayo, a: 'stock' },
]
const PASOS = [
  { t: 'Crea tu cuenta', d: 'Con tu correo. Sin tarjeta.' },
  { t: 'Conecta MercadoLibre', d: 'Con el permiso oficial de MercadoLibre, sin darnos tu clave. Ahí aparecen tus ventas y preguntas.' },
  { t: 'Pruébalo 15 días', d: `Con tus propias ventas y ${CREDITOS_PRUEBA} créditos de IA.` },
]

export default async function InicioPage() {
  await connection()
  // 10-11: Despegue ya no va por grupos (cada uno empieza cuando quiere); las cifras del Radar, en vivo.
  const [radar, cifras] = await Promise.all([cifrasRadar(), cifrasPublicas()])
  const radarMes = precioRadarMes(currentDate('America/Caracas'))
  // 12-11 (el dueño): «vendedores» (22-12: sin «activos», no todos lo están) = todas las cuentas registradas (las usen o no), sin la de la plataforma.
  const vendedores = await dbGlobal().query(`SELECT count(*)::int AS n FROM organizaciones WHERE estado <> 'propietario' AND NOT interna`)
    .then(r => r.rows[0]?.n as number).catch(() => null)
  const anio = new Date().getFullYear()

  return (
    <div className="min-h-screen bg-neutral-50">
      <style>{'html { scroll-behavior: smooth; }'}</style>
      <JsonLd data={ldOrganizacion()} />

      {/* ── Barra ── */}
      <header className="absolute inset-x-0 top-0 z-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <span className="whitespace-nowrap text-sm font-semibold tracking-tight text-white">El Comerciante <span className="text-lime-400">Digital</span></span>
          <span className="flex items-center gap-3 sm:gap-4">
            <a href="/como-funciona" className="hidden whitespace-nowrap py-1.5 text-sm font-medium min-[440px]:inline text-neutral-300 transition hover:text-white">Cómo funciona</a>
            <a href={PRECIOS} className="py-1.5 text-sm font-medium text-neutral-300 transition hover:text-white">Precios</a>
            <a href={LOGIN} className="rounded-lg border border-white/20 px-3.5 py-1.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5">Entrar</a>
          </span>
        </div>
      </header>

      {/* ── Portada ── */}
      <section className="relative overflow-hidden bg-neutral-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-lime-400/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-[14rem] w-[14rem] rounded-full bg-lime-400/10 blur-2xl" />
        <div className="relative mx-auto max-w-6xl px-5 pb-10 pt-24 sm:px-8 sm:pb-14 sm:pt-28">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_25rem] lg:items-center lg:gap-14">
            <div>
              <p className="text-sm font-medium text-lime-400">Para vendedores de MercadoLibre Venezuela</p>
              <h1 className="mt-3 max-w-3xl text-[2.35rem] font-semibold leading-[1.08] tracking-tight [text-wrap:balance] sm:text-6xl">
                Vende más en MercadoLibre. <span className="text-lime-400">Lo repetitivo lo hacemos nosotros.</span>
              </h1>
              <p className="mt-5 max-w-xl leading-relaxed text-neutral-300 lg:text-lg">
                La IA responde a tus compradores, los pagos de MercadoEnvíos llegan listos para verificar y cada quien recibe su guía.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                <a href={registro('portada')} data-cta className="inline-flex min-h-13 w-full items-center justify-center rounded-xl bg-lime-400 px-7 py-3.5 text-base font-semibold text-neutral-950 shadow-[0_8px_30px_-8px_rgba(163,230,53,0.6)] transition hover:bg-lime-300 sm:w-auto">
                  {CTA}
                </a>
                <a href="/como-funciona" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-white underline-offset-4 hover:underline">
                  Ver cómo funciona <span aria-hidden="true">→</span>
                </a>
              </div>
              <p className="mt-3 text-sm text-neutral-400">
                Sin tarjeta.{vendedores ? <> Ya se registraron <b className="font-semibold text-white">{vendedores.toLocaleString('de-DE')} vendedores</b>.</> : null}
              </p>
            </div>
            <DemoPortada />
          </div>

          {/* Cifras reales de la base (mig. 236): suben solas. Sin lectura, el bloque no sale. */}
          {cifras.length > 0 && (
            <ul className="mt-8 grid gap-y-4 border-t border-white/10 pt-6 sm:mt-12 sm:grid-cols-3 sm:pt-8 sm:gap-x-8">
              {cifras.map(c => (
                <li key={c.texto}>
                  <p className="flex flex-wrap items-baseline gap-x-3">
                    <span className="text-3xl font-semibold tracking-tight text-white sm:text-4xl"><Contador desde={c.total - c.semana} hasta={c.total} /></span>
                    {c.semana > 0 && <span className="text-sm font-medium tabular-nums text-lime-400">+{c.semana.toLocaleString('de-DE')} en 7 días</span>}
                  </p>
                  <p className="text-sm text-neutral-400 sm:mt-1">{c.texto}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-14 px-5 py-12 sm:space-y-24 sm:px-8 sm:py-20">
        {/* ── Antes y ahora ── */}
        <section>
          <h2 className="max-w-2xl text-3xl font-semibold tracking-tight text-neutral-900 [text-wrap:balance] sm:text-4xl">Lo que te quitaba el día, ahora se hace solo.</h2>
          <div className="mt-8 space-y-12 sm:mt-12 sm:space-y-16">
            {CAMBIOS.map((c, i) => (
              <div key={c.t} className="grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:gap-12">
                <div className={i % 2 ? 'lg:order-last' : ''}>
                  <h3 className="text-2xl font-semibold tracking-tight text-neutral-900">{c.t}</h3>
                  <p className="mt-3 leading-relaxed text-neutral-500"><b className="font-semibold text-neutral-600">Antes:</b> {c.antes}</p>
                  <p className="mt-2 leading-relaxed text-neutral-900"><b className="font-semibold text-lime-700">Ahora:</b> {c.ahora}</p>
                  <a href={`/como-funciona#${c.a}`} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-lime-700 hover:text-lime-800">Ver cómo funciona <span aria-hidden="true">→</span></a>
                </div>
                {c.img ? (
                  <picture className="relative block overflow-hidden rounded-2xl max-sm:aspect-[4/3] border border-neutral-200 bg-white shadow-lg shadow-neutral-900/5">
                    <source srcSet={`${c.img}.webp`} type="image/webp" />

                    <img src={`${c.img}.png`} alt={c.alt} width={1360} height={860} loading="lazy" decoding="async" className={`block h-auto w-full max-sm:absolute max-sm:-left-[12%] max-sm:w-[283%] max-sm:max-w-none ${c.zoom ?? ''}`} />
                  </picture>
                ) : (
                  <div className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-lg shadow-neutral-900/5 sm:p-8">
                    {CHAT.map((m, k) => (
                      <div key={m.h} className={`${k ? 'hidden sm:block ' : ''}space-y-2 text-sm sm:text-base`}>
                        <p className="text-xs tabular-nums text-neutral-500">{m.h}</p>
                        <p className="w-fit max-w-[85%] rounded-2xl rounded-tl-sm bg-neutral-100 px-4 py-2.5 text-neutral-900">{m.p}</p>
                        <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-lime-200 px-4 py-2.5 text-neutral-950">{m.r}</p>
                      </div>
                    ))}
                    <p className="text-right text-xs text-neutral-500">Conversación de ejemplo, respondida por la IA</p>
                  </div>
                )}
              </div>
            ))}
          </div>
          <ul className="mt-12 grid divide-y divide-neutral-200 border-y border-neutral-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {TAMBIEN.map(x => (
              <li key={x.t}>
                <a href={`/como-funciona#${x.a}`} className="flex h-full items-start gap-3 py-5 transition hover:bg-white sm:px-5">
                  <Icono d={x.i} className="mt-0.5 h-5 w-5 shrink-0 text-lime-700" />
                  <span><span className="block font-semibold text-neutral-900">{x.t}</span><span className="block text-sm text-neutral-600">{x.d}</span></span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* ── 3 pasos ── */}
        <section className="rounded-3xl bg-lime-400 p-6 text-neutral-950 sm:p-10">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Empieza en 3 pasos</h2>
          <ol className="mt-7 grid gap-6 sm:grid-cols-3 sm:gap-8">
            {PASOS.map((p, i) => (
              <li key={p.t} className="flex gap-4 sm:block">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-neutral-950 font-semibold text-lime-400">{i + 1}</span>
                <div>
                  <h3 className="text-lg font-semibold sm:mt-4">{p.t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-neutral-800">{p.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <a href={registro('pasos')} data-cta className="mt-8 inline-flex min-h-13 w-full items-center justify-center rounded-xl bg-neutral-950 px-7 py-3.5 text-base font-semibold text-white transition hover:bg-neutral-800 sm:w-auto">{CTA}</a>
        </section>

        {/* ── Planes: lo corto; el detalle, en /precios ── */}
        <section>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight text-neutral-900 sm:text-4xl">Desde ${PRECIO_DESDE} al mes</h2>
              <p className="mt-2 text-neutral-600">Precio fijo en bolívares a tasa BCV, sin porcentaje de tus ventas.</p>
            </div>
            <a href={PRECIOS} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-lime-700 hover:text-lime-800">Ver planes y precios <span aria-hidden="true">→</span></a>
          </div>
          <ul className="mt-6 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {PLANES.map(p => (
              <li key={p.id} className={`rounded-2xl border bg-white p-4 sm:p-5 ${p.destacado ? 'border-lime-500' : 'border-neutral-200'}`}>
                <h3 className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-neutral-900">{p.nombre}</span>
                  <span className="text-sm text-neutral-500">desde <b className="text-xl text-neutral-900">${ESCALONES[0].precios[p.id]}</b></span>
                </h3>
                <p className="mt-2 hidden text-sm leading-relaxed text-neutral-600 sm:block">{p.resumen}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Radar y Despegue, en corto ── */}
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="flex flex-col rounded-3xl bg-neutral-950 p-6 text-white sm:p-8">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-lime-400"><Icono d={I.radar} /> Radar de Oportunidades</h2>
            <p className="mt-3 text-2xl font-semibold tracking-tight [text-wrap:balance]">¿No sabes qué vender? Míralo con datos reales.</p>
            <ul className="mt-5 grid grid-cols-3 gap-3">
              {radar.slice(0, 3).map((x, i) => (
                <li key={x.d}><p className="text-xl font-semibold tabular-nums text-lime-400 sm:text-2xl">{x.n}</p><p className="text-xs leading-snug text-neutral-400">{['productos', 'categorías', 'búsquedas en tendencia'][i]}</p></li>
              ))}
            </ul>
            <p className="mb-6 mt-5 text-sm leading-relaxed text-neutral-300">
              Gratis con Automatizaciones o Completo. Solo el Radar: {radarMes.promo && <s className="text-neutral-500">${radarMes.lista}</s>} <b className="text-white">${radarMes.precio}/mes</b>{radarMes.promo && <> ({radarMes.promo.texto})</>}.
            </p>
            <a href={RADAR_REGISTRO} className="mt-auto inline-flex min-h-11 items-center justify-center rounded-xl border border-lime-400/60 px-5 py-2.5 text-sm font-semibold text-lime-400 transition hover:bg-lime-400/10 sm:self-start">Probar el Radar gratis</a>
          </div>
          <div className="flex flex-col rounded-3xl bg-neutral-950 p-6 text-white sm:p-8">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-lime-400"><Icono d={I.cohete} /> Programa Despegue</h2>
            <p className="mt-3 text-2xl font-semibold tracking-tight [text-wrap:balance]">De cero a MercadoLíder en {CASO_FINAL.dias} días.</p>
            <p className="mt-3 text-sm leading-relaxed text-neutral-300">Caso real: una cuenta creada desde cero, con más de {CASO_FINAL.ventas} ventas.</p>
            <p className="mb-6 mt-3 text-sm leading-relaxed text-neutral-300">
              8 semanas de sesiones 1 a 1 para empezar o reactivar tu cuenta. <span className="whitespace-nowrap"><b className="text-white">${PRECIO}</b> <s className="text-neutral-500">${PRECIO_DESPUES}</s></span>
            </p>
            <a href="/despegue" className="mt-auto inline-flex min-h-11 items-center justify-center rounded-xl border border-lime-400/60 px-5 py-2.5 text-sm font-semibold text-lime-400 transition hover:bg-lime-400/10 sm:self-start">Conocer el programa</a>
          </div>
        </section>

        {/* ── Cierre ── */}
        <section className="text-center">
          <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-neutral-900 [text-wrap:balance] sm:text-5xl">Pruébalo hoy con tus propias ventas.</h2>
          <a href={registro('cierre')} data-cta className="mt-7 inline-flex min-h-13 w-full items-center justify-center rounded-xl bg-lime-400 px-8 py-3.5 text-base font-semibold text-neutral-950 transition hover:bg-lime-300 sm:w-auto">{CTA}</a>
          <p className="mt-3 text-sm text-neutral-600">Sin tarjeta. ¿Dudas? <a href={`https://t.me/${TELEGRAM_DESPEGUE}`} target="_blank" rel="noreferrer" className="font-semibold text-lime-700 underline underline-offset-2">Escríbenos por Telegram</a></p>
        </section>

        {/* ── Contacto ── */}
        <section id="contacto" className="scroll-mt-4">
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Hablemos</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {[
              { t: 'Telegram', s: `@${TELEGRAM_DESPEGUE}`, h: `https://t.me/${TELEGRAM_DESPEGUE}`, i: I.enviar, d: 'Escríbenos directo' },
              { t: 'Comunidad de Vendedores', s: 'Grupo de Telegram', h: COMUNIDAD_TELEGRAM, i: I.grupo, d: 'Novedades y próximas etapas' },
              { t: 'Instagram', s: '@comerciantedigital.ve', h: INSTAGRAM, i: I.camara, d: 'Síguenos' },
            ].map(c => (
              <li key={c.t}>
                <a href={c.h} target="_blank" rel="noreferrer"
                  className="flex h-full items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-3.5 transition sm:p-5 hover:border-lime-400 hover:shadow-sm">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-neutral-950 text-lime-400"><Icono d={c.i} /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-neutral-900">{c.t}</span>
                    <span className="block truncate text-sm text-lime-700">{c.s}</span>
                    <span className="block text-xs text-neutral-500">{c.d}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t border-neutral-200 pb-28 pt-6 text-center lg:pb-6 text-xs text-neutral-400">
        <nav className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-neutral-500">
          <a href="/como-funciona" className="inline-block py-1.5 hover:text-neutral-800">Cómo funciona</a>
          <a href="/soluciones" className="inline-block py-1.5 hover:text-neutral-800">Soluciones</a>
          <a href="/guias" className="inline-block py-1.5 hover:text-neutral-800">Guías</a>
          <a href="/aprende" className="inline-block py-1.5 hover:text-neutral-800">Aprende</a>
          <a href="/comunidad" className="inline-block py-1.5 hover:text-neutral-800">Comunidad</a>
          <a href="/tasa" className="inline-block py-1.5 hover:text-neutral-800">Tasa BCV</a>
          <a href="/precios" className="inline-block py-1.5 hover:text-neutral-800">Precios</a>
          <a href="/despegue" className="inline-block py-1.5 hover:text-neutral-800">Programa Despegue</a>
        </nav>
        © {anio} El Comerciante Digital · <a href={LOGIN} className="inline-block py-1.5 hover:text-neutral-700">Entrar</a>
        {' · '}<a href="https://app.elcomerciantedigital.com/terminos" className="inline-block py-1.5 hover:text-neutral-700">Términos</a>
        {' · '}<a href="https://app.elcomerciantedigital.com/privacidad" className="inline-block py-1.5 hover:text-neutral-700">Privacidad</a>
        <LineaTitular />
      </footer>
      <BotonFijo href={registro('fijo')} texto={CTA} />
    </div>
  )
}
