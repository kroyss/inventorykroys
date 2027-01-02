'use client'
import { useState } from 'react'
import type { PreguntaPrevia } from '@/lib/preguntasComprador'

const fecha = (s: string) => new Date(s).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: '2-digit' })

/** Enlace chico "Preguntó antes (n)" que despliega, solo si se toca, las preguntas anteriores del
 *  mismo comprador (con su respuesta). `cargar` las pide recién al abrir; o vienen en `lista`. */
export function PreguntasPrevias({ n, lista, cargar, etiqueta = 'Preguntó antes', destacado = false }: {
  n: number; lista?: PreguntaPrevia[]; cargar?: () => Promise<PreguntaPrevia[]>; etiqueta?: string
  destacado?: boolean   // como etiqueta (fondo celeste) en vez de enlace chico: en la conversación de Mensajes
}) {
  const [abierto, setAbierto] = useState(false)
  const [cargadas, setDatos] = useState<PreguntaPrevia[] | null>(null)
  const datos = lista ?? cargadas
  if (n <= 0) return null
  const alternar = async () => {
    const abrir = !abierto
    setAbierto(abrir)
    if (abrir && !datos && cargar) setDatos(await cargar().catch(() => []))
  }
  return (
    <span className="contents">
      <button type="button" onClick={alternar} title="Preguntas anteriores de este comprador"
        className={destacado
          ? 'whitespace-nowrap rounded-full bg-info-fondo px-2.5 py-0.5 text-xs font-medium text-info-texto-medio ring-1 ring-inset ring-info-linea hover:bg-info-fondo-fuerte'
          : 'text-xs text-info-texto hover:underline underline-offset-2 whitespace-nowrap'}>
        ↺ {etiqueta} ({n}) {abierto ? '▴' : '▾'}
      </button>
      {abierto && (
        <div className="basis-full w-full mt-1 max-h-48 overflow-y-auto rounded-lg border border-linea bg-suave/70 divide-y divide-linea/70 text-xs">
          {!datos ? <p className="px-3 py-2 text-texto-apagado">Cargando…</p> : datos.map(q => (
            <div key={q.id} className="px-3 py-1.5 space-y-0.5">
              <div className="flex items-baseline gap-2 text-texto-apagado">
                <span className="num">{fecha(q.fecha)}</span>
                {q.item_titulo && (q.item_permalink
                  ? <a href={q.item_permalink} target="_blank" rel="noreferrer" className="truncate hover:underline underline-offset-2">{q.item_titulo} ↗</a>
                  : <span className="truncate">{q.item_titulo}</span>)}
              </div>
              <p className="text-texto">{q.texto}</p>
              {q.respuesta && <p className="text-texto-tenue">↳ {q.respuesta}</p>}
            </div>
          ))}
        </div>
      )}
    </span>
  )
}
