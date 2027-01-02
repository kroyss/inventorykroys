'use client'
import { useEffect, useMemo, useState } from 'react'
import { PRODUCTOS, type Producto } from '@/lib/catalogoModulos'
import { AUTOMATICAS_USO } from '@/lib/usoNombres'
import { ErroresPanel, Seg } from './ErroresPanel'
import { QuienUsaQue } from './QuienUsaQue'
import type { TarjetaSalud, EstadoSalud } from '@/app/api/plataforma/salud/route'

// Plataforma → Centro de control (21-12-2026, el dueño): lo que antes estaba revuelto en Negocio. Tres vistas:
//  · Resumen — 4 indicadores y una tarjeta de salud por módulo con semáforo (uso + automatizaciones + errores);
//  · Errores — los errores agrupados (mig. 233);
//  · Quién usa qué — pantallas, botones, momentos clave y automatizaciones.
// Los módulos salen de lib/catalogoModulos.ts: un módulo nuevo del catálogo aparece aquí solo.

interface Datos { dias: number; tarjetas: TarjetaSalud[]; resumen: { empresas: number; erroresNuevos: number; autosSanas: number; autosTotal: number; sinUso: number; pantallasSinVisitas: number } }

const SEMAFORO: Record<EstadoSalud, { punto: string; texto: string; nombre: string; orden: number }> = {
  rojo: { punto: 'bg-problema-vivo', texto: 'text-problema-texto', nombre: 'Requiere atención', orden: 0 },
  ambar: { punto: 'bg-atencion-vivo', texto: 'text-atencion-texto', nombre: 'Con avisos', orden: 1 },
  verde: { punto: 'bg-bien-vivo', texto: 'text-texto-tenue', nombre: 'Sano', orden: 2 },
  gris: { punto: 'bg-relleno-intenso', texto: 'text-texto-apagado', nombre: 'Sin uso', orden: 3 },
}
const hace = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`
}
const num = (n: number) => n.toLocaleString('es-VE')

export default function CentroControl() {
  const [sub, setSub] = useState<'resumen' | 'errores' | 'uso'>('resumen')
  const [dias, setDias] = useState(30)
  const [producto, setProducto] = useState<Producto | 'todo'>('todo')
  const [modulo, setModulo] = useState<string | null>(null)
  const [d, setD] = useState<Datos | null | undefined>(undefined)

  useEffect(() => {
    if (sub !== 'resumen') return
    let vivo = true
    setD(undefined)
    fetch(`/api/plataforma/salud?dias=${dias}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(j => { if (vivo) setD(j) }).catch(() => { if (vivo) setD(null) })
    return () => { vivo = false }
  }, [dias, sub])

  const tarjetas = useMemo(() => (d?.tarjetas ?? [])
    .filter(t => producto === 'todo' || t.producto === producto)
    .sort((a, b) => SEMAFORO[a.estado].orden - SEMAFORO[b.estado].orden || a.nombre.localeCompare(b.nombre, 'es')), [d, producto])
  const atencion = useMemo(() => {
    const m = new Map<string, number>()
    for (const t of d?.tarjetas ?? []) if (t.estado === 'rojo' || t.estado === 'ambar') m.set(t.producto, (m.get(t.producto) ?? 0) + 1)
    return m
  }, [d])

  const verErrores = (id: string) => { setModulo(id); setSub('errores') }
  const r = d?.resumen

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Seg valor={sub} onCambio={s => { setSub(s); if (s !== 'errores') setModulo(null) }} opciones={[['resumen', 'Resumen'], ['errores', 'Errores'], ['uso', 'Quién usa qué']]} />
        {sub === 'resumen' && <Seg valor={dias} onCambio={setDias} opciones={[[7, '7 días'], [30, '30 días'], [90, '90 días']]} />}
      </div>

      {sub === 'errores' && <ErroresPanel modulo={modulo} onQuitarModulo={() => setModulo(null)} />}
      {sub === 'uso' && <QuienUsaQue />}

      {sub === 'resumen' && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([['Empresas activas', r?.empresas, ''], ['Errores nuevos', r?.erroresNuevos, (r?.erroresNuevos ?? 0) > 0 ? 'text-problema-texto' : ''],
               ['Automatizaciones sanas', r ? `${r.autosSanas} de ${r.autosTotal}` : undefined, r && r.autosSanas < r.autosTotal ? 'text-atencion-texto' : ''],
               ['Módulos sin uso', r?.sinUso, '']] as const).map(([t, v, c]) => (
              <div key={t} className="rounded-lg bg-suave px-3 py-2">
                <div className="text-xs text-texto-tenue">{t}</div>
                <div className={`text-xl font-semibold tabular-nums ${c}`}>{v ?? '–'}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por producto">
            {([['todo', 'Todo'], ...Object.entries(PRODUCTOS)] as [Producto | 'todo', string][]).map(([k, t]) => {
              const n = k === 'todo' ? [...atencion.values()].reduce((a, b) => a + b, 0) : atencion.get(k) ?? 0
              return (
                <button key={k} type="button" onClick={() => setProducto(k)} aria-pressed={producto === k}
                  className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${producto === k ? 'border-marca-linea-media bg-marca-fondo text-marca-texto-fuerte' : 'border-linea text-texto-suave hover:bg-suave'}`}>
                  {t}{n > 0 && <span className="ml-1.5 rounded bg-atencion-fondo-fuerte px-1 tabular-nums text-atencion-texto-medio" title="Módulos con avisos o errores">{n}</span>}
                </button>
              )
            })}
          </div>

          {d === undefined ? (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-relleno" />)}</div>
          ) : d === null ? <p className="text-sm text-problema-texto">No se pudo cargar. Recarga la página.</p>
          : !tarjetas.length ? <p className="rounded-lg border border-linea bg-tarjeta p-4 text-sm text-texto-tenue">No hay módulos con este filtro.</p>
          : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {tarjetas.map(t => <Tarjeta key={t.id} t={t} onErrores={verErrores} />)}
            </ul>
          )}

          <p className="text-xs text-texto-apagado">
            Verde: sin errores ni fallos. Ámbar: errores abiertos o algún fallo de automatización. Rojo: errores nuevos graves (del servidor, de ML o de una automatización, repetidos 3 veces o más, o en 2 empresas o más) o la mitad de las pasadas fallando. Un error de navegador aislado queda en ámbar. Gris: sin uso en el período.
            El uso cuenta solo clientes (no tus empresas ni las internas); automatizaciones y errores cuentan todo. Registra desde el 21-12-2026
            {r && r.pantallasSinVisitas > 0 ? ` · ${r.pantallasSinVisitas} pantallas sin visitas (detalle en Quién usa qué → Nunca usado)` : ''}.
          </p>
        </>
      )}
    </div>
  )
}

function Tarjeta({ t, onErrores }: { t: TarjetaSalud; onErrores: (id: string) => void }) {
  const s = SEMAFORO[t.estado]
  const contenido = (
    <>
      <div className="flex items-start gap-2">
        <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${s.punto}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-medium text-texto-fuerte">{t.nombre}</h3>
          <p className={`text-xs ${s.texto}`}><span className="sr-only">{s.nombre}: </span>{t.motivo}</p>
        </div>
        <span className="shrink-0 text-[11px] text-texto-apagado">{PRODUCTOS[t.producto]}</span>
      </div>
      <div className="mt-2 space-y-0.5 text-xs text-texto-tenue">
        {t.visitas + t.clics > 0
          ? <p><span className="tabular-nums text-texto-medio">{num(t.empresas)}</span> {t.empresas === 1 ? 'empresa' : 'empresas'} · <span className="tabular-nums text-texto-medio">{num(t.personas)}</span> {t.personas === 1 ? 'persona' : 'personas'} · {num(t.visitas)} visitas · {num(t.clics)} clics</p>
          : t.autos.length === 0 && <p className="text-texto-apagado">Nadie la abrió en el período</p>}
        {t.autos.map(a => (
          <p key={a.clave} className="truncate">
            {AUTOMATICAS_USO[a.clave] ?? a.clave}: <span className="tabular-nums text-texto-medio">{num(a.pasadas)}</span> {a.pasadas === 1 ? 'pasada' : 'pasadas'}
            {a.fallos > 0 && <span className="text-problema-texto"> · {a.fallos} {a.fallos === 1 ? 'fallo' : 'fallos'}</span>} · {hace(a.ultima)}
          </p>
        ))}
        {t.errores.abiertos > 0 && <p className="text-texto-suave">Error: {num(t.errores.veces)} {t.errores.veces === 1 ? 'vez' : 'veces'} · último {t.errores.ultima ? hace(t.errores.ultima) : ''}</p>}
        {t.sinVisitas.length > 0 && t.visitas + t.clics > 0 && <p className="truncate text-texto-apagado" title={t.sinVisitas.join(', ')}>Sin visitas: {t.sinVisitas.join(', ')}</p>}
      </div>
    </>
  )
  const base = 'block w-full rounded-xl border bg-tarjeta p-3 text-left'
  return (
    <li>
      {t.errores.abiertos > 0
        ? <button type="button" onClick={() => onErrores(t.id)} aria-label={`${t.nombre}: ver sus errores`} className={`${base} border-linea transition-colors hover:border-linea-fuerte hover:bg-suave`}>{contenido}</button>
        : <div className={`${base} border-linea`}>{contenido}</div>}
    </li>
  )
}
