'use client'
import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { usePrimera } from '@/lib/primera'
import CorregirCalificacion from './CorregirCalificacion'
import Link from '@/components/ui/Link'
import { Cargando, EmptyState, PageHeader } from '@/components/ui'
import type { Reputacion } from '@/lib/reputacionML'

// Automatizaciones → Reputación (lib/reputacionML.ts): el termómetro de cada cuenta, como en
// MercadoLibre, y las neutrales/negativas de los últimos 30 días (el plazo para pedir el cambio).

interface Cuenta { id: number; nickname: string; reputacion: Reputacion | null; reputacion_at: string | null }
interface Calificacion {
  id: string; pack: string; cuenta: string; nombre: string | null; nick: string | null; productos: string | null
  fecha: string; rating: string; antes: string | null; calificada_at: string; mensaje: string | null
  vista_at: string | null; dias_restantes: number; con_mensajes: boolean
  contradictoria: boolean; concretada: boolean | null
  cambio_estado: string | null; cambio_at: string | null
  resultado: 'cambiada' | 'quitada' | 'sin_cambio' | null; resuelto_at: string | null
  mi_rating: string | null; mi_concretada: boolean | null; mi_mensaje: string | null
}
interface Efectividad { pedidos: number; cambiadas: number; quitadas: number; sin_cambio: number; esperando: number }
interface Datos { cuentas: Cuenta[]; calificaciones: Calificacion[]; dias: number; pais: 'VE' | 'CO'; por_revisar: number; cambios?: Efectividad }

// Botones chicos (2026-10-15): en las filas los de siempre se veían muy grandes.
const BTN = '!px-2.5 !py-1 text-xs'
const NOMBRE_RATING: Record<string, string> = { positive: 'Positiva', neutral: 'Neutral', negative: 'Negativa' }
const PUNTO_RATING: Record<string, string> = { positive: 'bg-bien-vivo', neutral: 'bg-alerta-vivo', negative: 'bg-problema-vivo' }
// Cómo terminó un pedido de cambio (lib/reputacionML.ts → resultadoCambio).
const RESULTADO: Record<string, { txt: string; cls: string }> = {
  cambiada:   { txt: '✓ La cambió', cls: 'bg-bien-fondo text-bien-texto' },
  quitada:    { txt: '✓ ML la quitó', cls: 'bg-bien-fondo text-bien-texto' },
  sin_cambio: { txt: '✗ No la cambió', cls: 'bg-relleno text-texto-suave' },
}

const NIVELES = [
  { id: '1_red', color: 'bg-problema-vivo', nombre: 'Roja' },
  { id: '2_orange', color: 'bg-alerta-vivo', nombre: 'Naranja' },
  { id: '3_yellow', color: 'bg-resaltado-solido-apagado', nombre: 'Amarilla' },
  { id: '4_light_green', color: 'bg-marca-solido-apagado', nombre: 'Verde claro' },
  { id: '5_green', color: 'bg-bien-vivo', nombre: 'Verde' },
]
const LIDER: Record<string, string> = { platinum: 'MercadoLíder Platinum', gold: 'MercadoLíder Gold', silver: 'MercadoLíder' }
const miles = (n: number | undefined) => n == null ? '—' : n.toLocaleString('de-DE')
function hace(fecha: string | null) {
  if (!fecha) return ''
  const min = Math.round((Date.now() - new Date(fecha).getTime()) / 60000)
  if (min < 60) return min < 1 ? 'recién' : `hace ${min} min`
  const h = Math.round(min / 60)
  return h < 48 ? `hace ${h} h` : `hace ${Math.round(h / 24)} días`
}

function Termometro({ nivel }: { nivel: string | null }) {
  const i = NIVELES.findIndex(n => n.id === nivel)
  return (
    <div className="flex items-end gap-1" aria-label={i >= 0 ? `Reputación ${NIVELES[i].nombre}` : 'Sin reputación todavía'}>
      {NIVELES.map((n, k) => (
        <span key={n.id} className={`w-7 rounded-sm transition-all ${n.color} ${k === i ? 'h-4 ring-2 ring-offset-1 ring-principal/15' : 'h-2.5 opacity-25'}`} />
      ))}
    </div>
  )
}

function TarjetaCuenta({ c }: { c: Cuenta }) {
  const r = c.reputacion
  const i = NIVELES.findIndex(n => n.id === r?.level_id)
  return (
    <div className="rounded-xl border border-linea bg-tarjeta p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-texto-fuerte">{c.nickname}</p>
          <p className="mt-0.5 text-xs text-texto-tenue">
            {i >= 0 ? `Reputación ${NIVELES[i].nombre.toLowerCase()}` : r ? 'Sin reputación todavía' : 'Todavía no se trajo'}
            {r?.power_seller_status && LIDER[r.power_seller_status] && <> · <b className="font-semibold text-atencion-texto">{LIDER[r.power_seller_status]}</b></>}
          </p>
        </div>
        <Termometro nivel={r?.level_id ?? null} />
      </div>
      {r && (
        <>
          {/* 17-10: por API ML entrega los % de calificaciones y las métricas (reclamos, demoras, cancelaciones)
              REDONDEADOS (1 / 0 / 0): mostraban "0% neutrales" con 69 neutrales en el perfil. Hasta tener números
              exactos solo se muestra lo exacto: nivel, medalla y ventas concretadas. */}
          {r.transactions?.completed != null && (
            <p className="mt-2 text-sm text-texto-medio"><b className="num">{miles(r.transactions.completed)}</b> ventas concretadas</p>
          )}
        </>
      )}
      <p className="mt-2 text-[10px] text-texto-apagado">Actualizado {hace(c.reputacion_at)} · se trae cada 6 horas</p>
    </div>
  )
}

// Estado del pedido de cambio, como lo informa ML (purchase.change_request.status).
const CAMBIO: Record<string, string> = { pending: 'esperando respuesta del comprador', rejected: 'el comprador no la cambió',
  accepted: 'el comprador aceptó', expired: 'el comprador no respondió' }

function FilaCalificacion({ c, pais, onVista, onPedido, onCorregir, ocupado }: {
  c: Calificacion; pais: 'VE' | 'CO'; onVista: (c: Calificacion, v: boolean) => void; onPedido: (c: Calificacion) => void
  onCorregir: (c: Calificacion) => void; ocupado: boolean
}) {
  const confirm = useConfirm()
  const cambio = !!c.antes && c.rating !== c.antes
  // Neutral o negativa sin cambiar: se puede pedir el cambio (una positiva solo aparece si es contradictoria).
  const pedido = !!c.cambio_estado
  const resultado = c.resultado ? RESULTADO[c.resultado] : null
  // ML le da 5 días al comprador para responder el pedido de cambio.
  const diasRespuesta = c.cambio_at ? Math.max(0, 5 - Math.floor((Date.now() - new Date(c.cambio_at).getTime()) / 86_400_000)) : 0
  const pedible = !cambio && !pedido && (c.rating === 'neutral' || c.rating === 'negative')
  const negativa = c.rating === 'negative'
  const urgente = c.dias_restantes <= 5
  // Cómo terminó (se compara lo que era con lo que hay ahora en ML).
  const nombre = (r: string | null) => r === 'negative' ? 'negativa' : r === 'neutral' ? 'neutral' : 'positiva'
  const etiqueta = cambio
    ? (!c.rating ? { txt: `ML la quitó (era ${nombre(c.antes)})`, cls: 'bg-bien-fondo text-bien-texto', dot: 'bg-bien-vivo' }
      : c.antes === 'neutral' && c.rating === 'negative'
        ? { txt: 'Empeoró: de neutral a negativa', cls: 'bg-problema-fondo text-problema-texto', dot: 'bg-problema-vivo' }
        : { txt: `La cambió: de ${nombre(c.antes)} a ${nombre(c.rating)}`, cls: 'bg-bien-fondo text-bien-texto', dot: 'bg-bien-vivo' })
    : negativa ? { txt: 'Negativa', cls: 'bg-problema-fondo text-problema-texto', dot: 'bg-problema-vivo' }
    : c.rating === 'positive' ? { txt: 'Positiva', cls: 'bg-bien-fondo text-bien-texto', dot: 'bg-bien-vivo' }
    : { txt: 'Neutral', cls: 'bg-alerta-fondo text-alerta-texto', dot: 'bg-alerta-vivo' }
  // "Solicitar cambio de calificación" de ML: no está en su API, es su propia página (la misma del menú ⋮ de la
  // venta). Se pide UNA sola vez: si el comprador no responde, ML la borra a los pocos días; si responde y no
  // la cambia, queda. Por eso se confirma antes de abrirla.
  const urlCambio = `https://feedback.mercadolibre.com.${pais === 'CO' ? 'co' : 've'}/changeRequest?orderId=${c.id}`
  const confirmarCambio = async (e: React.MouseEvent) => {
    e.preventDefault()
    if (!await confirm({ title: `¿Pedir el cambio de calificación a ${c.nombre ?? c.nick ?? 'este comprador'}?`, confirmText: 'Abrir MercadoLibre',
      message: `MercadoLibre deja pedirlo UNA sola vez por venta. Se abre en MercadoLibre: tienes que estar dentro con la cuenta ${c.cuenta}.` })) return
    const v = window.open(urlCambio, '_blank')
    if (!v) { await confirm({ title: 'No se abrió MercadoLibre', message: 'El navegador bloqueó la ventana. Permite las ventanas emergentes de esta página y vuelve a tocar «Pedir cambio».', confirmText: 'Entendido', cancelText: '' }); return }
    v.opener = null
    onPedido(c)
  }
  return (
    <li className={`px-4 py-3 ${c.vista_at || cambio ? 'bg-suave/60' : ''}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${etiqueta.cls}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${etiqueta.dot}`} />{etiqueta.txt}
            </span>
            {c.contradictoria && (
              <span className="rounded-full bg-especial-fondo px-2 py-0.5 text-[11px] font-semibold text-especial-texto"
                title="Contradictoria: el comprador dijo que la venta SÍ se concretó y tú marcaste que NO">
                Contradictoria
              </span>
            )}
            <span className="truncate text-sm font-medium text-texto-fuerte">{c.nombre ?? c.nick ?? 'Comprador'}</span>
            {c.nombre && c.nick && <span className="text-xs text-texto-apagado">@{c.nick}</span>}
          </div>
          {c.productos && <p className="mt-1 truncate text-xs text-texto-suave" title={c.productos}>{c.productos}</p>}
          {c.mensaje && <p className="mt-1.5 border-l-2 border-linea pl-2 text-xs italic text-texto-suave">“{c.mensaje}”</p>}
          {c.contradictoria && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-md bg-especial-fondo/60 px-2 py-1 text-xs text-texto-suave">
              <span className="font-medium text-especial-texto-medio">Tú lo calificaste:</span>
              <span className={c.mi_concretada === false ? 'font-medium text-especial-texto-medio' : ''}>
                {c.mi_concretada === false ? 'No concretada' : c.mi_concretada ? 'Concretada' : 'leyéndola en MercadoLibre…'}
              </span>
              {c.mi_rating && NOMBRE_RATING[c.mi_rating] && (
                <span className="inline-flex items-center gap-1">· <span className={`h-1.5 w-1.5 rounded-full ${PUNTO_RATING[c.mi_rating]}`} />{NOMBRE_RATING[c.mi_rating]}</span>
              )}
              {c.mi_mensaje && <span className="italic">· “{c.mi_mensaje}”</span>}
              <span className="text-texto-apagado">· el comprador dijo que sí se concretó</span>
            </p>
          )}
          <p className="mt-1 text-[11px] text-texto-apagado">Calificó {hace(c.calificada_at)} · {c.cuenta} · venta {c.pack}</p>
          {resultado && (
            <p className="mt-1 text-[11px] text-texto-tenue">
              Cambio pedido {hace(c.cambio_at)} · {c.resultado === 'cambiada' ? `el comprador la cambió${c.rating ? ` a ${NOMBRE_RATING[c.rating]?.toLowerCase() ?? c.rating}` : ''}`
                : c.resultado === 'quitada' ? 'ML la quitó: ya no cuenta en tu reputación' : 'el comprador respondió y la dejó igual'}
              {c.resuelto_at && <> · nos enteramos {hace(c.resuelto_at)}</>}
            </p>
          )}
          {pedido && !cambio && !resultado && (
            <p className="mt-1 text-[11px] text-info-texto">
              Cambio pedido {hace(c.cambio_at ?? c.calificada_at)}: {CAMBIO[c.cambio_estado!] ?? c.cambio_estado}
              {c.cambio_estado === 'pending' && (diasRespuesta > 0
                ? ` · le quedan ${diasRespuesta} ${diasRespuesta === 1 ? 'día' : 'días'} para responder; si no, ML la quita.`
                : ' · ya pasaron los 5 días: ML debería quitarla en estos días.')}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
          {resultado
            ? <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${resultado.cls}`}>{resultado.txt}</span>
            : pedido && !cambio && <span className="rounded-full bg-info-fondo px-2 py-0.5 text-[11px] font-semibold text-info-texto">Cambio pedido</span>}
          {pedible && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${urgente ? 'bg-problema-fondo text-problema-texto' : 'bg-relleno text-texto-suave'}`}
              title="ML deja pedir el cambio hasta 30 días después de recibirla">
              {c.dias_restantes > 0 ? `Quedan ${c.dias_restantes} ${c.dias_restantes === 1 ? 'día' : 'días'} para pedir el cambio` : 'Vence hoy'}
            </span>
          )}
          <div className="flex flex-wrap gap-1.5 sm:justify-end">
            {pedible && c.dias_restantes > 0 && (
              <a href={urlCambio} target="_blank" rel="noreferrer" onClick={confirmarCambio} className={`btn-primary ${BTN}`}
                title="Abre en MercadoLibre la solicitud de cambio de calificación (se pide una sola vez)">Pedir cambio</a>
            )}
            {c.contradictoria && (
              <button type="button" onClick={() => onCorregir(c)} className={`btn-primary ${BTN}`}
                title="Cambia en MercadoLibre la calificación que le diste (concretada, tipo y comentario)">Corregir</button>
            )}
            <Link href={`/mensajes?pack=${c.pack}`} className={`btn-secondary ${BTN}`}>Escribirle</Link>
            {!cambio && !pedido && (
              <button type="button" onClick={() => onVista(c, !c.vista_at)} disabled={ocupado} className={`btn-secondary ${BTN}`}>
                {c.vista_at ? 'Volver a avisar' : 'Ya la vi'}
              </button>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

type Tipo = 'neutrales' | 'negativas' | 'contradictorias'
const ES_TIPO: Record<Tipo, (c: Calificacion) => boolean> = {
  neutrales: c => c.rating === 'neutral', negativas: c => c.rating === 'negative', contradictorias: c => c.contradictoria,
}

export default function ReputacionClient({ inicial = null, tipo = null }: { inicial?: unknown; tipo?: Tipo | null }) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [corrigiendo, setCorrigiendo] = useState<Calificacion | null>(null)

  // 12-11 (rapidez): la primera carga viene en el HTML.
  const primera = usePrimera(inicial as Datos | null)
  const cargar = useCallback(async () => {
    const pre = primera()
    if (pre) { setDatos(pre); return }
    const r = await fetch('/api/reputacion', { cache: 'no-store' })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo cargar'); return }
    setDatos(d)
  }, [primera])
  useEffect(() => { cargar() }, [cargar])

  const marcar = async (c: Calificacion, vista: boolean) => {
    setOcupado(c.id)
    const r = await fetch('/api/reputacion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, vista }) })
    setOcupado(null)
    if (!r.ok) { setError('No se pudo guardar'); return }
    setDatos(d => d && { ...d, calificaciones: d.calificaciones.map(x => x.id === c.id ? { ...x, vista_at: vista ? new Date().toISOString() : null } : x) })
  }
  // Abrió "Pedir cambio": queda como pedido (el cron lo confirma con ML en la próxima pasada).
  const pedir = (c: Calificacion) => {
    fetch('/api/reputacion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: c.id, pedido: true }) }).catch(() => {})
    setDatos(d => d && { ...d, calificaciones: d.calificaciones.map(x => x.id === c.id
      ? { ...x, cambio_estado: x.cambio_estado ?? 'pending', cambio_at: x.cambio_at ?? new Date().toISOString() } : x) })
  }

  // 21-11 (el dueño): desde el Inicio llega filtrada por tipo (pendientes y atendidas de ese tipo); «Ver todas» lo quita.
  const lista = (datos?.calificaciones ?? []).filter(c => !tipo || ES_TIPO[tipo](c))
  const cambiadas = lista.filter(c => (c.antes && c.rating !== c.antes) || c.resultado)
  // Atendidas: cambiadas (o con el pedido de cambio resuelto), con el cambio pedido o marcadas "Ya la vi".
  const pedidas = lista.filter(c => !cambiadas.includes(c) && c.cambio_estado)
  const pendientes = lista.filter(c => !cambiadas.includes(c) && !pedidas.includes(c) && !c.vista_at)
  const vistas = lista.filter(c => !cambiadas.includes(c) && !pedidas.includes(c) && c.vista_at)
  const negativas = pendientes.filter(c => c.rating === 'negative').length
  const neutrales = pendientes.filter(c => c.rating === 'neutral').length
  const contradictorias = pendientes.filter(c => c.contradictoria).length

  return (
    <div className="space-y-4">
      <PageHeader title="Calificaciones"
        subtitle={`Las que te dieron los compradores: tu termómetro en MercadoLibre y las neutrales o negativas de los últimos ${datos?.dias ?? 30} días, para intentar que las cambien`} />
      {error && <div className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</div>}
      {!datos ? <Cargando /> : (
        <>
          {tipo ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte">
              <span>Mostrando solo las <b>{tipo}</b> de los últimos {datos.dias} días</span>
              <Link href="/calificaciones?ver=recibidas" className="ml-auto text-info-texto hover:underline">Ver todas</Link>
            </div>
          ) : (
          <div className={`grid gap-3 ${datos.cuentas.length > 1 ? 'md:grid-cols-2' : ''}`}>
            {datos.cuentas.map(c => <TarjetaCuenta key={c.id} c={c} />)}
          </div>
          )}

          <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm">
            <div className="flex flex-wrap items-baseline gap-2 border-b border-linea-suave bg-suave px-4 py-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-texto-suave">Para atender</h2>
              <span className="text-xs text-texto-apagado">
                {negativas} {negativas === 1 ? 'negativa' : 'negativas'} · {neutrales} {neutrales === 1 ? 'neutral' : 'neutrales'}
                {contradictorias > 0 && ` · ${contradictorias} ${contradictorias === 1 ? 'contradictoria' : 'contradictorias'}`}
              </span>
              {datos.por_revisar > 0 && (
                <span className="ml-auto text-[11px] text-texto-apagado">Revisando {datos.por_revisar} calificaciones recientes en MercadoLibre…</span>
              )}
            </div>
            {pendientes.length ? (
              <ul className="divide-y divide-linea-suave">
                {pendientes.map(c => <FilaCalificacion key={c.id} c={c} pais={datos.pais} onVista={marcar} onPedido={pedir} onCorregir={setCorrigiendo} ocupado={ocupado === c.id} />)}
              </ul>
            ) : (
              <EmptyState message={tipo ? `Ninguna ${tipo === 'neutrales' ? 'neutral' : tipo === 'negativas' ? 'negativa' : 'contradictoria'} por atender en los últimos ${datos.dias} días.` : `Ninguna neutral ni negativa por atender en los últimos ${datos.dias} días.`} />
            )}
          </div>

          {(cambiadas.length > 0 || pedidas.length > 0 || vistas.length > 0) && (
            <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-linea-suave bg-suave px-4 py-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-texto-suave">Atendidas: cambio pedido, cambiadas o vistas</h2>
                {datos.cambios && datos.cambios.pedidos > 0 && (
                  <span className="text-xs text-texto-tenue" title="Cómo terminaron los pedidos de cambio de calificación de los últimos 90 días">
                    Pedidos de cambio (90 días): <b className="text-texto-medio">{datos.cambios.pedidos}</b>
                    {' · '}<span className="text-bien-texto">{datos.cambios.cambiadas} cambiada{datos.cambios.cambiadas === 1 ? '' : 's'}</span>
                    {' · '}<span className="text-bien-texto">{datos.cambios.quitadas} quitada{datos.cambios.quitadas === 1 ? '' : 's'} por ML</span>
                    {' · '}{datos.cambios.sin_cambio} sin cambio
                    {datos.cambios.esperando > 0 && <> · <span className="text-info-texto">{datos.cambios.esperando} esperando</span></>}
                  </span>
                )}
              </div>
              <ul className="divide-y divide-linea-suave">
                {[...pedidas, ...cambiadas, ...vistas].map(c => <FilaCalificacion key={c.id} c={c} pais={datos.pais} onVista={marcar} onPedido={pedir} onCorregir={setCorrigiendo} ocupado={ocupado === c.id} />)}
              </ul>
            </div>
          )}
          <p className="text-[11px] text-texto-apagado">
            Cada calificación avisa {datos.dias} días desde que la dieron (lo que da ML para pedir el cambio) y después sale sola.
            Si pediste el cambio, sigue aquí hasta saber cómo terminó (y 15 días más, con el resultado).
          </p>
          {corrigiendo && (
            <CorregirCalificacion c={corrigiendo} onCerrar={() => setCorrigiendo(null)}
              onListo={() => { setCorrigiendo(null); cargar() }} />
          )}
        </>
      )}
    </div>
  )
}
