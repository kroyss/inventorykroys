// Ilustraciones de las páginas públicas (22-12-2026, el dueño: «sin pantallas reales, no le doy info a la competencia»).
// Muestran el RESULTADO con objetos del oficio (comprobante, etiqueta, aviso…), nunca una pantalla del sistema. Es siempre
// la misma venta de ejemplo (Gabriela, 2 cornetas, guía 1717643630: la misma de DemoPortada). Solo HTML y CSS; fotos de
// public/demo-productos (Pexels, licencia libre). Nada aquí que el sistema no haga.
import type { ReactNode } from 'react'

export type EscenaId = 'preguntas' | 'pagos' | 'etiqueta' | 'guia' | 'mensajes' | 'calificar' | 'stock' | 'inventario'

const GUIA = '1717643630'
const CORNETA = 'corneta'   // recorte de MLV900100112
const PAPEL = 'bg-white shadow-xl shadow-lime-950/10'

function Foto({ id, className = 'h-12 w-12 rounded-xl' }: { id: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/demo-productos/${id}.jpg`} alt="" width={400} height={400} loading="lazy" decoding="async" className={`shrink-0 object-cover ${className}`} />
}
function Check({ className = 'h-4 w-4' }: { className?: string }) {
  return <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
}
function Sello({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-lime-950/20 ${className}`}><Check className="h-4 w-4 text-lime-400" />{children}</p>
}
const Compra = ({ v = '' }: { v?: string }) => <p className={`text-sm text-neutral-500 ${v}`}>2 × Corneta Bluetooth</p>

function Globo({ de, children }: { de: 'comprador' | 'tu'; children: ReactNode }) {
  return <p className={`w-fit max-w-[88%] rounded-3xl px-4 py-3 text-[15px] leading-snug sm:text-base ${de === 'tu' ? 'ml-auto rounded-br-md bg-neutral-950 text-white' : `rounded-bl-md text-neutral-900 ${PAPEL}`}`}>{children}</p>
}

const Preguntas = () => (
  <div className="w-full max-w-md">
    <p className="mb-3 text-center text-xs font-medium tabular-nums text-lime-900">11:42 p. m.</p>
    <div className="space-y-3">
      <Globo de="comprador">¿La corneta aguanta agua?</Globo>
      <Globo de="tu">Sí, es resistente al agua. Tiene 10 W de potencia.</Globo>
      <div className="hidden space-y-3 sm:block">
        <Globo de="comprador">¿Y cuánto tarda en llegar a Mérida?</Globo>
        <Globo de="tu">Despachamos mañana. Por ZOOM suele llegar en 2 a 3 días hábiles.</Globo>
      </div>
    </div>
    <p className="mt-4 text-right"><Sello>Respondió la IA</Sello></p>
  </div>
)

const Pagos = () => (
  <div className="relative w-full max-w-[19rem] pb-6">
    <div className={`rounded-t-2xl px-6 pb-9 pt-6 [mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/16px_100%] ${PAPEL}`}>
      <p className="text-sm text-neutral-500">Pago móvil recibido</p>
      <p className="mt-1 text-[2rem] font-semibold leading-none tracking-tight tabular-nums text-neutral-950">Bs 8.730,50</p>
      <dl className="mt-5 space-y-2 border-t border-dashed border-neutral-300 pt-4 text-sm">
        <div className="flex justify-between gap-4"><dt className="text-neutral-500">De</dt><dd className="font-medium text-neutral-900">Gabriela Parra</dd></div>
        <div className="flex justify-between gap-4"><dt className="text-neutral-500">Referencia</dt><dd className="font-medium tabular-nums text-neutral-900">216532604536</dd></div>
      </dl>
      <div className="mt-4 flex items-center gap-3 border-t border-dashed border-neutral-300 pt-4"><Foto id={CORNETA} className="h-11 w-11 rounded-lg" /><Compra /></div>
    </div>
    <Sello className="absolute bottom-0 right-0 sm:-right-8">Está en tu banco</Sello>
  </div>
)

const BARRAS = [3, 1, 2, 1, 1, 3, 2, 1, 1, 2, 3, 1, 1, 1, 2, 3, 1, 2, 1, 3, 1, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 2, 1, 1, 2, 1]
const Etiqueta = () => (
  <div className="relative w-full max-w-[19rem] pb-6">
    <div aria-hidden="true" className={`absolute inset-x-0 bottom-8 top-1 translate-x-3 rotate-[7deg] border border-neutral-200 rounded-lg ${PAPEL}`} />
    <div className={`relative -rotate-1 rounded-lg ${PAPEL}`}>
      <div className="flex items-center justify-between border-b-2 border-neutral-950 px-5 py-3 text-sm font-semibold text-neutral-950"><span>ZOOM</span><span>Mérida</span></div>
      <div className="px-5 py-4">
        <div aria-hidden="true" className="flex h-12 gap-[2px]">{BARRAS.map((b, i) => <span key={i} className="bg-neutral-950" style={{ flexGrow: b }} />)}</div>
        <p className="mt-1.5 text-center text-xs tabular-nums tracking-[0.2em] text-neutral-700">{GUIA}</p>
        <p className="mt-3 font-semibold text-neutral-950">Gabriela Parra</p>
      </div>
      <div className="flex items-center gap-3 border-t border-dashed border-neutral-400 px-5 py-4">
        <Foto id={CORNETA} className="h-12 w-12 rounded-lg" />
        <p className="flex-1 text-sm leading-snug text-neutral-700">Corneta Bluetooth</p>
        <p className="text-4xl font-semibold leading-none tracking-tight text-neutral-950">×2</p>
      </div>
    </div>
    <Sello className="absolute bottom-0 right-0 sm:-right-8">Manifiesto listo</Sello>
  </div>
)

const AVISOS = [['Gustavo', '1717643648'], ['Rosángel', '1717643655']]
const Guia = () => (
  <div className="w-full max-w-md">
    <Globo de="tu">Hola, Gabriela. Tu pedido ya va en camino por ZOOM. Tu número de guía es <b className="whitespace-nowrap font-semibold tabular-nums text-lime-400">{GUIA}</b>.</Globo>
    <ul className={`mt-5 divide-y divide-neutral-100 rounded-2xl px-5 ${PAPEL}`}>
      {[['Gabriela', GUIA], ...AVISOS].map(([n, g]) => (
        <li key={n} className="flex items-center gap-3 py-3 text-sm">
          <span className="font-medium text-neutral-950">{n}</span><span className="hidden tabular-nums text-neutral-500 min-[380px]:inline">{g}</span>
          <span className="ml-auto inline-flex items-center gap-1.5 font-medium text-lime-700"><Check />Avisado</span>
        </li>
      ))}
    </ul>
  </div>
)

const Mensajes = () => (
  <div className="w-full max-w-md">
    <div className={`flex items-center gap-3 rounded-2xl p-3 ${PAPEL}`}>
      <Foto id={CORNETA} className="h-14 w-14 rounded-xl" />
      <div className="min-w-0 flex-1"><p className="font-semibold text-neutral-950">Gabriela Parra</p><Compra /></div>
      <p className="pr-2 text-right text-xs leading-snug text-neutral-500">Guía<br /><b className="text-sm font-semibold text-lime-700">Enviada</b></p>
    </div>
    <div className="mt-4 space-y-3">
      <Globo de="comprador">Buenas, ¿ya salió mi pedido?</Globo>
      <Globo de="tu">Sí, Gabriela, salió hoy por ZOOM. Suele llegar en 2 a 3 días hábiles.</Globo>
      <Globo de="comprador">¡Perfecto, gracias!</Globo>
    </div>
  </div>
)

const VENTAS = [['Gabriela', 'Corneta Bluetooth', CORNETA], ['Gustavo', 'Aro de luz', 'MLV900100114'], ['Rosángel', 'Reloj inteligente', 'MLV900100108']]
const Calificar = () => (
  <div className="w-full max-w-md">
    <ul className="space-y-3">
      {VENTAS.map(([n, p, f]) => (
        <li key={n} className={`flex items-center gap-3 rounded-2xl p-3 ${PAPEL}`}>
          <Foto id={f} />
          <div className="min-w-0 flex-1"><p className="font-semibold text-neutral-950">{n}</p><p className="truncate text-sm text-neutral-500">{p}</p></div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-lime-400 px-3 py-1.5 text-sm font-semibold text-neutral-950"><Check />Positiva</span>
        </li>
      ))}
    </ul>
    <p className="mt-5 text-center"><Sello>3 calificadas de una vez</Sello></p>
  </div>
)

const ALERTAS = [
  { t: 'Se agotó', p: 'Protector de pantalla', d: 'Variante Galaxy A25', f: 'MLV900100113' },
  { t: 'Por agotarse', p: 'Corneta Bluetooth', d: 'Quedan 3', f: CORNETA },
]
const Stock = () => (
  <ul className="w-full max-w-md space-y-3">
    {ALERTAS.map(a => (
      <li key={a.t} className="rounded-3xl bg-neutral-950 p-4 text-white shadow-xl shadow-lime-950/20 sm:p-5">
        <p className="flex items-center gap-2 text-xs text-neutral-400">
          <span className="grid h-5 w-5 place-items-center rounded-md bg-lime-400 text-neutral-950"><svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" /></svg></span>
          Telegram<span className="ml-auto">ahora</span>
        </p>
        <div className="mt-3 flex items-center gap-4">
          <div className="min-w-0 flex-1"><p className="text-lg font-semibold leading-snug">{a.t}: {a.p}</p><p className="text-sm text-neutral-400">{a.d}</p></div>
          <Foto id={a.f} className="h-14 w-14 rounded-xl" />
        </div>
      </li>
    ))}
  </ul>
)

const MESES = [34, 48, 42, 63, 74, 96]
const Inventario = () => (
  <div className={`w-full max-w-md overflow-hidden rounded-3xl ${PAPEL}`}>
    <div className="flex items-center gap-4 p-5">
      <Foto id={CORNETA} className="h-20 w-20 rounded-2xl" />
      <div className="min-w-0 flex-1"><p className="text-lg font-semibold leading-snug text-neutral-950">Corneta Bluetooth</p><p className="text-sm text-neutral-500">Quedan 3</p></div>
      <div aria-hidden="true" className="hidden h-14 items-end gap-1 min-[380px]:flex">{MESES.map((m, i) => <span key={i} className={`w-2 rounded-sm ${i === MESES.length - 1 ? 'bg-lime-500' : 'bg-neutral-200'}`} style={{ height: `${m}%` }} />)}</div>
    </div>
    <dl className="grid grid-cols-2 divide-x divide-neutral-100 border-t border-neutral-100">
      <div className="p-5"><dt className="text-sm text-neutral-500">Te queda por venta</dt><dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-neutral-950">$4,20</dd></div>
      <div className="bg-neutral-950 p-5"><dt className="text-sm text-neutral-400">Te toca reponer</dt><dd className="mt-1 text-3xl font-semibold tracking-tight tabular-nums text-lime-400">40 <span className="text-base font-medium text-white">unidades</span></dd></div>
    </dl>
  </div>
)

const ESCENAS: Record<EscenaId, { t: string; c: () => ReactNode }> = {
  preguntas: { t: 'Ejemplo: la IA responde a un comprador de noche', c: Preguntas },
  pagos: { t: 'Ejemplo: un pago con su comprobante, comprobado con el banco', c: Pagos },
  etiqueta: { t: 'Ejemplo: etiqueta de envío con los productos del paquete', c: Etiqueta },
  guia: { t: 'Ejemplo: cada comprador recibe su número de guía', c: Guia },
  mensajes: { t: 'Ejemplo: conversación con la compra y la guía a la vista', c: Mensajes },
  calificar: { t: 'Ejemplo: varias ventas calificadas de una vez', c: Calificar },
  stock: { t: 'Ejemplo: avisos de stock por Telegram', c: Stock },
  inventario: { t: 'Ejemplo: un producto con su ganancia y lo que toca reponer', c: Inventario },
}

export default function Escena({ id }: { id: EscenaId }) {
  const { t, c: Contenido } = ESCENAS[id]
  return (
    <figure aria-label={t} className="relative flex min-h-[21rem] items-center justify-center overflow-hidden rounded-3xl bg-lime-100 px-4 pb-10 pt-8 sm:min-h-[27rem] sm:px-10 sm:py-12">
      <Contenido />
      <figcaption className="absolute bottom-3 right-4 text-xs text-lime-900/80">Ejemplo</figcaption>
    </figure>
  )
}
