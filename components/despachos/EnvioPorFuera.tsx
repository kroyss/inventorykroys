'use client'
// «Envío por fuera» (01-12-2026, el dueño): UNA sola entrada para lo que no sale por MercadoEnvíos. Al tocarla se elige
//   - Otra agencia (MRW, Domesa, Zoom, Tealca… · components/despachos/OtraAgencia.tsx, mig 200), o
//   - Retiro personal (pasa a buscarlo y paga al retirar · components/despachos/Retiros.tsx, mig 203).
// Ya elegido, la cabecera muestra el estado de cada uno (lo dibujan AgenciaEnCabecera / RetiroEnCabecera).
// Se usa en Mensajes (cabecera de la conversación) y en Ventas → Por confirmar / Pagos ME.
import { useCallback, useEffect, useState } from 'react'
import { Ventana } from '@/components/ui/Ventana'
import { AgenciaEnCabecera, VentanaAgencia, useOtraAgencia, type AdjuntoChat, type Estado } from '@/components/despachos/OtraAgencia'
import { RetiroEnCabecera, accion, type Info } from '@/components/despachos/Retiros'

interface Ambos { agencia: Estado | null; retiro: Info | null }

async function cargarAmbos(pack: string): Promise<Ambos> {
  const [a, r] = await Promise.all([
    fetch(`/api/otra-agencia?pack=${pack}`).then(x => x.ok ? x.json() : null).catch(() => null),
    fetch(`/api/retiros?pack=${pack}`).then(x => x.ok ? x.json() : null).catch(() => null),
  ])
  return { agencia: a, retiro: r }
}

/** La ventanita para elegir. Cada opción dice por qué no se puede, si no se puede. */
function Elegir({ pack, ambos, adjuntos, onCerrar, onHecho }: {
  pack: string; ambos: Ambos; adjuntos?: AdjuntoChat[]; onCerrar: () => void; onHecho: () => void
}) {
  const [agencia, setAgencia] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const a = ambos.agencia, r = ambos.retiro
  const puedeAgencia = !!a?.disponible && !a.pedido
  const puedeRetiro = !!r?.disponible

  if (agencia && a) {
    return <VentanaAgencia pack={pack} estado={a} adjuntos={adjuntos} onCerrar={onCerrar} onGuardado={() => onHecho()} />
  }
  const retiro = async () => {
    setOcupado(true); setError(null)
    try { await accion(pack, 'marcar'); onHecho() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(false) }
  }
  const opcion = 'w-full rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60'
  return (
    <Ventana titulo="Envío por fuera" onCerrar={() => { if (!ocupado) onCerrar() }}>
      <div className="space-y-2 text-sm">
        <p className="text-neutral-600">No sale por MercadoEnvíos. ¿Cómo lo recibe?</p>
        <button type="button" disabled={!puedeAgencia || ocupado} onClick={() => setAgencia(true)}
          className={`${opcion} border-neutral-200 bg-white enabled:hover:border-violet-400 enabled:hover:bg-violet-50`}>
          <b className="block font-semibold text-neutral-900">Otra agencia</b>
          <span className="block text-xs text-neutral-600">MRW, Domesa, Zoom, Tealca… Cobro Destino, Pagado en Origen o Casillero: datos de envío, comprobante y etiqueta para Despachos.</span>
          {!puedeAgencia && a?.motivo && <span className="mt-1 block text-xs text-amber-800">{a.motivo}</span>}
        </button>
        <button type="button" disabled={!puedeRetiro || ocupado} onClick={retiro}
          className={`${opcion} border-neutral-200 bg-white enabled:hover:border-amber-400 enabled:hover:bg-amber-50`}>
          <b className="block font-semibold text-neutral-900">{ocupado ? 'Marcando…' : 'Retiro personal'}</b>
          <span className="block text-xs text-neutral-600">Pasa a buscarlo y paga al retirar. La unidad queda apartada, no le llegan recordatorios y su etiqueta sale en Despachos → Retiros. Cuando venga: «Entregado»; si no viene: «No retiró».</span>
          {!puedeRetiro && r?.motivo && <span className="mt-1 block text-xs text-amber-800">{r.motivo}</span>}
        </button>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-800">{error}</p>}
        <div className="flex justify-end pt-1">
          <button type="button" onClick={onCerrar} disabled={ocupado} className="rounded-lg border border-neutral-300 px-4 py-2 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">Cancelar</button>
        </div>
      </div>
    </Ventana>
  )
}

/** Cabecera de la conversación (Mensajes). */
export function EnvioPorFueraEnCabecera({ pack, adjuntos, onCambio }: { pack: string; adjuntos: AdjuntoChat[]; onCambio?: () => void }) {
  const puede = useOtraAgencia()
  const [ambos, setAmbos] = useState<Ambos | null>(null)
  const [abierta, setAbierta] = useState(false)
  // Cambia al elegir: los componentes de estado vuelven a leer lo suyo.
  const [vuelta, setVuelta] = useState(0)
  const cargar = useCallback(async () => setAmbos(await cargarAmbos(pack)), [pack])
  useEffect(() => { if (puede) void cargar() }, [puede, cargar])
  if (!puede || !ambos) return null
  const { agencia: a, retiro: r } = ambos
  // Ya elegido: su estado (corregir la agencia / Entregado · No retiró · Quitar).
  if (a?.pedido) return <AgenciaEnCabecera key={vuelta} pack={pack} adjuntos={adjuntos} onCambio={() => { void cargar(); onCambio?.() }} />
  if (r?.estado) return <RetiroEnCabecera key={vuelta} pack={pack} onCambio={() => { void cargar(); onCambio?.() }} />
  if (!a?.disponible && !r?.disponible) return null
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)}
        title="No sale por MercadoEnvíos: otra agencia (MRW, Domesa…) o retiro personal"
        className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-neutral-600 hover:text-neutral-900 hover:underline underline-offset-2">
        Envío por fuera
      </button>
      {abierta && <Elegir pack={pack} ambos={ambos} adjuntos={adjuntos} onCerrar={() => setAbierta(false)}
        onHecho={async () => { setAbierta(false); await cargar(); setVuelta(v => v + 1); onCambio?.() }} />}
    </>
  )
}

/** Ventas → Por confirmar y Pagos ME: el mismo botón (trae el estado al tocar). */
export function BotonEnvioPorFuera({ pack, onCambio }: { pack: string; onCambio?: () => void }) {
  const puede = useOtraAgencia()
  const [ambos, setAmbos] = useState<Ambos | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!puede) return null
  const abrir = async () => {
    setCargando(true); setError(null)
    const b = await cargarAmbos(pack)
    setCargando(false)
    if (!b.agencia && !b.retiro) return setError('No se pudo abrir')
    if (b.retiro?.estado) return setError('Ya está marcada como retiro personal (se cierra en Despachos → Retiros o en Mensajes)')
    if (!b.agencia?.disponible && !b.retiro?.disponible) return setError(b.agencia?.motivo ?? b.retiro?.motivo ?? 'No se puede en esta venta')
    setAmbos(b)
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 text-[11px]">
      <button type="button" onClick={abrir} disabled={cargando}
        title="No sale por MercadoEnvíos: otra agencia (MRW, Domesa…) o retiro personal"
        className="font-medium text-neutral-600 underline-offset-2 hover:text-violet-800 hover:underline">
        {cargando ? 'Abriendo…' : 'Envío por fuera'}
      </button>
      {error && <span className="text-red-700">{error}</span>}
      {ambos && <Elegir pack={pack} ambos={ambos} onCerrar={() => setAmbos(null)} onHecho={() => { setAmbos(null); onCambio?.() }} />}
    </span>
  )
}
