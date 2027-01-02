import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { inventarioFase1, tieneModulo } from '@/lib/modulos'
import { infoInventario, puedeActivar, hastaSiActiva } from '@/lib/pruebaInventario'
import ActivarModoCompleto from '@/components/inventario/ActivarModoCompleto'
import { PageHeader } from '@/components/ui'
import { TELEGRAM_SOPORTE } from '@/lib/cuenta'
import { MODO_COMPLETO, MODO_COMPLETO_PAGOS_ME } from '@/lib/modoCompleto'

export const metadata = { title: 'Modo Completo' }

// 03-12 (el dueño): en el menú «Modo ✦»; adentro «Modo Completo ✦» (así se ofrece). «Modo Completo ✦» (antes «Inventario Completo»). En el Inventario Básico, qué gana el cliente si activa el Inventario Completo y qué tiene que cargar
// y usar para que valga la pena. Es opcional y a pedido (soporte por Telegram). Lo prometido = lo que hoy trae el
// inventario de un cliente (como SHOPIT_VE); lo exclusivo del equipo del dueño (importaciones, etiquetas, presupuestos,
// facturas, finanzas, bonos) NO se ofrece. Texto aprobado por el dueño el 03-12; Presupuestos sí (03-12, el dueño: «es una opción sencilla dentro de Ventas»).
// 05-12 (el dueño): una sola lista en todo el sistema (lib/modoCompleto.ts), corta y sin Conteos.
const GANAS = MODO_COMPLETO

export default async function InventarioCompletoPage() {
  const session = await getServerSession(authOptions)
  if (!session || !inventarioFase1(session.user)) redirect('/dashboard')
  const u = session.user
  const ve = u.country === 'VE'
  const hacer: [string, string][] = [
    ['Una vez', 'traer tus productos desde MercadoLibre (se importan solos), ponerle el costo a cada uno y unir cada publicación con su producto.'],
    ['Cada día', `confirmar las ventas de ML (un clic cada una${ve ? '; con Pagos ME el pago ya viene verificado' : ''}) y registrar las que hagas por fuera.`],
    ['Cuando llega mercancía', 'cargar la compra.'],
  ]
  const enlace = `${TELEGRAM_SOPORTE}?text=${encodeURIComponent('Hola, quiero activar el Modo Completo en mi cuenta.')}`
  // 03-12: el admin lo prueba solo 15 días (una vez por cuenta). Si ya la usó, por Telegram.
  const info = u.role === 'admin' && u.organizacionId ? await infoInventario(u.organizacionId) : null
  const disponible = !!info && puedeActivar(info) && !u.verComo && !u.soporte
  // 05-12 (el dueño): si ya usó su prueba, a contratar: Mi plan con el Completo ya elegido (antes «Escríbenos» por Telegram).
  const contratar = !disponible && !!info?.hasta && (info.estado === 'activo' || info.estado === 'prueba') && !u.verComo && !u.soporte
  const hastaIso = info ? hastaSiActiva(info) : null
  const hasta = hastaIso ? hastaIso.split('-').reverse().slice(0, 2).join('/') : null
  // Pagos ME (VE): en el Modo Completo pasa a «Por confirmar» dentro de Ventas.
  const ganas: (readonly [string, string])[] = ve && tieneModulo(u, 'pagos_me')
    ? [...GANAS.slice(0, 2), MODO_COMPLETO_PAGOS_ME, ...GANAS.slice(2)]
    : [...GANAS]
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title={<span className="inline-flex items-center gap-2">Modo Completo<span className="text-enlace-texto-suave" aria-hidden>✦</span></span>}
        subtitle={contratar ? 'Pásate al Modo Completo' : 'Cámbiate al Modo Completo: pruébalo 15 días gratis'} />

      <section className="rounded-2xl border border-info-linea bg-info-fondo px-4 py-4 sm:px-5">
        <p className="text-sm leading-relaxed text-info-texto-fuerte">
          El <b className="font-semibold">Inventario Básico</b> te muestra lo que reporta MercadoLibre. El <b className="font-semibold">Modo Completo <span className="text-enlace-texto-suave">✦</span></b> lleva
          todo tu negocio: también lo que vendes por fuera y lo que entra y sale de tu depósito cada día. Por eso sus números son los reales.
        </p>
      </section>

      <section aria-labelledby="ic-ganas" className="rounded-2xl border border-linea bg-tarjeta shadow-sm">
        <h2 id="ic-ganas" className="border-b border-linea-suave px-4 py-3 font-semibold text-texto-fuerte sm:px-5">Lo que ganas</h2>
        <ul className="divide-y divide-linea-suave">
          {ganas.map(([t, d]) => (
            <li key={t} className="flex gap-3 px-4 py-2.5 sm:px-5">
              <span className="mt-0.5 shrink-0 text-bien-texto-suave" aria-hidden>✓</span>
              <p className="min-w-0 text-sm text-texto-medio"><b className="font-medium text-texto-fuerte">{t}:</b> {d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ic-hacer" className="rounded-2xl border border-linea bg-tarjeta shadow-sm">
        <h2 id="ic-hacer" className="border-b border-linea-suave px-4 py-3 font-semibold text-texto-fuerte sm:px-5">Lo que necesitas hacer</h2>
        <ul className="divide-y divide-linea-suave">
          {hacer.map(([t, d]) => (
            <li key={t} className="flex flex-col gap-0.5 px-4 py-2.5 sm:flex-row sm:gap-3 sm:px-5">
              <span className="shrink-0 text-sm font-medium text-texto-fuerte sm:w-44">{t}</span>
              <p className="min-w-0 text-sm text-texto-medio">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-linea bg-tarjeta px-4 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <p className="text-sm text-texto-suave">
          Sirve si lo usas todos los días: mientras más movimientos cargas, más reales son tus números. Si no, el Inventario Básico ya trabaja solo.
        </p>
        {u.role === 'admin'
          ? <ActivarModoCompleto hasta={hasta} hacer={hacer} disponible={disponible} telegram={enlace} contratar={contratar} />
          : <p className="shrink-0 text-sm font-medium text-texto-medio">Lo activa el administrador de la cuenta.</p>}
      </section>
    </div>
  )
}
