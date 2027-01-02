'use client'
// «Envío por fuera» (01-12-2026, el dueño): UNA sola entrada y UNA sola pantalla para lo que no sale por MercadoEnvíos:
// el formulario de Otra agencia, donde «Retiro personal» es una opción más junto a las agencias:
//   - Agencia (MRW, Domesa, Zoom, Tealca… · components/despachos/OtraAgencia.tsx, mig 200): Cobro Destino / Origen / Casillero.
//   - Retiro personal: los mismos botones pasan a «Paga al retirar» / «Ya pagó»:
//       · Al retirar (mig 203): se aparta y se cierra con Entregado / No retiró (components/despachos/Retiros.tsx).
//       · Ya pagó (mig 205, pedido de SHOPIT_VE): datos del comprador + comprobante («ENTREGA PERSONAL»): el pago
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

/** Una sola pantalla (01-12, el dueño): el formulario de Otra agencia con «Retiro personal» como una opción más
 *  junto a las agencias; ahí los botones de cobro pasan a «Paga al retirar» / «Ya pagó». */
function Elegir({ pack, ambos, adjuntos, onCerrar, onHecho }: {
  pack: string; ambos: Ambos; adjuntos?: AdjuntoChat[]; onCerrar: () => void; onHecho: () => void
}) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const a = ambos.agencia, r = ambos.retiro
  const puedeRetiro = !!r?.disponible
  if (a?.disponible && !a.pedido) {
    return <VentanaAgencia pack={pack} estado={a} adjuntos={adjuntos} onCerrar={onCerrar} onGuardado={() => onHecho()}
      retiro={{ puede: puedeRetiro, motivo: r?.motivo ?? null, marcar: () => accion(pack, 'marcar') }} />
  }
  // La venta no admite pedido de agencia (p.ej. ya tiene guía): solo queda el retiro que paga al retirar.
  const alRetirar = async () => {
    setOcupado(true); setError(null)
    try { await accion(pack, 'marcar'); onHecho() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(false) }
  }
  return (
    <Ventana titulo="Retiro personal" onCerrar={() => { if (!ocupado) onCerrar() }}>
      <div className="space-y-2 text-sm">
        <p className="text-texto-suave">Pasa a buscarlo y paga al retirar. La unidad queda apartada y su etiqueta sale en Despachos → Retiros.</p>
        {a?.motivo && <p className="text-xs text-atencion-texto-medio">Otra agencia o «Ya pagó» no se pueden aquí: {a.motivo}</p>}
        {error && <p role="alert" className="rounded-lg bg-problema-fondo px-3 py-2 text-problema-texto-medio">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCerrar} disabled={ocupado} className="btn-secondary text-sm">Cancelar</button>
          <button type="button" onClick={alRetirar} disabled={ocupado} className="btn-primary text-sm">{ocupado ? 'Marcando…' : 'Marcar retiro personal'}</button>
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
          className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-bien-texto hover:underline underline-offset-2">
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
        className="inline-flex h-6 shrink-0 items-center gap-0.5 text-[11px] font-medium text-texto-suave hover:text-texto-fuerte hover:underline underline-offset-2">
        Envío por fuera
        {/* 09-12 (el dueño): la misma flechita de los menús del sistema, para que se note que abre opciones. */}
        <svg viewBox="0 0 24 24" className="w-3 h-3 text-texto-apagado" fill="none" stroke="currentColor" strokeWidth={2.2}
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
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
        className="font-medium text-texto-suave underline-offset-2 hover:text-especial-texto-medio hover:underline">
        {cargando ? 'Abriendo…' : 'Envío por fuera'}
      </button>
      {error && <span className="text-problema-texto">{error}</span>}
      {ambos && <Elegir pack={pack} ambos={ambos} onCerrar={() => setAmbos(null)} onHecho={() => { setAmbos(null); onCambio?.() }} />}
    </span>
  )
}
