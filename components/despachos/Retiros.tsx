'use client'
// Retiro personal (01-12-2026, el dueño · mig 203; lib/retiros.ts, API /api/retiros). El comprador pasa a buscar y paga
// al retirar: se marca en Mensajes, la etiqueta se imprime en Despachos → Retiros y se cierra con «Entregado» o
// «No retiró» (desde los dos lados).
import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { tieneModulo } from '@/lib/modulos'

type EstadoRetiro = 'espera' | 'entregado' | 'no_retiro'
export interface Info { disponible: boolean; motivo: string | null; estado: EstadoRetiro | null; at: string | null; por: string | null; impreso: boolean; registrada: boolean }
interface Fila {
  tipo: 'ml' | 'local'; saleId: number | null; vencida: boolean   // 'local' = venta LOCAL apartada (fase 2, mig 204)
  /** Entrega personal YA PAGADA (mig 205): su pago va por Pagos ME y su etiqueta por el lote de Despachos. */
  pagado: null | { verificacion: 'pendiente' | 'valido' | 'invalido'; etiqueta: 'sin_lote' | 'en_lote' | 'impresa' }
  pack: string; fecha: string; cuenta: string; comprador: string | null; nick: string | null; total: number | null; moneda: string | null
  productos: { titulo: string; variante: string | null; cantidad: number }[]
  at: string; por: string | null; impreso: string | null; vence: string; conEnvio: boolean; registrada: boolean
}

function usePuedeRetiro() {
  const { data } = useSession()
  return { puede: !!data?.user && data.user.country === 'VE' && tieneModulo(data.user, 'despachos'), conInventario: tieneModulo(data?.user, 'inventario') }
}

export async function accion(pack: string, a: 'marcar' | 'quitar' | 'entregado' | 'no_retiro' | 'deshacer') {
  const r = await fetch('/api/retiros', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pack, accion: a }) }).catch(() => null)
  const d = r ? await r.json().catch(() => ({})) : {}
  if (!r?.ok) throw new Error(d.error ?? 'No se pudo. Intenta de nuevo.')
  return d as Info
}

// Formato de las etiquetas de retiro (01-12): 8 por hoja A4 o térmica de 100 × 75 mm. Se recuerda en este navegador.
type Formato = '8' | 'termica'
const CLAVE_FORMATO = 'retiros-formato'
function leerFormato(): Formato {
  try {
    const f = typeof window === 'undefined' ? null : localStorage.getItem(CLAVE_FORMATO)
    return f === 'termica' ? f : '8'
  } catch { return '8' }
}

/** Las preguntas antes de cerrar (mismas en Mensajes y en Despachos). */
export function useCerrarRetiro() {
  const confirm = useConfirm()
  const { conInventario } = usePuedeRetiro()
  // 02-12 (QA): los textos dicen lo que de verdad pasa con ESA venta. `registrada`: ya está en Ventas (el stock ya se
  // descontó). `etiquetaImpresa`: entrega ya pagada con su etiqueta impresa (hay un paquete apartado con ese papel).
  return async (pack: string, a: 'entregado' | 'no_retiro', x: { registrada?: boolean; etiquetaImpresa?: boolean } = {}) => {
    // Registrada en Ventas: «No retiró» no se puede hasta reabrirla o anularla ahí. Sin preguntar: el servidor lo explica.
    if (a === 'no_retiro' && x.registrada) return accion(pack, a)
    const ok = a === 'entregado'
      ? await confirm({
        title: '¿Entregado?', confirmText: 'Sí, lo retiró',
        message: !conInventario
          ? 'El comprador retiró y pagó. En Calificaciones queda concretada y sale de pendientes.'
          : x.registrada
            ? 'El comprador retiró y pagó. En Calificaciones queda concretada. La venta ya está registrada en Ventas (el stock ya se descontó).'
            : 'El comprador retiró y pagó. En Calificaciones queda concretada. Regístrala en Por confirmar (Ventas, o Pagos ME si no entras a Ventas) como siempre: ahí se descuenta del inventario (hasta entonces la unidad sigue apartada).',
      })
      : await confirm({
        title: '¿No retiró?', confirmText: 'No retiró', danger: true,
        message: (x.etiquetaImpresa ? '⚠ Su etiqueta de entrega ya se imprimió: queda cancelada; saca ese paquete de los apartados.\n\n' : '')
          + 'Se marca «No se concretó» (en Calificaciones no se le califica mal al comprador) y la unidad apartada vuelve a estar disponible.',
      })
    if (!ok) return null
    return accion(pack, a)
  }
}

/** Cabecera de la conversación en Mensajes: «Retiro personal» para marcarla, o su estado y cómo cerrarla. */
export function RetiroEnCabecera({ pack, onCambio }: { pack: string; onCambio?: () => void }) {
  const { puede, conInventario } = usePuedeRetiro()
  const confirm = useConfirm()
  const cerrar = useCerrarRetiro()
  const [info, setInfo] = useState<Info | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cargar = useCallback(async () => {
    const r = await fetch(`/api/retiros?pack=${pack}`).catch(() => null)
    setInfo(r?.ok ? await r.json().catch(() => null) : null)
  }, [pack])
  useEffect(() => { if (puede) void cargar() }, [puede, cargar])
  if (!puede || !info) return null
  if (!info.estado && !info.disponible) return null

  const hacer = async (f: () => Promise<Info | null>) => {
    setOcupado(true); setError(null)
    try { const r = await f(); if (r) { setInfo(r); onCambio?.() } }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(false) }
  }
  const marcar = () => hacer(async () => {
    if (!await confirm({
      title: 'Retiro personal', confirmText: 'Marcar retiro personal',
      message: 'El comprador pasa a buscarlo y paga al retirar. La unidad queda apartada, no le llegan recordatorios de pago y la etiqueta sale en Despachos → Retiros. Cuando venga, tocas «Entregado»; si no viene, «No retiró».',
    })) return null
    return accion(pack, 'marcar')
  })

  const btn = 'inline-flex h-6 shrink-0 items-center gap-1 text-[11px] font-medium underline-offset-2 disabled:opacity-50'
  return (
    <>
      {!info.estado && (
        <button type="button" onClick={marcar} disabled={ocupado} title="El comprador pasa a buscarlo y paga al retirar"
          className={`${btn} text-texto-suave hover:text-texto-fuerte hover:underline`}>Retiro personal</button>
      )}
      {info.estado === 'espera' && (
        <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
          <span className="font-medium text-atencion-texto-medio">Retiro personal · por retirar{info.impreso ? ' · etiqueta impresa' : ''}</span>
          <button type="button" disabled={ocupado} onClick={() => hacer(() => cerrar(pack, 'entregado', { registrada: info.registrada }))} className={`${btn} text-bien-texto hover:underline`}>Entregado</button>
          <button type="button" disabled={ocupado} onClick={() => hacer(() => cerrar(pack, 'no_retiro', { registrada: info.registrada }))} className={`${btn} text-problema-texto hover:underline`}>No retiró</button>
          <button type="button" disabled={ocupado} onClick={() => hacer(async () => {
            if (!await confirm({ title: '¿Quitar retiro personal?', message: 'La venta vuelve a ser normal (sale de Despachos → Retiros y la unidad deja de estar apartada aparte). Si era una entrega personal ya pagada, se quita ese pedido y su etiqueta queda cancelada en Despachos.', confirmText: 'Quitar' })) return null
            return accion(pack, 'quitar')
          })} className={`${btn} text-texto-tenue hover:underline`}>Quitar</button>
        </span>
      )}
      {info.estado === 'entregado' && (
        <span className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-bien-texto">
          ✓ Retiro entregado{conInventario && !info.registrada ? ' · regístrala en Ventas → Por confirmar' : ''}
        </span>
      )}
      {info.estado === 'no_retiro' && (
        <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
          <span className="font-medium text-texto-tenue">Retiro personal · no retiró</span>
          {/* 02-12: deshacer un «No retiró» marcado por error (mientras no se haya calificado en ML). */}
          <button type="button" disabled={ocupado} title="Se marcó por error: vuelve a «por retirar»"
            onClick={() => hacer(async () => {
              if (!await confirm({
                title: '¿Deshacer «No retiró»?', confirmText: 'Deshacer',
                message: 'La venta vuelve a «por retirar» (la unidad otra vez apartada) y deja de estar como «No se concretó». Si era una entrega ya pagada, su etiqueta vuelve al lote de Despachos para imprimirla. Si ya se calificó en MercadoLibre no se puede: ML no deja cambiar la calificación.',
              })) return null
              return accion(pack, 'deshacer')
            })} className={`${btn} text-texto-suave hover:text-texto-fuerte hover:underline`}>Deshacer</button>
        </span>
      )}
      {error && <span role="alert" className="text-[11px] text-problema-texto">{error}</span>}
    </>
  )
}

/** Fase 2 (mig 204): cerrar una venta LOCAL apartada. Entregado = verificar su pago (la venta LOCAL de siempre: queda
 *  entregada y descuenta del inventario); No retiró = borrar el borrador (nunca tocó el inventario). */
function useCerrarLocal() {
  const confirm = useConfirm()
  return async (f: Fila, a: 'entregado' | 'no_retiro') => {
    const ok = a === 'entregado'
      ? await confirm({
        title: '¿Entregado?', confirmText: 'Sí, cobré y lo retiró',
        message: `${f.comprador ?? 'El cliente'} pagó y se lo llevó: la venta ${f.pack} queda como «Local» (entregada) y se descuenta del inventario.`,
      })
      : await confirm({
        title: '¿No retiró?', confirmText: 'No retiró', danger: true,
        message: `Se borra la venta ${f.pack} (estaba en borrador, no tocó el inventario) y la mercancía vuelve a estar disponible.`,
      })
    if (!ok || !f.saleId) return null
    const r = a === 'entregado'
      ? await fetch(`/api/sales/${f.saleId}/status`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'PAGO_VERIFICADO' }) }).catch(() => null)
      : await fetch(`/api/sales/${f.saleId}`, { method: 'DELETE' }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    if (!r?.ok) throw new Error(d.error ?? 'No se pudo. Intenta de nuevo.')
    return true
  }
}

/** Despachos → Retiros: los que vienen a buscar, con su etiqueta. Sin ninguno no se muestra nada. */
/** `onCambio` (01-12): Quitar / Entregado / No retiró cambian la etiqueta de una entrega ya pagada en el lote de abajo:
 *  Despachos lo vuelve a cargar (antes seguía «Lista ✓» hasta recargar la página). */
export function PanelRetiros({ onCambio }: { onCambio?: () => void } = {}) {
  const { puede } = usePuedeRetiro()
  const cerrar = useCerrarRetiro()
  const cerrarLocal = useCerrarLocal()
  const confirmar = useConfirm()
  const [lista, setLista] = useState<Fila[] | null>(null)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [formato, setFormato] = useState<Formato>(() => leerFormato())
  const elegirFormato = (f: Formato) => { setFormato(f); try { localStorage.setItem(CLAVE_FORMATO, f) } catch { /* sin almacenamiento */ } }
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const cargar = useCallback(async () => {
    const r = await fetch('/api/retiros').catch(() => null)
    const d = r?.ok ? await r.json().catch(() => null) : null
    setLista(d?.retiros ?? [])
  }, [])
  useEffect(() => { if (puede) void cargar() }, [puede, cargar])
  if (!puede || !lista?.length) return null

  const imprimir = (packs: string[]) => {
    const q = new URLSearchParams({ formato })
    if (packs.length) q.set('packs', packs.join(','))
    window.location.href = `/api/retiros/etiquetas?${q}`
    // Al volver la marca de «impresa» ya está guardada.
    setTimeout(() => { void cargar(); setSel(new Set()) }, 2500)
  }
  const quitarUno = async (f: Fila) => {
    const ok = await confirmar({
      title: '¿Quitar retiro personal?',
      message: f.pagado
        ? (f.pagado.etiqueta === 'impresa' ? '⚠ Su etiqueta de entrega ya se imprimió: queda cancelada; saca ese paquete de los apartados.\n\n' : '')
          + 'La venta vuelve a ser normal: sale de Retiros, se quita el pedido de entrega personal (ya pagada) y su etiqueta queda cancelada en Despachos. Úsalo si al final se envía por agencia o MercadoEnvíos.'
        : 'La venta vuelve a ser normal: sale de Retiros y la unidad deja de estar apartada aparte.',
      confirmText: 'Quitar',
    })
    if (!ok) return
    setOcupado(f.pack); setError(null)
    try { await accion(f.pack, 'quitar'); await cargar(); onCambio?.() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }
  const cerrarUno = async (f: Fila, a: 'entregado' | 'no_retiro') => {
    setOcupado(f.pack); setError(null)
    try { if (await (f.tipo === 'local' ? cerrarLocal(f, a) : cerrar(f.pack, a, { registrada: f.registrada, etiquetaImpresa: f.pagado?.etiqueta === 'impresa' }))) { await cargar(); onCambio?.() } }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }
  const sinImprimir = lista.filter(f => !f.impreso && !f.pagado).length
  const alterna = (p: string) => setSel(s => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n })
  // Selección masiva (01-12): todas las que se imprimen aquí (las ya pagadas van por el lote de Despachos).
  const elegibles = lista.filter(f => !f.pagado).map(f => f.pack)
  const todas = elegibles.length > 0 && elegibles.every(p => sel.has(p))
  const alternaTodas = () => setSel(todas ? new Set() : new Set(elegibles))

  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-linea-suave px-4 py-3">
        <div className="mr-auto">
          <h2 className="font-semibold text-texto-fuerte">Retiros personales <span className="text-sm font-normal text-texto-tenue">({lista.length} por retirar)</span></h2>
          <p className="text-xs text-texto-tenue">Pasan a buscarlo y pagan al retirar. Imprime la etiqueta para apartar la mercancía; cuando vengan, «Entregado». Para apartar una venta local: Ventas → Nueva venta → LOCAL → «Pasa a buscarlo después».</p>
        </div>
        {elegibles.length > 1 && (
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm text-texto-medio">
            <input type="checkbox" checked={todas} onChange={alternaTodas} className="h-4 w-4" />
            Todas
          </label>
        )}
        <label className="inline-flex items-center gap-1.5 text-sm text-texto-suave">
          <span className="sr-only sm:not-sr-only">Formato</span>
          <select value={formato} onChange={e => elegirFormato(e.target.value as Formato)}
            className="rounded-lg border border-linea-control bg-tarjeta px-2 py-1.5 text-sm focus:border-linea-intensa focus:outline-none">
            <option value="8">8 por hoja (A4)</option>
            <option value="termica">Térmica 10 × 7,5 cm</option>
          </select>
        </label>
        {sel.size > 0
          ? <button type="button" onClick={() => imprimir([...sel])} className="btn-primary text-sm">Imprimir {sel.size} {sel.size === 1 ? 'etiqueta' : 'etiquetas'}</button>
          : sinImprimir > 0 && <button type="button" onClick={() => imprimir([])} className="btn-primary text-sm">Imprimir {sinImprimir} sin imprimir</button>}
      </div>
      {error && <p role="alert" className="mx-4 mt-3 rounded-lg bg-problema-fondo px-3 py-2 text-sm text-problema-texto-medio">{error}</p>}
      <ul className="divide-y divide-linea-suave">
        {lista.map(f => (
          <li key={f.pack} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-start">
            <label className="flex flex-1 cursor-pointer items-start gap-3">
              <input type="checkbox" checked={sel.has(f.pack)} onChange={() => alterna(f.pack)} disabled={!!f.pagado} title={f.pagado ? 'Su etiqueta se imprime en el lote de Despachos' : undefined} className="mt-1 h-4 w-4 disabled:opacity-30" aria-label={`Elegir ${f.comprador ?? f.nick ?? f.pack}`} />
              <span className="min-w-0 text-sm">
                <span className="font-medium text-texto-fuerte">{f.comprador ?? f.nick ?? 'Comprador'}</span>
                {f.nick && f.comprador && <span className="text-texto-tenue"> · {f.nick}</span>}
                {f.tipo === 'local' && <span className="ml-1.5 rounded-full bg-atencion-fondo px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-atencion-texto-medio ring-1 ring-atencion-linea">Local</span>}
                <span className="block text-texto-medio">{f.productos.map(p => `${p.cantidad} × ${p.titulo}${p.variante ? ` (${p.variante})` : ''}`).join(' · ')}</span>
                <span className="block text-xs text-texto-tenue">
                  {f.tipo === 'local'
                    ? <a href={`/ventas?venta=${encodeURIComponent(f.pack)}`} className="underline-offset-2 hover:text-texto hover:underline">Venta {f.pack}</a>
                    : <>Venta {f.pack} · {f.cuenta}</>}
                  {/* Ya pagada (mig 205): sin fecha de vencimiento; su etiqueta se ve en la línea «Pagó antes». */}
                  {!f.pagado && <>{' · '}<span className={f.vencida ? 'font-semibold text-problema-texto' : ''}>{f.vencida ? `venció el ${f.vence}: ¿viene o no?` : `apartado hasta el ${f.vence}`}</span>
                  {f.impreso ? ' · etiqueta impresa' : ' · sin imprimir'}</>}{f.registrada ? ' · registrada en Ventas' : ''}
                </span>
                {f.pagado && (
                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-full bg-bien-fondo px-2 py-0.5 font-medium text-bien-texto-medio ring-1 ring-bien-linea">Pagó antes</span>
                    <span className={f.pagado.verificacion === 'valido' ? 'text-bien-texto' : f.pagado.verificacion === 'invalido' ? 'text-problema-texto' : 'text-atencion-texto-medio'}>
                      {f.pagado.verificacion === 'valido' ? 'pago verificado' : f.pagado.verificacion === 'invalido' ? 'pago inválido' : 'pago por verificar (Pagos ME)'}
                    </span>
                    <span className="text-texto-tenue">· etiqueta {f.pagado.etiqueta === 'impresa' ? 'impresa en Despachos' : f.pagado.etiqueta === 'en_lote' ? 'en el lote de Despachos' : 'entra al lote al verificar el pago'}</span>
                  </span>
                )}
                {f.conEnvio && <span className="mt-1 block text-xs font-medium text-atencion-texto-medio">Ojo: ya tiene guía o pedido de envío. Si cambió a envío, toca «Quitar».</span>}
              </span>
            </label>
            <div className="flex shrink-0 flex-wrap gap-2 pl-7 sm:pl-0 sm:pt-0.5">
              {!f.pagado && <button type="button" disabled={ocupado === f.pack} onClick={() => imprimir([f.pack])} className="btn-secondary text-xs">Etiqueta</button>}
              <button type="button" disabled={ocupado === f.pack} onClick={() => cerrarUno(f, 'entregado')}
                className="rounded-lg bg-bien-solido-fuerte px-3 py-1.5 text-xs font-semibold text-sobre-color hover:bg-bien-solido-intenso disabled:opacity-50">Entregado</button>
              <button type="button" disabled={ocupado === f.pack} onClick={() => cerrarUno(f, 'no_retiro')}
                className="rounded-lg border border-problema-linea-media px-3 py-1.5 text-xs font-medium text-problema-texto hover:bg-problema-fondo disabled:opacity-50">No retiró</button>
              {/* 01-12: «Quitar» también aquí (antes solo en Mensajes): la venta vuelve a ser normal. Las locales se
                  cierran con Entregado / No retiró (no tienen otro camino). */}
              {f.tipo === 'ml' && (
                <button type="button" disabled={ocupado === f.pack} onClick={() => quitarUno(f)}
                  className="rounded-lg px-2 py-1.5 text-xs font-medium text-texto-tenue hover:text-texto hover:underline disabled:opacity-50">Quitar</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
