'use client'
// Adjunto de un caso de soporte (16-12-2026, el dueño): las capturas se ven como miniatura y se agrandan ENCIMA de la
// pantalla (sin abrir otra pestaña); el PDF sigue abriendo aparte. Lo usan la burbuja del cliente (BurbujaAyuda),
// Asistencia al cliente (TicketsClientes) y Plataforma → Soporte, para mensajes viejos y nuevos.
import { useState } from 'react'
import { useEscape } from '@/components/ui/useEscape'

export function AdjuntoSoporte({ casoId, archivo, oscuro = false }: { casoId: number; archivo: string; oscuro?: boolean }) {
  const [grande, setGrande] = useState(false)
  const url = `/api/soporte/adjunto?caso=${casoId}&archivo=${encodeURIComponent(archivo)}`
  if (archivo.endsWith('.pdf')) {
    return (
      <a href={url} target="_blank" rel="noreferrer"
        className={`block text-xs underline underline-offset-2 ${oscuro ? 'text-lime-300' : 'text-lime-800'}`}>PDF adjunto ↗</a>
    )
  }
  return (
    <>
      <button type="button" onClick={() => setGrande(true)} title="Ver la captura" aria-label="Ver la captura"
        className="mt-1 block overflow-hidden rounded-lg border border-neutral-200 bg-white transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-lime-400">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="Captura" loading="lazy" className="max-h-40 w-auto max-w-full object-contain" />
      </button>
      {grande && <VisorImagen url={url} onCerrar={() => setGrande(false)} />}
    </>
  )
}

function VisorImagen({ url, onCerrar }: { url: string; onCerrar: () => void }) {
  useEscape(true, onCerrar)
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Captura"
      onClick={e => { if (e.target === e.currentTarget) onCerrar() }}>
      <button type="button" onClick={onCerrar} aria-label="Cerrar"
        className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-2xl leading-none text-white hover:bg-white/20">×</button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="Captura" className="max-h-[90vh] max-w-full rounded-lg bg-white object-contain shadow-2xl" />
    </div>
  )
}
