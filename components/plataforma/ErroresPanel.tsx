'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { MODULOS_CAT, PRODUCTOS, nombreModulo, productoDe, type Producto } from '@/lib/catalogoModulos'

// Plataforma → Centro de control → Errores (21-12-2026, el dueño, mig. 233): Centro de control · Fase 1.
// Los errores del servidor, del navegador, de MercadoLibre, de las automatizaciones y del Radar, AGRUPADOS: qué falla, dónde,
// cuántas veces, qué empresas afecta y desde cuándo. Lo nuevo y lo que reapareció va arriba. Sale de /api/plataforma/errores.

interface Grupo { huella: string; origen: string; modulo: string; ruta: string | null; mensaje: string; stack: string | null; veces: number; primera: string; ultima: string
  estado: 'nuevo' | 'visto' | 'resuelto' | 'ignorado'; reaparecio: number; version: string | null; nota: string | null; empresas: number; quienes: string | null }
interface Datos { dias: number; grupos: Grupo[]; resumen: { nuevos: number; abiertos: number; reaparecidos: number; veces: number; empresas: number } }

const ORIGEN: Record<string, string> = { servidor: 'Servidor', navegador: 'Navegador', ml: 'MercadoLibre', auto: 'Automatización', radar: 'Radar' }
const ESTADO: Record<string, { t: string; c: string }> = {
  nuevo: { t: 'Nuevo', c: 'bg-problema-fondo text-problema-texto' }, visto: { t: 'Visto', c: 'bg-atencion-fondo text-atencion-texto-medio' },
  resuelto: { t: 'Resuelto', c: 'bg-bien-fondo text-bien-texto' }, ignorado: { t: 'Ignorado', c: 'bg-relleno text-texto-suave' },
}
const fecha = (iso: string) => new Date(iso).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const hace = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`
}

export function Seg<T extends string | number>({ valor, onCambio, opciones }: { valor: T; onCambio: (v: T) => void; opciones: [T, string][] }) {
  return (
    <div className="inline-flex rounded-lg bg-relleno p-0.5">
      {opciones.map(([k, t]) => (
        <button key={String(k)} type="button" onClick={() => onCambio(k)}
          className={`rounded-md px-2.5 py-0.5 text-xs transition-colors ${valor === k ? 'bg-tarjeta font-medium text-texto-fuerte shadow-sm' : 'text-texto-tenue hover:text-texto'}`}>{t}</button>
      ))}
    </div>
  )
}

export function ErroresPanel({ modulo = null, onQuitarModulo }: { modulo?: string | null; onQuitarModulo?: () => void }) {
  const [dias, setDias] = useState(30)
  const [estado, setEstado] = useState<'abiertos' | 'resueltos' | 'todos'>('abiertos')
  const [producto, setProducto] = useState<Producto | 'todo'>('todo')
  const [d, setD] = useState<Datos | null | undefined>(undefined)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const [n, setN] = useState(0)

  useEffect(() => {
    let vivo = true
    fetch(`/api/plataforma/errores?dias=${dias}&estado=${estado}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (vivo) setD(j) }).catch(() => { if (vivo) setD(null) })
    return () => { vivo = false }
  }, [dias, estado, n])

  const marcar = useCallback(async (g: Grupo, nuevo: Grupo['estado']) => {
    setAviso('')
    const r = await fetch('/api/plataforma/errores', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ huella: g.huella, estado: nuevo }) })
    if (r.ok) setN(x => x + 1)
    else setAviso((await r.json().catch(() => null))?.error ?? 'No se pudo guardar el cambio. Intenta de nuevo.')
  }, [])

  const grupos = useMemo(() => (d?.grupos ?? []).filter(g => (producto === 'todo' || productoDe(g.modulo) === producto) && (!modulo || g.modulo === modulo)), [d, producto, modulo])
  const porProducto = useMemo(() => {
    const m = new Map<string, number>()
    for (const g of d?.grupos ?? []) if (g.estado === 'nuevo' || g.estado === 'visto') m.set(productoDe(g.modulo), (m.get(productoDe(g.modulo)) ?? 0) + 1)
    return m
  }, [d])
  const r = d?.resumen

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Seg valor={dias} onCambio={setDias} opciones={[[7, '7 días'], [30, '30 días'], [90, '90 días']]} />
        <Seg valor={estado} onCambio={setEstado} opciones={[['abiertos', 'Abiertos'], ['resueltos', 'Resueltos'], ['todos', 'Todos']]} />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {([['Nuevos', r?.nuevos, (r?.nuevos ?? 0) > 0 ? 'text-problema-texto' : ''], ['Abiertos', r?.abiertos, ''], ['Reaparecieron', r?.reaparecidos, (r?.reaparecidos ?? 0) > 0 ? 'text-atencion-texto' : ''], ['Empresas afectadas', r?.empresas, '']] as const).map(([t, v, c]) => (
          <div key={t} className="rounded-lg bg-suave px-3 py-2">
            <div className="text-xs text-texto-tenue">{t}</div>
            <div className={`text-xl font-semibold tabular-nums ${c}`}>{v ?? '–'}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {([['todo', 'Todo'], ...Object.entries(PRODUCTOS)] as [Producto | 'todo', string][]).map(([k, t]) => {
          const cuantos = k === 'todo' ? [...porProducto.values()].reduce((a, b) => a + b, 0) : porProducto.get(k) ?? 0
          return (
            <button key={k} type="button" onClick={() => setProducto(k)}
              className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${producto === k ? 'border-marca-linea-media bg-marca-fondo text-marca-texto-fuerte' : 'border-linea text-texto-suave hover:bg-suave'}`}>
              {t}{cuantos > 0 && <span className="ml-1.5 rounded bg-relleno-fuerte px-1 tabular-nums text-texto-medio">{cuantos}</span>}
            </button>
          )
        })}
      </div>

      {modulo && (
        <p className="text-sm text-texto-medio">Mostrando solo <b className="font-semibold">{nombreModulo(modulo)}</b>{' '}
          {onQuitarModulo && <button type="button" onClick={onQuitarModulo} className="text-xs text-texto-tenue underline hover:text-texto">Ver todos los módulos</button>}</p>
      )}
      {aviso && <p role="alert" className="text-sm text-problema-texto">{aviso}</p>}
      {d === undefined ? <div className="h-24 animate-pulse rounded-lg bg-relleno" />
        : d === null ? <p className="text-sm text-problema-texto">No se pudo cargar. Recarga la página.</p>
        : !grupos.length ? <p className="rounded-lg border border-linea bg-tarjeta p-4 text-sm text-texto-tenue">
            {estado === 'abiertos' ? 'Sin errores abiertos en este período. Se registran desde el 21-12-2026.' : 'No hay errores con este filtro.'}</p>
        : (
          <ul className="divide-y divide-linea-suave rounded-lg border border-linea bg-tarjeta">
            {grupos.map(g => {
              const abierta = abierto === g.huella
              return (
                <li key={g.huella}>
                  <button type="button" onClick={() => setAbierto(abierta ? null : g.huella)} aria-expanded={abierta}
                    className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-suave">
                    <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[11px] ${ESTADO[g.estado].c}`}>{ESTADO[g.estado].t}{g.reaparecio > 0 && g.estado === 'nuevo' ? ' · volvió' : ''}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-texto-fuerte">{g.mensaje}</span>
                      <span className="block truncate text-xs text-texto-tenue">{nombreModulo(g.modulo)} · {ORIGEN[g.origen] ?? g.origen}{g.ruta ? ` · ${g.ruta.replace(/^(auto|ml):/, '')}` : ''}</span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-texto-tenue">
                      <span className="block tabular-nums text-texto">{g.veces}×{g.empresas ? ` · ${g.empresas} ${g.empresas === 1 ? 'empresa' : 'empresas'}` : ''}</span>
                      <span className="block whitespace-nowrap">{hace(g.ultima)}</span>
                    </span>
                  </button>
                  {abierta && (
                    <div className="space-y-2 border-t border-linea-suave bg-suave px-3 py-3 text-xs text-texto-suave">
                      <dl className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
                        <div><dt className="inline text-texto-apagado">Primera vez: </dt><dd className="inline">{fecha(g.primera)}</dd></div>
                        <div><dt className="inline text-texto-apagado">Última: </dt><dd className="inline">{fecha(g.ultima)}</dd></div>
                        <div><dt className="inline text-texto-apagado">Empresas: </dt><dd className="inline">{g.quienes ?? 'sin empresa (tarea del sistema)'}</dd></div>
                        <div><dt className="inline text-texto-apagado">Versión: </dt><dd className="inline">{g.version ?? '—'}</dd></div>
                      </dl>
                      {g.stack && <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded border border-linea bg-tarjeta p-2 font-mono text-[11px] text-texto-medio">{g.stack}</pre>}
                      <div className="flex flex-wrap gap-2 pt-1">
                        {g.estado !== 'visto' && g.estado !== 'resuelto' && <button type="button" onClick={() => marcar(g, 'visto')} className="btn-secondary text-xs">Marcar visto</button>}
                        {g.estado !== 'resuelto' && <button type="button" onClick={() => marcar(g, 'resuelto')} className="btn-secondary text-xs">Resuelto</button>}
                        {g.estado !== 'ignorado' && <button type="button" onClick={() => marcar(g, 'ignorado')} className="btn-secondary text-xs">Ignorar</button>}
                        {(g.estado === 'resuelto' || g.estado === 'ignorado') && <button type="button" onClick={() => marcar(g, 'nuevo')} className="btn-secondary text-xs">Reabrir</button>}
                      </div>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      <p className="text-xs text-texto-apagado">Se agrupan los errores iguales (sin contar números ni ids). Uno resuelto que vuelve a ocurrir reaparece como nuevo. Se guardan 90 días. {Object.keys(MODULOS_CAT).length} módulos en el catálogo.</p>
    </div>
  )
}
