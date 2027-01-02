'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import Segmentos from './Segmentos'
import { armarCorreo, parrafosBoletin } from '@/lib/correoPlantilla'
import { SUGERENCIAS } from '@/lib/resumenSugerencias'

// Plataforma → Comunicación → Correos (10-12-2026, mig. 219). 10-12 (el dueño: «no es lo más bueno visualmente»):
// rehecho. Arriba una franja con el estado (cupo de hoy, cola, errores). Dos pestañas:
//   · Boletines: lista con su avance; el editor ocupa el ancho y muestra AL LADO el correo tal cual llega (en vivo,
//     con la misma plantilla que se envía: lib/correoPlantilla.ts), en computadora o celular. Negrita y enlace con botón,
//     el botón del correo se agrega con un interruptor y el destino se elige con tarjetas que dicen cuántos son.
//   · Automáticos: qué sale solo y cuándo, con el historial y lo que falló.

type Destino = 'todos' | 'prueba' | 'plan' | 'vencidos'
const DESTINOS: { k: Destino; t: string; d: string }[] = [
  { k: 'todos', t: 'Todos', d: 'Todos los clientes' },
  { k: 'prueba', t: 'En prueba', d: 'Prueba gratis vigente' },
  { k: 'plan', t: 'Con plan', d: 'Pagando hoy' },
  { k: 'vencidos', t: 'Vencidos', d: 'Prueba o plan vencido' },
]
const NOMBRE_DESTINO = Object.fromEntries(DESTINOS.map(x => [x.k, x.d])) as Record<Destino, string>
const AUTOMATICOS: { tipo: string[]; t: string; cuando: string }[] = [
  { tipo: ['bienvenida', 'confirmar'], t: 'Bienvenida y confirmar correo', cuando: 'Al registrarse (y si lo pide desde Mi cuenta)' },
  { tipo: ['vence'], t: 'Vence en 3 días', cuando: 'Prueba o plan, desde las 9 a. m.' },
  { tipo: ['vencio'], t: 'Venció', cuando: 'Al día siguiente, si no reportó un pago' },
  { tipo: ['creditos_10', 'creditos_0'], t: 'Créditos de IA bajos o agotados', cuando: 'Al quedar el 10 % o menos y al acabarse, una vez por saldo' },
  { tipo: ['pago_aprobado', 'pago_rechazado'], t: 'Pago aprobado o rechazado', cuando: 'Cuando lo revisas en Cobros' },
  { tipo: ['resumen'], t: 'Resumen del negocio', cuando: 'Sábados 9 a. m. (o el 1.er sábado del mes, si lo pidió mensual). Sugerencias solo el 1.er sábado' },
]
const TIPOS: Record<string, string> = {
  bienvenida: 'Bienvenida', confirmar: 'Confirmar correo', vence: 'Vence en 3 días', vencio: 'Venció',
  pago_aprobado: 'Pago aprobado', pago_rechazado: 'Pago rechazado', creditos_10: 'Créditos al 10 %', creditos_0: 'Créditos agotados', resumen: 'Resumen',
}
interface Boletin {
  id: number; asunto: string; cuerpo: string; boton_texto: string | null; boton_url: string | null; destino: Destino
  estado: 'borrador' | 'enviando' | 'enviado'; total: number | null; creado_at: string; enviado_at: string | null
  enviados: number; pendientes: number; fallidos: number
}
interface Sistema {
  id: number; tipo: string; para: string; asunto: string; estado: string; error: string | null; intentos: number
  creado_at: string; enviado_at: string | null; persona: string | null
}
interface Datos {
  boletines: Boletin[]; sistema: Sistema[]; configurado: boolean
  resumen: { con_correo: number; confirmados: number; en_cola: number; errores_7d: number }
  cupo: { enviados: number; quedan: number; tope: number }
  conteo: { porDestino: Record<Destino, number>; deBaja: number }
}
interface Form { id?: number; asunto: string; cuerpo: string; conBoton: boolean; boton_texto: string; boton_url: string; destino: Destino }
const VACIO: Form = { asunto: '', cuerpo: '', conBoton: false, boton_texto: '', boton_url: 'https://app.elcomerciantedigital.com/', destino: 'todos' }
const desdeBoletin = (b: Boletin): Form => ({ id: b.id, asunto: b.asunto, cuerpo: b.cuerpo, conBoton: !!b.boton_texto,
  boton_texto: b.boton_texto ?? '', boton_url: b.boton_url ?? VACIO.boton_url, destino: b.destino })
const mismo = (a: Form, b: Form) => a.asunto === b.asunto && a.cuerpo === b.cuerpo && a.destino === b.destino && a.conBoton === b.conBoton
  && (!a.conBoton || (a.boton_texto === b.boton_texto && a.boton_url === b.boton_url))

const fecha = (s: string | null) => s ? new Date(s).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'
const campo = 'w-full rounded-lg border border-linea-control bg-tarjeta px-3 py-2 text-sm text-texto-fuerte placeholder:text-texto-apagado focus:border-principal focus:outline-none focus:ring-2 focus:ring-marca-linea-media'
const ESTADO: Record<string, [string, string]> = {
  enviado: ['Enviado', 'bg-bien-fondo text-bien-texto ring-bien-linea'], pendiente: ['En cola', 'bg-atencion-fondo text-atencion-texto-medio ring-atencion-linea'],
  enviando: ['Enviando', 'bg-info-fondo text-info-texto ring-info-linea'], error: ['Falló', 'bg-problema-fondo text-problema-texto ring-problema-linea'],
  omitido: ['Omitido', 'bg-relleno text-texto-suave ring-linea'], borrador: ['Borrador', 'bg-relleno text-texto-medio ring-linea'],
}
const Chip = ({ e }: { e: string }) => {
  const [t, c] = ESTADO[e] ?? [e, ESTADO.omitido[1]]
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${c}`}>{t}</span>
}

export default function CorreosPanel() {
  const confirmar = useConfirm()
  const [d, setD] = useState<Datos | null>(null)
  const [vista, setVista] = useState<'boletines' | 'automaticos'>('boletines')
  const [form, setForm] = useState<Form | null>(null)
  const [guardado, setGuardado] = useState<Form | null>(null)   // lo último guardado (para «Cambios sin guardar»)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  // Resumen (mig. 220): prueba con período/sugerencia elegidos y cómo le va a cada sugerencia.
  const [rPeriodo, setRPeriodo] = useState<'semana' | 'mes'>('semana')
  const [rSug, setRSug] = useState<string>('auto')
  const [sugs, setSugs] = useState<Record<string, { enviados: number; cuentas: number; hechas: number }> | null>(null)
  useEffect(() => {
    if (vista !== 'automaticos' || sugs) return
    let vivo = true
    fetch('/api/plataforma/correos?sugerencias=1').then(r => r.ok ? r.json() : null).then(x => { if (vivo && x) setSugs(x.sugerencias) }).catch(() => {})
    return () => { vivo = false }
  }, [vista, sugs])

  const cargar = useCallback(async () => {
    const r = await fetch('/api/plataforma/correos').catch(() => null)
    const x = await r?.json().catch(() => null)
    if (r?.ok && x) setD(x); else setError(x?.error ?? 'No se pudo cargar')
  }, [])
  useEffect(() => {
    let vivo = true
    fetch('/api/plataforma/correos').then(r => r.json().then(x => ({ ok: r.ok, x }))).then(({ ok, x }) => {
      if (!vivo) return
      if (ok) setD(x); else setError(x.error ?? 'No se pudo cargar')
    }).catch(() => { if (vivo) setError('No se pudo cargar') })
    return () => { vivo = false }
  }, [])
  // Mientras algo sale, se refresca solo cada 30 s.
  const moviendo = d?.boletines.some(b => b.estado === 'enviando') || (d?.resumen.en_cola ?? 0) > 0
  useEffect(() => {
    if (!moviendo) return
    const t = setInterval(cargar, 30_000)
    return () => clearInterval(t)
  }, [moviendo, cargar])

  const llamar = async (metodo: string, cuerpo?: object, q = '') => {
    setError(null)
    const r = await fetch(`/api/plataforma/correos${q}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }).catch(() => null)
    const x = await r?.json().catch(() => ({}))
    if (!r?.ok) { setError(x?.error ?? 'No se pudo. Prueba de nuevo.'); return null }
    return x
  }

  const abrir = (f: Form) => { setForm(f); setGuardado(f.id ? f : null); setAviso(null); setError(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const sinGuardar = !!form && (!guardado || !mismo(form, guardado))
  const cerrar = async () => {
    if (sinGuardar && !await confirmar({ title: 'Cerrar sin guardar', message: 'Tienes cambios sin guardar en este boletín.', confirmText: 'Cerrar igual', danger: true })) return
    setForm(null); setGuardado(null)
  }

  /** Guarda el formulario (nuevo o borrador) y devuelve su id. */
  const guardar = async (): Promise<number | null> => {
    if (!form) return null
    if (form.id && !sinGuardar) return form.id
    const campos = { asunto: form.asunto, cuerpo: form.cuerpo, destino: form.destino,
      boton_texto: form.conBoton ? form.boton_texto.trim() || null : null, boton_url: form.conBoton ? form.boton_url.trim() || null : null }
    const x = form.id ? await llamar('PUT', { id: form.id, accion: 'guardar', ...campos }) : await llamar('POST', campos)
    if (!x) return null
    const f = { ...form, id: form.id ?? x.id }
    setForm(f); setGuardado(f)
    await cargar()
    return f.id!
  }
  const accion = async (nombre: string, fn: () => Promise<void>) => { setBusy(nombre); setAviso(null); await fn(); setBusy(null) }
  const guardarBorrador = () => accion('guardar', async () => { if (await guardar()) setAviso('Borrador guardado.') })
  const prueba = () => accion('prueba', async () => {
    const id = await guardar()
    if (!id) return
    const x = await llamar('PUT', { id, accion: 'prueba' })
    if (x) setAviso(`Prueba enviada a ${x.para}. Mírala en tu bandeja (o en spam/promociones) antes de mandarla a todos.`)
  })
  const enviar = () => accion('enviar', async () => {
    if (!form || !d) return
    const n = d.conteo.porDestino[form.destino]
    const dias = Math.ceil(n / Math.max(1, d.cupo.tope))
    if (!await confirmar({
      title: `Enviar a ${n} ${n === 1 ? 'persona' : 'personas'}`,
      message: `«${form.asunto}» sale a ${NOMBRE_DESTINO[form.destino].toLowerCase()}.`
        + (n > d.cupo.quedan ? ` Hoy quedan ${d.cupo.quedan} del tope diario: el resto sale solo en los próximos días (${dias} en total).` : '')
        + ' No se puede deshacer.',
      confirmText: `Enviar a ${n}`,
    })) return
    const id = await guardar()
    if (!id) return
    const x = await llamar('PUT', { id, accion: 'enviar' })
    if (x) { setForm(null); setGuardado(null); setAviso(`Listo: ${x.encolados} correos en camino. Salen de a 20 por minuto; aquí ves el avance.`); await cargar() }
  })

  if (error && !d) return <p className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</p>
  if (!d) return <div className="space-y-3"><div className="h-16 animate-pulse rounded-xl bg-relleno" /><div className="h-64 animate-pulse rounded-xl bg-relleno" /></div>

  const r = d.resumen
  const usoHoy = Math.min(100, Math.round(d.cupo.enviados / Math.max(1, d.cupo.tope) * 100))
  const borradores = d.boletines.filter(b => b.estado === 'borrador').length
  const fallidosSistema = d.sistema.filter(c => c.estado === 'error').length

  return (
    <div className="space-y-4">
      {!d.configurado && (
        <p className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">
          El correo no está configurado en este servidor (falta RESEND_API_KEY): nada sale y la cola marca todo como omitido.
        </p>
      )}

      {/* Estado en una franja */}
      <div className="grid grid-cols-2 divide-linea overflow-hidden rounded-xl border border-linea bg-tarjeta sm:grid-cols-4 sm:divide-x">
        <Dato titulo="Con correo" valor={r.con_correo} detalle={`${r.confirmados} confirmados`} />
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-texto-tenue">Hoy</p>
          <p className="text-lg font-semibold tabular-nums text-texto-fuerte">{d.cupo.enviados}<span className="text-sm font-normal text-texto-apagado"> / {d.cupo.tope}</span></p>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-relleno"><div className="h-full rounded-full bg-marca-solido-apagado" style={{ width: `${usoHoy}%` }} /></div>
        </div>
        <Dato titulo="En cola" valor={r.en_cola} detalle={r.en_cola ? 'saliendo, 20 por minuto' : 'nada pendiente'} />
        <Dato titulo="Errores" valor={r.errores_7d} detalle="últimos 7 días" rojo={r.errores_7d > 0} />
      </div>

      {error && <p role="alert" className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</p>}
      {aviso && <p role="status" className="rounded-lg border border-bien-linea bg-bien-fondo px-3 py-2 text-sm text-bien-texto-medio">{aviso}</p>}

      {form ? (
        <Editor form={form} setForm={setForm} d={d} sinGuardar={sinGuardar} busy={busy}
          onCerrar={cerrar} onGuardar={guardarBorrador} onPrueba={prueba} onEnviar={enviar} />
      ) : <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmentos etiqueta="Correos" valor={vista} onCambio={setVista} items={[
            { k: 'boletines', t: 'Boletines', n: borradores || null }, { k: 'automaticos', t: 'Automáticos', alerta: fallidosSistema || null }]} />
          {vista === 'boletines' && <button onClick={() => abrir({ ...VACIO })} className="btn-primary text-sm">+ Nuevo boletín</button>}
        </div>

        {vista === 'boletines' ? (
          d.boletines.length === 0 ? (
            <div className="rounded-xl border border-dashed border-linea-control bg-tarjeta px-6 py-10 text-center">
              <p className="font-medium text-texto-fuerte">Todavía no hay boletines</p>
              <p className="mx-auto mt-1 max-w-md text-sm text-texto-tenue">Escribe uno, mira cómo queda al lado mientras escribes, mándate una prueba y después envíalo a tus clientes.</p>
              <button onClick={() => abrir({ ...VACIO })} className="btn-primary mt-4 text-sm">+ Nuevo boletín</button>
            </div>
          ) : (
            <ul className="space-y-2">
              {d.boletines.map(b => {
                const pct = b.total ? Math.round(b.enviados / b.total * 100) : 0
                return (
                  <li key={b.id}>
                    <div className="flex flex-col gap-2 rounded-xl border border-linea bg-tarjeta px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <Chip e={b.estado} />
                          <p className="truncate font-medium text-texto-fuerte">{b.asunto}</p>
                        </div>
                        <p className="mt-0.5 text-xs text-texto-tenue">
                          {NOMBRE_DESTINO[b.destino]} · {b.estado === 'borrador' ? `creado ${fecha(b.creado_at)}` : `enviado ${fecha(b.enviado_at)}`}
                        </p>
                        {b.estado !== 'borrador' && (
                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-relleno"><div className="h-full rounded-full bg-bien-vivo" style={{ width: `${pct}%` }} /></div>
                            <span className="whitespace-nowrap text-xs tabular-nums text-texto-suave">
                              {b.enviados} de {b.total ?? 0}{b.pendientes ? ` · ${b.pendientes} en cola` : ''}
                              {b.fallidos ? <span className="text-problema-texto"> · {b.fallidos} sin salir</span> : null}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-3 text-sm">
                        {b.estado === 'borrador' ? <>
                          <button onClick={async () => { if (await confirmar({ title: 'Borrar borrador', message: `Se borra «${b.asunto}».`, confirmText: 'Borrar', danger: true }) && await llamar('DELETE', undefined, `?id=${b.id}`)) await cargar() }}
                            className="text-texto-apagado hover:text-problema-texto">Borrar</button>
                          <button onClick={() => abrir(desdeBoletin(b))} className="btn-secondary text-sm">Abrir</button>
                        </> : <a href={`/api/plataforma/correos?vista=${b.id}`} target="_blank" rel="noreferrer" className="btn-secondary text-sm">Ver correo</a>}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )
        ) : (
          <div className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {AUTOMATICOS.map(a => {
                const n = d.sistema.filter(c => a.tipo.includes(c.tipo) && c.estado === 'enviado').length
                return (
                  <div key={a.t} className="rounded-xl border border-linea bg-tarjeta px-4 py-3">
                    <p className="text-sm font-medium text-texto-fuerte">{a.t}</p>
                    <p className="mt-0.5 text-xs text-texto-tenue">{a.cuando}</p>
                    <p className="mt-2 text-xs text-texto-suave"><span className="font-semibold tabular-nums text-texto-fuerte">{n}</span> enviados (últimos registros)</p>
                    {a.tipo[0] === 'resumen' && (
                      <div className="mt-2 space-y-1.5 border-t border-linea-suave pt-2">
                        <div className="flex flex-wrap gap-1.5">
                          <select value={rPeriodo} onChange={e => setRPeriodo(e.target.value as 'semana' | 'mes')} aria-label="Período"
                            className="rounded-md border border-linea bg-tarjeta px-1.5 py-1 text-xs">
                            <option value="semana">Semanal</option><option value="mes">Mensual</option>
                          </select>
                          <select value={rSug} onChange={e => setRSug(e.target.value)} aria-label="Sugerencia"
                            className="min-w-0 flex-1 rounded-md border border-linea bg-tarjeta px-1.5 py-1 text-xs">
                            <option value="auto">💡 La que le toca</option><option value="ninguna">Sin sugerencia</option>
                            {Object.entries(SUGERENCIAS).map(([k, t]) => <option key={k} value={k}>💡 {t}</option>)}
                          </select>
                        </div>
                        <button disabled={!!busy} onClick={() => accion('resumen', async () => {
                          const x = await llamar('PUT', { accion: 'resumen_prueba', periodo: rPeriodo,
                            sugerencia: rSug === 'auto' ? undefined : rSug === 'ninguna' ? null : rSug })
                          if (x) setAviso(`Te mandamos el resumen ${rPeriodo === 'semana' ? 'de la semana pasada' : 'del mes pasado'} de esta empresa a ${x.para}.`)
                        })} className="text-xs font-semibold text-info-texto hover:underline disabled:opacity-50">
                          {busy === 'resumen' ? 'Enviando…' : 'Enviarme el de mi cuenta'}
                        </button>
                        {sugs && Object.keys(sugs).length > 0 && (
                          <ul className="space-y-0.5 pt-1 text-[11px] text-texto-suave">
                            {Object.entries(sugs).map(([k, v]) => (
                              <li key={k}>💡 {SUGERENCIAS[k as keyof typeof SUGERENCIAS] ?? k}: {v.cuentas} cuenta{v.cuentas === 1 ? '' : 's'}
                                {k !== 'rapidez' && <> · <span className="font-semibold text-bien-texto">{v.hechas} la hicieron</span></>}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <p className="text-xs text-texto-tenue">Salen solos, una sola vez cada uno. Los avisos de la cuenta llegan aunque la persona se haya dado de baja de los boletines; el resumen se elige aparte en Mi cuenta.</p>
            <div className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
              {d.sistema.length === 0 ? <p className="px-4 py-8 text-center text-sm text-texto-tenue">Todavía no salió ninguno. El primero será la bienvenida del próximo registro.</p> : (
                <ul className="divide-y divide-linea-suave">
                  {d.sistema.map(c => (
                    <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-sm" title={c.asunto}>
                      <span className="w-28 shrink-0 text-xs tabular-nums text-texto-tenue">{fecha(c.enviado_at ?? c.creado_at)}</span>
                      <span className="w-36 shrink-0 font-medium text-texto">{TIPOS[c.tipo] ?? c.tipo}</span>
                      <span className="min-w-0 flex-1 truncate text-texto-medio">{c.persona ?? '—'} <span className="text-xs text-texto-apagado">{c.para}</span></span>
                      <Chip e={c.estado} />
                      {c.error && c.estado !== 'enviado' && <span className="w-full text-xs text-problema-texto sm:w-auto">{c.error}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </>}
    </div>
  )
}

function Dato({ titulo, valor, detalle, rojo }: { titulo: string; valor: number; detalle: string; rojo?: boolean }) {
  return (
    <div className="px-4 py-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-texto-tenue">{titulo}</p>
      <p className={`text-lg font-semibold tabular-nums ${rojo ? 'text-problema-texto' : 'text-texto-fuerte'}`}>{valor}</p>
      <p className="text-[11px] text-texto-tenue">{detalle}</p>
    </div>
  )
}

// ── Editor con el correo en vivo ───────────────────────────────────────────

function Editor({ form, setForm, d, sinGuardar, busy, onCerrar, onGuardar, onPrueba, onEnviar }: {
  form: Form; setForm: (f: Form) => void; d: Datos; sinGuardar: boolean; busy: string | null
  onCerrar: () => void; onGuardar: () => void; onPrueba: () => void; onEnviar: () => void
}) {
  const texto = useRef<HTMLTextAreaElement>(null)
  const [pantalla, setPantalla] = useState<'compu' | 'celular'>('compu')
  const n = d.conteo.porDestino[form.destino]
  const listo = form.asunto.trim().length >= 3 && form.cuerpo.trim().length >= 10
    && (!form.conBoton || (form.boton_texto.trim() && /^https:\/\/\S+$/.test(form.boton_url.trim())))

  // Negrita: envuelve lo seleccionado en **…** (o lo quita si ya lo tenía). Enlace: pega https:// donde está el cursor.
  const envolver = (tipo: 'negrita' | 'enlace') => {
    const t = texto.current
    if (!t) return
    const [a, b] = [t.selectionStart, t.selectionEnd]
    const sel = form.cuerpo.slice(a, b)
    let nuevo: string, ini: number, fin: number
    if (tipo === 'negrita') {
      const ya = sel.startsWith('**') && sel.endsWith('**') && sel.length > 4
      const dentro = ya ? sel.slice(2, -2) : sel || 'texto en negrita'
      nuevo = form.cuerpo.slice(0, a) + (ya ? dentro : `**${dentro}**`) + form.cuerpo.slice(b)
      ini = a + (ya ? 0 : 2); fin = ini + dentro.length
    } else {
      const url = /^https?:\/\//.test(sel) ? sel : 'https://'
      const antes = a > 0 && !/\s$/.test(form.cuerpo.slice(0, a)) ? ' ' : ''
      nuevo = form.cuerpo.slice(0, a) + antes + url + form.cuerpo.slice(b)
      ini = a + antes.length + url.length; fin = ini
    }
    setForm({ ...form, cuerpo: nuevo })
    requestAnimationFrame(() => { t.focus(); t.setSelectionRange(ini, fin) })
  }

  // El correo tal cual llega (misma plantilla que el envío). El nombre de ejemplo: cada persona ve el suyo.
  const html = useMemo(() => armarCorreo({
    hola: 'María', parrafos: parrafosBoletin(form.cuerpo || 'Aquí va tu texto…'),
    boton: form.conBoton && form.boton_texto.trim() ? { texto: form.boton_texto.trim(), url: form.boton_url.trim() || '#' } : null,
    bajaUrl: '#',
  }).html, [form.cuerpo, form.conBoton, form.boton_texto, form.boton_url])

  return (
    <div className="rounded-xl border border-linea bg-tarjeta">
      <div className="flex items-center justify-between gap-2 rounded-t-xl border-b border-linea px-4 py-3">
        <button onClick={onCerrar} className="text-sm text-texto-tenue hover:text-texto-fuerte">← Boletines</button>
        <p className="text-sm font-medium text-texto-fuerte">{form.id ? 'Editar boletín' : 'Nuevo boletín'}</p>
        <span className={`text-xs ${sinGuardar ? 'text-atencion-texto' : 'text-texto-apagado'}`}>{sinGuardar ? '● Sin guardar' : 'Guardado'}</span>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Formulario */}
        <div className="space-y-5 p-4 sm:p-5">
          <label className="block">
            <span className="flex items-baseline justify-between text-xs font-medium text-texto-suave">Asunto
              <span className="font-normal tabular-nums text-texto-apagado">{form.asunto.length}/120</span></span>
            <input value={form.asunto} maxLength={120} onChange={e => setForm({ ...form, asunto: e.target.value })}
              className={`mt-1 ${campo}`} placeholder="Lo que se lee en la bandeja de entrada" />
          </label>

          <div>
            <span className="text-xs font-medium text-texto-suave">Texto</span>
            <div className="mt-1 overflow-hidden rounded-lg border border-linea-control focus-within:border-principal focus-within:ring-2 focus-within:ring-marca-linea-media">
              <div className="flex items-center gap-1 border-b border-linea bg-suave px-2 py-1">
                <button type="button" onClick={() => envolver('negrita')} title="Negrita: selecciona y toca"
                  className="rounded px-2 py-1 text-sm font-bold text-texto-medio hover:bg-tarjeta hover:shadow-sm">N</button>
                <button type="button" onClick={() => envolver('enlace')} title="Enlace: pega https://… donde está el cursor"
                  className="rounded px-2 py-1 text-sm text-texto-medio hover:bg-tarjeta hover:shadow-sm">🔗 Enlace</button>
                <span className="ml-auto pr-1 text-[11px] text-texto-apagado">Línea en blanco = párrafo nuevo</span>
              </div>
              <textarea ref={texto} value={form.cuerpo} maxLength={8000} rows={11} onChange={e => setForm({ ...form, cuerpo: e.target.value })}
                className="block w-full resize-y border-0 px-3 py-2 text-sm leading-relaxed text-texto-fuerte placeholder:text-texto-apagado focus:outline-none focus:ring-0"
                placeholder={'Escribe sin saludo: «Hola María,» lo pone solo con el nombre de cada uno.\n\nDeja una línea en blanco entre párrafos.'} />
            </div>
          </div>

          <div className="rounded-lg border border-linea p-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span><span className="text-sm font-medium text-texto">Botón</span>
                <span className="block text-xs text-texto-tenue">Un botón lima para llevarlos a una página</span></span>
              <button type="button" role="switch" aria-checked={form.conBoton} onClick={() => setForm({ ...form, conBoton: !form.conBoton })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${form.conBoton ? 'bg-principal' : 'bg-relleno-intenso'}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-perilla shadow transition-all ${form.conBoton ? 'left-[22px]' : 'left-0.5'}`} />
              </button>
            </label>
            {form.conBoton && (
              <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                <input value={form.boton_texto} maxLength={40} onChange={e => setForm({ ...form, boton_texto: e.target.value })} className={campo} placeholder="Texto: Ir a Mi cuenta" />
                <input value={form.boton_url} maxLength={300} onChange={e => setForm({ ...form, boton_url: e.target.value })} className={campo} placeholder="https://app.elcomerciantedigital.com/…" />
              </div>
            )}
          </div>

          <div>
            <span className="text-xs font-medium text-texto-suave">A quién</span>
            <div role="radiogroup" className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {DESTINOS.map(x => {
                const sel = form.destino === x.k
                return (
                  <button key={x.k} type="button" role="radio" aria-checked={sel} onClick={() => setForm({ ...form, destino: x.k })}
                    className={`rounded-lg border px-3 py-2 text-left transition ${sel ? 'border-principal bg-principal text-sobre-principal' : 'border-linea bg-tarjeta hover:border-linea-fuerte'}`}>
                    <span className="block text-lg font-semibold tabular-nums leading-tight">{d.conteo.porDestino[x.k]}</span>
                    <span className={`block text-xs font-medium ${sel ? 'text-sobre-principal-marca-suave' : 'text-texto'}`}>{x.t}</span>
                    <span className={`block text-[11px] ${sel ? 'text-sobre-principal-suave' : 'text-texto-tenue'}`}>{x.d}</span>
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-texto-tenue">Administradores de cada cuenta con correo.{d.conteo.deBaja ? ` ${d.conteo.deBaja} se dieron de baja y no lo reciben.` : ''}</p>
          </div>
        </div>

        {/* El correo en vivo */}
        <div className="border-t border-linea bg-suave p-4 sm:p-5 lg:border-l lg:border-t-0">
          <div className="lg:sticky lg:top-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wide text-texto-tenue">Así le llega</p>
              <div className="inline-flex rounded-md bg-relleno-fuerte/70 p-0.5 text-xs">
                {(['compu', 'celular'] as const).map(p => (
                  <button key={p} type="button" onClick={() => setPantalla(p)}
                    className={`rounded px-2 py-0.5 ${pantalla === p ? 'bg-tarjeta font-medium text-texto-fuerte shadow-sm' : 'text-texto-tenue'}`}>{p === 'compu' ? 'Computadora' : 'Celular'}</button>
                ))}
              </div>
            </div>
            <div className={`mx-auto overflow-hidden rounded-xl border border-linea bg-tarjeta shadow-sm transition-all ${pantalla === 'celular' ? 'max-w-[380px]' : ''}`}>
              <div className="border-b border-linea-suave px-4 py-2.5 text-xs">
                <p className="truncate font-semibold text-texto-fuerte">{form.asunto || 'Asunto del correo'}</p>
                <p className="truncate text-texto-tenue">El Comerciante Digital &lt;no-responder@elcomerciantedigital.com&gt;</p>
              </div>
              <Previa html={html} />
            </div>
            <p className="mt-2 text-center text-[11px] text-texto-apagado">«María» es de ejemplo: cada persona ve su nombre.</p>
          </div>
        </div>
      </div>

      {/* Acciones */}
      <div className="sticky bottom-16 md:bottom-0 z-10 flex flex-wrap items-center gap-2 rounded-b-xl border-t border-linea bg-tarjeta/95 px-4 py-3 backdrop-blur">
        <button disabled={!!busy || !listo} onClick={onGuardar} className="btn-secondary text-sm">{busy === 'guardar' ? 'Guardando…' : 'Guardar borrador'}</button>
        <button disabled={!!busy || !listo} onClick={onPrueba} className="btn-secondary text-sm">{busy === 'prueba' ? 'Enviando…' : 'Enviarme una prueba'}</button>
        <span className="flex-1" />
        {!listo && <span className="text-xs text-texto-tenue">Falta {form.asunto.trim().length < 3 ? 'el asunto' : form.cuerpo.trim().length < 10 ? 'el texto' : 'el texto o el enlace del botón (https://…)'}</span>}
        <button disabled={!!busy || !listo || !n} onClick={onEnviar}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-marca-solido-apagado px-4 py-2 text-sm font-semibold text-sobre-marca shadow-sm transition-colors hover:bg-marca-solido-suave disabled:cursor-not-allowed disabled:opacity-50">
          {busy === 'enviar' ? 'Enviando…' : `Enviar a ${n} →`}
        </button>
      </div>
    </div>
  )
}

/** El correo en un iframe aislado (sin scripts), con el alto de su contenido. */
function Previa({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [alto, setAlto] = useState(420)
  const medir = () => { const b = ref.current?.contentDocument?.body; if (b) setAlto(Math.max(300, b.scrollHeight)) }
  return <iframe ref={ref} title="Vista previa del correo" srcDoc={html} sandbox="allow-same-origin" onLoad={medir}
    className="block w-full border-0" style={{ height: alto }} />
}
