'use client'
// Vincular publicaciones de ML (20-10, migración 109; API /api/vincular-ml). Una tarjeta por publicación, de la que
// más vende a la que menos; dentro, una fila por variante (cada color/modelo es un producto aparte). Cada vínculo lo
// hace una persona con un clic: el sistema solo sugiere. "No sé, para Marcos" (en clientes, "para el administrador") deja la duda con su nota.
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import Link from '@/components/ui/Link'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import AvisoPesos from '@/components/preguntas/AvisoPesos'
import type { ConflictoPesos } from '@/lib/mlShipping'
import { EncabezadoInfo } from '@/components/ui/Info'

interface Producto { id: number; code: string; name: string; stock: number; ventas6m: number }
interface Fila {
  codigo: string; item_id: string; cuenta: string; titulo: string; variante: string | null; disponible: number
  estado_ml: string | null; thumbnail: string | null; permalink: string | null; sin_movimiento?: boolean
  reciente?: boolean   // apareció en los últimos 15 días (mig. 173)
  foto?: string | null  // la de la variante (o la de la publicación)
  estado: 'vinculada' | 'parecida' | 'nueva'
  producto: { id: number; code: string; name: string; toda: boolean } | null
  ventas60: number; vinculado_por: string | null; vinculado_at: string | null; propio: boolean
  duda: { id: number; nota: string; por: string | null; creada_at: string } | null
  otros?: { id: number; code: string; name: string }[]   // más productos con el mismo código (21-10)
  entera_vieja?: { id: number; code: string; name: string }[]   // 17-11: vínculo viejo por la publicación entera (nadie lo usa)
  conflicto?: ConflictoPesos | null                       // …de distinto peso y el envío gratis cambia según cuál
  no_usa?: { por: string | null; creada_at: string } | null   // marcada "No se usa" (26-10)
  kit?: { unidades: Record<number, number> } | null           // 24-11: trae TODOS sus productos (u. de cada uno)
}
interface Datos { filas: Fila[]; productos: Producto[]; hoy: { todos: number; mios: number }; esDueno: boolean }
type Filtro = 'fotos' | 'nuevas' | 'activas' | 'pendientes' | 'dudas' | 'vinculadas' | 'toda' | 'no_usa' | 'todas' | 'sin_pub'

const POR_PAGINA = 25

// Celular (22-10): la lista de sugerencias del navegador (datalist) casi no se puede usar en el teléfono. Ahí se abre
// un buscador a pantalla completa; en la computadora queda el de siempre.
const CELULAR = '(max-width: 639px)'
const suscribirCelular = (cb: () => void) => { const m = matchMedia(CELULAR); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) }
const useCelular = () => useSyncExternalStore(suscribirCelular, () => matchMedia(CELULAR).matches, () => false)
const sinAcentos = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
/** Palabras sueltas, en cualquier orden y sin acentos, contra código + nombre. */
function buscarProductos(productos: Producto[], q: string) {
  const palabras = sinAcentos(q).split(/\s+/).filter(Boolean)
  if (!palabras.length) return []
  return productos.filter(p => { const t = sinAcentos(`${p.code} ${p.name}`); return palabras.every(w => t.includes(w)) }).slice(0, 15)
}
/** Buscador de la lista (26-10): la publicación (título, MLV, variante) y también el producto vinculado (código, nombre). */
const textoFila = (f: Fila) => sinAcentos([f.titulo, f.item_id, f.codigo, f.variante, f.producto?.code, f.producto?.name,
  ...(f.otros ?? []).flatMap(o => [o.code, o.name])].filter(Boolean).join(' '))
/** Activa y con unidades en ML, sin producto: se vende sin descontar del inventario (lo primero a vincular). */
const activaSinVincular = (f: Fila) => f.estado !== 'vinculada' && f.estado_ml === 'active' && f.disponible > 0
// Pausada sin ventas ni preguntas en 90 días y sin vincular (migración 127): solo al buscar o en "Todas".
const quieta = (f: Fila) => f.estado !== 'vinculada' && !!f.sin_movimiento
/** Variante que hereda el vínculo viejo de la publicación entera (código cargado en la ficha, antes de vincular por variante). */
const porToda = (f: Fila) => (f.estado === 'vinculada' && !!f.producto?.toda) || !!f.entera_vieja?.length
/** 13-11 (mig. 173): publicada en los últimos 15 días y todavía sin producto. */
const nuevaSinVincular = (f: Fila) => !!f.reciente && f.estado !== 'vinculada' && !f.no_usa
const palabrasDe = (q: string) => sinAcentos(q).split(/\s+/).filter(Boolean)
const coincide = (f: Fila, palabras: string[]) => { if (!palabras.length) return true; const t = textoFila(f); return palabras.every(w => t.includes(w)) }
/** ¿Ve la pestaña Stock? (para el atajo «ver stock» de cada vínculo) */
const ConStock = createContext(false)
const fecha = (f: string) => new Date(f).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' })

export default function VincularMLClient({ conCuentas, paraQuien = 'el administrador', buscarInicial = '', vistaInicial, conStock = false, enPanel = false }: {
  conCuentas: boolean; paraQuien?: string; buscarInicial?: string; vistaInicial?: Filtro; conStock?: boolean
  /** 19-11 (el dueño): abierta desde Stock vs inventario en un panel lateral, ya filtrada por el producto. Sin
   *  encabezado, avance ni avisos, y sin salir a buscar publicaciones nuevas a ML cada vez que se abre. */
  enPanel?: boolean
}) {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Desde Stock («Revisar vínculos») llega ?buscar=COD-…: se abre en Todas con ese producto.
  const [filtro, setFiltro] = useState<Filtro>(vistaInicial ?? (buscarInicial ? 'todas' : 'pendientes'))
  const [cuenta, setCuenta] = useState('')
  const [buscar, setBuscar] = useState(buscarInicial)
  const [ver, setVer] = useState(POR_PAGINA)
  const [hechosHoy, setHechosHoy] = useState(0)

  const cargar = () => fetch('/api/vincular-ml', { cache: 'no-store' }).then(async r => {
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo cargar'); return }
    setDatos(d); setError(null)
  })
  // 13-11 (el dueño): al abrir, se buscan las publicaciones nuevas de cada cuenta (sin esperar la pasada de 6 h ni
  // tocar ningún botón). La pantalla abre con lo que ya hay; si aparece algo nuevo, se recarga y sale el aviso.
  const [buscando, setBuscando] = useState(false)
  useEffect(() => {
    if (!conCuentas) return
    cargar()
    if (enPanel) return
    setBuscando(true)
    fetch('/api/vincular-ml', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'buscar_nuevas' }) })
      .then(r => r.json()).then(d => { if (d?.nuevas > 0) return cargar() }).catch(() => {}).finally(() => setBuscando(false))
  }, [conCuentas]) // eslint-disable-line react-hooks/exhaustive-deps

  // Agrupado por publicación, ordenado por ventas de 60 días.
  const grupos = useMemo(() => {
    if (!datos) return []
    const palabras = palabrasDe(buscar)
    const m = new Map<string, { item_id: string; cuenta: string; titulo: string; thumbnail: string | null; permalink: string | null; estado_ml: string | null; quieta: boolean; filas: Fila[] }>()
    for (const f of datos.filas) {
      const k = `${f.cuenta}|${f.item_id}`
      if (!m.has(k)) m.set(k, { item_id: f.item_id, cuenta: f.cuenta, titulo: f.titulo, thumbnail: f.thumbnail, permalink: f.permalink, estado_ml: f.estado_ml, quieta: !!f.sin_movimiento, filas: [] })
      m.get(k)!.filas.push(f)
    }
    const pasa = (f: Fila) => filtro === 'sin_pub' ? false : filtro === 'todas' ? true : filtro === 'nuevas' ? nuevaSinVincular(f) : filtro === 'vinculadas' ? f.estado === 'vinculada'
      : filtro === 'activas' ? activaSinVincular(f)
      : filtro === 'toda' ? porToda(f)
      : filtro === 'no_usa' ? f.estado !== 'vinculada' && !!f.no_usa
      : filtro === 'dudas' ? !!f.duda : f.estado !== 'vinculada' && !f.duda && !f.no_usa && (!quieta(f) || palabras.length > 0)
    return [...m.values()]
      .map(g => ({ ...g, ventas: g.filas.reduce((s, f) => s + f.ventas60, 0), visibles: g.filas.filter(f => pasa(f) && coincide(f, palabras)) }))
      .filter(g => g.visibles.length && (!cuenta || g.cuenta === cuenta))
      .sort((a, b) => b.ventas - a.ventas || (a.estado_ml === 'active' ? -1 : 1))
  }, [datos, filtro, cuenta, buscar])

  if (!conCuentas) return <p className="text-sm text-texto-tenue">Primero hay que conectar las cuentas de MercadoLibre.</p>
  if (!datos) return <p className="text-sm text-texto-apagado">{error ?? 'Cargando publicaciones…'}</p>

  // Con algo escrito en el buscador, los botones cuentan lo encontrado (para saltar a donde está).
  const palabras = palabrasDe(buscar)
  const encontradas = palabras.length ? datos.filas.filter(f => coincide(f, palabras)) : datos.filas
  const total = datos.filas.filter(f => !quieta(f)).length
  const vinculadas = datos.filas.filter(f => f.estado === 'vinculada').length
  const dudas = datos.filas.filter(f => f.duda).length
  const n = {
    todas: encontradas.length,
    vinculadas: encontradas.filter(f => f.estado === 'vinculada').length,
    fotos: new Set(encontradas.filter(f => f.estado === 'vinculada').map(f => f.producto!.id)).size,
    dudas: encontradas.filter(f => f.duda).length,
    pendientes: encontradas.filter(f => f.estado !== 'vinculada' && !f.duda && !f.no_usa && (!quieta(f) || palabras.length > 0)).length,
    // 18-11: por PUBLICACIÓN (igual que el botón de Mis publicaciones y su filtro), no por color/modelo.
    activas: new Set(encontradas.filter(activaSinVincular).map(f => `${f.cuenta}|${f.item_id}`)).size,
    nuevas: encontradas.filter(nuevaSinVincular).length,
    toda: encontradas.filter(porToda).length,
    no_usa: encontradas.filter(f => f.estado !== 'vinculada' && f.no_usa).length,
  }
  // Productos sin publicación (27-10): ningún código de ML (de las publicaciones de hoy) apunta a ellos. Los que se
  // venden van primero: casi seguro tienen publicación, pero vinculada a otro producto.
  const conPub = new Set(datos.filas.filter(f => f.estado === 'vinculada').flatMap(f => [f.producto!.id, ...(f.otros ?? []).map(o => o.id)]))
  const sinPub = datos.productos.filter(p => !conPub.has(p.id) && (!palabras.length || palabras.every(w => sinAcentos(`${p.code} ${p.name}`).includes(w))))
    .sort((a, b) => b.ventas6m - a.ventas6m || b.stock - a.stock || a.code.localeCompare(b.code))
  const cuentas = [...new Set(datos.filas.map(f => f.cuenta))].sort()
  const sinProductos = datos.productos.length === 0

  // Después de una acción: se actualiza la fila en pantalla (sin recargar todo el catálogo).
  const cambiarFila = (codigo: string, c: Partial<Fila>) =>
    setDatos(d => d && { ...d, filas: d.filas.map(f => f.codigo === codigo ? { ...f, ...c } : f) })
  const quitarFila = (codigo: string) => setDatos(d => d && { ...d, filas: d.filas.filter(f => f.codigo !== codigo) })

  const pedir = async (body: Record<string, unknown>, alResponder?: (d: Record<string, unknown>) => void) => {
    const r = await fetch('/api/vincular-ml', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo'); return false }
    setError(null); alResponder?.(d); return true
  }

  return (
    <ConStock.Provider value={conStock}>
    <div className="space-y-4">
      {/* 18-11 (el dueño): ⓘ en cada sección. */}
      {!enPanel && <EncabezadoInfo info={<><li>Une cada publicación (o cada color/modelo) con su producto, con un clic.</li><li>Así cada venta de MercadoLibre descuenta el producto correcto y Stock vs inventario puede comparar.</li><li>Las que faltan salen en el numerito del botón Vincular de <b className="font-medium text-texto">Mis publicaciones</b> y en su fila («Sin vincular»).</li><li><b className="font-medium text-texto">Es un kit…</b>: la publicación trae varios productos distintos juntos (ej. kit de 4 colores). Cada venta descuenta todos y ML muestra los kits que alcanzan con lo que hay de cada uno.</li></>} title="Vincular con MercadoLibre"
        subtitle="Une cada publicación (o cada color/modelo) con su producto. Así las ventas de ML descuentan el producto correcto."
        actions={datos.esDueno ? <Link href="/productos/importar-ml" className={`${sinProductos ? 'btn-primary' : 'btn-secondary'} text-sm`} title="Crear productos nuevos a partir de publicaciones">Crear productos desde ML</Link> : undefined} />}

      {/* Sin productos todavía (25-10): no hay con qué vincular; el paso es crearlos desde las publicaciones. */}
      {sinProductos && !enPanel && (
        <div className="rounded-xl border border-marca-linea-media bg-marca-fondo p-5 sm:flex sm:items-center sm:gap-6">
          <div className="flex-1">
            <div className="text-lg font-semibold text-texto-fuerte">Todavía no tienes productos</div>
            <p className="mt-1 text-sm text-texto-suave">
              {datos.esDueno
                ? 'Créalos desde tus publicaciones: cada una (o cada color/modelo) queda como un producto ya vinculado. Después aquí solo vinculas lo que quede suelto.'
                : `Primero ${paraQuien} tiene que crear los productos desde las publicaciones; después aquí se vinculan.`}
            </p>
          </div>
          {datos.esDueno && <Link href="/productos/importar-ml" className="btn-primary mt-3 inline-block whitespace-nowrap sm:mt-0">Importar desde MercadoLibre</Link>}
        </div>
      )}

      {/* 13-11: publicaciones nuevas (últimos 15 días) sin producto en el inventario. */}
      {n.nuevas > 0 && filtro !== 'nuevas' && !enPanel && (
        <div className="flex flex-col gap-2 rounded-xl border border-info-linea bg-info-fondo px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="text-info-texto-fuerte"><b>{n.nuevas} publicaci{n.nuevas === 1 ? 'ón nueva' : 'ones nuevas'}</b> sin producto en el inventario: dile al sistema a qué producto corresponde{datos.esDueno ? ' o crea el producto' : ''}.</span>
          <button onClick={() => { setFiltro('nuevas'); setVer(POR_PAGINA) }} className="btn-primary shrink-0 text-xs">Ver nuevas</button>
        </div>
      )}
      {buscando && <p className="text-xs text-texto-apagado">Buscando publicaciones nuevas en MercadoLibre…</p>}

      {/* Avance */}
      {!enPanel && <div className="rounded-xl border border-linea bg-tarjeta p-4 shadow-sm">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
          <span><b className="text-xl tabular-nums">{vinculadas}</b> <span className="text-texto-tenue">de {total} vinculadas</span></span>
          <span className="text-texto-tenue">Hoy: <b className="text-texto">{datos.hoy.todos + hechosHoy}</b>{datos.hoy.mios + hechosHoy ? ` (tú ${datos.hoy.mios + hechosHoy})` : ''}</span>
          <span className="text-texto-tenue">Dudas: <b className="text-texto">{dudas}</b></span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-relleno">
          <div className="h-full rounded-full bg-marca-vivo" style={{ width: `${total ? Math.round(vinculadas * 100 / total) : 0}%` }} />
        </div>
      </div>}

      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:overflow-visible sm:px-0">
        {([...(n.nuevas ? [['nuevas', 'Nuevas', n.nuevas] as const] : []), ['activas', 'Activas sin vincular', n.activas], ['pendientes', 'Por vincular', n.pendientes], ['dudas', 'Dudas', n.dudas], ['vinculadas', 'Vinculadas', n.vinculadas], ['fotos', 'Revisar con fotos', n.fotos], ...(n.toda ? [['toda', 'Por publicación entera', n.toda] as const] : []), ['no_usa', 'No se usan', n.no_usa], ['todas', 'Todas', n.todas], ['sin_pub', 'Productos sin publicación', sinPub.length]] as const).map(([k, t, n]) => (
          <button key={k} onClick={() => { setFiltro(k); setVer(POR_PAGINA) }}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs sm:py-1 ${filtro === k ? 'border-principal bg-principal text-sobre-principal' : 'border-linea bg-tarjeta text-texto-suave'}`}>
            {t} <span className="opacity-60">{n}</span>
          </button>
        ))}
        </div>
        {cuentas.length > 1 && (
          <select value={cuenta} onChange={e => { setCuenta(e.target.value); setVer(POR_PAGINA) }} className="rounded-lg border border-linea-control px-2 py-1 text-xs">
            <option value="">Todas las cuentas</option>
            {cuentas.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <input type="search" value={buscar} onChange={e => { setBuscar(e.target.value); setVer(POR_PAGINA) }} placeholder="Buscar publicación, MLV, código o producto…"
          className="ml-auto w-full rounded-lg border border-linea-control px-3 py-2 text-base sm:w-72 sm:py-1.5 sm:text-sm" />
      </div>
      {error && <div className="rounded border border-problema-linea bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</div>}

      <datalist id="vml-productos">
        {datos.productos.map(p => <option key={p.id} value={`${p.code} · ${p.name}`}>{`stock ${p.stock}`}</option>)}
      </datalist>

      {filtro === 'fotos' ? (
        <RevisarFotos filas={encontradas.filter(f => f.estado === 'vinculada' && (!cuenta || f.cuenta === cuenta))} ver={ver}
          onMas={() => setVer(v => v + POR_PAGINA)} onCorregir={f => { setFiltro('todas'); setBuscar(f.item_id); setVer(POR_PAGINA); scrollTo({ top: 0 }) }} />
      ) : filtro === 'sin_pub' ? (
        <ProductosSinPub lista={sinPub.slice(0, ver)} quedan={Math.max(0, sinPub.length - ver)} onMas={() => setVer(v => v + POR_PAGINA)}
          filas={datos.filas.filter(f => (f.estado !== 'vinculada' || f.producto?.toda) && (!cuenta || f.cuenta === cuenta))} pedir={pedir}
          onVinculado={(f, p) => { cambiarFila(f.codigo, { estado: 'vinculada', producto: { id: p.id, code: p.code, name: p.name, toda: false }, otros: undefined,
            conflicto: null, vinculado_por: 'tú', vinculado_at: new Date().toISOString(), propio: true, duda: null }); setHechosHoy(n => n + 1) }} />
      ) : grupos.length === 0 ? (
        <p className="rounded-xl border border-dashed border-linea-control px-4 py-10 text-center text-sm text-texto-tenue">
          {filtro === 'pendientes' ? '¡No queda nada por vincular con este filtro! 🎉' : 'Nada en esta vista.'}
        </p>
      ) : (
        <div className="space-y-3">
          {grupos.slice(0, ver).map(g => (
            <section key={`${g.cuenta}|${g.item_id}`} className="scroll-mt-16 rounded-xl border border-linea bg-tarjeta shadow-sm">
              <div className="flex items-start gap-3 border-b border-linea-suave px-4 py-3">
                {g.thumbnail
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={g.thumbnail.replace(/^http:/, 'https:')} alt="" loading="lazy" decoding="async" width={56} height={56} className="h-14 w-14 shrink-0 rounded-md border border-linea object-contain" />
                  : <div className="h-14 w-14 shrink-0 rounded-md bg-relleno" />}
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-texto-fuerte">{g.titulo}</div>
                  <div className="text-xs text-texto-tenue">
                    {g.cuenta} · {g.permalink ? <a href={g.permalink} target="_blank" rel="noreferrer" className="font-mono underline">{g.item_id}</a> : <span className="font-mono">{g.item_id}</span>}
                    {g.estado_ml && g.estado_ml !== 'active' && <span className="ml-1 text-atencion-texto">· pausada{g.quieta ? ' sin movimiento (90 días)' : ''}</span>}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs text-texto-tenue"><b className="text-base tabular-nums text-texto-fuerte">{g.ventas}</b><div>vendidas 60 d</div></div>
              </div>
              <QuitarToda filas={g.filas} item={g.item_id} pedir={pedir} onHecho={cargar} esDueno={datos.esDueno} />
              <ul className="divide-y divide-linea-suave">
                {g.visibles.map(f => (
                  <FilaVariante key={f.codigo} f={f} productos={datos.productos} esDueno={datos.esDueno} paraQuien={paraQuien} pedir={pedir}
                    hermanas={g.filas.length} onQuitar={() => quitarFila(f.codigo)}
                    onCambio={(c, sumaHoy) => { cambiarFila(f.codigo, c); if (sumaHoy) setHechosHoy(n => n + sumaHoy) }} />
                ))}
              </ul>
            </section>
          ))}
          {grupos.length > ver && (
            <button onClick={() => setVer(v => v + POR_PAGINA)} className="btn-secondary w-full text-sm">Ver {Math.min(POR_PAGINA, grupos.length - ver)} más ({grupos.length - ver} quedan)</button>
          )}
        </div>
      )}
    </div>
    </ConStock.Provider>
  )
}

function FilaVariante({ f, productos, esDueno, paraQuien, pedir, hermanas, onQuitar, onCambio }: {
  f: Fila; productos: Producto[]; esDueno: boolean; paraQuien: string
  pedir: (b: Record<string, unknown>, alResponder?: (d: Record<string, unknown>) => void) => Promise<boolean>
  hermanas: number; onQuitar: () => void
  onCambio: (c: Partial<Fila>, sumaHoy?: number) => void
}) {
  const confirm = useConfirm()
  const celular = useCelular()
  const conStock = useContext(ConStock)
  const [modo, setModo] = useState<'nada' | 'elegir' | 'duda' | 'kit'>('nada')
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const elegido = productos.find(p => `${p.code} · ${p.name}` === texto)

  const vincularA = async (p: { id: number; code: string; name: string }) => {
    setOcupado(true)
    let viejo: { id: number; code: string; name: string }[] = []
    const ok = await pedir({ accion: 'vincular', codigo: f.codigo, cuenta: f.cuenta, product_id: p.id },
      d => { viejo = (d.viejo as typeof viejo | undefined) ?? [] })
    setOcupado(false)
    if (ok) { onCambio({ estado: 'vinculada', producto: { ...p, toda: false }, otros: undefined, conflicto: null, vinculado_por: 'tú', vinculado_at: new Date().toISOString(), propio: true, duda: null }, 1); setModo('nada'); setTexto('') }
    // 17-11: era la última variante sin producto propio y la publicación sigue vinculada ENTERA a otro producto
    // (vínculo viejo): se ofrece quitarlo (solo quien puede deshacer vínculos ajenos).
    if (ok && viejo.length && esDueno && await confirm({ title: 'Quitar el vínculo viejo', confirmText: 'Quitar', cancelText: 'Dejarlo',
      message: `Todas las variantes ya tienen su producto, pero la publicación entera sigue vinculada a ${viejo.map(x => `${x.code} · ${x.name}`).join(', ')}.\n\n`
        + 'Ese vínculo ya no lo usa ninguna variante y confunde (Preguntas, pesos, Stock en ML). ¿Lo quito? Las ventas ya registradas no cambian.' })) {
      for (const x of viejo) await pedir({ accion: 'desvincular', codigo: f.codigo.split(':')[0], product_id: x.id })
    }
  }

  return (
    <li className={`scroll-mt-16 px-4 py-2.5 text-sm ${modo === 'elegir' && celular ? 'bg-marca-fondo/60' : ''}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <div className="flex min-w-[10rem] flex-1 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.variante && f.foto && f.foto !== f.thumbnail && <img src={f.foto} alt="" loading="lazy" className="h-8 w-8 shrink-0 rounded border border-linea bg-foto object-contain" />}
          <span className="font-medium text-texto">{f.variante ?? 'Publicación sin variantes'}</span>
          <span className="text-xs text-texto-apagado">{f.ventas60} vendidas · disponible {f.disponible}</span>
        </div>

        {f.estado === 'vinculada' && f.producto ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {f.kit && <span className="rounded-full bg-especial-fondo-fuerte px-2 py-0.5 font-medium text-especial-texto-medio"
              title="Cada venta trae todos estos productos; ML muestra los kits que se pueden armar">📦 Kit</span>}
            <span className="rounded-full bg-listo-fondo-fuerte px-2 py-0.5 text-listo-texto-medio">✓ {f.producto.code} · {f.producto.name}{f.kit && (f.kit.unidades[f.producto.id] ?? 1) > 1 ? ` ×${f.kit.unidades[f.producto.id]}` : ''}</span>
            {f.producto.toda && <span className="text-texto-apagado" title="Vinculada por la publicación entera, no por esta variante">(toda la publicación)</span>}
            {/* 27-10: el vínculo viejo de la publicación entera no se podía corregir. Vincular la variante le gana (solo a esa). */}
            {f.producto.toda && productos.length > 0 && (
              <button onClick={() => setModo(modo === 'elegir' ? 'nada' : 'elegir')} className="text-texto-tenue underline hover:text-texto"
                title="Vincula solo esta variante a su producto; las demás siguen como están">Es otro producto</button>
            )}
            {f.vinculado_por && <span className="text-texto-apagado">{f.vinculado_por}{f.vinculado_at ? ` · ${fecha(f.vinculado_at)}` : ''}</span>}
            {conStock && <Link href={`/inventario/stock-ml?buscar=${encodeURIComponent(f.producto.code)}`} className="text-texto-tenue underline hover:text-texto"
              title="Cuántas muestra cada publicación de este producto y cuántas debería mostrar">ver stock</Link>}
            {!f.producto.toda && (esDueno || f.propio) && (
              <button disabled={ocupado} className="text-texto-tenue underline hover:text-problema-texto-suave" onClick={async () => {
                if (!await confirm({ title: 'Deshacer el vínculo', message: `Se separa "${f.variante ?? f.titulo}" de ${f.producto!.name}.`, confirmText: 'Deshacer' })) return
                setOcupado(true)
                const ok = await pedir({ accion: 'desvincular', codigo: f.codigo, product_id: f.producto!.id })
                setOcupado(false)
                // Si había otro producto con el mismo código, ese queda como el vinculado.
                if (ok) onCambio(f.otros?.length
                  ? { producto: { ...f.otros[0], toda: false }, otros: f.otros.slice(1), conflicto: null }
                  : { estado: 'nueva', producto: null, vinculado_por: null, vinculado_at: null, propio: false }, f.propio && f.vinculado_por === 'tú' ? -1 : 0)
              }}>Deshacer</button>
            )}
            {/* Más productos con el mismo código (21-10): antes quedaban escondidos detrás del primero. */}
            {f.otros?.map(o => (
              <span key={o.id} className="inline-flex items-center gap-2">
                <span className="rounded-full bg-listo-fondo-fuerte px-2 py-0.5 text-listo-texto-medio">{f.kit ? '+' : '✓'} {o.code} · {o.name}{f.kit && (f.kit.unidades[o.id] ?? 1) > 1 ? ` ×${f.kit.unidades[o.id]}` : ''}</span>
                {esDueno && (
                  <button disabled={ocupado} className="text-texto-tenue underline hover:text-problema-texto-suave" onClick={async () => {
                    if (!await confirm({ title: 'Deshacer el vínculo', message: `Se separa "${f.variante ?? f.titulo}" de ${o.name}.`, confirmText: 'Deshacer' })) return
                    setOcupado(true)
                    const ok = await pedir({ accion: 'desvincular', codigo: f.codigo, product_id: o.id })
                    setOcupado(false)
                    if (ok) onCambio({ otros: f.otros!.filter(x => x.id !== o.id), conflicto: null })
                  }}>Deshacer</button>
                )}
              </span>
            ))}
            {!f.kit && <AvisoPesos c={f.conflicto} />}
            {/* 24-11 Kit: varios productos distintos en una publicación, que vienen TODOS en cada venta (no uno a elegir). */}
            {esDueno && !f.producto.toda && (
              <button onClick={() => setModo(modo === 'kit' ? 'nada' : 'kit')} className="text-especial-texto underline hover:text-especial-texto-fuerte"
                title="La publicación trae varios productos distintos juntos (ej. kit de 4 colores): cada venta descuenta todos">
                {f.kit ? 'Editar kit' : 'Es un kit…'}</button>
            )}
            {esDueno && f.kit && (
              <button disabled={ocupado} className="text-texto-tenue underline hover:text-texto" onClick={async () => {
                if (!await confirm({ title: 'Ya no es kit', confirmText: 'Quitar kit', cancelText: 'Cancelar',
                  message: 'Los productos siguen vinculados, pero como publicación compartida: el comprador elige UNO y ML muestra la suma.' })) return
                setOcupado(true)
                const ok = await pedir({ accion: 'quitar_kit', codigo: f.codigo })
                setOcupado(false)
                if (ok) onCambio({ kit: null })
              }}>Ya no es kit</button>
            )}
          </div>
        ) : (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
            {/* 20-10: la sugerencia es texto para LEER, no un botón grande (se tocaba rápido sin revisar) y pide confirmar. */}
            {f.estado === 'parecida' && f.producto && (
              <>
                <span className="text-xs text-texto-tenue">¿Es este? <span className="text-texto">{f.producto.code} · {f.producto.name}</span></span>
                <button disabled={ocupado} className="btn-secondary w-full text-xs disabled:opacity-50 sm:w-auto" onClick={async () => {
                  if (!await confirm({ title: '¿Es el mismo producto?', confirmText: 'Sí, vincular', cancelText: 'No, revisar',
                    message: `Publicación: ${f.titulo}${f.variante ? ` · ${f.variante}` : ''}

Producto: ${f.producto!.code} · ${f.producto!.name}

Si no es exactamente el mismo (modelo, medida, color), toca «No» y usa «Es otro…».` })) return
                  vincularA(f.producto!)
                }}>Sí, es este</button>
              </>
            )}
            {productos.length > 0 && <button onClick={() => setModo(modo === 'elegir' ? 'nada' : 'elegir')} className="btn-secondary w-full text-xs sm:w-auto">{f.estado === 'parecida' ? 'Es otro…' : 'Elegir producto…'}</button>}
            {esDueno && productos.length > 1 && <button onClick={() => setModo(modo === 'kit' ? 'nada' : 'kit')} className="btn-secondary w-full text-xs sm:w-auto"
              title="La publicación trae varios productos distintos juntos (ej. kit de 4 colores): cada venta descuenta todos">Es un kit…</button>}
            {/* 13-11: producto que todavía no existe en el inventario → se crea desde la publicación (Crear productos desde ML). */}
            {esDueno && f.reciente && <Link href={`/productos/importar-ml?buscar=${encodeURIComponent(f.item_id)}`} className="btn-secondary w-full text-center text-xs sm:w-auto"
              title="Crea el producto a partir de esta publicación (queda vinculado)">Crear producto nuevo</Link>}
            {!f.duda && productos.length > 0 && <button onClick={() => setModo(modo === 'duda' ? 'nada' : 'duda')} className="py-1 text-xs text-texto-tenue underline sm:py-0">No sé, para {paraQuien}</button>}
            {/* Variantes viejas (26-10): lo decide una persona, nunca solo. */}
            {!f.no_usa && (
              <button disabled={ocupado} title="Sale de «Por vincular» (no toca MercadoLibre). Se deshace en «No se usan»"
                className="py-1 text-xs text-texto-tenue underline disabled:opacity-50 sm:py-0" onClick={async () => {
                  setOcupado(true)
                  const ok = await pedir({ accion: 'no_usa', codigo: f.codigo, valor: true, cuenta: f.cuenta, titulo: f.titulo, variante: f.variante })
                  setOcupado(false)
                  if (ok) onCambio({ no_usa: { por: 'tú', creada_at: new Date().toISOString() } })
                }}>No se usa</button>
            )}
            {esDueno && f.codigo.includes(':') && hermanas > 1 && (
              <button disabled={ocupado} title="Borra esta variante de la publicación en MercadoLibre"
                className="py-1 text-xs text-problema-texto-suave underline disabled:opacity-50 sm:py-0" onClick={async () => {
                  if (!await confirm({ title: 'Eliminar variante en MercadoLibre', confirmText: 'Eliminar en ML', cancelText: 'Cancelar',
                    message: `Se elimina «${f.variante}» de la publicación ${f.item_id} en ${f.cuenta}.\n\n`
                      + (f.disponible > 0 ? `⚠️ En ML muestra ${f.disponible} ${f.disponible === 1 ? 'unidad' : 'unidades'}: elimínala solo si de verdad no existen (si no, véndelas o vincúlala).\n\n` : '')
                      + 'Las demás variantes no cambian. No se puede deshacer.' })) return
                  setOcupado(true)
                  const ok = await pedir({ accion: 'eliminar_variante', codigo: f.codigo, con_stock: f.disponible > 0 })
                  setOcupado(false)
                  if (ok) onQuitar()
                }}>Eliminar en ML</button>
            )}
          </div>
        )}
      </div>

      {f.no_usa && f.estado !== 'vinculada' && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-md bg-relleno px-2 py-1 text-xs text-texto-suave">
          <span>No se usa{f.no_usa.por ? ` · ${f.no_usa.por}` : ''} · {fecha(f.no_usa.creada_at)}</span>
          <button disabled={ocupado} className="underline disabled:opacity-50" onClick={async () => {
            setOcupado(true)
            const ok = await pedir({ accion: 'no_usa', codigo: f.codigo, valor: false })
            setOcupado(false)
            if (ok) onCambio({ no_usa: null })
          }}>Deshacer</button>
        </div>
      )}
      {f.duda && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-md bg-atencion-fondo px-2 py-1 text-xs text-atencion-texto-fuerte">
          ❓ {f.duda.por ?? '—'}: “{f.duda.nota}”
          {esDueno && f.estado !== 'vinculada' && (
            <button className="ml-auto underline" onClick={async () => { if (await pedir({ accion: 'ignorar', id: f.duda!.id })) onCambio({ duda: null }) }}>
              Ignorar (no se vincula)
            </button>
          )}
        </div>
      )}

      {modo === 'elegir' && celular && (
        <SelectorCelular f={f} productos={productos} ocupado={ocupado} onElegir={vincularA} onCerrar={() => { setModo('nada'); setTexto('') }} />
      )}
      {modo === 'elegir' && !celular && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input list="vml-productos" value={texto} onChange={e => setTexto(e.target.value)} autoFocus placeholder="Buscar producto por nombre o código…"
            className="min-w-[16rem] flex-1 rounded border border-linea-control px-2 py-1 text-sm" />
          <button data-uso="vincular_confirmar" disabled={!elegido || ocupado} onClick={() => elegido && vincularA(elegido)} className="btn-primary text-xs disabled:opacity-50">Vincular</button>
          <button onClick={() => { setModo('nada'); setTexto('') }} className="btn-ghost text-xs">Cancelar</button>
        </div>
      )}
      {modo === 'kit' && (
        <EditorKit f={f} productos={productos} ocupado={ocupado} onCancelar={() => setModo('nada')} onGuardar={async comps => {
          setOcupado(true)
          const ok = await pedir({ accion: 'kit', codigo: f.codigo, cuenta: f.cuenta, componentes: comps.map(c => ({ product_id: c.p.id, unidades: c.u })) })
          setOcupado(false)
          if (!ok) return
          const [a, ...resto] = comps
          onCambio({ estado: 'vinculada', producto: { id: a.p.id, code: a.p.code, name: a.p.name, toda: false },
            otros: resto.map(c => ({ id: c.p.id, code: c.p.code, name: c.p.name })), conflicto: null,
            kit: { unidades: Object.fromEntries(comps.map(c => [c.p.id, c.u])) },
            ...(f.estado === 'vinculada' ? {} : { vinculado_por: 'tú', vinculado_at: new Date().toISOString(), propio: true, duda: null }) },
            f.estado === 'vinculada' ? 0 : 1)
          setModo('nada')
        }} />
      )}
      {modo === 'duda' && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input value={texto} onChange={e => setTexto(e.target.value)} autoFocus maxLength={300} placeholder="¿Qué duda tienes? (ej.: no encuentro el color wengue)"
            className="w-full flex-1 rounded border border-linea-control px-2 py-2 text-base sm:w-auto sm:min-w-[16rem] sm:py-1 sm:text-sm" />
          <button disabled={texto.trim().length < 2 || ocupado} className="btn-secondary text-xs disabled:opacity-50" onClick={async () => {
            setOcupado(true)
            const ok = await pedir({ accion: 'duda', codigo: f.codigo, cuenta: f.cuenta, titulo: f.titulo, variante: f.variante, nota: texto.trim() })
            setOcupado(false)
            if (ok) { onCambio({ duda: { id: 0, nota: texto.trim(), por: 'tú', creada_at: new Date().toISOString() } }); setModo('nada'); setTexto('') }
          }}>Enviar duda</button>
          <button onClick={() => { setModo('nada'); setTexto('') }} className="btn-ghost text-xs">Cancelar</button>
        </div>
      )}
    </li>
  )
}

/** 24-11 Kit (mig 198): los productos que trae la publicación, cada uno con cuántas unidades. Arranca con lo vinculado. */
function EditorKit({ f, productos, ocupado, onCancelar, onGuardar }: {
  f: Fila; productos: Producto[]; ocupado: boolean
  onCancelar: () => void; onGuardar: (c: { p: { id: number; code: string; name: string }; u: number }[]) => void
}) {
  const inicial = f.estado === 'vinculada' && f.producto && !f.producto.toda ? [f.producto, ...(f.otros ?? [])] : []
  const [comps, setComps] = useState(inicial.map(p => ({ p: { id: p.id, code: p.code, name: p.name }, u: f.kit?.unidades[p.id] ?? 1 })))
  const [q, setQ] = useState('')
  const res = useMemo(() => buscarProductos(productos, q).filter(p => !comps.some(c => c.p.id === p.id)).slice(0, 8), [productos, q, comps])
  const valido = comps.length >= 2 && comps.every(c => Number.isInteger(c.u) && c.u >= 1 && c.u <= 100)
  return (
    <div className="mt-2 space-y-2 rounded-lg border border-especial-linea bg-especial-fondo/60 p-3">
      <p className="text-xs text-especial-texto-fuerte">
        <b>Kit</b>: cada venta de esta publicación trae <b>todos</b> estos productos. MercadoLibre mostrará los kits que se pueden
        armar con lo que hay de cada uno, y al registrar la venta se descuenta cada producto.
      </p>
      {comps.length > 0 && (
        <ul className="divide-y divide-especial-linea-suave rounded-md border border-especial-linea bg-tarjeta">
          {comps.map((c, i) => (
            <li key={c.p.id} className="flex items-center gap-2 px-2 py-1.5 text-sm">
              <span className="min-w-0 flex-1 truncate"><span className="font-mono text-xs text-texto-apagado">{c.p.code}</span> {c.p.name}</span>
              <label className="flex shrink-0 items-center gap-1 text-xs text-texto-tenue" title="Cuántas unidades de este producto trae cada kit">
                trae
                <input type="number" min={1} max={100} value={c.u} onChange={e => {
                  const u = Math.round(Number(e.target.value))
                  setComps(comps.map((x, j) => (j === i ? { ...x, u } : x)))
                }} className="w-14 rounded border border-linea-control px-1 py-0.5 text-right tabular-nums" />
                u.
              </label>
              <button type="button" onClick={() => setComps(comps.filter((_, j) => j !== i))} aria-label={`Quitar ${c.p.code}`}
                className="shrink-0 px-1 text-lg leading-none text-texto-apagado hover:text-problema-texto-suave">×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Agregar producto al kit (nombre o código)…"
          className="w-full rounded border border-linea-control bg-tarjeta px-2 py-2 text-base sm:py-1 sm:text-sm" />
        {res.length > 0 && (
          <ul className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-md border border-linea bg-tarjeta shadow-lg">
            {res.map(p => (
              <li key={p.id}>
                <button type="button" onClick={() => { setComps([...comps, { p: { id: p.id, code: p.code, name: p.name }, u: 1 }]); setQ('') }}
                  className="flex w-full items-center gap-2 px-2 py-2 text-left text-sm hover:bg-especial-fondo sm:py-1.5">
                  <span className="font-mono text-xs text-texto-apagado">{p.code}</span>
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                  <span className="shrink-0 text-xs text-texto-apagado">stock {p.stock}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={!valido || ocupado} onClick={() => onGuardar(comps)} className="btn-primary text-xs disabled:opacity-50">
          {ocupado ? 'Guardando…' : 'Guardar kit'}</button>
        <button type="button" onClick={onCancelar} className="btn-ghost text-xs">Cancelar</button>
        {comps.length < 2 && <span className="text-xs text-texto-tenue">Un kit lleva al menos 2 productos distintos (4 del mismo = «trae 4 u.» en Stock en ML).</span>}
      </div>
    </div>
  )
}

/** Buscador del celular, DENTRO de la tarjeta (22-10: a pantalla completa se perdía de vista qué se vinculaba).
 *  Al abrir, la página deja arriba la foto y el título de la publicación (o, si la variante queda muy abajo, la
 *  variante con un recordatorio del título). Tocar un producto solo lo marca: vincula el botón, así un toque al
 *  deslizar no vincula nada. */
function SelectorCelular({ f, productos, ocupado, onElegir, onCerrar }: {
  f: Fila; productos: Producto[]; ocupado: boolean
  onElegir: (p: Producto) => void; onCerrar: () => void
}) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<Producto | null>(null)
  const [recordar, setRecordar] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const res = useMemo(() => buscarProductos(productos, q), [productos, q])

  useEffect(() => {
    const li = caja.current?.closest('li'), tarjeta = caja.current?.closest('section')
    if (!li || !tarjeta) return
    const lejos = li.getBoundingClientRect().top - tarjeta.getBoundingClientRect().top > 160
    ;(lejos ? li : tarjeta).scrollIntoView({ block: 'start', behavior: 'smooth' })
    setRecordar(lejos)
    entrada.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div ref={caja} className="mt-2 space-y-2 rounded-lg border border-marca-linea-media bg-marca-fondo/40 p-2">
      {recordar && (
        <div className="flex items-center gap-2 text-xs text-texto-suave">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {f.thumbnail && <img src={f.thumbnail.replace(/^http:/, 'https:')} alt="" loading="lazy" decoding="async" width={32} height={32} className="h-8 w-8 shrink-0 rounded border border-linea bg-foto object-contain" />}
          <span className="line-clamp-2">{f.titulo}</span>
        </div>
      )}
      <input ref={entrada} type="search" value={q} onChange={e => { setQ(e.target.value); setSel(null) }}
        placeholder="Nombre o código del producto…" className="w-full rounded-lg border border-linea-control bg-tarjeta px-3 py-2.5 text-base" />
      <div className="flex gap-2">
        <button disabled={!sel || ocupado} onClick={() => sel && onElegir(sel)} className="btn-primary flex-1 disabled:opacity-50">
          {sel ? `Vincular con ${sel.code}` : 'Toca un producto'}
        </button>
        <button onClick={onCerrar} className="btn-secondary">Cancelar</button>
      </div>
      {q.trim() && (res.length === 0
        ? <p className="px-1 py-3 text-center text-sm text-texto-apagado">No hay productos con eso.</p>
        : <ul className="divide-y divide-linea-suave overflow-hidden rounded-lg border border-linea bg-tarjeta">
            {res.map(p => (
              <li key={p.id}>
                <button onClick={() => setSel(p)}
                  className={`flex w-full items-start gap-3 px-3 py-3 text-left ${sel?.id === p.id ? 'bg-marca-fondo' : 'active:bg-suave'}`}>
                  <span className={`mt-1 h-4 w-4 shrink-0 rounded-full border ${sel?.id === p.id ? 'border-marca-solido bg-marca-vivo' : 'border-linea-control'}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-texto-fuerte">{p.name}</span>
                    <span className="block text-xs text-texto-tenue"><span className="font-mono">{p.code}</span> · stock {p.stock}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>)}
      {!q.trim() && <p className="px-1 text-xs text-texto-tenue">Escribe parte del nombre (las palabras en cualquier orden) o el código.</p>}
    </div>
  )
}

/** "Quitar de toda la publicación" (27-10, solo el dueño): desactiva el vínculo viejo por la publicación entera
 *  (todas sus variantes a la vez). Las variantes que ya tienen su propio vínculo no cambian. */
function QuitarToda({ filas, item, pedir, onHecho, esDueno }: {
  filas: Fila[]; item: string; pedir: (b: Record<string, unknown>) => Promise<boolean>; onHecho: () => void; esDueno: boolean
}) {
  const confirm = useConfirm()
  const [ocupado, setOcupado] = useState(false)
  const heredan = filas.filter(f => f.estado === 'vinculada' && !!f.producto?.toda)
  // 17-11: todas las variantes ya tienen su producto y quedó el vínculo viejo de la publicación entera (antes invisible).
  const vieja = !heredan.length ? filas.find(f => f.entera_vieja?.length)?.entera_vieja : undefined
  if (vieja) return (
    <div className="flex flex-wrap items-center gap-2 border-b border-atencion-linea bg-atencion-fondo px-4 py-2 text-xs text-atencion-texto-fuerte">
      <span><b>Vínculo viejo:</b> la publicación entera sigue vinculada a <b>{vieja.map(p => `${p.code} · ${p.name}`).join(', ')}</b>.
        Todas las variantes ya tienen su producto, así que no se usa{esDueno ? '' : ' (pídele al administrador que lo quite)'}.</span>
      {esDueno && <button disabled={ocupado} className="btn-secondary ml-auto px-2.5 py-1 text-xs disabled:opacity-50" onClick={async () => {
        if (!await confirm({ title: 'Quitar el vínculo viejo', confirmText: 'Quitar', cancelText: 'Cancelar',
          message: `Se separa ${item} de ${vieja.map(p => `${p.code} · ${p.name}`).join(', ')}.\n\nLas variantes no cambian (cada una sigue con su producto) y las ventas ya registradas tampoco.` })) return
        setOcupado(true)
        let ok = true
        for (const p of vieja) ok = await pedir({ accion: 'desvincular', codigo: item.replace(/^[A-Z]{3}/, ''), product_id: p.id }) && ok
        setOcupado(false)
        if (ok) onHecho()
      }}>{ocupado ? 'Quitando…' : 'Quitar vínculo viejo'}</button>}
    </div>
  )
  if (!heredan.length || !esDueno) return null
  const base = heredan[0].codigo.split(':')[0]
  const prods = [heredan[0].producto!, ...(heredan[0].otros ?? [])]
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-linea-suave bg-suave px-4 py-2 text-xs text-texto-suave">
      <span>{heredan.length === filas.length ? 'Todas las variantes' : `${heredan.length} de ${filas.length} variantes`} toman el producto
        de la publicación entera: <b className="text-texto">{prods.map(p => p.code).join(', ')}</b></span>
      <button disabled={ocupado} className="ml-auto text-texto-tenue underline hover:text-problema-texto-suave disabled:opacity-50" onClick={async () => {
        if (!await confirm({ title: 'Quitar de toda la publicación', confirmText: 'Quitar', cancelText: 'Cancelar',
          message: `Se separa ${item} de ${prods.map(p => `${p.code} · ${p.name}`).join(', ')}.

`
            + `Afecta a ${heredan.length === 1 ? 'la variante' : `las ${heredan.length} variantes`} que no tienen su propio producto: quedan por vincular. `
            + 'Las que ya vinculaste una por una no cambian.' })) return
        setOcupado(true)
        let ok = true
        for (const p of prods) ok = await pedir({ accion: 'desvincular', codigo: base, product_id: p.id }) && ok
        setOcupado(false)
        if (ok) onHecho()
      }}>{ocupado ? 'Quitando…' : 'Quitar de toda la publicación'}</button>
    </div>
  )
}

/** "Productos sin publicación" (27-10): el revés de la lista. Desde el producto se elige la publicación (o variante)
 *  que le corresponde; solo se ofrecen las que no tienen su propio vínculo. */
function ProductosSinPub({ lista, quedan, onMas, filas, pedir, onVinculado }: {
  lista: Producto[]; quedan: number; onMas: () => void; filas: Fila[]
  pedir: (b: Record<string, unknown>) => Promise<boolean>; onVinculado: (f: Fila, p: Producto) => void
}) {
  const [abierto, setAbierto] = useState<number | null>(null)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const etiqueta = (f: Fila) => `${f.item_id}${f.variante ? ` · ${f.variante}` : ''} · ${f.titulo} (${f.cuenta})`
  const elegida = filas.find(f => etiqueta(f) === texto)
  if (!lista.length) return <p className="rounded-xl border border-dashed border-linea-control px-4 py-10 text-center text-sm text-texto-tenue">Todos tus productos tienen publicación. 🎉</p>
  return (
    <div className="space-y-3">
      <p className="text-xs text-texto-tenue">Productos activos a los que no apunta ninguna publicación. Los que se venden casi seguro tienen una, vinculada a otro producto
        (mira «Por publicación entera»). Los que no tienen ni stock ni ventas puedes desactivarlos en Productos.</p>
      <datalist id="vml-publicaciones">{filas.map(f => <option key={f.codigo} value={etiqueta(f)} />)}</datalist>
      <ul className="divide-y divide-linea-suave rounded-xl border border-linea bg-tarjeta shadow-sm">
        {lista.map(p => (
          <li key={p.id} className="px-4 py-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="min-w-[12rem] flex-1">
                <span className="font-mono text-xs text-texto-tenue">{p.code}</span> <span className="font-medium text-texto">{p.name}</span>
              </div>
              <span className="text-xs text-texto-tenue">stock <b className="text-texto">{p.stock}</b> · vendidas 6 m <b className="text-texto">{p.ventas6m}</b></span>
              <button data-uso="vincular_abrir" onClick={() => { setAbierto(abierto === p.id ? null : p.id); setTexto('') }} className="btn-secondary text-xs">Vincular publicación…</button>
            </div>
            {abierto === p.id && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input list="vml-publicaciones" value={texto} onChange={e => setTexto(e.target.value)} autoFocus placeholder="MLV, título o variante…"
                  className="min-w-[16rem] flex-1 rounded border border-linea-control px-2 py-2 text-base sm:py-1 sm:text-sm" />
                <button disabled={!elegida || ocupado} className="btn-primary text-xs disabled:opacity-50" onClick={async () => {
                  if (!elegida) return
                  setOcupado(true)
                  const ok = await pedir({ accion: 'vincular', codigo: elegida.codigo, cuenta: elegida.cuenta, product_id: p.id })
                  setOcupado(false)
                  if (ok) { onVinculado(elegida, p); setAbierto(null); setTexto('') }
                }}>Vincular</button>
                <button onClick={() => { setAbierto(null); setTexto('') }} className="btn-ghost text-xs">Cancelar</button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {quedan > 0 && <button onClick={onMas} className="btn-secondary w-full text-sm">Ver {Math.min(POR_PAGINA, quedan)} más ({quedan} quedan)</button>}
    </div>
  )
}

/** 13-11 (el dueño): revisión visual de los vínculos. Un producto por tarjeta con la foto de CADA publicación (o variante)
 *  vinculada: si una no se parece al producto o a las demás, está mal vinculada → «Corregir» abre esa publicación.
 *  Las fotos de todo el sistema salen de estos vínculos, así que al corregir aquí se corrige la foto en todos lados. */
function RevisarFotos({ filas, ver, onMas, onCorregir }: { filas: Fila[]; ver: number; onMas: () => void; onCorregir: (f: Fila) => void }) {
  const productos = useMemo(() => {
    const m = new Map<number, { p: NonNullable<Fila['producto']>; filas: Fila[] }>()
    for (const f of filas) {
      const k = f.producto!.id
      if (!m.has(k)) m.set(k, { p: f.producto!, filas: [] })
      m.get(k)!.filas.push(f)
    }
    // Primero los que tienen más publicaciones vinculadas (donde más fácil se cuela un error).
    return [...m.values()].sort((a, b) => b.filas.length - a.filas.length || a.p.name.localeCompare(b.p.name))
  }, [filas])
  if (!productos.length) return <p className="rounded-xl border border-dashed border-linea-control px-4 py-10 text-center text-sm text-texto-tenue">Nada vinculado en esta vista.</p>
  return (
    <div className="space-y-3">
      <p className="text-xs text-texto-tenue">Cada producto con las fotos de sus publicaciones. Si una no corresponde, toca <b>Corregir</b>: la foto del
        producto en todo el sistema sale de estos vínculos y se arregla sola.</p>
      {productos.slice(0, ver).map(({ p, filas }) => (
        <section key={p.id} className="rounded-xl border border-linea bg-tarjeta px-4 py-3 shadow-sm">
          <div className="mb-2 text-sm"><span className="mr-2 font-mono text-xs text-texto-apagado">{p.code}</span><span className="font-medium text-texto-fuerte">{p.name}</span>
            <span className="ml-2 text-xs text-texto-apagado">{filas.length} {filas.length === 1 ? 'publicación' : 'publicaciones'}</span></div>
          <div className="flex flex-wrap gap-3">
            {filas.map(f => (
              <div key={`${f.cuenta}|${f.codigo}`} className="w-28 text-center text-[11px] text-texto-tenue">
                {f.foto ?? f.thumbnail
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={(f.foto ?? f.thumbnail)!} alt="" loading="lazy" className="mx-auto h-24 w-24 rounded-md border border-linea bg-foto object-contain" title={f.titulo} />
                  : <div className="mx-auto h-24 w-24 rounded-md bg-relleno" />}
                <div className="mt-1 truncate" title={f.titulo}>{f.cuenta}{f.variante ? ` · ${f.variante}` : ''}</div>
                <button onClick={() => onCorregir(f)} className="text-texto-suave underline hover:text-texto-fuerte">Corregir</button>
              </div>
            ))}
          </div>
        </section>
      ))}
      {productos.length > ver && <button onClick={onMas} className="btn-secondary w-full text-sm">Ver {Math.min(POR_PAGINA, productos.length - ver)} más ({productos.length - ver} quedan)</button>}
    </div>
  )
}
