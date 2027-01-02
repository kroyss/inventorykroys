'use client'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import { espacioActual } from '@/lib/espacios'
import { useAvisos } from './Avisos'
import { useNuevo, vistoNuevo } from '@/components/ui/Nuevo'
import { inventarioFase1 } from '@/lib/modulos'

// Íconos de trazo (24x24), heredan el color del texto.
const ICONOS = {
  inventario: <><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3" /><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" /></>,
  automatizaciones: <><rect x="4" y="8" width="16" height="12" rx="2" /><path d="M12 4v4M9 13v1M15 13v1M10 17h4" /></>,
  redes: <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h7A2.5 2.5 0 0 1 16 6.5v4a2.5 2.5 0 0 1-2.5 2.5H9l-3.5 3v-3A2.5 2.5 0 0 1 4 10.5z" /><path d="M16 8.5h1.5A2.5 2.5 0 0 1 20 11v4a2.5 2.5 0 0 1-2.5 2.5V20L14.5 17.5H11a2.5 2.5 0 0 1-2-1" /></>,
  radar: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><path d="M12 12l5.5-5.5" /><circle cx="12" cy="12" r="0.8" fill="currentColor" /></>,
}
function Icono({ de }: { de: keyof typeof ICONOS }) {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONOS[de]}</svg>
  )
}

const NOMBRES = { inventario: 'Inventario', automatizaciones: 'Automatiza', redes: 'Redes' } as const   // 19-10: un solo nombre

// 21-11 (el dueño: «más intuitivo un botón de cambio rápido que un selector»): interruptor de dos partes junto al logo.
// El espacio donde estás va marcado con ícono + nombre; el otro, solo con su ícono (el nombre al pasar el mouse). Un clic cambia, se ve siempre que existe el otro y ocupa casi lo mismo que el menú de antes.
// 05-12 (el dueño): el Radar también va aquí, solo con su ícono, para quien lo tiene (prueba o plan): abre el Radar en otra
// pestaña ya con su sesión (/api/radar/entrar). 05-12: ya no está en el menú de la cuenta.
// Aparece si hay al menos dos lugares a los que ir.
// 14-12 (el dueño): «Redes» va PRIMERO, solo con su ícono: Chats de Instagram y Messenger (módulo chats + permiso ver_chats).
// Punto rojo con mensajes sin abrir; punto verde de «nuevo» hasta que se toca.
export default function EspacioSwitcher({ automatizaciones, inventario, modulos, radar = false, redes = false }: { automatizaciones: boolean; inventario: boolean; modulos: string[]; radar?: boolean; redes?: boolean }) {
  const pathname = usePathname()
  const actual = espacioActual(pathname, modulos)
  const avisos = useAvisos()
  // 03-12: punto verde en Inventario para quien recibió el Inventario Básico (se quita al entrar la primera vez).
  const nuevo = useNuevo('espacio_inventario2')
  const basicoNuevo = nuevo && inventarioFase1({ modulos })
  const radarNuevo = useNuevo('espacio_radar')
  const redesNuevo = useNuevo('chats')
  // 05-12 (el dueño): se quita SOLO al tocar el ícono de Inventario (como el Radar). Antes bastaba con estar en una pantalla
  // del Inventario, y quien venía del Completo (SHOPIT_VE, CONTAORIENTE91) con una pestaña vieja abierta lo perdía sin verlo.
  const urgentesAuto = avisos.preguntas + avisos.mensajes + avisos.negativas
  // 21-11 (el dueño: un «3» gris por guías y calificaciones se leía como urgente): en el interruptor solo un PUNTO ROJO
  // si hay algo urgente (preguntas, mensajes, negativas) y nada en los demás casos (guías, despachos y por calificar
  // tienen su número adentro de Automatiza). El detalle, en la etiqueta al pasar el mouse.
  const partes = [
    avisos.preguntas > 0 && `${avisos.preguntas} pregunta${avisos.preguntas === 1 ? '' : 's'}`,
    avisos.mensajes > 0 && `${avisos.mensajes} mensaje${avisos.mensajes === 1 ? '' : 's'}`,
    avisos.negativas > 0 && `${avisos.negativas} negativa${avisos.negativas === 1 ? '' : 's'}`,
  ].filter(Boolean) as string[]

  // Sin otro espacio al que cambiar, no hay interruptor (la empresa sin inventario solo tiene Automatizaciones).
  // En el celular, al menos se ve dónde estás.
  if ([automatizaciones, inventario, radar, redes].filter(Boolean).length < 2) return (
    <div className="md:hidden flex items-center gap-2 pl-1 text-sm font-semibold text-texto min-w-0">
      <Icono de={actual} /><span className="truncate">{NOMBRES[actual]}</span>
    </div>
  )

  const opciones = [
    ...(redes ? [{ id: 'redes' as const, href: '/chats' }] : []),
    ...(inventario ? [{ id: 'inventario' as const, href: '/dashboard' }] : []),
    ...(automatizaciones ? [{ id: 'automatizaciones' as const, href: '/automatizaciones' }] : []),
  ]

  return (
    <nav aria-label="Espacio" className="flex shrink-0 items-center gap-0.5 rounded-lg bg-relleno p-0.5">
      {opciones.map(o => {
        const activo = actual === o.id
        const urgente = (o.id === 'automatizaciones' && urgentesAuto > 0) || (o.id === 'redes' && avisos.chats > 0)
        const verde = (o.id === 'inventario' && basicoNuevo) || (o.id === 'redes' && redesNuevo)
        const ayuda = o.id === 'redes'
          ? `Redes: WhatsApp, Instagram y Messenger${avisos.chats > 0 ? ` (${avisos.chats} chat${avisos.chats === 1 ? '' : 's'} sin abrir)` : ''}${redesNuevo ? ' · nuevo' : ''}`
          : `${NOMBRES[o.id]}${urgente ? `: ${partes.join(', ')}` : ''}${o.id === 'inventario' && basicoNuevo ? ' (nuevo: se llena solo con tus ventas de MercadoLibre)' : ''}`
        return (
          <Link key={o.id} href={o.href} onClick={o.id === 'inventario' && basicoNuevo ? () => vistoNuevo('espacio_inventario2') : o.id === 'redes' && redesNuevo ? () => vistoNuevo('chats') : undefined} aria-current={activo ? 'page' : undefined} aria-label={activo ? undefined : ayuda}
            className={`group relative flex h-8 items-center gap-1.5 rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-vivo/60 ${
              activo ? 'bg-tarjeta px-2.5 text-texto-fuerte shadow-sm' : 'px-2 text-texto-tenue hover:bg-tarjeta/70 hover:text-texto'}`}>
            <Icono de={o.id} />
            {/* En el celular solo los íconos (el marcado dice dónde estás): con el selector de empresa no entraba. */}
            {activo && <span className="hidden sm:inline">{NOMBRES[o.id]}</span>}
            {!activo && urgente && <span aria-hidden className="absolute right-1 top-1 h-2 w-2 rounded-full bg-problema-vivo ring-2 ring-linea-suave" />}
            {!activo && !urgente && verde && (
              <span aria-hidden className="absolute right-1 top-1 h-2 w-2 rounded-full bg-marca-vivo ring-2 ring-linea-suave" />
            )}
            {!activo && (
              <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-30 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-principal px-2 py-1 text-[11px] font-medium text-sobre-principal opacity-0 shadow-sm transition-opacity delay-100 group-hover:opacity-100 group-focus-visible:opacity-100">
                {ayuda}
              </span>
            )}
          </Link>
        )
      })}
      {radar && (
        <a href="/api/radar/entrar" target="_blank" rel="noopener" onClick={() => vistoNuevo('espacio_radar')}
          aria-label={`Radar de Oportunidades${radarNuevo ? ' (nuevo)' : ''} (abre en otra pestaña)`}
          className="group relative flex h-8 items-center rounded-md px-2 text-texto-tenue transition-colors hover:bg-tarjeta/70 hover:text-texto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-info-vivo/60">
          <Icono de="radar" />
          {/* 05-12 (el dueño): el mismo punto verde que Inventario y Novedades (lime-500, el de «nuevo» del sistema). */}
          {radarNuevo && <span aria-hidden className="absolute right-1 top-1 h-2 w-2 rounded-full bg-marca-vivo ring-2 ring-linea-suave" />}
          <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-30 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-principal px-2 py-1 text-[11px] font-medium text-sobre-principal opacity-0 shadow-sm transition-opacity delay-100 group-hover:opacity-100 group-focus-visible:opacity-100">
            Radar ↗{radarNuevo ? ' (nuevo)' : ''} (abre en otra pestaña)
          </span>
        </a>
      )}
    </nav>
  )
}
