'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { Icono } from './Iconos'

// Plataforma → Clientes (2026-10-15; rehecha 28-11, el dueño): quiénes están activos, cuándo vence su plan o prueba
// (también la prueba de Inventario), cuándo lo usaron y cómo lo usan. Sin juicios ni «pasos» sugeridos: cada quien usa
// lo que le sirve (antes se medía contra una lista fija —Despachos, Reportador, preguntas, calificaciones— y a quien
// usaba Mensajes o IA le sugería «prender la calificación»). API del uso: /api/plataforma/adopcion.

export interface Empresa {
  id: number; nombre: string; propia: boolean; estado: string; fundador: boolean; prueba_hasta: string | null
  inventario: boolean; cuentas: string | null; conectada_at: string | null
  ventas: number; preguntas: number; preguntas_sistema: number; guias: number; reportadas: number
  calificadas: number; calificadas_sistema: number; mensajes_sistema: number; stock: number; ia: number
  usuarios_7d: number; ultimo_uso: string | null; abierta_at: string | null; en_linea: boolean; abierta: boolean
  telegram: boolean            // vinculó los avisos por Telegram
  pagos_me: number | null      // pagos de MercadoEnvíos verificados en el período (null = sin el módulo)
  pagos_me_estado?: 'vinculado' | 'intento' | 'sin_intentar' | null
}
// activos = todos los que pueden entrar (la vista de entrada); los demás, recortes de esa lista.
export type FiltroUso = 'activos' | 'pagando' | 'prueba' | 'inventario'
type Orden = 'vence' | 'ultimo' | 'uso' | 'nombre'

export const hace = (f: string | null) => {
  if (!f) return 'nunca'
  const min = Math.round((Date.now() - new Date(f).getTime()) / 60_000)
  if (min < 60) return min < 2 ? 'recién' : `hace ${min} min`
  const h = Math.round(min / 60)
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`
}
const diasSin = (f: string | null) => (f ? (Date.now() - new Date(f).getTime()) / 86_400_000 : Infinity)

/** Lo que hizo en el sistema en el período, de más a menos (solo lo que usó). */
function usos(e: Empresa): [string, number][] {
  return ([
    ['Mensajes', e.mensajes_sistema], ['Preguntas', e.preguntas_sistema], ['IA', e.ia], ['Despachos', e.guias],
    ['Reportador', e.reportadas], ['Calificaciones', e.calificadas_sistema], ['Stock', e.stock], ['Pagos ME', e.pagos_me ?? 0],
  ] as [string, number][]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
}
const total = (e: Empresa) => usos(e).reduce((s, [, n]) => s + n, 0)

/** Ficha → Resumen (28-11): cómo lo usa, con cuánto, en 7 / 30 días. */
export function UsoFicha({ empresaId }: { empresaId: number }) {
  const [dias, setDias] = useState(30)
  const [e, setE] = useState<Empresa | null | undefined>(undefined)
  useEffect(() => {
    let vivo = true
    fetch(`/api/plataforma/adopcion?dias=${dias}`).then(r => (r.ok ? r.json() : null)).then(d => {
      if (vivo) setE(((d?.empresas ?? []) as Empresa[]).find(x => x.id === empresaId) ?? null)
    }).catch(() => { if (vivo) setE(null) })
    return () => { vivo = false }
  }, [dias, empresaId])
  const u = e ? usos({ ...CEROS, ...e } as Empresa) : []
  return (
    <div className="space-y-2">
      <div className="inline-flex rounded-lg bg-relleno p-0.5" aria-label="Período">
        {[7, 30].map(d => (
          <button key={d} onClick={() => setDias(d)}
            className={`rounded-md px-2.5 py-0.5 text-xs tabular-nums transition-colors ${dias === d ? 'bg-tarjeta font-medium text-texto-fuerte shadow-sm' : 'text-texto-tenue hover:text-texto'}`}>
            {d} días
          </button>
        ))}
      </div>
      {e === undefined ? <div className="h-6 w-48 animate-pulse rounded bg-relleno" />
        : !u.length ? <p className="text-xs text-texto-apagado">Sin uso en {dias} días.</p>
        : <div className="flex flex-wrap gap-1">{u.map(([t, n]) => (
            <span key={t} className="whitespace-nowrap rounded-full bg-relleno px-2 py-0.5 text-xs text-texto-medio">{t} <b className="tabular-nums">{n}</b></span>
          ))}</div>}
      {e && <p className="text-xs text-texto-tenue">{e.ventas} ventas en MercadoLibre en el período{e.ultimo_uso ? ` · usó el sistema ${hace(e.ultimo_uso)}` : ''}.</p>}
    </div>
  )
}

const waLink = (n: string) => `https://wa.me/${n.replace(/\D/g, '').replace(/^0/, '58')}`

/** Una empresa de la lista (estado de la cuenta y vencimientos los pone PlataformaClient; solo las que pueden entrar). */
export interface BaseCliente {
  id: number; nombre: string; detalle: string; cuenta: ReactNode; activa: boolean
  pagando?: boolean; prueba?: boolean
  interna?: boolean            // va con «Tuyas e internas»
  vence?: number | null        // días que le quedan al plan o a la prueba de cuenta; null = no vence o no aplica
  venceFecha?: string | null   // YYYY-MM-DD de ese vencimiento
  invQuedan?: number | null    // 28-11: días que le quedan a la prueba de Inventario (null = no está en prueba)
  invHasta?: string | null
  whatsapp?: string | null
  telegram?: string | null
  verComo?: number | null      // usuario (admin) con el que se entra en «Ver como» desde el ojo
}

const CEROS = {
  propia: false, cuentas: null, ventas: 0, preguntas: 0, preguntas_sistema: 0, guias: 0, reportadas: 0, calificadas: 0,
  calificadas_sistema: 0, mensajes_sistema: 0, stock: 0, ia: 0, usuarios_7d: 0, ultimo_uso: null, abierta_at: null,
  en_linea: false, abierta: false, telegram: false, pagos_me: null,
}

const SEGMENTOS: { k: FiltroUso; t: string }[] = [
  { k: 'activos', t: 'Activos' }, { k: 'pagando', t: 'Pagando' }, { k: 'prueba', t: 'Prueba de cuenta' }, { k: 'inventario', t: 'Prueba de Inventario' }]

const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`
const enDias = (d: number) => d < 0 ? 'venció' : d === 0 ? 'hoy' : d === 1 ? 'mañana' : `en ${d} días`
const tonoDias = (d: number) => d <= 1 ? 'font-semibold text-problema-texto' : d <= 5 ? 'font-medium text-atencion-texto' : 'text-texto-medio'

// Columnas en escritorio (en móvil la fila es una tarjeta apilada). Literales: Tailwind las lee del código.
const COLS = 'grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_8rem_7rem_minmax(0,1.6fr)_6.5rem]'
const COLS_MD = 'md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.2fr)_8rem_7rem_minmax(0,1.6fr)_6.5rem]'

export default function AdopcionPanel({ base, onAbrir, abierta, filtro, onFiltro, onVerComo, buscar, onBuscar }: {
  base: BaseCliente[]; onAbrir: (id: number) => void; abierta: number | null
  buscar: string; onBuscar: (q: string) => void
  onVerComo?: (empresaId: number, usuarioId: number) => Promise<void>
  filtro: FiltroUso; onFiltro: (f: FiltroUso) => void }) {
  const [dias, setDias] = useState(7)
  const [lista, setLista] = useState<Empresa[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [orden, setOrden] = useState<Orden>('vence')
  const [entrando, setEntrando] = useState<number | null>(null)

  useEffect(() => {
    let vivo = true
    fetch(`/api/plataforma/adopcion?dias=${dias}`).then(async r => {
      const d = await r.json().catch(() => ({}))
      if (!vivo) return
      if (r.ok) { setLista(d.empresas); setError(null) } else setError(d.error ?? 'No se pudo cargar')
    })
    return () => { vivo = false }
  }, [dias])

  if (error) return <p className="text-sm text-problema-texto-suave">{error}</p>
  if (!lista) return <div className="h-64 animate-pulse rounded-xl bg-relleno" />

  const uso = new Map(lista.map(e => [e.id, e]))
  const filas = base.map(b => ({ b, e: { ...CEROS, ...uso.get(b.id), id: b.id, nombre: b.nombre } as Empresa }))
  type Fila = typeof filas[number]
  const esTuya = (x: Fila) => x.e.propia || !!x.b.interna
  const pasa: Record<FiltroUso, (x: Fila) => boolean> = {
    activos: () => true, pagando: x => !!x.b.pagando, prueba: x => !!x.b.prueba, inventario: x => x.b.invQuedan != null,
  }
  // Lo que vence primero: el plan o la prueba de cuenta, o la de Inventario (en su filtro, solo esa).
  const vence = (x: Fila) => {
    const v = filtro === 'inventario' ? [x.b.invQuedan] : [x.b.vence, x.b.invQuedan]
    const ds = v.filter((d): d is number => d != null)
    return ds.length ? Math.min(...ds) : Infinity
  }
  const ultimo = (x: Fila) => x.e.en_linea ? -1 : diasSin(x.e.ultimo_uso ?? x.e.abierta_at)
  const ordenar = (x: Fila, y: Fila) =>
    orden === 'nombre' ? x.b.nombre.localeCompare(y.b.nombre)
      : orden === 'ultimo' ? ultimo(x) - ultimo(y)
      : orden === 'uso' ? total(y.e) - total(x.e) || ultimo(x) - ultimo(y)
      : vence(x) - vence(y) || ultimo(x) - ultimo(y)
  const clientes = filas.filter(x => !esTuya(x))
  const grupos: { k: string; t: string; filas: Fila[] }[] = [
    { k: 'clientes', t: 'Clientes', filas: clientes.filter(pasa[filtro]).sort(ordenar) },
    // Tus empresas e internas, como referencia, solo en «Activos».
    { k: 'tuyas', t: 'Tuyas e internas', filas: filtro === 'activos' ? filas.filter(esTuya).sort(ordenar) : [] },
  ]
  const vacio = grupos.every(g => !g.filas.length)

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div role="tablist" className="inline-flex max-w-full shrink-0 overflow-x-auto rounded-lg bg-relleno p-0.5 [scrollbar-width:none]">
          {SEGMENTOS.map(f => (
            <button key={f.k} role="tab" aria-selected={filtro === f.k} onClick={() => onFiltro(f.k)}
              className={`whitespace-nowrap rounded-md px-3 py-1 text-sm transition-colors ${filtro === f.k ? 'bg-tarjeta font-medium text-texto-fuerte shadow-sm' : 'text-texto-tenue hover:text-texto'}`}>
              {f.t} <span className="tabular-nums text-texto-apagado">{clientes.filter(pasa[f.k]).length}</span>
            </button>
          ))}
        </div>
        <input type="search" value={buscar} onChange={ev => onBuscar(ev.target.value)} placeholder="Buscar empresa, usuario, nombre o correo…"
          className="min-w-0 flex-1 rounded-lg border border-linea-control bg-tarjeta px-3 py-1.5 text-sm" />
        <div className="flex items-center gap-2">
          <div className="inline-flex shrink-0 rounded-lg bg-relleno p-0.5" aria-label="Período del uso">
            {[7, 14, 30].map(d => (
              <button key={d} onClick={() => setDias(d)}
                className={`rounded-md px-2.5 py-1 text-sm tabular-nums transition-colors ${dias === d ? 'bg-tarjeta font-medium text-texto-fuerte shadow-sm' : 'text-texto-tenue hover:text-texto'}`}>
                {d} d
              </button>
            ))}
          </div>
          <select value={orden} onChange={e => setOrden(e.target.value as Orden)} aria-label="Ordenar"
            className="min-w-0 flex-1 rounded-lg border border-linea-control bg-tarjeta px-2 py-1.5 text-sm text-texto md:flex-none">
            <option value="vence">Vence primero</option>
            <option value="ultimo">Último uso</option>
            <option value="uso">Más uso</option>
            <option value="nombre">Nombre</option>
          </select>
        </div>
      </div>

      {vacio && <p className="rounded-xl border border-dashed border-linea py-10 text-center text-sm text-texto-apagado">Ninguna empresa con ese filtro.</p>}

      {grupos.filter(g => g.filas.length).map(g => (
        <section key={g.k} className="space-y-1.5">
          {g.k === 'tuyas' && (
            <h3 className="flex items-baseline gap-2 px-1 pt-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-texto-tenue">{g.t}</span>
              <span className="text-xs font-semibold tabular-nums text-texto-apagado">{g.filas.length}</span>
              <span className="hidden text-xs text-texto-apagado sm:inline">· referencia: no pagan ni vencen</span>
            </h3>
          )}
          <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm">
            <div className={`hidden ${COLS} gap-4 border-b border-linea-suave bg-suave px-4 py-1.5 text-[11px] font-medium text-texto-tenue md:grid`}>
              <span>Cliente</span><span>Cuenta</span><span>Vence</span><span>Último uso</span><span>Cómo lo usa ({dias} días)</span><span />
            </div>
            <ul className="divide-y divide-linea-suave">
              {g.filas.map(({ b, e }) => {
                const u = usos(e)
                const usado = e.en_linea
                  ? <span className="font-medium text-bien-texto"><span className="mr-1 inline-block h-2 w-2 rounded-full bg-bien-vivo" />usando ahora</span>
                  : <span className="text-texto-suave">{e.ultimo_uso ? `usó ${hace(e.ultimo_uso)}` : e.abierta_at ? `entró ${hace(e.abierta_at)}` : 'nunca entró'}</span>
                const venceTxt = (b.vence != null || b.invQuedan != null) && (
                  <span className="flex flex-col leading-snug">
                    {b.vence != null && filtro !== 'inventario' && (
                      <span className={tonoDias(b.vence)} title={b.venceFecha ? `el ${ddmm(b.venceFecha)}` : undefined}>
                        {b.pagando ? 'Plan' : 'Prueba'} {enDias(b.vence)}
                      </span>
                    )}
                    {b.invQuedan != null && (
                      <span className={tonoDias(b.invQuedan)} title={b.invHasta ? `último día: ${ddmm(b.invHasta)}` : undefined}>
                        Inventario {enDias(b.invQuedan)}
                      </span>
                    )}
                  </span>
                )
                return (
                  <li key={b.id} role="button" tabIndex={0} onClick={() => onAbrir(b.id)}
                    onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onAbrir(b.id) } }}
                    className={`group grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1.5 px-4 py-3 outline-none transition-colors hover:bg-suave focus-visible:bg-marca-fondo md:items-center md:gap-4 ${COLS_MD} ${abierta === b.id ? 'bg-marca-fondo/70' : ''}`}>
                    <div className="flex min-w-0 items-center gap-3">
                      <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${esTuya({ b, e }) ? 'bg-principal text-sobre-principal' : b.pagando ? 'bg-bien-fondo-fuerte text-bien-texto-medio' : e.cuentas ? 'bg-info-fondo-fuerte text-info-texto-medio' : 'bg-relleno text-texto-apagado'}`}>{b.nombre.trim().charAt(0).toUpperCase()}</span>
                      <div className={`min-w-0 truncate font-medium ${esTuya({ b, e }) || b.pagando || e.cuentas ? 'text-texto-fuerte' : 'text-texto-tenue'}`}>{b.nombre}{e.propia && <span className="ml-1.5 rounded bg-principal px-1.5 py-px align-middle text-[10px] font-semibold text-sobre-principal">TÚ</span>}</div>
                    </div>
                    {/* Contacto directo (móvil: arriba a la derecha; escritorio: al final) */}
                    <div className="flex items-center justify-end gap-0.5 md:order-last">
                      {b.verComo && onVerComo && (
                        <button type="button" disabled={entrando !== null}
                          onClick={ev => { ev.stopPropagation(); setEntrando(b.id); onVerComo(b.id, b.verComo!).catch(() => setEntrando(null)) }}
                          title="Ver su cuenta tal como la ven (solo lectura, no se enteran)" aria-label={`Ver la cuenta de ${b.nombre}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-texto-tenue hover:bg-relleno hover:text-texto-fuerte disabled:opacity-50">
                          {entrando === b.id
                            ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-linea-control border-t-principal-hover" aria-hidden />
                            : <Icono n="ojo" className="h-4 w-4" />}
                        </button>
                      )}
                      {b.whatsapp && <a href={waLink(b.whatsapp)} target="_blank" rel="noreferrer" onClick={ev => ev.stopPropagation()} title={`WhatsApp ${b.whatsapp}`} aria-label={`WhatsApp de ${b.nombre}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-bien-texto-suave hover:bg-bien-fondo">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3a.4.4 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.6 11.6 0 0 0 4.4 3.9c1.6.7 2.3.8 3.1.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .2-1.2c-.1-.1-.3-.2-.5-.3Z" /></svg>
                      </a>}
                      {b.telegram && <a href={`https://t.me/${b.telegram}`} target="_blank" rel="noreferrer" onClick={ev => ev.stopPropagation()} title={`Telegram @${b.telegram}`} aria-label={`Telegram de ${b.nombre}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-info-texto-suave hover:bg-info-fondo">
                        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden><path d="M21.4 4.3 2.9 11.4c-1.3.5-1.3 1.2-.2 1.5l4.7 1.5 1.8 5.6c.2.6.1.9.8.9.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.7c.3-1.3-.5-1.9-1.5-1.4ZM8.8 14l9.6-6.1c.5-.3.9-.1.5.2l-8.2 7.4-.3 3.5L8.8 14Z" /></svg>
                      </a>}
                      <span aria-hidden className="hidden w-4 text-center text-texto-minimo group-hover:text-texto-tenue md:inline">›</span>
                    </div>
                    {/* Cuenta (en celular, con el vencimiento y el último uso al lado) */}
                    <div className="col-span-2 flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 pl-11 text-xs md:col-span-1 md:block md:pl-0">
                      {b.cuenta}
                      {venceTxt && <span className="md:hidden">{venceTxt}</span>}
                      <span className="md:hidden">{usado}</span>
                    </div>
                    <div className="hidden text-xs md:block">{venceTxt || <span className="text-texto-minimo">—</span>}</div>
                    <div className="hidden text-xs md:block">{usado}</div>
                    {/* Cómo lo usa: lo que hizo en el sistema en el período, de más a menos, sin nota ni recomendación. */}
                    <div className="col-span-2 min-w-0 pl-11 text-xs md:col-span-1 md:pl-0"
                      title={u.length ? `${u.map(([t, n]) => `${t} ${n}`).join(' · ')} · ${e.ventas} ventas en ML` : undefined}>
                      {u.length
                        ? <span className="flex flex-wrap gap-1">{u.map(([t]) => (
                            <span key={t} className="whitespace-nowrap rounded-full bg-relleno px-2 py-0.5 text-texto-medio">{t}</span>
                          ))}</span>
                        : <span className="text-texto-apagado">sin uso en {dias} días</span>}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      ))}

      <p className="text-xs text-texto-apagado">
        Color: verde paga, azul en prueba con MercadoLibre conectado, gris en prueba sin conectar (menos relevante).
        Vence: lo que vence primero, el plan o la prueba (también la de Inventario). Cómo lo usa: lo que hizo en el sistema en el
        período, de más a menos; pasa el mouse para ver cuánto (y en su ficha, en Resumen).
      </p>
    </div>
  )
}
