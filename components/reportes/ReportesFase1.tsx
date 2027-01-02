'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Tabs, Cargando, chipCls, Pagination } from '@/components/ui'
import { DateField } from '@/components/ui/DateField'
import { EncabezadoInfo } from '@/components/ui/Info'
import { usePersistedTab } from '@/lib/usePersistedTab'
import { COUNTRY_TZ, currentDate } from '@/lib/tz'
import type { Agotada, Conciliacion, EnviosCuenta, PortalCargos, PortalFila, VentaML } from '@/lib/negocioML'
import type { GuiaCosto, TramoCosto } from '@/lib/costosEnviosML'
import { TopsML, TendenciasML } from '@/components/reportes/TendenciasML'

// Reportes en la FASE 1 del inventario (02-12, el dueño). La misma pantalla de Reportes, con lo que se llena solo desde
// MercadoLibre: agotadas que se vendían y los cobros de envíos de MercadoEnvíos (VE). Solo lectura. Datos: /api/negocio.
type Tab = 'ventas' | 'tendencias' | 'agotadas' | 'envios'
interface DatosEnvios {
  mes: string; enCurso: boolean; bcv: number | null; bcvFecha: string | null; cuentas: EnviosCuenta[]
  pesos: { publicaciones: number; al: string | null; extension: boolean }
  tabla: TramoCosto[]
  /** 04-12: puede editar la tabla de MercadoEnvíos (permiso costos_ml_config). */
  editarTabla?: boolean
}

const n = (x: number) => x.toLocaleString('de-DE')
const usd = (x: number, dec = 0) => '$' + x.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec })
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const nombreMes = (m: string) => `${MESES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`

async function pedir<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' })
  const j = await r.json().catch(() => null)
  if (!r.ok || !j) throw new Error(j?.error || `Error ${r.status}`)
  return j as T
}

function Aviso({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{children}</div>
}

export function Agotadas() {
  const [d, setD] = useState<Agotada[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    pedir<{ agotadas: Agotada[] }>('/api/negocio?agotadas=1').then(j => { if (vivo) setD(j.agotadas) })
      .catch(e => { console.error('[reportes fase 1] agotadas', e); if (vivo) setError(`No se pudieron cargar las agotadas: ${e.message}`) })
    return () => { vivo = false }
  }, [])
  if (error) return <Aviso>{error}</Aviso>
  if (!d) return <Cargando filas={4} />
  return (
    <div className="space-y-2">
      <p className="text-sm text-texto-tenue">Publicaciones sin stock en MercadoLibre que tuvieron ventas en los últimos 30 días. Lo perdido es una estimación con su ritmo de venta.</p>
      {d.length === 0 ? (
        <div className="rounded-xl border border-linea bg-tarjeta px-4 py-8 text-center text-sm text-texto-suave shadow-sm">No tienes publicaciones agotadas que se estuvieran vendiendo.</div>
      ) : (
        <ul className="divide-y divide-linea-suave overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm">
          {d.map((g, i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-2.5">
              {g.imagen
                ? <img src={g.imagen} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-md border border-linea bg-foto object-contain" />
                : <span className="h-10 w-10 shrink-0 rounded-md border border-linea bg-relleno" aria-hidden />}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-sm text-texto-fuerte sm:truncate" title={g.titulo}>
                  {g.titulo}{g.variante && <span className="text-texto-tenue"> · {g.variante}</span>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-texto-tenue">
                  <span>Agotada hace {g.dias} {g.dias === 1 ? 'día' : 'días'}</span>
                  {g.permalink && <a href={g.permalink} target="_blank" rel="noreferrer" className="font-medium text-info-texto hover:underline">Ver en ML ↗</a>}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <span className="num block text-sm font-semibold text-problema-texto-suave">≈ {n(g.perdidas)}</span>
                <span className="block text-[11px] text-texto-tenue">{g.perdidas === 1 ? 'venta perdida' : 'ventas perdidas'}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Dato({ t, v, sub, cls = 'text-texto-fuerte' }: { t: string; v: string; sub?: string; cls?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-xs text-texto-tenue">{t}</div>
      <div className={`num truncate text-sm font-semibold ${cls}`}>{v}</div>
      {sub && <div className="num text-xs text-texto-tenue">{sub}</div>}
    </div>
  )
}

/** Diferencia (en %) entre lo facturado y lo calculado que se considera normal por las tasas de cambio. */
const MARGEN_NORMAL_PCT = 2
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
const mesSiguiente = (m: string) => { const [y, mm] = m.split('-').map(Number); return mm === 12 ? `${y + 1}-01` : `${y}-${String(mm + 1).padStart(2, '0')}` }

/** 04-12 (el dueño): los pesos llegan con Pagos ME (la primera traída del día). Si faltan, decir por qué y qué hacer:
 *  sin la extensión conectada, con los pesos viejos (más de 2 días sin traer) o con publicaciones sin peso en MercadoEnvíos. */
function NotaPesos({ d, onRecargar }: { d: DatosEnvios; onRecargar: () => void }) {
  const [ver, setVer] = useState(false)
  const sinPeso = d.cuentas.reduce((a, c) => a + c.sinPeso, 0)
  const guias = sinPeso === 1 ? '1 guía se estimó' : `${n(sinPeso)} guías se estimaron`
  const hoy = new Date().toISOString().slice(0, 10)
  const viejos = !d.pesos.al || (Date.parse(hoy) - Date.parse(d.pesos.al)) / 864e5 > 2
  if (!sinPeso && d.pesos.publicaciones > 0 && !viejos) return null
  const fecha = d.pesos.al ? d.pesos.al.split('-').reverse().slice(0, 2).join('/') : null
  const ir = <a href="/pagos-me" className="font-medium underline">Pagos ME</a>
  // 05-12 (el dueño: «no veo nada de lo que dice»): las guías sin peso se listan aquí mismo (el detalle de la cuenta puede
  // estar oculto, p. ej. con el mes incompleto en Pagos ME).
  const lista = d.cuentas.flatMap(c => c.guias.filter(g => g.sinPeso).map(g => ({ ...g, cuenta: c.cuenta })))
  return (
    <div className="rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-sm text-atencion-texto-fuerte">
      {!d.pesos.extension ? (
        <>Para calcular con el <b>peso real</b> de cada envío hace falta la extensión de {ir}: instálala y trae tus pagos, y los pesos de tus publicaciones llegan solos.{sinPeso > 0 && ` Mientras tanto, ${guias} con el promedio: lo real puede ser más.`}</>
      ) : viejos || d.pesos.publicaciones === 0 ? (
        <>
          Los pesos de tus publicaciones {fecha ? `son del ${fecha}` : 'todavía no llegaron'}: llegan con la traída de {ir}.{sinPeso > 0 && ` Por ahora ${guias} con el promedio.`}
          <div className="mt-1.5"><TraerAhora onListo={onRecargar} /></div>
        </>
      ) : (
        <>
          <b>{mayus(guias)} con el promedio</b> porque no tenemos el peso de esas publicaciones.
          <ol className="mt-1 list-decimal space-y-1 pl-5">
            <li>Verifica que tu extensión sea la <b>1.4.3</b> (en Chrome → Extensiones; si no, cierra y abre Chrome).</li>
            <li>Trae tus pagos: trae el peso de tus publicaciones, también las pausadas. <TraerAhora onListo={onRecargar} /></li>
            <li>Si después siguen aquí, a esas publicaciones les falta el peso en el portal de MercadoEnvíos: cárgalo allá.{' '}
              <button type="button" onClick={() => setVer(v => !v)} className="font-medium underline">{ver ? 'Ocultar' : 'Ver cuáles'}</button></li>
          </ol>
        </>
      )}
      {ver && lista.length > 0 && <TablaSinPeso lista={lista} />}
    </div>
  )
}

/** 05-12 (el dueño: «un ícono directo para que dé clic y traiga pagos»): el mismo pedido que «Traer pagos y guías» de
 *  Pagos ME (si ya hay una traída corriendo, usa esa). Sigue la traída y, al terminar, recalcula el reporte. Si la PC no
 *  la toma o una cuenta falla, lo dice (nada falla en silencio). */
function TraerAhora({ onListo }: { onListo: () => void }) {
  const [estado, setEstado] = useState<'listo' | 'pidiendo' | 'esperando' | 'hecho'>('listo')
  const [aviso, setAviso] = useState<string | null>(null)
  const [pedido, setPedido] = useState<number | null>(null)
  useEffect(() => {
    if (estado !== 'esperando' || pedido == null) return
    const inicio = Date.now()
    let vivo = true
    const t = setInterval(async () => {
      const r = await fetch('/api/pagos-me/traida', { cache: 'no-store' }).catch(() => null)
      const j = await r?.json().catch(() => null) as { traida: EstadoTraidaMin | null } | null
      if (!vivo) return
      const e = j?.traida
      const min = (Date.now() - inicio) / 60000
      if (e && e.id === pedido && !e.en_curso && !e.esperando_pc && e.terminada_at) {
        clearInterval(t)
        const mal = e.cuentas.filter(c => c.hecho && !c.ok)
        if (mal.length) {
          setAviso(`Terminó con problemas en ${mal.map(c => c.nombre).join(', ')}: ${mal.map(c => c.error).filter(Boolean).join(' · ') || 'revisa Pagos ME'}.`)
          console.warn('[cobros envíos] traída con error', e.id, mal)
          setEstado('hecho'); return   // sin recalcular: el aviso del error queda a la vista
        }
        setEstado('hecho'); onListo()
      } else if (e && e.id === pedido && (e.cuentas.some(c => c.sin_senal) || (e.esperando_pc && min > 3))) {
        clearInterval(t); setEstado('listo')
        setAviso('Tu extensión no respondió: abre Chrome en la computadora donde la tienes (o ciérralo y ábrelo) y vuelve a tocar.')
        console.warn('[cobros envíos] traída sin respuesta de la PC', pedido)
      } else if (min > 10) {
        clearInterval(t); setEstado('listo')
        setAviso('La traída está tardando demasiado: mírala en Pagos ME.')
        console.warn('[cobros envíos] traída sin terminar a los 10 min', pedido)
      }
    }, 5000)
    return () => { vivo = false; clearInterval(t) }
  }, [estado, pedido, onListo])
  const traer = async () => {
    setAviso(null); setEstado('pidiendo')
    const r = await fetch('/api/pagos-me/traer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pesos: true }) }).catch(() => null)
    const j = await r?.json().catch(() => null)
    if (r?.ok && j?.pedido) { setPedido(Number(j.pedido)); setEstado('esperando'); return }
    setEstado('listo')
    setAviso(r?.status === 403 ? 'No tienes Pagos ME en esta cuenta: pídeselo al administrador.' : `No se pudo pedir la traída${j?.error ? `: ${j.error}` : ''}.`)
    console.error('[cobros envíos] pedir traída', r?.status, j)
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={traer} disabled={estado === 'pidiendo' || estado === 'esperando'}
        className="inline-flex items-center gap-1 rounded-md border border-atencion-linea-media bg-tarjeta px-2 py-0.5 text-xs font-medium text-atencion-texto-fuerte hover:bg-atencion-fondo-fuerte disabled:opacity-60">
        <span className={estado === 'esperando' || estado === 'pidiendo' ? 'inline-block animate-spin' : ''}>⟳</span>
        {estado === 'pidiendo' ? 'Pidiendo…' : estado === 'esperando' ? 'Trayendo pagos y pesos…' : estado === 'hecho' ? 'Traer otra vez' : 'Traer ahora'}
      </button>
      {estado === 'esperando' && <span className="text-xs text-atencion-texto-medio">tu computadora lo toma en un minuto; al terminar se recalcula solo</span>}
      {estado === 'hecho' && !aviso && <span className="text-xs text-bien-texto">✓ Listo, recalculado</span>}
      {aviso && <span className="text-xs text-problema-texto">{aviso}</span>}
    </span>
  )
}
/** Las guías estimadas con el promedio (sin peso): día, cuenta, producto, venta, guía. */
function TablaSinPeso({ lista }: { lista: (GuiaCosto & { cuenta?: string })[] }) {
  const conCuenta = lista.some(g => g.cuenta)
  return (
    <div className="mt-2 overflow-x-auto rounded-lg border border-atencion-linea bg-tarjeta text-xs text-texto-medio">
      <table className="w-full">
        <thead className="bg-suave text-left text-[11px] text-texto-tenue">
          <tr><th className="px-2 py-1 font-medium">Día</th>{conCuenta && <th className="px-2 py-1 font-medium">Cuenta</th>}<th className="px-2 py-1 font-medium">Producto</th><th className="px-2 py-1 font-medium">Venta</th><th className="px-2 py-1 font-medium">Guía</th></tr>
        </thead>
        <tbody>
          {lista.map(g => (
            <tr key={`${g.cuenta ?? ''}-${g.guia}`} className="border-t border-linea-suave">
              <td className="whitespace-nowrap px-2 py-1">{g.dia.split('-').reverse().slice(0, 2).join('/')}</td>
              {conCuenta && <td className="px-2 py-1">{g.cuenta}</td>}
              <td className="px-2 py-1">{g.productos ?? <span className="text-texto-apagado">sin título</span>}</td>
              <td className="whitespace-nowrap px-2 py-1">{g.venta ?? '—'}</td>
              <td className="whitespace-nowrap px-2 py-1">{g.guia}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

type EstadoTraidaMin = { id: number; en_curso: boolean; esperando_pc: boolean; terminada_at: string | null
  cuentas: { nombre: string; hecho: boolean; ok: boolean; error: string | null; sin_senal?: boolean }[] }

/** Cobros de envíos ME. 04-12 (el dueño): en vez de solo «el mes pasado», un selector de Año y Mes con los meses que tienen
 *  guías en Despachos (el año en curso primero; el selector de año solo aparece si hay más de uno). Al elegir, consulta sola. */
export function CobrosEnvios() {
  const [meses, setMeses] = useState<string[] | null>(null)
  const [actual, setActual] = useState('')
  const [mes, setMes] = useState<string | null>(null)
  const [d, setD] = useState<DatosEnvios | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Cuentas con el mes incompleto en Pagos ME a las que se les pidió ver las cifras igual. */
  const [verIgual, setVerIgual] = useState<Set<string>>(new Set())
  /** Sube al guardar la tabla de MercadoEnvíos: vuelve a calcular el mes. */
  const [recarga, setRecarga] = useState(0)
  const recargar = useCallback(() => setRecarga(x => x + 1), [])

  useEffect(() => {
    let vivo = true
    pedir<{ meses: string[]; actual: string }>('/api/negocio?envios_meses=1')
      .then(r => {
        if (!vivo) return
        setMeses(r.meses); setActual(r.actual)
        // Por defecto el último mes CERRADO (el que ML ya factura); si solo hay el mes en curso, ese.
        setMes(r.meses.find(m => m < r.actual) ?? r.meses[0] ?? null)
      })
      .catch(e => { console.error('[reportes fase 1] meses de envíos', e); if (vivo) setError(`No se pudieron cargar los meses: ${e.message}`) })
    return () => { vivo = false }
  }, [])

  useEffect(() => {
    if (!mes) return
    let vivo = true
    setCargando(true); setError(null); setVerIgual(new Set())
    pedir<DatosEnvios>(`/api/negocio?envios=${mes}`)
      .then(r => { if (vivo) setD(r) })
      .catch(e => { console.error('[reportes fase 1] envíos', e); if (vivo) { setD(null); setError(`No se pudieron consultar los cobros de ${nombreMes(mes)}: ${e.message}`) } })
      .finally(() => { if (vivo) setCargando(false) })
    return () => { vivo = false }
  }, [mes, recarga])

  const anios = meses ? [...new Set(meses.map(m => m.slice(0, 4)))] : []
  const anio = mes?.slice(0, 4) ?? anios[0] ?? ''
  const delAnio = (meses ?? []).filter(m => m.startsWith(anio))
  const elegirAnio = (a: string) => {
    const deEse = (meses ?? []).filter(m => m.startsWith(a))
    setMes(deEse.find(m => m < actual) ?? deEse[0] ?? null)
  }
  const sel = 'mt-1 w-full rounded-lg border border-linea-control bg-tarjeta px-2 py-2 text-sm disabled:opacity-60'

  return (
    <div className="space-y-3">
      <p className="text-sm text-texto-tenue">Lo que MercadoEnvíos debía cobrarte por tus guías de cada mes (por el peso de cada publicación) contra lo que te facturó. ML factura los envíos de un mes en los primeros días del siguiente.</p>
      {error && <Aviso>{error}</Aviso>}
      {meses === null && !error && <Cargando filas={2} />}
      {meses?.length === 0 && (
        <div className="rounded-xl border border-linea bg-tarjeta px-4 py-8 text-center text-sm text-texto-suave shadow-sm">
          Todavía no hay guías para comparar. Este reporte sale de tus pagos de <b className="font-medium text-texto">Pagos ME</b> y de las guías que subes en <b className="font-medium text-texto">Despachos</b>: cuando tengas las de un mes, aparece aquí.
        </div>
      )}
      {meses && meses.length > 0 && mes && (
        <div className="rounded-xl border border-linea bg-tarjeta p-3 shadow-sm">
          <div className={`grid gap-2 ${anios.length > 1 ? 'grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:max-w-md' : 'sm:max-w-xs'}`}>
            {anios.length > 1 && (
              <label className="block"><span className="block text-xs text-texto-tenue">Año</span>
                <select value={anio} onChange={e => elegirAnio(e.target.value)} disabled={cargando} className={sel}>
                  {anios.map(a => <option key={a} value={a}>{a}{a === actual.slice(0, 4) ? ' (este año)' : ''}</option>)}
                </select></label>
            )}
            <label className="block"><span className="block text-xs text-texto-tenue">Mes</span>
              <select value={mes} onChange={e => setMes(e.target.value)} disabled={cargando} className={sel}>
                {delAnio.map(m => <option key={m} value={m}>{mayus(MESES[Number(m.slice(5, 7)) - 1])}{m === actual ? ' (en curso)' : ''}</option>)}
              </select></label>
          </div>
          <p className="mt-2 text-[11px] text-texto-tenue">Solo salen los meses con guías en Despachos o en Pagos ME.</p>
        </div>
      )}
      {mes && cargando && (
        <div className="space-y-1.5">
          <p className="text-xs text-texto-tenue">Consultando {nombreMes(mes)} a MercadoLibre…</p>
          <Cargando filas={3} />
        </div>
      )}
      {d && !cargando && (d.cuentas.length === 0
        ? <div className="rounded-xl border border-linea bg-tarjeta px-4 py-8 text-center text-sm text-texto-suave shadow-sm">Sin guías ni cobros de envíos en {nombreMes(d.mes)}.</div>
        : (
          <div className="space-y-3">
            <p className="text-xs text-texto-tenue">{mayus(nombreMes(d.mes))}{d.enCurso ? ' · en curso' : ''}{d.bcv ? (d.cuentas.some(c => c.tasaFactura) ? ' · en bolívares, a la tasa BCV del día en que facturó MercadoLibre' : ' · en bolívares, estimado con la tasa BCV de cada día (MercadoLibre usa la del día en que factura)') : ''}</p>
            {d.enCurso && (
              <p className="rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte">
                El mes todavía no termina: aquí va lo que llevas. MercadoLibre lo factura en los primeros días de {nombreMes(mesSiguiente(d.mes))}.
              </p>
            )}
            {!d.enCurso && !d.bcv && (
              <p className="rounded-lg border border-atencion-linea bg-atencion-fondo px-3 py-2 text-sm text-atencion-texto-fuerte">
                No hay tasa BCV guardada de {nombreMes(d.mes)}: lo facturado sale solo en bolívares, sin la diferencia en dólares.
              </p>
            )}
            <NotaPesos d={d} onRecargar={recargar} />
            {d.cuentas.map(c => {
              // 04-12 (el dueño: «como lo vemos allá»): con los Cargos del portal, se compara contra lo que cobra
              // MercadoEnvíos (en dólares, guía por guía); la factura de ML queda como dato.
              const pt = c.portal
              if (!pt && c.cobertura !== 'ok' && !verIgual.has(c.cuenta)) return (
                <SinCobertura key={c.cuenta} c={c} d={d} onVer={() => setVerIgual(v => new Set(v).add(c.cuenta))} />
              )
              return <TarjetaCuenta key={c.cuenta} c={c} d={d} onCambio={() => setRecarga(x => x + 1)} />
            })}
            <ComoCobraML />
          </div>
        ))}
    </div>
  )
}

/** 05-12 (el dueño: «la gente quiere ver cuánto debían cobrarme, cuánto me cobraron, por qué, y si vale la pena revisar»):
 *  la tarjeta de cada cuenta. Tres números, el porqué en pocas líneas (suman exacto la diferencia), una frase que decide
 *  y, discretos abajo, Ver detalle (todo lo de antes: conciliación para el contador, cargos, guías, tabla), Descargar y
 *  Cerrar mes. */
type Motivo = { id: string; t: string; v: number; rojo?: boolean }
function motivosDe(k: Conciliacion, especialesN: number): Motivo[] {
  const m: Motivo[] = []
  const sob = r2c(k.especiales - (k.enEspecialesUsd ?? 0))
  if (Math.abs(sob) >= 0.005) m.push({ id: 'sobrepeso', v: sob, t: especialesN === 1 ? '1 guía con sobrepeso (ML la cobró aparte)' : `${especialesN > 0 ? n(especialesN) : 'Cargos'} ${especialesN > 0 ? 'guías ' : ''}con sobrepeso (cobro aparte)` })
  if (k.noCobradasN > 0) m.push({ id: 'nocobradas', v: -k.noCobradasUsd, t: k.noCobradasN === 1 ? '1 guía que no te cobró' : `${n(k.noCobradasN)} guías que no te cobró` })
  if (k.faltanN > 0) m.push({ id: 'faltan', v: k.faltanUsd, t: k.faltanN === 1 ? '1 guía que te cobró y no está en tus ventas' : `${n(k.faltanN)} guías que te cobró y no están en tus ventas` })
  const pesos = r2c(k.distintasUsd + (k.portalEnviosUsd - k.portalDetalleUsd))
  if (Math.abs(pesos) >= 0.005) m.push({ id: 'distintas', v: pesos, t: k.distintasN > 0 ? `${n(k.distintasN)} ${k.distintasN === 1 ? 'guía' : 'guías'} con peso o monto distinto` : 'Redondeos del portal' })
  if (Math.abs(k.sinExplicar) >= 0.005) m.push({ id: 'sin', v: k.sinExplicar, t: 'Sin explicar', rojo: true })
  return m.sort((a, b) => (a.rojo ? 1 : 0) - (b.rojo ? 1 : 0) || Math.abs(b.v) - Math.abs(a.v))
}

function Numero({ t, v, sub, cls = 'text-texto-fuerte' }: { t: string; v: string; sub?: string; cls?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-suave px-2.5 py-2 sm:px-3 sm:py-2.5">
      <div className="truncate text-[11px] text-texto-tenue sm:text-xs">{t}</div>
      <div className={`num truncate text-base font-semibold sm:text-2xl ${cls}`}>{v}</div>
      {sub && <div className="truncate text-[11px] text-texto-tenue">{sub}</div>}
    </div>
  )
}

/** 08-12: vuelve a pedir el reporte (las facturas ya leídas quedan guardadas: solo se consulta la que falló). Si ML pidió
 *  esperar, cuenta 60 s y reintenta solo; tocarlo antes no adelanta (chocaría otra vez con el límite de ML). */
function Reintentar({ esperar, onReintentar }: { esperar: boolean; onReintentar: () => void }) {
  const [faltan, setFaltan] = useState(esperar ? 60 : 0)
  const [pedido, setPedido] = useState(esperar)
  const hecho = useRef(false)   // una sola vez (onReintentar cambia en cada render)
  useEffect(() => {
    if (faltan <= 0) { if (pedido && !hecho.current) { hecho.current = true; onReintentar() } return }
    const t = setTimeout(() => setFaltan(x => x - 1), 1000)
    return () => clearTimeout(t)
  }, [faltan, pedido, onReintentar])
  return (
    <button type="button" onClick={() => { if (faltan <= 0) onReintentar(); else setPedido(true) }}
      className="font-medium text-info-texto underline underline-offset-2 hover:text-info-texto-fuerte">
      {faltan > 0 ? `Reintentar en ${faltan} s` : 'Reintentar'}
    </button>
  )
}

function TarjetaCuenta({ c, d, onCambio }: { c: EnviosCuenta; d: DatosEnvios; onCambio: () => void }) {
  const [detalle, setDetalle] = useState(false)
  const [descargar, setDescargar] = useState(false)
  const [lista, setLista] = useState<string | null>(null)
  const [verSinPeso, setVerSinPeso] = useState(false)
  const pt = c.portal
  const k = c.concilia ? (c.cierre?.datos ?? c.concilia) : null
  const debia = c.calculadoUsd
  const cobro = k ? k.portalTotal : pt?.total ?? c.facturadoUsd
  const dif = cobro != null ? r2c(cobro - debia) : null
  const pct = dif != null && debia > 0 ? (dif / debia) * 100 : null
  const especialesN = pt?.filas.filter(f => f.tipo === 'overweight').length ?? 0
  const motivos = k ? motivosDe(k, especialesN) : []
  const deMas = k ? k.distintas.filter(g => g.dif > 0) : []
  const deMasUsd = r2c(deMas.reduce((a, g) => a + g.dif, 0) + (k?.faltanUsd ?? 0))
  const deMasN = deMas.length + (k?.faltanN ?? 0)
  const sinExpl = k != null && Math.abs(k.sinExplicar) >= 0.005
  const normal = dif != null && (Math.abs(dif) < 1 || (pct != null && Math.abs(pct) <= MARGEN_NORMAL_PCT))
  // 08-12 (el dueño): si la factura no se pudo leer (p. ej. ML pidió esperar un minuto) no es «Aún no factura».
  const fallo = !!c.error && cobro == null && !d.enCurso
  const estado: { t: string; cls: string } = fallo ? { t: 'No se pudo leer la factura', cls: 'bg-problema-fondo text-problema-texto' }
    : dif == null
    ? { t: d.enCurso ? 'En curso' : 'Aún no factura', cls: 'bg-relleno text-texto-medio' }
    : sinExpl ? { t: 'Revisar', cls: 'bg-problema-fondo text-problema-texto' }
    : normal ? { t: '✓ Todo en orden', cls: 'bg-bien-fondo text-bien-texto-medio' }
    : dif > 0 ? { t: 'Revisar', cls: 'bg-atencion-fondo text-atencion-texto-medio' }
    : { t: 'A tu favor', cls: 'bg-bien-fondo text-bien-texto-medio' }
  const fechaFact = k?.factura?.fecha ?? c.fechaFactura
  const verLista = (id: string) => setLista(x => x === id ? null : id)
  const link = 'inline-flex items-center gap-1 text-xs font-medium text-info-texto hover:underline'
  return (
    <div className="rounded-xl border border-linea bg-tarjeta p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-sm font-semibold text-texto">{c.cuenta} <span className="font-normal text-texto-tenue">· {nombreMes(d.mes).split(' ')[0]}</span></div>
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ${estado.cls}`}>{estado.t}</span>
      </div>
      {c.cobertura !== 'ok' && (
        <p className="mt-1 text-xs text-atencion-texto">Faltan los días {c.faltan.join(', ')}: las guías de esos días que no subiste a Despachos no están contadas.</p>
      )}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Numero t={d.enCurso ? 'Llevas para pagar' : 'Debías pagar'} v={usd(debia, 2)} sub={`${n(c.envios)} ${c.envios === 1 ? 'guía' : 'guías'}`} />
        <Numero t="Te cobraron" v={cobro != null ? usd(cobro, 2) : '—'}
          sub={cobro == null ? (d.enCurso ? 'Mes en curso' : fallo ? 'No se pudo leer' : 'Aún no factura') : fechaFact ? `Factura del ${ddmm(fechaFact)}` : pt ? 'Según MercadoEnvíos' : undefined} />
        <Numero t="Diferencia" v={dif == null ? '—' : signo(dif)}
          sub={pct == null ? undefined : `${Math.abs(pct).toLocaleString('de-DE', { maximumFractionDigits: 1 })} % · ${normal ? 'normal' : 'revisar'}`}
          cls={dif == null ? 'text-texto-apagado' : sinExpl || (!normal && dif > 0) ? 'text-problema-texto-suave' : 'text-texto-fuerte'} />
      </div>
      {motivos.length > 0 && dif != null && Math.abs(dif) >= 0.005 && (
        <div className="mt-3">
          <div className="text-xs text-texto-tenue">Por qué</div>
          <ul className="mt-1 divide-y divide-linea-suave text-sm">
            {motivos.map(m => (
              <li key={m.id}>
                <button type="button" onClick={() => verLista(m.id)} disabled={m.id === 'sin'} aria-expanded={lista === m.id}
                  className="flex w-full items-center justify-between gap-3 py-1.5 text-left hover:bg-suave disabled:hover:bg-transparent">
                  <span className={`min-w-0 ${m.rojo ? 'font-medium text-problema-texto' : 'text-texto'}`}>
                    {m.t}{m.id !== 'sin' && <span className="ml-1.5 text-xs text-info-texto">{lista === m.id ? 'ocultar' : 'ver'}</span>}
                  </span>
                  <span className={`num shrink-0 ${m.rojo ? 'font-medium text-problema-texto' : 'text-texto-fuerte'}`}>{signo(m.v)}</span>
                </button>
                {lista === m.id && k && <ListaMotivo id={m.id} k={k} pt={pt} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {dif != null && (
        <p className={`mt-2 text-xs ${sinExpl ? 'text-problema-texto' : normal || dif < 0 ? 'text-bien-texto-medio' : 'text-atencion-texto-medio'}`}>
          {sinExpl ? `Hay ${usd(Math.abs(k!.sinExplicar), 2)} que no se explican: mira el detalle.`
            : normal ? (Math.abs(dif) < 0.005 ? '✓ Te cobraron exacto lo que debías.' : `✓ No vale la pena revisar: la diferencia es ${Math.abs(dif) < 1 ? 'de menos de $1' : 'menor al 2 %'}.`)
            : dif > 0 ? (k && deMasN > 0
              ? <>Revisa: ML te cobró {usd(deMasUsd, 2)} de más en {n(deMasN)} {deMasN === 1 ? 'guía' : 'guías'}. <button type="button" onClick={() => verLista(deMas.length ? 'demas' : 'faltan')} className="font-medium underline">Ver cuáles</button></>
              : `ML te cobró ${usd(dif, 2)} más de lo calculado.`)
            : `ML te cobró ${usd(Math.abs(dif), 2)} menos de lo calculado.`}
        </p>
      )}
      {lista === 'demas' && k && <ListaMotivo id="demas" k={k} pt={pt} />}
      {dif == null && !d.enCurso && !fallo && <p className="mt-2 text-xs text-texto-suave">MercadoLibre factura los envíos en los primeros días de {nombreMes(mesSiguiente(d.mes))}.</p>}
      {c.error && <p className="mt-2 break-words text-xs text-problema-texto-suave">No se pudo leer la factura de MercadoLibre: {c.error}.{' '}
        <Reintentar esperar={/minuto/i.test(c.error)} onReintentar={onCambio} /></p>}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-linea-suave pt-2.5">
        <button type="button" onClick={() => setDetalle(v => !v)} aria-expanded={detalle} className={link}>
          <svg className={`h-3.5 w-3.5 transition-transform ${detalle ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M5.22 8.22a.75.75 0 011.06 0L10 11.94l3.72-3.72a.75.75 0 111.06 1.06l-4.25 4.25a.75.75 0 01-1.06 0L5.22 9.28a.75.75 0 010-1.06z" clipRule="evenodd" /></svg>
          {detalle ? 'Ocultar detalle' : 'Ver detalle'}
        </button>
        {(pt || c.guias.length > 0) && (
          <button type="button" onClick={() => setDescargar(v => !v)} aria-expanded={descargar} className={link}>
            <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10.75 2.75a.75.75 0 00-1.5 0v8.69L6.28 8.47a.75.75 0 00-1.06 1.06l4.25 4.25a.75.75 0 001.06 0l4.25-4.25a.75.75 0 10-1.06-1.06l-2.97 2.97V2.75z" /><path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" /></svg>
            Descargar
          </button>
        )}
        <CierreMes c={c} mes={d.mes} editar={!!d.editarTabla} onCambio={onCambio} />
      </div>
      {descargar && <Descargas c={c} mes={d.mes} conciliacion={k} />}
      {detalle && (
        <div className="mt-2 space-y-1 border-t border-linea-suave pt-2">
          {c.cobertura === 'ok' && <p className="text-xs text-bien-texto">✓ Están todas tus ventas {d.enCurso ? 'de lo que va del mes' : `de ${nombreMes(d.mes)}`} (Pagos ME y Despachos)</p>}
          <p className="text-xs text-texto-suave">
            <b className="font-medium text-texto">Debías pagar: {usd(debia, 2)}</b>{c.calculadoBs != null && ` (${bsTxt(c.calculadoBs)}${c.tasaFactura ? ` a ${tasaTxt(c.tasaFactura)}` : ''})`}
            {c.sinPeso > 0 && <> · <span className="text-atencion-texto">{c.sinPeso === 1 ? '1 guía estimada' : `${n(c.sinPeso)} guías estimadas`} con el promedio</span> — <button type="button" onClick={() => setVerSinPeso(v => !v)} className="font-medium text-atencion-texto-medio underline">{verSinPeso ? 'Ocultar' : 'Ver cuáles'}</button></>}
            {pt && <> · MercadoEnvíos: {usd(pt.cargos ?? 0, 2)} de envíos{(pt.especiales ?? 0) > 0 && <> + {usd(pt.especiales!, 2)} de cargos especiales</>}{pt.envios != null && ` (${n(pt.envios)} envíos)`}</>}
          </p>
          {verSinPeso && <TablaSinPeso lista={c.guias.filter(g => g.sinPeso)} />}
          {pt && <ResumenPortal pt={pt} c={c} />}
          {c.concilia && <ConciliacionCuenta c={c} />}
          {pt && !c.concilia && c.explica && dif != null && Math.abs(dif) >= 0.01 && <ExplicaDiferencia e={c.explica} />}
          {c.sinTasa > 0 && <p className="mt-2 text-xs text-atencion-texto">{c.sinTasa} {c.sinTasa === 1 ? 'guía no tiene' : 'guías no tienen'} tasa BCV guardada de su día: se usó la de fin de mes.</p>}
          {c.soloPagos > 0 && (
            <p className="mt-2 text-xs text-texto-suave">
              <b className="font-medium text-texto">{n(c.soloPagos)} {c.soloPagos === 1 ? 'guía no pasó' : 'guías no pasaron'} por Despachos</b>: {c.soloPagos === 1 ? 'se cuenta' : 'se cuentan'} igual porque {c.soloPagos === 1 ? 'la trajo' : 'las trajo'} Pagos ME. Si despachas por Despachos, revisa {c.soloPagos === 1 ? 'esa venta' : 'esas ventas'}.
            </p>
          )}
          {pt && c.facturadoBs != null && !c.concilia?.factura && <FacturaVsPortal c={c} pt={pt} />}
          {!pt && c.otros.length > 0 && <OtrosCargos c={c} mes={d.mes} />}
          {c.miPaginaBs > 0 && <p className="mt-2 text-xs text-texto-suave">Mi página (aparte de los envíos): {bsTxt(c.miPaginaBs)}{c.miPaginaUsd != null && ` (≈ ${usd(c.miPaginaUsd, 2)})`}</p>}
          {pt ? <CargosPortal pt={pt} /> : !d.enCurso && <CargosPendientes mes={d.mes} onListo={onCambio} />}
          {c.guias.length > 0 && <GuiasCuenta c={c} />}
          <TablaEnvios tabla={d.tabla} columna={c.columna} cuenta={c.cuenta} mes={d.mes} editar={!!d.editarTabla} onGuardada={onCambio} />
        </div>
      )}
    </div>
  )
}

/** Las guías de cada motivo del «Por qué». */
function ListaMotivo({ id, k, pt }: { id: string; k: Conciliacion; pt: PortalCargos | null }) {
  if (id === 'sobrepeso') {
    const esp = pt?.filas.filter(f => f.tipo === 'overweight') ?? []
    return <div className="pb-2"><DetalleTabla cab={['Día', 'Guía', 'Peso de la orden', 'Peso final', 'Cobró']}
      filas={esp.map(f => [f.fecha ? ddmm(f.fecha) : '—', f.guia ?? f.orden ?? '—', kgTxt(f.pesoOrden), kgTxt(f.pesoFinal), f.monto != null ? usd(f.monto, 2) : '—'])}
      nota={(k.enEspecialesN ?? 0) > 0 ? `ML la cobró solo como cargo especial: en vez de ${usd(k.enEspecialesUsd ?? 0, 2)} (lo que costaba según la tabla) cobró ${usd(k.especiales, 2)}.` : 'Se cobra aparte de los envíos (otra línea de la factura).'} /></div>
  }
  if (id === 'nocobradas') return <div className="pb-2"><DetalleTabla cab={['Día', 'Guía', 'Venta', 'Método', 'Costaba']}
    filas={k.noCobradas.map(g => [ddmm(g.fecha), g.guia, g.venta ?? '—', g.metodo ?? '—', usd(g.usd, 2)])}
    nota="Si es de una venta del mes anterior, lo más probable es que ML la haya cobrado en ese mes." /></div>
  if (id === 'faltan') return <div className="pb-2"><DetalleTabla cab={['Día', 'Guía', 'Orden', 'Cobró']}
    filas={k.faltan.map(g => [g.fecha ? ddmm(g.fecha) : '—', g.guia ?? '—', g.orden ?? '—', usd(g.mlUsd, 2)])}
    nota="No están en Despachos ni en Pagos ME: revisa si son ventas tuyas." /></div>
  const filas = (id === 'demas' ? k.distintas.filter(g => g.dif > 0) : k.distintas).slice().sort((a, b) => b.dif - a.dif)
  return <div className="pb-2"><DetalleTabla cab={['Día', 'Guía', 'Peso tuyo', 'Peso ML', 'Debía', 'Cobró', 'Diferencia']}
    filas={filas.map(g => [g.fecha ? ddmm(g.fecha) : '—', g.guia ?? g.orden ?? '—', kgTxt(g.pesoNuestro), kgTxt(g.pesoML), usd(g.nuestroUsd, 2), usd(g.mlUsd, 2), signo(g.dif)])}
    nota={id === 'demas' ? 'ML las pesó o cobró más que tu peso registrado: revisa el peso en el portal de MercadoEnvíos.' : 'Lo que cobró ML menos lo que debía según tu peso registrado.'} /></div>
}

/** Cerrar / reabrir el mes, discreto en el pie de la tarjeta (permiso Configurar costos ML; solo con factura y cargos). */
function CierreMes({ c, mes, editar, onCambio }: { c: EnviosCuenta; mes: string; editar: boolean; onCambio: () => void }) {
  const [confirmar, setConfirmar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const que: 'cerrar' | 'reabrir' = c.cierre ? 'reabrir' : 'cerrar'
  const puedeCerrar = !!c.concilia?.factura
  const ejecutar = async () => {
    setGuardando(true); setMsg(null)
    try {
      const r = await fetch('/api/negocio/cierre-envios', { method: que === 'cerrar' ? 'POST' : 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mes, cuenta: c.cuenta }) })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error || `Error ${r.status}`)
      setConfirmar(false); onCambio()
    } catch (e) {
      console.error('[cierre envíos]', e)
      setMsg(`No se pudo ${que} el mes: ${(e as Error).message}`)
    } finally { setGuardando(false) }
  }
  if (!c.cierre && (!editar || !puedeCerrar)) return null
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-xs text-texto-tenue">
      {c.cierre && <span title={`Cerrado el ${fechaHora(c.cierre.cerradoAt)}${c.cierre.cerradoPor ? ` por ${c.cierre.cerradoPor}` : ''}: los números quedan fijos`}>🔒 Cerrado el {ddmm(c.cierre.cerradoAt.slice(0, 10))}</span>}
      {editar && !confirmar && (
        <button type="button" onClick={() => setConfirmar(true)} className="font-medium text-texto-suave hover:underline">{c.cierre ? 'Reabrir' : 'Cerrar mes'}</button>
      )}
      {confirmar && (
        <>
          <span className="text-texto-medio">{que === 'cerrar' ? 'Los números quedan fijos aunque vuelvas a traer.' : 'El cierre queda en el historial.'}</span>
          <button type="button" onClick={ejecutar} disabled={guardando} className="rounded-md bg-principal px-2.5 py-1 font-medium text-sobre-principal hover:bg-principal-hover disabled:opacity-60">
            {guardando ? 'Guardando…' : que === 'cerrar' ? 'Sí, cerrar' : 'Sí, reabrir'}
          </button>
          <button type="button" onClick={() => setConfirmar(false)} disabled={guardando} className="hover:underline">Cancelar</button>
        </>
      )}
      {msg && <span className="basis-full text-problema-texto-suave">{msg}</span>}
    </span>
  )
}

const tasaTxt = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 2 })
const signo = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${usd(Math.abs(v), 2)}`

/** 04-12 noche (comprobado con PIKEKE y SOLUCIONES_MC, octubre): el «Cargo especial» de envíos de la factura = los Cargos
 *  por envíos del portal × la tasa BCV del día en que factura (los especiales van en otra línea). */
function FacturaVsPortal({ c, pt }: { c: EnviosCuenta; pt: PortalCargos }) {
  const coincide = c.facturadoUsd != null && pt.cargos != null && Math.abs(c.facturadoUsd - pt.cargos) <= Math.max(0.5, pt.cargos * 0.002)
  return (
    <p className="mt-2 text-xs text-texto-suave">
      Factura de MercadoLibre (Cargo especial de envíos{c.fechaFactura ? `, ${ddmm(c.fechaFactura)}` : ''}): {bsTxt(c.facturadoBs!)}
      {c.facturadoUsd != null && c.tasaFactura != null && <> = {usd(c.facturadoUsd, 2)} a la tasa BCV del día en que facturó ({tasaTxt(c.tasaFactura)})</>}
      {c.facturadoUsd != null && pt.cargos != null && (coincide
        ? <span className="text-bien-texto"> · ✓ coincide con los Cargos por envíos de MercadoEnvíos ({usd(pt.cargos, 2)})</span>
        : <span className="text-atencion-texto"> · no coincide con los Cargos por envíos de MercadoEnvíos ({usd(pt.cargos, 2)}, diferencia {signo(c.facturadoUsd - pt.cargos)})</span>)}.
      {(pt.especiales ?? 0) > 0 && <span className="block text-[11px] text-texto-tenue">Los cargos especiales ({usd(pt.especiales!, 2)}) vienen en otra línea de la factura.</span>}
    </p>
  )
}

/** 04-12 noche (el dueño: «los montos cuadran menos»): de dónde sale la diferencia con MercadoEnvíos, en una línea. */
function ExplicaDiferencia({ e }: { e: NonNullable<EnviosCuenta['explica']> }) {
  const partes: React.ReactNode[] = []
  if (e.noCobradasN > 0) partes.push(<span key="nc"><b className="font-medium">{signo(-e.noCobradasUsd)}</b> por {n(e.noCobradasN)} {e.noCobradasN === 1 ? 'guía tuya que ML no cobró' : 'guías tuyas que ML no cobró'}
    {e.sinPagosN === e.noCobradasN ? ' (de días en que Pagos ME todavía no traía los pagos: casi siempre son con cobro a destino, que paga el comprador)'
      : e.sinPagosN > 0 ? ` (${n(e.sinPagosN)} de días sin Pagos ME: casi siempre cobro a destino)` : ''}</span>)
  if (e.especiales >= 0.01) partes.push(<span key="es"><b className="font-medium">{signo(e.especiales)}</b> de cargos especiales</span>)
  if (e.faltanN > 0) partes.push(<span key="fa"><b className="font-medium">{signo(e.faltanUsd)}</b> por {n(e.faltanN)} {e.faltanN === 1 ? 'cobrada que no está aquí' : 'cobradas que no están aquí'}</span>)
  if (Math.abs(e.pesos) >= 0.01) partes.push(<span key="pe"><b className="font-medium">{signo(e.pesos)}</b> por pesos o montos distintos en las que sí cobró</span>)
  if (!partes.length) return null
  return (
    <p className="mt-1 text-xs text-texto-medio">
      De dónde sale la diferencia: {partes.map((p, i) => <span key={i}>{i > 0 && ' · '}{p}</span>)}.
    </p>
  )
}

const bsTxt = (v: number) => `Bs ${v.toLocaleString('de-DE', { maximumFractionDigits: 0 })}`
const tasa4 = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 4 })
const fechaHora = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)} ${f.slice(11, 16)}`

/** 05-12: cómo queda la factura contra los Cargos del portal × BCV. ok = al bolívar; tasa = solo la tasa difiere un
 *  poco (ML usa la BCV con otros decimales: queda explicada con la tasa que usó); mal = no cierra. */
function estadoFactura(f: NonNullable<Conciliacion['factura']>): 'ok' | 'tasa' | 'mal' | 'sin' {
  if (f.difBs == null || f.tasaBcv == null) return 'sin'
  if (Math.abs(f.difBs) <= 1) return 'ok'
  if (f.tasaML != null && Math.abs(f.tasaML - f.tasaBcv) / f.tasaBcv <= 0.0005) return 'tasa'
  return 'mal'
}

const r2c = (v: number) => Math.round(v * 100) / 100
/** Las líneas de la conciliación (lo que se muestra, lo que se congela y lo que va al Excel). */
function lineasConcilia(k: Conciliacion) {
  return [
    { id: 'nuestro', t: `Debía cobrar (tus ${n(k.nuestroN)} guías, con la tabla de MercadoEnvíos)`, v: k.nuestroUsd, total: false },
    { id: 'nocobradas', t: `− ${n(k.noCobradasN)} ${k.noCobradasN === 1 ? 'guía tuya que ML no cobró' : 'guías tuyas que ML no cobró'}`, v: -k.noCobradasUsd, total: false, oculta: k.noCobradasN === 0 },
    { id: 'distintas', t: `± ${n(k.distintasN)} ${k.distintasN === 1 ? 'guía que ML cobró con otro peso o monto' : 'guías que ML cobró con otro peso o monto'} (ML − lo tuyo)`, v: k.distintasUsd, total: false, oculta: k.distintasN === 0 && Math.abs(k.distintasUsd) < 0.005 },
    { id: 'faltan', t: `+ ${n(k.faltanN)} ${k.faltanN === 1 ? 'cobrada por ML que no está en Despachos ni Pagos ME' : 'cobradas por ML que no están en Despachos ni Pagos ME'}`, v: k.faltanUsd, total: false, oculta: k.faltanN === 0 },
    { id: 'especiales', t: `− ${n(k.enEspecialesN ?? 0)} ${k.enEspecialesN === 1 ? 'guía que ML cobró en Cargos especiales y no en Cargos por envíos' : 'guías que ML cobró en Cargos especiales y no en Cargos por envíos'}`, v: -(k.enEspecialesUsd ?? 0), total: false, oculta: !k.enEspecialesN },
    { id: 'detalle', t: 'Cargos por envíos de MercadoEnvíos, guía por guía', v: k.portalDetalleUsd, total: true },
    { id: 'redondeo', t: 'Redondeo del portal (su total contra la suma de sus guías)', v: r2c(k.portalEnviosUsd - k.portalDetalleUsd), total: false, oculta: Math.abs(k.portalEnviosUsd - k.portalDetalleUsd) < 0.005 },
    { id: 'portal', t: 'Cargos por envíos de MercadoEnvíos (total del portal)', v: k.portalEnviosUsd, total: true, oculta: Math.abs(k.portalEnviosUsd - k.portalDetalleUsd) < 0.005 },
    { id: 'sin', t: 'Sin explicar', v: k.sinExplicar, total: true },
  ].filter(l => !l.oculta)
}

/** 05-12 (el dueño: «los números deben cuadrar, nivel contador y auditor»): la conciliación de la cuenta. Arriba una línea
 *  (✓ cuadra), y al abrir: cada línea con sus guías, la factura contra el portal × BCV y el cierre del mes. Si el mes está
 *  cerrado se muestra lo congelado y, si lo de ahora cambió, cada diferencia como «cambió después del cierre». */
function ConciliacionCuenta({ c }: { c: EnviosCuenta }) {
  const vivo = c.concilia!
  const k = c.cierre?.datos ?? vivo
  const [detalle, setDetalle] = useState<string | null>(null)
  const f = k.factura
  const ef = f ? estadoFactura(f) : 'sin'
  const cuadra = Math.abs(k.sinExplicar) < 0.005
  const cambios = c.cierre ? lineasConcilia(vivo).map(l => ({ l, antes: lineasConcilia(k).find(x => x.id === l.id)?.v ?? 0 }))
    .filter(x => Math.abs(x.l.v - x.antes) >= 0.005) : []
  return (
    <div className={`mt-2 rounded-lg border px-3 py-2 ${cuadra && ef !== 'mal' ? 'border-bien-linea bg-bien-fondo/60' : 'border-problema-linea bg-problema-fondo'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 text-xs text-texto">
          {c.cierre && <span className="mr-1.5 inline-block rounded bg-principal-fuerte px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sobre-principal">Cerrado</span>}
          {cuadra
            ? <b className="font-semibold text-bien-texto-medio">✓ Cuadra al centavo</b>
            : <b className="font-semibold text-problema-texto">No cuadra: {signo(k.sinExplicar)} sin explicar</b>}
          {f && f.tasaBcv != null && f.esperadoBs != null && (
            <span className="block sm:inline"> · Factura ML {bsTxt(f.bs)} = portal {usd(k.portalEnviosUsd, 2)} × BCV {tasa4(f.tasaBcv)}
              {ef === 'ok' && <span className="text-bien-texto-medio"> ✓ al bolívar</span>}
              {ef === 'tasa' && <span className="text-bien-texto-medio"> ✓ (ML usó {tasa4(f.tasaML!)}: {f.difBs! > 0 ? '+' : '−'}{bsTxt(Math.abs(f.difBs!))} por la tasa)</span>}
              {ef === 'mal' && <span className="font-semibold text-problema-texto"> · no cierra: {f.difBs! > 0 ? '+' : '−'}{bsTxt(Math.abs(f.difBs!))}</span>}
            </span>
          )}
          {f && !f.exacta && <span className="block text-[11px] text-atencion-texto-medio">No hay tasa BCV con decimales de ese día: se usó la redondeada ({tasa4(f.tasaBcv ?? 0)}).</span>}
          {!f && <span className="block text-[11px] text-texto-suave">MercadoLibre todavía no facturó este mes: falta comparar la factura.</span>}
        </div>
        <span className="shrink-0 text-[11px] font-medium uppercase tracking-wide text-texto-tenue">Para el contador</span>
      </div>
      {c.cierre && (
        <p className="mt-1 text-[11px] text-texto-suave">Mes cerrado el {fechaHora(c.cierre.cerradoAt)}{c.cierre.cerradoPor ? ` por ${c.cierre.cerradoPor}` : ''}: estos números quedan fijos aunque se vuelva a traer.</p>
      )}
      {cambios.length > 0 && (
        <p className="mt-1 text-[11px] font-medium text-atencion-texto-medio">
          Cambió después del cierre: {cambios.map(x => `${x.l.t.replace(/^[−±+] /, '')} ${signo(x.l.v - x.antes)}`).join(' · ')}. Si corresponde, reabre el mes y vuelve a cerrarlo.
        </p>
      )}
      {(
        <div className="mt-2 space-y-2">
          <table className="w-full text-xs">
            <tbody>
              {lineasConcilia(k).map(l => {
                const tieneDetalle = (l.id === 'nocobradas' && k.noCobradas.length) || (l.id === 'distintas' && k.distintas.length) || (l.id === 'faltan' && k.faltan.length) || (l.id === 'especiales' && k.enEspeciales?.length)
                return (
                  <tr key={l.id} className={l.total ? 'border-t border-linea-control font-semibold' : ''}>
                    <td className="py-1 pr-2 text-texto">
                      {l.t}
                      {tieneDetalle ? <button type="button" onClick={() => setDetalle(x => x === l.id ? null : l.id)} className="ml-1.5 text-info-texto hover:underline">{detalle === l.id ? 'ocultar' : 'ver guías'}</button> : null}
                    </td>
                    <td className={`num py-1 text-right ${l.id === 'sin' ? (cuadra ? 'text-bien-texto' : 'text-problema-texto') : 'text-texto-fuerte'}`}>
                      {l.id === 'nuestro' || l.id === 'portal' || l.id === 'detalle' ? usd(l.v, 2) : signo(l.v)}{l.id === 'sin' && cuadra ? ' ✓' : ''}
                    </td>
                  </tr>
                )
              })}
              {k.especiales >= 0.01 && (
                <tr className="text-texto-tenue"><td className="py-1 pr-2">Aparte: cargos especiales (otra línea de la factura)</td><td className="num py-1 text-right">{usd(k.especiales, 2)}</td></tr>
              )}
            </tbody>
          </table>
          {Math.abs(k.portalEnviosUsd - k.portalDetalleUsd) >= 0.05 && (
            <p className="text-[11px] font-medium text-problema-texto">El total de Cargos por envíos del portal ({usd(k.portalEnviosUsd, 2)}) se separa más que un redondeo de la suma de su detalle guía por guía ({usd(k.portalDetalleUsd, 2)}).</p>
          )}
          {detalle === 'especiales' && (
            <DetalleTabla cab={['Día', 'Guía', 'Orden', 'Tuyo', 'Cargo especial de ML']}
              filas={(k.enEspeciales ?? []).map(g => [g.fecha ? ddmm(g.fecha) : '—', g.guia, g.orden ?? '—', usd(g.nuestroUsd, 2), g.mlEspecialUsd != null ? usd(g.mlEspecialUsd, 2) : '—'])}
              nota="ML no la puso en Cargos por envíos: su cobro está en los cargos especiales (aparte, otra línea de la factura)." />
          )}
          {detalle === 'nocobradas' && (
            <DetalleTabla cab={['Día', 'Guía', 'Venta', 'Fecha de la venta', 'Método en el portal', 'Tuyo']}
              filas={k.noCobradas.map(g => [ddmm(g.fecha), g.guia, g.venta ?? '—', g.ventaFecha ? ddmm(g.ventaFecha) + '/' + g.ventaFecha.slice(0, 4) : '—', g.metodo ?? 'sin consultar', usd(g.usd, 2)])}
              nota="Con método «Envío Gratis» y venta del mes anterior, lo más probable es que ML la haya cobrado en ese mes (no hay cargos de ese mes para comprobarlo)." />
          )}
          {detalle === 'distintas' && (
            <DetalleTabla cab={['Día', 'Guía', 'Peso tuyo', 'Peso ML', 'Tuyo', 'ML', 'Diferencia']}
              filas={k.distintas.map(g => [g.fecha ? ddmm(g.fecha) : '—', g.guia ?? g.orden ?? '—', kgTxt(g.pesoNuestro), kgTxt(g.pesoML), usd(g.nuestroUsd, 2), usd(g.mlUsd, 2), signo(g.dif)])} />
          )}
          {detalle === 'faltan' && (
            <DetalleTabla cab={['Día', 'Guía', 'Orden', 'ML']}
              filas={k.faltan.map(g => [g.fecha ? ddmm(g.fecha) : '—', g.guia ?? '—', g.orden ?? '—', usd(g.mlUsd, 2)])} />
          )}
        </div>
      )}
    </div>
  )
}

function DetalleTabla({ cab, filas, nota }: { cab: string[]; filas: (string | number)[][]; nota?: string }) {
  return (
    <div className="max-h-72 overflow-auto rounded-lg border border-linea bg-tarjeta">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-suave text-left text-texto-tenue"><tr>{cab.map(h => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-linea-suave">
          {filas.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="num whitespace-nowrap px-2 py-1 text-texto">{v}</td>)}</tr>)}
        </tbody>
      </table>
      {nota && <p className="border-t border-linea-suave px-2 py-1.5 text-[11px] text-texto-tenue">{nota}</p>}
    </div>
  )
}

/** 05-12: la conciliación para el contador (lo congelado si el mes está cerrado). */
async function excelConciliacion(c: EnviosCuenta, k: Conciliacion, mes: string) {
  const XLSX = await import('xlsx')
  const libro = XLSX.utils.book_new()
  const hoja = (filas: Record<string, unknown>[], titulo: string, vacio: string) =>
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas.length ? filas : [{ [titulo]: vacio }]), titulo)
  const f = k.factura
  hoja([
    ...lineasConcilia(k).map(l => ({ Concepto: l.t, 'Monto ($)': l.v })),
    ...(k.especiales >= 0.01 ? [{ Concepto: 'Aparte: cargos especiales (otra línea de la factura)', 'Monto ($)': k.especiales }] : []),
    { Concepto: '', 'Monto ($)': null },
    { Concepto: `Cuenta: ${c.cuenta} · Mes: ${nombreMes(mes)}`, 'Monto ($)': null },
    { Concepto: c.cierre ? `Mes cerrado el ${fechaHora(c.cierre.cerradoAt)}${c.cierre.cerradoPor ? ` por ${c.cierre.cerradoPor}` : ''}` : `Sin cerrar (calculado el ${fechaHora(new Date().toISOString())} UTC)`, 'Monto ($)': null },
  ], 'Conciliación', '')
  hoja(f ? [
    { Concepto: `Factura de MercadoLibre (Cargo especial de envíos${f.fecha ? `, ${f.fecha}` : ''}) (Bs)`, Valor: f.bs },
    { Concepto: 'Cargos por envíos del portal de MercadoEnvíos ($)', Valor: k.portalEnviosUsd },
    { Concepto: `Tasa BCV del día de la factura${f.exacta ? '' : ' (redondeada: no hay con decimales)'}`, Valor: f.tasaBcv },
    { Concepto: 'Portal × BCV (Bs)', Valor: f.esperadoBs },
    { Concepto: 'Diferencia factura − portal × BCV (Bs)', Valor: f.difBs },
    { Concepto: 'Tasa que usó ML (factura ÷ portal)', Valor: f.tasaML },
  ] : [], 'Factura', 'MercadoLibre todavía no facturó este mes')
  hoja(k.noCobradas.map(g => ({ Día: g.fecha, Guía: g.guia, Venta: g.venta, 'Fecha de la venta': g.ventaFecha, 'Método en el portal': g.metodo, 'Tuyo ($)': g.usd })), 'No cobradas por ML', 'Ninguna')
  hoja(k.distintas.map(g => ({ Día: g.fecha, Guía: g.guia, Orden: g.orden, 'Peso tuyo (kg)': g.pesoNuestro, 'Peso ML (kg)': g.pesoML, 'Tuyo ($)': g.nuestroUsd, 'ML ($)': g.mlUsd, 'Diferencia ($)': g.dif })), 'Otro peso o monto', 'Ninguna')
  hoja(k.faltan.map(g => ({ Día: g.fecha, Guía: g.guia, Orden: g.orden, 'ML ($)': g.mlUsd })), 'Cobradas que no están', 'Ninguna')
  hoja((k.enEspeciales ?? []).map(g => ({ Día: g.fecha, Guía: g.guia, Orden: g.orden, 'Tuyo ($)': g.nuestroUsd, 'Cargo especial ML ($)': g.mlEspecialUsd })), 'En cargos especiales', 'Ninguna')
  XLSX.writeFile(libro, `conciliacion-envios-${c.cuenta.replace(/[^A-Za-z0-9_-]+/g, '_')}-${mes}.xlsx`)
}
const ddmm = (f: string) => f.split('-').reverse().slice(0, 2).join('/')

const kgTxt = (v: number | null) => v == null ? '—' : `${v.toLocaleString('de-DE', { maximumFractionDigits: 3 })} kg`
const ESTADO_TXT: Record<PortalFila['estado'], string> = {
  igual: 'Igual', peso: 'Otro peso', monto: 'Otro monto', estimada: 'Sin peso aquí', falta: 'No está aquí',
}
const ESTADO_CLS: Record<PortalFila['estado'], string> = {
  igual: 'bg-bien-fondo text-bien-texto-medio', peso: 'bg-atencion-fondo text-atencion-texto-medio', monto: 'bg-atencion-fondo text-atencion-texto-medio',
  estimada: 'bg-relleno text-texto-medio', falta: 'bg-problema-fondo text-problema-texto',
}

/** 04-12: en una línea, cuánto coincide lo nuestro con los Cargos del portal y qué conviene revisar. */
function ResumenPortal({ pt, c }: { pt: PortalCargos; c: EnviosCuenta }) {
  const car = pt.filas.filter(f => f.tipo === 'charge')
  const cuenta = (e: PortalFila['estado']) => car.filter(f => f.estado === e).length
  const iguales = cuenta('igual'), distintas = cuenta('peso') + cuenta('monto'), faltan = cuenta('falta'), est = cuenta('estimada')
  const todo = !distintas && !faltan && !est && !pt.noCobradas.length
  return (
    <p className={`mt-2 text-xs ${todo ? 'text-bien-texto-medio' : 'text-texto-medio'}`}>
      {todo ? '✓ Todas las guías coinciden con lo que cobra MercadoEnvíos.' : (
        <>Comparado con MercadoEnvíos, guía por guía: <b className="font-medium">{n(iguales)} iguales</b>
          {distintas > 0 && <> · <b className="font-medium text-atencion-texto-medio">{n(distintas)} con otro peso o monto</b></>}
          {est > 0 && <> · {n(est)} sin peso aquí</>}
          {faltan > 0 && <> · <b className="font-medium text-problema-texto">{n(faltan)} {faltan === 1 ? 'cobrada que no está' : 'cobradas que no están'} en Despachos ni Pagos ME</b></>}
          {pt.noCobradas.length > 0 && <> · <b className="font-medium text-problema-texto">{n(pt.noCobradas.length)} de las tuyas que ML no cobró</b></>}.
          {c.cobertura !== 'ok' && ' Faltan días en Pagos ME: por eso algunas ventas no están aquí.'}</>
      )}
      <span className="block text-[11px] text-texto-tenue">Cargos leídos del portal de MercadoEnvíos el {pt.leidoAt.slice(8, 10)}/{pt.leidoAt.slice(5, 7)} a las {pt.leidoAt.slice(11)}.</span>
    </p>
  )
}

/** 04-12 (el dueño: «que la info sea como la vemos allá»): las dos listas del portal (Cargos por envíos y Cargos
 *  especiales) con lo nuestro al lado y las guías nuestras que ML no cobró. Las descargas van aparte (Descargas). */
function CargosPortal({ pt }: { pt: PortalCargos }) {
  const [abierta, setAbierta] = useState(false)
  const [vista, setVista] = useState<'charge' | 'overweight' | 'nocobradas'>('charge')
  const [soloDistintas, setSoloDistintas] = useState(false)
  const car = pt.filas.filter(f => f.tipo === 'charge')
  const esp = pt.filas.filter(f => f.tipo === 'overweight')
  const distintas = car.filter(f => f.estado !== 'igual')
  const lista = vista === 'charge' ? (soloDistintas ? distintas : car) : esp
  const pesta = (k: typeof vista, t: string) => (
    <button type="button" onClick={() => setVista(k)} aria-pressed={vista === k}
      className={`border-b-2 px-2 py-1.5 text-xs ${vista === k ? 'border-info-solido font-medium text-info-texto' : 'border-transparent text-texto-tenue hover:text-texto'}`}>{t}</button>
  )
  return (
    <div className="mt-3 border-t border-linea-suave pt-2">
      <button type="button" onClick={() => setAbierta(a => !a)} aria-expanded={abierta} className="text-xs font-medium text-info-texto hover:text-info-texto-fuerte">
        {abierta ? 'Ocultar los cargos de MercadoEnvíos' : `Ver los cargos de MercadoEnvíos (${n(car.length)}${esp.length ? ` + ${n(esp.length)} especiales` : ''})`}
      </button>
      {abierta && (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-end gap-x-1 border-b border-linea">
            {pesta('charge', `Cargos por envíos (${n(car.length)})`)}
            {pesta('overweight', `Cargos especiales (${n(esp.length)})`)}
            {pesta('nocobradas', `Que ML no cobró (${n(pt.noCobradas.length)})`)}
          </div>
          {vista === 'charge' && distintas.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-texto-suave">
              <input type="checkbox" checked={soloDistintas} onChange={e => setSoloDistintas(e.target.checked)} />
              Solo las que no coinciden ({n(distintas.length)})
            </label>
          )}
          {vista === 'nocobradas' ? (
            pt.noCobradas.length === 0 ? <p className="text-xs text-texto-tenue">MercadoEnvíos cobró todas tus guías de este mes.</p> : (
              <>
                <p className="text-[11px] text-texto-tenue">Guías tuyas del mes (Despachos o Pagos ME) que no están en los cargos de MercadoEnvíos: suelen ser «cobro a destino» de días que Pagos ME no leyó, ventas de otra cuenta o guías anuladas.</p>
                <div className="max-h-96 overflow-auto rounded-lg border border-linea">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-suave text-texto-tenue"><tr>
                      <th className="p-2 text-left font-normal">Día</th><th className="p-2 text-left font-normal">Guía</th><th className="p-2 text-left font-normal">Productos</th><th className="p-2 text-right font-normal">Según la tabla</th>
                    </tr></thead>
                    <tbody>{pt.noCobradas.map(g => (
                      <tr key={g.guia} className="border-t border-linea-suave align-top">
                        <td className="whitespace-nowrap p-2">{ddmm(g.fecha)}</td>
                        <td className="whitespace-nowrap p-2">{g.guia}<span className="block text-texto-apagado">{g.venta}</span></td>
                        <td className="p-2 text-texto-suave">{g.productos ?? '—'}</td>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{usd(g.usd, 2)}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
              </>
            )
          ) : lista.length === 0 ? <p className="text-xs text-texto-tenue">{vista === 'overweight' ? 'Sin cargos especiales este mes.' : 'Sin cargos.'}</p> : (
            <div className="max-h-96 overflow-auto rounded-lg border border-linea">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-suave text-texto-tenue">
                  {vista === 'charge' ? (
                    <tr><th className="p-2 text-left font-normal">Fecha</th><th className="p-2 text-left font-normal">Orden · producto</th><th className="p-2 text-left font-normal">Tracking</th>
                      <th className="p-2 text-right font-normal">Peso real</th><th className="p-2 text-right font-normal">Monto</th><th className="p-2 text-left font-normal">Aquí</th></tr>
                  ) : (
                    <tr><th className="p-2 text-left font-normal">Fecha</th><th className="p-2 text-left font-normal">Orden · producto</th><th className="p-2 text-left font-normal">Tracking</th>
                      <th className="p-2 text-right font-normal">Peso de orden</th><th className="p-2 text-right font-normal">Peso final</th><th className="p-2 text-right font-normal">Sobrepeso</th></tr>
                  )}
                </thead>
                <tbody>
                  {lista.map((f, i) => (
                    <tr key={`${f.guia}-${i}`} className="border-t border-linea-suave align-top">
                      <td className="whitespace-nowrap p-2">{f.fecha ? ddmm(f.fecha) : '—'}</td>
                      <td className="p-2"><span className="block text-texto-apagado">{f.orden}</span><span className="text-texto-medio">{f.titulo ?? '—'}</span></td>
                      <td className="whitespace-nowrap p-2">{f.guia}<span className="block text-texto-apagado">{f.carrier}</span></td>
                      {vista === 'charge' ? (<>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{kgTxt(f.pesoFinal)}{f.estado === 'peso' && <span className="block text-atencion-texto">aquí {kgTxt(f.nuestroPeso)}</span>}</td>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{f.monto != null ? usd(f.monto, 2) : '—'}{(f.estado === 'peso' || f.estado === 'monto') && f.nuestroUsd != null && <span className="block text-atencion-texto">aquí {usd(f.nuestroUsd, 2)}</span>}</td>
                        <td className="whitespace-nowrap p-2"><span className={`rounded px-1.5 py-0.5 text-[10px] ${ESTADO_CLS[f.estado]}`}>{ESTADO_TXT[f.estado]}</span></td>
                      </>) : (<>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{kgTxt(f.pesoOrden)}</td>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums">{kgTxt(f.pesoFinal)}</td>
                        <td className="whitespace-nowrap p-2 text-right tabular-nums font-medium">{f.monto != null ? usd(f.monto, 2) : '—'}</td>
                      </>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {vista === 'charge' && <p className="text-[11px] text-texto-tenue">«Aquí» = lo que dicen tus guías de Despachos o Pagos ME con la tabla de MercadoEnvíos. «Otro peso»: revisa el peso de esa publicación en el portal o el del producto en Inventario. «No está aquí»: ML la cobró y no está en Despachos ni en Pagos ME.</p>}
          {vista === 'overweight' && <p className="text-[11px] text-texto-tenue">Sobrepeso: el paquete pesó más de lo declarado en la publicación. Corrige el peso en el portal de MercadoEnvíos para que no se repita.</p>}
        </div>
      )}
    </div>
  )
}

/** 04-12 (el dueño: «descargar el reporte de MercadoEnvíos y el nuestro por separado, un botón sencillo»). Excel. */
function Descargas({ c, mes, conciliacion }: { c: EnviosCuenta; mes: string; conciliacion?: Conciliacion | null }) {
  const [bajando, setBajando] = useState<'me' | 'nuestro' | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const pt = c.portal
  const nombre = (t: string) => `${t}-${c.cuenta.replace(/[^A-Za-z0-9_-]+/g, '_')}-${mes}.xlsx`
  const bajar = async (cual: 'me' | 'nuestro') => {
    setBajando(cual); setMsg(null)
    try {
      const XLSX = await import('xlsx')
      const libro = XLSX.utils.book_new()
      const hoja = (filas: Record<string, unknown>[], titulo: string, vacio: string) =>
        XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas.length ? filas : [{ [titulo]: vacio }]), titulo)
      if (cual === 'me' && pt) {
        hoja([{ Cuenta: c.cuenta, Mes: nombreMes(mes), 'Envíos confirmados': pt.envios, 'Cargos por envíos': pt.cargos, 'Cargos especiales': pt.especiales, 'Total por pagar': pt.total }], 'Resumen', '')
        hoja(pt.filas.filter(f => f.tipo === 'charge').map(f => ({
          Fecha: f.fecha, 'ID de orden': f.orden, Producto: f.titulo, Tracking: f.guia, 'Empresa de envío': f.carrier,
          'Tipo de cargo': 'Cobro Envío', 'Peso real (kg)': f.pesoFinal, 'Monto ($)': f.monto,
        })), 'Cargos por envíos', 'Sin cargos')
        hoja(pt.filas.filter(f => f.tipo === 'overweight').map(f => ({
          Fecha: f.fecha, Orden: f.orden, Producto: f.titulo, Tracking: f.guia, 'Empresa de envío': f.carrier,
          'Tipo de cargo': 'Sobrepeso', 'Peso de orden (kg)': f.pesoOrden, 'Peso final (kg)': f.pesoFinal, 'Sobrepeso ($)': f.monto,
        })), 'Cargos especiales', 'Sin cargos especiales')
        XLSX.writeFile(libro, nombre('mercadoenvios'))
      } else {
        const cobradas = pt ? new Set(pt.filas.map(f => f.guia)) : null
        hoja(c.guias.map(g => ({
          Día: g.dia, Guía: g.guia, Venta: g.venta, 'Empresa de envío': g.carrier, Productos: g.productos,
          'Peso (kg)': g.peso, Rango: g.rango, 'Costo según la tabla ($)': g.usd, Estimada: g.estimado ? 'Sí (sin peso, promedio)' : '',
          Origen: g.soloPagos ? 'Pagos ME (no está en Despachos)' : 'Despachos',
          ...(cobradas ? { 'La cobró MercadoEnvíos': cobradas.has(g.guia) ? 'Sí' : 'No' } : {}),
        })), 'Guías', 'Sin guías')
        XLSX.writeFile(libro, nombre('cobros-envios'))
      }
    } catch (e) { console.error('[cobros envíos] excel', e); setMsg('No se pudo armar el Excel. Intenta de nuevo.') }
    finally { setBajando(null) }
  }
  const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-linea-control bg-tarjeta px-3 py-1.5 text-xs font-medium text-texto-medio hover:bg-suave disabled:opacity-60'
  const icono = <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M10.75 2.75a.75.75 0 00-1.5 0v8.69L6.28 8.47a.75.75 0 00-1.06 1.06l4.25 4.25a.75.75 0 001.06 0l4.25-4.25a.75.75 0 10-1.06-1.06l-2.97 2.97V2.75z" /><path d="M3.5 12.75a.75.75 0 00-1.5 0v2.5A2.75 2.75 0 004.75 18h10.5A2.75 2.75 0 0018 15.25v-2.5a.75.75 0 00-1.5 0v2.5c0 .69-.56 1.25-1.25 1.25H4.75c-.69 0-1.25-.56-1.25-1.25v-2.5z" /></svg>
  if (!pt && !c.guias.length) return null
  return (
    <div className="mt-2">
      <div className="flex flex-wrap gap-2">
        {pt && <button type="button" onClick={() => bajar('me')} disabled={!!bajando} className={btn}>{icono}{bajando === 'me' ? 'Armando…' : 'Reporte de MercadoEnvíos'}</button>}
        {c.guias.length > 0 && <button type="button" onClick={() => bajar('nuestro')} disabled={!!bajando} className={btn}>{icono}{bajando === 'nuestro' ? 'Armando…' : 'Nuestro reporte'}</button>}
        {conciliacion && <button type="button" onClick={() => excelConciliacion(c, conciliacion, mes).catch(e => { console.error('[conciliación] excel', e); setMsg('No se pudo armar el Excel. Intenta de nuevo.') })} disabled={!!bajando} className={btn}>{icono}Conciliación para el contador</button>}
      </div>
      {msg && <p className="mt-1 text-xs text-problema-texto-suave">{msg}</p>}
    </div>
  )
}

/** 04-12 (el dueño: «agregar en notas cuando hay excesos»). Los demás «Cargo especial» del período: la API de ML no dice
 *  qué son ni de qué guía (suelen ser excesos de peso); van aparte y no entran en la diferencia. */
function OtrosCargos({ c, mes }: { c: EnviosCuenta; mes: string }) {
  return (
    <div className="mt-3 border-t border-linea-suave pt-2">
      <div className="text-xs font-semibold text-atencion-texto-medio">Otros cargos especiales de {MESES[Number(mes.slice(5, 7)) - 1]}</div>
      <ul className="mt-0.5 text-xs text-texto-suave">
        {c.otros.map((x, i) => <li key={i}>{ddmm(x.fecha)} · {bsTxt(x.bs)}{x.usd != null && ` (≈ ${usd(x.usd, 2)})`}</li>)}
      </ul>
      <p className="mt-0.5 text-[11px] text-texto-tenue">No son de la tabla de envíos (suelen ser excesos de peso) y no entran en la diferencia. El detalle de cada uno está en MercadoEnvíos.</p>
    </div>
  )
}

const RANGO_COL = { c1: '3–50', c2: '51–150', c3: '+150' } as const

/** 04-12 (el dueño: «la tabla con la que hacemos los cálculos, a manera informativa»). Cerrada; resalta la columna que le
 *  toca a la cuenta por sus envíos del mes. Es la de Ajustes (si la empresa la cambió) o la publicada por ML. */
function TablaEnvios({ tabla, columna, cuenta, mes, editar, onGuardada }: { tabla: TramoCosto[]; columna: 'c1' | 'c2' | 'c3' | null; cuenta: string; mes: string; editar: boolean; onGuardada: () => void }) {
  const [abierta, setAbierta] = useState(false)
  const [editando, setEditando] = useState(false)
  const kg = (v: number) => v.toLocaleString('de-DE', { maximumFractionDigits: 1 })
  const cel = (k: 'c1' | 'c2' | 'c3') => `px-1.5 py-1 text-right tabular-nums ${k === columna ? 'bg-info-fondo font-medium text-info-texto-medio' : ''}`
  return (
    <div className="mt-3 border-t border-linea-suave pt-2">
      <button type="button" onClick={() => setAbierta(a => !a)} aria-expanded={abierta}
        className="flex items-center gap-1 text-xs font-medium text-texto-medio hover:text-texto-fuerte">
        <svg className={`h-3.5 w-3.5 transition-transform ${abierta ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" /></svg>
        {abierta ? 'Ocultar la tabla' : 'Ver la tabla con la que se calcula'}
      </button>
      {abierta && (
        <div className="mt-2">
          <table className="w-full table-fixed text-[11px]">
            <thead><tr className="text-texto-tenue">
              <th className="w-[34%] py-1 text-left font-normal">Peso</th>
              {(['c1', 'c2', 'c3'] as const).map(k => <th key={k} className={`${cel(k)} font-normal`}>{RANGO_COL[k]}</th>)}
            </tr></thead>
            <tbody className="divide-y divide-linea-suave text-texto-medio">
              {tabla.map((t, i) => (
                <tr key={t.maxKg}>
                  <td className="py-1">{i === 0 ? `hasta ${kg(t.maxKg)} kg` : `${kg(tabla[i - 1].maxKg)}–${kg(t.maxKg)} kg`}</td>
                  {(['c1', 'c2', 'c3'] as const).map(k => <td key={k} className={cel(k)}>{usd(t[k], 2)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[11px] text-texto-tenue">
            {columna ? `Resaltada: la columna de ${cuenta} en ${MESES[Number(mes.slice(5, 7)) - 1]} (${RANGO_COL[columna]} envíos). ` : 'Con menos de 3 envíos en el mes la tabla de ML no indica costo. '}
            Precios en dólares por guía; MercadoLibre pasa el total del mes a bolívares con la tasa BCV del día en que factura.
          </p>
          {editar && !editando && <button type="button" onClick={() => setEditando(true)} className="mt-1.5 text-xs font-medium text-info-texto underline">Editar la tabla</button>}
          {editando && <EditarTabla tabla={tabla} onCerrar={() => setEditando(false)} onGuardada={() => { setEditando(false); onGuardada() }} />}
        </div>
      )}
    </div>
  )
}

/** 04-12 (el dueño: «llévalo a Reportes y sácalo de Finanzas»): la lista de guías de la cuenta que tenía Finanzas → Costos ML,
 *  con de dónde salió cada una (Pagos ME si no pasó por Despachos) y su peso. */
function GuiasCuenta({ c }: { c: EnviosCuenta }) {
  const [abierta, setAbierta] = useState(false)
  const [soloRevisar, setSoloRevisar] = useState(false)
  const lista = soloRevisar ? c.guias.filter(g => g.sinPeso || g.soloPagos) : c.guias
  const revisar = c.guias.filter(g => g.sinPeso || g.soloPagos).length
  return (
    <div className="mt-3 border-t border-linea-suave pt-2">
      <button type="button" onClick={() => setAbierta(a => !a)} aria-expanded={abierta} className="text-xs font-medium text-info-texto hover:text-info-texto-fuerte">
        {abierta ? 'Ocultar las guías' : `Ver las ${n(c.guias.length)} guías`}
      </button>
      {abierta && (
        <div className="mt-2 space-y-1.5">
          {revisar > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-texto-suave">
              <input type="checkbox" checked={soloRevisar} onChange={e => setSoloRevisar(e.target.checked)} />
              Solo las que conviene revisar ({n(revisar)}: sin peso o fuera de Despachos)
            </label>
          )}
          <div className="max-h-96 overflow-auto rounded-lg border border-linea">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-suave text-texto-tenue">
                <tr><th className="p-2 text-left font-normal">Día</th><th className="p-2 text-left font-normal">Guía</th><th className="p-2 text-left font-normal">Productos</th><th className="p-2 text-right font-normal">Peso</th><th className="p-2 text-right font-normal">Costo</th></tr>
              </thead>
              <tbody>
                {lista.map(g => (
                  <tr key={g.guia} className="border-t border-linea-suave align-top">
                    <td className="whitespace-nowrap p-2">{ddmm(g.dia)}</td>
                    <td className="whitespace-nowrap p-2">{g.guia}
                      <span className="block text-texto-apagado">{[g.carrier, g.venta].filter(Boolean).join(' · ')}</span>
                      {g.soloPagos && <span className="mt-0.5 inline-block rounded bg-info-fondo px-1 text-[10px] text-info-texto-medio">Pagos ME · no está en Despachos</span>}
                    </td>
                    <td className="p-2 text-texto-suave">{g.productos ?? '—'}</td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums">{g.peso != null ? `${g.peso.toLocaleString('de-DE', { maximumFractionDigits: 3 })} kg` : <span className="text-atencion-texto">sin peso</span>}</td>
                    <td className="whitespace-nowrap p-2 text-right tabular-nums">{usd(g.usd, 2)}{g.estimado && <span className="text-texto-apagado" title="Estimada con el promedio"> ~</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {c.sinPeso > 0 && <p className="text-[11px] text-texto-tenue">«~» = sin peso, estimada con el promedio. El peso sale del producto de la venta o, si no tiene, del de la publicación en MercadoEnvíos. <a href="/productos/mercadoenvios" className="underline">Cargar pesos</a></p>}
        </div>
      )}
    </div>
  )
}

/** Editor de la tabla de MercadoEnvíos (antes en Finanzas → Costos ML). Cámbiala solo si ML publica una nueva. */
function EditarTabla({ tabla, onCerrar, onGuardada }: { tabla: TramoCosto[]; onCerrar: () => void; onGuardada: () => void }) {
  const [filas, setFilas] = useState(tabla.map(t => ({ maxKg: String(t.maxKg), c1: String(t.c1), c2: String(t.c2), c3: String(t.c3) })))
  const [msg, setMsg] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const num = (v: string) => Number(v.replace(',', '.'))
  const guardar = async () => {
    const t = filas.filter(f => f.maxKg.trim()).map(f => ({ maxKg: num(f.maxKg), c1: num(f.c1), c2: num(f.c2), c3: num(f.c3) }))
    if (!t.length || t.some(x => [x.maxKg, x.c1, x.c2, x.c3].some(v => !Number.isFinite(v) || v < 0) || x.maxKg <= 0)) { setMsg('Revisa los números: cada fila necesita peso y los 3 precios.'); return }
    setGuardando(true); setMsg(null)
    try {
      const r = await fetch('/api/negocio/tabla-envios', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tabla: t }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) { console.error('[cobros envíos] guardar tabla', j); setMsg(j.error ?? 'No se pudo guardar la tabla'); return }
      onGuardada()
    } catch (e) { console.error('[cobros envíos] guardar tabla', e); setMsg('No se pudo guardar la tabla: revisa tu conexión') }
    finally { setGuardando(false) }
  }
  const campo = (i: number, k: 'maxKg' | 'c1' | 'c2' | 'c3') => (
    <input value={filas[i][k]} inputMode="decimal" aria-label={k === 'maxKg' ? 'Hasta kg' : `Precio ${RANGO_COL[k]}`}
      onChange={e => setFilas(fs => fs.map((f, j) => j === i ? { ...f, [k]: e.target.value } : f))}
      className="w-full rounded border border-linea-control px-1.5 py-1 text-right text-xs" />
  )
  return (
    <div className="mt-2 rounded-lg border border-linea bg-suave p-2.5">
      <p className="text-[11px] text-texto-tenue">Cada fila es «hasta X kg», con el precio en dólares por guía. Cámbiala solo si MercadoLibre publica una nueva: recalcula todos los meses.</p>
      <table className="mt-1.5 w-full table-fixed text-[11px]">
        <thead className="text-texto-tenue"><tr><th className="p-0.5 text-left font-normal">Hasta kg</th><th className="p-0.5 font-normal">3–50</th><th className="p-0.5 font-normal">51–150</th><th className="p-0.5 font-normal">+150</th><th className="w-6" /></tr></thead>
        <tbody>
          {filas.map((_, i) => (
            <tr key={i}><td className="p-0.5">{campo(i, 'maxKg')}</td><td className="p-0.5">{campo(i, 'c1')}</td><td className="p-0.5">{campo(i, 'c2')}</td><td className="p-0.5">{campo(i, 'c3')}</td>
              <td className="p-0.5 text-center"><button type="button" aria-label="Quitar fila" onClick={() => setFilas(fs => fs.filter((_, j) => j !== i))} className="text-texto-apagado hover:text-problema-texto-suave">✕</button></td></tr>
          ))}
        </tbody>
      </table>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setFilas(fs => [...fs, { maxKg: '', c1: '', c2: '', c3: '' }])} className="text-xs text-info-texto">+ Agregar fila</button>
        <span className="flex-1" />
        <button type="button" onClick={onCerrar} disabled={guardando} className="rounded-lg border border-linea-control bg-tarjeta px-3 py-1.5 text-xs">Cancelar</button>
        <button type="button" onClick={guardar} disabled={guardando} className="rounded-lg bg-principal px-3 py-1.5 text-xs font-medium text-sobre-principal disabled:opacity-60">{guardando ? 'Guardando…' : 'Guardar tabla'}</button>
      </div>
      {msg && <p className="mt-1.5 text-xs text-problema-texto-suave">{msg}</p>}
    </div>
  )
}

/** 04-12 (el dueño: «aclarar que con todas las ventas del mes calendario… que no sea frustrante»). La cuenta no tiene
 *  en Pagos ME las ventas de todo el mes: sin cifras (saldrían cortas y parecería que ML cobra de más), con qué hacer.
 *  Si le faltan solo algunos días, puede ver las cifras igual (con el aviso de los días que faltan). */
function SinCobertura({ c, d, onVer }: { c: EnviosCuenta; d: DatosEnvios; onVer: () => void }) {
  const [y, m] = d.mes.split('-').map(Number)
  const ultimo = new Date(y, m, 0).getDate()
  const ir = (href: string, t: string) => <a href={href} className="font-medium text-info-texto underline">{t}</a>
  return (
    <div className="rounded-xl border border-info-linea bg-info-fondo/60 p-4 shadow-sm">
      <div className="text-sm font-semibold text-texto">{c.cuenta}</div>
      {c.cobertura === 'sin_pagos' ? (
        <p className="mt-1.5 text-sm text-texto-medio">
          Para comparar lo que te cobra MercadoEnvíos hacen falta <b className="font-medium">todas tus ventas del mes</b> (del 1 al {ultimo} de {MESES[m - 1]}): trae tus pagos con {ir('/pagos-me', 'Pagos ME')} y sube tus guías en {ir('/despachos', 'Despachos')}. Con eso aquí ves, guía por guía, si te cobró lo justo.
        </p>
      ) : (
        <>
          <p className="mt-1.5 text-sm text-texto-medio">
            {c.empezoEnElMes && c.faltan[0]?.startsWith('01/') ? <>
              Empezaste a usar {ir('/pagos-me', 'Pagos ME')} a mitad de {MESES[m - 1]}: las ventas de antes ({c.faltan.join(', ')}) ya no se pueden traer, porque el portal de MercadoEnvíos guarda solo los últimos 7 días. {MESES[m - 1]} no se puede comparar completo; {d.enCurso ? 'el mes que viene' : MESES[Number(mesSiguiente(d.mes).slice(5, 7)) - 1]} sí, si traes tus pagos al menos una vez por semana.
            </> : <>
            A {MESES[m - 1]} le faltan días en {ir('/pagos-me', 'Pagos ME')} ({c.faltan.join(', ')}), así que la comparación saldría incompleta. Pagos ME guarda las ventas de los últimos 7 días: si traes tus pagos al menos una vez por semana, {d.enCurso ? 'el mes sale' : `${MESES[Number(mesSiguiente(d.mes).slice(5, 7)) - 1]} sale`} completo.
            </>}
          </p>
          <button type="button" onClick={onVer} className="mt-2 text-xs font-medium text-info-texto underline">Ver lo que hay igual</button>
        </>
      )}
    </div>
  )
}

/** 04-12 (el dueño: «una nota para que todos sepan cómo cobra ML»). 04-12 noche, con los Cargos del portal (SolucionesMC,
 *  octubre 2026): la factura = Cargos por envíos del portal × la tasa BCV del día en que factura (896,14 el 06-11), no la de
 *  cada venta (antes parecía cuadrar porque los dos errores se compensaban). */
function ComoCobraML() {
  // 05-12 (el dueño: «está bien estructurado?… se ve más extenso»): corta; lo técnico (tasa del día de la factura, estimado
  // mientras no factura) ya lo dicen la tarjeta y Ver detalle.
  const b = 'font-medium text-texto-medio'
  return (
    <div className="rounded-lg border border-linea bg-suave px-3 py-2.5 text-xs text-texto-suave">
      <div className="font-semibold text-texto-medio">Cómo cobra MercadoLibre los envíos</div>
      <ul className="mt-1 list-disc space-y-0.5 pl-4">
        <li><b className={b}>Cada guía según su peso</b>; más envíos en el mes, más barato cada uno. Cobro a destino no se cobra.</li>
        <li>Suma las guías del mes y te cobra el total <b className={b}>hacia el día 6 del mes siguiente</b>, en bolívares a la tasa BCV de ese día.</li>
        <li>El sobrepeso viene aparte, en otra línea.</li>
      </ul>
      <p className="mt-1.5"><b className={b}>Aquí</b> se calcula igual, guía por guía en dólares, con las guías de Despachos y Pagos ME. Para que cuadre hacen falta todas las ventas del mes.</p>
    </div>
  )
}

/** 05-12 (el dueño: «ese mensaje se desactualiza»): sin los cargos del portal de un mes ya cerrado, dice lo que pasa HOY:
 *  antes del día 6 del mes siguiente, cuándo llegan; después, que ya debieron llegar y el botón para traerlos. */
function CargosPendientes({ mes, onListo }: { mes: string; onListo: () => void }) {
  const sig = mesSiguiente(mes)
  const hoy = currentDate(COUNTRY_TZ.VE)
  const nom = MESES[Number(mes.slice(5, 7)) - 1], nomSig = MESES[Number(sig.slice(5, 7)) - 1]
  return hoy < `${sig}-06`
    ? <p className="mt-2 text-xs text-texto-suave">⏳ MercadoEnvíos publica los cargos de {nom} hacia el 6 de {nomSig}: ese día aparecen aquí guía por guía.</p>
    : <div className="mt-2 text-xs text-texto-suave">MercadoEnvíos ya debió publicar los cargos de {nom}. Tráelos ahora: <TraerAhora onListo={onListo} /></div>
}

// ── Ventas en ML (03-12, el dueño: «un desglose general de ventas», sobre todo para el Básico) ─────────────────────────
interface DatosVentas {
  desde: string; hasta: string; antesDesde: string; antesHasta: string; pagina: number; porPagina: number; paginas: number
  resumen: { ventas: number; unidades: number; monto: number; usd: number | null; moneda: string | null; antesVentas: number; antesUsd: number | null; antesMonto: number }
  cuentas: { cuenta: string; ventas: number; unidades: number; monto: number; usd: number | null }[]
  ventas: VentaML[]
}
type Rango = 'mes' | 'pasado' | '7' | '30' | 'otro'
const RANGOS: { v: Rango; t: string }[] = [{ v: 'mes', t: 'Este mes' }, { v: 'pasado', t: 'Mes pasado' }, { v: '7', t: '7 días' }, { v: '30', t: '30 días' }, { v: 'otro', t: 'Elegir fechas' }]
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function fechasDe(r: Rango): [string, string] {
  const hoy = new Date()
  if (r === 'pasado') return [iso(new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1)), iso(new Date(hoy.getFullYear(), hoy.getMonth(), 0))]
  if (r === '7' || r === '30') { const d = new Date(hoy); d.setDate(d.getDate() - Number(r) + 1); return [iso(d), iso(hoy)] }
  return [iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), iso(hoy)]
}
const diaCorto = (f: string) => { const [y, m, d] = f.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' }).replace('.', '') }
const hora = (f: string) => f.slice(11, 16)
function Cambio({ ahora, antes }: { ahora: number | null; antes: number | null }) {
  if (ahora == null || !antes) return <span className="text-texto-apagado">antes {antes == null ? '—' : '0'}</span>
  const c = Math.round((ahora - antes) / antes * 100)
  if (!c) return <span className="text-texto-tenue">igual que antes</span>
  return <span className={c > 0 ? 'text-bien-texto-suave' : 'text-problema-texto-suave'}>{c > 0 ? '▲' : '▼'} {Math.abs(c)}%</span>
}
function Tarjeta({ t, v, sub, delta }: { t: string; v: string; sub?: string; delta?: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-linea bg-tarjeta p-3 shadow-sm sm:p-4">
      <div className="text-xs text-texto-tenue">{t}</div>
      <div className="num mt-0.5 truncate text-lg font-semibold text-texto-fuerte sm:text-xl">{v}</div>
      {(sub || delta) && <div className="num mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-texto-tenue">{delta}{sub && <span>{sub}</span>}</div>}
    </div>
  )
}

export function VentasML({ inicial }: { inicial?: { desde: string; hasta: string } }) {
  const [rango, setRango] = useState<Rango>(inicial ? 'otro' : 'mes')
  const [fechas, setFechas] = useState<[string, string]>(inicial ? [inicial.desde, inicial.hasta] : fechasDe('mes'))
  const [borrador, setBorrador] = useState<[string, string]>(fechas)
  const [cuenta, setCuenta] = useState('')
  const [pagina, setPagina] = useState(1)
  const [d, setD] = useState<DatosVentas | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setCargando(true); setError(null)
    const qs = new URLSearchParams({ ventas: '1', desde: fechas[0], hasta: fechas[1], pagina: String(pagina), ...(cuenta ? { cuenta } : {}) })
    pedir<DatosVentas>(`/api/negocio?${qs}`).then(j => { if (vivo) setD(j) })
      .catch(e => { console.error('[reportes fase 1] ventas', e); if (vivo) setError(`No se pudieron cargar las ventas: ${e.message}`) })
      .finally(() => { if (vivo) setCargando(false) })
    return () => { vivo = false }
  }, [fechas, pagina, cuenta])

  const elegir = (r: Rango) => { setRango(r); if (r !== 'otro') { const f = fechasDe(r); setFechas(f); setBorrador(f); setPagina(1) } }
  const aplicar = () => {
    if (!borrador[0] || !borrador[1] || borrador[0] > borrador[1]) { setError('La fecha «Desde» tiene que ser anterior a «Hasta».'); return }
    setFechas(borrador); setPagina(1)
  }
  const r = d?.resumen
  const ve = r?.moneda === 'VES' || (r?.usd != null)
  const fmtMonto = (monto: number, usdV: number | null) => ve ? (usdV != null ? usd(usdV) : '—') : `$ ${n(Math.round(monto))}`
  const contra = d ? `contra ${diaCorto(d.antesDesde)} – ${diaCorto(d.antesHasta)}` : ''

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-xl border border-linea bg-tarjeta p-3 shadow-sm">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          {RANGOS.map(x => (
            <button key={x.v} type="button" onClick={() => elegir(x.v)} aria-pressed={rango === x.v} className={`${chipCls(rango === x.v)} shrink-0 whitespace-nowrap`}>{x.t}</button>
          ))}
        </div>
        {rango === 'otro' && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="block"><span className="block text-xs text-texto-tenue">Desde</span>
              <DateField value={borrador[0]} onChange={v => setBorrador([v, borrador[1]])} className="mt-1 w-36 rounded-lg border border-linea-control px-2 py-1.5 text-sm" /></label>
            <label className="block"><span className="block text-xs text-texto-tenue">Hasta</span>
              <DateField value={borrador[1]} onChange={v => setBorrador([borrador[0], v])} className="mt-1 w-36 rounded-lg border border-linea-control px-2 py-1.5 text-sm" /></label>
            <button type="button" onClick={aplicar} className="btn-primary text-sm">Ver</button>
          </div>
        )}
        {d && d.cuentas.length > 1 && (
          <label className="flex items-center gap-2 text-sm"><span className="text-xs text-texto-tenue">Cuenta</span>
            <select value={cuenta} onChange={e => { setCuenta(e.target.value); setPagina(1) }} className="rounded-lg border border-linea-control px-2 py-1.5 text-sm">
              <option value="">Todas</option>
              {d.cuentas.map(c => <option key={c.cuenta} value={c.cuenta}>{c.cuenta}</option>)}
            </select></label>
        )}
      </div>

      {error && <Aviso>{error}</Aviso>}
      {!d ? (!error && <Cargando filas={6} />) : <>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Tarjeta t="Ventas" v={n(r!.ventas)} delta={<Cambio ahora={r!.ventas} antes={r!.antesVentas} />} />
          <Tarjeta t="Unidades" v={n(r!.unidades)} />
          <Tarjeta t={ve ? 'Monto ($ BCV)' : 'Monto'} v={fmtMonto(r!.monto, r!.usd)}
            delta={ve ? <Cambio ahora={r!.usd} antes={r!.antesUsd} /> : <Cambio ahora={r!.monto} antes={r!.antesMonto} />}
            sub={ve && r!.monto ? `Bs ${n(Math.round(r!.monto))}` : undefined} />
        </div>
        <p className="text-xs text-texto-tenue">Ventas de MercadoLibre no canceladas, {contra}.{ve ? ' Los $ salen con el BCV del día de cada venta, como en el Inicio.' : ''}</p>

        {d.cuentas.length > 1 && !cuenta && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {d.cuentas.map(c => (
              <button key={c.cuenta} type="button" onClick={() => { setCuenta(c.cuenta); setPagina(1) }}
                className="flex items-center justify-between gap-3 rounded-xl border border-linea bg-tarjeta px-4 py-2.5 text-left shadow-sm transition-colors hover:bg-suave">
                <span className="min-w-0"><span className="block truncate text-xs font-medium text-texto-tenue">{c.cuenta}</span>
                  <span className="num text-sm font-semibold text-texto-fuerte">{n(c.ventas)} {c.ventas === 1 ? 'venta' : 'ventas'} · {n(c.unidades)} u.</span></span>
                <span className="num shrink-0 text-sm text-texto-medio">{fmtMonto(c.monto, c.usd)}</span>
              </button>
            ))}
          </div>
        )}

        <TopsML desde={fechas[0]} hasta={fechas[1]} cuenta={cuenta} ve={ve} />

        <h2 className="pt-1 text-sm font-semibold text-texto-fuerte">Todas las ventas</h2>
        <div className={`overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm transition-opacity ${cargando ? 'opacity-60' : ''}`}>
          {!d.ventas.length ? (
            <div className="px-4 py-10 text-center text-sm text-texto-suave">No hay ventas de MercadoLibre en estas fechas.</div>
          ) : <>
            {/* Celular: tarjetas */}
            <ul className="divide-y divide-linea-suave sm:hidden">
              {d.ventas.map(v => (
                <li key={v.id} className="px-3 py-2.5">
                  <div className="flex items-start gap-3">
                    <Miniatura src={v.foto} />
                    <p className="line-clamp-2 min-w-0 flex-1 text-sm text-texto-fuerte">{v.productos}</p>
                    <span className="num shrink-0 text-sm font-semibold text-texto-fuerte">{fmtMonto(v.monto, v.usd)}</span>
                  </div>
                  <p className="num mt-0.5 flex flex-wrap gap-x-2 text-[11px] text-texto-tenue">
                    <span>{diaCorto(v.fecha)} {hora(v.fecha)}</span><span>{v.cuenta}</span><span>{n(v.unidades)} u.</span>{v.comprador && <span className="truncate">{v.comprador}</span>}
                  </p>
                </li>
              ))}
            </ul>
            {/* Computadora: tabla */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-sm">
                <thead className="bg-suave text-left text-xs text-texto-tenue">
                  <tr><th className="px-4 py-2 font-medium">Fecha</th><th className="px-3 py-2 font-medium">Venta</th><th className="px-3 py-2 font-medium">Productos</th>
                    <th className="px-3 py-2 text-right font-medium">Unid.</th><th className="px-4 py-2 text-right font-medium">Monto</th></tr>
                </thead>
                <tbody className="divide-y divide-linea-suave">
                  {d.ventas.map(v => (
                    <tr key={v.id} className="align-top">
                      <td className="num whitespace-nowrap px-4 py-2 text-texto-medio">{diaCorto(v.fecha)} <span className="text-texto-apagado">{hora(v.fecha)}</span></td>
                      <td className="px-3 py-2"><span className="num block text-xs text-texto-medio">{v.numero}</span><span className="block text-[11px] text-texto-tenue">{v.cuenta}{v.comprador ? ` · ${v.comprador}` : ''}</span></td>
                      <td className="max-w-md px-3 py-2 text-texto-fuerte"><div className="flex items-start gap-2.5"><Miniatura src={v.foto} /><span className="line-clamp-2 min-w-0" title={v.productos}>{v.productos}</span></div></td>
                      <td className="num px-3 py-2 text-right text-texto-medio">{n(v.unidades)}</td>
                      <td className="num whitespace-nowrap px-4 py-2 text-right font-medium text-texto-fuerte">{fmtMonto(v.monto, v.usd)}
                        {v.usd != null && <span className="block text-[11px] font-normal text-texto-tenue">Bs {n(Math.round(v.monto))}</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>}
          <Pagination total={r!.ventas} page={d.pagina} pageSize={d.porPagina} onChange={p => { setPagina(p); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />
        </div>
      </>}
    </div>
  )
}

export default function ReportesFase1({ pais, inicial }: { pais: string; inicial?: { tab: string; desde?: string; hasta?: string } }) {
  const [guardada, setTab] = usePersistedTab<Tab>('tab:reportes-fase1', 'ventas')
  // 05-12: el enlace ?tab= abre cualquier pestaña (antes solo «ventas»; la Novedad de Cobros de envíos caía en Ventas).
  const pedida: Tab | null = inicial?.tab === 'ventas' || inicial?.tab === 'tendencias' || inicial?.tab === 'agotadas'
    || (inicial?.tab === 'envios' && pais === 'VE') ? inicial.tab : null
  const [usoPedida, setUsoPedida] = useState(!!pedida)
  const tab: Tab = usoPedida && pedida ? pedida : (guardada === 'envios' && pais !== 'VE') ? 'ventas' : guardada
  const items = [
    { value: 'ventas' as Tab, label: 'Ventas en ML' },
    { value: 'tendencias' as Tab, label: 'Tendencias' },
    { value: 'agotadas' as Tab, label: 'Agotadas que se vendían' },
    ...(pais === 'VE' ? [{ value: 'envios' as Tab, label: 'Cobros de envíos ME' }] : []),
  ]
  const fechasIniciales = inicial?.desde && inicial?.hasta && /^\d{4}-\d{2}-\d{2}$/.test(inicial.desde) && /^\d{4}-\d{2}-\d{2}$/.test(inicial.hasta)
    ? { desde: inicial.desde, hasta: inicial.hasta } : undefined
  return (
    <div className="space-y-4">
      <EncabezadoInfo title="Reportes" subtitle="Lo que sale solo de tu MercadoLibre."
        info={<><li><b className="font-medium text-texto">Ventas en ML</b>: todas tus ventas de MercadoLibre (sin las canceladas) en las fechas que elijas: el top de productos por unidades y por monto, por cuenta y una por una.</li>
          <li><b className="font-medium text-texto">Tendencias</b>: qué productos van subiendo, bajando, son nuevos o dejaron de venderse contra meses anteriores, con su stock de hoy: para saber qué comprar.</li>
          <li><b className="font-medium text-texto">Agotadas que se vendían</b>: publicaciones sin stock en ML que venían vendiendo y cuánto dejaste de vender (estimado).</li>
          {pais === 'VE' && <li><b className="font-medium text-texto">Cobros de envíos ME</b>: lo que MercadoEnvíos debía cobrarte por tus guías de cada mes (eliges año y mes) contra lo que te facturó.</li>}
          <li>Estás en el <b className="font-medium text-texto">Inventario Básico</b>: se llena solo desde MercadoLibre. Las ventas fuera de ML, las compras y el stock real llegan con el Modo Completo.</li></>} />
      <Tabs value={tab} onChange={t => { setUsoPedida(false); setTab(t) }} items={items} />
      {tab === 'ventas' ? <VentasML inicial={pedida === 'ventas' ? fechasIniciales : undefined} /> : tab === 'tendencias' ? <TendenciasML /> : tab === 'agotadas' ? <Agotadas /> : <CobrosEnvios />}
    </div>
  )
}

/** Foto de la publicación vendida (ml_catalogo); sin foto, un cuadro gris del mismo tamaño para no correr la lista. */
function Miniatura({ src }: { src: string | null }) {
  return src
    ? <img src={src} alt="" loading="lazy" className="h-10 w-10 shrink-0 rounded-md border border-linea bg-foto object-contain" />
    : <span className="h-10 w-10 shrink-0 rounded-md border border-linea bg-relleno" aria-hidden />
}
