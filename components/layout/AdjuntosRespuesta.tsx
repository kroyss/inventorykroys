'use client'
// Adjuntos en la respuesta del dueño a un caso de soporte (16-12-2026): Asistencia al cliente (TicketsClientes) y
// Plataforma → Soporte. Mismos límites que el cliente en la burbuja (lib/soporte.ts: 3 archivos, 5 MB, PNG/JPG/WEBP/PDF).
// Lo que no se acepta se avisa en pantalla (no se descarta en silencio).
import { useRef } from 'react'

export const MAX_ADJ = 3
const MAX_MB = 5
const TIPOS = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf']

/** Suma archivos a la lista; devuelve la nueva lista y, si algo no entró, el motivo. */
export function sumarAdjuntos(actuales: File[], nuevos: File[]): { lista: File[]; error: string | null } {
  const lista = [...actuales]
  const malos: string[] = []
  for (const f of nuevos) {
    if (!TIPOS.includes(f.type)) { malos.push(`«${f.name || 'archivo'}»: solo imágenes (PNG, JPG, WEBP) o PDF`); continue }
    if (f.size > MAX_MB * 1024 * 1024) { malos.push(`«${f.name || 'archivo'}» pesa más de ${MAX_MB} MB`); continue }
    if (lista.length >= MAX_ADJ) { malos.push(`máximo ${MAX_ADJ} archivos`); break }
    lista.push(f)
  }
  return { lista, error: malos.length ? `No se agregó: ${malos.join(' · ')}` : null }
}

/** Imágenes pegadas con Ctrl+V en la caja de texto. */
export function archivosPegados(e: React.ClipboardEvent): File[] {
  return [...e.clipboardData.files]
}

/** Botón «Adjuntar» (clip) + los archivos elegidos con su ✕. */
export function AdjuntosRespuesta({ archivos, onCambio, onError, disabled }: {
  archivos: File[]; onCambio: (l: File[]) => void; onError: (e: string | null) => void; disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button type="button" onClick={() => input.current?.click()} disabled={disabled || archivos.length >= MAX_ADJ}
        className="btn-secondary gap-1.5 px-2.5 py-1 text-xs" title={`Adjuntar imágenes o PDF (hasta ${MAX_ADJ}, ${MAX_MB} MB c/u). También puedes pegarlas con Ctrl+V`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0">
          <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
        </svg>
        Adjuntar
      </button>
      <input ref={input} type="file" multiple accept={TIPOS.join(',')} className="hidden"
        onChange={e => { const r = sumarAdjuntos(archivos, [...(e.target.files ?? [])]); onCambio(r.lista); onError(r.error); e.target.value = '' }} />
      {archivos.map((f, i) => (
        <span key={`${f.name}-${i}`} className="inline-flex max-w-[12rem] items-center gap-1 rounded-full bg-neutral-100 py-0.5 pl-2 pr-1 text-xs text-neutral-700">
          <span className="truncate">{f.type === 'application/pdf' ? 'PDF' : 'Imagen'} · {f.name || 'pegada'}</span>
          <button type="button" onClick={() => { onCambio(archivos.filter((_, j) => j !== i)); onError(null) }}
            className="rounded-full px-1 text-neutral-400 hover:bg-neutral-200 hover:text-neutral-800" aria-label={`Quitar ${f.name}`}>✕</button>
        </span>
      ))}
    </div>
  )
}

/** Arma el envío: multipart si hay archivos (la API acepta las dos formas). */
export function cuerpoRespuesta(texto: string, archivos: File[]): RequestInit {
  if (!archivos.length) return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto }) }
  const f = new FormData()
  f.set('texto', texto)
  for (const a of archivos) f.append('archivos', a, a.name || 'captura.png')
  return { method: 'POST', body: f }
}
