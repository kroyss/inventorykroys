'use client'
import { useEffect, useState, type ReactNode } from 'react'
import { Icono, type NombreIcono } from './Iconos'
import InternoPanel from './InternoPanel'
import { QuienUsaQue } from './QuienUsaQue'
import { ErroresPanel } from './ErroresPanel'

// Plataforma → Negocio (28-11, el dueño, Fase 3): los números para decidir, este mes contra el anterior. A propósito sin
// filtros ni selectores: cuatro bloques que se leen de un vistazo. Cómo se cuenta cada uno: app/api/plataforma/negocio.
// El detalle: los pagos en su panel, las visitas por anuncio en Ofertas → Prueba 15 días, y el gasto de IA por cuenta
// abajo de todo (28-11: estaba en Interno, pero el dueño lo mira casi a diario).

interface Mes {
  visitantes: number; cuentas: number; con_ml: number; pasaron_a_pagar: number
  renovaron: number; se_fueron: number; pruebas_sin_pagar: number
  cobrado: number; ia_cuentas: number; ia_internas: number
}
interface Datos { mes: Mes; anterior: Mes; hoy: { pagando: number; al_mes: number; falta_n: number; falta_cobrar: number } }

const usd = (n: number, dec = 0) => `$${n.toLocaleString('de-DE', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`
const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)} %` : '—')

export default function NegocioPanel({ onPagos }: { onPagos: () => void }) {
  const verGastoIA = () => document.getElementById('gasto-ia')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const [d, setD] = useState<Datos | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let vivo = true
    fetch('/api/plataforma/negocio').then(async r => {
      const x = await r.json().catch(() => ({}))
      if (!vivo) return
      if (r.ok) setD(x); else setError(x.error ?? 'No se pudo cargar')
    }).catch(() => { if (vivo) setError('No se pudo cargar') })
    return () => { vivo = false }
  }, [])

  if (error) return <p className="text-sm text-red-700">{error}</p>
  if (!d) return (
    <div className="grid gap-3 md:grid-cols-2" aria-busy="true">
      {[0, 1, 2, 3].map(i => <div key={i} className="h-40 animate-pulse rounded-xl bg-neutral-100 motion-reduce:animate-none" />)}
    </div>
  )
  const { mes: m, anterior: a, hoy } = d

  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-500">Este mes contra el mes anterior. Sin tus empresas ni las internas.</p>
      <div className="grid gap-3 md:grid-cols-2">
        <Bloque icono="dinero" titulo="Dinero" accion={<button onClick={onPagos} className="btn-secondary text-xs">Ver pagos</button>}>
          <Cifra valor={usd(m.cobrado)} etiqueta="cobrado este mes" antes={usd(a.cobrado)} />
          <p className="text-sm text-neutral-600">
            {hoy.falta_n > 0 ? (
              <>
                Falta cobrar este mes: <b className="font-semibold tabular-nums text-neutral-900">{usd(hoy.falta_cobrar)}</b> de{' '}
                <b className="font-semibold tabular-nums text-neutral-900">{hoy.falta_n}</b> {hoy.falta_n === 1 ? 'plan que vence' : 'planes que vencen'} antes
                de fin de mes. Si {hoy.falta_n === 1 ? 'renueva' : 'renuevan'}, cierras en{' '}
                <b className="font-semibold tabular-nums text-neutral-900">{usd(m.cobrado + hoy.falta_cobrar)}</b>.
              </>
            ) : 'No queda ningún plan por cobrar este mes.'}
          </p>
          <p className="text-sm text-neutral-600">
            Si {hoy.pagando === 1 ? 'el cliente pagara' : `los ${hoy.pagando} clientes pagaran`} mes a mes con sus planes actuales:{' '}
            <b className="font-semibold tabular-nums text-neutral-900">{usd(hoy.al_mes)}</b> al mes.
          </p>
        </Bloque>

        <Bloque icono="persona" titulo="De visita a cliente">
          <ol className="space-y-1.5">
            <Paso n={m.visitantes} antes={a.visitantes} t="vieron la página de registro" />
            <Paso n={m.cuentas} antes={a.cuentas} t="crearon su cuenta" tasa={pct(m.cuentas, m.visitantes)} />
            <Paso n={m.con_ml} antes={a.con_ml} t="de esas, conectaron MercadoLibre" tasa={pct(m.con_ml, m.cuentas)} />
            <Paso n={m.pasaron_a_pagar} antes={a.pasaron_a_pagar} t="pasaron de la prueba a pagar" />
          </ol>
        </Bloque>

        <Bloque icono="repetir" titulo="Se quedan y se van">
          <ol className="space-y-1.5">
            <Paso n={m.renovaron} antes={a.renovaron} t="renovaron su plan" />
            <Paso n={m.se_fueron} antes={a.se_fueron} t="se fueron: venció su plan sin pagar" malo />
            <Paso n={m.pruebas_sin_pagar} antes={a.pruebas_sin_pagar} t="pruebas que terminaron sin pagar" malo />
          </ol>
        </Bloque>

        <Bloque icono="pieza" titulo="IA" accion={<button onClick={verGastoIA} className="btn-secondary text-xs">Ver detalle</button>}>
          <Cifra valor={usd(m.ia_cuentas, 2)} etiqueta="pagado a Anthropic por lo que usaron tus clientes" antes={usd(a.ia_cuentas, 2)} />
          <p className="text-sm text-neutral-600">
            {m.cobrado > 0 ? <>Es el <b className="font-semibold tabular-nums text-neutral-900">{pct(m.ia_cuentas, m.cobrado)}</b> de lo cobrado este mes. </> : null}
            Tus pruebas internas: <span className="tabular-nums">{usd(m.ia_internas, 2)}</span>.
          </p>
        </Bloque>
      </div>

      {/* 21-12 (el dueño): Centro de control · Errores centralizados (mig. 233). */}
      <section id="errores" className="scroll-mt-4 space-y-3 pt-4">
        <h2 className="text-base font-semibold text-neutral-900">Errores</h2>
        <ErroresPanel />
      </section>

      {/* 06-12 (el dueño): qué pantallas y momentos clave usan los clientes (mig. 211). */}
      <section id="quien-usa-que" className="scroll-mt-4 space-y-3 pt-4">
        <h2 className="text-base font-semibold text-neutral-900">Quién usa qué</h2>
        <QuienUsaQue />
      </section>

      <section id="gasto-ia" className="scroll-mt-4 space-y-3 pt-4">
        <h2 className="text-base font-semibold text-neutral-900">Gasto de IA en detalle</h2>
        <InternoPanel />
      </section>
    </div>
  )
}

function Bloque({ icono, titulo, accion, children }: { icono: NombreIcono; titulo: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
      <header className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-neutral-100 text-neutral-600"><Icono n={icono} className="h-4 w-4" /></span>
        <h2 className="flex-1 text-sm font-semibold text-neutral-900">{titulo}</h2>
        {accion}
      </header>
      {children}
    </section>
  )
}

function Cifra({ valor, etiqueta, antes }: { valor: string; etiqueta: string; antes: string }) {
  return (
    <div>
      <div className="text-2xl font-semibold tabular-nums text-neutral-900">{valor}</div>
      <div className="text-sm text-neutral-600">{etiqueta}</div>
      <div className="text-xs text-neutral-400">Mes anterior: <span className="tabular-nums">{antes}</span></div>
    </div>
  )
}

function Paso({ n, antes, t, tasa, malo = false }: { n: number; antes: number; t: string; tasa?: string; malo?: boolean }) {
  return (
    <li className="flex items-baseline gap-2 text-sm">
      <b className={`w-10 shrink-0 text-right text-lg font-semibold tabular-nums ${malo && n > 0 ? 'text-amber-700' : 'text-neutral-900'}`}>{n}</b>
      <span className="min-w-0 flex-1 text-neutral-700">{t}{tasa && <span className="text-neutral-400"> ({tasa})</span>}</span>
      <span className="shrink-0 text-xs tabular-nums text-neutral-400" title="Mes anterior">antes {antes}</span>
    </li>
  )
}
