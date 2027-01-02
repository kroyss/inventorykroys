'use client'

// Un mensaje de Redes (29-12): texto con enlaces, fotos, audios, videos y archivos a la vista, hora y si llegó o lo leyeron.
import { useState } from 'react'
import type { MensajeFB } from '@/lib/marketplacePC'

const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-VE', { hour: 'numeric', minute: '2-digit' })

/** «Hoy», «Ayer» o la fecha: separa los días de la conversación. */
export function dia(iso: string) {
  const d = new Date(iso), hoy = new Date(), ayer = new Date(); ayer.setDate(hoy.getDate() - 1)
  if (d.toDateString() === hoy.toDateString()) return 'Hoy'
  if (d.toDateString() === ayer.toDateString()) return 'Ayer'
  return d.toLocaleDateString('es-VE', { weekday: 'long', day: 'numeric', month: 'long', ...(d.getFullYear() !== hoy.getFullYear() ? { year: 'numeric' } : {}) })
}

/** Los enlaces se pueden tocar; los muy largos se muestran cortos. */
function ConEnlaces({ texto }: { texto: string }) {
  return <>{texto.split(/(https?:\/\/[^\s<>"]+)/g).map((p, i) => i % 2
    ? <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow" className="break-all underline underline-offset-2">{p.length > 60 ? p.slice(0, 57) + '…' : p}</a>
    : p)}</>
}

/** Con el archivo a la vista sobra el «Una foto» que se guarda como texto: queda solo lo que escribió la persona. */
const sinRotulo = (t: string) => t.split('\n')
  .filter(l => !/^(Una foto|Un video|Un audio( \(escúchalo en WhatsApp\))?|Un archivo(: .*)?|Un sticker)$/.test(l))
  .map(l => l.replace(/^(Una foto|Un video): /, '')).join('\n').trim()

function Adjunto({ m, i }: { m: MensajeFB; i: number }) {
  const [falla, setFalla] = useState(false)
  const a = m.adjuntos[i], url = `/api/chats/adjunto/${m.id}?i=${i}`
  const que = { image: 'La foto', sticker: 'El sticker', audio: 'El audio', video: 'El video', document: 'El archivo' }[a.tipo]
  if (falla) return <p className="rounded-lg bg-velo/5 px-2.5 py-1.5 text-xs">{que} ya no está disponible aquí: ábrelo en la app del celular.</p>
  if (a.tipo === 'image' || a.tipo === 'sticker') return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="block">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={a.tipo === 'image' ? 'Foto del chat' : 'Sticker'} loading="lazy" onError={() => setFalla(true)}
        className={a.tipo === 'image' ? 'max-h-72 min-h-16 min-w-24 rounded-lg object-contain' : 'h-28 w-28 object-contain'} />
    </a>
  )
  if (a.tipo === 'audio') return <audio controls preload="none" src={url} onError={() => setFalla(true)} className="h-10 w-60 max-w-full" />
  if (a.tipo === 'video') return <video controls preload="none" src={url} onError={() => setFalla(true)} className="max-h-72 w-64 max-w-full rounded-lg bg-velo" />
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-10 items-center gap-2 rounded-lg bg-velo/5 px-2.5 py-1.5 text-sm font-medium underline-offset-2 hover:underline">
      <span aria-hidden>📄</span><span className="break-all">{a.nombre ?? 'Archivo'}</span>
    </a>
  )
}

export default function Burbuja({ m, conHora, onAccion }: {
  m: MensajeFB; conHora: boolean; onAccion: (id: number, a: 'reintentar' | 'descartar') => void
}) {
  const fallo = m.estado === 'fallo'
  const claro = m.out && !fallo
  const estado = m.estado === 'pendiente' ? 'En cola…' : m.estado === 'enviando' ? 'Enviando…'
    : m.estado === 'fallo' ? 'No salió'
    : !m.out ? null : m.entrega === 'leido' ? '✓✓ Leído' : m.entrega === 'entregado' ? '✓✓ Entregado' : m.estado === 'enviado' ? '✓ Enviado' : null
  const texto = m.adjuntos.length ? sinRotulo(m.texto) : m.texto
  return (
    <div className={`flex ${m.out ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] space-y-1 rounded-2xl px-3 py-2 text-sm sm:max-w-[75%] ${fallo ? 'border border-problema-linea-media bg-problema-fondo text-problema-texto-fuerte'
        : m.out ? 'bg-chat-propio text-sobre-color' : 'border border-linea bg-tarjeta text-texto-fuerte'}`}>
        {m.adjuntos.map((_, i) => <Adjunto key={i} m={m} i={i} />)}
        {texto && <p className="whitespace-pre-wrap break-words"><ConEnlaces texto={texto} /></p>}
        <p className={`text-[11px] ${claro ? 'text-sobre-color-info' : fallo ? 'text-problema-texto' : 'text-texto-tenue'}`}>
          {conHora ? hora(m.creado_at) : m.fecha_txt ?? new Date(m.creado_at).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}
          {m.out && m.autor && m.autor !== 'Tú' && <> · {m.autor}</>}
          {estado && <> · <span className={fallo ? 'font-medium' : ''}>{estado}</span></>}
        </p>
        {fallo && <>
          {m.error && <p className="text-xs">{m.error}</p>}
          <div className="flex gap-2 pt-0.5">
            <button onClick={() => onAccion(m.id, 'reintentar')} className="min-h-9 rounded-lg border border-problema-linea-media bg-tarjeta px-3 text-xs font-medium hover:bg-problema-fondo-fuerte">Reintentar</button>
            <button onClick={() => onAccion(m.id, 'descartar')} className="min-h-9 rounded-lg px-3 text-xs text-problema-texto hover:bg-problema-fondo-fuerte">Descartar</button>
          </div>
        </>}
        {m.estado === 'pendiente' && (
          <button onClick={() => onAccion(m.id, 'descartar')} className="min-h-9 rounded-lg border border-sobre-color/40 px-3 text-xs text-sobre-color hover:bg-sobre-color/10">No enviar</button>
        )}
      </div>
    </div>
  )
}
