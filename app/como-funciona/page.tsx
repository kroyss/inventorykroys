import { LineaTitular } from '@/components/legal/PaginaLegal'
import { CREDITOS_PRUEBA, CUENTAS_INCLUIDAS } from '@/lib/planes'
import { metaPublica, JsonLd, ldMigas, ldPreguntas, APP, TELEGRAM, REDES } from '@/lib/seo'
import { ETIQUETA_INVENTARIO, INVENTARIO_BASICO, TITULOS_MODO_COMPLETO } from '@/lib/modoCompleto'
import BotonFijo from '@/components/publico/BotonFijo'
import ChatEjemplo from '@/components/publico/ChatEjemplo'
import NavPartes from '@/components/publico/NavPartes'
import Recorte, { type Zona } from '@/components/publico/Recorte'

// «Cómo funciona» (02-12-2026, posicionamiento web; pedido del dueño: UNA sola página que explique el sistema, en vez
// de una por servicio). Mismo estilo que /inicio y /precios. Textos sacados del manual (docs/ayuda/sistema.md) y de
// lib/planes.ts: nada que el sistema no haga. Capturas = las del manual (cuenta Demo, public/manual/).
// Sin login (proxy.ts: "como-funciona$"); en la raíz la deja pasar nginx (snippets/ecd_seo.conf).
// 22-12 (el dueño: «mejora sustancial»): contado como el recorrido de UNA venta (6 momentos) y después lo del negocio;
// lo principal a la vista (`corto`) y el resto en «Ver más detalles»; índice fijo arriba; capturas recortadas (Recorte).
// La portada y precios enlazan a cada sección por su id (#preguntas, #pagos-me, #inventario, #radar…).

export const metadata = metaPublica({
  titulo: 'Cómo funciona: respuestas automáticas con IA, guías y pagos de MercadoEnvíos',
  descripcion: 'Así funciona El Comerciante Digital para vender en MercadoLibre Venezuela: preguntas y mensajes con IA, calificaciones, guías ZOOM y TEALCA, pagos de MercadoEnvíos, stock e inventario.',
  ruta: '/como-funciona',
})

const registro = (donde: 'portada' | 'pasos' | 'cierre' | 'fijo') => `${APP}/registro?utm_source=como-funciona&utm_campaign=${donde}`
const CTA = 'Probar gratis 15 días'
const LOGIN = `${APP}/login`
const RADAR_REGISTRO = 'https://radar.elcomerciantedigital.com/registro'

const I = {
  check: 'M20 6 9 17l-5-5',
  x: 'M18 6 6 18M6 6l12 12',
}
function Icono({ d, className = 'h-5 w-5' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

interface Modulo { id: string; t: string; nav: string; momento?: string; plan: string; d: string; corto: string[]; x: string[]; img?: string; m?: Zona; z?: Zona; nota?: string }

const MODULOS: Modulo[] = [
  { id: 'preguntas', t: 'Preguntas con IA', nav: 'Preguntas', momento: 'Te preguntan', plan: 'Desde Esencial · responde sola en Automatizaciones',
    d: 'Todas las preguntas sin responder de todas tus cuentas, en una sola lista.',
    corto: ['La IA propone la respuesta y revisa cada dato en tu publicación', 'Si la enciendes, responde sola lo que sabe y te deja lo dudoso'],
    x: [
      'Respuestas rápidas con datos que se llenan solos: producto, precio y precio en bolívares a la tasa BCV del día',
      'Proponer con IA: lee la publicación y tus políticas y te propone la respuesta',
      'Antes de mostrarla, una segunda revisión busca cada dato en la publicación; si algo no está escrito, te avisa qué revisar',
      'Respuestas automáticas: la IA responde sola lo que sabe y te deja a ti lo dudoso (la prendes tú; usa créditos de IA)',
    ], },
  { id: 'pagos-me', t: 'Pagos MercadoEnvíos', nav: 'Pagos', momento: 'Te pagan', plan: 'Desde Automatizaciones · Venezuela',
    d: 'Los pagos de MercadoEnvíos llegan solos, con su comprobante, y las guías también.',
    corto: ['El pago y su comprobante llegan solos', 'Los compruebas con el estado de cuenta de tu banco'],
    x: [
      'Pagos y comprobantes traídos solos desde el portal de MercadoEnvíos',
      'Los verificas de corrido, uno tras otro',
      'Comprobación con el estado de cuenta de tu banco',
      'Las guías pasan directo a Despachos',
    ],
    img: '/manual/automatizaciones/pagosme', m: [60, 425, 480, 360], z: [56, 376, 760, 480] },
  { id: 'despachos', t: 'Guías ZOOM y TEALCA', nav: 'Guías', momento: 'Despachas', plan: 'Desde Esencial · Venezuela',
    d: 'Imprime las etiquetas de MercadoEnvíos con lo que va en cada paquete y arma el manifiesto del día.',
    corto: ['Etiquetas con los productos de cada paquete', 'El manifiesto del día, al cerrar la jornada'],
    x: [
      '4 etiquetas por hoja A4 o una por etiqueta en impresora térmica (10 × 15 cm)',
      'Cada etiqueta con los productos, la cantidad y la nota del paquete; si van 2 o más unidades, la cantidad sale bien grande para no equivocarte',
      'El manifiesto al cerrar la jornada',
    ],
    img: '/manual/automatizaciones/despachos', m: [56, 466, 520, 300], z: [56, 466, 760, 310] },
  { id: 'reportador', t: 'Reporte de guías', nav: 'Reporte', momento: 'Avisas la guía', plan: 'Desde Esencial · Venezuela',
    d: 'Le escribe a cada comprador su número de guía por MercadoLibre, después de cerrar la jornada.',
    corto: ['Revisas el mensaje una vez y sale para cada comprador', 'No le repite la guía a nadie'],
    x: [
      'Tú revisas el mensaje una vez y el sistema lo manda a cada comprador',
      'Antes de cada envío revisa la conversación para no repetirle la guía a nadie',
    ],
    img: '/manual/automatizaciones/reportador', m: [60, 262, 500, 340], z: [56, 262, 760, 500] },
  { id: 'mensajes', t: 'Mensajes', nav: 'Mensajes', momento: 'Te escriben', plan: 'Desde Esencial · con IA en Automatizaciones',
    d: 'Los mensajes de tus ventas, de todas tus cuentas, para que ninguno quede sin respuesta.',
    corto: ['Ves la compra y la guía junto a cada conversación', 'Respuestas rápidas y, desde Automatizaciones, con IA'],
    x: [
      'En cada conversación ves los productos, el total de la venta y si su guía ya salió',
      'Respuestas rápidas guardadas y, desde Automatizaciones, respuestas con IA',
      'Mensaje al comprador nuevo y recordatorio de pago, si los prendes',
    ],
    img: '/manual/automatizaciones/mensajes', m: [56, 250, 496, 372], z: [56, 250, 496, 440] },
  { id: 'calificaciones', t: 'Calificaciones', nav: 'Calificaciones', momento: 'Calificas', plan: 'Desde Esencial',
    d: 'Tus ventas sin calificar, cruzadas con el sistema para saber cuáles se concretaron.',
    corto: ['El sistema sabe cuáles se concretaron por tus guías', 'Calificas muchas de una vez'],
    x: [
      'Concretada, no concretada o «revisar»: el sistema lo sabe por tus guías y tus ventas',
      'Calificas en lote, sin abrir venta por venta',
      'Tu reputación a la vista',
    ],
    img: '/manual/automatizaciones/calificaciones', m: [764, 256, 540, 400], z: [444, 256, 860, 520] },
  { id: 'stock', t: 'Stock y avisos por Telegram', nav: 'Stock', plan: 'Desde Esencial',
    d: 'Lo que vendiste y se agotó o está por agotarse en MercadoLibre, y avisos de lo que MercadoLibre no te avisa.',
    corto: ['Ves lo agotado y lo que está por agotarse, por variante', 'Te avisa por Telegram'],
    x: [
      'Agotadas y por agotarse, por variante; cambias el stock en MercadoLibre desde ahí',
      'Reactivas publicaciones pausadas en lote',
      'Avisos en tu Telegram: pregunta sin responder, cuenta desconectada y más; cada persona del equipo elige los suyos',
    ],
    img: '/manual/automatizaciones/stock', m: [60, 205, 560, 400], z: [56, 205, 720, 420] },
  { id: 'inventario', t: 'Inventario', nav: 'Inventario', plan: ETIQUETA_INVENTARIO,
    d: 'Tu stock, tus ventas y tus ganancias al día, sin cuaderno ni Excel.',
    corto: ['Tu stock real, sincronizado con MercadoLibre', 'La ganancia real de cada venta', 'Qué reponer y cuánto'],
    x: [...TITULOS_MODO_COMPLETO],   // 05-12: la lista única del Modo Completo (lib/modoCompleto.ts)
    nota: `Con Automatizaciones ya tienes el Inventario Básico: ${INVENTARIO_BASICO.split(': ')[1]}. Lo de arriba es el Completo.`,
    img: '/manual/inventario/inventario', m: [56, 268, 560, 410], z: [56, 268, 760, 500] },
  { id: 'radar', t: 'Radar de Oportunidades', nav: 'Radar', plan: 'Gratis en Automatizaciones y Completo · o aparte',
    d: 'Qué se vende en MercadoLibre Venezuela, a qué precio real y qué está creciendo.',
    corto: ['Lo más vendido, categoría por categoría', 'Tendencias validadas con Google Trends', 'Competencia y señales de demanda'],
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

const PARTES = MODULOS.map(m => ({ id: m.id, t: m.nav }))
function Titulo({ como: T, children }: { como: 'h2' | 'h3'; children: React.ReactNode }) {
  return <T className="mt-3 text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">{children}</T>
}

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
            <a href="/precios" className="py-2.5 text-sm font-medium text-neutral-300 transition hover:text-white">Precios</a>
            <a href={LOGIN} className="rounded-lg border border-white/20 px-3.5 py-2.5 text-sm font-medium text-white transition hover:border-white/40 hover:bg-white/5">Entrar</a>
          </span>
        </div>
      </header>

      {/* ── Portada ── */}
      <section className="relative overflow-hidden bg-neutral-950 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 h-[34rem] w-[34rem] rounded-full border border-lime-400/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-[14rem] w-[14rem] rounded-full bg-lime-400/10 blur-2xl" />
        <div className="relative mx-auto max-w-6xl px-5 pb-12 pt-24 sm:px-8 sm:pb-16 sm:pt-28">
          <p className="text-sm font-medium text-lime-400">Cómo funciona</p>
          <h1 className="mt-3 max-w-3xl text-[2.35rem] font-semibold leading-[1.08] tracking-tight [text-wrap:balance] sm:text-6xl">
            Tu venta de MercadoLibre, <span className="text-lime-400">de la pregunta a la calificación.</span>
          </h1>
          <p className="mt-5 max-w-xl leading-relaxed text-neutral-300 lg:text-lg">
            Sigue una venta de principio a fin y mira qué hace el sistema por ti en cada momento, en todas tus cuentas.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <a href={registro('portada')} data-cta className="inline-flex min-h-13 w-full items-center justify-center rounded-xl bg-lime-400 px-7 py-3.5 text-base font-semibold text-neutral-950 shadow-[0_8px_30px_-8px_rgba(163,230,53,0.6)] transition hover:bg-lime-300 sm:w-auto">{CTA}</a>
            <a href="/precios" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-white underline-offset-4 hover:underline">Ver planes y precios <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </section>

      <NavPartes partes={PARTES} />

      <main className="mx-auto max-w-6xl space-y-12 px-5 py-10 sm:space-y-24 sm:px-8 sm:py-20">
        {/* ── El recorrido de una venta y, después, lo del negocio ── */}
        {MODULOS.map((m, n) => (
          <section key={m.id} id={m.id} className="scroll-mt-20">
            {!m.momento && MODULOS[n - 1]?.momento && (
              <h2 className="mb-10 border-t border-neutral-200 pt-12 text-3xl font-semibold tracking-tight text-neutral-900 [text-wrap:balance] sm:mb-14 sm:pt-16 sm:text-4xl">Y lo que sostiene tu negocio</h2>
            )}
            <div className={`grid gap-6 lg:items-center lg:gap-12 ${n % 2 ? 'lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]'}`}>
              <div className={n % 2 ? 'lg:order-last' : ''}>
                {m.momento && (
                  <p className="flex items-center gap-2.5 text-sm font-semibold text-neutral-900">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-lime-400 tabular-nums">{n + 1}</span>{m.momento}
                  </p>
                )}
                <Titulo como={m.momento ? 'h2' : 'h3'}>{m.t}</Titulo>
                <p className="mt-3 hidden leading-relaxed text-neutral-600 sm:block">{m.d}</p>
                <ul className="mt-4 space-y-2">
                  {m.corto.map(x => (
                    <li key={x} className="flex gap-2 leading-snug text-neutral-900"><Icono d={I.check} className="mt-0.5 h-4 w-4 shrink-0 text-lime-600" />{x}</li>
                  ))}
                </ul>
                {m.id !== 'radar' && (
                  <details className="group mt-2">
                    <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-lime-700 hover:text-lime-800 [&::-webkit-details-marker]:hidden">
                      Ver más detalles <Icono d="m6 9 6 6 6-6" className="h-4 w-4 transition-transform group-open:rotate-180" />
                    </summary>
                    <ul className="mt-1 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-600 marker:text-neutral-300">
                      {m.x.map(x => <li key={x}>{x}</li>)}
                    </ul>
                    {m.nota && <p className="mt-3 text-sm leading-relaxed text-neutral-600">{m.nota}</p>}
                    <p className="mt-3 text-sm text-neutral-600"><b className="font-semibold text-neutral-900">Plan:</b> {m.plan}</p>
                  </details>
                )}
                <p className={`mt-3 text-sm text-neutral-500 ${m.id === 'radar' ? '' : 'hidden sm:block'}`}>{m.plan}</p>
              </div>
              {m.img && m.m && m.z ? <Recorte img={m.img} alt={`${m.t} en El Comerciante Digital (cuenta de demostración)`} m={m.m} d={m.z} />
                : m.id === 'preguntas' ? <ChatEjemplo />
                : (
                  <div className="rounded-3xl bg-neutral-950 p-6 text-white sm:p-10">
                    <p className="text-2xl font-semibold tracking-tight [text-wrap:balance] sm:text-3xl">Busca qué vender antes de comprar mercancía.</p>
                    <p className="mt-2 text-sm text-neutral-300">{m.nota}</p>
                    <a href={RADAR_REGISTRO} className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl border border-lime-400/60 px-5 py-2.5 text-sm font-semibold text-lime-400 transition hover:bg-lime-400/10">Probar el Radar gratis</a>
                  </div>
                )}
            </div>
          </section>
        ))}

        {/* ── Tú decides + cómo empiezas ── */}
        <section className="rounded-3xl bg-lime-400 p-6 text-neutral-950 sm:p-10">
          <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">Empieza en 3 pasos</h2>
          <ol className="mt-7 grid gap-6 sm:grid-cols-3 sm:gap-8">
            {PASOS.map((p, n) => (
              <li key={p.t} className="flex gap-4 sm:block">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-neutral-950 font-semibold text-lime-400">{n + 1}</span>
                <div>
                  <h3 className="text-lg font-semibold sm:mt-4">{p.t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-neutral-800">{p.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <a href={registro('pasos')} data-cta className="mt-8 inline-flex min-h-13 w-full items-center justify-center rounded-xl bg-neutral-950 px-7 py-3.5 text-base font-semibold text-white transition hover:bg-neutral-800 sm:w-auto">{CTA}</a>
        </section>

        {/* ── Lo que no hace + preguntas ── */}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <h2 className="text-xl font-semibold tracking-tight text-neutral-900">Tú decides qué sale solo</h2>
            <p className="mt-1 text-sm leading-relaxed text-neutral-600">El sistema propone y tú revisas, salvo en lo que tú mismo enciendas como automático. Y esto no lo hace:</p>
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
                <details key={x.p} className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center text-sm font-medium text-neutral-900 [&::-webkit-details-marker]:hidden">
                    <span className="mr-2 inline-block text-lime-600 transition group-open:rotate-90">›</span>{x.p}
                  </summary>
                  <p className="pb-4 pl-5 text-sm leading-relaxed text-neutral-600">{x.r}</p>
                </details>
              ))}
            </div>
          </section>
        </div>

        {/* ── Cierre ── */}
        <section className="text-center">
          <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight text-neutral-900 [text-wrap:balance] sm:text-5xl">Míralo con tus propias ventas.</h2>
          <a href={registro('cierre')} data-cta className="mt-7 inline-flex min-h-13 w-full items-center justify-center rounded-xl bg-lime-400 px-8 py-3.5 text-base font-semibold text-neutral-950 transition hover:bg-lime-300 sm:w-auto">{CTA}</a>
          <p className="mt-3 text-sm text-neutral-600">Sin tarjeta. ¿Dudas? <a href={TELEGRAM} target="_blank" rel="noreferrer" className="font-semibold text-lime-700 underline underline-offset-2">Escríbenos por Telegram</a></p>
        </section>
      </main>

      <footer className="border-t border-neutral-200 pb-28 pt-6 lg:pb-6 text-center text-xs text-neutral-400">
        <nav className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-neutral-500">
          <a href="https://elcomerciantedigital.com/" className="inline-block py-2.5 hover:text-neutral-800">Inicio</a>
          <a href="/precios" className="inline-block py-2.5 hover:text-neutral-800">Precios</a>
          <a href="/despegue" className="inline-block py-2.5 hover:text-neutral-800">Programa Despegue</a>
          <a href="/soluciones" className="inline-block py-2.5 hover:text-neutral-800">Soluciones</a>
          <a href="/guias" className="inline-block py-2.5 hover:text-neutral-800">Guías</a>
          <a href="/aprende" className="inline-block py-2.5 hover:text-neutral-800">Aprende</a>
          <a href="/comunidad" className="inline-block py-2.5 hover:text-neutral-800">Comunidad</a>
          <a href="/tasa" className="inline-block py-2.5 hover:text-neutral-800">Tasa BCV</a>
        </nav>
        <nav aria-label="Redes" className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
          {REDES.map(r => <a key={r.h} href={r.h} target="_blank" rel="noreferrer" className="inline-block py-2.5 hover:text-neutral-700">{r.t}</a>)}
        </nav>
        © {anio} El Comerciante Digital · <a href={LOGIN} className="inline-block py-2.5 hover:text-neutral-700">Entrar</a>
        {' · '}<a href={`${APP}/terminos`} className="inline-block py-2.5 hover:text-neutral-700">Términos</a>
        {' · '}<a href={`${APP}/privacidad`} className="inline-block py-2.5 hover:text-neutral-700">Privacidad</a>
        <p className="mx-auto mt-2 max-w-xl px-5 text-[11px]">No somos parte de MercadoLibre. MercadoLibre y MercadoEnvíos son marcas de sus dueños.</p>
        <LineaTitular />
      </footer>
      <BotonFijo href={registro('fijo')} texto={CTA} />
    </div>
  )
}
