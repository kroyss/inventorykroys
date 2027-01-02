'use client'
// [CO] Despachos de Colombia (21-12, mig. 231): lo que hay por despachar (Flex y drop-off) de todas las cuentas, y
// «Bajar etiquetas» arma la tanda: etiqueta de ML + producto interno, cantidad y nota, 4 por hoja.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { EncabezadoInfo } from '@/components/ui/Info'
import { Cargando, FilterPills } from '@/components/ui'
import type { FilaDespacho } from '@/lib/despachosML'

interface Tanda { id: number; cantidad: number; created_at: string; por: string | null }
interface Datos { filas: FilaDespacho[]; tandas: Tanda[]; errores: string[] }
type Filtro = 'todas' | 'flex' | 'dropoff'

const hora = (s: string) => new Date(s).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const esFlex = (f: FilaDespacho) => f.tipo === 'self_service'

function Chip({ tono, children, title }: { tono: 'verde' | 'azul' | 'gris' | 'ambar' | 'rojo'; children: React.ReactNode; title?: string }) {
  const c = { verde: 'bg-bien-fondo text-bien-texto border-bien-linea', azul: 'bg-info-fondo text-info-texto border-info-linea',
    gris: 'bg-suave text-texto-suave border-linea', ambar: 'bg-atencion-fondo text-atencion-texto-medio border-atencion-linea',
    rojo: 'bg-problema-fondo text-problema-texto border-problema-linea' }[tono]
  return <span title={title} className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${c}`}>{children}</span>
}

function Fila({ f, marcada, onMarcar }: { f: FilaDespacho; marcada: boolean; onMarcar: (v: boolean) => void }) {
  const cancelada = f.estado === 'cancelled'
  return (
    <li className={`flex gap-3 px-4 py-3 ${cancelada ? 'bg-problema-fondo/60' : ''}`}>
      <input type="checkbox" className="mt-1 h-4 w-4 accent-bien-solido" checked={marcada} disabled={cancelada}
        onChange={e => onMarcar(e.target.checked)} aria-label={`Elegir la venta ${f.venta}`} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-texto-tenue">
          <Chip tono={esFlex(f) ? 'verde' : 'azul'}>{f.nombreTipo}</Chip>
          {cancelada && <Chip tono="rojo">Cancelada en ML: no la envíes</Chip>}
          {f.impresa && !cancelada && <Chip tono="gris" title={`Bajada ${hora(f.impresa)}`}>Impresa · tanda {f.tanda}</Chip>}
          {!f.impresa && f.subestado === 'printed' && <Chip tono="ambar" title="Se imprimió desde el panel de MercadoLibre, no desde aquí">Impresa en ML</Chip>}
          {f.difiereML && <Chip tono="rojo" title={f.difiereML}>No coincide con Ventas</Chip>}
          {!f.registrada && <Chip tono="ambar" title="Todavía no está registrada en Ventas (no se descontó del inventario)">Sin registrar</Chip>}
          <span>{f.cuenta}</span><span>·</span><span className="num">#{f.venta}</span>
          {f.comprador && <><span>·</span><span className="truncate">{f.comprador}</span></>}
          <span>·</span><span>{hora(f.fecha)}</span>
        </div>
        <ul className="space-y-0.5">
          {f.productos.map((p, i) => (
            <li key={i} className="text-sm text-texto">
              <span className={`num font-semibold ${p.cantidad > 1 ? 'rounded bg-principal px-1.5 text-sobre-principal' : ''}`}>{p.cantidad}</span>
              <span className="ml-1.5">{p.nombre}</span>
              {!p.vinculado && <span className="ml-1.5 text-xs text-atencion-texto" title="Esta publicación no está vinculada a un producto: la etiqueta lleva el título de ML">⚠ sin vincular</span>}
            </li>
          ))}
        </ul>
        {f.difiereML && <p className="text-xs text-problema-texto">{f.difiereML}</p>}
        {f.nota && <p className="text-xs text-texto-suave"><span className="font-medium">Nota:</span> {f.nota}</p>}
      </div>
    </li>
  )
}

export default function DespachosML() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [bajando, setBajando] = useState(false)
  const [resultado, setResultado] = useState<{ ok: string; errores: string[] } | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true); setError(null)
    try {
      const r = await fetch('/api/despachos-ml', { cache: 'no-store' })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'No se pudo cargar')
      setDatos(d)
      // Por defecto quedan marcadas las que faltan imprimir.
      setMarcadas(new Set((d as Datos).filas.filter(f => !f.impresa && f.subestado !== 'printed' && f.estado !== 'cancelled').map(f => f.shipment)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar')
    } finally {
      setCargando(false)
    }
  }, [])
  useEffect(() => { const t = setTimeout(cargar, 0); return () => clearTimeout(t) }, [cargar])

  const filas = useMemo(() => (datos?.filas ?? []).filter(f => filtro === 'todas' || (filtro === 'flex') === esFlex(f)), [datos, filtro])
  const canceladas = filas.filter(f => f.estado === 'cancelled')
  const porImprimir = filas.filter(f => f.estado !== 'cancelled' && !f.impresa && f.subestado !== 'printed')
  const impresas = filas.filter(f => f.estado !== 'cancelled' && (f.impresa || f.subestado === 'printed'))
  const elegidas = filas.filter(f => marcadas.has(f.shipment) && f.estado !== 'cancelled')
  const marcar = (id: string, v: boolean) => setMarcadas(m => { const n = new Set(m); if (v) n.add(id); else n.delete(id); return n })
  const marcarTodas = (lista: FilaDespacho[], v: boolean) => setMarcadas(m => { const n = new Set(m); lista.forEach(f => v ? n.add(f.shipment) : n.delete(f.shipment)); return n })

  async function bajar() {
    if (!elegidas.length) return
    setBajando(true); setResultado(null)
    try {
      const r = await fetch('/api/despachos-ml/bajar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ envios: elegidas.map(f => f.shipment) }) })
      const d = await r.json()
      if (!r.ok) { setResultado({ ok: '', errores: [d.error ?? 'No se pudo bajar', ...(d.errores ?? [])] }); return }
      setResultado({ ok: `Tanda ${d.tanda}: ${d.cantidad} etiqueta${d.cantidad === 1 ? '' : 's'}. Se está descargando el PDF.`, errores: d.errores ?? [] })
      window.location.href = `/api/despachos-ml/tandas/${d.tanda}`
      await cargar()
    } catch (e) {
      setResultado({ ok: '', errores: [e instanceof Error ? e.message : 'No se pudo bajar'] })
    } finally {
      setBajando(false)
    }
  }

  const n = (t: Filtro) => (datos?.filas ?? []).filter(f => f.estado !== 'cancelled' && (t === 'todas' || (t === 'flex') === esFlex(f))).length

  return (
    <div className="space-y-4">
      <EncabezadoInfo title="Despachos" subtitle="Etiquetas Flex y drop-off de MercadoLibre con tu producto, la cantidad y la nota, 4 por hoja."
        actions={<>
          <button type="button" data-uso="despml_actualizar" className="btn-secondary" onClick={cargar} disabled={cargando}>{cargando ? 'Actualizando…' : 'Actualizar'}</button>
          <button type="button" data-uso="despml_bajar" className="btn-primary" onClick={bajar} disabled={bajando || !elegidas.length}>
            {bajando ? 'Bajando etiquetas…' : `Bajar etiquetas${elegidas.length ? ` (${elegidas.length})` : ''}`}
          </button>
        </>}
        info={<div className="space-y-1.5 text-sm">
          <p>Aquí salen las ventas <b>Flex</b> y <b>drop-off</b> de todas tus cuentas que MercadoLibre tiene listas para despachar. Las de Full no salen: las despacha ML.</p>
          <p><b>Bajar etiquetas</b> pide a ML las etiquetas marcadas y les agrega <b>tu nombre del producto</b> (si la publicación está vinculada), la <b>cantidad</b> (resaltada con 2 o más) y la <b>nota</b> de la venta. Salen 4 por hoja.</p>
          <p>Cada bajada es una <b>tanda</b>: puedes bajar varias veces al día y volver a descargar el PDF de una tanda. Para reimprimir una sola etiqueta, márcala en «Ya impresas» y bájala otra vez.</p>
          <p>Al bajarla, ML la marca como impresa (igual que desde su panel). Si una venta se cancela después de imprimirla, sale en rojo.</p>
        </div>} />

      {datos && datos.errores.length > 0 && (
        <div className="rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-xs text-atencion-texto-medio">
          <p className="font-medium">MercadoLibre no respondió algunas consultas (se reintenta al actualizar):</p>
          <ul className="mt-1 list-disc pl-4">{datos.errores.slice(0, 5).map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      {resultado && (
        <div className={`rounded-lg border px-3 py-2 text-sm ${resultado.ok ? 'border-bien-linea bg-bien-fondo text-bien-texto-medio' : 'border-problema-linea bg-problema-fondo text-problema-texto'}`}>
          {resultado.ok && <p className="font-medium">{resultado.ok}</p>}
          {resultado.errores.length > 0 && <>
            <p className={resultado.ok ? 'mt-1 text-atencion-texto-medio' : 'font-medium'}>{resultado.ok ? 'Estas no salieron:' : resultado.errores[0]}</p>
            <ul className="mt-1 list-disc pl-4 text-xs">{(resultado.ok ? resultado.errores : resultado.errores.slice(1)).map((e, i) => <li key={i}>{e}</li>)}</ul>
          </>}
        </div>
      )}
      {error && <div className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</div>}

      <FilterPills<Filtro> value={filtro} onChange={setFiltro}
        options={[{ value: 'todas', label: 'Todas', count: n('todas') }, { value: 'flex', label: 'Flex', count: n('flex') }, { value: 'dropoff', label: 'Drop-off', count: n('dropoff') }]} />

      {!datos ? <Cargando /> : (
        <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm">
          {canceladas.length > 0 && <Grupo titulo="Canceladas después de imprimir" nota="No las envíes" filas={canceladas} marcadas={marcadas} marcar={marcar} />}
          <Grupo titulo="Por imprimir" nota="Listas para bajar la etiqueta" filas={porImprimir} marcadas={marcadas} marcar={marcar}
            todas={v => marcarTodas(porImprimir, v)}
            vacio="Nada por imprimir. Cuando entre una venta Flex o drop-off aparece aquí (toca Actualizar)." />
          {impresas.length > 0 && <Grupo titulo="Ya impresas, por despachar" nota="Márcala para reimprimir" filas={impresas} marcadas={marcadas} marcar={marcar}
            todas={v => marcarTodas(impresas, v)} />}
        </div>
      )}

      {datos && datos.tandas.length > 0 && (
        <div className="rounded-xl border border-linea bg-tarjeta shadow-sm">
          <p className="border-b border-linea-suave px-4 py-2.5 text-sm font-medium text-texto-medio">Tandas bajadas</p>
          <ul className="divide-y divide-linea-suave">
            {datos.tandas.map(t => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
                <span className="text-texto-medio">Tanda {t.id} · <span className="num">{t.cantidad}</span> etiqueta{t.cantidad === 1 ? '' : 's'}
                  <span className="text-texto-apagado"> · {hora(t.created_at)}{t.por ? ` · ${t.por}` : ''}</span></span>
                <a className="text-sm font-medium text-bien-texto hover:underline" href={`/api/despachos-ml/tandas/${t.id}`}>Bajar PDF</a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function Grupo({ titulo, nota, filas, marcadas, marcar, todas, vacio }: {
  titulo: string; nota: string; filas: FilaDespacho[]; marcadas: Set<string>; marcar: (id: string, v: boolean) => void
  todas?: (v: boolean) => void; vacio?: string
}) {
  const todasMarcadas = filas.length > 0 && filas.every(f => marcadas.has(f.shipment))
  return (
    <section className="border-b border-linea-suave last:border-b-0">
      <div className="flex items-center justify-between gap-2 bg-suave px-4 py-2">
        <p className="text-sm font-medium text-texto-medio">{titulo} <span className="num text-texto-apagado">{filas.length}</span>
          <span className="ml-2 text-xs font-normal text-texto-apagado">{nota}</span></p>
        {todas && filas.length > 0 && (
          <button type="button" className="text-xs font-medium text-bien-texto hover:underline" onClick={() => todas(!todasMarcadas)}>
            {todasMarcadas ? 'Quitar todas' : 'Marcar todas'}
          </button>
        )}
      </div>
      {filas.length ? (
        <ul className="divide-y divide-linea-suave">
          {filas.map(f => <Fila key={f.shipment} f={f} marcada={marcadas.has(f.shipment)} onMarcar={v => marcar(f.shipment, v)} />)}
        </ul>
      ) : vacio ? <p className="px-4 py-6 text-center text-sm text-texto-apagado">{vacio}</p> : null}
    </section>
  )
}
