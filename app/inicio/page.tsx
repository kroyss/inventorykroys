import { LineaTitular } from '@/components/legal/PaginaLegal'
import { connection } from 'next/server'
import { COMUNIDAD_TELEGRAM, cifrasRadar, TELEGRAM_DESPEGUE, PRECIO, PRECIO_DESPUES, CASO_FINAL } from '@/lib/despegue'
import { CREDITOS_PRUEBA, CUOTAS_IA, ESCALONES, PLANES, PRECIO_DESDE, RADAR_PRO, precioRadarMes } from '@/lib/planes'
import { currentDate } from '@/lib/tz'
import { dbGlobal } from '@/lib/db'
import { metaPublica, JsonLd, ldOrganizacion } from '@/lib/seo'
import { ETIQUETA_INVENTARIO, TITULOS_MODO_COMPLETO } from '@/lib/modoCompleto'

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
// Sin correo: el contacto es por Telegram e Instagram (decisión del dueño). Precios (27-10): cuadro corto → /precios.

const INSTAGRAM = 'https://www.instagram.com/comerciantedigital.ve/'
const LOGIN = 'https://app.elcomerciantedigital.com/login'
const REGISTRO = 'https://app.elcomerciantedigital.com/registro'   // prueba gratis de 15 días (26-10)
const PRECIOS = '/precios'     // planes (27-10; lib/planes.ts). 02-12: se sirve en la raíz (posicionamiento web, docs/SEO.md)

// Íconos de trazo (24×24).
const I = {
  rayo: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  pago: 'M3 7h18v10H3zM3 10h18M7 15h3',
  caja: 'M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8',
  radar: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0-1 6-6',
  enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  cohete: 'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09zM12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
  check: 'M20 6 9 17l-5-5',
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

// 15-11 (el dueño): textos al día (la IA ya responde sola, rentabilidad en vez de margen) y lo que faltaba; máximo 6
// puntos por tarjeta. `etiqueta`: el aviso de la tarjeta (Inventario en Completo, abierto desde el 21-11).
// 02-12: `a` = su sección en /como-funciona («Ver cómo funciona →» en la tarjeta).
const HACEMOS: { t: string; i: string; d: string; x: string[]; etiqueta?: string; a: string }[] = [
  { t: 'Automatizaciones', i: I.rayo, a: 'preguntas', d: 'Lo que te quita el día, resuelto en un solo lugar para todas tus cuentas y tu equipo.',
    x: ['La IA responde tus preguntas sola, con los datos de tu negocio', 'Mensajes de tus ventas y seguimiento de cada cliente',
        'Calificaciones en lote, pedidos de cambio y alertas de contradictorias', 'Guías del día con el detalle del producto y manifiesto',
        'Reportador: cada comprador recibe su guía en segundos', 'Avisos de stock y de todo por Telegram'] },
  { t: 'Pagos MercadoEnvíos', i: I.pago, a: 'pagos-me', etiqueta: 'Nuevo', d: 'Los pagos y las guías del portal llegan solos, listos para verificar.',
    x: ['Pagos y comprobantes traídos solos', 'Comprobación con tu estado de cuenta del banco', 'Las guías pasan directo a despachos'] },
  { t: 'Inventario', i: I.caja, a: 'inventario', etiqueta: ETIQUETA_INVENTARIO, d: 'Tu stock, tus ventas y tus ganancias al día, sin cuaderno ni Excel.',
    x: [...TITULOS_MODO_COMPLETO] },   // 05-12: la lista única del Modo Completo (lib/modoCompleto.ts)
  { t: 'Radar de Oportunidades', i: I.radar, a: 'radar', d: 'Qué se vende en MercadoLibre Venezuela, a qué precio real y qué está creciendo.',
    x: ['Lo más vendido, categoría por categoría', 'Tendencias validadas con Google Trends', 'Competencia y señales de demanda'] },
]

export default async function InicioPage() {
  await connection()
  // 10-11: Despegue ya no va por grupos (cada uno empieza cuando quiere); las cifras del Radar, en vivo.
  const RADAR_CIFRAS = await cifrasRadar()
  const productosRadar = RADAR_CIFRAS[0]?.n ?? '+45.000'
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
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-[24rem] w-[24rem] rounded-full border border-lime-400/20" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-[14rem] w-[14rem] rounded-full bg-lime-400/10 blur-2xl" />
        {/* 18-11 (el dueño): en pantallas anchas, dos columnas (texto + tarjeta de lo que hay) para usar todo el ancho. */}
        <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-24 sm:px-8 sm:pb-20 sm:pt-28 lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] lg:items-center lg:gap-12">
          <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">MercadoLibre Venezuela</p>
          <h1 className="mt-3 max-w-3xl text-[2.1rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Automatizamos lo que <span className="text-lime-400">te quita el día</span> en MercadoLibre.
          </h1>
          <p className="mt-5 max-w-2xl leading-relaxed text-neutral-400 lg:text-lg">
            Preguntas, mensajes, pagos, guías y reportes en segundos, para todas tus cuentas. Lo construimos para nuestras
            propias cuentas y hoy lo usan otros vendedores.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href={REGISTRO} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 shadow-[0_8px_30px_-8px_rgba(163,230,53,0.6)] transition hover:bg-lime-300">
              <Icono d={I.rayo} className="h-4 w-4" /> Prueba 15 días gratis
            </a>
            <a href="/despegue" className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">
              <Icono d={I.cohete} className="h-4 w-4" /> Programa Despegue
            </a>
            {/* 18-11 (el dueño: «rebundan opciones»): 2 botones; el Radar está en la tarjeta de la derecha. En el teléfono
                (sin tarjeta) sí sale aquí, para que no desaparezca. */}
            <a href="https://radar.elcomerciantedigital.com/registro"
              className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10 lg:hidden">
              <Icono d={I.radar} className="h-4 w-4" /> Prueba el Radar gratis
            </a>
          </div>
          <a href={`https://t.me/${TELEGRAM_DESPEGUE}`} target="_blank" rel="noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 text-sm text-neutral-400 transition hover:text-lime-400">
            <Icono d={I.enviar} className="h-4 w-4" /> ¿Dudas? <span className="font-medium text-lime-400 underline-offset-2 hover:underline">Escríbenos por Telegram</span>
          </a>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-neutral-400">
            <li className="flex items-center gap-2"><Icono d={I.grupo} className="h-4 w-4 text-lime-400" /><b className="text-white">+{vendedores ? vendedores.toLocaleString('de-DE') : 10}</b> vendedores</li>
            <li className="flex items-center gap-2"><Icono d={I.radar} className="h-4 w-4 text-lime-400" /><b className="text-white">{productosRadar}</b> productos en el Radar</li>
            <li className="flex items-center gap-2"><Icono d={I.check} className="h-4 w-4 text-lime-400" />Lo usamos en nuestras cuentas cada día</li>
          </ul>
          </div>
          {/* Tarjeta de la derecha (solo pantallas anchas): lo que hay, cada uno con su entrada. */}
          <div className="relative mt-10 hidden rounded-3xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm lg:mt-0 lg:block">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">Todo en un solo lugar</p>
            <ul className="mt-4 space-y-2.5">
              {/* 18-11 (el dueño): sin Pagos MercadoEnvíos; Inventario antes que el Radar. Etiqueta debajo, texto completo. */}
              {[
                { t: 'Automatizaciones', d: 'Preguntas, mensajes, guías y avisos de todas tus cuentas', i: I.rayo, href: REGISTRO, cta: '15 días gratis' },
                { t: 'Inventario', d: 'Stock, ventas y rentabilidad real al día', i: I.caja, href: PRECIOS, cta: 'Plan Completo' },
                { t: 'Radar de Oportunidades', d: 'Qué se vende en MercadoLibre y a qué precio real', i: I.radar, href: 'https://radar.elcomerciantedigital.com/registro', cta: '¡Pruébalo gratis!' },
              ].map(x => (
                <li key={x.t}>
                  <a href={x.href} className="group flex items-start gap-3 rounded-2xl border border-white/5 bg-neutral-900/60 px-3.5 py-3 transition hover:border-lime-400/40 hover:bg-neutral-900">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-lime-400/10 text-lime-400"><Icono d={x.i} className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-white">{x.t}</span>
                      <span className="block text-xs leading-snug text-neutral-400">{x.d}</span>
                      <span className="mt-1.5 inline-block rounded-full bg-lime-400/10 px-2 py-0.5 text-[11px] font-semibold text-lime-400 group-hover:bg-lime-400/20">{x.cta} →</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-12 px-5 py-10 sm:space-y-14 sm:px-8 sm:py-14">
        {/* ── Lo que hacemos ── */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Lo que hacemos</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Todo lo que haces cada día, en segundos.</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
            {HACEMOS.map(h => (
              <li key={h.t} className="rounded-2xl border border-neutral-200 bg-white p-5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime-100 text-lime-800"><Icono d={h.i} /></span>
                  <p className="font-semibold text-neutral-900">{h.t}</p>
                  {h.etiqueta && <span className="rounded-full bg-lime-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-neutral-950">{h.etiqueta}</span>}
                </div>
                <p className="mt-3 text-sm leading-relaxed text-neutral-500">{h.d}</p>
                <ul className="mt-3 space-y-1.5">
                  {h.x.map(x => (
                    <li key={x} className="flex gap-2 text-sm text-neutral-700">
                      <Icono d={I.check} className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />{x}
                    </li>
                  ))}
                </ul>
                <a href={`/como-funciona#${h.a}`} className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-lime-700 hover:text-lime-800">
                  Ver cómo funciona <span aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Planes (27-10): lo corto; el detalle y la tabla por ventas, en /precios ── */}
        <section className="rounded-3xl border border-neutral-200 bg-white p-6 sm:p-9">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Planes</p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Desde ${PRECIO_DESDE} al mes.</h2>
              <p className="mt-1 text-sm text-neutral-500">Precio fijo en bolívares a tasa BCV, sin porcentaje de tus ventas.</p>
              <p className="mt-1 text-sm text-neutral-500">Prueba gratis con {CREDITOS_PRUEBA} créditos de IA; tu plan trae más cada mes.</p>
            </div>
            <a href={PRECIOS} className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:bg-neutral-800">
              Ver planes y precios <span aria-hidden="true">→</span>
            </a>
          </div>
          <ul className="mt-6 grid gap-3 sm:grid-cols-3">
            {PLANES.map(p => (
              <li key={p.id} className={`rounded-2xl border p-4 ${p.destacado ? 'border-lime-400 bg-lime-50' : 'border-neutral-200'}`}>
                <p className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-neutral-900">{p.nombre}</span>
                  <span className="text-sm text-neutral-500">desde <b className="text-neutral-900">${ESCALONES[0].precios[p.id]}</b></span>
                </p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-500">{p.resumen}</p>
                <p className="mt-2 text-sm font-medium text-neutral-700">Desde {CUOTAS_IA[p.id][0].toLocaleString('de-DE')} créditos de IA al mes</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ── Destacado: Programa Despegue (15-11: después de lo que hace el sistema y los planes) ── */}
        <section className="relative overflow-hidden rounded-3xl border border-lime-400/50 bg-neutral-950 p-6 text-white shadow-[0_0_70px_-25px_rgba(163,230,53,0.55)] sm:p-9">
          <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border border-lime-400/20" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 rounded-full bg-lime-400/10 blur-2xl" />
          <div className="relative grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-center">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-950">
                <Icono d={I.cohete} className="h-3.5 w-3.5" /> Empiezas cuando quieras
              </p>
              <h2 className="mt-4 text-2xl font-semibold tracking-tight sm:text-3xl">Programa Despegue</h2>
              <p className="mt-2 leading-relaxed text-neutral-400">
                8 semanas acompañado para <b className="text-white">empezar desde cero o reactivar tu cuenta</b>: sesiones 1 a 1 y
                contacto directo por Telegram. <b className="text-lime-400">Bono: Domingo de Radar.</b>
              </p>
              {/* 16-11 (el dueño): el caso real terminado. */}
              <p className="mt-2 text-sm leading-relaxed text-neutral-300">
                <b className="text-white">Caso real:</b> una cuenta desde cero, a <b className="text-lime-400">MercadoLíder en {CASO_FINAL.dias} días</b>, con
                más de {CASO_FINAL.ventas} ventas.
              </p>
              <a href="/despegue" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">
                Conocer el programa <span aria-hidden="true">→</span>
              </a>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-sm">
              <p className="flex items-baseline gap-3"><span className="text-4xl font-semibold tracking-tight">${PRECIO}</span>
                <span className="text-neutral-500 line-through">${PRECIO_DESPUES}</span><span className="text-xs text-lime-400">promoción</span></p>
              <p className="mt-2 text-neutral-300">8 semanas de acompañamiento · <b className="text-white">empiezas cuando quieras</b></p>
            </div>
          </div>
        </section>

        {/* ── El Radar en números ── */}
        <section className="rounded-3xl bg-neutral-950 p-6 text-white sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">Radar de Oportunidades</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">El mercado completo, con datos reales.</h2>
          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            {RADAR_CIFRAS.map(x => (
              <li key={x.d}>
                <p className="text-2xl font-semibold tracking-tight text-lime-400 sm:text-3xl">{x.n}</p>
                <p className="mt-0.5 text-xs leading-snug text-neutral-400">{x.d}</p>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs text-neutral-500">Datos actualizados cada mes.</p>
          {/* 12-11 (el dueño): la acotación de precios del Radar, con su página propia. */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
            <p className="text-sm text-neutral-300">
              <b className="text-white">Gratis</b> con Automatizaciones o Completo · Radar PRO todos los días <b className="text-white">+${RADAR_PRO.precio}/mes</b> ·
              Solo el Radar {radarMes.promo && <s className="text-neutral-500">${radarMes.lista}</s>} <b className="text-lime-400">${radarMes.precio}/mes</b>{radarMes.promo && <span className="text-lime-300"> ({radarMes.promo.texto})</span>}
            </p>
            <span className="flex flex-wrap items-center gap-3">
              {/* 18-11 (el dueño): las cuentas nuevas prueban el Radar gratis (Radar mig 036), sin decir cuántas búsquedas. */}
              <a href="https://radar.elcomerciantedigital.com/registro" className="inline-flex items-center gap-1.5 rounded-xl bg-lime-400 px-4 py-2 text-sm font-semibold text-neutral-950 hover:bg-lime-300">
                ¡Pruébalo gratis! Busca tus primeros productos <span aria-hidden="true">→</span>
              </a>
              <a href="https://radar.elcomerciantedigital.com/precios" className="inline-flex items-center gap-1.5 text-sm font-semibold text-lime-400 hover:text-lime-300">
                Precios del Radar <span aria-hidden="true">→</span>
              </a>
            </span>
          </div>
        </section>

        {/* ── Trayectoria ── */}
        <section>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Trayectoria</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Paso a paso, con vendedores reales.</h2>
          <ol className="mt-5 grid gap-3 sm:grid-cols-3 sm:gap-4">
            <li className="rounded-2xl border border-neutral-200 bg-white p-5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-700"><Icono d={I.check} className="h-4 w-4" /> Concluido</p>
              <p className="mt-2 font-semibold text-neutral-900">Programa Fundadores</p>
              <p className="mt-1 text-sm leading-relaxed text-neutral-500">Los primeros vendedores que usaron el sistema con nosotros y nos ayudaron a mejorarlo.</p>
            </li>
            <li className="rounded-2xl border border-lime-300 bg-lime-50 p-5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-800">
                <span className="relative flex h-2 w-2" aria-hidden="true"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-500 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-lime-500" /></span>
                En curso
              </p>
              <p className="mt-2 font-semibold text-neutral-900">Programa Despegue</p>
              <p className="mt-1 text-sm leading-relaxed text-neutral-600">8 semanas para empezar o reactivar tu cuenta, con el Radar cada domingo.</p>
            </li>
            <li className="rounded-2xl border border-lime-300 bg-lime-50 p-5">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-lime-800">
                <span className="relative flex h-2 w-2" aria-hidden="true"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-lime-500 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-lime-500" /></span>
                Abierto
              </p>
              <p className="mt-2 font-semibold text-neutral-900">Prueba gratis de 15 días</p>
              <p className="mt-1 text-sm leading-relaxed text-neutral-600">Crea tu cuenta, conecta MercadoLibre y prueba todo con tus propias ventas.</p>
              <a href={REGISTRO} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-lime-800 underline underline-offset-2">Empezar <span aria-hidden="true">→</span></a>
            </li>
          </ol>
        </section>

        {/* ── Contacto ── */}
        <section id="contacto" className="scroll-mt-4">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Contacto</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Hablemos.</h2>
          <ul className="mt-5 grid gap-3 sm:grid-cols-3 sm:gap-4">
            {[
              { t: 'Telegram', s: `@${TELEGRAM_DESPEGUE}`, h: `https://t.me/${TELEGRAM_DESPEGUE}`, i: I.enviar, d: 'Escríbenos directo' },
              { t: 'Comunidad de Vendedores', s: 'Grupo de Telegram', h: COMUNIDAD_TELEGRAM, i: I.grupo, d: 'Novedades y próximas etapas' },
              { t: 'Instagram', s: '@comerciantedigital.ve', h: INSTAGRAM, i: I.camara, d: 'Síguenos' },
            ].map(c => (
              <li key={c.t}>
                <a href={c.h} target="_blank" rel="noreferrer"
                  className="flex h-full items-center gap-4 rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400 hover:shadow-sm">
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

      <footer className="border-t border-neutral-200 py-6 text-center text-xs text-neutral-400">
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
    </div>
  )
}
