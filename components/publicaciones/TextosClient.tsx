'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import Link from '@/components/ui/Link'
import { useSearchParams } from 'next/navigation'
import { caracteresNoPermitidos, limpiarTexto } from '@/lib/descripcionTexto'
import { Ventana } from '@/components/ui/Ventana'

// Textos de descripción (08-11): encabezados y pies guardados, por cuenta o para todas. Editar uno puede actualizarlo
// en ML en todas las publicaciones que lo usan (en lote). «Detectar» busca textos que ya se repiten en muchas
// descripciones para guardarlos con un clic.
interface Texto { id: number; tipo: 'encabezado' | 'condiciones' | 'pie'; nombre: string; texto: string; conexion_id: number | null; cuenta: string | null; usos: number }
interface Cuenta { id: number; nickname: string; publicaciones: number; leidas: number }
interface Candidato { tipo: 'encabezado' | 'pie'; texto: string; lineas: number; publicaciones: number }

// 03-12 (el dueño: «es confuso; con un clic ver un ejemplo y que se marque dónde va cada parte»): cómo queda una
// descripción en MercadoLibre, parte por parte, con su color. Los ejemplos se cargan con un clic y se editan.
type Tipo = 'encabezado' | 'condiciones' | 'pie'
const PARTES: { tipo: Tipo | 'producto'; titulo: string; donde: string; color: string; chip: string; ejemplo: string }[] = [
  { tipo: 'encabezado', titulo: 'Encabezado', donde: 'Arriba de todo. El mismo en muchas publicaciones.', color: 'border-info-linea-fuerte bg-info-fondo/60', chip: 'bg-info-fondo-fuerte text-info-texto-medio',
    ejemplo: '¡Gracias por visitar nuestra tienda!\nTodos nuestros productos son nuevos y se entregan en su empaque original.' },
  { tipo: 'producto', titulo: 'Descripción del producto', donde: 'La de cada publicación. Se escribe en la publicación, no aquí.', color: 'border-linea-control bg-tarjeta', chip: 'bg-relleno text-texto-medio',
    ejemplo: 'VOLTÍMETRO DIGITAL 2 VÍAS\n- Mide de 5 a 120 V\n- Pantalla LED roja\n- Fácil de instalar' },
  { tipo: 'condiciones', titulo: 'Condiciones de compra', donde: 'Después del producto. Envíos, pagos, garantía, cambios.', color: 'border-atencion-linea-fuerte bg-atencion-fondo/60', chip: 'bg-atencion-fondo-fuerte text-atencion-texto-medio',
    ejemplo: 'CONDICIONES DE COMPRA\n- Despachamos de lunes a viernes.\n- Enviamos por (tus transportistas).\n- Garantía: (cuántos días y qué cubre).' },
  { tipo: 'pie', titulo: 'Pie', donde: 'Al final de todo. Ubicación, horario, datos de la tienda.', color: 'border-bien-linea-fuerte bg-bien-fondo/60', chip: 'bg-bien-fondo-fuerte text-bien-texto-medio',
    ejemplo: 'Estamos en (tu ciudad). Horario: lunes a viernes de 8:00 a 5:00.\n¡Gracias por tu compra!' },
]
const PARTE = (t: Tipo) => PARTES.find(p => p.tipo === t)!

type Form = { id: number | null; tipo: 'encabezado' | 'condiciones' | 'pie'; nombre: string; texto: string; conexion_id: number | null; usos: number; actualizarEnML: boolean }

export default function TextosClient() {
  const confirm = useConfirm()
  const [d, setD] = useState<{ textos: Texto[]; cuentas: Cuenta[] } | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [aviso, setAviso] = useState<React.ReactNode>(null)
  const [cuentaDet, setCuentaDet] = useState<number | null>(null)
  const [cand, setCand] = useState<{ leidas: number; candidatos: Candidato[] } | null>(null)
  const [ejemplo, setEjemplo] = useState(false)

  // ?editar=ID (botón «Editar texto» del editor de publicación): abre ese texto apenas carga.
  const editar = Number(useSearchParams().get('editar')) || null
  const abierto = useRef(false)
  const cargar = useCallback(() => {
    fetch('/api/publicaciones/textos').then(r => r.json()).then(x => {
      setD({ textos: x.textos ?? [], cuentas: x.cuentas ?? [] })
      const t = editar && !abierto.current ? (x.textos as Texto[] ?? []).find(y => y.id === editar) : null
      if (t) { abierto.current = true; setForm({ id: t.id, tipo: t.tipo, nombre: t.nombre, texto: t.texto, conexion_id: t.conexion_id, usos: t.usos, actualizarEnML: t.usos > 0 }) }
    }).catch(() => setD({ textos: [], cuentas: [] }))
  }, [editar])
  useEffect(() => { cargar() }, [cargar])
  const detectar = useCallback((cuenta: number) => {
    fetch(`/api/publicaciones/textos/detectar?cuenta=${cuenta}`).then(r => r.json()).then(x => setCand({ leidas: x.leidas ?? 0, candidatos: x.candidatos ?? [] })).catch(() => setCand({ leidas: 0, candidatos: [] }))
  }, [])

  const guardar = async () => {
    if (!form) return
    setGuardando(true); setErr(null)
    try {
      const body = { tipo: form.tipo, nombre: form.nombre, texto: form.texto, conexion_id: form.conexion_id, actualizarEnML: form.actualizarEnML }
      const r = await fetch(form.id ? `/api/publicaciones/textos/${form.id}` : '/api/publicaciones/textos',
        { method: form.id ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const x = await r.json().catch(() => ({}))
      if (!r.ok) { setErr(x.error ?? 'No se pudo guardar'); return }
      setForm(null)
      setAviso(x.lote ? <>Guardado. Se está actualizando en MercadoLibre: <Link href={`/publicaciones/lotes?lote=${x.lote}`} className="underline">ver el avance</Link>.</>
        : x.separadas ? `Guardado. Se reconoció en ${x.separadas} descripciones ya leídas.` : 'Guardado.')
      cargar(); if (cuentaDet) detectar(cuentaDet)
    } finally { setGuardando(false) }
  }
  const borrar = async (t: Texto) => {
    if (!await confirm({ title: `¿Borrar «${t.nombre}»?`, message: 'En MercadoLibre no cambia nada: las publicaciones lo siguen teniendo, solo deja de estar separado.', confirmText: 'Borrar', danger: true })) return
    const r = await fetch(`/api/publicaciones/textos/${t.id}`, { method: 'DELETE' }).catch(() => null)
    if (!r?.ok) setAviso((await r?.json().catch(() => null))?.error ?? 'No se pudo borrar: inténtalo de nuevo.')
    cargar()
  }
  const leer = async (cuenta: number) => {
    const r = await fetch('/api/publicaciones/textos/detectar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cuenta }) })
    const x = await r.json().catch(() => ({}))
    setAviso(x.nada ? 'Ya están todas leídas (de las últimas 12 horas).'
      : x.lote ? <>Leyendo las descripciones (solo lee, no cambia nada en ML). Tarda unos minutos: <Link href={`/publicaciones/lotes?lote=${x.lote}`} className="underline">ver el avance</Link>; después vuelve a «Buscar repetidos».</> : x.error ?? 'No se pudo')
  }

  if (!d) return <div className="h-40 rounded-xl border border-linea bg-suave animate-pulse" />
  const malos = form ? caracteresNoPermitidos(form.texto) : []
  const nuevo = (tipo: 'encabezado' | 'condiciones' | 'pie', texto = '', conexion_id: number | null = null, nombre = '') =>
    setForm({ id: null, tipo, nombre, texto, conexion_id, usos: 0, actualizarEnML: false })

  return (
    <div className="space-y-4">
      {aviso && <div className="text-sm bg-bien-fondo border border-bien-linea text-bien-texto-medio rounded-lg px-3 py-2 flex justify-between gap-2"><span>{aviso}</span><button type="button" onClick={() => setAviso(null)}>✕</button></div>}

      <section className="flex flex-col gap-3 rounded-xl border border-linea bg-tarjeta p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-semibold text-texto-fuerte">Cómo queda la descripción en MercadoLibre</h2>
          <p className="text-xs text-texto-tenue">Se arma en 4 partes, siempre en este orden. Aquí guardas las que se repiten en muchas publicaciones.</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {PARTES.map((p, i) => <span key={p.tipo} className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${p.chip}`}>{i + 1}. {p.titulo}</span>)}
          </div>
        </div>
        <button type="button" onClick={() => setEjemplo(true)} className="btn-primary shrink-0 text-sm">Ver ejemplo</button>
      </section>

      {(['encabezado', 'condiciones', 'pie'] as const).map(tipo => {
        const lista = d.textos.filter(t => t.tipo === tipo)
        return (
          <section key={tipo} className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-start gap-2 font-semibold text-texto-fuerte"><span className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${PARTE(tipo).chip}`}>{tipo === 'encabezado' ? '1' : tipo === 'condiciones' ? '3' : '4'}</span>{tipo === 'pie' ? 'Pies (al final)' : tipo === 'condiciones' ? 'Condiciones de compra (después del producto, antes del pie)' : 'Encabezados (arriba de la descripción)'}</h2>
                <p className="text-xs text-texto-tenue">{tipo === 'pie' ? 'Ubicación, horario, datos de la tienda…' : tipo === 'condiciones' ? 'Envíos, montos mínimos, formas de pago, garantía, cambios…' : 'Saludo o datos que van antes de la descripción del producto.'}</p>
              </div>
              <button type="button" onClick={() => nuevo(tipo)} className="btn-secondary !px-3 !py-1.5">+ Nuevo</button>
            </div>
            {!lista.length ? (
              <p className="text-sm text-texto-tenue">{tipo === 'condiciones' ? 'Ningunas todavía.' : 'Ninguno todavía.'}{' '}
                <button type="button" onClick={() => nuevo(tipo, PARTE(tipo).ejemplo, null, `Ejemplo de ${PARTE(tipo).titulo.toLowerCase()}`)} className="font-medium text-info-texto hover:underline">Empezar con un ejemplo</button></p>
            ) : (
              <ul className="divide-y divide-linea-suave">
                {lista.map(t => (
                  <li key={t.id} className="py-2 flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-texto-fuerte">{t.nombre} <span className="text-xs font-normal text-texto-tenue">· {t.cuenta ?? 'todas las cuentas'} · lo usan {t.usos}</span></p>
                      <p className="text-xs text-texto-tenue whitespace-pre-wrap line-clamp-3">{t.texto}</p>
                    </div>
                    <div className="flex gap-2 text-xs">
                      <button type="button" onClick={() => setForm({ id: t.id, tipo: t.tipo, nombre: t.nombre, texto: t.texto, conexion_id: t.conexion_id, usos: t.usos, actualizarEnML: t.usos > 0 })} className="px-2.5 py-1 rounded-lg border border-linea-control bg-tarjeta text-texto-medio hover:bg-relleno">Editar</button>
                      <button type="button" onClick={() => borrar(t)} className="px-2.5 py-1 rounded-lg border border-problema-linea bg-tarjeta text-problema-texto hover:bg-problema-fondo">Borrar</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}

      <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
        <div>
          <h2 className="font-semibold text-texto-fuerte">Detectar textos repetidos</h2>
          <p className="text-xs text-texto-tenue">Busca lo que ya está pegado igual al final (o al principio) de muchas descripciones, para guardarlo como pie o encabezado. Primero hay que leer las descripciones de la cuenta (solo lee).</p>
        </div>
        <div className="space-y-2">
          {d.cuentas.map(c => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 text-sm">
              <span className="font-medium w-32">{c.nickname}</span>
              <span className="text-xs text-texto-tenue">{c.leidas.toLocaleString('es-VE')} de {c.publicaciones.toLocaleString('es-VE')} descripciones leídas</span>
              <button type="button" onClick={() => leer(c.id)} className="text-xs px-2 py-1 rounded border border-linea-control">Leer descripciones</button>
              <button type="button" onClick={() => { setCuentaDet(c.id); setCand(null); detectar(c.id) }} disabled={!c.leidas} className="text-xs px-2 py-1 rounded border border-linea-control disabled:opacity-40">Buscar repetidos</button>
            </div>
          ))}
        </div>
        {cuentaDet && (!cand ? <p className="text-sm text-texto-tenue">Buscando…</p> : !cand.candidatos.length ? (
          <p className="text-sm text-texto-tenue">No se encontraron textos repetidos nuevos en {cand.leidas} descripciones.</p>
        ) : (
          <ul className="space-y-2">
            {cand.candidatos.map((c, i) => (
              <li key={i} className="rounded-lg border border-linea p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-texto-suave"><b>{c.tipo === 'pie' ? 'Final' : 'Inicio'}</b> igual en {c.publicaciones} publicaciones · {c.lineas} líneas</span>
                  <button type="button" onClick={() => nuevo(c.tipo, c.texto, cuentaDet)} className="text-xs px-2 py-1 rounded border border-info-linea-media text-info-texto">Guardar como {c.tipo === 'pie' ? 'pie o condiciones' : c.tipo}</button>
                </div>
                <p className="text-xs text-texto-suave whitespace-pre-wrap max-h-28 overflow-y-auto bg-suave rounded px-2 py-1">{c.texto}</p>
              </li>
            ))}
          </ul>
        ))}
      </section>

      {ejemplo && (
        <Ventana titulo="Ejemplo: así se ve la descripción en MercadoLibre" onCerrar={() => setEjemplo(false)} ancha>
          <p className="text-xs text-texto-tenue">El comprador ve todo junto, como un solo texto. Aquí cada parte va marcada con su color para que veas dónde va. Donde ya tienes uno guardado, se muestra el tuyo.</p>
          <ol className="space-y-2">
            {PARTES.map((p, i) => {
              const tuyo = p.tipo === 'producto' ? null : d.textos.find(t => t.tipo === p.tipo)
              return (
                <li key={p.tipo} className={`rounded-lg border border-l-4 p-3 ${p.color}`}>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${p.chip}`}>{i + 1}. Aquí va{p.tipo === 'condiciones' ? 'n' : ''} {p.tipo === 'condiciones' ? 'las condiciones de compra' : p.tipo === 'pie' ? 'el pie' : p.tipo === 'encabezado' ? 'el encabezado' : 'la descripción del producto'}</span>
                      {tuyo && <span className="text-[11px] text-texto-tenue">tu texto «{tuyo.nombre}»</span>}
                    </span>
                    {p.tipo !== 'producto' && !tuyo && (
                      <button type="button" onClick={() => { setEjemplo(false); nuevo(p.tipo as Tipo, p.ejemplo, null, `Ejemplo de ${p.titulo.toLowerCase()}`) }}
                        className="rounded-lg border border-linea-control bg-tarjeta px-2.5 py-1 text-xs font-medium text-texto-medio hover:bg-relleno">Usar este ejemplo</button>
                    )}
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-texto">{tuyo ? tuyo.texto : p.ejemplo}</p>
                  <p className="mt-1.5 text-[11px] text-texto-tenue">{p.donde}</p>
                </li>
              )
            })}
          </ol>
          <div className="flex justify-end"><button type="button" onClick={() => setEjemplo(false)} className="btn-secondary text-sm">Cerrar</button></div>
        </Ventana>
      )}

      {form && (
        <div className="fixed inset-0 z-50 bg-velo/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => !guardando && setForm(null)}>
          <div className="bg-tarjeta w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl p-5 space-y-3 max-h-[88vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <h3 className="font-semibold text-texto-fuerte">{form.id ? 'Editar texto' : 'Nuevo texto'}</h3>
            <div className="flex flex-wrap items-center gap-2"><span className="text-xs font-medium text-texto-suave">Va como</span>
              {(['encabezado', 'condiciones', 'pie'] as const).map(t => <button key={t} type="button" disabled={!!form.id} onClick={() => setForm({ ...form, tipo: t })}
                className={`px-2.5 py-1 rounded-lg border text-xs disabled:cursor-default ${form.tipo === t ? 'bg-principal text-sobre-principal border-principal' : 'border-linea-control bg-tarjeta text-texto-medio hover:bg-relleno disabled:opacity-40'}`}>
                {t === 'encabezado' ? 'Encabezado' : t === 'condiciones' ? 'Condiciones de compra' : 'Pie'}</button>)}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm"><span className="text-xs font-medium text-texto-suave">Nombre</span>
                <input value={form.nombre} maxLength={60} onChange={e => setForm({ ...form, nombre: e.target.value })} className="mt-1 w-full rounded-lg border border-linea-control px-3 py-1.5 text-sm" /></label>
              <label className="block text-sm"><span className="text-xs font-medium text-texto-suave">Para</span>
                <select value={form.conexion_id ?? ''} onChange={e => setForm({ ...form, conexion_id: e.target.value ? Number(e.target.value) : null })} className="mt-1 w-full rounded-lg border border-linea-control px-3 py-1.5 text-sm bg-tarjeta">
                  <option value="">Todas las cuentas</option>
                  {d.cuentas.map(c => <option key={c.id} value={c.id}>Solo {c.nickname}</option>)}
                </select></label>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-texto-suave">Texto <span className="font-normal text-texto-tenue">· {PARTE(form.tipo).donde}</span></span>
                {!form.texto.trim() && <button type="button" onClick={() => setForm({ ...form, texto: PARTE(form.tipo).ejemplo, nombre: form.nombre || `Ejemplo de ${PARTE(form.tipo).titulo.toLowerCase()}` })} className="shrink-0 text-xs font-medium text-info-texto hover:underline">Cargar un ejemplo</button>}
              </div>
              <textarea rows={10} value={form.texto} onChange={e => setForm({ ...form, texto: e.target.value })} className={`w-full rounded-lg border border-l-4 border-linea-control px-3 py-2 text-sm ${PARTE(form.tipo).color.split(' ')[0]}`} />
            </div>
            {malos.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-atencion-fondo border border-atencion-linea text-atencion-texto-medio rounded-lg px-3 py-2">
                <span>MercadoLibre no acepta: <b className="tracking-widest">{malos.join(' ')}</b></span>
                <button type="button" onClick={() => setForm({ ...form, texto: limpiarTexto(form.texto) })} className="px-2 py-1 rounded border border-atencion-linea-media bg-tarjeta">Quitarlos</button>
              </div>
            )}
            {form.id && form.usos > 0 && (
              <label className="flex gap-2 text-sm"><input type="checkbox" checked={form.actualizarEnML} onChange={e => setForm({ ...form, actualizarEnML: e.target.checked })} />
                <span>Actualizarlo también en MercadoLibre en las {form.usos} publicaciones que lo usan (activas y pausadas; se manda de a poco)</span></label>
            )}
            {err && <p className="text-xs text-problema-texto">{err}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} disabled={guardando} className="btn-secondary !px-3 !py-1.5">Cancelar</button>
              <button type="button" onClick={guardar} disabled={guardando || !form.nombre.trim() || !form.texto.trim() || malos.length > 0} className="btn-primary text-sm">{guardando ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
