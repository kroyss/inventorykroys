'use client'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'
import { useEffect, useRef, useState } from 'react'
import { espacioDe } from '@/lib/espacios'
import { Nuevo, type ClaveNuevo } from '@/components/ui/Nuevo'

interface Props {
  nombre: string
  rol: 'admin' | 'user'
  empresa: string | null
  ajustes: boolean
  usuarios?: boolean   // 13-11: ya no se usa (Usuarios vive en Mi cuenta → Mi equipo)
  plataforma: boolean
  demo?: boolean
  miPlan?: boolean
  /** Días que le quedan al plan o a la prueba (null = no vence); con 5 o menos, Mi plan avisa. */
  planQuedan?: number | null
  miIA?: boolean
  /** 12-11: la cuenta tiene Radar → «Radar ↗» entra directo, sin volver a escribir la clave (/api/radar/entrar). */
  radar?: boolean
}

// Menú de la cuenta (arriba a la derecha): lo que se toca poco (Ajustes, Usuarios,
// Plataforma) y Cerrar sesión, para que la barra quede solo con el trabajo del día.
export default function UserMenu({ nombre, rol, empresa, ajustes, plataforma, demo, miPlan = false, planQuedan = null, miIA = false, radar = false }: Props) {
  const pathname = usePathname()
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAbierto(false) }
    document.addEventListener('mousedown', fuera)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fuera); document.removeEventListener('keydown', esc) }
  }, [abierto])

  const iniciales = nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?'
  const avisoPlan = miPlan && planQuedan != null && planQuedan <= 5
    ? { t: planQuedan < 0 ? 'vencido' : planQuedan === 0 ? 'vence hoy' : planQuedan === 1 ? 'vence mañana' : `vence en ${planQuedan} días`, rojo: planQuedan <= 1 }
    : null
  const links = [
    // Mi plan primero (28-11, el dueño: es por donde se paga); con aviso cuando vence pronto.
    miPlan     && { href: '/mi-plan',    label: 'Mi plan', aviso: avisoPlan },
    // Mi cuenta (13-11; 28-11 una sola página): datos, clave, avisos de Telegram (antes «Mis avisos» aquí), negocio y equipo.
    { href: '/mi-cuenta', label: 'Mi cuenta' },
    // Ajustes es del inventario (tasa, exceso, categorías): en Automatizaciones cada herramienta tiene los suyos adentro.
    ajustes && espacioDe(pathname) === 'inventario' && { href: '/tasas', label: 'Ajustes' },
    // Pagos ME (28-11, el dueño: «no se entiende y está repetido»): ya no va aquí. Con inventario, la conexión se abre en
    // Ventas → Por confirmar (⚙ Conexión) y el historial con «Historial de pagos ME» en esa misma línea.
    // Mi plan (02-11, mig. 141): el admin de un cliente ve su plan y reporta el pago.
    // Mi IA (06-11): la misma página que en Preguntas y Mensajes.
    miIA       && { href: '/mi-ia',      label: 'Mi IA', nuevo: 'mi_ia' as const },
    plataforma && { href: '/plataforma', label: 'Plataforma' },
    demo       && { href: '/demo',       label: 'Demo · restaurar' },
  ].filter(Boolean) as { href: string; label: string; nuevo?: ClaveNuevo; aviso?: { t: string; rojo: boolean } | null }[]
  const fila = 'block px-3 py-2 rounded-md text-sm transition-colors'

  return (
    <div ref={caja} className="relative shrink-0">
      <button type="button" onClick={() => setAbierto(a => !a)} aria-haspopup="menu" aria-expanded={abierto} title={nombre}
        className={`flex items-center gap-1 pl-1 pr-1 py-1 rounded-lg transition-colors ${abierto ? 'bg-neutral-100' : 'hover:bg-neutral-100'}`}>
        <span className="relative w-7 h-7 rounded-full bg-neutral-900 text-white text-[11px] font-semibold flex items-center justify-center">
          {iniciales}
          {avisoPlan && <span className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${avisoPlan.rojo ? 'bg-red-500' : 'bg-amber-400'}`} title={`Tu plan ${avisoPlan.t}`} />}
        </span>
        <svg viewBox="0 0 24 24" className={`w-4 h-4 text-neutral-400 transition-transform ${abierto ? 'rotate-180' : ''}`}
          fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {abierto && (
        <div role="menu" className="absolute right-0 top-full mt-1.5 w-60 bg-white border border-neutral-200 rounded-xl shadow-lg p-1.5 z-30">
          <div className="px-3 pt-1.5 pb-2">
            <p className="text-sm font-semibold text-neutral-800 truncate">{nombre}</p>
            <p className="text-xs text-neutral-500 truncate">
              {rol === 'admin' ? 'Administrador' : 'Usuario'}{empresa ? ` · ${empresa}` : ''}
            </p>
          </div>
          {links.length > 0 && <div className="my-1 border-t border-neutral-100" />}
          {links.map(l => (
            <Link key={l.href} href={l.href} role="menuitem" onClick={() => setAbierto(false)}
              className={`${fila} ${pathname.startsWith(l.href) ? 'bg-neutral-100 text-neutral-900 font-medium' : 'text-neutral-700 hover:bg-neutral-50'}`}>
              {l.label}{l.nuevo && <Nuevo clave={l.nuevo} />}
              {l.aviso && <span className={`ml-2 rounded-full px-1.5 py-px text-[11px] font-semibold ${l.aviso.rojo ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{l.aviso.t}</span>}
            </Link>
          ))}
          {radar && (
            <a href="/api/radar/entrar" target="_blank" rel="noopener" role="menuitem" onClick={() => setAbierto(false)}
              title="Abre el Radar en otra pestaña, ya con tu sesión" className={`${fila} flex items-center justify-between text-neutral-700 hover:bg-neutral-50`}>
              Radar
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" strokeWidth={2}
                strokeLinecap="round" strokeLinejoin="round" aria-label="Abre otra aplicación"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
            </a>
          )}
          <div className="my-1 border-t border-neutral-100" />
          <button type="button" role="menuitem" onClick={() => signOut({ callbackUrl: '/login' })}
            className={`${fila} w-full text-left text-neutral-700 hover:bg-neutral-50`}>
            Cerrar sesión
          </button>
        </div>
      )}
    </div>
  )
}
