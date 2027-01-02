'use client'
import { useCallback, useEffect, useState } from 'react'
import { ESCALONES, PLANES, RADAR_PRO, RECARGA_IA, RECARGAS_IA, creditosPago, montoPlan, planConRadar, precioRadarMes, sumarMeses, type Plan } from '@/lib/planes'

// Plataforma → ficha del cliente → Plan y pagos (01-11-2026, migración 138): activar o renovar el plan (módulos y
// créditos del escalón salen solos), recargar créditos de IA, Radar PRO y el historial de pagos.

export interface DatosPlan {
  organizacion_id: number; fundador: boolean; estado: string
  plan: Plan['id'] | null; escalon: number | null; ciclo: 'mensual' | 'trimestral' | null
  plan_hasta: string | null; radar_pro_hasta: string | null; radar_mes_hasta?: string | null
  empresas: { id: number; nombre: string }[]
}
interface Pago {
  id: number; tipo: 'plan' | 'recarga' | 'radar_pro' | 'upgrade' | 'radar_mes'; fecha: string; monto: number | null; plan: string | null; escalon: number | null
  ciclo: string | null; desde: string | null; hasta: string | null; creditos: number | null; nota: string | null; empresa: string | null; por: string | null
}

const ddmmaa = (f: string) => f.split('-').reverse().join('/')
const nombrePlan = (id: string | null) => PLANES.find(p => p.id === id)?.nombre ?? id ?? '—'
const usd = (n: number) => `$${n.toLocaleString('de-DE', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`

export default function PlanCliente({ d, hoy, onCambio, onError }: { d: DatosPlan; hoy: string; onCambio: (msg: string) => void; onError: (e: string) => void }) {
  const [pagos, setPagos] = useState<Pago[] | null>(null)
  const [abierto, setAbierto] = useState<null | 'plan' | 'recarga' | 'radar' | 'radar_mes'>(null)
  const [guardando, setGuardando] = useState(false)
  const cargar = useCallback(() => {
    fetch(`/api/plataforma/organizaciones/${d.organizacion_id}/pagos`).then(r => r.ok ? r.json() : null).then(x => setPagos(x?.pagos ?? []))
  }, [d.organizacion_id])
  useEffect(() => { cargar() }, [cargar])

  // Formulario del plan: por defecto el plan que tiene (o Automatizaciones), desde el día que vence (o hoy).
  const vigente = d.plan_hasta && d.plan_hasta >= hoy
  const [f, setF] = useState({
    plan: (d.plan ?? 'automatizaciones') as Plan['id'], escalon: d.escalon ?? 0, ciclo: (d.ciclo ?? 'mensual') as 'mensual' | 'trimestral',
    extras: 0, monto: '', nota: '',
  })
  const calc = montoPlan(f.plan, f.escalon, f.ciclo, d.fundador, f.extras)
  const hastaPlan = sumarMeses(vigente ? d.plan_hasta! : hoy, calc.meses)
  const [hasta, setHasta] = useState<string | null>(null)
  const [recarga, setRecarga] = useState({ empresa: d.empresas[0]?.id ?? 0, creditos: String(RECARGA_IA.creditos), monto: String(RECARGA_IA.precio), nota: '' })
  const radarVigente = d.radar_pro_hasta && d.radar_pro_hasta >= hoy
  const [radar, setRadar] = useState({ hasta: '', monto: String(RADAR_PRO.precio), nota: '' })
  // 09-11 (mig. 159): Radar mensual (solo Radar, PRO todos los días), para quien paga fuera de Mi plan.
  const mesVigente = d.radar_mes_hasta && d.radar_mes_hasta >= hoy
  const [radarMes, setRadarMes] = useState({ hasta: '', monto: String(precioRadarMes(hoy).precio), nota: '' })
  const hastaMes = radarMes.hasta || sumarMeses(mesVigente ? d.radar_mes_hasta! : hoy, 1)

  const enviar = async (body: object) => {
    setGuardando(true)
    const r = await fetch(`/api/plataforma/organizaciones/${d.organizacion_id}/pagos`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    })
    const x = await r.json().catch(() => null)
    setGuardando(false)
    if (!r.ok) { onError(x?.error ?? 'No se pudo guardar'); return }
    setAbierto(null); cargar(); onCambio(x?.mensaje ?? 'Guardado')
  }
  const num = (v: string) => Number(v.replace(',', '.'))

  const quedan = d.plan_hasta ? Math.round((Date.parse(`${d.plan_hasta}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000) : null
  return (
    <div className="space-y-2.5">
      {d.plan ? (
        <div className="rounded-lg border border-linea px-3 py-2 text-xs space-y-0.5">
          <div><b className="text-texto-fuerte">{nombrePlan(d.plan)}</b> · {ESCALONES[d.escalon ?? 0]?.ventas} ventas/mes · {d.ciclo}</div>
          {d.plan_hasta && <div className={quedan !== null && quedan < 0 ? 'text-problema-texto' : quedan !== null && quedan <= 3 ? 'text-atencion-texto' : 'text-texto-suave'}>
            Pagado hasta el <b>{ddmmaa(d.plan_hasta)}</b>{quedan !== null && (quedan < 0 ? ' · vencido' : quedan === 0 ? ' · vence hoy' : ` · quedan ${quedan} días`)}
          </div>}
          <div className="text-texto-suave">{planConRadar(d.plan) ? <>Radar: Gratis{radarVigente ? <> · <b>PRO todos los días</b> hasta el {ddmmaa(d.radar_pro_hasta!)}</> : ''}</> : 'Sin Radar (Esencial)'}</div>
        </div>
      ) : <p className="text-xs text-texto-tenue">Sin plan todavía. Al activarlo pasa a «Pagando», se prenden los módulos del plan y los créditos de IA del plan. Automatizaciones y Completo traen el Radar Gratis y 1 mes de Radar PRO (todos los días) de regalo; Esencial no trae Radar.</p>}

      <div className="flex flex-wrap gap-1.5">
        {d.estado !== 'propietario' && <button onClick={() => setAbierto(abierto === 'plan' ? null : 'plan')} className="btn-primary text-xs">{d.plan ? 'Registrar pago / renovar' : 'Activar plan'}</button>}
        <button onClick={() => setAbierto(abierto === 'recarga' ? null : 'recarga')} className="btn-secondary text-xs">Recargar créditos IA</button>
        {d.estado !== 'propietario' && planConRadar(d.plan) && <button onClick={() => setAbierto(abierto === 'radar' ? null : 'radar')} className="btn-secondary text-xs">Radar PRO</button>}
        {d.estado !== 'propietario' && !d.plan && <button onClick={() => setAbierto(abierto === 'radar_mes' ? null : 'radar_mes')} className="btn-secondary text-xs">Radar mensual</button>}
      </div>
      {mesVigente && <p className="text-xs text-marca-texto-medio">Radar mensual (PRO todos los días) hasta el <b>{ddmmaa(d.radar_mes_hasta!)}</b>.</p>}

      {abierto === 'radar_mes' && (
        <div className="rounded-lg border border-linea bg-suave p-3 text-xs space-y-2">
          <p className="text-texto-suave">Solo Radar, PRO todos los días. Normal {usd(precioRadarMes(hoy).lista)}/mes{precioRadarMes(hoy).promo ? `; hoy ${usd(precioRadarMes(hoy).precio)} (${precioRadarMes(hoy).promo!.texto})` : ''}. Lo normal es que lo pague en Mi plan y lo apruebes en Cobros.</p>
          <div className="flex flex-wrap gap-3">
            <label className="block">Hasta
              <input type="date" min={hoy} value={hastaMes} onChange={e => setRadarMes({ ...radarMes, hasta: e.target.value })} className="mt-0.5 block border border-linea-control rounded px-2 py-1" />
            </label>
            <label className="block">Cobrado ($)<input inputMode="decimal" value={radarMes.monto} onChange={e => setRadarMes({ ...radarMes, monto: e.target.value })} className="mt-0.5 block w-20 border border-linea-control rounded px-2 py-1" /></label>
          </div>
          <input value={radarMes.nota} onChange={e => setRadarMes({ ...radarMes, nota: e.target.value })} placeholder="Nota (opcional)" className="w-full border border-linea-control rounded px-2 py-1" />
          <button disabled={guardando} onClick={() => enviar({ tipo: 'radar_mes', hasta: hastaMes, monto: num(radarMes.monto) || 0, nota: radarMes.nota })}
            className="btn-primary text-xs">{guardando ? 'Guardando…' : 'Guardar Radar mensual'}</button>
        </div>
      )}

      {abierto === 'plan' && (
        <div className="rounded-lg border border-linea bg-suave p-3 text-xs space-y-2">
          <label className="block">Plan
            <select value={f.plan} onChange={e => setF({ ...f, plan: e.target.value as Plan['id'] })} className="mt-0.5 w-full border border-linea-control rounded px-2 py-1 bg-tarjeta">
              {PLANES.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </label>
          <label className="block">Ventas al mes (escalón)
            <select value={f.escalon} onChange={e => setF({ ...f, escalon: Number(e.target.value) })} className="mt-0.5 w-full border border-linea-control rounded px-2 py-1 bg-tarjeta">
              {ESCALONES.map((e, i) => <option key={i} value={i}>{e.nombre ? `${e.nombre} · ` : ''}{e.ventas} · {usd(e.precios[f.plan])} · {creditosPago(f.plan, i, f.ciclo).toLocaleString('de-DE')} créditos IA</option>)}
            </select>
          </label>
          <div className="flex flex-wrap gap-3">
            {(['mensual', 'trimestral'] as const).map(c => (
              <label key={c} className="flex items-center gap-1"><input type="radio" checked={f.ciclo === c} onChange={() => setF({ ...f, ciclo: c })} />{c === 'mensual' ? 'Mensual' : d.fundador ? 'Trimestral (−30%)' : 'Trimestral (−10%)'}</label>
            ))}
            <label className="flex items-center gap-1">Cuentas ML extra
              <input type="number" min={0} value={f.extras} onChange={e => setF({ ...f, extras: Number(e.target.value) || 0 })} className="w-12 border border-linea-control rounded px-1 py-0.5" />
            </label>
          </div>
          <p className="text-texto-suave">
            {usd(calc.base)}/mes × {calc.meses}{calc.descuento ? ` − ${calc.descuento}%${d.fundador ? ' Fundador' : ''}` : ''}{calc.extras ? ` + ${usd(calc.extras)}/mes cuentas extra` : ''} = <b className="text-texto-fuerte">{usd(calc.total)}</b>
          </p>
          <div className="flex flex-wrap gap-3">
            <label className="block">Pagado hasta
              <input type="date" value={hasta ?? hastaPlan} min={hoy} onChange={e => setHasta(e.target.value)} className="mt-0.5 block border border-linea-control rounded px-2 py-1" />
            </label>
            <label className="block">Cobrado ($)
              <input inputMode="decimal" value={f.monto} placeholder={String(calc.total)} onChange={e => setF({ ...f, monto: e.target.value })} className="mt-0.5 block w-24 border border-linea-control rounded px-2 py-1" />
            </label>
          </div>
          <input value={f.nota} onChange={e => setF({ ...f, nota: e.target.value })} placeholder="Nota (opcional): forma de pago, referencia…" className="w-full border border-linea-control rounded px-2 py-1" />
          <p className="text-texto-suave">Recibe <b>{creditosPago(f.plan, f.escalon, f.ciclo).toLocaleString('de-DE')} créditos de IA</b>, que vencen el {ddmmaa(hasta ?? hastaPlan)}.</p>
          <p className="text-texto-tenue">Al día siguiente del vencimiento la cuenta se pausa sola; 3 días antes le llega el aviso en el sistema y por Telegram.</p>
          <button disabled={guardando} onClick={() => enviar({ tipo: 'plan', plan: f.plan, escalon: f.escalon, ciclo: f.ciclo, hasta: hasta ?? hastaPlan, monto: f.monto ? num(f.monto) : calc.total, nota: f.nota })}
            className="btn-primary text-xs">{guardando ? 'Guardando…' : 'Guardar pago'}</button>
        </div>
      )}

      {abierto === 'recarga' && (
        <div className="rounded-lg border border-linea bg-suave p-3 text-xs space-y-2">
          {d.empresas.length > 1 && (
            <select value={recarga.empresa} onChange={e => setRecarga({ ...recarga, empresa: Number(e.target.value) })} className="w-full border border-linea-control rounded px-2 py-1 bg-tarjeta">
              {d.empresas.map(e => <option key={e.id} value={e.id}>{e.nombre}</option>)}
            </select>
          )}
          <div className="flex flex-wrap gap-1.5">
            {RECARGAS_IA.map(r => (
              <button key={r.creditos} type="button" onClick={() => setRecarga({ ...recarga, creditos: String(r.creditos), monto: String(r.precio) })}
                className={`rounded border px-2 py-0.5 ${num(recarga.creditos) === r.creditos ? 'border-info-linea-fuerte bg-info-fondo' : 'border-linea-control bg-tarjeta'}`}>
                {r.creditos.toLocaleString('de-DE')} · {usd(r.precio)}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="block">Créditos<input inputMode="numeric" value={recarga.creditos} onChange={e => setRecarga({ ...recarga, creditos: e.target.value })} className="mt-0.5 block w-20 border border-linea-control rounded px-2 py-1" /></label>
            <label className="block">Cobrado ($)<input inputMode="decimal" value={recarga.monto} onChange={e => setRecarga({ ...recarga, monto: e.target.value })} className="mt-0.5 block w-20 border border-linea-control rounded px-2 py-1" /></label>
          </div>
          <input value={recarga.nota} onChange={e => setRecarga({ ...recarga, nota: e.target.value })} placeholder="Nota (opcional)" className="w-full border border-linea-control rounded px-2 py-1" />
          <p className="text-texto-tenue">No vencen: se suman a su saldo de créditos. Cobrado $0 = regalo.</p>
          <button disabled={guardando || !(num(recarga.creditos) > 0)} onClick={() => enviar({ tipo: 'recarga', empresa_id: recarga.empresa, creditos: Math.round(num(recarga.creditos)), monto: num(recarga.monto) || 0, nota: recarga.nota })}
            className="btn-primary text-xs">{guardando ? 'Guardando…' : 'Guardar recarga'}</button>
        </div>
      )}

      {abierto === 'radar' && (
        <div className="rounded-lg border border-linea bg-suave p-3 text-xs space-y-2">
          <p className="text-texto-suave">Radar PRO todos los días ({usd(RADAR_PRO.precio)}/mes) hasta la fecha que pongas; después vuelve a Radar Gratis.</p>
          <div className="flex flex-wrap gap-3">
            <label className="block">Hasta
              <input type="date" min={hoy} value={radar.hasta || sumarMeses(radarVigente ? d.radar_pro_hasta! : hoy, 1)} onChange={e => setRadar({ ...radar, hasta: e.target.value })} className="mt-0.5 block border border-linea-control rounded px-2 py-1" />
            </label>
            <label className="block">Cobrado ($)<input inputMode="decimal" value={radar.monto} onChange={e => setRadar({ ...radar, monto: e.target.value })} className="mt-0.5 block w-20 border border-linea-control rounded px-2 py-1" /></label>
          </div>
          <button disabled={guardando} onClick={() => enviar({ tipo: 'radar_pro', hasta: radar.hasta || sumarMeses(radarVigente ? d.radar_pro_hasta! : hoy, 1), monto: num(radar.monto) || 0, nota: radar.nota })}
            className="btn-primary text-xs">{guardando ? 'Guardando…' : 'Guardar Radar PRO'}</button>
        </div>
      )}

      {pagos && pagos.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer select-none text-texto-tenue">Historial de pagos ({pagos.length})</summary>
          <ul className="mt-1.5 space-y-1">
            {pagos.map(p => (
              <li key={p.id} className="flex justify-between gap-2 border-b border-linea-suave pb-1">
                <span>
                  <span className="text-texto-apagado">{new Date(p.fecha).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: 'America/Caracas' })}</span>{' '}
                  {p.tipo === 'plan' ? <>{nombrePlan(p.plan)} · {p.ciclo}{p.hasta ? ` · hasta ${ddmmaa(p.hasta)}` : ''}</>
                    : p.tipo === 'recarga' ? <>Recarga {p.creditos} créditos{p.empresa && d.empresas.length > 1 ? ` · ${p.empresa}` : ''}</>
                    : p.tipo === 'upgrade' ? <>Cambio a {nombrePlan(p.plan)}{p.hasta ? ` · hasta ${ddmmaa(p.hasta)}` : ''}</> : <>{p.tipo === 'radar_mes' ? 'Radar mensual' : 'Radar PRO'}{p.hasta ? ` hasta ${ddmmaa(p.hasta)}` : ''}</>}
                  {p.nota && <span className="text-texto-apagado"> · {p.nota}</span>}
                </span>
                <span className="font-medium whitespace-nowrap">{p.monto != null ? usd(p.monto) : '—'}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
