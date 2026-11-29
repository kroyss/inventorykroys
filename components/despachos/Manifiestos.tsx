'use client'
import { useState } from 'react'
import { Ventana } from '@/components/ui/Ventana'

/** Transportistas con manifiesto propio (van a lugares distintos). «Otra agencia» se suma cuando exista. */
export type TransportistaManifiesto = 'ZOOM' | 'TEALCA'

const NOMBRE: Record<TransportistaManifiesto, string> = { ZOOM: 'Zoom', TEALCA: 'Tealca' }

/** Arma la lista a partir de lo que trae cada jornada (tiene_manifiesto = Zoom, tiene_manifiesto_tealca = Tealca). */
export function manifiestosDe(j: { tiene_manifiesto: boolean; tiene_manifiesto_tealca: boolean }): TransportistaManifiesto[] {
  return [...(j.tiene_manifiesto ? ['ZOOM' as const] : []), ...(j.tiene_manifiesto_tealca ? ['TEALCA' as const] : [])]
}

// Baja el PDF verificando antes que exista (si no, muestra el error en vez de bajar un JSON).
async function bajarPdf(href: string): Promise<string | null> {
  const res = await fetch(href)
  if (!res.ok) {
    const b = await res.json().catch(() => ({}))
    return b.error ?? `Error ${res.status}`
  }
  const blob = await res.blob()
  const cd = res.headers.get('Content-Disposition') ?? ''
  const nombre = decodeURIComponent(cd.match(/filename="([^"]+)"/)?.[1] ?? 'manifiesto.pdf')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nombre
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return null
}

/** 29-11: un solo botón «Manifiestos» por jornada cerrada; abre una ventana chica con los que se
 *  generaron ese día para bajar el que haga falta. Cerrar la jornada ya no baja nada solo. */
export function BotonManifiestos({ jornadaId, transportistas, className = '' }: {
  jornadaId: number; transportistas: TransportistaManifiesto[]; className?: string
}) {
  const [abierta, setAbierta] = useState(false)
  const [bajando, setBajando] = useState<TransportistaManifiesto | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (transportistas.length === 0) return null

  const bajar = async (t: TransportistaManifiesto) => {
    setBajando(t); setError(null)
    const err = await bajarPdf(`/api/despachos/jornadas/${jornadaId}/manifiesto?transportista=${t}`)
    setBajando(null)
    if (err) setError(err)
  }

  return (
    <>
      <button type="button" onClick={() => { setError(null); setAbierta(true) }} className={`btn-secondary text-xs ${className}`}>
        Manifiestos{transportistas.length > 1 ? ` (${transportistas.length})` : ''}
      </button>
      {abierta && (
        <Ventana titulo={`Manifiestos de la jornada #${jornadaId}`} onCerrar={() => setAbierta(false)}>
          <p className="text-sm text-neutral-600">
            {transportistas.length > 1
              ? 'Uno por transportista: cada uno va a un lugar distinto. Baja el que necesites.'
              : 'Ese día solo hubo envíos por ' + NOMBRE[transportistas[0]] + '.'}
          </p>
          <div className="space-y-2">
            {transportistas.map(t => (
              <div key={t} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 px-3 py-2">
                <span className="text-sm font-medium text-neutral-800">Manifiesto {NOMBRE[t]}</span>
                <button type="button" onClick={() => bajar(t)} disabled={bajando !== null} className="btn-primary text-xs">
                  {bajando === t ? 'Bajando…' : '↓ Bajar PDF'}
                </button>
              </div>
            ))}
          </div>
          {error && <p className="text-sm text-red-700">{error}</p>}
        </Ventana>
      )}
    </>
  )
}
