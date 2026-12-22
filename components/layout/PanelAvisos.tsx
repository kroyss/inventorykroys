'use client'
import Link from '@/components/ui/Link'
import type { AvisoCuenta } from '@/lib/avisosCuentaTipos'
import { IconoAviso } from './AvisosCuenta'
import ContactoDudas from './ContactoDudas'
import OfertaAutomatizaciones from './OfertaAutomatizaciones'

// «Tu cuenta» y el pie de «¿Dudas?» del panel de la campana (22-12); los usan el panel de la barra y la página del celular.
const COLOR = { urgente: 'bg-red-50 text-red-600', pronto: 'bg-amber-50 text-amber-700', info: 'bg-neutral-100 text-neutral-500' } as const

export const TituloSeccion = ({ children }: { children: string }) =>
  <h3 className="px-4 pb-1 pt-3 text-xs font-semibold text-neutral-500">{children}</h3>

export function TuCuenta({ avisos, onIr }: { avisos: AvisoCuenta[]; onIr?: () => void }) {
  if (!avisos.length) return null
  return (
    <section aria-label="Tu cuenta" className="border-b border-neutral-100 pb-1">
      <TituloSeccion>Tu cuenta</TituloSeccion>
      <ul>
        {avisos.map(a => (
          <li key={a.id} className="flex gap-3 px-4 py-2.5">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${COLOR[a.nivel]}`}><IconoAviso icono={a.icono} /></span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium leading-snug text-neutral-800">{a.titulo}</p>
              {a.detalle && <p className="text-xs leading-snug text-neutral-500">{a.detalle}</p>}
              {a.creditos && a.creditos.total > 0 && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-neutral-100" role="img" aria-label={`Quedan ${a.creditos.quedan} de ${a.creditos.total} créditos`}>
                  <div className={`h-full rounded-full ${a.nivel === 'info' ? 'bg-neutral-400' : 'bg-amber-400'}`} style={{ width: `${Math.max(2, Math.min(100, a.creditos.quedan / a.creditos.total * 100))}%` }} />
                </div>
              )}
              {a.accion && <Link href={a.accion.href} onClick={onIr} data-uso="avisos_panel" className="mt-1 inline-block text-xs font-medium text-lime-800 hover:underline">{a.accion.texto} →</Link>}
              {a.sinPermiso && <p className="mt-0.5 text-xs text-neutral-500">Avísale al administrador.</p>}
              {a.ofertaAutomatizaciones && <div className="mt-1 text-xs text-lime-800"><OfertaAutomatizaciones hasta={a.ofertaAutomatizaciones} /></div>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function PieDudas({ avisos }: { avisos: AvisoCuenta[] }) {
  return (
    <div className="flex items-center gap-3 border-t border-neutral-100 bg-neutral-50 px-4 py-2 text-xs text-neutral-500">
      <ContactoDudas />
      {avisos.some(a => a.id === 'vence') && <span className="ml-auto text-right">Si tu cuenta se pausa, tus datos se conservan.</span>}
    </div>
  )
}
