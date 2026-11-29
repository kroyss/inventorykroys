'use client'
// «Otra agencia» (29-11, el dueño · mig 200): ventas que salen por MRW, Domesa u otra agencia (cobro a destino o
// pagado en origen). En la cabecera de Mensajes:
//   - sin pedido y con la venta disponible → enlace «Otra agencia» (texto, como Ver ME);
//   - con pedido → su estado «MRW · cobro a destino» (clic = corregir, hasta que se imprima).
// La ventana pide la agencia (campo aparte, con sugerencias), los datos de envío tal cual, cobro a destino / pagado en
// origen y el comprobante: una imagen del chat o un archivo (lo que mandó por WhatsApp). En Por confirmar se usa la
// misma ventana para corregir.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Ventana } from '@/components/ui/Ventana'
import { tieneModulo } from '@/lib/modulos'

type Cobro = 'destino' | 'origen'
interface Pedido { id: number; agencia: string; cobro: Cobro; datos: string; verificacion: 'pendiente' | 'valido' | 'invalido'; impresa: boolean; comprobante: boolean }
interface Estado { disponible: boolean; motivo: string | null; pedido: Pedido | null; sugerencias: string[] }
export interface AdjuntoChat { archivo: string; nombre: string; tipo: string | null }

const COBRO: Record<Cobro, string> = { destino: 'cobro a destino', origen: 'pagado en origen' }
const esImagen = (a: AdjuntoChat) => /\.(jpe?g|png|webp|gif)$/i.test(a.archivo) || (a.tipo ?? '').startsWith('image/')
const esComprobante = (a: AdjuntoChat) => esImagen(a) || /\.pdf$/i.test(a.archivo) || (a.tipo ?? '').includes('pdf')

/** ¿Esta persona puede usarlo? (Despachos solo existe en Venezuela). */
export function useOtraAgencia() {
  const { data } = useSession()
  return !!data?.user && data.user.country === 'VE' && tieneModulo(data.user, 'despachos')
}

/** Lo que va en la cabecera de la conversación de Mensajes. `adjuntos`: los que mandó el comprador en el chat. */
export function AgenciaEnCabecera({ pack, adjuntos, onCambio }: { pack: string; adjuntos: AdjuntoChat[]; onCambio?: () => void }) {
  const puede = useOtraAgencia()
  const [estado, setEstado] = useState<Estado | null>(null)
  const [abierta, setAbierta] = useState(false)
  const cargar = useCallback(async () => {
    const r = await fetch(`/api/otra-agencia?pack=${pack}`).catch(() => null)
    setEstado(r?.ok ? await r.json().catch(() => null) : null)
  }, [pack])
  useEffect(() => { if (puede) void cargar() }, [puede, cargar])
  if (!puede || !estado) return null
  const p = estado.pedido
  if (!p && !estado.disponible) return null

  return (
    <>
      {p ? (
        <button type="button" onClick={() => setAbierta(true)} disabled={p.impresa}
          title={p.impresa ? 'La etiqueta ya se imprimió: el envío quedó fijo' : 'Despacho por otra agencia · tocar para corregir'}
          className="inline-flex h-6 shrink-0 items-center gap-1 text-[11px] font-medium text-violet-700 enabled:hover:underline underline-offset-2 disabled:cursor-default">
          {p.agencia} · {COBRO[p.cobro]}
          {p.verificacion === 'pendiente' && <span className="text-amber-700">· pago por verificar</span>}
          {p.verificacion === 'invalido' && <span className="text-red-700">· pago inválido</span>}
        </button>
      ) : (
        <button type="button" onClick={() => setAbierta(true)}
          title="El comprador quiere que se lo envíes por MRW, Domesa u otra agencia (fuera de MercadoEnvíos)"
          className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-neutral-600 hover:text-neutral-900 hover:underline underline-offset-2">
          Otra agencia
        </button>
      )}
      {abierta && <VentanaAgencia pack={pack} estado={estado} adjuntos={adjuntos}
        onCerrar={() => setAbierta(false)} onGuardado={e => { setEstado(e); setAbierta(false); onCambio?.() }} />}
    </>
  )
}

/** Por confirmar: «Corregir» un pedido de otra agencia (trae el estado al tocar). */
export function BotonCorregirAgencia({ pack, onCambio }: { pack: string; onCambio?: () => void }) {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abrir = async () => {
    setCargando(true); setError(null)
    const r = await fetch(`/api/otra-agencia?pack=${pack}`).catch(() => null)
    const b = r?.ok ? await r.json().catch(() => null) as Estado | null : null
    setCargando(false)
    if (!b?.pedido) return setError('No se pudo abrir')
    if (!b.disponible) return setError(b.motivo ?? 'Ya no se puede corregir')
    setEstado(b)
  }
  return (
    <>
      <button type="button" onClick={abrir} disabled={cargando} className="font-medium underline underline-offset-2 hover:text-violet-950">
        {cargando ? 'Abriendo…' : 'Corregir'}
      </button>
      {error && <span className="text-red-700">{error}</span>}
      {estado && <VentanaAgencia pack={pack} estado={estado} onCerrar={() => setEstado(null)}
        onGuardado={() => { setEstado(null); onCambio?.() }} />}
    </>
  )
}

/** Ventana de crear / corregir. Se usa también desde Por confirmar (sin adjuntos del chat: solo subir archivo). */
export function VentanaAgencia({ pack, estado, adjuntos = [], onCerrar, onGuardado }: {
  pack: string; estado: Estado; adjuntos?: AdjuntoChat[]; onCerrar: () => void; onGuardado: (e: Estado) => void
}) {
  const p = estado.pedido
  const { data: ses } = useSession()
  const conPagosME = tieneModulo(ses?.user, 'pagos_me')
  const [agencia, setAgencia] = useState(p?.agencia ?? '')
  const [datos, setDatos] = useState(p?.datos ?? '')
  const [cobro, setCobro] = useState<Cobro>(p?.cobro ?? 'destino')
  const [adjunto, setAdjunto] = useState<string | null>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const delChat = adjuntos.filter(esComprobante)

  const guardar = async () => {
    setError(null)
    if (!agencia.trim()) return setError('Escribe la agencia')
    if (!datos.trim()) return setError('Pega los datos de envío del comprador')
    setGuardando(true)
    const f = new FormData()
    f.set('pack', pack); f.set('agencia', agencia); f.set('cobro', cobro); f.set('datos', datos)
    if (archivo) f.set('archivo', archivo)
    else if (adjunto) f.set('adjunto', adjunto)
    const r = await fetch('/api/otra-agencia', { method: 'POST', body: f }).catch(() => null)
    const b = await r?.json().catch(() => null)
    setGuardando(false)
    if (!r?.ok) return setError(b?.error ?? 'No se pudo guardar. Prueba de nuevo.')
    onGuardado(b as Estado)
  }

  return (
    <Ventana titulo={p ? 'Corregir envío por otra agencia' : 'Despachar por otra agencia'} onCerrar={onCerrar}>
      <p className="text-sm text-neutral-600">
        Para cuando el comprador pide MRW, Domesa u otra agencia fuera de MercadoEnvíos.
        {conPagosME ? ' Pasa a Pagos ME para verificar el pago y después a Despachos con su etiqueta.' : ' Pasa a Despachos con su etiqueta.'}
        {' '}Se dejan de mandar los recordatorios de pago.
      </p>

      <label className="block text-sm">
        <span className="font-medium text-neutral-800">Agencia</span>
        <input list={`agencias-${pack}`} value={agencia} onChange={e => setAgencia(e.target.value)} maxLength={40}
          placeholder="MRW, Domesa…" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm focus:border-neutral-500 focus:outline-none uppercase" autoFocus={!p} />
        <datalist id={`agencias-${pack}`}>{estado.sugerencias.map(a => <option key={a} value={a} />)}</datalist>
      </label>

      <div className="text-sm">
        <span className="font-medium text-neutral-800">Envío</span>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(['destino', 'origen'] as const).map(c => (
            <button key={c} type="button" onClick={() => setCobro(c)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${cobro === c ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 text-neutral-700 hover:border-neutral-500'}`}>
              {c === 'destino' ? 'Cobro a destino' : 'Pagado en origen'}
            </button>
          ))}
        </div>
      </div>

      <label className="block text-sm">
        <span className="font-medium text-neutral-800">Datos de envío</span>
        <span className="ml-1 text-neutral-500">(pégalos tal cual del chat: nombre, cédula, teléfono, oficina o dirección…)</span>
        <textarea value={datos} onChange={e => setDatos(e.target.value)} rows={5} maxLength={600}
          className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm focus:border-neutral-500 focus:outline-none font-mono" />
        <span className="block text-right text-xs text-neutral-400">{datos.length}/600</span>
      </label>

      <div className="text-sm">
        <span className="font-medium text-neutral-800">Comprobante de pago</span>
        {p?.comprobante && !adjunto && !archivo && <span className="ml-1 text-neutral-500">(ya tiene uno; elige otro solo si quieres cambiarlo)</span>}
        {delChat.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-2">
            {delChat.map(a => {
              const url = `/api/mensajes/${pack}/adjunto?f=${encodeURIComponent(a.archivo)}`
              const elegido = adjunto === a.archivo && !archivo
              return (
                <button key={a.archivo} type="button" onClick={() => { setAdjunto(elegido ? null : a.archivo); setArchivo(null) }}
                  title={a.nombre} aria-pressed={elegido}
                  className={`relative h-16 w-16 overflow-hidden rounded-md border-2 bg-neutral-50 ${elegido ? 'border-violet-600' : 'border-neutral-200 hover:border-neutral-400'}`}>
                  {esImagen(a)
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={url} alt="" className="h-full w-full object-cover" />
                    : <span className="flex h-full items-center justify-center text-xs text-neutral-500">PDF</span>}
                  {elegido && <span className="absolute right-0.5 top-0.5 rounded-full bg-violet-600 px-1 text-[10px] font-bold text-white">✓</span>}
                </button>
              )
            })}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => inputRef.current?.click()} className="btn-secondary text-xs">
            {archivo ? 'Cambiar archivo' : delChat.length ? 'O subir un archivo' : 'Subir el comprobante'}
          </button>
          {archivo && <span className="truncate text-xs text-neutral-600">{archivo.name}</span>}
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
            onChange={e => { const f = e.target.files?.[0] ?? null; setArchivo(f); if (f) setAdjunto(null) }} />
        </div>
        <p className="mt-1 text-xs text-neutral-500">Del chat de MercadoLibre o el que te mandó por WhatsApp (imagen o PDF, hasta 5 MB).</p>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCerrar} className="btn-secondary text-sm">Cancelar</button>
        <button type="button" onClick={guardar} disabled={guardando} className="btn-primary text-sm">
          {guardando ? 'Guardando…' : p ? 'Guardar cambios' : conPagosME ? 'Guardar y pasar a Pagos ME' : 'Guardar y pasar a Despachos'}
        </button>
      </div>
    </Ventana>
  )
}
