'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { CEROS, hace, motivo, nivel, waLink, type BaseCliente, type Empresa as Uso, type Motivo } from './AdopcionPanel'
import { Icono, type NombreIcono } from './Iconos'

// Plataforma → Hoy (28-11, el dueño, Fase 1): una sola bandeja con lo que espera por ti, cada cosa con su acción.
// Sale de lo que ya existe: pagos reportados (/api/plataforma/cobros), casos de soporte abiertos
// (/api/plataforma/casos-soporte?tickets=1), clientes con un motivo de «Para atender» (el mismo cálculo de Clientes,
// /api/plataforma/adopcion) y Novedades en borrador (/api/plataforma/novedades).

interface Pago { id: number; organizacion_id: number; organizacion: string; persona: string | null; monto_usd: number; metodo: string; creado_at: string; repetida: number }
interface Caso { id: number; estado: string; empresa: string | null; persona: string | null; pantalla: string | null; updated_at: string; mensajes: { autor: string; texto: string }[] }
interface Novedad { id: number; titulo: string; publicada_at: string | null }

const usd = (n: number) => `$${n.toLocaleString('de-DE', { maximumFractionDigits: 2 })}`
const usd2 = (n: number) => `$${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const leer = <T,>(url: string, sacar: (d: Record<string, unknown>) => T): Promise<T | null> =>
  fetch(url).then(r => (r.ok ? r.json() : null)).then(d => (d ? sacar(d) : null)).catch(() => null)

// 28-11: más del 15 % de lo cobrado en el mes = la línea de IA se pone en rojo.
const IA_TOPE_PCT = 15

export default function HoyPanel({ base, inicialCobros, refrescar, onPagos, onSoporte, onAbrir, onNovedades, onGastoIA }: {
  base: BaseCliente[]; inicialCobros: unknown
  /** Cambia cuando Plataforma relee los pendientes (cada 2 min): la bandeja se vuelve a pedir. */
  refrescar: string
  onPagos: () => void; onSoporte: (casoId: number) => void; onAbrir: (empresaId: number) => void; onNovedades: () => void
  onGastoIA: () => void
}) {
  const [pagos, setPagos] = useState<Pago[] | null>(() => (inicialCobros as { pendientes?: Pago[] } | null)?.pendientes ?? null)
  const [casos, setCasos] = useState<Caso[] | null>(null)
  const [uso, setUso] = useState<Uso[] | null>(null)
  const [borradores, setBorradores] = useState<Novedad[] | null>(null)
  const [ia, setIa] = useState<{ hoy: number; mes: number; cobrado: number } | null>(null)

  useEffect(() => {
    let vivo = true
    leer('/api/plataforma/cobros', d => (d.pendientes as Pago[]) ?? []).then(x => { if (vivo && x) setPagos(x) })
    leer('/api/plataforma/casos-soporte?tickets=1', d => ((d.casos as Caso[]) ?? []).filter(c => c.estado === 'abierto')).then(x => { if (vivo) setCasos(x ?? []) })
    leer('/api/plataforma/adopcion?dias=7', d => (d.empresas as Uso[]) ?? []).then(x => { if (vivo) setUso(x ?? []) })
    leer('/api/plataforma/negocio', d => {
      const m = d.mes as { ia_cuentas: number; ia_internas: number; cobrado: number }
      return { hoy: (d.hoy as { ia_hoy: number }).ia_hoy, mes: m.ia_cuentas + m.ia_internas, cobrado: m.cobrado }
    }).then(x => { if (vivo) setIa(x) })
    leer('/api/plataforma/novedades', d => ((d.novedades as Novedad[]) ?? []).filter(n => !n.publicada_at)).then(x => { if (vivo) setBorradores(x ?? []) })
    return () => { vivo = false }
  }, [refrescar])

  // Los clientes con un motivo (mismo cálculo que «Para atender» en Clientes): vencen primero, después el resto.
  const porId = new Map((uso ?? []).map(e => [e.id, e]))
  const conMotivo = uso == null ? null : base
    .filter(b => b.activa && !b.interna)
    .map(b => {
      const e = { ...CEROS, ...porId.get(b.id), id: b.id, nombre: b.nombre } as Uso
      return { b, m: e.propia ? null : motivo(b, e, nivel(e)), e }
    })
    .filter((x): x is { b: BaseCliente; m: Motivo; e: Uso } => !!x.m)
    .sort((x, y) => Number(y.m.grave) - Number(x.m.grave))
  const vencen = conMotivo?.filter(x => x.m.k === 'vence') ?? null
  const empujon = conMotivo?.filter(x => x.m.k !== 'vence') ?? null

  const cargando = pagos == null || casos == null || conMotivo == null || borradores == null
  const total = (pagos?.length ?? 0) + (casos?.length ?? 0) + (vencen?.length ?? 0) + (empujon?.length ?? 0) + (borradores?.length ?? 0)

  if (cargando) return (
    <div className="space-y-3" aria-busy="true">
      {[0, 1, 2].map(i => <div key={i} className="h-24 animate-pulse rounded-xl bg-neutral-100 motion-reduce:animate-none" />)}
    </div>
  )

  // Lo que se paga a Anthropic (todo: clientes e internas). En rojo si pasa el tope sobre lo cobrado.
  const iaPct = ia && ia.cobrado > 0 ? Math.round((ia.mes / ia.cobrado) * 100) : null
  const iaAlta = iaPct != null && iaPct > IA_TOPE_PCT
  const lineaIA = ia && (
    <button onClick={onGastoIA} title="Ver el gasto de IA"
      className={`flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors ${iaAlta ? 'border-red-200 bg-red-50 text-red-800 hover:border-red-300' : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300'}`}>
      <Icono n="pieza" className="h-4 w-4" />
      <span>IA pagada a Anthropic:</span>
      <b className="font-semibold tabular-nums text-neutral-900">{usd2(ia.hoy)}</b><span>hoy ·</span>
      <b className="font-semibold tabular-nums text-neutral-900">{usd2(ia.mes)}</b><span>este mes</span>
      {iaPct != null && <span className={iaAlta ? 'font-semibold' : 'text-neutral-400'}>({iaPct} % de lo cobrado{iaAlta ? `, más del ${IA_TOPE_PCT} %` : ''})</span>}
      <Icono n="derecha" className="ml-auto h-4 w-4 text-neutral-400" />
    </button>
  )

  if (total === 0) return (
    <div className="space-y-4">{lineaIA}
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-white px-6 py-14 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-lime-100 text-lime-800"><Icono n="check" className="h-5 w-5" /></span>
      <p className="text-base font-semibold text-neutral-900">Todo al día</p>
      <p className="max-w-sm text-sm text-neutral-500">No hay pagos por revisar, casos de soporte abiertos ni clientes que pidan atención. Cuando llegue algo, aparece aquí.</p>
    </div>
    </div>
  )

  return (
    <div className="space-y-4" aria-live="polite">
      {lineaIA}
      <p className="text-sm text-neutral-600">
        <b className="font-semibold text-neutral-900 tabular-nums">{total}</b> {total === 1 ? 'cosa espera' : 'cosas esperan'} por ti. Lo más urgente, arriba.
      </p>

      {!!pagos?.length && (
        <Bloque icono="dinero" titulo="Pagos por revisar" n={pagos.length} tono="rojo"
          accion={<button onClick={onPagos} className="btn-primary text-xs">Revisar pagos</button>}>
          {pagos.map(p => (
            <Fila key={p.id} titulo={p.organizacion} detalle={[p.persona, `${usd(p.monto_usd)} por ${p.metodo}`, `reportado ${hace(p.creado_at)}`].filter(Boolean).join(' · ')}
              marca={p.repetida > 0 ? <Chip tono="rojo">Referencia repetida</Chip> : null}
              acciones={<button onClick={onPagos} className="btn-secondary text-xs">Revisar</button>} />
          ))}
        </Bloque>
      )}

      {!!casos?.length && (
        <Bloque icono="salvavidas" titulo="Soporte sin responder" n={casos.length} tono="rojo">
          {casos.map(c => {
            const ultimo = c.mensajes.filter(m => m.autor !== 'soporte').at(-1)?.texto ?? ''
            return (
              <Fila key={c.id} titulo={[c.empresa, c.persona].filter(Boolean).join(' · ') || `Caso ${c.id}`}
                detalle={`${ultimo ? `«${ultimo.length > 110 ? `${ultimo.slice(0, 110)}…` : ultimo}» · ` : ''}${hace(c.updated_at)}${c.pantalla ? ` · en ${c.pantalla}` : ''}`}
                acciones={<button onClick={() => onSoporte(c.id)} className="btn-secondary text-xs">Responder</button>} />
            )
          })}
        </Bloque>
      )}

      {!!vencen?.length && (
        <Bloque icono="calendario" titulo="Vencen pronto" n={vencen.length} tono="ambar"
          ayuda="Plan o prueba que vence en 5 días o menos.">
          {vencen.map(({ b, m }) => <FilaCliente key={b.id} b={b} m={m} onAbrir={onAbrir} />)}
        </Bloque>
      )}

      {!!empujon?.length && (
        <Bloque icono="persona" titulo="Necesitan un empujón" n={empujon.length} tono="ambar"
          ayuda="No conectaron MercadoLibre, no entran hace más de 7 días o entran pero no usan nada.">
          {empujon.map(({ b, m }) => <FilaCliente key={b.id} b={b} m={m} onAbrir={onAbrir} />)}
        </Bloque>
      )}

      {!!borradores?.length && (
        <Bloque icono="megafono" titulo="Novedades en borrador" n={borradores.length} tono="gris"
          ayuda="Los clientes no las ven hasta que las publiques."
          accion={<button onClick={onNovedades} className="btn-secondary text-xs">Ver borradores</button>}>
          {borradores.map(n => <Fila key={n.id} titulo={n.titulo} />)}
        </Bloque>
      )}
    </div>
  )
}

const TONO = {
  rojo: { icono: 'bg-red-50 text-red-700', n: 'bg-red-500 text-white' },
  ambar: { icono: 'bg-amber-50 text-amber-700', n: 'bg-amber-100 text-amber-800' },
  gris: { icono: 'bg-neutral-100 text-neutral-600', n: 'bg-neutral-100 text-neutral-600' },
}

function Bloque({ icono, titulo, n, tono, ayuda, accion, children }: {
  icono: NombreIcono; titulo: string; n: number; tono: keyof typeof TONO; ayuda?: string; accion?: ReactNode; children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-neutral-200 bg-white shadow-sm" aria-labelledby={`hoy-${icono}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-neutral-100 px-4 py-3">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONO[tono].icono}`}><Icono n={icono} className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <h2 id={`hoy-${icono}`} className="flex items-center gap-2 text-sm font-semibold text-neutral-900">
            {titulo}<span className={`rounded-full px-1.5 text-xs font-semibold leading-5 tabular-nums ${TONO[tono].n}`}>{n}</span>
          </h2>
          {ayuda && <p className="text-xs text-neutral-500">{ayuda}</p>}
        </div>
        {accion}
      </header>
      <ul className="divide-y divide-neutral-100">{children}</ul>
    </section>
  )
}

function Fila({ titulo, detalle, marca, acciones }: { titulo: string; detalle?: string; marca?: ReactNode; acciones?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><span className="truncate text-sm font-medium text-neutral-900">{titulo}</span>{marca}</div>
        {detalle && <p className="break-words text-xs text-neutral-500">{detalle}</p>}
      </div>
      {acciones && <div className="flex shrink-0 items-center gap-1.5">{acciones}</div>}
    </li>
  )
}

function Chip({ tono, children }: { tono: 'rojo' | 'ambar'; children: ReactNode }) {
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tono === 'rojo' ? 'bg-red-50 text-red-700 ring-red-200' : 'bg-amber-50 text-amber-800 ring-amber-200'}`}>{children}</span>
}

function FilaCliente({ b, m, onAbrir }: { b: BaseCliente; m: Motivo; onAbrir: (id: number) => void }) {
  return (
    <Fila titulo={b.nombre} detalle={b.detalle} marca={<Chip tono={m.grave ? 'rojo' : 'ambar'}>{m.t}</Chip>}
      acciones={<>
        {b.whatsapp && (
          <a href={waLink(b.whatsapp)} target="_blank" rel="noreferrer" aria-label={`Escribirle por WhatsApp a ${b.nombre}`} title={`WhatsApp ${b.whatsapp}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-300 bg-white text-emerald-700 hover:border-neutral-400 hover:bg-neutral-50">
            <Icono n="whatsapp" className="h-4 w-4" />
          </a>
        )}
        <button onClick={() => onAbrir(b.id)} className="btn-secondary text-xs">Abrir ficha</button>
      </>} />
  )
}
