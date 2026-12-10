'use client'
import { useCallback, useEffect, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'

// Plataforma → Comunicación → Correos (10-12-2026, mig. 219). Arriba el estado (cupo de hoy, cola, errores); después
// los boletines (escribir, vista previa, prueba a mí, enviar) y abajo los últimos correos del sistema (bienvenida,
// vencimientos, pagos) con su estado, para ver si algo no salió.

type Destino = 'todos' | 'prueba' | 'plan' | 'vencidos'
const DESTINOS: Record<Destino, string> = {
  todos: 'Todos los clientes', prueba: 'En prueba gratis', plan: 'Con plan activo', vencidos: 'Vencidos (prueba o plan)',
}
const TIPOS: Record<string, string> = {
  bienvenida: 'Bienvenida', confirmar: 'Confirmar correo', vence: 'Vence en 3 días', vencio: 'Venció',
  pago_aprobado: 'Pago aprobado', pago_rechazado: 'Pago rechazado',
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
interface Form { id?: number; asunto: string; cuerpo: string; boton_texto: string; boton_url: string; destino: Destino }
const VACIO: Form = { asunto: '', cuerpo: '', boton_texto: '', boton_url: '', destino: 'todos' }

const fecha = (s: string | null) => s ? new Date(s).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
const campo = 'mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100'
const CHIP: Record<string, string> = {
  enviado: 'bg-emerald-50 text-emerald-700 border-emerald-200', pendiente: 'bg-amber-50 text-amber-800 border-amber-200',
  enviando: 'bg-sky-50 text-sky-700 border-sky-200', error: 'bg-red-50 text-red-700 border-red-200', omitido: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  borrador: 'bg-neutral-100 text-neutral-700 border-neutral-200',
}
const Chip = ({ e, t }: { e: string; t?: string }) => <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${CHIP[e] ?? CHIP.omitido}`}>{t ?? e}</span>

export default function CorreosPanel() {
  const confirmar = useConfirm()
  const [d, setD] = useState<Datos | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
  // Mientras un boletín sale, se refresca solo cada 30 s.
  const enviando = d?.boletines.some(b => b.estado === 'enviando') || (d?.resumen.en_cola ?? 0) > 0
  useEffect(() => {
    if (!enviando) return
    const t = setInterval(cargar, 30_000)
    return () => clearInterval(t)
  }, [enviando, cargar])

  const llamar = async (metodo: string, cuerpo?: object, q = '') => {
    setBusy(true); setError(null); setAviso(null)
    const r = await fetch(`/api/plataforma/correos${q}`, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: cuerpo ? JSON.stringify(cuerpo) : undefined }).catch(() => null)
    const x = await r?.json().catch(() => ({}))
    setBusy(false)
    if (!r?.ok) { setError(x?.error ?? 'No se pudo. Prueba de nuevo.'); return null }
    return x
  }

  /** Guarda el formulario (nuevo o borrador) y devuelve su id. */
  const guardar = async (): Promise<number | null> => {
    if (!form) return null
    const campos = { asunto: form.asunto, cuerpo: form.cuerpo, destino: form.destino,
      boton_texto: form.boton_texto.trim() || null, boton_url: form.boton_url.trim() || null }
    const x = form.id ? await llamar('PUT', { id: form.id, accion: 'guardar', ...campos }) : await llamar('POST', campos)
    if (!x) return null
    const id = form.id ?? x.id
    setForm({ ...form, id })
    await cargar()
    return id
  }

  const verPrevia = async () => {
    const ventana = window.open('', '_blank')
    const id = await guardar()
    if (id && ventana) ventana.location.href = `/api/plataforma/correos?vista=${id}`
    else ventana?.close()
  }
  const prueba = async () => {
    const id = await guardar()
    if (!id) return
    const x = await llamar('PUT', { id, accion: 'prueba' })
    if (x) setAviso(`Prueba enviada a ${x.para}. Revisa tu bandeja (y spam o promociones).`)
  }
  const enviar = async () => {
    if (!form || !d) return
    const n = d.conteo.porDestino[form.destino]
    const dias = Math.ceil(n / Math.max(1, d.cupo.tope))
    if (!await confirmar({
      title: 'Enviar boletín',
      message: `Sale «${form.asunto}» a ${n} ${n === 1 ? 'persona' : 'personas'} (${DESTINOS[form.destino].toLowerCase()}).`
        + (n > d.cupo.quedan ? ` Hoy quedan ${d.cupo.quedan} del tope diario: el resto sale en los próximos días (${dias} en total).` : '')
        + ' No se puede deshacer.',
      confirmText: `Enviar a ${n}`,
    })) return
    const id = await guardar()
    if (!id) return
    const x = await llamar('PUT', { id, accion: 'enviar' })
    if (x) { setForm(null); setAviso(`Listo: ${x.encolados} correos en la cola. Salen de a ${20} por minuto.`); await cargar() }
  }

  if (error && !d) return <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
  if (!d) return <div className="h-40 animate-pulse rounded-xl bg-neutral-100" />

  const r = d.resumen
  return (
    <div className="space-y-4">
      {!d.configurado && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          El correo no está configurado en este servidor (falta RESEND_API_KEY): nada sale y la cola marca todo como omitido.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Con correo', `${r.con_correo}`, `${r.confirmados} confirmados`],
          ['Hoy', `${d.cupo.enviados} de ${d.cupo.tope}`, 'tope diario (Resend gratis)'],
          ['En cola', `${r.en_cola}`, r.en_cola ? 'salen de a 20 por minuto' : 'nada pendiente'],
          ['Errores', `${r.errores_7d}`, 'últimos 7 días'],
        ].map(([t, v, s]) => (
          <div key={t} className={`rounded-xl border bg-white px-3 py-2 ${t === 'Errores' && r.errores_7d ? 'border-red-200' : 'border-neutral-200'}`}>
            <p className="text-[11px] font-medium uppercase tracking-wide text-neutral-500">{t}</p>
            <p className={`text-lg font-semibold tabular-nums ${t === 'Errores' && r.errores_7d ? 'text-red-700' : 'text-neutral-900'}`}>{v}</p>
            <p className="text-[11px] text-neutral-500">{s}</p>
          </div>
        ))}
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {aviso && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{aviso}</p>}

      {/* Boletines */}
      <section className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-neutral-900">Boletines</h3>
            <p className="text-xs text-neutral-500">A los administradores de las cuentas de clientes que no se dieron de baja{d.conteo.deBaja ? ` (${d.conteo.deBaja} de baja)` : ''}. Cada correo lleva «Darme de baja».</p>
          </div>
          {!form && <button onClick={() => { setForm({ ...VACIO }); setAviso(null) }} className="btn-primary shrink-0 text-sm">Nuevo boletín</button>}
        </div>

        {form && (
          <div className="space-y-3 rounded-lg border border-sky-200 bg-sky-50/40 p-3">
            <label className="block text-xs font-medium text-neutral-600">Asunto
              <input value={form.asunto} maxLength={120} onChange={e => setForm({ ...form, asunto: e.target.value })} className={campo} placeholder="Lo que se ve en la bandeja" />
            </label>
            <label className="block text-xs font-medium text-neutral-600">Texto
              <textarea value={form.cuerpo} maxLength={8000} rows={9} onChange={e => setForm({ ...form, cuerpo: e.target.value })} className={`${campo} font-normal`}
                placeholder={'Empieza solo con «Hola [nombre],».\n\nDeja una línea en blanco entre párrafos. **Así** va en negrita.'} />
              <span className="mt-1 block text-[11px] font-normal text-neutral-500">El saludo «Hola [nombre],» va solo. Línea en blanco = párrafo nuevo · **negrita** · las direcciones https://… quedan como enlace.</span>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-neutral-600">Botón (opcional)
                <input value={form.boton_texto} maxLength={40} onChange={e => setForm({ ...form, boton_texto: e.target.value })} className={campo} placeholder="Ej.: Ver la novedad" />
              </label>
              <label className="block text-xs font-medium text-neutral-600">Enlace del botón
                <input value={form.boton_url} maxLength={300} onChange={e => setForm({ ...form, boton_url: e.target.value })} className={campo} placeholder="https://app.elcomerciantedigital.com/…" />
              </label>
            </div>
            <label className="block text-xs font-medium text-neutral-600">A quién
              <select value={form.destino} onChange={e => setForm({ ...form, destino: e.target.value as Destino })} className={campo}>
                {(Object.keys(DESTINOS) as Destino[]).map(k => <option key={k} value={k}>{DESTINOS[k]} ({d.conteo.porDestino[k]})</option>)}
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button disabled={busy} onClick={guardar} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50">Guardar borrador</button>
              <button disabled={busy} onClick={verPrevia} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50">Vista previa</button>
              <button disabled={busy} onClick={prueba} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm hover:bg-neutral-50 disabled:opacity-50">Enviarme una prueba</button>
              <span className="flex-1" />
              <button disabled={busy} onClick={() => setForm(null)} className="px-2 py-1.5 text-sm text-neutral-500 hover:text-neutral-800">Cerrar</button>
              <button disabled={busy || !d.conteo.porDestino[form.destino]} onClick={enviar} className="btn-primary text-sm disabled:opacity-50">
                Enviar a {d.conteo.porDestino[form.destino]}
              </button>
            </div>
          </div>
        )}

        {d.boletines.length === 0 ? <p className="text-sm text-neutral-500">Todavía no hay boletines.</p> : (
          <ul className="divide-y divide-neutral-100">
            {d.boletines.map(b => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <Chip e={b.estado} t={b.estado === 'borrador' ? 'Borrador' : b.estado === 'enviando' ? 'Enviando' : 'Enviado'} />
                <span className="min-w-0 flex-1 truncate font-medium text-neutral-900">{b.asunto}</span>
                <span className="text-xs text-neutral-500">{DESTINOS[b.destino]}</span>
                {b.estado !== 'borrador' && (
                  <span className="text-xs tabular-nums text-neutral-600">
                    {b.enviados} de {b.total ?? 0}{b.pendientes ? ` · ${b.pendientes} en cola` : ''}
                    {b.fallidos ? <span className="text-red-700"> · {b.fallidos} sin salir</span> : null} · {fecha(b.enviado_at)}
                  </span>
                )}
                {b.estado === 'borrador' ? <>
                  <button onClick={() => { setForm({ id: b.id, asunto: b.asunto, cuerpo: b.cuerpo, boton_texto: b.boton_texto ?? '', boton_url: b.boton_url ?? '', destino: b.destino }); setAviso(null) }}
                    className="text-xs font-semibold text-sky-700 hover:underline">Editar</button>
                  <button onClick={async () => { if (await confirmar({ title: 'Borrar borrador', message: `Se borra «${b.asunto}».`, confirmText: 'Borrar', danger: true })) { if (await llamar('DELETE', undefined, `?id=${b.id}`)) { if (form?.id === b.id) setForm(null); await cargar() } } }}
                    className="text-xs text-neutral-400 hover:text-red-700">Borrar</button>
                </> : <a href={`/api/plataforma/correos?vista=${b.id}`} target="_blank" rel="noreferrer" className="text-xs text-sky-700 hover:underline">Ver</a>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Correos del sistema */}
      <section className="rounded-xl border border-neutral-200 bg-white p-4 space-y-2">
        <div>
          <h3 className="font-semibold text-neutral-900">Correos del sistema</h3>
          <p className="text-xs text-neutral-500">Bienvenida con «Confirmar mi correo», la prueba o el plan vence en 3 días, venció, pago aprobado o rechazado. Llegan aunque se hayan dado de baja de los boletines.</p>
        </div>
        {d.sistema.length === 0 ? <p className="text-sm text-neutral-500">Todavía no salió ninguno.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-neutral-500">
                <th className="py-1 pr-3 font-medium">Fecha</th><th className="py-1 pr-3 font-medium">Tipo</th>
                <th className="py-1 pr-3 font-medium">Para</th><th className="py-1 font-medium">Estado</th>
              </tr></thead>
              <tbody className="divide-y divide-neutral-100">
                {d.sistema.map(c => (
                  <tr key={c.id} title={c.asunto}>
                    <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums text-neutral-500">{fecha(c.enviado_at ?? c.creado_at)}</td>
                    <td className="whitespace-nowrap py-1.5 pr-3">{TIPOS[c.tipo] ?? c.tipo}</td>
                    <td className="py-1.5 pr-3"><span className="text-neutral-900">{c.persona ?? '—'}</span> <span className="text-xs text-neutral-500">{c.para}</span></td>
                    <td className="py-1.5">
                      <Chip e={c.estado} t={c.estado === 'error' ? `error (${c.intentos} intentos)` : c.estado} />
                      {c.error && c.estado !== 'enviado' && <span className="ml-2 text-xs text-neutral-500">{c.error}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
