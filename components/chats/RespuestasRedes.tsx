'use client'

// Respuestas rápidas de Redes (29-12, /api/chats/respuestas): se tocan o se buscan escribiendo «/» y quedan en el cuadro
// para revisarlas; nada se envía solo. {nombre} se cambia por el primer nombre del cliente.
import { useEffect, useMemo, useRef, useState } from 'react'

export interface RespuestaRapida { id: string; titulo: string; texto: string }

/** Primer nombre del cliente, si se sabe («Pedro Taller (+58…)» → Pedro; un número o un @usuario → nada). */
export function primerNombre(comprador: string) {
  const n = comprador.replace(/\s*\(.*$/, '').trim()
  return !n || /^[+@\d]/.test(n) || /^Cliente de /i.test(n) ? '' : n.split(/\s+/)[0]
}
export const conNombre = (texto: string, comprador: string) => {
  const n = primerNombre(comprador)
  return texto.replace(/(\s*)\{nombre\}/gi, (_, sp: string) => n ? sp + n : '').trimStart()
}
const plano = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export default function RespuestasRedes({ lista, editable, filtro, textoActual, onUsar, onGuardar, onCerrar }: {
  lista: RespuestaRapida[]; editable: boolean
  filtro: string   // lo escrito después de «/»
  textoActual: string; onUsar: (r: RespuestaRapida) => void; onGuardar: (l: RespuestaRapida[]) => Promise<boolean>; onCerrar: () => void
}) {
  const [editando, setEditando] = useState<RespuestaRapida | null>(null)
  const [borrar, setBorrar] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const visibles = useMemo(() => {
    const q = plano(filtro.trim())
    return q ? lista.filter(r => plano(`${r.titulo} ${r.texto}`).includes(q)) : lista
  }, [lista, filtro])
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', t); return () => document.removeEventListener('keydown', t)
  }, [onCerrar])

  const guardar = async (l: RespuestaRapida[]) => {
    setGuardando(true)
    const ok = await onGuardar(l)
    setGuardando(false)
    if (ok) { setEditando(null); setBorrar(null) }
  }
  const chico = 'min-h-9 rounded-lg px-2.5 text-xs text-neutral-600 hover:bg-neutral-100'

  return (
    <div ref={caja} className="mb-2 rounded-xl border border-neutral-200 bg-white shadow-sm" role="group" aria-label="Respuestas rápidas">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-100 py-1 pl-3 pr-1">
        <p className="text-xs font-medium text-neutral-700">{editando ? (editando.id ? 'Editar respuesta rápida' : 'Nueva respuesta rápida') : 'Respuestas rápidas'}</p>
        <div className="flex items-center">
          {editable && !editando && <button type="button" data-uso="redes_respuesta_nueva" className={`${chico} font-medium text-[#1265cf]`}
            onClick={() => setEditando({ id: '', titulo: '', texto: textoActual.startsWith('/') ? '' : textoActual })}>+ Nueva</button>}
          <button type="button" onClick={onCerrar} aria-label="Cerrar respuestas rápidas" className="h-9 w-9 rounded-lg text-neutral-500 hover:bg-neutral-100">✕</button>
        </div>
      </div>
      {editando ? (
        <form className="space-y-2 p-3" onSubmit={e => {
          e.preventDefault()
          const r = { ...editando, id: editando.id || `r_${Date.now().toString(36)}` }
          guardar(editando.id ? lista.map(x => x.id === r.id ? r : x) : [...lista, r])
        }}>
          <input value={editando.titulo} onChange={e => setEditando({ ...editando, titulo: e.target.value })} maxLength={40} required autoFocus
            aria-label="Nombre corto" placeholder="Nombre corto" className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm" />
          <textarea value={editando.texto} onChange={e => setEditando({ ...editando, texto: e.target.value })} maxLength={2000} required rows={3}
            aria-label="Texto de la respuesta" placeholder="Texto de la respuesta" className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className={chico} onClick={() => setEditando({ ...editando, texto: `${editando.texto}${editando.texto && !/\s$/.test(editando.texto) ? ' ' : ''}{nombre}` })}>
              + Nombre del cliente</button>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditando(null)} className="btn-secondary text-sm">Cancelar</button>
              <button type="submit" disabled={guardando || !editando.titulo.trim() || !editando.texto.trim()} className="btn-primary text-sm">{guardando ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
        </form>
      ) : visibles.length === 0 ? (
        <p className="px-3 py-3 text-sm text-neutral-500">
          {lista.length ? 'Ninguna coincide con lo que escribiste.' : editable ? 'Guarda aquí lo que respondes seguido (precio, horario, cómo pagar) y úsalo con un toque.'
            : 'Todavía no hay respuestas rápidas. Las crea un administrador.'}
        </p>
      ) : (
        <ul className="max-h-52 divide-y divide-neutral-100 overflow-y-auto">
          {visibles.map(r => (
            <li key={r.id} className="flex items-center gap-1 pr-1">
              <button type="button" onClick={() => onUsar(r)} data-uso="redes_respuesta_usar" className="min-w-0 flex-1 px-3 py-2 text-left hover:bg-neutral-50">
                <span className="block text-sm font-medium text-neutral-900">{r.titulo}</span>
                <span className="block truncate text-xs text-neutral-500">{r.texto}</span>
              </button>
              {editable && (borrar === r.id ? <>
                <button type="button" disabled={guardando} onClick={() => guardar(lista.filter(x => x.id !== r.id))} className="min-h-9 rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white">Eliminar</button>
                <button type="button" onClick={() => setBorrar(null)} className={chico}>No</button>
              </> : <>
                <button type="button" onClick={() => setEditando(r)} aria-label={`Editar ${r.titulo}`} className={chico}>Editar</button>
                <button type="button" onClick={() => setBorrar(r.id)} aria-label={`Eliminar ${r.titulo}`} className={chico}>✕</button>
              </>)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
