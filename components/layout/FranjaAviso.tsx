'use client'
import { usePathname, useRouter } from 'next/navigation'
import Link from '@/components/ui/Link'
import { EVENTO_ABRIR_AVISOS, IconoAviso, useAvisosCuenta } from './AvisosCuenta'

// Franja de arriba (22-12, el dueño: «que sea una sola línea, poco texto, sutil»). SOLO lo urgente: algo ya se detuvo o se
// detiene si no hace nada hoy. Nunca más de una: la más importante y «+1» para ver el resto en la campana. No se cierra a mano:
// se va sola al resolverse. En la pantalla donde se resuelve (Mi plan, Cuentas de ML) no sale.
export default function FranjaAviso() {
  const pathname = usePathname()
  const router = useRouter()
  const { avisos } = useAvisosCuenta()
  const urgentes = avisos.filter(a => a.nivel === 'urgente' && a.accion?.href.split('?')[0] !== pathname)
  const a = urgentes[0]
  if (!a || pathname === '/novedades') return null
  const mas = urgentes.length - 1
  const verTodo = () => window.matchMedia('(min-width: 768px)').matches ? window.dispatchEvent(new Event(EVENTO_ABRIR_AVISOS)) : router.push('/novedades')

  return (
    <div role="status" className="border-b border-problema-linea-suave bg-problema-fondo/70">
      <div className="mx-auto flex h-10 max-w-7xl items-center gap-2 px-4 text-sm text-texto">
        <IconoAviso icono={a.icono} className="h-4 w-4 text-problema-texto-suave" />
        <p className="min-w-0 truncate">
          <span className="font-medium"><span className="sm:hidden">{a.corto ?? a.titulo}</span><span className="hidden sm:inline">{a.titulo}</span></span>
          {a.detalle && <span className="ml-2 hidden text-texto-tenue lg:inline">{a.detalle}</span>}
        </p>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {mas > 0 && (
            <button type="button" data-uso="avisos_ver_mas" onClick={verTodo} aria-label={`Ver ${mas} aviso${mas === 1 ? '' : 's'} más`}
              className="rounded-md px-1.5 py-1 text-xs text-texto-tenue hover:bg-problema-fondo-fuerte/60 hover:text-texto">
              <span className="sm:hidden">+{mas}</span><span className="hidden sm:inline">y {mas} más</span>
            </button>
          )}
          {a.accion ? (
            <Link href={a.accion.href} data-uso="avisos_franja" className="rounded-md border border-problema-linea bg-tarjeta px-2.5 py-1 text-xs font-medium text-problema-texto hover:bg-problema-fondo">
              {a.accion.corto && <span className="sm:hidden">{a.accion.corto}</span>}
              <span className={a.accion.corto ? 'hidden sm:inline' : ''}>{a.accion.texto}</span>
            </Link>
          ) : <span className="text-xs text-texto-tenue"><span className="hidden sm:inline">Avísale al </span><span className="sm:hidden">Avisa al </span>administrador</span>}
        </span>
      </div>
    </div>
  )
}
