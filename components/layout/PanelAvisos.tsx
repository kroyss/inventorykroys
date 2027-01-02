'use client'
import Link from '@/components/ui/Link'
import type { AvisoCuenta } from '@/lib/avisosCuentaTipos'
import { IconoAviso } from './AvisosCuenta'
import ContactoDudas from './ContactoDudas'
import OfertaAutomatizaciones from './OfertaAutomatizaciones'

// «Tu cuenta» y el pie de «¿Dudas?» del panel de la campana (22-12); los usan el panel de la barra y la página del celular.
const COLOR = { urgente: 'bg-problema-fondo text-problema-texto-suave', pronto: 'bg-atencion-fondo text-atencion-texto', info: 'bg-relleno text-texto-tenue' } as const

export const TituloSeccion = ({ children }: { children: string }) =>
  <h3 className="px-4 pb-1 pt-3 text-xs font-semibold text-texto-tenue">{children}</h3>

export function TuCuenta({ avisos, onIr }: { avisos: AvisoCuenta[]; onIr?: () => void }) {
  if (!avisos.length) return null
  return (
    <section aria-label="Tu cuenta" className="border-b border-linea-suave pb-1">
      <TituloSeccion>Tu cuenta</TituloSeccion>
      <ul>
        {avisos.map(a => (
          <li key={a.id} className="flex gap-3 px-4 py-2.5">
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${COLOR[a.nivel]}`}><IconoAviso icono={a.icono} /></span>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium leading-snug text-texto">{a.titulo}</p>
              {a.detalle && <p className="text-xs leading-snug text-texto-tenue">{a.detalle}</p>}
              {a.creditos && a.creditos.total > 0 && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-relleno" role="img" aria-label={`Quedan ${a.creditos.quedan} de ${a.creditos.total} créditos`}>
                  <div className={`h-full rounded-full ${a.nivel === 'info' ? 'bg-punto' : 'bg-atencion-solido-apagado'}`} style={{ width: `${Math.max(2, Math.min(100, a.creditos.quedan / a.creditos.total * 100))}%` }} />
                </div>
              )}
              {a.accion && <Link href={a.accion.href} onClick={onIr} data-uso="avisos_panel" className="mt-1 inline-block text-xs font-medium text-marca-texto-medio hover:underline">{a.accion.texto} →</Link>}
              {a.sinPermiso && <p className="mt-0.5 text-xs text-texto-tenue">Avísale al administrador.</p>}
              {a.ofertaAutomatizaciones && <div className="mt-1 text-xs text-marca-texto-medio"><OfertaAutomatizaciones hasta={a.ofertaAutomatizaciones} /></div>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function PieDudas({ avisos }: { avisos: AvisoCuenta[] }) {
  return (
    <div className="flex items-center gap-3 border-t border-linea-suave bg-suave px-4 py-2 text-xs text-texto-tenue">
      <ContactoDudas />
      {avisos.some(a => a.id === 'vence') && <span className="ml-auto text-right">Si tu cuenta se pausa, tus datos se conservan.</span>}
    </div>
  )
}
