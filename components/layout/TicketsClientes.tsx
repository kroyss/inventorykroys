'use client'
import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { AdjuntoSoporte } from './AdjuntoSoporte'
import { AdjuntosRespuesta, archivosPegados, cuerpoRespuesta, sumarAdjuntos } from './AdjuntosRespuesta'

// 27-11 (el dueño): los tickets de clientes se responden DESDE el botón de Ayuda, sin salir de la pantalla
// (la bandeja completa sigue en Plataforma → Soporte). Lista de los sin resolver → el caso: conversación, responder,
// marcar resuelto y «Ver como» (entra a la cuenta del cliente en la pantalla donde escribió; al volver, regresa a
// donde estabas con el ticket abierto: VOLVER_TICKET, lo lee VerComoBarra y BurbujaAyuda). Usa las APIs de Plataforma.
export const VOLVER_TICKET = 'soporte_volver_ticket'
export function leerVolverTicket(): { id: number; ruta: string } | null {
  try { const v = sessionStorage.getItem(VOLVER_TICKET); return v ? JSON.parse(v) : null } catch { return null }
}
export function borrarVolverTicket() { try { sessionStorage.removeItem(VOLVER_TICKET) } catch { /* sin almacenamiento */ } }

interface Mensaje { id: number; autor: 'cliente' | 'soporte'; texto: string; adjuntos: string[]; created_at: string }
interface Caso { id: number; origen: string; estado: 'abierto' | 'respondido' | 'resuelto'; pantalla: string | null; updated_at: string
  user_id: number | null; empresa_id: number | null; persona: string | null; empresa: string | null; mensajes: Mensaje[] }
const ORIGEN: Record<string, string> = { sistema: 'Sistema', radar: 'Radar' }
const hora = (s: string) => new Date(s).toLocaleString('es-VE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Caracas' })

export default function TicketsClientes({ inicial, onCambio }: { inicial: number | null; onCambio: () => void }) {
  const { update } = useSession()
  const [casos, setCasos] = useState<Caso[] | null>(null)
  const [abierto, setAbierto] = useState<number | null>(inicial)
  const [texto, setTexto] = useState('')
  const [archivos, setArchivos] = useState<File[]>([])
  const [enviando, setEnviando] = useState(false)
  const [entrando, setEntrando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cargar = useCallback(async () => {
    const r = await fetch('/api/plataforma/casos-soporte?tickets=1', { cache: 'no-store' }).catch(() => null)
    const d = await r?.json().catch(() => null)
    setCasos(d?.casos ?? [])
  }, [])
  useEffect(() => { void cargar() }, [cargar])

  async function responder(id: number) {
    if ((!texto.trim() && !archivos.length) || enviando) return
    setEnviando(true); setError(null)
    const r = await fetch(`/api/plataforma/casos-soporte/${id}`, cuerpoRespuesta(texto, archivos)).catch(() => null)
    const d = await r?.json().catch(() => null)
    setEnviando(false)
    if (!r?.ok) { setError(d?.error ?? 'No se pudo enviar'); return }
    setTexto(''); setArchivos([]); await cargar(); onCambio()
  }
  async function resolver(id: number) {
    await fetch(`/api/plataforma/casos-soporte/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'resuelto' }) }).catch(() => {})
    setAbierto(null); await cargar(); onCambio()
  }
  async function verComo(c: Caso) {
    if (!c.empresa_id || !c.user_id) return
    setEntrando(true)
    try { sessionStorage.setItem(VOLVER_TICKET, JSON.stringify({ id: c.id, ruta: location.pathname + location.search })) } catch { /* sin almacenamiento */ }
    await update({ soporte: { empresaId: c.empresa_id, usuarioId: c.user_id } }).catch(() => null)
    window.location.assign(c.pantalla && c.pantalla.startsWith('/') && !c.pantalla.startsWith('/plataforma') ? c.pantalla : '/')
  }

  if (!casos) return <p className="text-texto-tenue">Cargando tickets…</p>
  const caso = casos.find(c => c.id === abierto)
  if (caso) return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => { setAbierto(null); setError(null); setArchivos([]) }} className="py-1 text-xs text-texto-tenue hover:text-texto">← Tickets de clientes</button>
        {caso.empresa_id && caso.user_id && caso.origen === 'sistema' && (
          <button onClick={() => verComo(caso)} disabled={entrando}
            className="rounded-full border border-linea-control px-2.5 py-1 text-xs font-medium text-texto-medio hover:border-marca-vivo hover:text-texto-fuerte disabled:opacity-60">
            {!entrando && <svg viewBox="0 0 24 24" className="mr-1 inline h-3.5 w-3.5 -mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>}
            {entrando ? 'Entrando…' : 'Ver como'}
          </button>
        )}
      </div>
      <div className="rounded-lg bg-suave px-3 py-2 text-xs text-texto-tenue">
        <p className="font-medium text-texto">{caso.empresa ?? 'Sin empresa'} · {caso.persona ?? 'Cliente'}</p>
        <p className="truncate">Caso #{caso.id} · {ORIGEN[caso.origen] ?? caso.origen}{caso.pantalla ? ` · ${caso.pantalla}` : ''} · {caso.estado === 'abierto' ? 'por responder' : 'respondido'}</p>
      </div>
      {caso.mensajes.map(m => (
        <div key={m.id} className={m.autor === 'soporte' ? 'ml-auto max-w-[88%]' : 'max-w-[92%]'}>
          <div className={`rounded-2xl px-3 py-2 space-y-1 whitespace-pre-wrap break-words ${m.autor === 'soporte' ? 'rounded-br-sm bg-principal text-sobre-principal' : 'rounded-bl-sm bg-relleno text-texto'}`}>
            {m.texto}
            {m.adjuntos.map(a => <AdjuntoSoporte key={a} casoId={caso.id} archivo={a} oscuro={m.autor === 'soporte'} />)}
          </div>
          <p className={`mt-0.5 text-[11px] text-texto-apagado ${m.autor === 'soporte' ? 'text-right' : ''}`}>{m.autor === 'soporte' ? 'Tú · ' : ''}{hora(m.created_at)}</p>
        </div>
      ))}
      <div className="sticky -bottom-3 -mx-4 -mb-3 space-y-2 border-t border-linea-suave bg-tarjeta px-4 py-3">
        <textarea value={texto} onChange={e => setTexto(e.target.value)} rows={2} maxLength={4000} placeholder="Escribe la respuesta…"
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) void responder(caso.id) }}
          onPaste={e => { const p = archivosPegados(e); if (p.length) { e.preventDefault(); const r = sumarAdjuntos(archivos, p); setArchivos(r.lista); setError(r.error) } }}
          className="w-full rounded-lg border border-linea-control px-3 py-2 text-base sm:text-sm focus:outline-none focus:border-marca-solido focus:ring-2 focus:ring-marca-linea-fuerte/40" />
        <AdjuntosRespuesta archivos={archivos} onCambio={setArchivos} onError={setError} disabled={enviando} />
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => resolver(caso.id)} className="btn-secondary text-xs">✓ Marcar resuelto</button>
          <button onClick={() => responder(caso.id)} disabled={enviando || (!texto.trim() && !archivos.length)} className="btn-primary text-sm">{enviando ? 'Enviando…' : 'Responder'}</button>
        </div>
        {error && <p className="text-problema-texto-suave text-xs">{error}</p>}
      </div>
    </div>
  )
  const porResponder = casos.filter(c => c.estado === 'abierto').length
  return (
    <div className="space-y-1.5">
      <p className="font-medium text-texto">Tickets de clientes{porResponder > 0 && <span className="ml-1.5 text-xs font-semibold text-problema-texto-suave">· {porResponder} por responder</span>}</p>
      {!casos.length && <p className="rounded-lg bg-suave px-3 py-4 text-center text-xs text-texto-tenue">No hay tickets abiertos.</p>}
      {casos.map(c => {
        const ult = c.mensajes[c.mensajes.length - 1]
        return (
          <button key={c.id} onClick={() => { setAbierto(c.id); setError(null) }}
            className={`block w-full text-left rounded-lg border px-3 py-2 hover:border-marca-linea-fuerte ${c.estado === 'abierto' ? 'border-problema-linea bg-problema-fondo/40' : 'border-linea'}`}>
            <span className="flex items-center justify-between gap-2 text-xs text-texto-tenue">
              <span className="truncate">#{c.id} · {c.empresa ?? 'Sin empresa'} · {hora(c.updated_at)}</span>
              <span className={c.estado === 'abierto' ? 'font-semibold text-problema-texto-suave shrink-0' : 'text-marca-texto shrink-0'}>{c.estado === 'abierto' ? '● por responder' : 'respondido'}</span>
            </span>
            <span className="mt-0.5 block truncate text-texto">{ult?.autor === 'soporte' ? `Tú: ${ult.texto}` : ult?.texto || 'Captura'}</span>
          </button>
        )
      })}
    </div>
  )
}
