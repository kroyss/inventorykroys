'use client'
// Programa Despegue en Plataforma (21-10, migración 112): el contador de cupos de la página /despegue (se sube a
// mano cuando alguien paga: el cobro va por Telegram) y cómo va la página (entraron, vieron el video, tocaron
// "Apartar mi cupo").
import { useEffect, useState } from 'react'
import { Icono } from './Iconos'
import { CASO_FINAL } from '@/lib/despegue'

interface Datos {
  grupo: { nombre: string; cupos: number; tomados: number; inicio: string; aparta_hasta: string; caso_inicio: string; caso_ventas: number } | null
  embudo: { personas: number; video: number; telegram: number; personas_hoy: number; telegram_hoy: number }
  origenes: { origen: string; personas: number; telegram: number }[]
}

const dd = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`

export default function DespegueCard() {
  const [d, setD] = useState<Datos | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    fetch('/api/plataforma/despegue').then(r => (r.ok ? r.json() : null)).then(j => { if (vivo && j) setD(j) }).catch(() => {})
    return () => { vivo = false }
  }, [])

  const cambiar = async (cambio: { tomados?: number; caso_ventas?: number }) => {
    if (!d?.grupo) return
    setGuardando(true); setError(null)
    const r = await fetch('/api/plataforma/despegue', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambio),
    }).catch(() => null)
    const j = await r?.json().catch(() => ({}))
    setGuardando(false)
    if (!r?.ok) { setError(j?.error ?? 'No se pudo guardar'); return }
    setD(x => x && x.grupo ? { ...x, grupo: { ...x.grupo, tomados: j.tomados, caso_ventas: j.caso_ventas } } : x)
  }

  if (!d) return null
  const g = d.grupo
  const enlace = typeof window !== 'undefined' ? `${window.location.origin}/despegue` : '/despegue'
  return (
    <div className="rounded-xl border border-marca-linea-media bg-tarjeta px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-texto"><Icono n="cohete" className="mr-1 h-4 w-4 text-texto-tenue" />Programa Despegue{g ? <span className="font-normal text-texto-tenue"> · {g.nombre}</span> : null}</p>
        <a href={enlace} target="_blank" rel="noreferrer" className="text-xs text-texto-tenue underline hover:text-texto">Ver la página ↗</a>
      </div>
      {g ? (
        <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="text-xs text-texto-tenue">Cupos pagados (lo que dice la página: «Quedan {g.cupos - g.tomados} de {g.cupos}»)</p>
            <div className="mt-2 flex items-center gap-3">
              <button type="button" onClick={() => cambiar({ tomados: g.tomados - 1 })} disabled={guardando || g.tomados <= 0}
                className="btn-secondary !px-3 text-lg leading-none" aria-label="Uno menos">−</button>
              <span className="min-w-[4.5rem] text-center text-2xl font-semibold tabular-nums">{g.tomados} / {g.cupos}</span>
              <button type="button" onClick={() => cambiar({ tomados: g.tomados + 1 })} disabled={guardando || g.tomados >= g.cupos}
                className="btn-primary !px-3 text-lg leading-none" aria-label="Uno más (pagó)">+</button>
            </div>
            <div className="mt-2 flex gap-1">
              {Array.from({ length: g.cupos }, (_, i) => (
                <span key={i} className={`h-2 flex-1 rounded-full ${i < g.tomados ? 'bg-marca-vivo' : 'bg-relleno-fuerte'}`} />
              ))}
            </div>
            <p className="mt-2 text-xs text-texto-tenue">Apartan hasta el {dd(g.aparta_hasta)} · inicio {dd(g.inicio)}. Toca + cuando alguien paga.</p>
            {error && <p className="mt-1 text-xs text-problema-texto-suave">{error}</p>}
            {/* 16-11 (el dueño): el caso real terminó; la página muestra el resultado fijo (CASO_FINAL en lib/despegue.ts). */}
            <div className="mt-4 border-t border-linea-suave pt-3">
              <p className="text-xs text-texto-tenue">Mi cuenta (caso real) · <b className="text-texto-medio">completado</b></p>
              <p className="mt-1 text-sm text-texto">MercadoLíder en {CASO_FINAL.dias} días, más de {CASO_FINAL.ventas} ventas.</p>
              <p className="mt-1 text-xs text-texto-tenue">Ya no suma ventas: la página muestra este resultado final.</p>
            </div>
          </div>
          <div className="text-xs text-texto-suave">
            <p className="font-medium text-texto">La página</p>
            <div className="mt-1 grid grid-cols-3 gap-2 text-center">
              {([['Entraron', d.embudo.personas, d.embudo.personas_hoy], ['Vieron el video', d.embudo.video, null],
                 ['Tocaron Telegram', d.embudo.telegram, d.embudo.telegram_hoy]] as const).map(([t, n, h]) => (
                <div key={t} className="rounded-lg bg-suave px-2 py-2">
                  <p className="text-lg font-semibold tabular-nums text-texto-fuerte">{n}</p>
                  <p className="leading-tight text-texto-tenue">{t}</p>
                  {h != null && <p className="text-[11px] text-marca-texto">{h} hoy</p>}
                </div>
              ))}
            </div>
            {d.origenes.length > 0 && (
              <p className="mt-2 text-texto-tenue">
                Llegaron por: {d.origenes.map(o => `${o.origen} ${o.personas}${o.telegram ? ` (${o.telegram} a Telegram)` : ''}`).join(' · ')}
              </p>
            )}
          </div>
        </div>
      ) : <p className="mt-2 text-xs text-texto-tenue">No hay grupo cargado (migración 112).</p>}
    </div>
  )
}
