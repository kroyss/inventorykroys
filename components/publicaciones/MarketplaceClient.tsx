'use client'
// Publicaciones → Marketplace (10-12, pedido del dueño; mig. 221, lib/marketplaceFB.ts, API /api/marketplace).
// Llevar publicaciones de ML a Facebook Marketplace. Meta no tiene API para eso: la extensión «Asistente de Marketplace»
// (tools/asistente-marketplace) llena el formulario de Facebook en este Chrome y la persona toca Publicar. Sin la
// extensión, cada campo tiene «Copiar». Se avisa cuando una publicada se agota en ML (hay que quitarla en Facebook).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { EncabezadoInfo } from '@/components/ui/Info'
import { Ventana } from '@/components/ui/Ventana'
import { vistoNuevo } from '@/components/ui/Nuevo'
import { ZIP_ASISTENTE } from '@/lib/asistenteMarketplace'
import type { MarketplaceRespuesta } from '@/app/api/marketplace/route'
import type { Candidata, EstadoFB, FilaFB, LlenadoFB } from '@/lib/marketplaceFB'

const FUENTE = 'ecd-asistente-marketplace'
const ZIP = ZIP_ASISTENTE
const num = (n: number | null | undefined, moneda?: string | null) => n == null ? '—'
  : `${moneda === 'USD' || !moneda ? '$' : moneda + ' '}${n.toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
const fecha = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' }) : ''

type Filtro = 'por_publicar' | 'publicadas' | 'quitadas'
const FILTROS: { k: Filtro; t: string; de: EstadoFB[] }[] = [
  { k: 'por_publicar', t: 'Por publicar', de: ['borrador', 'abierto'] },
  { k: 'publicadas', t: 'Publicadas', de: ['publicado'] },
  { k: 'quitadas', t: 'Quitadas', de: ['quitado'] },
]
const ESTADO: Record<EstadoFB, { t: string; c: string }> = {
  borrador: { t: 'Borrador', c: 'bg-relleno text-texto-medio' },
  abierto: { t: 'Abierto en Facebook', c: 'bg-info-fondo text-info-texto' },
  publicado: { t: 'Publicada', c: 'bg-bien-fondo text-bien-texto' },
  quitado: { t: 'Quitada', c: 'bg-relleno text-texto-tenue' },
}
const NOMBRE_OK: Record<string, string> = { titulo: 'título', precio: 'precio', descripcion: 'descripción', fotos: 'fotos' }

const BTN = 'inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50'
const B = {
  primario: `${BTN} border-facebook bg-facebook text-sobre-color hover:bg-facebook-hover`,
  verde: `${BTN} border-bien-solido bg-bien-solido text-sobre-color hover:bg-bien-solido-fuerte`,
  ambar: `${BTN} border-atencion-linea-media bg-atencion-fondo text-atencion-texto-medio hover:bg-atencion-fondo-fuerte`,
  normal: `${BTN} border-linea-control bg-tarjeta text-texto-medio hover:bg-suave`,
  rojo: `${BTN} border-problema-linea bg-problema-fondo text-problema-texto hover:bg-problema-fondo-fuerte`,
}

export default function MarketplaceClient({ inicial, itemInicial }: { inicial: MarketplaceRespuesta | null; itemInicial: string | null }) {
  const confirm = useConfirm()
  const [filas, setFilas] = useState<FilaFB[]>(inicial?.filas ?? [])
  const [cargando, setCargando] = useState(!inicial)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('por_publicar')
  const [extension, setExtension] = useState<'buscando' | 'no' | string>('buscando')   // string = versión
  const [editando, setEditando] = useState<FilaFB | null>(null)
  const [publicando, setPublicando] = useState<FilaFB | null>(null)
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [verAyuda, setVerAyuda] = useState(false)
  const pendientes = useRef(new Set<number>())   // llenados pedidos a la extensión que todavía no contestaron

  useEffect(() => { vistoNuevo('marketplace') }, [])

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/marketplace')
      const d = await r.json()
      if (!r.ok) throw new Error(d.error ?? 'No se pudo cargar')
      setFilas(d.filas)
      setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar') }
    finally { setCargando(false) }
  }, [])
  // Si el servidor no alcanzó a traer la lista (deApi corta a los 2,5 s), se pide desde aquí.
  useEffect(() => {
    if (inicial) return
    const t = setTimeout(cargar, 0)
    return () => clearTimeout(t)
  }, [inicial, cargar])

  const guardar = useCallback(async (id: number, cambios: Record<string, unknown>) => {
    const r = await fetch(`/api/marketplace/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? 'No se pudo guardar')
  }, [])

  // ── La extensión: avisa que está («listo») y devuelve lo que llenó en Facebook («resultado»). ──
  useEffect(() => {
    const oir = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== location.origin) return
      const m = e.data
      if (!m || m.fuente !== FUENTE) return
      if (m.tipo === 'listo') setExtension(String(m.version ?? '?'))
      if (m.tipo === 'resultado' && Number.isInteger(m.id)) {
        pendientes.current.delete(m.id)
        if (m.error) {
          setAviso(`El asistente no pudo llenar el formulario: ${m.error}`)
          console.error('[marketplace] asistente', m.error)
          return
        }
        const l = m.llenado as Omit<LlenadoFB, 'at'> | undefined
        if (!l) return
        guardar(m.id, { llenado: { ok: l.ok ?? [], fallo: l.fallo ?? [], fotos: l.fotos ?? 0, fotosFallidas: l.fotosFallidas ?? 0, version: l.version ?? null } })
          .then(cargar)
          .catch(err => setAviso(`Se llenó en Facebook, pero no se guardó el resultado aquí: ${err.message}`))
        setAviso(l.fallo?.length
          ? `En Facebook no se pudo: ${l.fallo.join(' · ')}. Lo demás quedó lleno.`
          : 'Listo: el formulario de Facebook quedó lleno. Elige categoría y estado, toca Publicar y vuelve aquí a «Ya lo publiqué».')
      }
    }
    window.addEventListener('message', oir)
    window.postMessage({ fuente: 'ecd', tipo: 'hola' }, location.origin)
    const t = setTimeout(() => setExtension(v => v === 'buscando' ? 'no' : v), 1500)
    return () => { window.removeEventListener('message', oir); clearTimeout(t) }
  }, [guardar, cargar])

  const abrirEnFacebook = async (f: FilaFB) => {
    if (extension === 'no' || extension === 'buscando') { setVerAyuda(true); return }
    setOcupado(f.id); setAviso(null)
    try {
      await guardar(f.id, { accion: 'abierto' })
      pendientes.current.add(f.id)
      window.postMessage({ fuente: 'ecd', tipo: 'llenar', id: f.id,
        datos: { titulo: f.titulo, precio: f.precio, descripcion: f.descripcion, fotos: f.fotos } }, location.origin)
      setAviso('Abriendo Facebook… (se abre en otra pestaña; espera a que se llene)')
      setTimeout(() => {
        if (pendientes.current.has(f.id)) {
          pendientes.current.delete(f.id)
          setAviso('El asistente no contestó en 90 s. Revisa la pestaña de Facebook: si no se llenó, usa los botones Copiar (Editar).')
        }
      }, 90_000)
      await cargar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }

  const accion = async (f: FilaFB, cambios: Record<string, unknown>, ok?: string) => {
    setOcupado(f.id); setAviso(null)
    try { await guardar(f.id, cambios); await cargar(); if (ok) setAviso(ok) }
    catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }

  const borrar = async (f: FilaFB) => {
    const publicada = f.estado === 'publicado'
    if (!await confirm({ title: publicada ? '¿Borrarla del sistema?' : '¿Borrar este borrador?', confirmText: 'Borrar', danger: true,
      message: publicada ? 'En Facebook sigue publicada: quítala allá a mano.' : 'Se borra solo del sistema.' })) return
    setOcupado(f.id); setAviso(null)
    try {
      const r = await fetch(`/api/marketplace/${f.id}`, { method: 'DELETE' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error ?? 'No se pudo borrar')
      await cargar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'No se pudo') }
    finally { setOcupado(null) }
  }

  const llevar = async (itemId: string) => {
    setAviso(null)
    const r = await fetch('/api/marketplace', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item_id: itemId }) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? 'No se pudo armar el borrador')
    const r2 = await fetch('/api/marketplace')
    const d2 = await r2.json()
    if (r2.ok) {
      setFilas(d2.filas)
      setFiltro('por_publicar')
      const nueva = (d2.filas as FilaFB[]).find(x => x.id === d.id)
      if (nueva) setEditando(nueva)
      if (d.yaEstaba) setAviso('Esa publicación ya estaba en Marketplace: te abro la que hay.')
    }
  }

  const agotadas = useMemo(() => filas.filter(f => f.agotada), [filas])
  const conteo = useMemo(() => Object.fromEntries(FILTROS.map(x => [x.k, filas.filter(f => x.de.includes(f.estado)).length])) as Record<Filtro, number>, [filas])
  const visibles = useMemo(() => filas.filter(f => FILTROS.find(x => x.k === filtro)!.de.includes(f.estado)), [filas, filtro])

  return (
    <div className="space-y-4">
      <EncabezadoInfo
        title="Marketplace de Facebook"
        subtitle="Lleva tus publicaciones de MercadoLibre a Facebook Marketplace: el asistente llena el formulario y tú publicas."
        info={<div className="space-y-2 text-sm">
          <p>Facebook no deja publicar en Marketplace desde otros sistemas. Por eso el <b>Asistente de Marketplace</b> (una
            extensión de Chrome) abre Facebook con tu sesión y llena <b>título, precio, descripción y fotos</b> con lo que
            preparas aquí. Tú eliges <b>categoría y estado</b> y tocas <b>Publicar</b>: nunca publica solo.</p>
          <p>El precio sale del de MercadoLibre; en Marketplace no pagas comisión, así que puedes bajarlo. Facebook usa
            precios enteros: el asistente lo redondea. La moneda la pone tu cuenta de Facebook: revísala.</p>
          <p>Cuando una publicada se agota en MercadoLibre, sale arriba en rojo para que la quites en Facebook.</p>
          <p className="text-texto-tenue">En prueba: solo tu empresa.</p>
        </div>}
      />

      <EstadoExtension extension={extension} onAyuda={() => setVerAyuda(true)} />

      {aviso && (
        <div className="flex items-start justify-between gap-3 rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte" role="status">
          <span>{aviso}</span>
          <button onClick={() => setAviso(null)} className="text-info-texto hover:text-info-texto-fuerte" aria-label="Cerrar aviso">×</button>
        </div>
      )}
      {error && <div className="rounded-lg border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error} · <button onClick={cargar} className="font-medium underline">Reintentar</button></div>}

      {agotadas.length > 0 && (
        <div className="rounded-xl border border-problema-linea-media bg-problema-fondo p-3">
          <p className="text-sm font-semibold text-problema-texto-medio">{agotadas.length === 1 ? '1 publicación se agotó' : `${agotadas.length} publicaciones se agotaron`} en MercadoLibre y sigue{agotadas.length === 1 ? '' : 'n'} en Facebook</p>
          <p className="mb-2 text-sm text-problema-texto">Quítala{agotadas.length === 1 ? '' : 's'} (o márcala{agotadas.length === 1 ? '' : 's'} vendida{agotadas.length === 1 ? '' : 's'}) en Facebook para no vender lo que no tienes, y toca «Ya la quité».</p>
          <ul className="space-y-1.5">
            {agotadas.map(f => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-problema-texto-fuerte">{f.titulo}</span>
                <span className="text-xs text-problema-texto-suave">{f.ml_estado && f.ml_estado !== 'active' ? 'Pausada o cerrada en ML' : 'Sin stock en ML'}</span>
                {f.fb_url && <a href={f.fb_url} target="_blank" rel="noreferrer" className={B.normal}>Abrir en Facebook ↗</a>}
                <button disabled={ocupado === f.id} onClick={() => accion(f, { accion: 'quitado' }, 'Marcada como quitada.')} className={B.ambar}>Ya la quité</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Buscador itemInicial={itemInicial} onLlevar={llevar} />

      <div className="flex flex-wrap gap-2">
        {FILTROS.map(x => (
          <button key={x.k} onClick={() => setFiltro(x.k)}
            className={`rounded-full border px-3 py-1 text-sm ${filtro === x.k ? 'border-principal bg-principal text-sobre-principal' : 'border-linea bg-tarjeta text-texto-suave hover:border-linea-control'}`}>
            {x.t} <span className={filtro === x.k ? 'text-texto-minimo' : 'text-texto-apagado'}>{conteo[x.k]}</span>
          </button>
        ))}
      </div>

      {cargando ? <p className="text-sm text-texto-tenue">Cargando…</p>
        : visibles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-linea-control p-6 text-center text-sm text-texto-tenue">
            {filtro === 'por_publicar' ? 'Nada por publicar. Busca una publicación arriba y tócala para llevarla a Marketplace.'
              : filtro === 'publicadas' ? 'Todavía no marcaste ninguna como publicada.' : 'Ninguna quitada.'}
          </div>
        ) : (
          <ul className="divide-y divide-linea-suave rounded-xl border border-linea bg-tarjeta">
            {visibles.map(f => (
              <Fila key={f.id} f={f} ocupado={ocupado === f.id}
                onEditar={() => setEditando(f)}
                onAbrir={() => abrirEnFacebook(f)}
                onPublicado={() => setPublicando(f)}
                onQuitar={() => accion(f, { accion: 'quitado' }, 'Marcada como quitada.')}
                onVolver={() => llevar(f.item_id).catch(e => setAviso(e.message))}
                onBorrar={() => borrar(f)} />
            ))}
          </ul>
        )}

      {editando && <Editor f={editando} onCerrar={() => setEditando(null)}
        onGuardado={async () => { setEditando(null); await cargar(); setAviso('Borrador guardado.') }} guardar={guardar} />}
      {publicando && <Publicado f={publicando} onCerrar={() => setPublicando(null)}
        onListo={async (url) => { const f = publicando; setPublicando(null); await accion(f, { accion: 'publicado', fb_url: url }, 'Marcada como publicada. Si se agota en MercadoLibre, te avisamos aquí.') }} />}
      {verAyuda && <AyudaInstalar onCerrar={() => setVerAyuda(false)} />}
    </div>
  )
}

function EstadoExtension({ extension, onAyuda }: { extension: string; onAyuda: () => void }) {
  if (extension === 'buscando') return null
  if (extension === 'no') return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-atencion-linea-media bg-atencion-fondo p-3">
      <div className="text-sm text-atencion-texto-fuerte">
        <p className="font-semibold">Falta el Asistente de Marketplace en este Chrome</p>
        <p>Sin él, puedes copiar cada campo a mano desde «Editar».</p>
      </div>
      <button onClick={onAyuda} className={B.ambar}>Cómo instalarlo</button>
    </div>
  )
  return <p className="text-xs text-bien-texto">✓ Asistente de Marketplace instalado (versión {extension}). Ten iniciada tu sesión de Facebook en este Chrome.</p>
}

function Fila({ f, ocupado, onEditar, onAbrir, onPublicado, onQuitar, onVolver, onBorrar }: {
  f: FilaFB; ocupado: boolean; onEditar: () => void; onAbrir: () => void; onPublicado: () => void; onQuitar: () => void; onVolver: () => void; onBorrar: () => void
}) {
  const e = ESTADO[f.estado]
  return (
    <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {f.fotos[0]
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={f.fotos[0]} alt="" className="h-14 w-14 shrink-0 rounded-lg border border-linea object-cover" />
          : <div className="h-14 w-14 shrink-0 rounded-lg bg-relleno" />}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-texto-fuerte">{f.titulo}</p>
          <p className="text-xs text-texto-tenue">
            {num(f.precio, f.moneda)} · {f.fotos.length} foto{f.fotos.length === 1 ? '' : 's'}
            {f.cuenta && <> · {f.cuenta}</>} · <a href={f.ml_permalink ?? '#'} target="_blank" rel="noreferrer" className="hover:underline">{f.item_id}</a>
            {f.ml_disponible != null && <> · {f.ml_disponible > 0 ? `${f.ml_disponible} disp. en ML` : <span className="text-problema-texto-suave">sin stock en ML</span>}</>}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-xs ${e.c}`}>{e.t}{f.estado === 'publicado' && f.publicado_at ? ` · ${fecha(f.publicado_at)}` : ''}</span>
            {f.agotada && <span className="rounded-full bg-problema-fondo-fuerte px-2 py-0.5 text-xs text-problema-texto">Agotada en ML</span>}
            {f.llenado && f.estado !== 'publicado' && f.estado !== 'quitado' && (
              <span className={`text-xs ${f.llenado.fallo.length ? 'text-atencion-texto' : 'text-texto-tenue'}`}
                title={f.llenado.fallo.join('\n') || undefined}>
                Asistente: llenó {f.llenado.ok.map(k => NOMBRE_OK[k] ?? k).join(', ') || 'nada'}
                {f.llenado.fallo.length > 0 && ` · no pudo ${f.llenado.fallo.length}`}
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 sm:justify-end">
        {(f.estado === 'borrador' || f.estado === 'abierto') && <>
          <button disabled={ocupado} onClick={onAbrir} className={B.primario}>{f.estado === 'abierto' ? 'Volver a llenar' : 'Abrir en Facebook y llenar'}</button>
          <button disabled={ocupado} onClick={onEditar} className={B.normal}>Editar</button>
          <button disabled={ocupado} onClick={onPublicado} className={B.verde}>Ya lo publiqué</button>
          <button disabled={ocupado} onClick={onBorrar} className={B.rojo}>Borrar</button>
        </>}
        {f.estado === 'publicado' && <>
          {f.fb_url && <a href={f.fb_url} target="_blank" rel="noreferrer" className={B.normal}>Ver en Facebook ↗</a>}
          <button disabled={ocupado} onClick={onQuitar} className={B.ambar}>Ya la quité</button>
        </>}
        {f.estado === 'quitado' && <>
          <button disabled={ocupado} onClick={onVolver} className={B.normal}>Volver a llevar</button>
          <button disabled={ocupado} onClick={onBorrar} className={B.rojo}>Borrar</button>
        </>}
      </div>
    </li>
  )
}

function Buscador({ itemInicial, onLlevar }: { itemInicial: string | null; onLlevar: (item: string) => Promise<void> }) {
  const [texto, setTexto] = useState(itemInicial ?? '')
  const [lista, setLista] = useState<Candidata[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [llevando, setLlevando] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const t = texto.trim()
    if (t.length < 2) return
    const c = new AbortController()
    const reloj = setTimeout(async () => {
      setBuscando(true); setError(null)
      try {
        const r = await fetch(`/api/marketplace?buscar=${encodeURIComponent(t)}`, { signal: c.signal })
        const d = await r.json()
        if (!r.ok) throw new Error(d.error ?? 'No se pudo buscar')
        setLista(d.candidatas)
      } catch (e) { if (!c.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo buscar') }
      finally { if (!c.signal.aborted) setBuscando(false) }
    }, 300)
    return () => { clearTimeout(reloj); c.abort() }
  }, [texto])

  const llevar = async (item: string) => {
    setLlevando(item); setError(null)
    try { await onLlevar(item); setTexto(''); setLista(null) }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo') }
    finally { setLlevando(null) }
  }

  return (
    <div className="rounded-xl border border-linea bg-tarjeta p-3">
      <label className="text-sm font-medium text-texto" htmlFor="mk-buscar">Llevar una publicación a Marketplace</label>
      <input id="mk-buscar" value={texto} onChange={e => setTexto(e.target.value)} placeholder="Busca por título o código (MLV…)"
        className="mt-1.5 w-full rounded-lg border border-linea-control px-3 py-2 text-sm focus:border-linea-intensa focus:outline-none" />
      <p className="mt-1 text-xs text-texto-tenue">Solo publicaciones activas y con stock que todavía no están en Marketplace.</p>
      {error && <p className="mt-2 text-sm text-problema-texto-suave">{error}</p>}
      {buscando && <p className="mt-2 text-sm text-texto-tenue">Buscando…</p>}
      {lista && !buscando && texto.trim().length >= 2 && (lista.length === 0
        ? <p className="mt-2 text-sm text-texto-tenue">No hay publicaciones activas con stock con ese nombre (o ya están en Marketplace).</p>
        : <ul className="mt-2 max-h-72 divide-y divide-linea-suave overflow-y-auto rounded-lg border border-linea-suave">
          {lista.map(c => (
            <li key={c.item_id} className="flex flex-wrap items-center gap-2 px-2 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-texto-fuerte">{c.titulo}</span>
                <span className="text-xs text-texto-tenue">{num(c.precio, c.moneda)} · {c.disponible} disp. · {c.cuenta} · {c.item_id}</span>
              </span>
              <button disabled={llevando != null} onClick={() => llevar(c.item_id)} className={B.normal}>
                {llevando === c.item_id ? 'Armando…' : 'Llevar →'}
              </button>
            </li>
          ))}
        </ul>)}
    </div>
  )
}

function Copiar({ texto, que }: { texto: string; que: string }) {
  const [hecho, setHecho] = useState<'si' | 'no' | null>(null)
  return (
    <button type="button" onClick={() => navigator.clipboard.writeText(texto).then(() => setHecho('si'), () => setHecho('no'))}
      className="text-xs font-medium text-texto-suave hover:text-texto-fuerte">
      {hecho === 'si' ? '✓ Copiado' : hecho === 'no' ? 'No se pudo copiar' : `Copiar ${que}`}
    </button>
  )
}

function Editor({ f, onCerrar, onGuardado, guardar }: {
  f: FilaFB; onCerrar: () => void; onGuardado: () => Promise<void>; guardar: (id: number, c: Record<string, unknown>) => Promise<void>
}) {
  const [titulo, setTitulo] = useState(f.titulo)
  const [precio, setPrecio] = useState(String(f.precio))
  const [descripcion, setDescripcion] = useState(f.descripcion)
  const [fotos, setFotos] = useState(f.fotos)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const p = Number(precio.replace(',', '.'))

  const mover = (i: number, d: -1 | 1) => setFotos(v => { const n = [...v]; const j = i + d; if (j < 0 || j >= n.length) return v; [n[i], n[j]] = [n[j], n[i]]; return n })
  const enviar = async () => {
    if (!titulo.trim()) { setError('Falta el título'); return }
    if (!(p > 0)) { setError('El precio tiene que ser mayor que 0'); return }
    setGuardando(true); setError(null)
    try { await guardar(f.id, { titulo: titulo.trim(), precio: p, descripcion, fotos }); await onGuardado() }
    catch (e) { setError(e instanceof Error ? e.message : 'No se pudo guardar') }
    finally { setGuardando(false) }
  }

  return (
    <Ventana titulo="Borrador para Marketplace" onCerrar={onCerrar} ancha>
      <div className="space-y-3 text-sm">
        <div>
          <div className="flex items-center justify-between"><label className="font-medium" htmlFor="mk-titulo">Título</label><Copiar texto={titulo} que="título" /></div>
          <input id="mk-titulo" value={titulo} maxLength={100} onChange={e => setTitulo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-linea-control px-3 py-2" />
          <p className="mt-0.5 text-right text-xs text-texto-apagado">{titulo.length}/100</p>
        </div>
        <div>
          <div className="flex items-center justify-between"><label className="font-medium" htmlFor="mk-precio">Precio</label><Copiar texto={String(Math.round(p || 0))} que="precio" /></div>
          <input id="mk-precio" inputMode="decimal" value={precio} onChange={e => setPrecio(e.target.value)}
            className="mt-1 w-40 rounded-lg border border-linea-control px-3 py-2" />
          <p className="mt-1 text-xs text-texto-tenue">
            En MercadoLibre: {num(f.ml_precio ?? f.precio, f.moneda)}. En Marketplace no pagas comisión de ML: puedes bajarlo.
            Facebook usa precios enteros{p > 0 && p !== Math.round(p) ? ` (quedará ${Math.round(p)})` : ''}; la moneda la pone tu cuenta de Facebook.
          </p>
        </div>
        <div>
          <div className="flex items-center justify-between"><label className="font-medium" htmlFor="mk-desc">Descripción</label><Copiar texto={descripcion} que="descripción" /></div>
          <textarea id="mk-desc" value={descripcion} maxLength={5000} rows={8} onChange={e => setDescripcion(e.target.value)}
            className="mt-1 w-full rounded-lg border border-linea-control px-3 py-2" />
          <p className="mt-0.5 flex justify-between text-xs text-texto-apagado">
            <span>Quita lo que es solo de MercadoLibre (MercadoEnvíos, reputación, «compra ya»…).</span><span>{descripcion.length}/5000</span>
          </p>
        </div>
        <div>
          <p className="font-medium">Fotos <span className="font-normal text-texto-tenue">({fotos.length} de máx. 10 · la primera es la portada)</span></p>
          {fotos.length === 0 ? <p className="mt-1 text-xs text-atencion-texto">Sin fotos: en Facebook tendrás que subirlas a mano.</p> : (
            <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {fotos.map((u, i) => (
                <li key={u} className="relative rounded-lg border border-linea p-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt={`Foto ${i + 1}`} className="aspect-square w-full rounded object-cover" />
                  <div className="mt-1 flex justify-between">
                    <button type="button" disabled={i === 0} onClick={() => mover(i, -1)} className="px-1 text-texto-suave disabled:opacity-30" aria-label="Mover a la izquierda">←</button>
                    <button type="button" onClick={() => setFotos(v => v.filter(x => x !== u))} className="px-1 text-problema-texto-suave" aria-label="Quitar foto">✕</button>
                    <button type="button" disabled={i === fotos.length - 1} onClick={() => mover(i, 1)} className="px-1 text-texto-suave disabled:opacity-30" aria-label="Mover a la derecha">→</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {f.estado === 'abierto' && <p className="rounded-lg bg-info-fondo px-3 py-2 text-xs text-info-texto-medio">Ya se abrió en Facebook. Si cambias algo, toca «Volver a llenar» para pasarlo.</p>}
        {error && <p className="text-sm text-problema-texto-suave">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button onClick={onCerrar} className={B.normal}>Cancelar</button>
          <button disabled={guardando} onClick={enviar} className={B.verde}>{guardando ? 'Guardando…' : 'Guardar borrador'}</button>
        </div>
      </div>
    </Ventana>
  )
}

function Publicado({ f, onCerrar, onListo }: { f: FilaFB; onCerrar: () => void; onListo: (url: string) => Promise<void> }) {
  const [url, setUrl] = useState(f.fb_url ?? '')
  const [enviando, setEnviando] = useState(false)
  const malo = url.trim() !== '' && !/^https:\/\/([a-z0-9-]+\.)?facebook\.com\//i.test(url.trim())
  return (
    <Ventana titulo="¿Ya la publicaste en Facebook?" onCerrar={onCerrar}>
      <div className="space-y-3 text-sm">
        <p className="text-texto-medio">{f.titulo}</p>
        <div>
          <label className="font-medium" htmlFor="mk-url">Enlace de la publicación en Facebook <span className="font-normal text-texto-tenue">(opcional)</span></label>
          <input id="mk-url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://www.facebook.com/marketplace/item/…"
            className="mt-1 w-full rounded-lg border border-linea-control px-3 py-2" />
          <p className="mt-1 text-xs text-texto-tenue">Con el enlace, el aviso de «se agotó» te lleva directo a quitarla.</p>
          {malo && <p className="mt-1 text-xs text-problema-texto-suave">Tiene que ser un enlace de facebook.com</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button onClick={onCerrar} className={B.normal}>Todavía no</button>
          <button disabled={enviando || malo} onClick={async () => { setEnviando(true); try { await onListo(url.trim()) } finally { setEnviando(false) } }} className={B.verde}>
            {enviando ? 'Guardando…' : 'Sí, ya está publicada'}
          </button>
        </div>
      </div>
    </Ventana>
  )
}

function AyudaInstalar({ onCerrar }: { onCerrar: () => void }) {
  return (
    <Ventana titulo="Instalar el Asistente de Marketplace" onCerrar={onCerrar}>
      <div className="space-y-3 text-sm text-texto-medio">
        <p>Es una extensión de Chrome. Va en el Chrome donde tienes abierta tu sesión de Facebook (versión de prueba).</p>
        <ol className="ml-5 list-decimal space-y-1.5">
          <li><a href={ZIP} download className="font-medium text-facebook hover:underline">Descarga el asistente (zip)</a> y descomprímelo en una carpeta que no vayas a borrar.</li>
          <li>En Chrome abre <b>chrome://extensions</b> (escríbelo en la barra de direcciones).</li>
          <li>Prende <b>Modo de desarrollador</b> (arriba a la derecha).</li>
          <li>Toca <b>Cargar descomprimida</b> y elige la carpeta.</li>
          <li>Vuelve aquí y recarga la página: debe decir «Asistente de Marketplace instalado».</li>
        </ol>
        <p className="text-xs text-texto-tenue">El asistente solo llena el formulario de Facebook cuando tú lo pides desde aquí. No publica solo, no guarda claves y no toca nada más de tu cuenta.</p>
        <div className="flex justify-end"><button onClick={onCerrar} className={B.normal}>Entendido</button></div>
      </div>
    </Ventana>
  )
}
