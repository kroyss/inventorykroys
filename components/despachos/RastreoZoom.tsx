'use client'
// Despachos → Estado ZOOM (16-12, mig. 227) [VE]. Las guías ZOOM impresas de los últimos 30 días con lo que dice ZOOM.
// Al abrir la pantalla se consultan en ZOOM todas las que todavía pueden cambiar (POST /api/despachos/rastreo); no hay cron.
// 16-12 el dueño: sin «Trabados» ni «Sin retirar» ni avisos: el que quiera ve aquí el estado. Filtros por estado.
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/ui/Link'
import { EmptyState } from '@/components/ui'
import { EncabezadoInfo } from '@/components/ui/Info'
import { useVistoNuevo } from '@/components/ui/Nuevo'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { usePrimera } from '@/lib/primera'

type Grupo = 'espera' | 'transito' | 'oficina' | 'entregado' | 'devuelto' | 'problema' | 'no_existe'
interface Envio {
  id: number; venta: string | null; guia: string; destinatario: string | null; generated_at: string
  zoom_grupo: Grupo | null; zoom_estado: string | null; zoom_oficina: string | null
  zoom_movido_at: string | null; zoom_consultado_at: string | null; zoom_error: string | null
}
interface Conteo { todos: number; oficina: number; transito: number; espera: number
  entregado: number; devuelto: number; novedad: number; sin_consultar: number; con_error: number }
/** punto: devoluciones y novedades sin ignorar (el punto rojo/naranja del botón en Despachos; mig. 228). */
interface Datos { filtro: string; envios: Envio[]; conteo: Conteo; ultima_consulta: string | null; punto?: { devueltos: number; novedades: number } }
interface Evento { at: string; estado: string; oficina: string | null }
interface Detalle extends Omit<Envio, 'generated_at'> { eventos: Evento[]; link: string }

const FILTROS: { k: keyof Conteo; t: string }[] = [
  { k: 'todos', t: 'Todos' },
  { k: 'espera', t: 'Sin procesar' },
  { k: 'transito', t: 'En tránsito' },
  { k: 'oficina', t: 'En oficina' },
  { k: 'entregado', t: 'Entregados' },
  { k: 'devuelto', t: 'Devueltos' },
  { k: 'novedad', t: 'Con novedad' },
]

const CHIP: Record<Grupo, { t: string; c: string }> = {
  espera: { t: 'Sin procesar', c: 'bg-relleno text-texto-suave' },
  transito: { t: 'En tránsito', c: 'bg-info-fondo text-info-texto' },
  oficina: { t: 'En oficina', c: 'bg-especial-fondo text-especial-texto' },
  entregado: { t: 'Entregado', c: 'bg-marca-fondo text-marca-texto-medio' },
  devuelto: { t: 'Devuelto', c: 'bg-problema-fondo text-problema-texto' },
  problema: { t: 'Novedad', c: 'bg-atencion-fondo text-atencion-texto-medio' },
  no_existe: { t: 'No la encuentra', c: 'bg-problema-fondo text-problema-texto' },
}

const fechaHora = (s: string | null) => s ? new Date(s).toLocaleString('es-VE', {
  timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
}) : '—'
const hace = (s: string | null) => {
  if (!s) return ''
  const h = (Date.now() - new Date(s).getTime()) / 36e5
  if (h < 1) return 'hace menos de 1 h'
  if (h < 24) return `hace ${Math.floor(h)} h`
  const d = Math.floor(h / 24)
  return `hace ${d} día${d === 1 ? '' : 's'}`
}
const legible = (s: string | null) => {
  if (!s) return ''
  const t = s.toLowerCase().replace(/\btransito\b/g, 'tránsito').replace(/\benvio\b/g, 'envío').replace(/\bguia\b/g, 'guía')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
const linkZoom = (g: string) => `https://zoom.red/tracking-de-envios-personas/?nro-guia=${encodeURIComponent(g)}`

export default function RastreoZoom({ inicial, filtroInicial }: { inicial: Datos | null; filtroInicial: string }) {
  useVistoNuevo('zoom_despachos')
  const primera = usePrimera(inicial)
  const [filtro, setFiltro] = useState(filtroInicial)
  const [q, setQ] = useState('')
  const [data, setData] = useState<Datos | null>(inicial)
  const [error, setError] = useState<string | null>(null)
  const [abierto, setAbierto] = useState<number | null>(null)
  // Consulta a ZOOM al abrir: mientras dura se ve lo último guardado.
  const [consultando, setConsultando] = useState(true)
  const [avance, setAvance] = useState<{ hechas: number; total: number } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [ignorando, setIgnorando] = useState(false)
  const [ignorado, setIgnorado] = useState<string | null>(null)
  const confirm = useConfirm()
  const pedido = useRef(0)
  const actual = useRef({ filtro, q })
  useEffect(() => { actual.current = { filtro, q } }, [filtro, q])

  const cargar = useCallback(async (f: string, texto: string) => {
    const n = ++pedido.current
    try {
      const r = await fetch(`/api/despachos/rastreo?filtro=${f}&q=${encodeURIComponent(texto)}`)
      const b = await r.json().catch(() => ({}))
      if (n !== pedido.current) return
      if (!r.ok) { setError(b.error ?? 'No se pudo cargar el estado ZOOM'); return }
      setData(b); setError(null)
    } catch {
      if (n === pedido.current) setError('Sin conexión: no se pudo cargar el estado ZOOM')
    }
  }, [])

  // Por tandas (~60 guías cada una) hasta que no quede ninguna por consultar; el avance se ve arriba.
  useEffect(() => {
    let vivo = true
    void (async () => {
      let hechas = 0, total = 0
      try {
        for (let vuelta = 0; vuelta < 100 && vivo; vuelta++) {
          const r = await fetch('/api/despachos/rastreo', { method: 'POST' })
          const b = await r.json().catch(() => ({}))
          if (!vivo) return
          if (!r.ok) { setAviso(b.error ?? 'No se pudo consultar a ZOOM. Se muestra lo último guardado.'); break }
          hechas += b.consultadas ?? 0
          total = Math.max(total, hechas + (b.quedan ?? 0))
          if (total > 0) setAvance({ hechas, total })
          if (!b.quedan) break
          // Sin avance o todo falló: ZOOM no responde; las que fallaron las cuenta el aviso de abajo.
          if (!b.consultadas || b.errores === b.consultadas) {
            setAviso(`ZOOM no está respondiendo: quedaron ${b.quedan} guía${b.quedan === 1 ? '' : 's'} sin consultar. Vuelve a entrar más tarde.`)
            break
          }
          void cargar(actual.current.filtro, actual.current.q)   // ir mostrando lo nuevo
        }
      } catch {
        if (vivo) setAviso('Sin conexión: no se pudo consultar a ZOOM. Se muestra lo último guardado.')
      } finally {
        if (vivo) { setConsultando(false); void cargar(actual.current.filtro, actual.current.q) }
      }
    })()
    return () => { vivo = false }
  }, [cargar])

  useEffect(() => {
    if (primera() && filtro === filtroInicial && !q) return
    const t = setTimeout(() => { void cargar(filtro, q) }, q ? 300 : 0)
    return () => clearTimeout(t)
  }, [filtro, q]) // eslint-disable-line react-hooks/exhaustive-deps

  const elegir = (f: string) => {
    setFiltro(f); setAbierto(null)
    window.history.replaceState(null, '', f === 'todos' ? '/despachos/rastreo' : `/despachos/rastreo?filtro=${f}`)
  }

  // «Ignorar novedades y devoluciones» (mig. 228): quita el punto del botón hasta que aparezcan nuevas.
  const ignorar = async () => {
    const pt = data?.punto
    const que = pt && pt.devueltos > 0 && pt.novedades > 0 ? 'las devoluciones y novedades'
      : pt && pt.devueltos > 0 ? (pt.devueltos === 1 ? 'la devolución' : 'las devoluciones')
      : pt && pt.novedades === 1 ? 'la novedad' : 'las novedades'
    if (!await confirm({
      title: '¿Ignorar novedades y devoluciones?',
      message: `Se quitan los puntos de color (en el botón ZOOM de Despachos y aquí en los filtros) por ${que} de ahora. Vuelve a salir solo si aparece una novedad o devolución nueva. Las guías siguen viéndose aquí, en sus filtros.`,
      confirmText: 'Sí, ignorar', cancelText: 'Cancelar',
    })) return
    setIgnorando(true); setError(null); setIgnorado(null)
    try {
      const r = await fetch('/api/despachos/rastreo', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'ignorar' }) })
      const b = await r.json().catch(() => ({}))
      if (!r.ok) { setError(b.error ?? 'No se pudo ignorar'); return }
      setIgnorado('Listo: se quitaron los puntos de color.')
      void cargar(filtro, q)
    } catch {
      setError('Sin conexión: no se pudo ignorar')
    } finally {
      setIgnorando(false)
    }
  }

  const c = data?.conteo
  const p = data?.punto
  const hayPunto = !!p && (p.devueltos > 0 || p.novedades > 0)
  return (
    <div className="space-y-4">
      <EncabezadoInfo
        title="Estado ZOOM"
        info={<>
          <li>Aquí están las guías <b className="font-medium text-texto">ZOOM</b> que imprimiste en Despachos en los últimos 30 días, con lo que dice ZOOM.</li>
          <li>Cada vez que entras, el sistema consulta en ZOOM <b className="font-medium text-texto">al momento</b> todas las que todavía no se entregaron. Para volver a consultar una sola, ábrela y toca <b className="font-medium text-texto">Actualizar</b>.</li>
          <li><b className="font-medium text-texto">Sin procesar</b>: la guía existe, pero ZOOM todavía no recibió el paquete en origen; suele tardar unas horas. <b className="font-medium text-texto">Con novedad</b>: retraso, retenido u otra novedad que reporta ZOOM. <b className="font-medium text-texto">Devueltos</b>: van de vuelta o volvieron al remitente.</li>
          <li>El botón <b className="font-medium text-texto">👁 ZOOM</b> de Despachos lleva un punto <b className="font-medium text-problema-texto">rojo</b> si hay devoluciones y <b className="font-medium text-alerta-texto-suave">naranja</b> si hay novedades (y aquí, en los filtros Devueltos y Con novedad). Si ya las viste, toca <b className="font-medium text-texto">Ignorar novedades y devoluciones</b>: el punto se quita y solo vuelve si aparecen nuevas.</li>
          <li>Para contestarle al comprador, en Mensajes escribe <b className="font-medium text-texto">#guia</b> o toca <b className="font-medium text-texto">Rastreo</b>: el texto sale listo para revisar y enviar.</li>
        </>}
        subtitle={consultando ? (avance && avance.total > 60 ? `Consultando ZOOM… ${avance.hechas} de ${avance.total}` : 'Consultando ZOOM…')
          : data?.ultima_consulta ? `Consultado en ZOOM: ${fechaHora(data.ultima_consulta)} (${hace(data.ultima_consulta)})` : undefined}
        actions={<Link href="/despachos" className="btn-secondary text-sm">Volver a Despachos</Link>}
      />

      {aviso && <div className="rounded border border-atencion-linea bg-atencion-fondo px-3 py-2 text-sm text-atencion-texto-medio">{aviso}</div>}
      {!consultando && c && c.con_error > 0 && (
        <div className="rounded border border-atencion-linea bg-atencion-fondo px-3 py-2 text-sm text-atencion-texto-medio">
          {c.con_error} guía{c.con_error === 1 ? '' : 's'} no se pudo consultar (ZOOM no respondió). Toca Actualizar en la guía o vuelve a entrar más tarde.
        </div>
      )}

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {FILTROS.map(f => {
          const n = c?.[f.k] ?? 0
          const activo = filtro === f.k
          return (
            <button key={f.k} type="button" onClick={() => elegir(f.k)}
              className={`shrink-0 rounded-full border px-3 py-1 text-sm transition ${activo
                ? 'border-foco bg-principal-fuerte text-sobre-principal'
                : 'border-linea bg-tarjeta text-texto-medio hover:bg-suave'}`}>
              {f.t} <span className={activo ? 'text-texto-minimo' : 'text-texto-apagado'}>{n}</span>
              {/* Punto (mig. 228): devoluciones / novedades sin ignorar; se va con «Ignorar» y vuelve con nuevas. */}
              {f.k === 'devuelto' && (p?.devueltos ?? 0) > 0 && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-problema-vivo align-middle" title="Devoluciones sin ignorar" />}
              {f.k === 'novedad' && (p?.novedades ?? 0) > 0 && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-alerta-solido-apagado align-middle" title="Novedades sin ignorar" />}
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar guía, venta, destinatario u oficina"
          className="w-full sm:w-80 rounded-lg border border-linea-control bg-tarjeta px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-foco" />
        {hayPunto && (
          <button type="button" onClick={ignorar} disabled={ignorando} className="btn-secondary text-sm">
            {ignorando ? 'Ignorando…' : 'Ignorar novedades y devoluciones'}
          </button>
        )}
        {ignorado && <span className="text-sm text-marca-texto">{ignorado}</span>}
      </div>

      {error && <div className="rounded border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</div>}

      {!data ? <p className="text-sm text-texto-apagado">Cargando…</p>
        : data.envios.length === 0 ? (
          <EmptyState message={filtro === 'todos' ? 'Sin guías ZOOM en los últimos 30 días: aparecen aquí al imprimir etiquetas ZOOM en Despachos.' : 'Nada en este filtro.'} />
        ) : (
          <ul className="divide-y divide-linea-suave rounded-lg border border-linea bg-tarjeta">
            {data.envios.map(e => (
              <li key={e.id}>
                <button type="button" onClick={() => setAbierto(abierto === e.id ? null : e.id)}
                  className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left hover:bg-suave">
                  <span className="w-28 shrink-0 font-mono text-sm text-texto">{e.guia}</span>
                  <ChipGrupo e={e} />
                  <span className="min-w-0 flex-1 truncate text-sm text-texto-suave">
                    {e.zoom_oficina ? <>{e.zoom_grupo === 'oficina' || e.zoom_grupo === 'entregado' ? 'En ' : 'Hacia '}{e.zoom_oficina}</> : '—'}
                    {e.destinatario && <span className="text-texto-apagado"> · {e.destinatario}</span>}
                  </span>
                  <span className="shrink-0 text-xs text-texto-tenue">
                    {e.zoom_movido_at ? <>Últ. mov. {fechaHora(e.zoom_movido_at)}</> : e.zoom_consultado_at ? 'Sin movimientos' : 'Por consultar'}
                  </span>
                  <span className="text-texto-minimo">{abierto === e.id ? '▴' : '▾'}</span>
                </button>
                {abierto === e.id && <DetalleEnvio id={e.id} venta={e.venta} onCambio={() => { void cargar(filtro, q) }} />}
              </li>
            ))}
          </ul>
        )}
      {data && data.envios.length >= 300 && <p className="text-xs text-texto-tenue">Se muestran las primeras 300. Usa el buscador o un filtro para ver el resto.</p>}
    </div>
  )
}

function ChipGrupo({ e }: { e: Pick<Envio, 'zoom_grupo' | 'zoom_error' | 'zoom_consultado_at'> }) {
  const chip = e.zoom_grupo ? CHIP[e.zoom_grupo] : { t: e.zoom_error ? 'Sin respuesta' : 'Por consultar', c: 'bg-relleno text-texto-tenue' }
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${chip.c}`}>{chip.t}</span>
}

function DetalleEnvio({ id, venta, onCambio }: { id: number; venta: string | null; onCambio: () => void }) {
  const [d, setD] = useState<Detalle | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [actualizando, setActualizando] = useState(false)

  useEffect(() => {
    let vivo = true
    fetch(`/api/despachos/rastreo/${id}`).then(async r => {
      const b = await r.json().catch(() => ({}))
      if (!vivo) return
      if (r.ok) setD(b); else setError(b.error ?? 'No se pudo abrir el historial')
    }).catch(() => { if (vivo) setError('Sin conexión') })
    return () => { vivo = false }
  }, [id])

  const actualizar = async () => {
    setActualizando(true); setError(null)
    try {
      const r = await fetch(`/api/despachos/rastreo/${id}`, { method: 'POST' })
      const b = await r.json().catch(() => ({}))
      if (!r.ok) { setError(b.error ?? 'No se pudo consultar a ZOOM'); return }
      setD(b); onCambio()
    } catch {
      setError('Sin conexión: no se pudo consultar a ZOOM')
    } finally {
      setActualizando(false)
    }
  }

  return (
    <div className="border-t border-linea-suave bg-suave/60 px-3 py-3 text-sm">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        {venta && <span className="text-texto-suave">Venta <span className="font-mono">{venta}</span></span>}
        <span className="flex-1" />
        <a href={d?.link ?? '#'} target="_blank" rel="noopener noreferrer" className="btn-secondary text-xs">Ver en ZOOM ↗</a>
        <button type="button" onClick={actualizar} disabled={actualizando} className="btn-primary text-xs">
          {actualizando ? 'Consultando…' : 'Actualizar'}
        </button>
      </div>
      {error && <p className="mb-2 rounded border border-problema-linea bg-problema-fondo px-2 py-1 text-problema-texto">{error}</p>}
      {!d ? <p className="text-texto-apagado">{error ? '' : 'Cargando…'}</p> : (
        <>
          {d.zoom_error && <p className="mb-2 text-atencion-texto-medio">La última consulta falló: {d.zoom_error}</p>}
          {d.zoom_grupo === 'espera' && (
            <p className="mb-2 text-texto-suave">ZOOM todavía no recibe este paquete en origen. A veces tarda horas, y muy rara vez hasta el día siguiente.</p>
          )}
          {d.zoom_grupo === 'no_existe' && <p className="mb-2 text-problema-texto">ZOOM no encuentra esta guía. Revisa el número en <a className="underline" href={linkZoom(d.guia)} target="_blank" rel="noopener noreferrer">zoom.red</a>.</p>}
          {d.eventos.length > 0 ? (
            <ol className="space-y-1.5">
              {d.eventos.map((ev, i) => (
                <li key={i} className="flex gap-3">
                  <span className="w-24 shrink-0 text-xs tabular-nums text-texto-tenue">{fechaHora(ev.at)}</span>
                  <span className={i === 0 ? 'font-medium text-texto' : 'text-texto-suave'}>
                    {legible(ev.estado)}{ev.oficina && <span className="text-texto-apagado"> · {ev.oficina}</span>}
                  </span>
                </li>
              ))}
            </ol>
          ) : d.zoom_grupo !== 'espera' && d.zoom_grupo !== 'no_existe' && <p className="text-texto-tenue">Sin movimientos todavía.</p>}
          <p className="mt-2 text-xs text-texto-apagado">Consultado {d.zoom_consultado_at ? `${fechaHora(d.zoom_consultado_at)} (${hace(d.zoom_consultado_at)})` : 'todavía no'}</p>
        </>
      )}
    </div>
  )
}
