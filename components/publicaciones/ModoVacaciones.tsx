'use client'
// Modo vacaciones (22-12, mig 235, lib/vacacionesML.ts): el botón, la ventana para empezar y el aviso mientras dura y al
// volver. Va dentro de una fila flex-wrap: el botón ocupa su lugar y los avisos, una línea entera arriba.
import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { COUNTRY_TZ } from '@/lib/tz'
import { Ventana } from '@/components/ui/Ventana'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Nuevo, vistoNuevo } from '@/components/ui/Nuevo'

interface Vacacion {
  id: number; conexion_id: number; cuenta: string; estado: 'activa' | 'volviendo' | 'terminada'
  inicio_at: string; regreso_at: string | null; regreso: string | null; volvio_sola: boolean; por: string | null
  total: number; pendientes: number; pausadas: number; volviendo: number; reactivadas: number; sin_pausar: number; fallidas: number; full_activas: number
  deposito_cero: boolean; depositos: number; dep_en_cero: number; dep_repuestos: number
  problemas: { item_id: string; titulo: string | null; mensaje: string | null }[]
}
interface Datos { cuentas: { id: number; nickname: string; activas: number; preguntas: number; con_full: boolean }[]; vacaciones: Vacacion[] }
interface Full { full: number; pausar: number; conDeposito: number; sinLeer: number; muestra: { up: string; titulo: string; cantidad: number } | null }
type Deposito = 'dejar' | 'cero' | 'pausar'

const n0 = (n: number) => n.toLocaleString('es-VE')
const pubs = (n: number) => `${n0(n)} publicaci${n === 1 ? 'ón' : 'ones'}`
const CAMPO = 'rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-sm'

async function mandar(cuerpo: object) {
  const r = await fetch('/api/publicaciones/vacaciones', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).catch(() => null)
  const d = await r?.json().catch(() => null)
  if (!r?.ok) throw new Error(d?.error ?? 'No se pudo. Revisa tu conexión y prueba de nuevo.')
  return d
}

export default function ModoVacaciones({ onCambio }: { onCambio?: () => void }) {
  const { data: sesion } = useSession()
  const tz = COUNTRY_TZ[sesion?.user?.country === 'CO' ? 'CO' : 'VE']
  const [d, setD] = useState<Datos | null>(null)
  const [falla, setFalla] = useState(false)
  const [abierta, setAbierta] = useState(false)

  const cargar = useCallback(() => fetch('/api/publicaciones/vacaciones').then(r => r.ok ? r.json() : Promise.reject())
    .then((x: Datos) => { setD(x); setFalla(false) }).catch(() => setFalla(true)), [])
  useEffect(() => { void cargar() }, [cargar])
  // Mientras se pausa o se activa, el avance se relee solo; de vacaciones, cada minuto (puede volver la programada).
  const trabajando = !!d?.vacaciones.some(v => v.estado === 'volviendo' || (v.estado === 'activa' && v.pendientes > 0))
  const vivas = !!d?.vacaciones.some(v => v.estado !== 'terminada')
  useEffect(() => {
    if (!vivas) return
    const t = setInterval(() => { if (!document.hidden) void cargar() }, trabajando ? 5000 : 60_000)
    return () => clearInterval(t)
  }, [vivas, trabajando, cargar])
  const cambio = () => { void cargar(); onCambio?.() }

  const ocupadas = new Set(d?.vacaciones.filter(v => v.estado !== 'terminada').map(v => v.conexion_id))
  const libres = d?.cuentas.filter(c => !ocupadas.has(c.id)) ?? []
  return <>
    {falla && vivas && <p className="order-first basis-full text-xs text-amber-700">No se pudo actualizar el modo vacaciones; se reintenta solo.</p>}
    {d?.vacaciones.map(v => <Aviso key={v.id} v={v} tz={tz} onCambio={cambio} />)}
    {(!d || libres.length > 0) && (
      <button type="button" disabled={!d && !falla} data-uso="vacaciones_abrir" className="btn-secondary !px-3 !py-2 disabled:opacity-60"
        title="Pausar todas las publicaciones activas de una vez y, al volver, reactivar solo esas"
        onClick={() => { vistoNuevo('modo_vacaciones'); if (!d) void cargar(); setAbierta(true) }}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10a7 7 0 0 1 14 0H3z M10 3v12a2 2 0 0 0 4 0" /></svg>
        Modo vacaciones<Nuevo clave="modo_vacaciones" />
      </button>
    )}
    {abierta && <Empezar cuentas={libres} cargado={!!d} falla={falla} tz={tz} onReintentar={cargar} onCerrar={() => setAbierta(false)} onCambio={cambio} />}
  </>
}

const ahoraEn = (tz: string, mas = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() + mas)
const fechaDe = (s: string, tz: string) => new Intl.DateTimeFormat('es-VE', { timeZone: tz, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(s))

function FechaHora({ valor, onCambio, tz }: { valor: string; onCambio: (v: string) => void; tz: string }) {
  const [dia, hora] = valor.split('T')
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input type="date" aria-label="Día de regreso" value={dia} min={ahoraEn(tz)} onChange={e => onCambio(`${e.target.value}T${hora}`)} className={CAMPO} />
      <input type="time" aria-label="Hora de regreso" value={hora} onChange={e => onCambio(`${dia}T${e.target.value}`)} className={CAMPO} />
    </span>
  )
}
const textoFull = (f: Full | 'mal' | undefined, deposito: boolean) => !f ? 'Revisando cuáles están en Full…'
  : f === 'mal' ? 'No se pudo revisar cuáles están en Full; se vuelve a mirar al pausar.'
  : `${n0(f.full + (deposito ? 0 : f.conDeposito))} en Full siguen activas · ${n0(f.pausar + (deposito ? f.conDeposito : 0))} se pausan${f.sinLeer ? ` · ${n0(f.sinLeer)} sin poder revisar` : ''}`
const completa = (v: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)

function Empezar({ cuentas, cargado, falla, tz, onReintentar, onCerrar, onCambio }: {
  cuentas: Datos['cuentas']; cargado: boolean; falla: boolean; tz: string; onReintentar: () => void; onCerrar: () => void; onCambio: () => void
}) {
  const [fuera, setFuera] = useState<Set<number>>(new Set())   // vienen todas elegidas
  const [programar, setProgramar] = useState(false)
  const [regreso, setRegreso] = useState(`${ahoraEn(tz, 7 * 86_400_000)}T08:00`)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [res, setRes] = useState<null | { hechas: { cuenta: string; total: number; full: number; sinLeer: number; depositos: number }[]; errores: { cuenta: string; error: string }[] }>(null)
  const elegidas = cuentas.filter(c => !fuera.has(c.id))
  const preguntas = elegidas.reduce((s, c) => s + c.preguntas, 0)
  // [CO] Las de Full las despacha MercadoLibre: siguen activas. Se lee de ML al abrir para decirlo antes de confirmar.
  const [pausarFull, setPausarFull] = useState(false)
  const [deposito, setDeposito] = useState<Deposito>('dejar')   // qué hacer con las de Full que también tienen stock en su depósito
  const pausarDeposito = deposito === 'pausar'
  const [full, setFull] = useState<Record<number, Full | 'mal'>>({})
  const conFull = cuentas.filter(c => c.con_full).map(c => c.id).join(',')
  useEffect(() => {
    if (!conFull) return
    let vivo = true
    void (async () => {
      for (const id of conFull.split(',').map(Number)) {
        const r: Full | 'mal' = await fetch(`/api/publicaciones/vacaciones?full=${id}`).then(x => x.ok ? x.json() : 'mal').catch(() => 'mal')
        if (!vivo) return
        setFull(f => ({ ...f, [id]: r }))
      }
    })()
    return () => { vivo = false }
  }, [conFull])
  const conDeposito = elegidas.reduce((s, c) => { const f = full[c.id]; return s + (f && f !== 'mal' ? f.conDeposito : 0) }, 0)
  const aPausar = elegidas.reduce((s, c) => { const f = full[c.id]; return s + (f && f !== 'mal' && !pausarFull ? f.pausar + (deposito !== 'dejar' ? f.conDeposito : 0) : c.activas) }, 0)
  const cerrar = () => { if (!enviando) onCerrar() }
  const empezar = async () => {
    setEnviando(true); setError(null)
    try { setRes(await mandar({ accion: 'iniciar', cuentas: elegidas.map(c => c.id), regreso: programar ? regreso : null, pausarFull, deposito })); onCambio() }
    catch (e) { setError((e as Error).message) }
    setEnviando(false)
  }
  return (
    <Ventana titulo="Modo vacaciones" onCerrar={cerrar}>
      {res ? <>
        <ul className="space-y-1 text-sm">
          {res.hechas.map(h => <li key={h.cuenta} className="text-emerald-800">✓ {h.cuenta}: pausando {pubs(h.total)}{h.full > 0 && ` · ${n0(h.full)} en Full siguen activas`}{h.sinLeer > 0 && ` · ${n0(h.sinLeer)} sin saber si están en Full: siguen activas`}{h.depositos > 0 && ` · poniendo en 0 tu depósito en ${n0(h.depositos)}`}</li>)}
          {res.errores.map(e => <li key={e.cuenta} className="text-red-700">✗ {e.cuenta}: {e.error}</li>)}
        </ul>
        {res.hechas.length > 0 && <p className="text-sm text-neutral-600">Puedes seguir trabajando o cerrar: el sistema continúa solo. El avance queda arriba, en Publicaciones.</p>}
        <div className="flex justify-end"><button type="button" onClick={cerrar} className="btn-primary text-sm">Listo</button></div>
      </> : !cargado ? (
        falla ? <div className="space-y-3 text-sm text-neutral-600"><p>No se pudieron cargar tus cuentas.</p><button type="button" onClick={onReintentar} className="btn-secondary !px-3 !py-1.5">Reintentar</button></div>
          : <div className="h-24 animate-pulse rounded-lg bg-neutral-100" />
      ) : <>
        <p className="text-sm text-neutral-600">{conFull ? 'Pausa las publicaciones activas que despachas tú y las recuerda; las que están en Full siguen vendiendo.' : 'Pausa todas las publicaciones que están activas ahora y las recuerda.'} Cuando vuelvas se reactivan <b className="font-medium text-neutral-800">solo esas</b>: las que ya tenías pausadas siguen pausadas.</p>
        <fieldset className="space-y-1.5">
          <legend className="mb-1 text-sm font-medium text-neutral-800">Cuentas</legend>
          {cuentas.map(c => (
            <label key={c.id} className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-neutral-200 px-3 py-2 text-sm hover:bg-neutral-50">
              <input type="checkbox" checked={!fuera.has(c.id)} onChange={() => setFuera(s => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n })} />
              <span className="min-w-0 flex-1 truncate">{c.nickname}</span>
              <span className="num text-xs text-neutral-500">{n0(c.activas)} activa{c.activas === 1 ? '' : 's'}</span>
              {c.con_full && !pausarFull && <span className="basis-full pl-6 text-xs text-neutral-500">{textoFull(full[c.id], pausarDeposito)}</span>}
            </label>
          ))}
          {conDeposito > 0 && !pausarFull && (
            <div role="radiogroup" aria-label="Las de Full con stock en tu depósito" className="space-y-1.5 rounded-lg bg-neutral-50 px-3 py-2 text-sm">
              <p className="text-neutral-800">{n0(conDeposito)} de Full también tienen stock en tu depósito<span className="block text-xs text-neutral-500">Te puede caer una venta para despachar tú: por Flex o si se agota lo de Full.</span></p>
              {([['dejar', 'Dejarlas como están', null], ['cero', 'Poner mi depósito en 0', 'Venden solo lo que está en Full. Al volver se repone lo que había.'], ['pausar', 'Pausarlas', null]] as const).map(([k, t, ayuda]) => (
                <label key={k} className="flex cursor-pointer items-start gap-2">
                  <input type="radio" name="deposito" className="mt-0.5" checked={deposito === k} onChange={() => setDeposito(k)} data-uso={`vacaciones_deposito_${k}`} />
                  <span>{t}{ayuda && <span className="block text-xs text-neutral-500">{ayuda}</span>}</span>
                </label>
              ))}
              {deposito === 'cero' && <ProbarUna cuentas={elegidas} full={full} />}
            </div>
          )}
          {conFull && (
            <label className="flex cursor-pointer items-start gap-2 px-1 pt-1 text-sm">
              <input type="checkbox" className="mt-0.5" checked={pausarFull} onChange={() => setPausarFull(x => !x)} data-uso="vacaciones_pausar_full" />
              <span>Pausar también las de Full<span className="block text-xs text-neutral-500">Normalmente no hace falta: las despacha MercadoLibre.</span></span>
            </label>
          )}
        </fieldset>
        <fieldset className="space-y-2 text-sm">
          <legend className="mb-1 font-medium text-neutral-800">¿Cuándo vuelves?</legend>
          <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="regreso" checked={!programar} onChange={() => setProgramar(false)} /> Las reactivo yo, cuando quiera</label>
          <label className="flex cursor-pointer items-center gap-2"><input type="radio" name="regreso" checked={programar} onChange={() => setProgramar(true)} /> Que se reactiven solas en una fecha</label>
          {programar && <div className="space-y-1 pl-6"><FechaHora valor={regreso} onCambio={setRegreso} tz={tz} /><p className="text-xs text-neutral-500">Puedes volver antes o cambiar la fecha cuando quieras.</p></div>}
        </fieldset>
        {preguntas > 0 && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Tienes {n0(preguntas)} pregunta{preguntas === 1 ? '' : 's'} sin responder. MercadoLibre no deja responder en una publicación pausada: respóndela{preguntas === 1 ? '' : 's'} antes.
          </p>
        )}
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-neutral-500">
          <li>Va a unas 60 por minuto{aPausar > 60 ? `: estas ${n0(aPausar)}, unos ${Math.ceil(aPausar / 60)} minutos` : ''}. Si hay otras tareas en la cola, un poco más.</li>
          <li>Tus ventas ya hechas siguen igual: mensajes, despachos y calificaciones.</li>
          {conFull && !pausarFull && <li>Las de Full siguen recibiendo preguntas, mensajes y reclamos.</li>}
          <li>Mientras dure, el sistema no activa ni sube el stock de ninguna publicación de esas cuentas.</li>
        </ul>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={cerrar} disabled={enviando} className="btn-secondary !px-3 !py-1.5">Cancelar</button>
          <button type="button" onClick={empezar} disabled={enviando || !elegidas.length || (programar && !completa(regreso))} data-uso="vacaciones_empezar" className="btn-primary text-sm disabled:opacity-50">
            {enviando ? 'Leyendo tus activas…' : conFull && !pausarFull ? 'Pausar las que despacho yo' : 'Pausar todo'}
          </button>
        </div>
      </>}
    </Ventana>
  )
}

/** [CO] Antes de hacerlo con todas: pone en 0 el depósito de una sola y lo repone enseguida. */
function ProbarUna({ cuentas, full }: { cuentas: Datos['cuentas']; full: Record<number, Full | 'mal'> }) {
  const [estado, setEstado] = useState<null | 'probando' | { ok: boolean; texto: string }>(null)
  const c = cuentas.find(x => { const f = full[x.id]; return f && f !== 'mal' && f.muestra })
  const f = c && full[c.id]
  const m = f && f !== 'mal' ? f.muestra : null
  if (!c || !m) return null
  const probar = async () => {
    setEstado('probando')
    try { const r = await mandar({ accion: 'probar', cuenta: c.id, up: m.up }); setEstado({ ok: r.ok, texto: r.ok ? r.detalle : r.error }) }
    catch (e) { setEstado({ ok: false, texto: (e as Error).message }) }
  }
  return (
    <div className="space-y-1 border-t border-neutral-200 pt-2">
      <button type="button" onClick={probar} disabled={estado === 'probando'} data-uso="vacaciones_probar_una" className="btn-secondary !px-3 !py-1.5 text-sm disabled:opacity-50">{estado === 'probando' ? 'Probando…' : 'Probar con una'}</button>
      <p className="text-xs text-neutral-500">{m.titulo} ({c.nickname}): {n0(m.cantidad)} u. en tu depósito → 0 → {n0(m.cantidad)}.</p>
      {estado && estado !== 'probando' && <p role="status" className={`text-sm ${estado.ok ? 'text-emerald-800' : 'text-red-700'}`}>{estado.ok ? '✓' : '✗'} {estado.texto}</p>}
    </div>
  )
}

function Aviso({ v, tz, onCambio }: { v: Vacacion; tz: string; onCambio: () => void }) {
  const confirmar = useConfirm()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fecha, setFecha] = useState<string | null>(null)   // editando la fecha
  const [ver, setVer] = useState(false)
  const hacer = async (cuerpo: object) => {
    setOcupado(true); setError(null)
    try { await mandar(cuerpo); setFecha(null); onCambio() } catch (e) { setError((e as Error).message) }
    setOcupado(false)
  }
  const volver = async () => {
    if (await confirmar({ title: `Reactivar ${v.cuenta}`, confirmText: 'Sí, reactivar',
      message: `Se reactivan solo las publicaciones que estaban activas al empezar${v.pendientes ? ' (y se deja de pausar)' : ''}. Las que ya estaban pausadas no se tocan.${v.depositos ? ' En las de Full se repone el stock que tenías en tu depósito.' : ''}` })) void hacer({ accion: 'volver', id: v.id })
  }
  const mal = v.fallidas > 0
  const hechas = v.estado === 'activa' ? v.total - v.pendientes : v.reactivadas + v.fallidas
  const deTotal = v.estado === 'activa' ? v.total : v.total - v.sin_pausar
  const corre = v.estado === 'volviendo' || (v.estado === 'activa' && v.pendientes > 0)
  const boton = 'btn-secondary !px-3 !py-1.5 text-sm disabled:opacity-50'
  return (
    <section aria-label={`Modo vacaciones de ${v.cuenta}`} className={`order-first basis-full space-y-2 rounded-xl border px-4 py-3 text-sm ${v.estado === 'terminada' && !mal ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-300 bg-amber-50 text-amber-950'}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="font-medium">
            {v.estado === 'activa' ? `${v.cuenta} está en modo vacaciones` : v.estado === 'volviendo' ? `${v.cuenta}: volviendo de vacaciones` : `${v.cuenta} volvió de vacaciones${v.volvio_sola ? ' (programado)' : ''}`}
          </p>
          <p className="text-xs opacity-80" aria-live="polite">
            {v.estado === 'activa' && <>Desde el {fechaDe(v.inicio_at, tz)}{v.por ? ` · ${v.por}` : ''} · {corre ? `pausando ${n0(hechas)} de ${n0(v.total)}` : `${n0(v.pausadas - v.dep_en_cero)} pausada${v.pausadas - v.dep_en_cero === 1 ? '' : 's'}`}{v.full_activas > 0 && ` · ${n0(v.full_activas)} en Full siguen activas`}{!corre && v.dep_en_cero > 0 && ` · tu depósito en 0 en ${n0(v.dep_en_cero)}`} · {v.regreso_at ? <>vuelve sola el <b>{fechaDe(v.regreso_at, tz)}</b></> : 'vuelves tú, a mano'}</>}
            {v.estado === 'volviendo' && `Activando ${n0(hechas)} de ${n0(deTotal)}`}
            {v.estado === 'terminada' && `${n0(v.reactivadas - v.dep_repuestos)} reactivada${v.reactivadas - v.dep_repuestos === 1 ? '' : 's'}${v.dep_repuestos ? ` · depósito repuesto en ${n0(v.dep_repuestos)}` : ''}${v.sin_pausar ? ` · ${n0(v.sin_pausar)} no llegaron a pausarse` : ''}`}
            {mal && <b> · {n0(v.fallidas)} no se {v.fallidas === 1 ? 'pudo' : 'pudieron'} {v.estado === 'activa' ? 'pausar' : 'activar'}</b>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {mal && <button type="button" onClick={() => setVer(x => !x)} aria-expanded={ver} className={boton}>{ver ? 'Ocultar' : 'Ver cuáles'}</button>}
          {mal && !corre && <button type="button" disabled={ocupado} onClick={() => hacer({ accion: 'reintentar', id: v.id })} data-uso="vacaciones_reintentar" className={boton}>Reintentar</button>}
          {v.estado === 'activa' && fecha == null && <button type="button" onClick={() => setFecha(v.regreso ?? `${ahoraEn(tz, 7 * 86_400_000)}T08:00`)} data-uso="vacaciones_programar" className={boton}>{v.regreso_at ? 'Cambiar fecha' : 'Programar regreso'}</button>}
          {v.estado === 'activa' && <button type="button" disabled={ocupado} onClick={volver} data-uso="vacaciones_volver" className="btn-primary text-sm disabled:opacity-50">{ocupado ? 'Un momento…' : 'Reactivar ahora'}</button>}
          {v.estado === 'terminada' && <button type="button" disabled={ocupado} onClick={() => hacer({ accion: 'visto', id: v.id })} className={boton}>Entendido</button>}
        </div>
      </div>
      {corre && <div className="h-1.5 overflow-hidden rounded-full bg-white/80" role="progressbar" aria-valuemin={0} aria-valuemax={deTotal} aria-valuenow={hechas}><div className="h-full bg-lime-500 transition-all" style={{ width: `${Math.round(hechas / Math.max(1, deTotal) * 100)}%` }} /></div>}
      {fecha != null && v.estado === 'activa' && (
        <div className="flex flex-wrap items-center gap-2 border-t border-amber-200 pt-2">
          <FechaHora valor={fecha} onCambio={setFecha} tz={tz} />
          <button type="button" disabled={ocupado || !completa(fecha)} onClick={() => hacer({ accion: 'programar', id: v.id, regreso: fecha })} className="btn-primary text-sm disabled:opacity-50">Guardar</button>
          {v.regreso_at && <button type="button" disabled={ocupado} onClick={() => hacer({ accion: 'programar', id: v.id, regreso: null })} className={boton}>Quitar la fecha</button>}
          <button type="button" onClick={() => setFecha(null)} className={boton}>Cancelar</button>
        </div>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {ver && mal && (
        <ul className="max-h-60 space-y-1 overflow-y-auto border-t border-amber-200 pt-2 text-xs">
          {v.problemas.map(p => <li key={p.item_id}><b className="font-medium">{p.titulo ?? p.item_id}</b> · {p.item_id}: {p.mensaje}</li>)}
          {v.fallidas > v.problemas.length && <li>Se muestran {n0(v.problemas.length)} de {n0(v.fallidas)}.</li>}
        </ul>
      )}
    </section>
  )
}
