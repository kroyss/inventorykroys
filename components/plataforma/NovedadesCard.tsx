'use client'
import { Fragment, useCallback, useEffect, useState } from 'react'
import { Pliegue } from './Iconos'
import { MODULOS } from '@/lib/modulos'
import { useConfirm } from '@/components/ui/ConfirmProvider'

// Plataforma → Interno → Novedades (migración 095): lo que ven los clientes en la campana de la barra.
// Los borradores no los ve nadie; "Publicar" los muestra con el puntito a quien todavía no los vio.

interface Novedad {
  id: number; fecha: string; titulo: string; texto: string; modulo: string | null; enlace: string | null
  publicada_at: string | null
}
type Form = Omit<Novedad, 'id' | 'publicada_at'> & { id?: number }

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' })
const VACIO = (): Form => ({ fecha: hoy(), titulo: '', texto: '', modulo: null, enlace: '' })
const MODULO_CORTO: Record<string, string> = {
  preguntas: 'Preguntas / Mensajes / Calificaciones', despachos: 'Despachos', reportador: 'Reportador',
  alertas_stock: 'Stock', inventario: 'Inventario', pagos_me: 'Pagos ME', facturas: 'Facturas', finanzas: 'Finanzas',
}

export default function NovedadesCard() {
  const confirmar = useConfirm()
  const [lista, setLista] = useState<Novedad[] | null>(null)
  const [form, setForm] = useState<Form | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const cargar = useCallback(async () => {
    const r = await fetch('/api/plataforma/novedades')
    const d = await r.json().catch(() => ({}))
    if (r.ok) setLista(d.novedades); else setError(d.error ?? 'No se pudo cargar')
  }, [])
  useEffect(() => {
    let vivo = true
    fetch('/api/plataforma/novedades').then(r => r.json().then(d => ({ ok: r.ok, d }))).then(({ ok, d }) => {
      if (!vivo) return
      if (ok) setLista(d.novedades); else setError(d.error ?? 'No se pudo cargar')
    }).catch(() => { if (vivo) setError('No se pudo cargar') })
    return () => { vivo = false }
  }, [])

  const llamar = async (metodo: string, body?: unknown, query = '') => {
    setBusy(true); setError(null)
    const r = await fetch(`/api/plataforma/novedades${query}`, {
      method: metodo, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
    })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo guardar'); return false }
    await cargar()
    return true
  }
  const guardar = async () => {
    if (!form) return
    const body = { ...form, enlace: form.enlace?.trim() || null }
    if (await llamar(form.id ? 'PUT' : 'POST', body)) setForm(null)
  }

  const publicarTodas = async () => {
    const ids = (lista ?? []).filter(n => !n.publicada_at).map(n => n.id)
    if (!ids.length || !await confirmar({ title: 'Publicar borradores', message: `Se publican los ${ids.length} borradores: los clientes los verán en la campana.`, confirmText: 'Publicar' })) return
    setBusy(true); setError(null)
    for (const id of ids) {
      const r = await fetch('/api/plataforma/novedades', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, publicar: true }) })
      if (!r.ok) { setError('No se pudieron publicar todas'); break }
    }
    setBusy(false)
    await cargar()
  }

  const Fila = ({ n }: { n: Novedad }) => (
    <li className="px-4 py-3 flex flex-wrap items-start gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-72">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-texto-apagado">{fecha(n.fecha)}</span>
          <span className="font-medium text-texto">{n.titulo}</span>
          <span className="text-texto-apagado">{n.modulo ? `con ${MODULO_CORTO[n.modulo] ?? n.modulo}` : 'todas las empresas'}{n.enlace ? ` · ${n.enlace}` : ''}</span>
        </div>
        <p className="mt-1 text-sm text-texto-medio">{n.texto}</p>
      </div>
      <div className="flex items-center gap-3 text-xs">
        {n.publicada_at
          ? <button onClick={() => llamar('PUT', { id: n.id, publicar: false })} disabled={busy} className="underline text-texto-tenue hover:text-texto">Despublicar</button>
          : <button onClick={() => llamar('PUT', { id: n.id, publicar: true })} disabled={busy} className="btn-secondary text-xs px-2.5 py-1">Publicar</button>}
        <button onClick={() => setForm({ id: n.id, fecha: n.fecha, titulo: n.titulo, texto: n.texto, modulo: n.modulo, enlace: n.enlace ?? '' })}
          className="underline text-texto-tenue hover:text-texto">Editar</button>
        <button onClick={async () => { if (await confirmar({ title: 'Borrar novedad', message: `Se borra «${n.titulo}».`, confirmText: 'Borrar' })) llamar('DELETE', undefined, `?id=${n.id}`) }}
          className="underline text-texto-apagado hover:text-problema-texto">Borrar</button>
      </div>
    </li>
  )

  const borradores = (lista ?? []).filter(n => !n.publicada_at).length
  const fecha = (f: string) => f.split('-').reverse().slice(0, 2).join('/')

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-texto-fuerte">Novedades</h2>
          <p className="text-sm text-texto-tenue">
            Lo que mejoramos, en la campana de la barra de los clientes (en el celular, Más → Avisos y novedades). Cada una la ven
            solo las empresas con su módulo. Corta: una o dos líneas.{borradores ? ` · ${borradores} borrador${borradores === 1 ? '' : 'es'} sin publicar` : ''}
          </p>
        </div>
        {!form && <button onClick={() => setForm(VACIO())} className="btn-secondary text-sm">+ Nueva</button>}
      </div>
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded text-sm">{error}</div>}

      {form && (
        <div className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1"><span className="text-xs text-texto-tenue">Fecha</span>
              <input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
            </label>
            <label className="space-y-1"><span className="text-xs text-texto-tenue">Título (la sección)</span>
              <input value={form.titulo} maxLength={40} onChange={e => setForm({ ...form, titulo: e.target.value })} placeholder="Mensajes"
                className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
            </label>
            <label className="space-y-1"><span className="text-xs text-texto-tenue">Quién la ve</span>
              <select value={form.modulo ?? ''} onChange={e => setForm({ ...form, modulo: e.target.value || null })} className="w-full border border-linea-control rounded-lg px-2 py-1.5">
                <option value="">Todas las empresas</option>
                {Object.keys(MODULOS).map(m => <option key={m} value={m}>Con {MODULO_CORTO[m] ?? m}</option>)}
              </select>
            </label>
          </div>
          <label className="block space-y-1"><span className="text-xs text-texto-tenue">Texto ({form.texto.length}/280)</span>
            <textarea value={form.texto} maxLength={280} rows={2} onChange={e => setForm({ ...form, texto: e.target.value })}
              placeholder="Ahora ves la foto del producto en cada conversación." className="w-full border border-linea-control rounded-lg px-2 py-1.5" />
          </label>
          <label className="block space-y-1"><span className="text-xs text-texto-tenue">Enlace (opcional, una pantalla del sistema)</span>
            <input value={form.enlace ?? ''} onChange={e => setForm({ ...form, enlace: e.target.value })} placeholder="/mensajes"
              className="w-full sm:w-64 border border-linea-control rounded-lg px-2 py-1.5" />
          </label>
          <div className="flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="btn-ghost text-sm">Cancelar</button>
            <button onClick={guardar} disabled={busy || !form.titulo.trim() || !form.texto.trim()} className="btn-primary text-sm">
              {busy ? 'Guardando…' : form.id ? 'Guardar' : 'Guardar como borrador'}
            </button>
          </div>
        </div>
      )}

      {!lista ? !error && <p className="text-sm text-texto-apagado">Cargando…</p> : lista.length === 0 ? (
        <p className="text-sm text-texto-apagado py-6 text-center bg-tarjeta rounded-xl border border-linea">Todavía no hay novedades.</p>
      ) : (
        <div className="space-y-5">
          <Grupo titulo="Borradores" detalle="Nadie los ve todavía. Publícalos cuando estén bien."
            vacio="No hay borradores." items={lista.filter(n => !n.publicada_at)}
            accion={lista.some(n => !n.publicada_at) ? (
              <button onClick={publicarTodas} disabled={busy} className="btn-secondary text-xs px-2.5 py-1">Publicar todas</button>
            ) : null}
            fila={n => <Fila n={n} />} />
          <Grupo titulo="Publicadas" detalle="Las ven los clientes en la campana (cada una, las empresas con su módulo)."
            vacio="Ninguna publicada: los clientes verán la lista vacía."
            items={lista.filter(n => n.publicada_at)} fila={n => <Fila n={n} />} plegado />
        </div>
      )}
    </section>
  )
}

/** Un grupo (Borradores / Publicadas) con su título, cuántas hay y la lista. */
function Grupo({ titulo, detalle, vacio, items, fila, accion, plegado = false }: {
  titulo: string; detalle: string; vacio: string; items: Novedad[]; fila: (n: Novedad) => React.ReactNode; accion?: React.ReactNode
  /** Publicadas: plegadas (solo el título y cuántas); se despliegan al tocar. */
  plegado?: boolean
}) {
  const borrador = titulo === 'Borradores'
  const [abierto, setAbierto] = useState(!plegado)
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* 28-11: lo que pliega es un botón (antes un div clickeable: no andaba con teclado). */}
        {(() => {
          const cab = <>
            {plegado && <Pliegue abierto={abierto} />}
            <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${borrador ? 'text-atencion-texto-medio' : 'text-marca-texto-medio'}`}>
              <span className={`w-2 h-2 rounded-full ${borrador ? 'bg-atencion-solido-apagado' : 'bg-marca-vivo'}`} />{titulo} ({items.length})
            </span>
            <span className="text-xs text-texto-tenue">{detalle}</span>
          </>
          return plegado
            ? <button type="button" onClick={() => setAbierto(a => !a)} aria-expanded={abierto} className="flex flex-wrap items-center gap-2 text-left">{cab}</button>
            : cab
        })()}
        {accion && <span className="ml-auto">{accion}</span>}
      </div>
      {!abierto ? null : items.length === 0 ? (
        <p className="text-sm text-texto-apagado py-3 px-4 bg-tarjeta rounded-xl border border-dashed border-linea">{vacio}</p>
      ) : (
        <ul className={`bg-tarjeta rounded-xl border shadow-sm divide-y divide-linea-suave ${borrador ? 'border-atencion-linea' : 'border-marca-linea'}`}>
          {items.map(n => <Fragment key={n.id}>{fila(n)}</Fragment>)}
        </ul>
      )}
    </div>
  )
}
