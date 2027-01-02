'use client'
import { useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import Link from '@/components/ui/Link'
import { FilterPills } from '@/components/ui'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { Nuevo, VistoNuevo, vistoNuevo } from '@/components/ui/Nuevo'
import PendientesPreparar from '@/components/productos/PendientesPreparar'
import { pestanasML } from '@/components/productos/PublicacionesMLTabs'
import CambiarStock from '@/components/preguntas/CambiarStock'
import ModoVacaciones from '@/components/publicaciones/ModoVacaciones'
import DuplicarPublicaciones from '@/components/publicaciones/DuplicarPublicaciones'
import { useAlActualizar } from '@/lib/useAlActualizar'
import { avisoNoEncontrados } from '@/lib/listaCodigos'

interface Fila {
  item_id: string; titulo: string; precio: number | null; moneda: string | null; disponible: number; estado: string
  thumbnail: string | null; sku: string | null; cuenta: string; variantes: number; editada_at: string | null
  // Fase 4 (18-11): avisos de la fila (lib/avisosPublicaciones.ts); solo vienen los que el usuario puede ver.
  sin_vincular: boolean; sin_peso: boolean; promo: string[] | null   // promo: nombres de las campañas
  // 20-11 (mig. 192, lib/visitasML.ts): visitas y ventas de los últimos 30 días (null = todavía no se trajeron).
  visitas_30d: number | null; ventas_30d: number | null; poca_venta: boolean
  stock: null | { nivel: 'vende' | 'stock'; code: string; disponible: number
                  pubs: { item_id: string; variante_id: string | null; variante: string | null; ml: number | null; queda: number; reactivar: boolean }[] }
  // 24-11, solo con el filtro «Para activar»: lo que hay en el inventario, en cuántos productos (variantes) y si llegó mercancía.
  copia?: null | { at: string; origen: string; cuenta: string | null }   // 01-01 (mig. 245): recién duplicada, falta activarla
  inventario?: number | null; n_productos?: number | null; llego_at?: string | null
}
type Aviso = 'copias' | 'activar' | 'stock' | 'vincular' | 'peso' | 'promo' | 'visitas'
interface Respuesta {
  filas: Fila[]; total: number; todas: number; porPagina: number; cuentas: { id: number; nickname: string }[]
  avisos: Partial<Record<Aviso, number>>; puedeIgualar: boolean
  puedeDuplicar?: boolean   // 29-12 (mig. 243): Duplicar en otra cuenta
  pedidos?: string[]; noEncontrados?: string[]   // 15-12: números pegados en el buscador y los que no aparecieron
}

const precio = (n: number | null, m: string | null) => n == null ? '—'
  : `${m === 'COP' ? '$' : 'US$'} ${n.toLocaleString('de-DE', { maximumFractionDigits: m === 'COP' ? 0 : 2, minimumFractionDigits: m === 'COP' ? 0 : 2 })}`

type Seleccion = { items?: string[]; filtro?: { q: string; cuenta: number | null; estado: string | null } }
interface Texto { id: number; tipo: 'encabezado' | 'condiciones' | 'pie'; nombre: string; texto: string; conexion_id: number | null; cuenta: string | null }

/** Publicaciones (Fase 6): buscar una publicación de las cuentas conectadas y abrir su editor. Desde 08-11 también
 *  elegir varias (o todas las de la búsqueda) y cambiarles el encabezado / pie de la descripción o el precio en lote. */
export default function PublicacionesClient({ avisoInicial = '' }: { avisoInicial?: '' | Aviso }) {
  const [q, setQ] = useState('')
  const [buscar, setBuscar] = useState('')
  const [cuenta, setCuenta] = useState('')
  const [estado, setEstado] = useState('')
  const [falta, setFalta] = useState('')   // 29-12: «Que faltan en…» (id de la cuenta): lo que todavía no está allá
  const [pagina, setPagina] = useState(1)
  const [aviso, setAviso] = useState<'' | Aviso>(avisoInicial)   // 24-11: ?aviso=activar (aviso «Entró mercancía»)
  const fresco = useRef(false)
  const [r, setR] = useState<Respuesta | null>(null)
  const { data: sesion } = useSession()
  const pest = sesion?.user ? pestanasML(sesion.user) : []
  const vinc = pest.find(x => x.k === 'vincular'), envios = pest.find(x => x.k === 'envios')
  const [error, setError] = useState(false)
  const [elegidas, setElegidas] = useState<Set<string>>(new Set())
  const [todasBusqueda, setTodasBusqueda] = useState(false)
  const [accion, setAccion] = useState<null | 'descripcion' | 'precio' | 'pausar' | 'activar' | 'duplicar'>(null)
  // 08-11: «Actualizar desde ML» relee el catálogo ya (si no, las nuevas aparecen en la vuelta automática de cada 6 h).
  const [recarga, setRecarga] = useState(0)
  // 18-11 (el dueño): cambiar el stock (por variante) desde la fila, con la ventana de siempre (CambiarStock).
  const [stockDe, setStockDe] = useState<string | null>(null)
  // 18-11: «Actualizar desde ML» pasó a la central de actualización (botón de arriba): al terminar, se relee la lista.
  useAlActualizar(['publicaciones'], () => setRecarga(n => n + 1))

  useEffect(() => { const t = setTimeout(() => { setBuscar(q); setPagina(1) }, 300); return () => clearTimeout(t) }, [q])
  useEffect(() => {
    let vivo = true
    const p = new URLSearchParams({ q: buscar, cuenta, estado, pagina: String(pagina), aviso, falta })
    if (fresco.current) { p.set('fresco', '1'); fresco.current = false }
    fetch(`/api/publicaciones?${p}`).then(x => x.ok ? x.json() : Promise.reject())
      .then(d => { if (vivo) { setR(d); setError(false) } }).catch(() => { if (vivo) setError(true) })
    return () => { vivo = false }
  }, [buscar, cuenta, estado, pagina, recarga, aviso, falta])
  // Después de igualar: relee con el stock recién calculado (el servidor lo guarda 1 min).
  const releer = () => { fresco.current = true; setRecarga(n => n + 1) }

  const paginas = r ? Math.max(1, Math.ceil(r.total / r.porPagina)) : 1
  const limpiar = () => { setElegidas(new Set()); setTodasBusqueda(false) }
  const cuantas = todasBusqueda ? Math.min(r?.total ?? 0, 3000) : elegidas.size
  const sel: Seleccion = todasBusqueda
    ? { filtro: { q: buscar, cuenta: Number(cuenta) || null, estado: estado || null } }   // (sin el filtro de aviso: «Elegir las de esta búsqueda» se apaga con aviso)
    : { items: [...elegidas] }
  const marcar = (id: string) => { setTodasBusqueda(false); setElegidas(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n }) }
  // 29-12: las copias recién creadas, solas en la lista (para revisarlas, ponerles stock y activarlas).
  const verCopias = (ids: string[]) => { setAccion(null); limpiar(); setAviso(''); setFalta(''); setCuenta(''); setEstado(''); setPagina(1); setQ(ids.join(' ')); setBuscar(ids.join(' ')); window.scrollTo({ top: 0 }) }
  const nombreFalta = r?.cuentas.find(c => String(c.id) === falta)?.nickname
  const paginaMarcada = !!r?.filas.length && r.filas.every(f => elegidas.has(f.item_id))
  const marcarPagina = () => { setTodasBusqueda(false); setElegidas(s => { const n = new Set(s); r?.filas.forEach(f => paginaMarcada ? n.delete(f.item_id) : n.add(f.item_id)); return n }) }
  return (
    <div className="space-y-3">
      {/* 08-11 (el dueño): acciones como botones, no como links sueltos. */}
      <VistoNuevo clave="mis_publicaciones" />
      <div className="flex flex-wrap gap-2">
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por título, SKU o número (MLV…); pega varios números para verlos juntos"
          title="Pega varios números de publicación (con o sin MLV, separados por espacio o coma) para ver exactamente esas"
          className="flex-1 min-w-[220px] rounded-lg border border-linea-control px-3 py-2 text-sm" />
        {r && r.cuentas.length > 1 && (
          <select value={cuenta} onChange={e => { setCuenta(e.target.value); setPagina(1); setTodasBusqueda(false) }} className="rounded-lg border border-linea-control px-2 py-2 text-sm bg-tarjeta">
            <option value="">Todas las cuentas</option>
            {r.cuentas.map(c => <option key={c.id} value={c.id}>{c.nickname}</option>)}
          </select>
        )}
        <select value={estado} onChange={e => { setEstado(e.target.value); setPagina(1); setTodasBusqueda(false) }} className="rounded-lg border border-linea-control px-2 py-2 text-sm bg-tarjeta">
          <option value="">Activas y pausadas</option><option value="active">Activas</option><option value="paused">Pausadas</option>
        </select>
        {r?.puedeDuplicar && (
          <select value={falta} data-uso="duplicar_faltan" onChange={e => { const v = e.target.value; setFalta(v); if (v && v === cuenta) setCuenta(''); setPagina(1); limpiar() }}
            title="Muestra solo las publicaciones que todavía no están en esa cuenta" aria-label="Que faltan en otra cuenta"
            className={`rounded-lg border px-2 py-2 text-sm ${falta ? 'border-principal bg-principal text-sobre-principal' : 'border-linea-control bg-tarjeta'}`}>
            <option value="">Que faltan en…</option>
            {r.cuentas.map(c => <option key={c.id} value={c.id}>Faltan en {c.nickname}</option>)}
          </select>
        )}
        {/* 03-12 (el dueño): los botones en la misma línea que los filtros, para no ocupar otra fila. */}
        {/* 18-11 Fase 4: Vincular y Pesos (antes el submenú «Preparar») se abren desde aquí, con lo que falta. */}
        {vinc && <Link href={vinc.href} className="btn-secondary !px-3 !py-2" title="Unir cada publicación o variante con su producto">Vincular<PendientesPreparar de="sinVincular" /></Link>}
        {envios && <Link href={envios.href} className="btn-secondary !px-3 !py-2" title="Pesos de los productos y el envío gratis de MercadoEnvíos">Pesos y envío gratis<PendientesPreparar de="sinPeso" /></Link>}
        <Link href="/publicaciones/textos" className="btn-secondary !px-3 !py-2"><svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.7}><path d="M5 3h7l3 3v11H5z M8 9h5 M8 12h5" strokeLinecap="round" strokeLinejoin="round" /></svg>Textos de descripción</Link>
        <ModoVacaciones onCambio={() => setRecarga(n => n + 1)} />
      </div>
      {r && Object.values(r.avisos ?? {}).some(n => (n ?? 0) > 0) && (
        <FilterPills value={aviso} onChange={v => { setAviso(v); setPagina(1); limpiar() }} options={[
          { value: '' as const, label: 'Todas', count: r.todas },
          ...(AVISOS_UI.filter(a => (r.avisos[a.k] ?? 0) > 0 || aviso === a.k).map(a => ({ value: a.k, label: a.t, count: r.avisos[a.k] ?? 0 }))),
        ]} />
      )}
      {falta && r && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm text-info-texto-fuerte">
          <span><b className="num">{r.total.toLocaleString('es-VE')}</b> {r.total === 1 ? 'publicación tuya no está' : 'publicaciones tuyas no están'} en {nombreFalta} (se compara producto vinculado, SKU y título).{r.total > 0 && ' Elige las que quieras y toca «Duplicar».'}</span>
          <button type="button" onClick={() => { setFalta(''); setPagina(1); limpiar() }} className="font-medium underline underline-offset-2">Quitar filtro</button>
        </p>
      )}
      {r && !!r.pedidos?.length && (
        <p className={`rounded-lg border px-3 py-2 text-sm ${r.noEncontrados?.length ? 'border-atencion-linea-media bg-atencion-fondo text-atencion-texto-fuerte' : 'border-bien-linea bg-bien-fondo text-bien-texto-fuerte'}`}>
          {r.noEncontrados?.length
            ? avisoNoEncontrados(r.pedidos, r.noEncontrados, '(otra cuenta, cuenta oculta, filtro de estado o ya no existen)')
            : `Las ${r.pedidos.length} publicaciones que pegaste.`}
        </p>
      )}
      {error ? <p className="text-sm text-texto-tenue">No se pudo cargar la lista. Prueba de nuevo.</p> : !r ? (
        <div className="space-y-2">{[0, 1, 2, 3].map(i => <div key={i} className="h-16 rounded-xl border border-linea bg-suave animate-pulse" />)}</div>
      ) : !r.filas.length ? (
        <p className="text-sm text-texto-tenue bg-tarjeta rounded-xl border border-linea px-4 py-6 text-center">
          {falta ? `Nada que llevar con estos filtros: ya está todo en ${nombreFalta ?? 'esa cuenta'}. ✓` : aviso ? 'Nada pendiente aquí. ✓' : buscar ? 'No hay publicaciones con esa búsqueda.' : 'Todavía no se leyeron las publicaciones de tus cuentas (se leen solas cada pocas horas).'}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-texto-tenue">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={paginaMarcada} onChange={marcarPagina} /> Elegir esta página</label>
            <span>{r.total.toLocaleString('es-VE')} publicaciones</span>
            {(elegidas.size > 0 || todasBusqueda) && r.total > r.filas.length && !todasBusqueda && !aviso && !falta && (
              <button type="button" onClick={() => setTodasBusqueda(true)} className="text-info-texto hover:underline">Elegir las {Math.min(r.total, 3000).toLocaleString('es-VE')} de esta búsqueda</button>
            )}
          </div>
          <ul className="bg-tarjeta rounded-xl border border-linea shadow-sm divide-y divide-linea-suave">
            {r.filas.map(f => (
              <li key={f.item_id}>
                <div className="flex items-center">
                <input type="checkbox" className="ml-3" aria-label="Elegir" checked={todasBusqueda || elegidas.has(f.item_id)} onChange={() => marcar(f.item_id)} />
                <Link href={`/publicaciones/${f.item_id}`} className="flex flex-1 min-w-0 items-center gap-3 px-3 py-2.5 hover:bg-suave">
                  <span className="w-12 h-12 shrink-0 rounded-md bg-suave border border-linea overflow-hidden">
                    {f.thumbnail && <img src={f.thumbnail.replace(/^http:/, 'https:')} alt="" loading="lazy" decoding="async" width={48} height={48} className="w-full h-full object-contain" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-texto-fuerte truncate">{f.titulo}</span>
                    <span className="block text-xs text-texto-tenue">
                      {f.item_id} · {f.cuenta}{f.sku ? ` · SKU ${f.sku}` : ''}{f.variantes && !r.puedeIgualar ? ` · ${f.variantes} variantes` : ''}
                      {f.visitas_30d != null && (
                        <span className="num" title={`En los últimos 30 días: ${f.visitas_30d.toLocaleString('es-VE')} visitas y ${(f.ventas_30d ?? 0).toLocaleString('es-VE')} ventas`}>
                          {' · '}{f.visitas_30d.toLocaleString('es-VE')} visitas/mes
                        </span>
                      )}
                      {f.editada_at && <span className="ml-1 text-info-texto">· editada aquí</span>}
                    </span>
                  </span>
                  {!r.puedeIgualar && (
                    <span className="text-right shrink-0">
                      <span className="block text-sm font-medium num">{precio(f.precio, f.moneda)}</span>
                      <span className={`block text-xs num ${f.disponible > 0 ? 'text-texto-tenue' : 'text-problema-texto-suave'}`}>{f.disponible} disp.</span>
                    </span>
                  )}
                  {!r.puedeIgualar && <span className="text-texto-minimo">→</span>}
                </Link>
                {r.puedeIgualar && (
                  <div className="flex shrink-0 items-center">
                    <span className="text-right">
                      <span className="block text-sm font-medium num">{precio(f.precio, f.moneda)}</span>
                      {/* 18-11 (el dueño): tocar el stock abre «Cambiar stock» (un cuadro por variante), sin entrar. */}
                      <button type="button" onClick={() => setStockDe(f.item_id)}
                        title={f.variantes ? 'Ver y cambiar el stock de cada variante' : 'Cambiar el stock en MercadoLibre'}
                        className={`block w-full text-right text-xs num hover:underline ${f.disponible > 0 ? 'text-texto-tenue hover:text-texto' : 'text-problema-texto-suave'}`}>
                        {f.disponible} disp. <span aria-hidden="true">✎</span>
                      </button>
                      {f.variantes > 0 && (
                        <button type="button" onClick={() => setStockDe(f.item_id)} title="Ver y cambiar el stock de cada variante"
                          className="block w-full text-right text-[11px] text-info-texto hover:underline">{f.variantes} variantes</button>
                      )}
                    </span>
                    <Link href={`/publicaciones/${f.item_id}`} className="px-3 py-2.5 text-texto-minimo hover:text-texto-tenue" aria-label="Abrir la publicación">→</Link>
                  </div>
                )}
                </div>
                <AvisosFila key={`${f.item_id}-${f.estado}`} f={f} vincular={!!vinc} envios={envios?.href ?? null} onCambio={releer} />
              </li>
            ))}
          </ul>
          {stockDe && (
            <CambiarStock item={stockDe} origen="publicaciones" onCerrar={() => setStockDe(null)} onGuardado={() => releer()} />
          )}
          {cuantas > 0 && (
            <div className="sticky bottom-16 md:bottom-2 z-20 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-linea bg-tarjeta/95 backdrop-blur px-4 py-3 shadow">
              <span className="text-sm text-texto-medio">{cuantas.toLocaleString('es-VE')} elegida{cuantas === 1 ? '' : 's'}{todasBusqueda ? ' (toda la búsqueda)' : ''}</span>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={limpiar} className="btn-secondary !px-3 !py-1.5">Quitar selección</button>
                {r.puedeDuplicar && <button type="button" data-uso="duplicar_abrir" onClick={() => { vistoNuevo('duplicar_publicaciones'); setAccion('duplicar') }} className={falta ? 'btn-primary text-sm' : 'btn-secondary !px-3 !py-1.5'}>
                  {nombreFalta ? `Duplicar en ${nombreFalta}` : 'Duplicar en otra cuenta'}<Nuevo clave="duplicar_publicaciones" /></button>}
                <button type="button" onClick={() => setAccion('descripcion')} className="btn-secondary !px-3 !py-1.5">Encabezado, condiciones o pie</button>
                {/* 18-11 (el dueño): pausar / activar lo elegido, junto a cambiar precio. */}
                <button type="button" onClick={() => setAccion('pausar')} className="btn-secondary !px-3 !py-1.5">Pausar</button>
                <button type="button" onClick={() => setAccion('activar')} className="btn-secondary !px-3 !py-1.5">Activar</button>
                <button type="button" onClick={() => setAccion('precio')} className={falta ? 'btn-secondary !px-3 !py-1.5' : 'btn-primary text-sm'}>Cambiar precios</button>
              </div>
            </div>
          )}
          {paginas > 1 && (
            <div className="flex items-center justify-center gap-3 text-sm">
              <button type="button" disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)} className="btn-secondary !px-3 !py-1">←</button>
              <span className="text-texto-suave">{pagina} de {paginas}</span>
              <button type="button" disabled={pagina >= paginas} onClick={() => setPagina(p => p + 1)} className="btn-secondary !px-3 !py-1">→</button>
            </div>
          )}
        </>
      )}
      {accion === 'descripcion' && <LoteDescripcion sel={sel} cuantas={cuantas} onCerrar={() => setAccion(null)} onHecho={limpiar} />}
      {accion === 'precio' && <LotePrecio sel={sel} onCerrar={() => setAccion(null)} onHecho={limpiar} />}
      {accion === 'duplicar' && r && (
        <DuplicarPublicaciones sel={sel} cuentas={r.cuentas} inicial={Number(falta) || null}
          onCerrar={hechas => { setAccion(null); if (hechas) { limpiar(); setRecarga(n => n + 1) } }} onVerCopias={verCopias} />
      )}
      {(accion === 'pausar' || accion === 'activar') && (
        <LoteEstado sel={sel} cuantas={cuantas} estado={accion === 'pausar' ? 'paused' : 'active'}
          onCerrar={() => { setAccion(null); setRecarga(n => n + 1) }} onHecho={limpiar} />
      )}
    </div>
  )
}

const AVISOS_UI: { k: Aviso; t: string }[] = [
  { k: 'copias', t: 'Copias por activar' },
  { k: 'activar', t: 'Para activar' },
  { k: 'stock', t: 'Stock distinto' }, { k: 'vincular', t: 'Sin vincular' }, { k: 'peso', t: 'Sin peso' }, { k: 'promo', t: 'En promo' },
  { k: 'visitas', t: 'Muchas visitas, pocas ventas' },
]
const haceDias = (s: string) => {
  const d = Math.floor((Date.now() - new Date(s).getTime()) / 86_400_000)
  return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`
}
const ETQ = 'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-4 whitespace-nowrap'

/** Fase 4 (18-11, el dueño: «al estilo ML»): etiquetas cortas SOLO cuando algo pide atención; cada una lleva a lo que
 *  lo resuelve. Stock: solo avisa y dice la diferencia (es delicado: se analiza en Stock vs inventario, con el producto
 *  ya filtrado). En promo: las campañas al pasar el cursor; el clic abre Promociones con esa publicación. Además, el
 *  estado con su botón (Activa · Pausar / Pausada · Activar). */
function AvisosFila({ f, vincular, envios, onCambio }: {
  f: Fila; vincular: boolean; envios: string | null; onCambio: () => void
}) {
  const confirmar = useConfirm()
  const [estado, setEstado] = useState(f.estado)
  const [trabajando, setTrabajando] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const st = f.stock
  const una = st?.pubs.length === 1 ? st.pubs[0] : null
  const detalle = !st ? '' : una ? `ML ${una.ml ?? 0} · inventario ${una.queda}${una.reactivar ? ' (pausada)' : ''}`
    : st.pubs.length > 1 ? `${st.pubs.length} variantes no cuadran` : `tienes ${st.disponible}`
  const tituloStock = !st ? '' : [
    st.nivel === 'vende' ? `MercadoLibre ofrece más de lo que tienes (${st.disponible} disponibles).` : 'Lo que muestra MercadoLibre no coincide con tu inventario.',
    ...st.pubs.map(p => `${p.variante ? `${p.variante}: ` : ''}ML ${p.ml ?? 0} → según inventario ${p.queda}${p.reactivar ? ' (y activarla)' : ''}`),
    'Toca para ver el detalle en Stock vs inventario.',
  ].join('\n')
  const puedeCambiar = estado === 'active' || estado === 'paused'
  const cambiarEstado = async () => {
    const nuevo = estado === 'active' ? 'paused' : 'active'
    if (!await confirmar({
      title: nuevo === 'paused' ? 'Pausar la publicación' : 'Activar la publicación',
      message: `${f.titulo}\n${f.item_id} · ${f.cuenta}${nuevo === 'paused' ? '\n\nQueda «pausada a mano»: el stock automático no la reactiva solo.' : ''}`,
      confirmText: nuevo === 'paused' ? 'Sí, pausar' : 'Sí, activar',
    })) return
    setTrabajando(true); setMsg(null)
    try {
      const res = await fetch('/api/publicaciones/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nuevo, items: [f.item_id] }) })
      const d = await res.json().catch(() => null)
      const r0 = (d?.resultados ?? [])[0] as { ok: boolean; error?: string } | undefined
      if (!res.ok) setMsg(d?.error ?? 'No se pudo')
      else if (r0 && !r0.ok) setMsg(r0.error ?? 'MercadoLibre no aceptó el cambio')
      else { setEstado(nuevo); setMsg(nuevo === 'paused' ? '✓ Pausada' : '✓ Activa'); onCambio() }
    } catch { setMsg('No se pudo') }
    setTrabajando(false)
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5 pb-2.5 pl-[6.25rem] pr-3 -mt-1">
      {puedeCambiar ? (
        <button type="button" onClick={cambiarEstado} disabled={trabajando}
          title={estado === 'active' ? 'Activa en MercadoLibre. Toca para pausarla.' : 'Pausada en MercadoLibre. Toca para activarla.'}
          className={`${ETQ} bg-tarjeta hover:border-linea-control disabled:opacity-50 ${estado === 'active' ? 'border-linea text-texto-suave' : 'border-atencion-linea text-atencion-texto-medio'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${estado === 'active' ? 'bg-bien-vivo' : 'bg-atencion-vivo'}`} />
          {estado === 'active' ? 'Activa' : 'Pausada'}
          <span className="font-medium underline underline-offset-2">{trabajando ? '…' : estado === 'active' ? 'Pausar' : 'Activar'}</span>
        </button>
      ) : estado ? <span className={`${ETQ} border-linea bg-suave text-texto-tenue`}>{estado === 'under_review' ? 'En revisión de ML' : estado === 'closed' ? 'Finalizada' : estado}</span> : null}
      {st && (
        <Link href={`/inventario/stock-ml?buscar=${encodeURIComponent(st.code)}`} title={tituloStock}
          className={`${ETQ} ${st.nivel === 'vende' ? 'border-problema-linea bg-problema-fondo text-problema-texto hover:border-problema-linea-media' : 'border-atencion-linea bg-atencion-fondo text-atencion-texto-medio hover:border-atencion-linea-media'}`}>
          {st.nivel === 'vende' ? 'Vende de más' : 'Stock distinto'}{detalle && <span className="num">· {detalle}</span>}<span aria-hidden>→</span>
        </Link>
      )}
      {f.copia && estado !== 'active' && <CopiaNueva item={f.item_id} copia={f.copia} />}
      {/* 24-11 «Para activar»: cuánto hay en el inventario (y si llegó mercancía) para ponerle stock con «N disp. ✎» y activarla. */}
      {f.inventario != null && (
        <span title={f.n_productos && f.n_productos > 1 ? `Suma de ${f.n_productos} productos vinculados (variantes). Pon el stock de cada variante con «disp. ✎».` : 'Lo que hay en tu inventario para esta publicación'}
          className={`${ETQ} border-bien-linea bg-bien-fondo text-bien-texto-medio`}>
          <span className="num">Inventario {f.inventario}</span>{f.n_productos && f.n_productos > 1 ? <span>· {f.n_productos} variantes</span> : null}
          {f.llego_at && <span>· llegó {haceDias(f.llego_at)}</span>}
        </span>
      )}
      {f.sin_vincular && (vincular
        ? <Link href={`/vincular-ml?buscar=${encodeURIComponent(f.item_id)}`} className={`${ETQ} border-info-linea bg-info-fondo text-info-texto-medio hover:border-info-linea-media`}>Sin vincular · Vincular →</Link>
        : <span className={`${ETQ} border-info-linea bg-info-fondo text-info-texto-medio`}>Sin vincular</span>)}
      {f.sin_peso && (envios
        ? <Link href={envios} className={`${ETQ} border-linea bg-suave text-texto-suave hover:border-linea-control`}>Sin peso · Cargar →</Link>
        : <span className={`${ETQ} border-linea bg-suave text-texto-suave`}>Sin peso</span>)}
      {f.promo && (
        <Link href={`/productos/promociones?buscar=${encodeURIComponent(f.item_id)}`}
          title={`En promoción:\n${f.promo.map(n => `· ${n}`).join('\n')}\nToca para verla en Promociones.`}
          className={`${ETQ} border-marca-linea bg-marca-fondo text-marca-texto-medio hover:border-marca-linea-media`}>
          En promo{f.promo.length > 1 && <span className="num">· {f.promo.length}</span>}
        </Link>
      )}
      {/* 20-11 (mig. 192): mucha gente la mira y casi nadie compra → revisar precio, fotos o título. */}
      {f.poca_venta && f.visitas_30d != null && (
        <span className={`${ETQ} border-especial-linea bg-especial-fondo text-especial-texto-medio`}
          title={`${f.visitas_30d.toLocaleString('es-VE')} visitas y ${(f.ventas_30d ?? 0).toLocaleString('es-VE')} ventas en 30 días: mucha gente la mira y casi nadie compra. Revisa el precio, las fotos o el título.`}>
          Muchas visitas, pocas ventas<span className="num">· {(f.ventas_30d ?? 0).toLocaleString('es-VE')} {f.ventas_30d === 1 ? 'venta' : 'ventas'}</span>
        </span>
      )}
      {msg && <span className={`text-[11px] ${msg.startsWith('✓') ? 'text-bien-texto' : 'text-problema-texto-suave'}`}>{msg}</span>}
    </div>
  )
}

/** 01-01 (mig. 245): copia recién duplicada. Se quita sola al activarla; «Ya la revisé» es para la que se deja pausada. */
function CopiaNueva({ item, copia }: { item: string; copia: NonNullable<Fila['copia']> }) {
  const [revisada, setRevisada] = useState(false)
  const [trabajando, setTrabajando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const marcar = async (deshacer: boolean) => {
    setTrabajando(true); setError(null)
    try {
      const res = await fetch('/api/publicaciones/duplicar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'revisada', item, deshacer }) })
      if (res.ok) setRevisada(!deshacer)
      else setError((await res.json().catch(() => null))?.error ?? 'No se pudo')
    } catch { setError('Sin conexión: no se guardó') }
    setTrabajando(false)
  }
  return <>
    {revisada ? <span className={`${ETQ} border-linea bg-tarjeta text-texto-tenue`}>✓ Revisada, sigue pausada</span> : (
      <span className={`${ETQ} border-copia-linea bg-copia-fondo font-medium text-copia-texto-medio`} title={`Duplicada el ${new Date(copia.at).toLocaleString('es-VE')}`}>
        Copia nueva · por activar<span className="font-normal">· {haceDias(copia.at)}</span></span>
    )}
    {!revisada && <Link href={`/publicaciones/${copia.origen}`} target="_blank" title="Abrir la original para compararlas"
      className={`${ETQ} border-linea bg-tarjeta text-texto-suave hover:border-linea-control`}>Original{copia.cuenta ? ` en ${copia.cuenta}` : ''} ↗</Link>}
    <button type="button" data-uso="duplicar_revisada" disabled={trabajando} onClick={() => marcar(revisada)}
      title={revisada ? undefined : 'No la activa: solo la quita de «Copias por activar»'}
      className={`${ETQ} border-linea bg-tarjeta text-texto-suave hover:border-linea-control disabled:opacity-50`}>{trabajando ? '…' : revisada ? 'Deshacer' : 'Ya la revisé'}</button>
    {error && <span className="text-[11px] text-problema-texto-suave">{error}</span>}
  </>
}

/** Pausar o activar las elegidas (18-11): hasta 10 directo, más por la cola (avance como los otros lotes). */
function LoteEstado({ sel, cuantas, estado, onCerrar, onHecho }: {
  sel: Seleccion; cuantas: number; estado: 'paused' | 'active'; onCerrar: () => void; onHecho: () => void
}) {
  const [enviando, setEnviando] = useState(false)
  const [lote, setLote] = useState<number | null>(null)
  const [res, setRes] = useState<null | { ok: number; malas: { item_id: string; error?: string }[]; yaEstaban: number }>(null)
  const [error, setError] = useState<string | null>(null)
  const pausar = estado === 'paused'
  const mandar = async () => {
    setEnviando(true); setError(null)
    try {
      const r = await fetch('/api/publicaciones/estado', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado, lote: true, ...sel }) })
      const d = await r.json().catch(() => null)
      if (!r.ok) setError(d?.error ?? 'No se pudo')
      else if (d?.lote) { setLote(d.lote.id); onHecho() }
      else {
        const rs = (d?.resultados ?? []) as { item_id: string; ok: boolean; error?: string }[]
        setRes({ ok: rs.filter(x => x.ok).length, malas: rs.filter(x => !x.ok), yaEstaban: d?.yaEstaban ?? 0 }); onHecho()
      }
    } catch { setError('No se pudo') }
    setEnviando(false)
  }
  return (
    <Modal titulo={`${pausar ? 'Pausar' : 'Activar'} ${cuantas.toLocaleString('es-VE')} publicaci${cuantas === 1 ? 'ón' : 'ones'}`} onCerrar={() => !enviando && onCerrar()}>
      {lote ? <Listo lote={lote} onCerrar={onCerrar} /> : res ? <>
        <div className={`text-sm rounded-lg px-3 py-2 border ${res.malas.length ? 'text-atencion-texto-fuerte bg-atencion-fondo border-atencion-linea' : 'text-bien-texto-medio bg-bien-fondo border-bien-linea'}`}>
          <ul className="space-y-0.5">
            {res.ok > 0 && <li>✓ {res.ok} {pausar ? 'pausada' : 'activada'}{res.ok === 1 ? '' : 's'}</li>}
            {res.yaEstaban > 0 && <li>= {res.yaEstaban} ya {res.yaEstaban === 1 ? 'estaba' : 'estaban'} {pausar ? 'pausada' : 'activa'}{res.yaEstaban === 1 ? '' : 's'}</li>}
            {res.malas.map(m => <li key={m.item_id}>✗ {m.item_id}: {m.error ?? 'no se pudo'}</li>)}
          </ul>
        </div>
        <div className="flex justify-end"><button type="button" onClick={onCerrar} className="btn-primary text-sm">Listo</button></div>
      </> : <>
        <p className="text-sm text-texto-suave">
          {pausar
            ? 'Quedan «pausadas a mano»: el stock automático no las reactiva solo. Las que ya estaban pausadas no se tocan.'
            : 'Solo se activan las que tienen stock en MercadoLibre; las demás te dirán por qué. Las que ya estaban activas no se tocan.'}
          {' Van por la cola de MercadoLibre: ves el avance abajo a la derecha y puedes seguir trabajando.'}
        </p>
        {error && <p className="text-sm text-problema-texto-suave">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCerrar} disabled={enviando} className="btn-secondary !px-3 !py-1.5">Cancelar</button>
          <button type="button" onClick={mandar} disabled={enviando} className="btn-primary text-sm">{enviando ? 'Mandando…' : pausar ? 'Sí, pausar' : 'Sí, activar'}</button>
        </div>
      </>}
    </Modal>
  )
}

function Modal({ titulo, children, onCerrar }: { titulo: string; children: React.ReactNode; onCerrar: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onCerrar}>
      <div className="bg-tarjeta w-full sm:max-w-2xl rounded-t-2xl sm:rounded-2xl p-5 space-y-3 max-h-[88vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <h3 className="font-semibold text-texto-fuerte">{titulo}</h3>
        {children}
      </div>
    </div>
  )
}

// 08-11 (el dueño): «Listo» muestra el resultado real del lote (cambiadas, ya lo tenían, no se pudo), no solo que se mandó.
interface AvanceLote { id: number; estado: string; total: number; ok: number; sin_cambio: number; saltadas: number; errores: number; pendientes: number }
function Listo({ lote, onCerrar }: { lote: number; onCerrar: () => void }) {
  const [a, setA] = useState<AvanceLote | null>(null)
  useEffect(() => {
    let vivo = true, t: ReturnType<typeof setTimeout> | undefined
    const leer = () => fetch('/api/publicaciones/lotes').then(r => r.ok ? r.json() : null).then(d => {
      if (!vivo) return
      const x = (d?.lotes as AvanceLote[] | undefined)?.find(l => l.id === lote) ?? null
      setA(x)
      if (!x || x.estado !== 'terminado') t = setTimeout(leer, 3000)
    }).catch(() => { if (vivo) t = setTimeout(leer, 5000) })
    leer()
    return () => { vivo = false; if (t) clearTimeout(t) }
  }, [lote])
  const listo = a?.estado === 'terminado'
  const malas = (a?.saltadas ?? 0) + (a?.errores ?? 0)
  return <>
    {!listo ? (
      <p className="text-sm text-info-texto-medio bg-info-fondo border border-info-linea rounded-lg px-3 py-2">
        Mandando a MercadoLibre… {a ? <b className="num">{a.total - a.pendientes} de {a.total}</b> : null} (hasta 60 por minuto). Puedes cerrar esta pantalla: sigue solo.
      </p>
    ) : (
      <div className={`text-sm rounded-lg px-3 py-2 border ${malas ? 'text-atencion-texto-fuerte bg-atencion-fondo border-atencion-linea' : 'text-bien-texto-medio bg-bien-fondo border-bien-linea'}`}>
        <p className="font-medium">{malas ? 'Terminó, pero no todas se pudieron cambiar' : '✓ Listo'}</p>
        <ul className="mt-1 space-y-0.5">
          {a!.ok > 0 && <li>✓ {a!.ok} {a!.ok === 1 ? 'publicación actualizada' : 'publicaciones actualizadas'}</li>}
          {a!.sin_cambio > 0 && <li>= {a!.sin_cambio} ya lo tenían</li>}
          {malas > 0 && <li>✗ {malas} no se pudieron: mira el motivo en «Ver el detalle»</li>}
        </ul>
      </div>
    )}
    <div className="flex justify-end gap-2">
      <button type="button" onClick={onCerrar} className="btn-secondary !px-3 !py-1.5">Cerrar</button>
      <Link href={`/publicaciones/lotes?lote=${lote}`} className="btn-primary text-sm">{listo ? 'Ver el detalle' : 'Ver el avance'}</Link>
    </div>
  </>
}

function LoteDescripcion({ sel, cuantas, onCerrar, onHecho }: { sel: Seleccion; cuantas: number; onCerrar: () => void; onHecho: () => void }) {
  const [textos, setTextos] = useState<Texto[] | null>(null)
  const [parte, setParte] = useState<'encabezado' | 'condiciones' | 'pie'>('pie')
  const [plantilla, setPlantilla] = useState<string>('')           // '' = elegir, 'quitar' = sacarlo
  const [vista, setVista] = useState<null | { total: number; separadas: number; deOtraCuenta: number }>(null)
  const [enviando, setEnviando] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lote, setLote] = useState<number | null>(null)
  useEffect(() => { fetch('/api/publicaciones/textos').then(r => r.json()).then(d => setTextos(d.textos ?? [])).catch(() => setTextos([])) }, [])
  const opciones = (textos ?? []).filter(t => t.tipo === parte)
  const elegido = opciones.find(t => String(t.id) === plantilla)
  const pedir = async (confirmar: boolean) => {
    setEnviando(true); setErr(null)
    try {
      const r = await fetch('/api/publicaciones/lotes', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'descripcion', seleccion: sel, parte, plantillaId: plantilla === 'quitar' ? null : Number(plantilla), confirmar }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setErr(d.error ?? 'No se pudo'); return }
      if (confirmar) { setLote(d.lote); onHecho() } else setVista(d)
    } finally { setEnviando(false) }
  }
  return (
    <Modal titulo={`Encabezado, condiciones o pie en ${(lote ? vista?.total ?? cuantas : cuantas).toLocaleString('es-VE')} publicaciones`} onCerrar={() => !enviando && onCerrar()}>
      {lote ? <Listo lote={lote} onCerrar={onCerrar} /> : <>
        <p className="text-xs text-texto-tenue">Se cambia solo esa parte de la descripción; lo de cada producto queda igual. Vale para activas y pausadas.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm"><span className="text-xs font-medium text-texto-suave">Qué parte</span>
            <select value={parte} onChange={e => { setParte(e.target.value as 'encabezado' | 'condiciones' | 'pie'); setPlantilla(''); setVista(null) }} className="mt-1 w-full rounded-lg border border-linea-control px-3 py-1.5 text-sm bg-tarjeta">
              <option value="pie">Pie (abajo)</option><option value="condiciones">Condiciones de compra (antes del pie)</option><option value="encabezado">Encabezado (arriba)</option>
            </select></label>
          <label className="block text-sm"><span className="text-xs font-medium text-texto-suave">Poner</span>
            <select value={plantilla} onChange={e => { setPlantilla(e.target.value); setVista(null) }} className="mt-1 w-full rounded-lg border border-linea-control px-3 py-1.5 text-sm bg-tarjeta">
              <option value="">Elegir…</option>
              {opciones.map(t => <option key={t.id} value={t.id}>{t.nombre} ({t.cuenta ?? 'todas las cuentas'})</option>)}
              <option value="quitar">Quitarlo (dejar sin {parte === 'condiciones' ? 'condiciones de compra' : parte})</option>
            </select></label>
        </div>
        {textos && !opciones.length && <p className="text-xs text-texto-tenue">No hay {parte === 'pie' ? 'pies' : parte === 'condiciones' ? 'condiciones de compra' : 'encabezados'} guardados. Créalos en <Link href="/publicaciones/textos" className="text-info-texto hover:underline">Textos de descripción</Link>.</p>}
        {elegido && <p className="text-xs text-texto-suave bg-suave border border-linea rounded-lg px-3 py-2 whitespace-pre-wrap max-h-40 overflow-y-auto">{elegido.texto}</p>}
        {vista && (
          <div className="text-sm bg-info-fondo border border-info-linea text-info-texto-fuerte rounded-lg px-3 py-2 space-y-1">
            <p>Van {vista.total.toLocaleString('es-VE')} publicaciones. En cada una: si ya tiene {parte === 'condiciones' ? 'unas condiciones de compra' : `un ${parte}`} (aunque sea una versión vieja escrita a mano), se reemplaza; si no tiene, se agrega. Nunca queda repetido.</p>
            {vista.deOtraCuenta > 0 && <p className="text-atencion-texto-medio">{vista.deOtraCuenta} son de otra cuenta: ese texto es solo de {elegido?.cuenta}, se saltan.</p>}
          </div>
        )}
        {err && <p className="text-xs text-problema-texto">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCerrar} disabled={enviando} className="btn-secondary !px-3 !py-1.5">Cancelar</button>
          {!vista
            ? <button type="button" onClick={() => pedir(false)} disabled={enviando || !plantilla} className="btn-primary text-sm">{enviando ? '…' : 'Revisar'}</button>
            : <button type="button" onClick={() => pedir(true)} disabled={enviando} className="btn-primary text-sm">{enviando ? 'Creando…' : `Aplicar en ${vista.total.toLocaleString('es-VE')}`}</button>}
        </div>
      </>}
    </Modal>
  )
}

interface FilaVista { item_id: string; titulo: string; cuenta: string; moneda: string | null; antes: number | null; despues: number | null; problema: string | null }

function LotePrecio({ sel, onCerrar, onHecho }: { sel: Seleccion; onCerrar: () => void; onHecho: () => void }) {
  const [modo, setModo] = useState<'porcentaje' | 'monto' | 'fijo'>('porcentaje')
  const [valor, setValor] = useState('')
  const [redondeo, setRedondeo] = useState<'no' | 'entero' | '90'>('no')
  const [vista, setVista] = useState<FilaVista[] | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [lote, setLote] = useState<number | null>(null)
  const v = Number(valor.replace(',', '.'))
  const pedir = async (confirmar: boolean) => {
    setEnviando(true); setErr(null)
    try {
      const r = await fetch('/api/publicaciones/lotes', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'precio', seleccion: sel, modo, valor: v, redondeo, confirmar }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setErr(d.error ?? 'No se pudo'); return }
      if (confirmar) { setLote(d.lote); onHecho() } else setVista(d.vista)
    } finally { setEnviando(false) }
  }
  const cambian = vista?.filter(x => !x.problema && x.despues !== x.antes) ?? []
  const otro = () => setVista(null)
  return (
    <Modal titulo="Cambiar precios en lote" onCerrar={() => !enviando && onCerrar()}>
      {lote ? <Listo lote={lote} onCerrar={onCerrar} /> : <>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-sm"><span className="text-xs font-medium text-texto-suave">Cómo</span>
            <select value={modo} onChange={e => { setModo(e.target.value as 'fijo'); otro() }} className="mt-1 w-full rounded-lg border border-linea-control px-3 py-1.5 text-sm bg-tarjeta">
              <option value="porcentaje">Subir o bajar un %</option><option value="monto">Sumar o restar un monto</option><option value="fijo">Poner un precio fijo</option>
            </select></label>
          <label className="block text-sm"><span className="text-xs font-medium text-texto-suave">{modo === 'porcentaje' ? '% (negativo baja)' : modo === 'monto' ? 'Monto (negativo resta)' : 'Precio'}</span>
            <input inputMode="decimal" value={valor} onChange={e => { setValor(e.target.value); otro() }} placeholder={modo === 'porcentaje' ? 'Ej: 5 o -10' : ''}
              className="mt-1 w-full rounded-lg border border-linea-control px-3 py-1.5 text-sm num" /></label>
          <label className="block text-sm"><span className="text-xs font-medium text-texto-suave">Redondear</span>
            <select value={redondeo} onChange={e => { setRedondeo(e.target.value as 'no'); otro() }} className="mt-1 w-full rounded-lg border border-linea-control px-3 py-1.5 text-sm bg-tarjeta">
              <option value="no">No</option><option value="entero">A número entero</option><option value="90">Terminar en ,90</option>
            </select></label>
        </div>
        <p className="text-xs text-texto-tenue">Es el precio de la publicación en ML (con variantes, todas). Las promociones activas pueden cambiar lo que ve el comprador.</p>
        {vista && (
          <div className="rounded-lg border border-linea max-h-72 overflow-y-auto">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-suave text-texto-tenue"><tr><th className="text-left px-2 py-1">Publicación</th><th className="text-right px-2 py-1">Antes</th><th className="text-right px-2 py-1">Después</th></tr></thead>
              <tbody className="divide-y divide-linea-suave">
                {vista.map(x => (
                  <tr key={x.item_id} className={x.problema ? 'text-problema-texto' : x.despues === x.antes ? 'text-texto-apagado' : ''}>
                    <td className="px-2 py-1"><span className="block truncate max-w-[45vw] sm:max-w-[280px]">{x.titulo}</span><span className="text-texto-apagado">{x.item_id} · {x.cuenta}</span></td>
                    <td className="px-2 py-1 text-right num line-through text-texto-apagado">{precio(x.antes, x.moneda)}</td>
                    <td className="px-2 py-1 text-right num font-medium">{x.problema ?? precio(x.despues, x.moneda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {vista && <p className="text-xs text-texto-suave">Cambian {cambian.length.toLocaleString('es-VE')} de {vista.length.toLocaleString('es-VE')}{vista.length - cambian.length ? ' (las demás quedan igual o tienen un problema y se saltan)' : ''}.</p>}
        {err && <p className="text-xs text-problema-texto">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCerrar} disabled={enviando} className="btn-secondary !px-3 !py-1.5">Cancelar</button>
          {!vista
            ? <button type="button" onClick={() => pedir(false)} disabled={enviando || !valor.trim() || !Number.isFinite(v)} className="btn-primary text-sm">{enviando ? '…' : 'Ver antes → después'}</button>
            : <button type="button" onClick={() => pedir(true)} disabled={enviando || !cambian.length} className="btn-primary text-sm">{enviando ? 'Creando…' : `Confirmar ${cambian.length.toLocaleString('es-VE')} cambios`}</button>}
        </div>
      </>}
    </Modal>
  )
}
