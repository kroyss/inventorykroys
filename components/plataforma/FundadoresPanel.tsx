'use client'
import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Icono } from './Iconos'
import VisitasFundadores from './VisitasFundadores'
import { CUPOS_ESPERA, PREGUNTAS, PUNTO_NICK, type Pregunta } from '@/lib/fundadores'

interface Tanda { numero: number; cupos: number; abierta: boolean; inscribe_desde: string | null; inscribe_hasta: string | null; tomados: number }
interface Verif {
  encontrado: boolean; motivo?: string; nickname?: string; nivel?: string | null; lider?: string | null
  ventas_total?: number | null; ventas_periodo?: number | null; periodo?: string | null; desde?: string | null
  anios?: number | null; ventas_texto?: string | null
}
interface Solicitud {
  id: number; nombre: string; telegram: string | null; instagram: string | null; tipo: string | null; activacion: string | null
  nick_ml: string | null; mensaje: string | null
  ventas_mes: string; cuentas: string; despacho: string; dolor: string; inventario: string; herramientas: string | null; compromiso: string | null
  puntaje: number; estado: 'descartado' | 'calificado' | 'aprobado' | 'espera' | 'rechazado'; tanda: number | null
  sospechosa: string | null; ml_verificado: Verif | null; notas: string | null; created_at: string
  fotos: number[]; previas: { ronda: number; estado: string; notas: string | null; fecha: string; fotos: number[] }[]
}
type Filtro = 'calificado' | 'aprobado' | 'espera' | 'rechazado' | 'descartado' | 'todas' | 'radar'

// Marcó "Saber qué vender o qué traer": no suma para Fundadores, pero es público para el Radar
// (también si quedó descartado o rechazado).
const quiereRadar = (s: Solicitud) => s.dolor.split(',').includes('que_vender')

const ESTADO: Record<Solicitud['estado'], { t: string; c: string }> = {
  calificado: { t: 'Por revisar', c: 'bg-info-fondo text-info-texto-medio ring-info-linea' },
  aprobado:   { t: 'Aprobado', c: 'bg-marca-fondo text-marca-texto-medio ring-marca-linea-media' },
  espera:     { t: 'Lista de espera', c: 'bg-atencion-fondo text-atencion-texto-medio ring-atencion-linea' },
  rechazado:  { t: 'Rechazado', c: 'bg-relleno text-texto-suave ring-linea' },
  descartado: { t: 'Descartado', c: 'bg-relleno text-texto-tenue ring-linea' },
}

const FILTRO: Record<Filtro, string> = {
  calificado: 'Por revisar', aprobado: 'Aprobados', espera: 'Lista de espera', rechazado: 'Rechazados', descartado: 'Descartados', todas: 'Todas', radar: 'Interés Radar',
}

// Respuestas en filas: etiqueta corta + una pastilla por opción (verde = suma puntos) + los puntos de la fila.
const ETIQUETA: Record<Pregunta['campo'], string> = {
  tipo: 'Es', activacion: 'Activaría', ventas_mes: 'Ventas al mes', cuentas: 'Cuentas ML', despacho: 'Despacha por', dolor: 'Le quita tiempo', inventario: 'Usa sistema', herramientas: 'Paga por', compromiso: 'Inventario',
}

function Respuestas({ s }: { s: Solicitud }) {
  return (
    <dl className="grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1.5 text-sm">
      {PREGUNTAS.filter(p => s[p.campo]).map(p => {
        const elegidas = s[p.campo]!.split(',').map(v => p.opciones.find(o => o.valor === v) ?? { valor: v, texto: v, puntos: 0 })
        const pts = elegidas.reduce((a, o) => a + o.puntos, 0)
        return (
          <div key={p.campo} className="contents">
            <dt className="text-texto-tenue py-0.5">{ETIQUETA[p.campo]}</dt>
            <dd className="flex flex-wrap gap-1">
              {elegidas.map(o => (
                <span key={o.valor} className={`rounded-md px-2 py-0.5 text-[13px] ${
                  'descarta' in o && o.descarta ? 'bg-problema-fondo text-problema-texto ring-1 ring-inset ring-problema-linea'
                  : o.puntos > 0 ? 'bg-marca-fondo text-marca-texto-fuerte ring-1 ring-inset ring-marca-linea-media'
                  : 'bg-tarjeta text-texto-suave ring-1 ring-inset ring-linea-control'}`}>{o.texto}</span>
              ))}
            </dd>
            <dd className={`text-xs text-right py-0.5 num ${pts > 0 ? 'text-marca-texto font-medium' : 'text-texto-minimo'}`}>+{pts}</dd>
          </div>
        )
      })}
    </dl>
  )
}

const fecha = (s: string) => new Date(s).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

/** Plataforma → Fundadores: solicitudes del Programa Fundadores, por puntaje, y las tandas. */
export default function FundadoresPanel() {
  const confirmar = useConfirm()
  const [datos, setDatos] = useState<{ solicitudes: Solicitud[]; tandas: Tanda[]; maximo: number } | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('calificado')
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [aviso, setAviso] = useState<{ texto: string; telegram?: string | null } | null>(null)
  // Fila desplegada (respuestas, verificación ML, nota y fotos): la lista se lee de un vistazo.
  const [abiertas, setAbiertas] = useState<Set<number>>(new Set())
  const alternar = (id: number) => setAbiertas(a => { const n = new Set(a); if (n.has(id)) n.delete(id); else n.add(id); return n })
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 8000)
    return () => clearTimeout(t)
  }, [aviso])

  const cargar = useCallback(async () => {
    const r = await fetch('/api/plataforma/fundadores')
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo cargar'); return }
    setDatos(d)
  }, [])
  useEffect(() => {
    let vivo = true
    fetch('/api/plataforma/fundadores').then(r => r.json()).then(d => { if (vivo) setDatos(d) }).catch(() => {})
    return () => { vivo = false }
  }, [])

  // Fotos de la nota interna (migración 071): capturas del perfil de ML, reputación, etc.
  const subirFoto = async (s: Solicitud, f: File) => {
    setOcupado(s.id); setError(null)
    const fd = new FormData(); fd.append('foto', f)
    const r = await fetch(`/api/plataforma/fundadores/${s.id}/fotos`, { method: 'POST', body: fd })
    const d = await r.json().catch(() => ({}))
    setOcupado(null)
    if (!r.ok) { setError(d.error ?? 'No se pudo guardar la foto'); return }
    cargar()
  }
  const borrarFoto = async (id: number) => {
    if (!await confirmar({ title: 'Borrar la foto', message: '¿Borrar esta foto de la nota? No se puede deshacer.', confirmText: 'Borrar', danger: true })) return
    await fetch(`/api/plataforma/fundadores/fotos/${id}`, { method: 'DELETE' })
    cargar()
  }

  const accion = async (s: Solicitud, body: { accion: string; notas?: string }) => {
    setError(null); setOcupado(s.id)
    try {
      const r = await fetch(`/api/plataforma/fundadores/${s.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) setError(d.error ?? 'No se pudo')
      else if ('accion' in body && body.accion === 'aprobar')
        setAviso({ texto: `${s.nombre} aprobado en la ronda ${d.tanda}. Pasó a “Aprobados”.`, telegram: s.telegram })
      else if ('accion' in body && body.accion === 'espera')
        setAviso({ texto: `${s.nombre} quedó en la lista de espera.` })
      else if ('accion' in body && body.accion === 'rechazar')
        setAviso({ texto: `${s.nombre} ${s.estado === 'aprobado' ? 'salió de su ronda y quedó' : 'quedó'} en “Rechazados”. No se le avisa nada.` })
      else if ('accion' in body && body.accion === 'reconsiderar')
        setAviso({ texto: `${s.nombre} volvió a “Por revisar”.` })
      await cargar()
    } finally { setOcupado(null) }
  }
  const verificar = async (s: Solicitud, nick?: string) => {
    setError(null); setOcupado(s.id)
    try {
      const r = await fetch(`/api/plataforma/fundadores/${s.id}/verificar`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nick ? { nick } : {}),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) setError(d.error ?? 'No se pudo verificar')
      await cargar()
    } finally { setOcupado(null) }
  }
  const tanda = async (t: Tanda, cambio: { abierta?: boolean; inscribe_desde?: string | null; inscribe_hasta?: string | null }) => {
    await fetch(`/api/plataforma/fundadores/tandas/${t.numero}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambio),
    })
    cargar()
  }

  if (!datos) return <p className="text-sm text-texto-apagado">Cargando…</p>
  const de = (e: Filtro) => e === 'todas' ? datos.solicitudes
    : e === 'radar' ? datos.solicitudes.filter(quiereRadar)
    : datos.solicitudes.filter(s => s.estado === e)
  const cuenta = (e: Filtro) => de(e).length
  const lista = de(filtro)
  const enlace = typeof window !== 'undefined' ? `${window.location.origin}/fundadores` : '/fundadores'

  return (
    <div className="space-y-4">
      {/* 17-10: el programa cerró. Arriba, los Fundadores y cómo van; el programa (rondas, postulaciones y
          visitas) queda plegado abajo. */}
      <ListaFundadores />

      <details className="group rounded-xl border border-linea bg-tarjeta px-4 py-3" open={cuenta('calificado') > 0}>
        <summary className="cursor-pointer select-none text-sm font-semibold text-texto">
          Programa Fundadores: rondas, postulaciones y visitas
          {cuenta('calificado') > 0 && <span className="ml-2 text-xs font-medium text-info-texto">{cuenta('calificado')} por revisar</span>}
        </summary>
        <div className="mt-3 space-y-4">
      {/* Estado de la ronda abierta (o la última) en una línea */}
      {(() => {
        const t = datos.tandas.find(x => x.abierta) ?? datos.tandas[datos.tandas.length - 1]
        const dd = (f: string | null) => f ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : '—'
        return (
          <div className="bg-tarjeta rounded-xl border border-linea shadow-sm px-4 py-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            {t && <span className="font-semibold text-texto-fuerte">Ronda {t.numero} <span className={`ml-1 text-xs font-medium ${t.abierta ? 'text-marca-texto' : 'text-texto-apagado'}`}>{t.abierta ? 'abierta' : 'cerrada'}</span></span>}
            {t && <span><b className="num">{t.tomados}</b><span className="text-texto-apagado">/{t.cupos}</span> aprobados</span>}
            <span><b className="num">{cuenta('espera')}</b><span className="text-texto-apagado">/{CUPOS_ESPERA}</span> en espera</span>
            <span className={cuenta('calificado') ? 'text-info-texto-medio' : ''}><b className="num">{cuenta('calificado')}</b> por revisar</span>
            {t && <span className="text-texto-tenue">postulaciones {dd(t.inscribe_desde)} al {dd(t.inscribe_hasta)}</span>}
            <span className="ml-auto flex items-center gap-2 text-xs">
              <a href="/fundadores" target="_blank" rel="noreferrer" className="text-texto-suave underline underline-offset-2">Ver página ↗</a>
              <button onClick={() => navigator.clipboard?.writeText(enlace)} className="btn-ghost text-xs px-2 py-1">Copiar enlace</button>
            </span>
          </div>
        )
      })()}

      <details className="group">
        <summary className="cursor-pointer text-xs text-texto-tenue hover:text-texto select-none">Configurar rondas (fechas, abrir o cerrar)</summary>
        <div className="mt-2">
      <div className="grid gap-3 sm:grid-cols-2">
          {datos.tandas.map(t => (
            <div key={t.numero} className={`rounded-xl border p-4 bg-tarjeta ${t.abierta ? 'border-marca-linea-fuerte' : 'border-linea'}`}>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-texto-fuerte">Ronda {t.numero}</span>
                <span className={`text-xs font-medium ${t.abierta ? 'text-marca-texto' : 'text-texto-apagado'}`}>{t.abierta ? 'Abierta' : 'Cerrada'}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-texto-tenue">
                Postulaciones
                <input type="date" aria-label="Postulaciones desde" defaultValue={t.inscribe_desde ?? ''}
                  onChange={e => tanda(t, { inscribe_desde: e.target.value || null })}
                  className="border border-linea rounded px-1.5 py-0.5 text-texto-medio" />
                al
                <input type="date" aria-label="Postulaciones hasta" defaultValue={t.inscribe_hasta ?? ''}
                  onChange={e => tanda(t, { inscribe_hasta: e.target.value || null })}
                  className="border border-linea rounded px-1.5 py-0.5 text-texto-medio" />
              </div>
              <div className="mt-2 flex gap-1">
                {Array.from({ length: t.cupos }, (_, i) => (
                  <span key={i} className={`h-2 flex-1 rounded-full ${i < t.tomados ? 'bg-marca-vivo' : 'bg-relleno-fuerte'}`} />
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-texto-tenue">
                <span>{t.tomados} de {t.cupos} cupos</span>
                <button onClick={() => tanda(t, { abierta: !t.abierta })} className="underline underline-offset-2 hover:text-texto">
                  {t.abierta ? 'Cerrar' : 'Abrir'}
                </button>
              </div>
            </div>
          ))}
        </div>
        </div>
      </details>

      <VisitasFundadores />

      <div className="flex flex-wrap gap-1.5">
        {(['calificado', 'aprobado', 'espera', 'rechazado', 'descartado', 'todas', 'radar'] as const).map(f => (
          <button key={f} onClick={() => setFiltro(f)}
            className={`px-3 py-1 text-xs font-medium rounded-full border ${filtro === f ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta text-texto-suave border-linea hover:border-linea-fuerte'}`}>
            {FILTRO[f]} ({cuenta(f)})
          </button>
        ))}
      </div>

      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded text-sm">{error}</div>}
      {aviso && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-marca-fondo border border-marca-linea-media text-marca-texto-fuerte px-4 py-2 rounded text-sm">
          <span><Icono n="check" className="mr-1 h-3.5 w-3.5" />{aviso.texto}</span>
          {aviso.telegram && (
            <a href={`https://t.me/${aviso.telegram}`} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
              Abrir @{aviso.telegram} en Telegram
            </a>
          )}
          <button onClick={() => setAviso(null)} aria-label="Cerrar" className="ml-auto text-marca-texto hover:text-marca-texto-fuerte"><Icono n="x" /></button>
        </div>
      )}

      {abiertas.size > 0 && <p className="text-xs text-texto-tenue flex flex-wrap items-center gap-x-3 gap-y-1">
        Las pastillas son lo que marcó:
        <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-marca-fondo ring-1 ring-inset ring-marca-linea-media" />suma puntos</span>
        <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-tarjeta ring-1 ring-inset ring-linea-control" />marcada, no suma</span>
        <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded bg-problema-fondo ring-1 ring-inset ring-problema-linea" />descarta (&lt; 30 ventas)</span>
      </p>}

      {lista.length === 0 ? (
        <p className="text-sm text-texto-apagado py-6 text-center">No hay solicitudes en esta vista.</p>
      ) : (
        <div className="space-y-2">
          {lista.map(s => {
            const v = s.ml_verificado
            return (
              <div key={s.id} className="bg-tarjeta rounded-xl border border-linea px-4 py-3 flex flex-wrap gap-x-5 gap-y-2">
                <button onClick={() => alternar(s.id)} className="w-14 shrink-0 text-left" title="Ver respuestas">
                  <div className="text-xl font-semibold text-texto-fuerte num leading-none">{s.puntaje}<span className="text-[11px] text-texto-apagado font-normal">/{datos.maximo}</span></div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-relleno overflow-hidden">
                    <div className="h-full bg-marca-vivo" style={{ width: `${Math.min(100, Math.round(100 * s.puntaje / Math.max(1, datos.maximo)))}%` }} />
                  </div>
                </button>
                <div className="flex-1 min-w-[16rem] space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-texto-fuerte">{s.nombre}</span>
                    {s.telegram && <a href={`https://t.me/${s.telegram}`} target="_blank" rel="noreferrer" className="text-sm text-info-texto hover:underline">@{s.telegram}</a>}
                    {s.instagram && <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noreferrer" className="text-sm text-instagram-texto hover:underline">IG @{s.instagram}</a>}
                    <span className={`text-[11px] rounded-full px-2 py-0.5 ring-1 ring-inset ${ESTADO[s.estado].c}`}>
                      {ESTADO[s.estado].t}{s.estado === 'aprobado' && s.tanda ? ` · ronda ${s.tanda}` : ''}
                    </span>
                    {!s.tipo && s.estado !== 'descartado' && (
                      <span title="Se postuló antes de las preguntas nuevas: se le cuentan puntos neutrales en «¿Vendes o haces marketing?» y «¿Cuándo iniciarías?»"
                        className="text-[11px] rounded-full px-2 py-0.5 bg-relleno text-texto-suave ring-1 ring-inset ring-linea">Ronda 1 · puntos neutrales</span>
                    )}
                    {quiereRadar(s) && (
                      <span title="Marcó “Saber qué vender o qué traer”: posible cliente del Radar"
                        className="text-[11px] rounded-full px-2 py-0.5 bg-especial-fondo text-especial-texto-medio ring-1 ring-inset ring-especial-linea"><Icono n="radar" className="mr-0.5 h-3 w-3" />Interés Radar</span>
                    )}
                    <span className="text-xs text-texto-apagado">{fecha(s.created_at)}</span>
                  </div>
                  {/* Lo esencial en una línea: ventas declaradas y verificación de ML */}
                  <button onClick={() => alternar(s.id)} className="w-full text-left text-xs text-texto-tenue flex flex-wrap items-center gap-x-3 gap-y-0.5">
                    <span>{PREGUNTAS.find(p => p.campo === 'ventas_mes')?.opciones.find(o => o.valor === s.ventas_mes)?.texto ?? (s.ventas_mes || '—')}</span>
                    {s.nick_ml
                      ? (v ? (v.encontrado
                          ? <span className="text-bien-texto"><Icono n="check" className="mr-0.5 h-3 w-3" />ML {v.nickname}{v.ventas_total != null ? ` · ${v.ventas_total.toLocaleString('de-DE')} ventas` : ''}</span>
                          : <span className="text-atencion-texto"><Icono n="x" className="mr-0.5 h-3 w-3" />ML: {v.motivo}</span>)
                        : <span>ML {s.nick_ml} (sin verificar)</span>)
                      : <span className="text-texto-apagado">sin nick de ML</span>}
                    {s.notas && <span className="text-texto-apagado"><Icono n="nota" className="mr-0.5 h-3 w-3" />nota</span>}
                    {s.sospechosa && <span className="text-atencion-texto"><Icono n="alerta" className="mr-0.5 h-3 w-3" />revisar</span>}
                    <span className="ml-auto inline-flex items-center gap-0.5 text-info-texto">{abiertas.has(s.id) ? 'Ocultar' : 'Ver respuestas'}<Icono n={abiertas.has(s.id) ? 'abajo' : 'derecha'} className="h-3 w-3" /></span>
                  </button>
                  {abiertas.has(s.id) && <>
                  <div className="pt-1"><Respuestas s={s} /></div>
                  <div className="text-xs text-texto-tenue flex flex-wrap items-center gap-2">
                    {s.nick_ml ? <>
                      <span>Nick ML: <a href={`https://www.mercadolibre.com.ve/perfil/vendedor/${encodeURIComponent(s.nick_ml)}`} target="_blank" rel="noreferrer"
                        title="Ver su perfil en MercadoLibre (reputación y calificaciones)" className="font-bold text-texto-medio underline underline-offset-2 hover:text-texto-fuerte">{s.nick_ml} ↗</a> <span className="text-marca-texto">+{PUNTO_NICK}</span></span>
                      {v ? (v.encontrado
                        ? <span className="text-bien-texto"><Icono n="check" className="mr-0.5 h-3 w-3" />{v.nickname} · {v.ventas_total != null ? `${v.ventas_total.toLocaleString('de-DE')} ventas en total` : v.ventas_texto ?? 'perfil encontrado'}
                            {v.anios ? ` · ${v.anios} años vendiendo` : ''}
                            {v.ventas_periodo != null ? ` · ${v.ventas_periodo} en ${v.periodo === '60 days' ? '60 días' : v.periodo}` : ''}
                            {v.nivel ? ` · reputación ${v.nivel.replace(/^\d_/, '')}` : ''}{v.lider ? ` · MercadoLíder ${v.lider}` : ''}</span>
                        : <span className="text-atencion-texto"><Icono n="x" className="mr-0.5 h-3 w-3" />{v.motivo}</span>) : null}
                      <button onClick={() => verificar(s)} disabled={ocupado === s.id} className="underline underline-offset-2 hover:text-texto">
                        {v ? 'verificar de nuevo' : 'Verificar en ML'}
                      </button>
                      {v && !v.encontrado && (
                        // Suelen escribir el nombre de la tienda: se corrige con el nick real o el enlace de su perfil.
                        <form className="flex items-center gap-1" onSubmit={e => {
                          e.preventDefault()
                          const n = String(new FormData(e.currentTarget).get('nick') ?? '').trim()
                          if (n) verificar(s, n)
                        }}>
                          <input name="nick" placeholder="Nick correcto o enlace del perfil" maxLength={200}
                            className="border border-linea-control rounded px-2 py-0.5 text-xs w-56" />
                          <button type="submit" disabled={ocupado === s.id} className="btn-secondary text-xs py-0.5">Corregir</button>
                        </form>
                      )}
                    </> : <span className="text-texto-apagado">Sin nick de ML</span>}
                  </div>
                  {s.mensaje && (
                    <p className="text-sm text-texto-medio bg-suave border-l-2 border-marca-vivo rounded-r px-3 py-1.5 whitespace-pre-line">“{s.mensaje}”</p>
                  )}
                  {s.sospechosa && <p className="text-xs text-atencion-texto-medio bg-atencion-fondo border border-atencion-linea rounded px-2 py-1"><Icono n="alerta" className="mr-1 h-3 w-3" />Ojo: {s.sospechosa}</p>}
                  <input defaultValue={s.notas ?? ''} placeholder="Nota interna… (pega una captura con Ctrl+V)" maxLength={1000}
                    onBlur={e => { if ((e.target.value || null) !== s.notas) accion(s, { accion: 'nota', notas: e.target.value }) }}
                    onPaste={e => {
                      const img = [...e.clipboardData.files].find(f => f.type.startsWith('image/'))
                      if (img) { e.preventDefault(); subirFoto(s, img) }
                    }}
                    className="w-full text-xs border border-transparent hover:border-linea focus:border-linea-control rounded px-2 py-1 text-texto-suave" />
                  <FotosNota fotos={s.fotos} onSubir={f => subirFoto(s, f)} onBorrar={borrarFoto} ocupado={ocupado === s.id} />
                  {s.previas.length > 0 && (
                    <div className="rounded border border-atencion-linea bg-atencion-fondo/60 px-2 py-1.5 space-y-1">
                      <p className="text-[11px] font-medium text-atencion-texto-fuerte">Ya lo investigaste en rondas anteriores</p>
                      {s.previas.map((p, i) => (
                        <div key={i} className="text-xs text-texto-medio">
                          <span className="text-texto-tenue">Ronda {p.ronda} · {p.fecha} · {ESTADO[p.estado as Solicitud['estado']]?.t ?? p.estado}</span>
                          {p.notas && <span> — {p.notas}</span>}
                          {p.fotos.length > 0 && <FotosNota fotos={p.fotos} />}
                        </div>
                      ))}
                    </div>
                  )}
                  </>}
                </div>
                <div className="flex items-start gap-2 shrink-0">
                  {s.estado !== 'aprobado' && (
                    <button onClick={() => accion(s, { accion: 'aprobar' })} disabled={ocupado === s.id} className="btn-primary text-xs">Aprobar</button>
                  )}
                  {(s.estado === 'calificado' || s.estado === 'rechazado') && (
                    <button onClick={() => accion(s, { accion: 'espera' })} disabled={ocupado === s.id} className="btn-secondary text-xs">Lista de espera</button>
                  )}
                  {s.estado === 'espera' && (
                    <button onClick={() => accion(s, { accion: 'reconsiderar' })} disabled={ocupado === s.id} className="btn-ghost text-xs">Sacar de espera</button>
                  )}
                  {(s.estado === 'calificado' || s.estado === 'aprobado') && (
                    <button onClick={() => accion(s, { accion: 'rechazar' })} disabled={ocupado === s.id} className="btn-secondary text-xs">
                      {s.estado === 'aprobado' ? 'Quitar' : 'Rechazar'}
                    </button>
                  )}
                  {(s.estado === 'rechazado' || s.estado === 'descartado') && (
                    <button onClick={() => accion(s, { accion: 'reconsiderar' })} disabled={ocupado === s.id} className="btn-ghost text-xs">Reconsiderar</button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      <p className="text-xs text-texto-apagado">
        Toca el puntaje o la línea gris para ver sus respuestas. Aprobar asigna a la ronda en cuyos días se postuló (si ya está llena, a la siguiente con cupo). Al aprobar, escríbele por Telegram y crea su empresa en “Empresas” con la cuenta “Fundador” (30 días gratis desde ese día).
      </p>
        </div>
      </details>
    </div>
  )
}

/** Miniaturas de las fotos de una nota (clic = abrir grande). Con `onSubir`, botón para agregar. */
function FotosNota({ fotos, onSubir, onBorrar, ocupado }: {
  fotos: number[]; onSubir?: (f: File) => void; onBorrar?: (id: number) => void; ocupado?: boolean
}) {
  if (!fotos.length && !onSubir) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {fotos.map(id => (
        <span key={id} className="relative group">
          <a href={`/api/plataforma/fundadores/fotos/${id}`} target="_blank" rel="noreferrer">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/plataforma/fundadores/fotos/${id}`} alt="Foto de la nota" className="h-14 w-20 object-cover rounded border border-linea" />
          </a>
          {onBorrar && (
            <button onClick={() => onBorrar(id)} title="Borrar foto"
              className="absolute -top-1.5 -right-1.5 hidden group-hover:flex w-4 h-4 items-center justify-center rounded-full bg-principal-fuerte text-sobre-principal text-[10px]">×</button>
          )}
        </span>
      ))}
      {onSubir && (
        <label className={`text-[11px] text-texto-tenue hover:text-texto cursor-pointer px-1.5 py-0.5 rounded border border-dashed border-linea-control ${ocupado ? 'opacity-50' : ''}`}>
          {ocupado ? 'Subiendo…' : '+ Foto'}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" disabled={ocupado}
            onChange={e => { const f = e.target.files?.[0]; if (f) onSubir(f); e.target.value = '' }} />
        </label>
      )}
    </div>
  )
}

/** Los Fundadores (empresas marcadas Fundador) y cómo van: cuenta, MercadoLibre, último uso y actividad (7 días). */
function ListaFundadores() {
  type Emp = { id: number; nombre: string; estado: string; prueba_hasta: string | null; fundador: boolean; is_active: boolean; admins: string | null }
  type Uso = { id: number; cuentas: string | null; ultimo_uso: string | null; abierta_at: string | null; en_linea: boolean
    preguntas_sistema: number; mensajes_sistema: number; guias: number; reportadas: number; calificadas_sistema: number; stock: number; ia: number }
  const [datos, setDatos] = useState<{ emp: Emp[]; uso: Map<number, Uso>; hoy: string } | null>(null)
  const [ver, setVer] = useState<'todos' | 'sin_ml' | 'con_ml'>('todos')
  useEffect(() => {
    let vivo = true
    Promise.all([
      fetch('/api/plataforma/empresas').then(r => r.json()),
      fetch('/api/plataforma/adopcion?dias=7').then(r => r.json()),
    ]).then(([e, a]) => {
      if (!vivo) return
      // Solo los que pueden entrar (20-10): los pausados quedan en Clientes → Inactivos guardados.
      const puede = (x: Emp) => x.is_active && x.estado !== 'vencido' && !(x.estado === 'prueba' && !!x.prueba_hasta && x.prueba_hasta < e.hoy)
      setDatos({ emp: (e.empresas ?? []).filter((x: Emp) => x.fundador && puede(x)), uso: new Map((a.empresas ?? []).map((u: Uso) => [u.id, u])), hoy: e.hoy })
    }).catch(() => {})
    return () => { vivo = false }
  }, [])
  if (!datos) return <div className="h-32 animate-pulse rounded-xl bg-relleno" />
  const act = (u?: Uso) => u ? u.preguntas_sistema + u.mensajes_sistema + u.guias + u.reportadas + u.calificadas_sistema + u.stock + u.ia : 0
  const hace = (f: string | null) => {
    if (!f) return 'nunca'
    const h = (Date.now() - new Date(f).getTime()) / 3_600_000
    return h < 1 ? 'hace menos de 1 h' : h < 48 ? `hace ${Math.round(h)} h` : `hace ${Math.round(h / 24)} días`
  }
  const filas = datos.emp.map(e => ({ e, u: datos.uso.get(e.id) }))
  const conMl = filas.filter(x => x.u?.cuentas).length
  const vistas = filas.filter(x => ver === 'todos' || (ver === 'sin_ml' ? !x.u?.cuentas : !!x.u?.cuentas))
    .sort((x, y) => act(y.u) - act(x.u) || x.e.nombre.localeCompare(y.e.nombre))
  const dd = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`
  return (
    <section className="rounded-xl border border-linea bg-tarjeta shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b border-linea-suave px-4 py-3">
        <h2 className="mr-auto text-sm font-semibold text-texto-fuerte">Fundadores <span className="font-normal text-texto-apagado">{filas.length}</span></h2>
        {([['todos', 'Todos', filas.length], ['con_ml', 'Con MercadoLibre', conMl], ['sin_ml', 'Sin conectar ML', filas.length - conMl]] as const).map(([k, t, n]) => (
          <button key={k} onClick={() => setVer(k)}
            className={`rounded-full border px-3 py-1 text-xs ${ver === k ? 'border-principal bg-principal text-sobre-principal' : 'border-linea bg-tarjeta text-texto-suave'}`}>
            {t} <span className="opacity-60">{n}</span>
          </button>
        ))}
      </div>
      {vistas.length === 0 ? <p className="px-4 py-6 text-center text-sm text-texto-apagado">Nadie en esta vista.</p> : (
        <ul className="divide-y divide-linea-suave">
          {vistas.map(({ e, u }) => {
            const a = act(u)
            const vencida = e.estado === 'vencido' || (e.estado === 'prueba' && !!e.prueba_hasta && e.prueba_hasta < datos.hoy)
            return (
              <li key={e.id} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_6rem] sm:items-center">
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    {u?.en_linea && <span className="h-2 w-2 shrink-0 rounded-full bg-listo-vivo" title="En línea ahora" />}
                    <span className="truncate font-medium text-texto-fuerte">{e.nombre}</span>
                  </span>
                  <span className="block truncate text-[11px] text-texto-apagado">{e.admins ?? ''}</span>
                </span>
                <span className="text-xs">
                  {u?.cuentas ? <span className="text-bien-texto">ML: {u.cuentas}</span> : <span className="font-medium text-atencion-texto">Sin conectar ML</span>}
                  <span className="block text-[11px] text-texto-apagado">
                    {vencida ? <span className="text-problema-texto-suave">cuenta vencida</span> : e.estado === 'prueba' && e.prueba_hasta ? `prueba hasta ${dd(e.prueba_hasta)}` : e.estado}
                  </span>
                </span>
                <span className="text-xs text-texto-suave">último uso {hace(u?.ultimo_uso ?? u?.abierta_at ?? null)}</span>
                <span className="text-xs sm:text-right"><b className="tabular-nums">{a}</b> <span className="text-texto-apagado">acciones 7 d</span></span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
