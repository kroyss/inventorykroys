import { LineaTitular } from '@/components/legal/PaginaLegal'
import { CREDITOS_PRUEBA, CUENTAS_INCLUIDAS } from '@/lib/planes'
import { metaPublica, JsonLd, ldMigas, ldPreguntas, APP, TELEGRAM, REDES } from '@/lib/seo'
import { ETIQUETA_INVENTARIO, INVENTARIO_BASICO, TITULOS_MODO_COMPLETO } from '@/lib/modoCompleto'

// «Cómo funciona» (02-12-2026, posicionamiento web; pedido del dueño: UNA sola página que explique el sistema, en vez
// de una por servicio). Mismo estilo que /inicio y /precios. Textos sacados del manual (docs/ayuda/sistema.md) y de
// lib/planes.ts: nada que el sistema no haga. Capturas = las del manual (cuenta Demo, public/manual/).
// Sin login (proxy.ts: "como-funciona$"); en la raíz la deja pasar nginx (snippets/ecd_seo.conf).
// La portada y precios enlazan a cada sección por su id (#preguntas, #pagos-me, #inventario, #radar…).

export const metadata = metaPublica({
  titulo: 'Cómo funciona: respuestas automáticas con IA, guías y pagos de MercadoEnvíos',
  descripcion: 'Así funciona El Comerciante Digital para vender en MercadoLibre Venezuela: preguntas y mensajes con IA, calificaciones, guías ZOOM y TEALCA, pagos de MercadoEnvíos, stock e inventario.',
  ruta: '/como-funciona',
})

const REGISTRO = `${APP}/registro`
const LOGIN = `${APP}/login`
const RADAR_REGISTRO = 'https://radar.elcomerciantedigital.com/registro'

const I = {
  rayo: 'M13 2 3 14h9l-1 8 10-12h-9l1-8z',
  pregunta: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01',
  mensaje: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  estrella: 'm12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  etiqueta: 'M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8zM7 7h.01',
  enviar: 'M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z',
  pago: 'M3 7h18v10H3zM3 10h18M7 15h3',
  campana: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
  caja: 'M21 8 12 3 3 8v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8',
  radar: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm0-1 6-6',
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
  escudo: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
}
function Icono({ d, className = 'h-5 w-5' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

interface Modulo { id: string; t: string; i: string; plan: string; d: string; x: string[]; img?: string; nota?: string }

const MODULOS: Modulo[] = [
  { id: 'preguntas', t: 'Preguntas con IA', i: I.pregunta, plan: 'Desde Esencial · responde sola en Automatizaciones',
    d: 'Todas las preguntas sin responder de todas tus cuentas, en una sola lista.',
    x: [
      'Respuestas rápidas con datos que se llenan solos: producto, precio y precio en bolívares a la tasa BCV del día',
      'Proponer con IA: lee la publicación y tus políticas y te propone la respuesta',
      'Antes de mostrarla, una segunda revisión busca cada dato en la publicación; si algo no está escrito, te avisa qué revisar',
      'Respuestas automáticas: la IA responde sola lo que sabe y te deja a ti lo dudoso (la prendes tú; usa créditos de IA)',
    ],
    img: '/manual/automatizaciones/preguntas.png' },
  { id: 'mensajes', t: 'Mensajes', i: I.mensaje, plan: 'Desde Esencial · con IA en Automatizaciones',
    d: 'Los mensajes de tus ventas, de todas tus cuentas, para que ninguno quede sin respuesta.',
    x: [
      'En cada conversación ves los productos, el total de la venta y si su guía ya salió',
      'Respuestas rápidas guardadas y, desde Automatizaciones, respuestas con IA',
      'Mensaje al comprador nuevo y recordatorio de pago, si los prendes',
    ],
    img: '/manual/automatizaciones/mensajes.png' },
  { id: 'calificaciones', t: 'Calificaciones', i: I.estrella, plan: 'Desde Esencial',
    d: 'Tus ventas sin calificar, cruzadas con el sistema para saber cuáles se concretaron.',
    x: [
      'Concretada, no concretada o «revisar»: el sistema lo sabe por tus guías y tus ventas',
      'Calificas en lote, sin abrir venta por venta',
      'Tu reputación a la vista',
    ],
    img: '/manual/automatizaciones/calificaciones.png' },
  { id: 'despachos', t: 'Guías ZOOM y TEALCA', i: I.etiqueta, plan: 'Desde Esencial · Venezuela',
    d: 'Imprime las etiquetas de MercadoEnvíos con lo que va en cada paquete y arma el manifiesto del día.',
    x: [
      '4 etiquetas por hoja A4 o una por etiqueta en impresora térmica (10 × 15 cm)',
      'Cada etiqueta con los productos, la cantidad y la nota del paquete; si van 2 o más unidades, la cantidad sale bien grande para no equivocarte',
      'El manifiesto al cerrar la jornada',
    ],
    img: '/manual/automatizaciones/despachos.png' },
  { id: 'reportador', t: 'Reporte de guías', i: I.enviar, plan: 'Desde Esencial · Venezuela',
    d: 'Le escribe a cada comprador su número de guía por MercadoLibre, después de cerrar la jornada.',
    x: [
      'Tú revisas el mensaje una vez y el sistema lo manda a cada comprador',
      'Antes de cada envío revisa la conversación para no repetirle la guía a nadie',
    ],
    img: '/manual/automatizaciones/reportador.png' },
  { id: 'pagos-me', t: 'Pagos MercadoEnvíos', i: I.pago, plan: 'Desde Automatizaciones · Venezuela',
    d: 'Los pagos de MercadoEnvíos llegan solos, con su comprobante, y las guías también.',
    x: [
      'Pagos y comprobantes traídos solos desde el portal de MercadoEnvíos',
      'Los verificas de corrido, uno tras otro',
      'Comprobación con el estado de cuenta de tu banco',
      'Las guías pasan directo a Despachos',
    ],
    img: '/manual/automatizaciones/pagosme.png' },
  { id: 'stock', t: 'Stock y avisos por Telegram', i: I.campana, plan: 'Desde Esencial',
    d: 'Lo que vendiste y se agotó o está por agotarse en MercadoLibre, y avisos de lo que MercadoLibre no te avisa.',
    x: [
      'Agotadas y por agotarse, por variante; cambias el stock en MercadoLibre desde ahí',
      'Reactivas publicaciones pausadas en lote',
      'Avisos en tu Telegram: pregunta sin responder, cuenta desconectada y más; cada persona del equipo elige los suyos',
    ],
    img: '/manual/automatizaciones/stock.png' },
  { id: 'inventario', t: 'Inventario', i: I.caja, plan: ETIQUETA_INVENTARIO,
    d: 'Tu stock, tus ventas y tus ganancias al día, sin cuaderno ni Excel.',
    x: [...TITULOS_MODO_COMPLETO],   // 05-12: la lista única del Modo Completo (lib/modoCompleto.ts)
    nota: `Con Automatizaciones ya tienes el Inventario Básico: ${INVENTARIO_BASICO.split(': ')[1]}. Lo de arriba es el Completo.`,
    img: '/manual/inventario/inventario.png' },
  { id: 'radar', t: 'Radar de Oportunidades', i: I.radar, plan: 'Gratis en Automatizaciones y Completo · o aparte',
    d: 'Qué se vende en MercadoLibre Venezuela, a qué precio real y qué está creciendo.',
    x: ['Lo más vendido, categoría por categoría', 'Tendencias validadas con Google Trends', 'Competencia y señales de demanda'],
    nota: 'El Radar es una aplicación aparte, con su propia prueba gratis.' },
]

const PASOS = [
  { t: 'Crea tu cuenta', d: `Prueba gratis de 15 días, con ${CREDITOS_PRUEBA} créditos de IA.` },
  { t: 'Conecta tu cuenta de MercadoLibre', d: 'Es lo único necesario: así llegan tus preguntas, mensajes y ventas.' },
  { t: 'Ajusta lo tuyo', d: 'Si quieres: completa los datos de tu negocio para la IA, prende las respuestas automáticas y los avisos por Telegram.' },
]

const NO_HACE = [
  'No publica ni cambia precios solo. Cambia stock o reactiva cuando tú lo pides.',
  'No crea publicaciones nuevas.',
  'No bloquea compradores: MercadoLibre no lo permite desde otros sistemas.',
  'No cambia el título de una publicación con ventas: MercadoLibre no lo permite.',
]

const PREGUNTAS = [
  { p: '¿La IA responde sola?', r: 'Solo si tú la prendes. Sin eso, la IA te propone la respuesta y tú decides si la mandas. Encendida, responde sola lo que sabe con los datos de tu negocio y te deja lo dudoso.' },
  { p: '¿Sirve para varias cuentas de MercadoLibre?', r: `Sí: preguntas, mensajes, guías y calificaciones de todas tus cuentas en un solo lugar. Los planes incluyen ${CUENTAS_INCLUIDAS} cuentas.` },
  { p: '¿Qué incluye la prueba gratis?', r: `15 días con preguntas, mensajes, calificaciones, guías y Pagos MercadoEnvíos, con tus propias ventas, y ${CREDITOS_PRUEBA} créditos de IA.` },
  { p: '¿Mi equipo puede usarlo?', r: 'Sí. Cada persona entra con su usuario y ve solo lo que le permites.' },
]

export default function ComoFuncionaPage() {
  const anio = new Date().getFullYear()
  return (
    <div className="min-h-screen bg-neutral-50">
      <style>{'html { scroll-behavior: smooth; }'}</style>
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Cómo funciona', ruta: '/como-funciona' }])} />
      <JsonLd data={ldPreguntas(PREGUNTAS)} />

      {/* ── Barra (igual que /inicio) ── */}
      <header className="absolute inset-x-0 top-0 z-10">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <a href="https://elcomerciantedigital.com/" className="whitespace-nowrap py-1.5 text-sm font-semibold tracking-tight text-white">El Comerciante <span className="text-lime-400">Digital</span></a>
          <span className="flex items-center gap-4">
            <a href="/precios" className="py-1.5 text-sm font-medium text-neutral-300 transition hover:text-white">Precios</a>
            <a href={LOGIN} className="rounded-lg border border-white/20 px-3.5 py-1.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5">Entrar</a>
          </span>
        </div>
      </header>

      {/* ── Portada ── */}
      <section className="relative overflow-hidden bg-neutral-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-lime-400/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-[24rem] w-[24rem] rounded-full border border-lime-400/20" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-[14rem] w-[14rem] rounded-full bg-lime-400/10 blur-2xl" />
        <div className="relative mx-auto max-w-6xl px-5 pb-14 pt-24 sm:px-8 sm:pb-16 sm:pt-28">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">Cómo funciona</p>
          <h1 className="mt-3 max-w-3xl text-[2.1rem] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            Todas tus cuentas de MercadoLibre, <span className="text-lime-400">en un solo lugar</span>.
          </h1>
          <p className="mt-5 max-w-2xl leading-relaxed text-neutral-400 lg:text-lg">
            Preguntas, mensajes, calificaciones, guías, pagos de MercadoEnvíos y stock. Mira cómo se ve cada parte del sistema.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href={REGISTRO} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 shadow-[0_8px_30px_-8px_rgba(163,230,53,0.6)] transition hover:bg-lime-300">
              <Icono d={I.rayo} className="h-4 w-4" /> Prueba 15 días gratis
            </a>
            <a href="/precios" className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">
              Ver planes y precios
            </a>
          </div>
          {/* Índice: salta a cada parte. */}
          <nav aria-label="Partes del sistema" className="mt-9 flex flex-wrap gap-2">
            {MODULOS.map(m => (
              <a key={m.id} href={`#${m.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-neutral-300 transition hover:border-lime-400/40 hover:text-white">
                <Icono d={m.i} className="h-3.5 w-3.5 text-lime-400" />{m.t}
              </a>
            ))}
          </nav>
        </div>
      </section>

      <main className="mx-auto max-w-6xl space-y-12 px-5 py-10 sm:space-y-14 sm:px-8 sm:py-14">
        {/* ── Nada sale sin que lo decidas ── */}
        <section className="flex gap-4 rounded-2xl border border-lime-300 bg-lime-50 p-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime-100 text-lime-800"><Icono d={I.escudo} /></span>
          <div>
            <p className="font-semibold text-neutral-900">Nada se publica solo sin que lo decidas</p>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">El sistema propone (respuestas, calificaciones, mensajes) y tú revisas, salvo en lo que tú mismo prendas como automático.</p>
          </div>
        </section>

        {/* ── Cada parte del sistema ── */}
        {MODULOS.map((m, n) => (
          <section key={m.id} id={m.id} className="scroll-mt-6">
            <div className={`grid gap-6 lg:grid-cols-2 lg:items-center lg:gap-10 ${n % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime-100 text-lime-800"><Icono d={m.i} /></span>
                  <h2 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">{m.t}</h2>
                </div>
                <p className="mt-2 inline-block rounded-full bg-neutral-900 px-2.5 py-0.5 text-[11px] font-semibold text-lime-400">{m.plan}</p>
                <p className="mt-3 leading-relaxed text-neutral-600">{m.d}</p>
                <ul className="mt-4 space-y-2">
                  {m.x.map(x => (
                    <li key={x} className="flex gap-2 text-sm leading-relaxed text-neutral-700">
                      <Icono d={I.check} className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />{x}
                    </li>
                  ))}
                </ul>
                {m.nota && <p className="mt-3 text-sm text-neutral-500">{m.nota}</p>}
              </div>
              {m.img ? (
                <figure className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
                  <div className="flex gap-1.5 border-b border-neutral-100 px-3 py-2" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><span className="h-2.5 w-2.5 rounded-full bg-neutral-200" /><span className="h-2.5 w-2.5 rounded-full bg-neutral-200" />
                  </div>
                  {/* WebP (la mitad de peso) con el PNG de respaldo para navegadores viejos. */}
                  <picture>
                    <source srcSet={m.img.replace(/\.png$/, '.webp')} type="image/webp" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.img} alt={`${m.t} en El Comerciante Digital`} width={1360} height={860} loading="lazy" decoding="async" className="block h-auto w-full" />
                  </picture>
                </figure>
              ) : (
                <div className="relative overflow-hidden rounded-3xl border border-lime-400/50 bg-neutral-950 p-6 text-white sm:p-8">
                  <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-lime-400/20" />
                  <Icono d={I.radar} className="relative h-8 w-8 text-lime-400" />
                  <p className="relative mt-4 text-lg font-semibold">Pruébalo gratis</p>
                  <p className="relative mt-1 text-sm text-neutral-400">Busca qué vender antes de comprar mercancía.</p>
                  <a href={RADAR_REGISTRO} className="relative mt-5 inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">
                    Probar el Radar <span aria-hidden="true">→</span>
                  </a>
                </div>
              )}
            </div>
          </section>
        ))}

        {/* ── Cómo empiezas ── */}
        <section className="rounded-3xl border border-neutral-200 bg-white p-6 sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lime-700">Cómo empiezas</p>
          <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">En minutos, con tus propias ventas.</h2>
          <ol className="mt-6 grid gap-3 sm:grid-cols-3">
            {PASOS.map((p, n) => (
              <li key={p.t} className="rounded-2xl border border-neutral-200 p-4">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-lime-400 text-sm font-bold text-neutral-950">{n + 1}</span>
                <p className="mt-3 font-semibold text-neutral-900">{p.t}</p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-500">{p.d}</p>
              </li>
            ))}
          </ol>
          <a href={REGISTRO} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:bg-neutral-800">
            Empezar la prueba gratis <span aria-hidden="true">→</span>
          </a>
        </section>

        {/* ── Lo que no hace + preguntas ── */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Lo que el sistema no hace</h2>
            <p className="mt-1 text-sm text-neutral-500">Para que sepas desde el principio.</p>
            <ul className="mt-4 space-y-2">
              {NO_HACE.map(x => (
                <li key={x} className="flex gap-2 text-sm leading-relaxed text-neutral-700">
                  <Icono d={I.x} className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />{x}
                </li>
              ))}
            </ul>
          </section>
          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Preguntas frecuentes</h2>
            <div className="mt-3 divide-y divide-neutral-100">
              {PREGUNTAS.map(x => (
                <details key={x.p} className="group py-3">
                  <summary className="cursor-pointer list-none text-sm font-medium text-neutral-900">
                    <span className="mr-2 inline-block text-lime-600 transition group-open:rotate-90">›</span>{x.p}
                  </summary>
                  <p className="mt-2 pl-5 text-sm leading-relaxed text-neutral-600">{x.r}</p>
                </details>
              ))}
            </div>
          </section>
        </div>

        {/* ── Cierre ── */}
        <section className="relative overflow-hidden rounded-3xl border border-lime-400/50 bg-neutral-950 p-6 text-center text-white shadow-[0_0_70px_-25px_rgba(163,230,53,0.55)] sm:p-10">
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pruébalo 15 días gratis</h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-neutral-400">Con tus propias cuentas y tus propias ventas. ¿Dudas? Escríbenos por Telegram.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href={REGISTRO} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">
              <Icono d={I.rayo} className="h-4 w-4" /> Prueba 15 días gratis
            </a>
            <a href={TELEGRAM} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-lime-400/50 px-5 py-3 text-sm font-semibold text-lime-400 transition hover:border-lime-400 hover:bg-lime-400/10">
              <Icono d={I.enviar} className="h-4 w-4" /> Escríbenos
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200 py-6 text-center text-xs text-neutral-400">
        <nav className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-neutral-500">
          <a href="https://elcomerciantedigital.com/" className="inline-block py-1.5 hover:text-neutral-800">Inicio</a>
          <a href="/precios" className="inline-block py-1.5 hover:text-neutral-800">Precios</a>
          <a href="/despegue" className="inline-block py-1.5 hover:text-neutral-800">Programa Despegue</a>
          <a href="/soluciones" className="inline-block py-1.5 hover:text-neutral-800">Soluciones</a>
          <a href="/guias" className="inline-block py-1.5 hover:text-neutral-800">Guías</a>
          <a href="/aprende" className="inline-block py-1.5 hover:text-neutral-800">Aprende</a>
          <a href="/comunidad" className="inline-block py-1.5 hover:text-neutral-800">Comunidad</a>
          <a href="/tasa" className="inline-block py-1.5 hover:text-neutral-800">Tasa BCV</a>
        </nav>
        <nav aria-label="Redes" className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
          {REDES.map(r => <a key={r.h} href={r.h} target="_blank" rel="noreferrer" className="inline-block py-1.5 hover:text-neutral-700">{r.t}</a>)}
        </nav>
        © {anio} El Comerciante Digital · <a href={LOGIN} className="inline-block py-1.5 hover:text-neutral-700">Entrar</a>
        {' · '}<a href={`${APP}/terminos`} className="inline-block py-1.5 hover:text-neutral-700">Términos</a>
        {' · '}<a href={`${APP}/privacidad`} className="inline-block py-1.5 hover:text-neutral-700">Privacidad</a>
        <p className="mx-auto mt-2 max-w-xl px-5 text-[11px]">No somos parte de MercadoLibre. MercadoLibre y MercadoEnvíos son marcas de sus dueños.</p>
        <LineaTitular />
      </footer>
    </div>
  )
}
