'use client'
// Despachos → «Pasar lista» (18-12-2026, mig. 229) [VE]. Pedido de una clienta con mucho volumen y dos personas en la
// tienda: antes de cerrar la jornada se marca cada paquete impreso, en el orden de las ventas: Empacado o Con novedad
// (con nota), con quién y a qué hora. Las compras del mismo comprador salen juntas para revisar si van en un solo
// paquete. No es obligatorio: si nadie marca, Despachos funciona igual (solo avisa al cerrar si la lista quedó a medias).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from '@/components/ui/Link'
import { EmptyState } from '@/components/ui'
import { EncabezadoInfo } from '@/components/ui/Info'
import { useVistoNuevo } from '@/components/ui/Nuevo'

type Estado = 'ok' | 'falta' | null
interface Paquete {
  id: number; venta: string | null; guia: string | null; carrier: string; agencia: string | null; lote_id: number; impresa_at: string
  fecha_venta: string; comprador: string | null; apodo: string | null; nota: string | null
  items: { producto: string; cantidad: number }[]
  lista_estado: Estado; lista_nota: string | null; lista_at: string | null; lista_por: string | null
}
export interface DatosLista {
  jornada: { id: number; opened_at: string; closed_at: string | null; status: 'ABIERTA' | 'CERRADA'; editable?: boolean } | null
  paquetes: Paquete[]
  /** 18-12: la jornada abierta y la última cerrada (las dos que se pueden marcar), para las pestañas. */
  actual?: { id: number; opened_at: string } | null
  anterior?: { id: number; closed_at: string } | null
}

type Filtro = 'todos' | 'sin' | 'falta' | 'ok'
const FILTROS: { k: Filtro; t: string }[] = [
  { k: 'todos', t: 'Todos' }, { k: 'sin', t: 'Sin marcar' }, { k: 'falta', t: 'Con novedad' }, { k: 'ok', t: 'Empacados' },
]

/** Ícono de la lista (portapapeles con check): botón de Despachos y de Historial (18-12, solo ícono). */
export function IconoLista({ className = 'h-[18px] w-[18px]' }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
      <rect x="9" y="3" width="6" height="4" rx="1" />
      <path d="m9 14 2 2 4-4" />
    </svg>
  )
}

// 21-12: en hora de Venezuela (Despachos es VE), no la del navegador: desde Colombia salía una hora menos.
const hora = (s: string) => new Date(s).toLocaleTimeString('es-VE', { timeZone: 'America/Caracas', hour: 'numeric', minute: '2-digit' })
const fechaHora = (s: string) => new Date(s).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit' })
/** 21-12: un segundo toque a menos de esto de haber marcado NO desmarca (doble toque en el celular marcaba y desmarcaba). */
const DOBLE_TOQUE_MS = 2000
const ahora = () => Date.now()   // solo en los toques (el lint lo confunde con el render)
const transportista = (p: Paquete) => p.carrier === 'AGENCIA' ? (p.agencia ?? 'Agencia') : p.carrier

export default function PasarLista({ inicial, jornadaId = null }: { inicial: DatosLista | null; jornadaId?: string | null }) {
  useVistoNuevo('pasar_lista')
  const [data, setData] = useState<DatosLista | null>(inicial)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [buscar, setBuscar] = useState('')
  const [guardando, setGuardando] = useState<number | null>(null)
  const [notaDe, setNotaDe] = useState<{ id: number; texto: string } | null>(null)
  const editando = useRef(false)
  // 18-12: la abierta y la última cerrada se marcan; las más viejas, solo lectura (y no se releen).
  const cerrada = useRef(!!inicial?.jornada && inicial.jornada.editable === false)
  const soloLectura = !!data?.jornada && data.jornada.editable === false
  const esCerrada = data?.jornada?.status === 'CERRADA'
  useEffect(() => { cerrada.current = soloLectura }, [soloLectura])
  useEffect(() => { editando.current = notaDe !== null || guardando !== null }, [notaDe, guardando])

  const cargar = useCallback(async () => {
    try {
      const res = await fetch(jornadaId ? `/api/despachos/lista?jornada=${jornadaId}` : '/api/despachos/lista', { cache: 'no-store' })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { setError(body.error ?? 'No se pudo cargar la lista. Vuelve a intentar.'); return }
      setData(body)
    } catch {
      setError('Sin conexión: no se pudo actualizar la lista.')
    }
  }, [jornadaId])

  // Dos personas pueden marcar a la vez: se relee cada 30 s (salvo mientras escribes una nota o se guarda algo).
  useEffect(() => {
    // Si el servidor no alcanzó a traerla (tarda más de 1,5 s), se pide apenas se abre la pantalla.
    const primera = inicial ? null : setTimeout(() => { void cargar() }, 0)
    // Una jornada cerrada ya no cambia: no se relee.
    const t = setInterval(() => { if (!cerrada.current && !editando.current && document.visibilityState === 'visible') void cargar() }, 30_000)
    return () => { clearInterval(t); if (primera) clearTimeout(primera) }
  }, [cargar, inicial])

  const marcadoEn = useRef(new Map<number, number>())
  const marcar = async (p: Paquete, estado: Estado, nota?: string) => {
    const antes = marcadoEn.current.get(p.id)
    if (estado === null && antes && ahora() - antes < DOBLE_TOQUE_MS) return false
    setGuardando(p.id); setError(null)
    try {
      const res = await fetch('/api/despachos/lista', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: p.id, estado, ...(nota !== undefined ? { nota } : {}) }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) { setError(body.error ?? 'No se guardó la marca. Vuelve a intentar.'); return false }
      if (estado) marcadoEn.current.set(p.id, ahora()); else marcadoEn.current.delete(p.id)
      setData(d => d && { ...d, paquetes: d.paquetes.map(x => x.id === p.id
        ? { ...x, lista_estado: body.lista_estado, lista_nota: body.lista_nota, lista_at: body.lista_at, lista_por: body.lista_por } : x) })
      return true
    } catch {
      setError('Sin conexión: la marca no se guardó. Vuelve a intentar.')
      return false
    } finally {
      setGuardando(null)
    }
  }

  const paquetes = useMemo(() => data?.paquetes ?? [], [data])
  const total = paquetes.length
  const ok = paquetes.filter(p => p.lista_estado === 'ok').length
  const falta = paquetes.filter(p => p.lista_estado === 'falta').length
  const sin = total - ok - falta
  const conteo: Record<Filtro, number> = { todos: total, sin, falta, ok }

  // Número en el orden de las ventas (el mismo aunque se filtre) y grupos por comprador con más de una venta.
  const numero = useMemo(() => new Map(paquetes.map((p, i) => [p.id, i + 1])), [paquetes])
  // «Compra 1 de 3» dentro del recuadro del mismo comprador (por venta, en el orden de las ventas).
  const compraDe = useMemo(() => {
    const clave = (p: Paquete) => (p.apodo ?? p.comprador ?? '').trim().toLowerCase()
    const orden = new Map<string, string[]>()
    for (const p of paquetes) {
      const k = clave(p); if (!k) continue
      const v = p.venta ?? String(p.id)
      if (!orden.has(k)) orden.set(k, [])
      if (!orden.get(k)!.includes(v)) orden.get(k)!.push(v)
    }
    const out = new Map<number, string>()
    for (const p of paquetes) {
      const lista = orden.get(clave(p))
      if (lista && lista.length > 1) out.set(p.id, `Compra ${lista.indexOf(p.venta ?? String(p.id)) + 1} de ${lista.length}`)
    }
    return out
  }, [paquetes])

  const bloques = useMemo(() => {
    const clave = (p: Paquete) => (p.apodo ?? p.comprador ?? '').trim().toLowerCase()
    const ventas = new Map<string, Set<string>>()
    for (const p of paquetes) {
      const k = clave(p); if (!k) continue
      if (!ventas.has(k)) ventas.set(k, new Set())
      ventas.get(k)!.add(p.venta ?? String(p.id))
    }
    const q = buscar.trim().toLowerCase()
    const pasa = (p: Paquete) =>
      (filtro === 'todos' || (filtro === 'sin' ? !p.lista_estado : p.lista_estado === filtro)) &&
      (!q || [p.comprador, p.apodo, p.venta, p.guia, ...p.items.map(i => i.producto)].some(v => v?.toLowerCase().includes(q)))
    const out: { clave: string; grupo: boolean; filas: Paquete[] }[] = []
    const vistos = new Map<string, number>()
    for (const p of paquetes) {
      const k = clave(p)
      const grupo = !!k && (ventas.get(k)?.size ?? 0) > 1
      if (grupo && vistos.has(k)) { out[vistos.get(k)!].filas.push(p); continue }
      if (grupo) vistos.set(k, out.length)
      out.push({ clave: grupo ? k : `p${p.id}`, grupo, filas: [p] })
    }
    return out.map(b => ({ ...b, todas: b.filas, filas: b.filas.filter(pasa) })).filter(b => b.filas.length > 0)
  }, [paquetes, filtro, buscar])

  const guardarNota = async (p: Paquete) => {
    if (!notaDe) return
    if (await marcar(p, 'falta', notaDe.texto)) setNotaDe(null)
  }

  const pct = total ? Math.round((ok / total) * 100) : 0
  return (
    <div className="space-y-4">
      <EncabezadoInfo
        title={esCerrada ? `Lista de la jornada #${data?.jornada?.id}` : 'Pasar lista'}
        info={<>
          <li>Aquí están los paquetes que <b className="font-medium text-texto">salen hoy</b>: las guías impresas de la jornada abierta, en el orden de las ventas. No entran las que están en espera o canceladas ni las reimpresiones.</li>
          <li>Al armar cada paquete, toca el cuadro de la izquierda: queda <b className="font-medium text-texto">Empacado</b> con tu usuario y la hora. Si hay algo que revisar (falta un producto, una inconsistencia en la venta), toca el botón <b className="font-medium text-alerta-texto">naranja</b>: la fila queda en naranja como <b className="font-medium text-texto">Con novedad</b> (la nota es opcional). Tocar otra vez el botón activo lo desmarca.</li>
          <li>Las compras del <b className="font-medium text-texto">mismo comprador</b> salen juntas en un recuadro amarillo: revisa si van en un solo paquete.</li>
          <li>No es obligatorio. Si empezaste la lista y al <b className="font-medium text-texto">cerrar la jornada</b> queda algo sin marcar o con novedad, el sistema te avisa antes (puedes cerrar igual).</li>
          <li>Se actualiza sola cada 30 segundos, así ves lo que marca otra persona del equipo.</li>
          <li>Cada paquete dice de qué <b className="font-medium text-texto">lote</b> salió y a qué hora se imprimió.</li>
          <li>Se pueden marcar la jornada <b className="font-medium text-texto">Actual</b> y la <b className="font-medium text-texto">Anterior</b> (la última cerrada), por si quieres corroborar después de generar el manifiesto: el manifiesto no cambia. Las más viejas se ven desde <b className="font-medium text-texto">Historial</b>, solo para consultar, si alguien las marcó.</li>
        </>}
        subtitle={data?.jornada
          ? `${esCerrada && data.jornada.closed_at ? `Cerrada el ${fechaHora(data.jornada.closed_at)}${soloLectura ? ' (solo lectura)' : ' · puedes seguir marcando; el manifiesto no cambia'}` : `Jornada abierta desde ${fechaHora(data.jornada.opened_at)}`} · ${ok} de ${total} empacados${falta ? ` · ${falta} con novedad` : ''}`
          : undefined}
        actions={soloLectura
          ? <Link href="/despachos/historial" className="btn-secondary text-sm">Volver al Historial</Link>
          : <Link href="/despachos" className="btn-secondary text-sm">Volver a Despachos</Link>}
      />

      {/* 18-12 (el dueño): pestañas «Actual» y «Anterior» (las dos que se pueden marcar). */}
      {!soloLectura && data?.anterior && (
        <div className="flex gap-1.5" role="tablist">
          {[
            { k: 'actual', t: 'Actual', href: '/despachos/lista', activo: data.jornada ? data.jornada.status === 'ABIERTA' : !jornadaId,
              sub: data.actual ? null : 'sin jornada abierta' },
            { k: 'anterior', t: 'Anterior', href: `/despachos/lista?jornada=${data.anterior.id}`, activo: data.jornada?.id === data.anterior.id,
              sub: `cerrada ${fechaHora(data.anterior.closed_at)}` },
          ].map(x => (
            <Link key={x.k} href={x.href} role="tab" aria-selected={x.activo}
              className={`rounded-full border px-3 py-1 text-sm transition ${x.activo
                ? 'border-foco bg-principal-fuerte text-sobre-principal' : 'border-linea bg-tarjeta text-texto-medio hover:bg-suave'}`}>
              {x.t}{x.sub && <span className={`ml-1.5 text-xs ${x.activo ? 'text-texto-minimo' : 'text-texto-apagado'}`}>{x.sub}</span>}
            </Link>
          ))}
        </div>
      )}

      {error && <div role="alert" className="rounded border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</div>}

      {!data ? <p className="text-sm text-texto-tenue">Cargando…</p>
        : !data.jornada || total === 0 ? (
          <EmptyState message={!data.jornada
            ? 'No hay una jornada abierta. Cuando imprimas el primer lote, sus paquetes aparecen aquí.'
            : 'Todavía no se imprimió ningún paquete en esta jornada.'} />
        ) : <>
          <div className="space-y-1.5">
            <div className="h-2 overflow-hidden rounded-full bg-relleno" aria-hidden="true">
              <div className={`h-full rounded-full transition-all ${ok === total ? 'bg-marca-vivo' : 'bg-principal-fuerte'}`} style={{ width: `${pct}%` }} />
            </div>
            {ok === total && !esCerrada && <p className="text-sm font-medium text-marca-texto-medio">Todos los paquetes están empacados. Ya puedes cerrar la jornada.</p>}
            {esCerrada && sin > 0 && <p className="text-sm text-texto-suave">{sin} paquete{sin === 1 ? '' : 's'} se cerraron sin marcar.</p>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {FILTROS.map(f => {
                const activo = filtro === f.k
                return (
                  <button key={f.k} type="button" onClick={() => setFiltro(f.k)}
                    className={`shrink-0 rounded-full border px-3 py-1 text-sm transition ${activo
                      ? 'border-foco bg-principal-fuerte text-sobre-principal'
                      : 'border-linea bg-tarjeta text-texto-medio hover:bg-suave'}`}>
                    {f.t} <span className={activo ? 'text-texto-minimo' : 'text-texto-apagado'}>{conteo[f.k]}</span>
                    {f.k === 'falta' && falta > 0 && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-alerta-solido-apagado align-middle" />}
                  </button>
                )
              })}
            </div>
            <input type="search" value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar comprador, venta, guía o producto"
              className="ml-auto w-full rounded-lg border border-linea-control bg-tarjeta px-3 py-1.5 text-sm placeholder:text-texto-apagado focus:border-linea-intensa focus:outline-none sm:w-72" />
          </div>

          {bloques.length === 0
            ? <EmptyState message="Ningún paquete coincide con el filtro." />
            : (
              <div className="space-y-2">
                {bloques.map(b => {
                  const filas = b.filas.map(p => (
                    <FilaPaquete key={p.id} p={p} n={numero.get(p.id) ?? 0} guardando={guardando === p.id}
                      compra={compraDe.get(p.id) ?? null} soloLectura={soloLectura}
                      nota={notaDe?.id === p.id ? notaDe.texto : null}
                      onCheck={() => marcar(p, p.lista_estado === 'ok' ? null : 'ok')}
                      onNovedad={() => marcar(p, p.lista_estado === 'falta' ? null : 'falta')}
                      onFalta={() => setNotaDe({ id: p.id, texto: p.lista_nota ?? '' })}
                      onNota={t => setNotaDe({ id: p.id, texto: t })}
                      onGuardarNota={() => guardarNota(p)}
                      onCancelarNota={() => setNotaDe(null)} />
                  ))
                  if (!b.grupo) return filas
                  const nVentas = new Set(b.todas.map(p => p.venta ?? p.id)).size
                  return (
                    <div key={b.clave} className="space-y-2 rounded-xl border border-atencion-linea-media bg-atencion-fondo/60 p-2">
                      <p className="px-1 text-sm text-atencion-texto-fuerte">
                        <b className="font-semibold">{nVentas} compras de {b.todas[0].comprador ?? b.todas[0].apodo}</b>
                        {b.todas[0].apodo && b.todas[0].comprador && b.todas[0].apodo !== b.todas[0].comprador ? <span className="text-atencion-texto-medio/80"> ({b.todas[0].apodo})</span> : null}
                        {' '}· revisa si van en un solo paquete
                      </p>
                      {filas}
                    </div>
                  )
                })}
              </div>
            )}
        </>}
    </div>
  )
}

function FilaPaquete({ p, n, compra, soloLectura, guardando, nota, onCheck, onNovedad, onFalta, onNota, onGuardarNota, onCancelarNota }: {
  p: Paquete; n: number; compra: string | null; soloLectura: boolean; guardando: boolean; nota: string | null
  onCheck: () => void; onNovedad: () => void; onFalta: () => void; onNota: (t: string) => void
  onGuardarNota: () => void; onCancelarNota: () => void
}) {
  const ok = p.lista_estado === 'ok'
  const novedad = p.lista_estado === 'falta'   // 18-12 (el dueño): «Con novedad» = botón naranja, toda la fila naranja
  const marco = p.lista_at ? `${p.lista_por ?? '—'} · ${hora(p.lista_at)}` : null
  const venta = p.venta ?? ''
  return (
    <div className={`flex gap-3 rounded-xl border p-3 shadow-sm transition ${ok ? 'border-marca-linea-media bg-marca-fondo/60' : novedad ? 'border-alerta-linea-fuerte bg-alerta-fondo' : 'border-linea bg-tarjeta'}`}>
      {/* Dos botones: verde = empacado, naranja = con novedad (hay algo que revisar). Tocar el activo lo desmarca. */}
      <div className="flex shrink-0 flex-col gap-1.5">
        <button type="button" data-uso="lista_check" onClick={onCheck} disabled={guardando || soloLectura}
          aria-pressed={ok} aria-label={ok ? `Quitar Empacado de la venta ${venta}` : `Marcar Empacado la venta ${venta}`}
          title={ok ? 'Quitar la marca' : 'Empacado'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 transition disabled:opacity-50 ${ok
            ? 'border-marca-solido bg-marca-solido text-sobre-color' : 'border-linea-control bg-tarjeta text-texto-minimo hover:border-marca-solido hover:text-marca-texto-suave'}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="m5 12 5 5L20 7" />
          </svg>
        </button>
        <button type="button" data-uso="lista_novedad" onClick={onNovedad} disabled={guardando || soloLectura}
          aria-pressed={novedad} aria-label={novedad ? `Quitar Con novedad de la venta ${venta}` : `Marcar Con novedad la venta ${venta}`}
          title={novedad ? 'Quitar la marca' : 'Con novedad: hay algo que revisar'}
          className={`flex h-9 w-9 items-center justify-center rounded-lg border-2 transition disabled:opacity-50 ${novedad
            ? 'border-alerta-vivo bg-alerta-vivo text-sobre-color' : 'border-linea-control bg-tarjeta text-texto-minimo hover:border-alerta-vivo hover:text-alerta-texto-claro'}`}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
            <path d="M12 6v8" /><path d="M12 18.5v.01" />
          </svg>
        </button>
      </div>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-xs tabular-nums text-texto-apagado">#{n}</span>
          {compra && <span className="rounded-full bg-atencion-fondo-fuerte px-2 py-0.5 text-[11px] font-semibold text-atencion-texto-fuerte">{compra}</span>}
          {novedad && <span className="rounded-full bg-alerta-vivo px-2 py-0.5 text-[11px] font-semibold text-sobre-color">Con novedad</span>}
          <span className="font-medium text-texto-fuerte">{p.comprador ?? p.apodo ?? 'Sin nombre'}</span>
          <span className="text-xs text-texto-tenue">Venta {p.venta ?? '—'} · {transportista(p)} {p.guia ?? ''}</span>
        </div>
        <p className="text-[11px] text-texto-apagado">Lote #{p.lote_id} · impresa {fechaHora(p.impresa_at)}</p>
        <ul className="text-sm text-texto-medio">
          {p.items.map((i, k) => (
            <li key={k}>
              {i.cantidad >= 2
                ? <b className="mr-1 inline-flex min-w-[1.5rem] justify-center rounded bg-principal px-1 font-semibold text-sobre-principal">{i.cantidad}</b>
                : <span className="mr-1 inline-block min-w-[1.5rem] text-center text-texto-tenue">{i.cantidad}</span>}
              {i.producto}
            </li>
          ))}
          {p.items.length === 0 && <li className="text-texto-apagado">Sin productos cargados</li>}
        </ul>
        {p.nota && <p className="text-xs text-atencion-texto-medio">Nota: {p.nota}</p>}

        {/* Nota opcional de la novedad (no hace falta para marcar). */}
        {nota !== null ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <input autoFocus value={nota} maxLength={200} onChange={e => onNota(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') onGuardarNota(); if (e.key === 'Escape') onCancelarNota() }}
              placeholder="¿Qué hay que revisar? (opcional)"
              className="min-w-0 flex-1 rounded-lg border border-linea-control bg-tarjeta px-2.5 py-1.5 text-sm focus:border-linea-intensa focus:outline-none" />
            <button type="button" onClick={onGuardarNota} disabled={guardando} className="btn-primary px-3 py-1.5 text-sm">{guardando ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" onClick={onCancelarNota} className="btn-secondary px-3 py-1.5 text-sm">Cancelar</button>
          </div>
        ) : novedad && (p.lista_nota || !soloLectura) ? (
          <p className="text-sm text-alerta-texto-fuerte">
            {p.lista_nota}
            {!soloLectura && <button type="button" data-uso="lista_falta" onClick={onFalta} className={`${p.lista_nota ? 'ml-2 ' : ''}text-xs text-alerta-texto-medio/80 underline underline-offset-2 hover:text-alerta-texto-fuerte`}>
              {p.lista_nota ? 'Editar nota' : '+ Nota'}</button>}
          </p>
        ) : null}
        {marco && <p className="text-[11px] text-texto-apagado">{ok ? 'Empacado' : 'Con novedad'} · {marco}</p>}
      </div>
    </div>
  )
}
