import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { inventarioFase1, tieneModulo } from '@/lib/modulos'
import { infoInventario, puedeActivar, hastaSiActiva } from '@/lib/pruebaInventario'
import ActivarModoCompleto from '@/components/inventario/ActivarModoCompleto'
import { PageHeader } from '@/components/ui'
import { TELEGRAM_SOPORTE } from '@/lib/cuenta'

export const metadata = { title: 'Modo Completo' }

// 03-12 (el dueño): en el menú «Modo ✦»; adentro «Modo Completo ✦» (así se ofrece). «Modo Completo ✦» (antes «Inventario Completo»). En el Inventario Básico, qué gana el cliente si activa el Inventario Completo y qué tiene que cargar
// y usar para que valga la pena. Es opcional y a pedido (soporte por Telegram). Lo prometido = lo que hoy trae el
// inventario de un cliente (como SHOPIT_VE); lo exclusivo del equipo del dueño (importaciones, etiquetas, presupuestos,
// facturas, finanzas, bonos) NO se ofrece. Texto aprobado por el dueño el 03-12; Presupuestos sí (03-12, el dueño: «es una opción sencilla dentro de Ventas»).
const GANAS: [string, string][] = [
  ['Ganancia real por venta', 'lo que te queda después de la comisión, el envío y el costo del producto.'],
  ['Rentabilidad de cada producto', 'en colores, cuáles te dejan buena ganancia, cuáles quedan justos y cuáles pierden.'],
  ['Ventas fuera de MercadoLibre', 'registra las ventas en tienda, por WhatsApp o en redes. Descuentan del mismo stock y entran en tus reportes.'],
  ['Presupuestos completos', 'cotiza también lo que no vendes en MercadoLibre; si el cliente acepta, pasa a venta con un clic y descuenta del stock.'],
  ['Stock real sincronizado con ML', 'el sistema lleva tu stock físico y desde ahí actualiza tus publicaciones. Si vendes por fuera, ML se entera.'],
  ['Kits y combos', 'una publicación con varios productos. La venta descuenta cada uno y ML muestra lo que realmente puedes armar.'],
  ['Análisis de ventas, compras y stock de tu negocio completo', 'con tus movimientos de cada día, no solo con lo que vendiste en ML.'],
  ['Reposición sobre tu stock real', 'qué reponer y cuánto, según lo que tienes en el depósito y lo que vendes en todos tus canales, con alertas antes de agotarte.'],
  ['Compras', 'lo que pediste y lo que llegó, con sus costos. Al recibir mercancía te avisa qué publicaciones agotadas puedes reactivar.'],
  ['Conteos físicos', 'la hoja de conteo y el ajuste de diferencias. Te marca los productos que fallan una y otra vez.'],
  ['«Para hoy»', 'ventas por despachar, compras por recibir y productos por reponer, en una sola tarjeta.'],
  ['Reportes con Excel', 'ventas con ganancia, compras, mercancía en tránsito, inventario valorizado y conteos.'],
]

export default async function InventarioCompletoPage() {
  const session = await getServerSession(authOptions)
  if (!session || !inventarioFase1(session.user)) redirect('/dashboard')
  const u = session.user
  const ve = u.country === 'VE'
  const hacer: [string, string][] = [
    ['Una vez', 'traer tus productos desde MercadoLibre (se importan solos), ponerle el costo a cada uno y unir cada publicación con su producto.'],
    ['Cada día', `confirmar las ventas de ML (un clic cada una${ve ? '; con Pagos ME el pago ya viene verificado' : ''}) y registrar las que hagas por fuera.`],
    ['Cuando llega mercancía', 'cargar la compra.'],
    ['Una vez al mes', 'un conteo rápido para que el stock no se descuadre.'],
  ]
  const enlace = `${TELEGRAM_SOPORTE}?text=${encodeURIComponent('Hola, quiero activar el Modo Completo en mi cuenta.')}`
  // 03-12: el admin lo prueba solo 15 días (una vez por cuenta). Si ya la usó, por Telegram.
  const info = u.role === 'admin' && u.organizacionId ? await infoInventario(u.organizacionId) : null
  const disponible = !!info && puedeActivar(info) && !u.verComo && !u.soporte
  const hastaIso = info ? hastaSiActiva(info) : null
  const hasta = hastaIso ? hastaIso.split('-').reverse().slice(0, 2).join('/') : null
  // Pagos ME (VE): en el Modo Completo pasa a «Por confirmar» dentro de Ventas.
  const ganas: [string, string][] = ve && tieneModulo(u, 'pagos_me')
    ? [...GANAS.slice(0, 3), ['Pagos ME dentro de Ventas', 'pasa a «Por confirmar»: funciona igual, pero cada pago confirmado registra la venta de MercadoLibre directo en tu inventario y descuenta el stock.'], ...GANAS.slice(3)]
    : GANAS
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={<span className="inline-flex items-center gap-2">Modo Completo<span className="text-blue-600" aria-hidden>✦</span></span>}
        subtitle="Cámbiate al Modo Completo: pruébalo 15 días gratis" />

      <section className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-sky-900">
          El <b className="font-semibold">Inventario Básico</b> te muestra lo que reporta MercadoLibre. El <b className="font-semibold">Modo Completo <span className="text-blue-600">✦</span></b> lleva
          todo tu negocio: también lo que vendes por fuera y lo que entra y sale de tu depósito cada día. Por eso sus números son los reales.
        </p>
      </section>

      <section aria-labelledby="ic-ganas" className="rounded-2xl border border-neutral-200 bg-white shadow-sm">
        <h2 id="ic-ganas" className="border-b border-neutral-100 px-4 py-3 font-semibold text-neutral-900 sm:px-5">Lo que ganas</h2>
        <ul className="divide-y divide-neutral-100">
          {ganas.map(([t, d]) => (
            <li key={t} className="flex gap-3 px-4 py-2.5 sm:px-5">
              <span className="mt-0.5 shrink-0 text-emerald-600" aria-hidden>✓</span>
              <p className="min-w-0 text-sm text-neutral-700"><b className="font-medium text-neutral-900">{t}:</b> {d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ic-hacer" className="rounded-2xl border border-neutral-200 bg-white shadow-sm">
        <h2 id="ic-hacer" className="border-b border-neutral-100 px-4 py-3 font-semibold text-neutral-900 sm:px-5">Lo que necesitas hacer</h2>
        <ul className="divide-y divide-neutral-100">
          {hacer.map(([t, d]) => (
            <li key={t} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:gap-3 sm:px-5">
              <span className="shrink-0 text-sm font-medium text-neutral-900 sm:w-44">{t}</span>
              <p className="min-w-0 text-sm text-neutral-700">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-sm text-neutral-600">
          Sirve si lo usas todos los días: mientras más movimientos cargas, más reales son tus números. Si no, el Inventario Básico ya trabaja solo.
        </p>
        {u.role === 'admin'
          ? <ActivarModoCompleto hasta={hasta} hacer={hacer} disponible={disponible} telegram={enlace} />
          : <p className="shrink-0 text-sm font-medium text-neutral-700">Pídeselo al administrador de tu cuenta.</p>}
      </section>
    </div>
  )
}
