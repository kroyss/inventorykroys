'use client'
// «Envío por fuera» (01-12-2026, el dueño): UNA sola entrada para lo que no sale por MercadoEnvíos. Al tocarla se elige
//   - Otra agencia (MRW, Domesa, Zoom, Tealca… · components/despachos/OtraAgencia.tsx, mig 200), o
//   - Retiro personal, y ahí «¿Cuándo paga?»:
//       · Al retirar (mig 203): se aparta y se cierra con Entregado / No retiró (components/despachos/Retiros.tsx).
//       · Ya pagó (mig 205, pedido de SHOPIT_VE): el mismo formulario de Otra agencia como «Entrega personal»: el pago
//         va a Pagos ME / Por confirmar y su etiqueta al lote de Despachos (se imprime con las demás); además queda
//         por retirar en Despachos → Retiros.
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

const OPCION = 'w-full rounded-xl border px-4 py-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60'

/** La ventanita para elegir. Cada opción dice por qué no se puede, si no se puede. */
function Elegir({ pack, ambos, adjuntos, onCerrar, onHecho }: {
  pack: string; ambos: Ambos; adjuntos?: AdjuntoChat[]; onCerrar: () => void; onHecho: () => void
}) {
  const [paso, setPaso] = useState<'elegir' | 'cuando' | 'agencia' | 'entrega'>('elegir')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const a = ambos.agencia, r = ambos.retiro
  const puedeAgencia = !!a?.disponible && !a.pedido && !a.soloEntrega
  const puedeRetiro = !!r?.disponible
  // «Ya pagó» usa el formulario de agencia: hace falta que la venta admita un pedido.
  const puedeEntrega = puedeRetiro && !!a?.disponible && !a.pedido

  if ((paso === 'agencia' || paso === 'entrega') && a) {
    return <VentanaAgencia pack={pack} estado={a} adjuntos={adjuntos} entregaInicial={paso === 'entrega'}
      onCerrar={onCerrar} onGuardado={() => onHecho()} />
  }
  const alRetirar = async () => {
    setOcupado(true); setError(null)
    try { await accion(pack, 'marcar'); onHecho() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(false) }
  }

  if (paso === 'cuando') {
    return (
      <Ventana titulo="Retiro personal" onCerrar={() => { if (!ocupado) onCerrar() }}>
        <div className="space-y-2 text-sm">
          <p className="text-neutral-600">Pasa a buscarlo. ¿Cuándo paga?</p>
          <button type="button" disabled={ocupado} onClick={alRetirar}
            className={`${OPCION} border-neutral-200 bg-white enabled:hover:border-amber-400 enabled:hover:bg-amber-50`}>
            <b className="block font-semibold text-neutral-900">{ocupado ? 'Marcando…' : 'Paga al retirar'}</b>
            <span className="block text-xs text-neutral-600">La unidad queda apartada y no le llegan recordatorios de pago. Su etiqueta sale en Despachos → Retiros. Cuando venga y pague: «Entregado»; si no viene: «No retiró».</span>
          </button>
          <button type="button" disabled={ocupado || !puedeEntrega} onClick={() => setPaso('entrega')}
            className={`${OPCION} border-neutral-200 bg-white enabled:hover:border-emerald-400 enabled:hover:bg-emerald-50`}>
            <b className="block font-semibold text-neutral-900">Ya pagó (antes de retirar)</b>
            <span className="block text-xs text-neutral-600">Cargas sus datos y el comprobante, como con una agencia: el pago se verifica en Pagos ME y su etiqueta «ENTREGA PERSONAL» entra al lote de Despachos para imprimirla con las demás. Cuando venga: «Entregado».</span>
            {!puedeEntrega && a?.motivo && <span className="mt-1 block text-xs text-amber-800">{a.motivo}</span>}
          </button>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-red-800">{error}</p>}
          <div className="flex justify-between gap-2 pt-1">
            <button type="button" onClick={() => setPaso('elegir')} disabled={ocupado} className="rounded-lg px-2 py-2 text-sm font-medium text-neutral-600 hover:text-neutral-900 disabled:opacity-50">← Atrás</button>
            <button type="button" onClick={onCerrar} disabled={ocupado} className="rounded-lg border border-neutral-300 px-4 py-2 font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">Cancelar</button>
          </div>
        </div>
      </Ventana>
    )
  }

  return (
    <Ventana titulo="Envío por fuera" onCerrar={onCerrar}>
      <div className="space-y-2 text-sm">
        <p className="text-neutral-600">No sale por MercadoEnvíos. ¿Cómo lo recibe?</p>
        <button type="button" disabled={!puedeAgencia} onClick={() => setPaso('agencia')}
          className={`${OPCION} border-neutral-200 bg-white enabled:hover:border-violet-400 enabled:hover:bg-violet-50`}>
          <b className="block font-semibold text-neutral-900">Otra agencia</b>
          <span className="block text-xs text-neutral-600">MRW, Domesa, Zoom, Tealca… Cobro Destino, Pagado en Origen o Casillero: datos de envío, comprobante y etiqueta para Despachos.</span>
          {!puedeAgencia && a?.motivo && <span className="mt-1 block text-xs text-amber-800">{a.motivo}</span>}
        </button>
        <button type="button" disabled={!puedeRetiro} onClick={() => setPaso('cuando')}
          className={`${OPCION} border-neutral-200 bg-white enabled:hover:border-amber-400 enabled:hover:bg-amber-50`}>
          <b className="block font-semibold text-neutral-900">Retiro personal</b>
          <span className="block text-xs text-neutral-600">Pasa a buscarlo. Después eliges si paga al retirar o si ya pagó (con comprobante, como una agencia).</span>
          {!puedeRetiro && r?.motivo && <span className="mt-1 block text-xs text-amber-800">{r.motivo}</span>}
        </button>
        <div className="flex justify-end pt-1">
          <button type="button" onClick={onCerrar} className="rounded-lg border border-neutral-300 px-4 py-2 font-medium text-neutral-700 hover:bg-neutral-50">Cancelar</button>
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
  const [yaPago, setYaPago] = useState(false)
  // Cambia al elegir: los componentes de estado vuelven a leer lo suyo.
  const [vuelta, setVuelta] = useState(0)
  const cargar = useCallback(async () => setAmbos(await cargarAmbos(pack)), [pack])
  useEffect(() => { if (puede) void cargar() }, [puede, cargar])
  if (!puede || !ambos) return null
  const { agencia: a, retiro: r } = ambos
  const cambio = () => { void cargar(); setVuelta(v => v + 1); onCambio?.() }
  const entregaPagada = a?.pedido?.cobro === 'entrega'
  // Entrega personal ya pagada (mig 205): su pedido (corregir / pago) y, mientras espera, Entregado · No retiró.
  if (entregaPagada) return (
    <>
      <AgenciaEnCabecera key={`a${vuelta}`} pack={pack} adjuntos={adjuntos} onCambio={cambio} />
      {r?.estado && <RetiroEnCabecera key={`r${vuelta}`} pack={pack} onCambio={cambio} />}
    </>
  )
  // Ya elegido: su estado (corregir la agencia / Entregado · No retiró · Quitar).
  if (a?.pedido) return <AgenciaEnCabecera key={vuelta} pack={pack} adjuntos={adjuntos} onCambio={cambio} />
  if (r?.estado) return (
    <>
      <RetiroEnCabecera key={vuelta} pack={pack} onCambio={cambio} />
      {/* Marcada «paga al retirar» y al final pagó antes: pasa a entrega personal con su comprobante. */}
      {r.estado === 'espera' && a?.soloEntrega && (
        <button type="button" onClick={() => setYaPago(true)}
          title="El comprador ya pagó: cargar el comprobante (pasa a Pagos ME y su etiqueta al lote de Despachos)"
          className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-emerald-700 hover:underline underline-offset-2">
          Ya pagó
        </button>
      )}
      {yaPago && a && <VentanaAgencia pack={pack} estado={a} adjuntos={adjuntos} entregaInicial
        onCerrar={() => setYaPago(false)} onGuardado={() => { setYaPago(false); cambio() }} />}
    </>
  )
  if (!a?.disponible && !r?.disponible) return null
  return (
    <>
      <button type="button" onClick={() => setAbierta(true)}
        title="No sale por MercadoEnvíos: otra agencia (MRW, Domesa…) o retiro personal"
        className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-neutral-600 hover:text-neutral-900 hover:underline underline-offset-2">
        Envío por fuera
      </button>
      {abierta && <Elegir pack={pack} ambos={ambos} adjuntos={adjuntos} onCerrar={() => setAbierta(false)}
        onHecho={() => { setAbierta(false); cambio() }} />}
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
