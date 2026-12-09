'use client'
import InventarioBasicoTodos from './InventarioBasicoTodos'
import { useState } from 'react'
import Segmentos from './Segmentos'
import { ESCALONES, PLANES, PLANES_PROXIMAMENTE, RECARGAS_IA, CREDITOS_PRUEBA, CUENTAS_INCLUIDAS, CUENTA_EXTRA,
  DESCUENTO_TRIMESTRAL, DESCUENTO_FUNDADOR, RADAR_PRO, precioRadarMes } from '@/lib/planes'
import { VisitasRegistro } from './ResumenPanel'
import DespegueCard from './DespegueCard'
import FundadoresPanel from './FundadoresPanel'
import PruebasRadar from './PruebasRadar'

const usd = (n: number) => `$${n.toLocaleString('de-DE', { maximumFractionDigits: 2 })}`
const ddmm = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`

/** Plataforma → Ofertas (antes Programas y promos; 12-11, fase 2): arriba lo que está vigente (planes, precios, promos, prueba de 15
 *  días); abajo, plegado, el historial de los programas que ya pasaron (Despegue Grupo 1, Fundadores). Los precios se
 *  leen de lib/planes.ts (la misma fuente que /precios): aquí solo se miran. */
export default function ProgramasPanel({ hoy, visitas }: { hoy: string; visitas: unknown }) {
  const radar = precioRadarMes(hoy || new Date().toLocaleDateString('en-CA', { timeZone: 'America/Caracas' }))
  // 14-11: segmentos en vez de una página larga con plegables al final (lo vigente primero; lo que pasó, aparte).
  const [sub, setSub] = useState<'precios' | 'prueba' | 'basico' | 'radar' | 'archivo'>('precios')
  // 28-11 (el dueño, Fase 1): lo que ya pasó (Despegue Grupo 1, Fundadores) va junto en «Archivo», aparte de lo vigente.
  const [archivo, setArchivo] = useState<'despegue' | 'fundadores'>('fundadores')
  return (
    <div className="space-y-4">
      <Segmentos etiqueta="Ofertas" valor={sub} onCambio={setSub} items={[
        { k: 'precios', t: 'Planes y precios' }, { k: 'prueba', t: 'Prueba 15 días' }, { k: 'basico', t: 'Inventario Básico' }, { k: 'radar', t: 'Prueba Radar' },
        { k: 'archivo', t: 'Archivo' }]} />

      {sub === 'precios' && <section className="space-y-3">
        <p className="text-sm text-neutral-500">Lo que se ofrece hoy. Es lo mismo que muestra la página pública de precios.</p>

        <div className="bg-white rounded-xl border border-neutral-200 shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200">
                <th className="px-4 py-2.5 font-medium">Ventas al mes</th>
                {PLANES.map(p => (
                  <th key={p.id} className="px-3 py-2.5 font-medium text-right whitespace-nowrap">
                    {p.nombre}{PLANES_PROXIMAMENTE.includes(p.id) && <span className="ml-1 text-[10px] text-amber-700">próximamente</span>}
                  </th>
                ))}
                <th className="px-4 py-2.5 font-medium text-right whitespace-nowrap" title="Se regalan una sola vez, con el primer plan">Créditos IA</th>
              </tr>
            </thead>
            <tbody>
              {ESCALONES.map(e => (
                <tr key={e.ventas} className="border-b border-neutral-100 last:border-0">
                  <td className="px-4 py-2 text-neutral-800 whitespace-nowrap">{e.ventas}{e.nombre && <span className="ml-1 text-xs text-neutral-400">{e.nombre}</span>}</td>
                  {PLANES.map(p => <td key={p.id} className="px-3 py-2 text-right num">{usd(e.precios[p.id])}</td>)}
                  <td className="px-4 py-2 text-right num text-neutral-600">{e.creditos.toLocaleString('de-DE')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-2 text-xs text-neutral-400 border-t border-neutral-100">
            {CUENTAS_INCLUIDAS} cuentas de ML incluidas, cada extra {usd(CUENTA_EXTRA)} · trimestral −{DESCUENTO_TRIMESTRAL}% · Fundadores −{DESCUENTO_FUNDADOR}% de por vida (no se suman)
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Tarjeta titulo="Radar mensual (solo Radar)"
            valor={radar.promo ? <>{usd(radar.precio)} <s className="text-sm font-normal text-neutral-400">{usd(radar.lista)}</s></> : usd(radar.precio)}
            detalle={radar.promo ? `Promo ${radar.promo.texto}, hasta el ${ddmm(radar.promo.hasta)} · PRO todos los días` : 'PRO todos los días del mes pagado'}
            resaltar={!!radar.promo} />
          <Tarjeta titulo="Radar PRO todos los días" valor={`+${usd(RADAR_PRO.precio)}/mes`} detalle="Con Automatizaciones o Completo (1er mes gratis)" />
          <Tarjeta titulo="Recargas de créditos IA" valor={RECARGAS_IA.map(r => usd(r.precio)).join(' · ')}
            detalle={RECARGAS_IA.map(r => `${r.creditos.toLocaleString('de-DE')}`).join(' · ') + ' créditos · no vencen'} />
        </div>

      </section>}

      {sub === 'prueba' && <section className="space-y-3">
        <div className="bg-white rounded-xl border border-neutral-200 shadow-sm p-4 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-neutral-900">Prueba gratis de 15 días (autoregistro)</h3>
            <p className="text-sm text-neutral-500">
              Desde /registro: Automatizaciones + Pagos ME, el Inventario Básico y {CREDITOS_PRUEBA} créditos de IA, más el Radar en vista de prueba (10 búsquedas en 7 días, desde el 18-11). Los 15 días corren desde el alta; una prueba por cuenta de ML.
            </p>
          </div>
          <VisitasRegistro inicial={visitas} />
        </div>
      </section>}

      {sub === 'basico' && <section className="space-y-2"><InventarioBasicoTodos /></section>}

      {sub === 'radar' && <section className="space-y-2"><PruebasRadar /></section>}

      {sub === 'archivo' && <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-sm text-neutral-500">Programas que ya terminaron. Quedan para consultar.</p>
          <Segmentos etiqueta="Programa" valor={archivo} onCambio={setArchivo} items={[
            { k: 'fundadores', t: 'Fundadores' }, { k: 'despegue', t: 'Despegue · Grupo 1' }]} />
        </div>
        {archivo === 'despegue' ? <DespegueCard /> : <FundadoresPanel />}
      </section>}
    </div>
  )
}

function Tarjeta({ titulo, valor, detalle, resaltar = false }: { titulo: string; valor: React.ReactNode; detalle: string; resaltar?: boolean }) {
  return (
    <div className={`rounded-xl border shadow-sm px-4 py-3 min-w-0 ${resaltar ? 'bg-lime-50 border-lime-200' : 'bg-white border-neutral-200'}`}>
      <div className="text-xs text-neutral-500">{titulo}</div>
      <div className="text-lg font-semibold text-neutral-900 num">{valor}</div>
      <div className="text-xs text-neutral-500">{detalle}</div>
    </div>
  )
}
