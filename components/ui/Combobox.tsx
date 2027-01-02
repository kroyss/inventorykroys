'use client'
import { useState, useRef, useEffect } from 'react'

export interface ComboOption { id: number; name: string }

/**
 * Campo libre con autocompletado (estilo legacy): se escribe libremente, sugiere
 * coincidencias de `options` al escribir y permite seleccionar una; si el texto no
 * coincide con ninguna, se conserva tal cual (id = null) para crear al guardar.
 *
 * onChange entrega (name, id): id != null cuando se eligió una opción existente.
 */
export function Combobox({
  value, onChange, options, placeholder, allowCreate = true, className, onDelete,
  onCreate, createLabel = 'Crear', autoFocus, sinResultados,
}: {
  value: string
  onChange: (name: string, id: number | null) => void
  options: ComboOption[]
  placeholder?: string
  allowCreate?: boolean
  className?: string
  /** Si se provee, cada opción existente muestra una "x" para eliminarla. */
  onDelete?: (opt: ComboOption) => void
  /** Si se provee, al pulsar la opción de crear se ejecuta (además de cerrar). */
  onCreate?: (name: string) => void
  /** Verbo de la opción de crear (ej. "Crear", "Agregar", "Guardar"). */
  createLabel?: string
  autoFocus?: boolean
  /** Texto cuando lo escrito no coincide con ninguna opción (o no hay opciones). Sin él no se muestra nada. */
  sinResultados?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h)
    return () => document.removeEventListener('mousedown', h)
  }, [])

  const q = value.trim().toLowerCase()
  const matches = q ? options.filter(o => o.name.toLowerCase().includes(q)) : options
  const exact = options.some(o => o.name.toLowerCase() === q)
  const showCreate = allowCreate && q.length > 0 && !exact

  return (
    <div ref={ref} className="relative">
      <input
        value={value}
        onChange={e => { onChange(e.target.value, null); setOpen(true) }}
        onFocus={() => setOpen(true)}
        autoFocus={autoFocus}
        placeholder={placeholder}
        autoComplete="off"
        className={className ?? 'w-full border border-linea-control rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco'}
      />
      {open && sinResultados && matches.length === 0 && !showCreate && (q.length > 0 || options.length === 0) && (
        <div className="absolute z-20 w-full mt-1 rounded-lg border border-linea bg-tarjeta px-3 py-2 text-xs text-texto-tenue shadow-lg">{sinResultados}</div>
      )}
      {open && (matches.length > 0 || showCreate) && (
        <div className="absolute z-20 w-full mt-1 bg-tarjeta border border-linea rounded-lg shadow-lg max-h-52 overflow-y-auto">
          {matches.slice(0, 30).map(o => (
            <div key={o.id} className="flex items-center hover:bg-suave group">
              <button type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => { onChange(o.name, o.id); setOpen(false) }}
                className="flex-1 text-left px-3 py-2 text-sm">
                {o.name}
              </button>
              {onDelete && (
                <button type="button" title="Eliminar"
                  onMouseDown={e => e.preventDefault()}
                  onClick={e => { e.stopPropagation(); onDelete(o) }}
                  className="px-2 py-2 text-texto-minimo hover:text-problema-texto-suave text-sm">
                  ✕
                </button>
              )}
            </div>
          ))}
          {showCreate && (
            <button type="button"
              onMouseDown={e => e.preventDefault()}
              onClick={() => { onCreate?.(value.trim()); setOpen(false) }}
              className="w-full text-left px-3 py-2 text-sm text-listo-texto hover:bg-listo-fondo border-t border-linea-suave">
              + {createLabel} «{value.trim()}»
            </button>
          )}
        </div>
      )}
    </div>
  )
}
