'use client'
// «Otra agencia» (29-11, el dueño · mig 200): ventas que salen por MRW, Domesa u otra agencia (cobro a destino o
// pagado en origen). En la cabecera de Mensajes:
//   - sin pedido y con la venta disponible → enlace «Otra agencia» (texto, como Ver ME);
//   - con pedido → su estado «MRW · cobro a destino» (clic = corregir, hasta que se imprima).
// La ventana pide la agencia (campo aparte, con sugerencias), los datos de envío tal cual, cobro a destino / pagado en
// origen y el comprobante: una imagen del chat, un archivo o una imagen pegada con Ctrl+V (lo que mandó por WhatsApp),
// o la casilla «Pago ya confirmado» si ya se vio el pago y no hay imagen (entra a Pagos ME ya verificado, a nombre de
// quien lo marcó). En Por confirmar se usa la misma ventana para corregir.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Ventana } from '@/components/ui/Ventana'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { tieneModulo } from '@/lib/modulos'

type Cobro = 'destino' | 'origen' | 'casillero'
interface Pedido { id: number; agencia: string; cobro: Cobro; datos: string; verificacion: 'pendiente' | 'valido' | 'invalido'; impresa: boolean; comprobante: boolean; confirmadoPor: string | null }
export interface Estado { disponible: boolean; motivo: string | null; pedido: Pedido | null; sugerencias: string[] }
export interface AdjuntoChat { archivo: string; nombre: string; tipo: string | null }

// 01-12 (el dueño): «Cobro Destino», «Pagado en Origen» y «Casillero».
const COBRO: Record<Cobro, string> = { destino: 'Cobro Destino', origen: 'Pagado en Origen', casillero: 'Casillero' }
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
          {p.verificacion === 'valido' && p.confirmadoPor && <span className="text-emerald-700">· ✓ pago confirmado a mano</span>}
          {p.verificacion === 'invalido' && <span className="text-red-700">· pago inválido</span>}
        </button>
      ) : null}
      {p && <BotonCambioME pack={pack} onCambio={() => { void cargar(); onCambio?.() }} />}
      {!p && (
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

/** «Cambió a MercadoEnvíos» (01-12): el comprador terminó llenando el formulario de MercadoEnvíos. Quita el pedido de
 *  otra agencia (su etiqueta queda cancelada como historial) para que «Traer pagos y guías» traiga el de MercadoEnvíos. */
export function BotonCambioME({ pack, onCambio, corto = false }: { pack: string; onCambio?: () => void; corto?: boolean }) {
  const confirm = useConfirm()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cambiar = async () => {
    if (!await confirm({
      title: '¿El comprador cambió a MercadoEnvíos?', confirmText: 'Sí, cambió a MercadoEnvíos',
      message: 'Se quita el pedido de otra agencia. Su etiqueta queda cancelada en Despachos (solo historial: no sale en manifiestos nuevos ni en Guías de otras agencias); si ya la imprimiste, no despaches ese paquete por la agencia. Toca «Traer pagos y guías»: entra el pedido de MercadoEnvíos con su guía y, al verificarlo, la guía pasa a Despachos como cualquier otra. La venta registrada en Ventas no cambia.',
    })) return
    setOcupado(true); setError(null)
    const r = await fetch(`/api/otra-agencia?pack=${pack}`, { method: 'DELETE' }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    setOcupado(false)
    if (!r?.ok) { setError(d.error ?? 'No se pudo'); return }
    onCambio?.()
  }
  return (
    <>
      <button type="button" onClick={cambiar} disabled={ocupado}
        title="El comprador terminó llenando el formulario de MercadoEnvíos: quitar el pedido de otra agencia"
        className={corto
          ? 'text-xs text-neutral-500 hover:text-neutral-900 underline underline-offset-2 whitespace-nowrap disabled:opacity-50'
          : 'inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-neutral-500 hover:text-neutral-900 hover:underline underline-offset-2 disabled:opacity-50'}>
        {ocupado ? 'Cambiando…' : corto ? 'Cambió a ME' : 'Cambió a MercadoEnvíos'}
      </button>
      {error && <span role="alert" className="text-[11px] text-red-700">{error}</span>}
    </>
  )
}

/** 29-11 (el dueño): Por confirmar (Ventas y Pagos ME) — crear el pedido de otra agencia sin pasar por Mensajes, para
 *  quien trabaja desde ahí (el comprobante llega por WhatsApp: se sube o se pega con Ctrl+V). Trae el estado al tocar. */
export function BotonNuevaAgencia({ pack, onCambio }: { pack: string; onCambio?: () => void }) {
  const puede = useOtraAgencia()
  const [estado, setEstado] = useState<Estado | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!puede) return null
  const abrir = async () => {
    setCargando(true); setError(null)
    const r = await fetch(`/api/otra-agencia?pack=${pack}`).catch(() => null)
    const b = r?.ok ? await r.json().catch(() => null) as Estado | null : null
    setCargando(false)
    if (!b) return setError('No se pudo abrir')
    if (!b.disponible) return setError(b.motivo ?? 'No se puede en esta venta')
    setEstado(b)
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 text-[11px]">
      <button type="button" onClick={abrir} disabled={cargando}
        title="El comprador quiere que se lo envíes por MRW, Domesa u otra agencia (fuera de MercadoEnvíos)"
        className="font-medium text-neutral-600 underline-offset-2 hover:text-violet-800 hover:underline">
        {cargando ? 'Abriendo…' : 'Otra agencia'}
      </button>
      {error && <span className="text-red-700">{error}</span>}
      {estado && <VentanaAgencia pack={pack} estado={estado} onCerrar={() => setEstado(null)}
        onGuardado={() => { setEstado(null); onCambio?.() }} />}
    </span>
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

// Borrador (29-11, pedido de SHOPIT_VE): el comprador manda sus datos por partes y hay que cerrar la ventana para ver el
// chat. Lo escrito queda en este navegador por venta (localStorage, 7 días) y se borra al guardar. El archivo subido o
// pegado queda en memoria mientras no se recargue la página (no se puede guardar en el navegador).
const BORRADOR = 'otra-agencia-borrador:'
const BORRADOR_DIAS = 7
interface Borrador { agencia: string; datos: string; cobro: Cobro; adjunto: string | null; confirmado: boolean; at: number }
const archivosBorrador = new Map<string, File>()
function leerBorrador(pack: string): Borrador | null {
  try {
    const limite = Date.now() - BORRADOR_DIAS * 86_400_000
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (!k?.startsWith(BORRADOR)) continue
      const at = Number((JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<Borrador>).at) || 0
      if (at < limite) localStorage.removeItem(k)
    }
    const b = JSON.parse(localStorage.getItem(BORRADOR + pack) ?? 'null') as Borrador | null
    return b && typeof b.datos === 'string' ? b : null
  } catch { return null }
}
function borrarBorrador(pack: string) {
  archivosBorrador.delete(pack)
  try { localStorage.removeItem(BORRADOR + pack) } catch { /* sin almacenamiento: nada que borrar */ }
}

/** Ventana de crear / corregir. Se usa también desde Por confirmar (sin adjuntos del chat: solo subir archivo). */
export function VentanaAgencia({ pack, estado, adjuntos = [], onCerrar, onGuardado }: {
  pack: string; estado: Estado; adjuntos?: AdjuntoChat[]; onCerrar: () => void; onGuardado: (e: Estado) => void
}) {
  const p = estado.pedido
  const { data: ses } = useSession()
  const conPagosME = tieneModulo(ses?.user, 'pagos_me')
  const [borrador] = useState(() => leerBorrador(pack))
  const [recuperado, setRecuperado] = useState(!!borrador)
  const [agencia, setAgencia] = useState(borrador?.agencia ?? p?.agencia ?? '')
  const [datos, setDatos] = useState(borrador?.datos ?? p?.datos ?? '')
  const [cobro, setCobro] = useState<Cobro>(borrador?.cobro ?? p?.cobro ?? 'destino')
  const [adjunto, setAdjunto] = useState<string | null>(borrador?.adjunto ?? null)
  const [archivo, setArchivo] = useState<File | null>(() => archivosBorrador.get(pack) ?? null)
  const [confirmado, setConfirmado] = useState(borrador?.confirmado ?? false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const delChat = adjuntos.filter(esComprobante)
  const yaVerificado = p?.verificacion === 'valido'
  const faltaComprobante = conPagosME && !p && !archivo && !adjunto && !confirmado

  // Guarda el borrador con cada cambio (solo si difiere de lo que ya estaba guardado en el pedido).
  useEffect(() => {
    const igual = agencia === (p?.agencia ?? '') && datos === (p?.datos ?? '') && cobro === (p?.cobro ?? 'destino')
      && !adjunto && !confirmado && !archivo
    if (archivo) archivosBorrador.set(pack, archivo); else archivosBorrador.delete(pack)
    try {
      if (igual) localStorage.removeItem(BORRADOR + pack)
      else localStorage.setItem(BORRADOR + pack, JSON.stringify({ agencia, datos, cobro, adjunto, confirmado, at: Date.now() } satisfies Borrador))
    } catch { /* sin almacenamiento (privado): la ventana sigue funcionando sin borrador */ }
  }, [pack, p, agencia, datos, cobro, adjunto, confirmado, archivo])

  const empezarDeNuevo = () => {
    borrarBorrador(pack)
    setAgencia(p?.agencia ?? ''); setDatos(p?.datos ?? ''); setCobro(p?.cobro ?? 'destino')
    setAdjunto(null); setArchivo(null); setConfirmado(false); setRecuperado(false); setError(null)
  }

  const tomarArchivo = useCallback((f: File | null) => {
    setError(null)
    if (f && f.size > 5 * 1024 * 1024) return setError('El comprobante pesa más de 5 MB')
    if (f && !/^image\/(jpeg|png|webp)$|pdf$/.test(f.type)) return setError('El comprobante debe ser una imagen (JPG, PNG, WEBP) o un PDF')
    setArchivo(f)
    if (f) setAdjunto(null)
  }, [])

  // Ctrl+V con una imagen copiada (captura del pago): se toma como comprobante. Pegar texto en los campos sigue igual.
  useEffect(() => {
    const alPegar = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find(x => x.type.startsWith('image/') || x.type.includes('pdf'))
      if (!f) return
      e.preventDefault()
      const ext = f.type.includes('pdf') ? 'pdf' : f.type === 'image/jpeg' ? 'jpg' : f.type.split('/')[1]
      tomarArchivo(new File([f], f.name && f.name !== 'image.png' ? f.name : `pegado.${ext}`, { type: f.type }))
    }
    document.addEventListener('paste', alPegar)
    return () => document.removeEventListener('paste', alPegar)
  }, [tomarArchivo])

  // Miniatura del archivo subido o pegado.
  const vista = useMemo(() => archivo?.type.startsWith('image/') ? URL.createObjectURL(archivo) : null, [archivo])
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista) }, [vista])

  const guardar = async () => {
    setError(null)
    if (!agencia.trim()) return setError('Escribe la agencia')
    if (!datos.trim()) return setError('Pega los datos de envío del comprador')
    if (faltaComprobante) return setError('Falta el comprobante de pago: elige uno del chat, súbelo o pégalo con Ctrl+V. O marca «Pago ya confirmado».')
    setGuardando(true)
    const f = new FormData()
    f.set('pack', pack); f.set('agencia', agencia); f.set('cobro', cobro); f.set('datos', datos)
    if (archivo) f.set('archivo', archivo)
    else if (adjunto) f.set('adjunto', adjunto)
    if (confirmado && !yaVerificado) f.set('pago_confirmado', '1')
    const r = await fetch('/api/otra-agencia', { method: 'POST', body: f }).catch(() => null)
    const b = await r?.json().catch(() => null)
    setGuardando(false)
    if (!r?.ok) return setError(b?.error ?? 'No se pudo guardar. Prueba de nuevo.')
    borrarBorrador(pack)
    onGuardado(b as Estado)
  }

  return (
    <Ventana titulo={p ? 'Corregir envío por otra agencia' : 'Despachar por otra agencia'} onCerrar={onCerrar}>
      <p className="text-sm text-neutral-600">
        Para cuando el comprador pide MRW, Domesa u otra agencia fuera de MercadoEnvíos.
        {conPagosME ? ' Pasa a Pagos ME para verificar el pago y después a Despachos con su etiqueta.' : ' Pasa a Despachos con su etiqueta.'}
        {' '}Se dejan de mandar los recordatorios de pago.
      </p>
      {recuperado && (
        <p className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs text-violet-900">
          Borrador recuperado: sigue donde lo dejaste.{' '}
          <button type="button" onClick={empezarDeNuevo} className="font-medium underline hover:text-violet-700">Empezar de nuevo</button>
        </p>
      )}
      {!recuperado && !p && (
        <p className="text-xs text-neutral-500">Puedes cerrar para mirar el chat: lo que escribas queda guardado hasta que toques Guardar.</p>
      )}

      <label className="block text-sm">
        <span className="font-medium text-neutral-800">Agencia</span>
        <input list={`agencias-${pack}`} value={agencia} onChange={e => setAgencia(e.target.value)} maxLength={40}
          placeholder="MRW, Domesa…" className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base sm:text-sm focus:border-neutral-500 focus:outline-none uppercase" autoFocus={!p} />
        <datalist id={`agencias-${pack}`}>{estado.sugerencias.map(a => <option key={a} value={a} />)}</datalist>
      </label>

      <div className="text-sm">
        <span className="font-medium text-neutral-800">Envío</span>
        <div className="mt-1 grid grid-cols-3 gap-2">
          {(['destino', 'origen', 'casillero'] as const).map(c => (
            <button key={c} type="button" onClick={() => setCobro(c)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium ${cobro === c ? 'border-neutral-900 bg-neutral-900 text-white' : 'border-neutral-300 text-neutral-700 hover:border-neutral-500'}`}>
              {COBRO[c]}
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
        {/* Todo en una fila: las del chat, el archivo subido o pegado y el cuadro para subir. */}
        <div className="mt-1.5 flex flex-wrap gap-2">
          {delChat.map(a => {
            const url = `/api/mensajes/${pack}/adjunto?f=${encodeURIComponent(a.archivo)}`
            const elegido = adjunto === a.archivo && !archivo
            return (
              <button key={a.archivo} type="button" onClick={() => { setAdjunto(elegido ? null : a.archivo); setArchivo(null); setError(null) }}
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
          {adjunto && !archivo && !delChat.some(a => a.archivo === adjunto) && (
            // Elegida en Mensajes y recuperada del borrador en otra pantalla (Por confirmar / Pagos ME, sin el chat).
            <div className="relative flex h-16 w-16 items-center justify-center rounded-md border-2 border-violet-600 bg-violet-50 text-center text-[10px] leading-tight text-violet-900">
              Del chat ✓
              <button type="button" onClick={() => setAdjunto(null)} aria-label="Quitar el comprobante"
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-neutral-900/80 text-[11px] font-bold text-white hover:bg-neutral-900">✕</button>
            </div>
          )}
          {archivo && (
            <div className="relative h-16 w-16 overflow-hidden rounded-md border-2 border-violet-600 bg-neutral-50" title={archivo.name}>
              {vista
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={vista} alt="" className="h-full w-full object-cover" />
                : <span className="flex h-full items-center justify-center text-xs text-neutral-500">PDF</span>}
              <button type="button" onClick={() => setArchivo(null)} aria-label="Quitar el comprobante"
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-neutral-900/80 text-[11px] font-bold text-white hover:bg-neutral-900">✕</button>
            </div>
          )}
          <button type="button" onClick={() => inputRef.current?.click()}
            className="flex h-16 w-16 flex-col items-center justify-center rounded-md border-2 border-dashed border-neutral-300 text-[11px] leading-tight text-neutral-600 hover:border-neutral-500 hover:text-neutral-900">
            <span className="text-lg leading-none">+</span>
            {archivo ? 'Cambiar' : 'Subir'}
          </button>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
            onChange={e => { tomarArchivo(e.target.files?.[0] ?? null); e.target.value = '' }} />
        </div>
        <p className="mt-1 text-xs text-neutral-500">
          {delChat.length ? 'Toca una del chat o súbela' : 'Súbela'}<span className="hidden sm:inline"> (o pégala con Ctrl+V)</span>: imagen o PDF, hasta 5 MB.
        </p>
        {conPagosME && (yaVerificado ? (
          <p className="mt-2 text-xs text-emerald-700">
            ✓ Pago ya verificado{p?.confirmadoPor ? ` (confirmado a mano por ${p.confirmadoPor})` : ''}.
          </p>
        ) : (
          <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-lg border border-neutral-200 px-3 py-2 hover:border-neutral-400">
            <input type="checkbox" checked={confirmado} onChange={e => { setConfirmado(e.target.checked); setError(null) }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-violet-700" />
            <span>
              <span className="font-medium text-neutral-800">Pago ya confirmado</span>
              <span className="block text-xs text-neutral-500">Ya lo viste en el banco: pasa a Pagos ME ya verificado, a tu nombre{archivo || adjunto ? '' : ', sin comprobante'}.</span>
            </span>
          </label>
        ))}
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCerrar} className="btn-secondary text-sm">Cancelar</button>
        <button type="button" onClick={guardar} disabled={guardando} className="btn-primary text-sm">
          {guardando ? 'Guardando…' : p ? 'Guardar cambios' : conPagosME && !confirmado ? 'Guardar y pasar a Pagos ME' : 'Guardar y pasar a Despachos'}
        </button>
      </div>
    </Ventana>
  )
}
