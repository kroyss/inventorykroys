'use client'
// Aviso abajo a la derecha (08-11-2026, diseño del dueño): poco invasivo y opcional.
//   · Mientras hay tareas en MercadoLibre (cola, lib/colaML.ts): pastilla «⟳ Procesando tareas (N)».
//   · Clic → se abre con el avance de cada una; otro clic → se achica (queda recordado entre pantallas).
//   · Al terminar: «✓ Tareas terminadas» (o «con errores»); abierta muestra cómo quedaron y «Ver cómo quedaron».
//   · La ✕ quita el aviso de las terminadas (no vuelven a salir).
// Pregunta una vez al abrir; si hay algo en curso, cada 5 s hasta que termine. Despierta con el evento 'cola-ml'.
// 13-11 (el dueño: «demasiado invasivo»): al terminar NUNCA se abre solo (lo abierto se recuerda solo mientras procesa);
// si todo salió bien la pastilla se va sola a los 8 s; con errores queda hasta la ✕. La traída AUTOMÁTICA de
// MercadoEnvíos (la del día, sin pedirla nadie) no avisa, salvo que falle.
import { comun } from '@/lib/comun'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from '@/components/ui/Link'
import { AYUDA_EXTENSION_TRABADA, AYUDA_SIN_SENAL, AYUDA_TRABADA, textoErrorME, type AvanceCuenta, type EstadoTraida } from '@/lib/meTraida'

interface Lote { id: number; tipo: string; titulo: string; estado: string; total: number; ok: number; sin_cambio: number
  saltadas: number; errores: number; pendientes: number }

const VISTOS = 'cola-ml-vistos', ABIERTO = 'cola-ml-abierto'
const leer = <T,>(k: string, vacio: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : vacio } catch { return vacio } }
const guardar = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sin almacenamiento */ } }

export default function AvisoColaML() {
  const [lotes, setLotes] = useState<Lote[]>([])
  // 12-11: la traída de MercadoEnvíos (Pagos ME), junto a las tareas de ML. Se «quita» con su id negativo en vistos.
  const [traida, setTraida] = useState<EstadoTraida | null>(null)
  // En el servidor no hay lotes (no se dibuja nada): leer el navegador aquí no descuadra la hidratación.
  const [vistos, setVistos] = useState<number[]>(() => (typeof window === 'undefined' ? [] : leer<number[]>(VISTOS, [])))
  const [abierto, setAbierto] = useState<boolean>(() => (typeof window === 'undefined' ? false : leer<boolean>(ABIERTO, false)))
  const [mirando, setMirando] = useState(0)
  // Abierto a mano con las tareas ya terminadas (solo en esta pantalla, no se recuerda).
  const [verTerminadas, setVerTerminadas] = useState(false)

  const primera = useRef(true)
  const cargar = useCallback(async () => {
    // La primera vez va junto con los demás pedidos comunes; las vueltas siguientes (cada 5 s con algo en curso), frescas.
    const d = await comun<{ lotes: Lote[]; traida?: EstadoTraida | null }>('cola', { fresco: !primera.current }).catch(() => null)
    primera.current = false
    const l: Lote[] = d?.lotes ?? []
    setLotes(l)
    const t = d?.traida ?? null
    setTraida(t)
    return l.some(x => x.estado === 'en_curso') || !!(t && (t.en_curso || t.esperando_pc))
  }, [])

  useEffect(() => {
    const despertar = () => setMirando(n => n + 1)
    window.addEventListener('cola-ml', despertar)
    return () => window.removeEventListener('cola-ml', despertar)
  }, [])

  useEffect(() => {
    let vivo = true
    let t: ReturnType<typeof setTimeout> | null = null
    const vuelta = async () => {
      const activo = await cargar()
      if (vivo && activo) t = setTimeout(vuelta, 5000)
    }
    vuelta()
    return () => { vivo = false; if (t) clearTimeout(t) }
  }, [cargar, mirando])

  // Terminadas sin errores y con el panel cerrado: la pastilla se quita sola a los 8 s.
  const traidaSinVer = !!traida && !vistos.includes(-traida.id)
  const idsTerminados = lotes.filter(l => l.estado !== 'en_curso' && !vistos.includes(l.id)).map(l => l.id).join(',')
  const todoBien = !lotes.some(l => l.estado === 'en_curso') && !(traida && (traida.en_curso || traida.esperando_pc))
    && !lotes.some(l => l.estado !== 'en_curso' && !vistos.includes(l.id) && l.errores > 0) && !(traida && !vistos.includes(-traida.id) && traida.con_error)
  useEffect(() => {
    if (!todoBien || verTerminadas || (!idsTerminados && !traidaSinVer)) return
    const t = setTimeout(() => {
      setVistos(v => { const n = [...v, ...idsTerminados.split(',').filter(Boolean).map(Number), ...(traida && traidaSinVer ? [-traida.id] : [])].slice(-50); guardar(VISTOS, n); return n })
    }, 8000)
    return () => clearTimeout(t)
  }, [todoBien, verTerminadas, idsTerminados, traida, traidaSinVer])

  const enCurso = lotes.filter(l => l.estado === 'en_curso')
  const terminados = lotes.filter(l => l.estado !== 'en_curso' && !vistos.includes(l.id))
  const traidaCorre = !!traida && (traida.en_curso || traida.esperando_pc)
  const traidaVer = !!traida && (traidaCorre || !vistos.includes(-traida.id)) && (!traida.automatico || (!traidaCorre && traida.con_error))
  if (!enCurso.length && !terminados.length && !traidaVer) return null
  const procesando = enCurso.length > 0 || traidaCorre
  const conErrores = terminados.some(l => l.errores > 0) || (!traidaCorre && traidaVer && !!traida?.con_error)
  const visibles = procesando ? enCurso : terminados
  const verTraida = traidaVer && (procesando ? traidaCorre : true)
  // Mientras procesa se recuerda abierto/cerrado entre pantallas; con todo terminado se abre solo con el clic.
  const panel = procesando ? abierto : verTerminadas
  const alternar = () => procesando ? (setAbierto(!abierto), guardar(ABIERTO, !abierto)) : setVerTerminadas(!verTerminadas)
  const quitar = () => { const v = [...vistos, ...terminados.map(l => l.id), ...(traida ? [-traida.id] : [])].slice(-50); setVistos(v); guardar(VISTOS, v) }

  return (
    <div className="fixed z-40 right-14 bottom-[calc(5rem+env(safe-area-inset-bottom))] md:bottom-5 flex flex-col items-end gap-2">
      {panel && (
        <div className="w-[calc(100vw-4.25rem)] sm:w-80 rounded-xl border border-linea bg-tarjeta shadow-lg p-3 space-y-2.5 text-sm">
          {verTraida && traida && <TraidaME t={traida} />}
          {visibles.map(l => {
            const hechas = l.total - l.pendientes
            return (
              <div key={l.id} className="space-y-1">
                <div className="truncate font-medium text-texto-fuerte" title={l.titulo}>{l.titulo}</div>
                {l.estado === 'en_curso' ? <>
                  <div className="text-xs text-texto-tenue"><b className="num text-texto-medio">{hechas} de {l.total}</b>{l.errores ? <span className="text-problema-texto"> · {l.errores} con error</span> : null}</div>
                  <div className="h-1.5 rounded-full bg-relleno overflow-hidden">
                    <div className="h-full bg-marca-vivo transition-all" style={{ width: `${Math.round(hechas / Math.max(1, l.total) * 100)}%` }} />
                  </div>
                </> : (
                  <div className="text-xs text-texto-suave">
                    {l.estado === 'cancelado' && 'Cancelada · '}
                    <b className="text-bien-texto">{l.ok + l.sin_cambio} listas</b>
                    {l.errores ? <> · <b className="text-problema-texto">{l.errores} con error</b></> : null}
                    {l.saltadas ? ` · ${l.saltadas} saltadas` : ''}
                  </div>
                )}
              </div>
            )
          })}
          {visibles.length > 0 && <div className="flex items-center justify-between gap-2 pt-1 border-t border-linea-suave">
            <span className="text-[11px] text-texto-apagado">{procesando ? 'Puedes seguir trabajando' : ''}</span>
            <Link href={`/publicaciones/lotes${visibles.length === 1 ? `?lote=${visibles[0].id}` : ''}`} className="text-xs font-medium text-info-texto hover:underline">
              {procesando ? 'Ver detalle' : 'Ver cómo quedaron'}
            </Link>
          </div>}
        </div>
      )}
      <div className={`flex items-center rounded-full border shadow-md text-xs font-medium ${procesando ? 'bg-tarjeta border-linea text-texto-medio'
        : conErrores ? 'bg-problema-fondo border-problema-linea text-problema-texto-medio' : 'bg-bien-fondo border-bien-linea text-bien-texto-medio'}`}>
        <button type="button" onClick={alternar} className="flex items-center gap-1.5 pl-3 pr-2 py-1.5" title={panel ? 'Achicar' : procesando ? 'Ver el avance' : 'Ver cómo quedaron'}>
          {procesando
            ? <><svg viewBox="0 0 20 20" className="h-3.5 w-3.5 animate-spin text-marca-texto-suave" fill="none" stroke="currentColor" strokeWidth={2}><path d="M10 3a7 7 0 1 1-7 7" strokeLinecap="round" /></svg>
                Procesando tareas ({enCurso.length + (traidaCorre ? 1 : 0)})</>
            : <>{conErrores ? '⚠' : '✓'} Tareas terminadas{conErrores ? ' con errores' : ''}</>}
          <span className="text-texto-apagado">{panel ? '▾' : '▴'}</span>
        </button>
        {!procesando && (
          <button type="button" onClick={quitar} className="pr-3 pl-1 py-1.5 opacity-60 hover:opacity-100" title="Quitar el aviso">✕</button>
        )}
      </div>
    </div>
  )
}

/** 75 → «1 min 15 s»; 40 → «40 s». */
function duracion(s: number) {
  if (s < 60) return `${s} s`
  const m = Math.floor(s / 60), r = s % 60
  return r ? `${m} min ${r} s` : `${m} min`
}

/** «leyendo órdenes 40 de ~120 · faltan ~30 s» (extensión 1.3.9). */
function textoAvance(a: AvanceCuenta) {
  const que = a.fase === 'leyendo' ? (a.modo === 'avisos' ? 'leyendo avisos de pago' : a.modo === 'corta' ? 'leyendo órdenes nuevas' : 'leyendo órdenes')
    : a.fase === 'revisando' ? 'revisando las que esperaban pago'
    : a.fase === 'bajando' ? 'bajando guías y pagos' : 'leyendo pesos'
  const cuantas = a.total ? `${a.hechas} de ${a.fase === 'leyendo' ? '~' : ''}${a.total}` : a.hechas ? `${a.hechas}` : ''
  const falta = a.faltan_s == null ? '' : a.faltan_s < 60 ? ` · faltan ~${Math.max(5, Math.round(a.faltan_s / 5) * 5)} s`
    : ` · faltan ~${Math.round(a.faltan_s / 60)} min`
  return `${que}${cuantas ? ` ${cuantas}` : '…'}${falta}`
}

/** La traída de MercadoEnvíos en el aviso: cada cuenta con sus órdenes y si llegaron los pesos. */
function TraidaME({ t }: { t: EstadoTraida }) {
  const hora = new Date(t.pedido_at).toLocaleTimeString('es-VE', { timeZone: 'America/Caracas', hour: 'numeric', minute: '2-digit' })
  const corre = t.en_curso || t.esperando_pc
  const hechas = t.cuentas.filter(c => c.hecho).length
  // 19-11 (el dueño: en la traída corta solo decía «trabajando» casi un minuto, sin números): cuánto lleva, siempre.
  const lleva = Math.max(0, Math.round((Date.now() - new Date(t.pedido_at).getTime()) / 1000))
  return (
    <div className="space-y-1">
      <div className="font-medium text-texto-fuerte">
        {corre ? 'Trayendo de MercadoEnvíos' : t.con_error ? '⚠ Traída de MercadoEnvíos con errores' : '✓ Traída de MercadoEnvíos lista'}
        <span className="font-normal text-texto-tenue"> · {t.pesos ? 'pagos, guías y pesos' : 'pagos y guías'} · {hora}</span>
      </div>
      {t.esperando_pc && <div className="text-xs text-atencion-texto-medio">Esperando la PC: el programa de Pagos ME no está conectado. Revisa que la PC esté prendida.</div>}
      {t.en_curso && t.cuentas.length > 0 && <>
        <div className="text-xs text-texto-tenue"><b className="num text-texto-medio">{hechas} de {t.cuentas.length}</b> cuentas</div>
        <div className="h-1.5 rounded-full bg-relleno overflow-hidden">
          <div className="h-full bg-marca-vivo transition-all" style={{ width: `${Math.round(hechas / Math.max(1, t.cuentas.length) * 100)}%` }} />
        </div>
      </>}
      <ul className="text-xs text-texto-suave space-y-0.5">
        {t.cuentas.map(c => (
          <li key={c.perfil} className="flex flex-wrap gap-x-1.5">
            <b className="text-texto truncate max-w-[10rem]">{c.nombre}</b>
            {!c.hecho && c.avance && corre ? <span className="text-texto-tenue">⟳ {textoAvance(c.avance)} · lleva {duracion(lleva)}</span>
              // 20-11 (el dueño): no decir «trabajando» cuando nadie está leyendo: Chrome vivo que no toma el pedido
              // (extensión trabada) o Chrome sin señal.
              : !c.hecho ? (c.lenta && corre ? <span className="text-atencion-texto">⚠ {AYUDA_EXTENSION_TRABADA}</span>
                : c.sin_senal && corre ? <span className="text-atencion-texto">⚠ {AYUDA_SIN_SENAL}</span>
                : <span className={corre ? 'text-texto-apagado' : 'text-problema-texto'}>{corre ? `⟳ trabajando… · lleva ${duracion(lleva)}`
                    : `no respondió: ${c.lenta ? AYUDA_EXTENSION_TRABADA : c.sin_senal ? AYUDA_SIN_SENAL : AYUDA_TRABADA}`}</span>)
              : !c.ok ? <span className="text-problema-texto">⚠ {textoErrorME(c.error)}</span>
              : <span>✓ {c.modo === 'corta' || c.modo === 'avisos' ? `${c.nuevas ? `${c.nuevas} nuevas` : 'nada nuevo'}` : `${c.vistas} órdenes${c.nuevas ? ` · ${c.nuevas} nuevas` : ''}`}{c.segundos != null ? ` · en ${duracion(c.segundos)}` : ''}</span>}
            {c.hecho && c.ok && c.pesos === true && <span className="text-bien-texto">· pesos ✓</span>}
            {c.hecho && c.ok && c.pesos === false && <span className="text-problema-texto">· ⚠ no se pudieron leer los pesos</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
