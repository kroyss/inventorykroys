'use client'
import { useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from '@/components/ui/Link'
import { EVENTO_ABRIR_AVISOS, IconoAviso, useAvisosCuenta } from './AvisosCuenta'

// Tarjeta «por vencer» (22-12): solo en los dos Inicios (Inventario y Automatiza), desde 3 días hábiles antes. Una sola; × la
// cierra por hoy en todos los equipos. En las demás pantallas no se interrumpe a nadie: queda el punto en la campana.
export default function TarjetaAvisos() {
  const pathname = usePathname()
  const router = useRouter()
  const { avisos, cerrarHoy } = useAvisosCuenta()
  const [estado, setEstado] = useState<'cerrando' | 'error' | null>(null)
  if (pathname !== '/dashboard' && pathname !== '/automatizaciones') return null
  // El Inicio de Automatiza ya invita a conectar MercadoLibre.
  const lista = avisos.filter(a => a.nivel === 'pronto' && !a.cerrado && !(a.id === 'conectar' && pathname === '/automatizaciones'))
  const a = lista[0]
  if (!a) return null
  const mas = lista.length - 1
  const cerrar = async () => { setEstado('cerrando'); setEstado(await cerrarHoy(a.id) ? null : 'error') }
  const verTodo = () => window.matchMedia('(min-width: 768px)').matches ? window.dispatchEvent(new Event(EVENTO_ABRIR_AVISOS)) : router.push('/novedades')

  return (
    <section aria-label="Aviso de tu cuenta" className="mb-4 flex items-center gap-3 rounded-xl border border-linea bg-tarjeta px-3 py-2.5 shadow-sm">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-atencion-fondo text-atencion-texto"><IconoAviso icono={a.icono} /></span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-texto">
          <span className="sm:hidden">{a.corto ?? a.titulo}</span><span className="hidden sm:inline">{a.titulo}</span>
          {mas > 0 && <button type="button" data-uso="avisos_ver_mas" onClick={verTodo} className="ml-2 text-xs font-normal text-texto-tenue hover:underline">y {mas} más</button>}
        </p>
        {estado === 'error' ? <p role="alert" className="text-xs text-problema-texto">No se pudo cerrar. Intenta de nuevo.</p>
          : a.sinPermiso ? <p className="text-xs text-texto-tenue">Avísale al administrador.</p>
          : a.detalle && <p className="hidden text-xs text-texto-tenue sm:block">{a.detalle}</p>}
      </div>
      {a.accion && (
        <Link href={a.accion.href} data-uso="avisos_tarjeta" className="btn-secondary shrink-0 !px-3 !py-1.5 text-xs">
          {a.accion.corto && <span className="sm:hidden">{a.accion.corto}</span>}
          <span className={a.accion.corto ? 'hidden sm:inline' : ''}>{a.accion.texto}</span>
        </Link>
      )}
      <button type="button" data-uso="avisos_cerrar_hoy" onClick={cerrar} disabled={estado === 'cerrando'} title="Cerrar por hoy" aria-label="Cerrar por hoy"
        className="-mr-1 shrink-0 rounded-md p-1.5 text-texto-apagado hover:bg-relleno hover:text-texto-medio disabled:opacity-50">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </section>
  )
}
