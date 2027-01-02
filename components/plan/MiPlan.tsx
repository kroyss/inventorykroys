'use client'

// Mi plan (02-11-2026, migración 141): el cliente ve su estado y lo que paga según sus ventas, paga por Pago Móvil o
// (Binance quitado 09-12: solo Pago Móvil), adjunta la captura y la referencia, y sigue el estado de su pago. El dueño lo aprueba en Plataforma → Cobros.
// `acceso`: entra desde /renovar (cuenta vencida, sin sesión) con el acceso firmado de /api/mi-plan/entrar.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CobroFila, SituacionPlan } from '@/lib/cobros'
import { NOTA_CREDITOS, RECARGAS_IA, pierdeAlBajar, ganaAlSubir, planSiguiente } from '@/lib/planes'
import QueEsRadar from './QueEsRadar'

const fmtUsd = (n: number) => `$${n.toLocaleString('de-DE', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`
const fmtBs = (n: number) => `Bs ${n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const r2 = (n: number) => Math.round(n * 100) / 100
const ddmm = (f: string | null) => f ? f.split('-').reverse().join('/') : '—'
const TIPOS_CAPTURA = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf']

// 12-11 (el dueño): pasos con número en círculo, como una página de pago.
function Titulo({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-texto-fuerte">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-info-solido-fuerte text-xs font-bold text-sobre-color">{n}</span>
      {children}
    </h2>
  )
}
// Suma meses a YYYY-MM-DD (como sumarMeses del servidor): para mostrar hasta cuándo valen los créditos del plan.
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const NOMBRE_PLAN: Record<string, string> = { esencial: 'Esencial', automatizaciones: 'Automatizaciones', completo: 'Completo' }
const METODO: Record<string, string> = { pago_movil: 'Pago Móvil', binance: 'Binance' }
const titulo = (k: CobroFila) => k.tipo === 'radar_mes' ? 'Radar mensual (PRO todos los días)' : k.tipo === 'recarga' ? 'Recarga de créditos de IA' : k.tipo === 'radar_pro' ? 'Radar PRO (1 mes)' : k.tipo === 'upgrade' ? `Cambio a ${NOMBRE_PLAN[k.plan] ?? k.plan}` : (NOMBRE_PLAN[k.plan] ?? k.plan)

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false)
  return (
    // 06-11 (el dueño): ícono de copiar (dos hojas) en vez de la palabra; al copiar, un ✓ verde un momento.
    <button type="button" title={ok ? 'Copiado' : 'Copiar'} aria-label={ok ? 'Copiado' : `Copiar ${texto}`}
      onClick={() => { navigator.clipboard?.writeText(texto).then(() => { setOk(true); setTimeout(() => setOk(false), 1500) }).catch(() => {}) }}
      className={`ml-2 inline-flex h-7 w-7 items-center justify-center rounded-md align-middle ${ok ? 'text-bien-texto-suave' : 'text-texto-apagado hover:bg-info-fondo hover:text-info-texto'}`}>
      {ok
        ? <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}><path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" /></svg>
        : <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.6}><rect x="7" y="7" width="10" height="10" rx="2" /><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /></svg>}
    </button>
  )
}

function Dato({ etiqueta, valor, copiar = true }: { etiqueta: string; valor: string; copiar?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1 border-b border-linea-suave last:border-0">
      <span className="text-texto-tenue text-sm">{etiqueta}</span>
      <span className="flex items-center text-sm font-medium text-texto-fuerte text-right">{valor}{copiar ? <Copiar texto={valor.replace(/^Bs |^\$/, '')} /> : <span className="ml-2 w-7" />}</span>
    </div>
  )
}

/** 15-11: lista de lo que se gana o se pierde al cambiar de plan (los textos de /precios, máximo 5). */
function Lista({ items, cls }: { items: string[]; cls: string }) {
  return (
    <ul className={`mt-1 space-y-0.5 text-xs ${cls}`}>
      {items.slice(0, 5).map(t => <li key={t} className="flex gap-1.5"><span aria-hidden>•</span><span>{t}</span></li>)}
    </ul>
  )
}

// 05-12 (el dueño): desde el Radar («Agregar PRO») llega con ?compra=radar_pro: con plan activo abre «Agregar Radar PRO»;
// en prueba (todavía sin plan) deja marcado el Radar PRO junto al plan. Desde Modo Completo (ya usó la prueba) llega con
// ?compra=completo: con plan activo abre «Mejorar mi plan» → Completo; sin plan deja elegido el plan Completo.
const mil = (n: number) => n.toLocaleString('de-DE')
const mayus = (t: string) => t[0].toUpperCase() + t.slice(1)
/** Si renovó antes hay dos entregas vigentes con fechas distintas: se dice cuánto vence en cada una. */
const venceTxt = (p: { vence: string; lotes: { quedan: number; vence: string }[] }) =>
  p.lotes.length > 1 ? p.lotes.map(l => `${mil(l.quedan)} vencen el ${ddmm(l.vence)}`).join(' y ') : `vencen el ${ddmm(p.vence)}`

export default function MiPlan({ acceso, pedido }: { acceso?: string; pedido?: 'radar_pro' | 'completo' | 'recarga' }) {
  const [s, setS] = useState<SituacionPlan | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [plan, setPlan] = useState<string>('automatizaciones')
  const [ciclo, setCiclo] = useState<'mensual' | 'trimestral'>('mensual')
  // 12-11 (el dueño): Radar PRO junto con el plan, los meses que no cubre el regalo (1er mes gratis, los demás se pagan).
  const [conPro, setConPro] = useState(false)
  // 06-11 (Plan A/B): qué paga — renovar el plan, 1 mes de Radar PRO aparte o pasar a un plan mejor.
  const [compra, setCompra] = useState<'plan' | 'radar_pro' | 'upgrade' | 'recarga' | 'radar_mes'>('plan')
  const [paquete, setPaquete] = useState(0)
  const [mejora, setMejora] = useState<string>('')
  const metodo = 'pago_movil' as const
  const [referencia, setReferencia] = useState('')
  const [fecha, setFecha] = useState(hoyLocal())
  const [archivo, setArchivo] = useState<File | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [cambiarPlan, setCambiarPlan] = useState(false)
  const pedidoAplicado = useRef(false)
  const headers = useMemo((): Record<string, string> => (acceso ? { 'x-renovar': acceso } : {}), [acceso])

  const cargar = useCallback(async () => {
    const r = await fetch('/api/mi-plan', { headers, cache: 'no-store' }).catch(() => null)
    if (!r?.ok) { setError(r ? ((await r.json().catch(() => ({}))).error ?? 'No se pudo cargar tu plan') : 'Sin conexión'); return }
    const d = await r.json() as SituacionPlan
    setS(d); setPlan(d.planSugerido); setMejora(d.mejoras[0]?.plan ?? '')
    if (pedido && !pedidoAplicado.current) {
      pedidoAplicado.current = true
      // 07-12: desde el aviso de créditos → Créditos de IA (vencida no puede recargar: se queda en Plan, que es lo que toca pagar).
      if (pedido === 'recarga') { if (d.estado !== 'vencido') setCompra('recarga') }
      else if (pedido === 'radar_pro') {
        if (d.radarProCompra) setCompra('radar_pro')
        else if (!d.soloRadar) setConPro(true)
      } else if (d.mejoras.some(m => m.plan === 'completo')) { setCompra('upgrade'); setMejora('completo') }
      else if (!d.soloRadar) setPlan('completo')
    }
  }, [headers, pedido])
  useEffect(() => { cargar() }, [cargar])

  // Captura: botón, arrastrar o pegar (Ctrl+V), con vista previa antes de enviar (12-11).
  const [arrastrando, setArrastrando] = useState(false)
  const tomarArchivo = useCallback((f: File | null | undefined) => {
    if (!f) return
    if (!TIPOS_CAPTURA.includes(f.type)) { setError('La captura debe ser una imagen (PNG, JPG) o un PDF'); return }
    setError(null); setArchivo(f)
  }, [])
  const vista = useMemo(() => (archivo?.type.startsWith('image/') ? URL.createObjectURL(archivo) : null), [archivo])
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista) }, [vista])
  useEffect(() => {
    const pegar = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? [])[0]
      if (f) { e.preventDefault(); tomarArchivo(f) }
    }
    window.addEventListener('paste', pegar)
    return () => window.removeEventListener('paste', pegar)
  }, [tomarArchivo])

  if (error && !s) return <p className="text-sm text-problema-texto">{error}</p>
  if (!s) return <p className="text-sm text-texto-tenue">Cargando tu plan…</p>

  const op = s.opciones.find(o => o.id === plan) ?? s.opciones[0]
  // 15-11 (el dueño): qué cambia al mover el plan, contra su plan o, sin plan (prueba o prueba vencida), contra la prueba
  // = Automatizaciones. Baja → «dejas de tener» (ámbar); sube → «ganas» (verde); su plan → invitación al siguiente.
  // 30-11: en prueba usando Inventario la base es Completo: bajar a Automatizaciones avisa «dejas de tener Inventario».
  // 29-12 (el dueño): si lo tiene pero NO lo usó, la base es Automatizaciones y una nota tranquila lo aclara (sin ámbar).
  const base = (s.plan ?? s.planSugerido) as string
  const pierde = pierdeAlBajar(base, op.id)
  const gana = ganaAlSubir(base, op.id)
  // La nota de la prueba reemplaza a «¿Pasas a Completo?» (dirían lo mismo).
  const sinUsar = s.inventarioPrueba === 'sin_usar'
  const sig = op.id === base && !sinUsar ? planSiguiente(base, s.disponibles) : null
  const opSig = sig ? s.opciones.find(o => o.id === sig) : undefined
  const opBase = s.opciones.find(o => o.id === base)
  const opCompleto = s.opciones.find(o => o.id === 'completo'), opAutom = s.opciones.find(o => o.id === 'automatizaciones')
  const mej = s.mejoras.find(m => m.plan === mejora) ?? s.mejoras[0]
  // 09-11 (mig. 157): recargas de créditos de IA, en prueba o con plan activo.
  const puedeRecargar = s.estado !== 'vencido'
  // 09-11 (mig. 159): cuenta de SOLO Radar → lo único que paga es el Radar mensual.
  const tipo = s.soloRadar ? 'radar_mes' : compra === 'radar_pro' && s.radarProCompra ? 'radar_pro' : compra === 'upgrade' && mej ? 'upgrade'
    : compra === 'recarga' && puedeRecargar ? 'recarga' : 'plan'
  const pq = RECARGAS_IA[paquete] ?? RECARGAS_IA[0]
  const mesesPro = op.radar ? (s.radarPro.regalo ? (ciclo === 'trimestral' ? 2 : 0) : (ciclo === 'trimestral' ? 3 : 1)) : 0
  const pro = tipo === 'plan' && conPro && mesesPro > 0 ? s.radarPro.precio * mesesPro : 0
  const total = pro + (tipo === 'radar_mes' ? s.radarMes.precio : tipo === 'recarga' ? pq.precio : tipo === 'radar_pro' ? s.radarProCompra!.precio : tipo === 'upgrade' ? mej!.monto
    : Math.round((ciclo === 'trimestral' ? op.trimestral : op.mensual) * 100) / 100)
  const bs = s.tasaBcv ? Math.round(total * s.tasaBcv * 100) / 100 : null
  const enRevision = s.ultimo?.estado === 'revision'
  const comprobante = (k: CobroFila) => `/api/mi-plan/comprobante/${k.id}${acceso ? `?acceso=${encodeURIComponent(acceso)}` : ''}`
  // Precio por mes según el ciclo elegido y lo que se ahorra con el trimestral (Fundadores: −20% mensual, −30% trimestral).
  const porMes = (o: { mensual: number; trimestral: number }) => r2(ciclo === 'trimestral' ? o.trimestral / 3 : o.mensual)
  const ahorro = r2(op.mensual * 3 - op.trimestral)
  const pctAhorro = op.mensual > 0 ? Math.round(ahorro / (op.mensual * 3) * 100) : 0
  const meses = ciclo === 'trimestral' ? 3 : 1
  const descCiclo = op.desc[ciclo]
  // Fundador: su descuento nunca es menor que el trimestral (no se suman), así que el que aplica es el suyo.
  const esDescFundador = s.fundador && descCiclo > 0
  const listaMes = r2(op.base + op.extrasMes)
  // Diferencia real por mes (su escalón, su ciclo y su descuento de Fundador) contra su plan.
  const difMes = opBase ? r2(porMes(op) - porMes(opBase)) : 0

  // Resumen tipo factura: de dónde sale el total (12-11).
  const lineas: { t: string; usd: number }[] =
    tipo === 'radar_mes' ? [{ t: 'Radar PRO todos los días · 1 mes', usd: s.radarMes.precio }]
    : tipo === 'recarga' ? [{ t: `${pq.creditos.toLocaleString('de-DE')} créditos de IA`, usd: pq.precio }]
    : tipo === 'radar_pro' ? [{ t: 'Radar PRO todos los días · 1 mes', usd: s.radarProCompra!.precio }]
    : tipo === 'upgrade' ? [{ t: `Cambio a ${mej!.nombre} hasta el ${ddmm(s.vence)}`, usd: mej!.monto }]
    : [
        // Las mismas líneas que se guardan en Plataforma → Cobros (desglosePlan): lista, descuento (solo el plan), cuentas extra.
        { t: `${op.nombre} · ${fmtUsd(op.base)}/mes × ${meses} ${meses === 1 ? 'mes' : 'meses'}`, usd: r2(op.base * meses) },
        ...(descCiclo > 0 ? [{ t: `Descuento ${esDescFundador ? 'Fundador' : 'trimestral'} −${descCiclo}%`, usd: -r2(op.base * meses * descCiclo / 100) }] : []),
        ...(op.extrasMes > 0 ? [{ t: `${s.cuentasExtra} cuenta${s.cuentasExtra === 1 ? '' : 's'} de ML extra × ${meses} ${meses === 1 ? 'mes' : 'meses'}`, usd: r2(op.extrasMes * meses) }] : []),
        ...(pro > 0 ? [{ t: `Radar PRO ${mesesPro === 1 ? '· 1 mes' : `× ${mesesPro} meses`}`, usd: pro }] : []),
      ]
  // Días que le quedan a la prueba o al plan (ámbar con 3 o menos).
  const dias = s.vence && !s.soloRadar && s.estado !== 'vencido' ? Math.round((Date.parse(s.vence) - Date.parse(hoyLocal())) / 864e5) : null
  const textoDias = dias == null ? null : dias <= 0 ? 'vence hoy' : dias === 1 ? 'queda 1 día' : `quedan ${dias} días`

  const enviar = async () => {
    setError(null)
    if (referencia.trim().length < 3) { setError('Escribe la referencia del pago'); return }
    if (!archivo) { setError('Adjunta la captura del pago'); return }
    setEnviando(true)
    const f = new FormData()
    f.set('tipo', tipo); f.set('plan', tipo === 'upgrade' ? mej!.plan : plan); f.set('ciclo', ciclo); f.set('metodo', metodo)
    if (tipo === 'recarga') f.set('paquete', String(paquete))
    if (pro > 0) f.set('radar_pro', '1')
    f.set('referencia', referencia.trim()); f.set('fecha_pago', fecha); f.set('archivo', archivo)
    const r = await fetch('/api/mi-plan', { method: 'POST', headers, body: f }).catch(() => null)
    setEnviando(false)
    if (!r?.ok) { setError(r ? ((await r.json().catch(() => ({}))).error ?? 'No se pudo enviar') : 'Sin conexión: vuelve a intentar'); return }
    setReferencia(''); setArchivo(null)
    await cargar()
  }

  const estadoTexto = s.soloRadar
    ? (s.radarMes.hasta ? <>Radar PRO activo hasta el <b>{ddmm(s.radarMes.hasta)}</b>. Puedes pagar el mes siguiente cuando quieras.</>
      : <>Tu Radar no está activo. Paga 1 mes para entrar con <b>Radar PRO todos los días</b>.</>)
    : s.estado === 'activo' ? <>Plan <b>{NOMBRE_PLAN[s.plan ?? ''] ?? s.plan}</b> activo hasta el <b>{ddmm(s.vence)}</b></>
    : s.estado === 'prueba' ? <>Prueba gratis hasta el <b>{ddmm(s.vence)}</b></>
    : <>Tu {s.plan ? 'plan' : 'prueba gratis'} venció{s.vence ? <> el <b>{ddmm(s.vence)}</b></> : null}. Paga para reactivar tu cuenta: tus datos se conservan.</>

  return (
    <div className="space-y-4">
      {/* Estado */}
      <section className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border px-4 py-3 text-sm shadow-sm ${s.estado === 'vencido' && !s.soloRadar ? 'bg-problema-fondo border-problema-linea text-problema-texto-fuerte' : 'bg-tarjeta border-linea text-texto'}`}>
        <span>{estadoTexto}</span>
        {textoDias && (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${dias! <= 3 ? 'bg-atencion-fondo-fuerte text-atencion-texto-fuerte' : 'bg-relleno text-texto-suave'}`}>{textoDias}</span>
        )}
        {s.fundador && <span className="text-xs bg-marca-fondo-fuerte text-marca-texto-medio rounded-full px-2.5 py-0.5 font-semibold">Fundador −{op.desc.mensual}% mensual · −{op.desc.trimestral}% trimestral</span>}
        {/* 22-12 (mig. 234): los dos saldos de créditos de IA. */}
        {!s.soloRadar && s.saldoIA != null && (s.creditosPlan || s.creditosGuardados > 0) && (
          <span className="basis-full text-xs text-texto-suave">
            Créditos de IA: {s.creditosPlan && <><b className="num">{mil(s.creditosPlan.quedan)}</b> de {s.estado === 'prueba' ? 'tu prueba' : 'tu plan'} ({venceTxt(s.creditosPlan)})</>}
            {s.creditosPlan && s.creditosGuardados > 0 && ' · '}
            {s.creditosGuardados > 0 && <><b className="num">{mil(s.creditosGuardados)}</b> de recargas (no vencen)</>}
          </span>
        )}
        {/* 21-11 (mig. 193): la prueba de Inventario corriendo; para seguir, «Mejorar mi plan» → Completo. */}
        {s.inventarioPruebaHasta && s.plan !== 'completo' && s.inventarioPruebaHasta >= hoyLocal() && (
          <span className="basis-full text-xs text-info-texto-fuerte">
            📦 Prueba de Inventario hasta el <b>{ddmm(s.inventarioPruebaHasta)}</b>.
            {s.mejoras.some(m => m.plan === 'completo') ? ' Para seguir con él, «Mejorar mi plan» → Completo: pagas desde que termina la prueba.' : s.plan ? ' Para seguir con él, renueva tu plan en Completo.' : ''}
          </span>
        )}
      </section>

      {/* Último pago */}
      {s.ultimo && (s.ultimo.estado === 'revision' ? (
        <section className="rounded-xl border border-atencion-linea bg-atencion-fondo px-4 py-3 text-sm text-atencion-texto-fuerte">
          <p className="font-semibold">⏳ Tu pago está en revisión</p>
          <p className="mt-1">{titulo(s.ultimo)}{s.ultimo.monto_usd != null ? ` · ${fmtUsd(s.ultimo.monto_usd)}` : ''}{s.ultimo.monto_bs ? ` (${fmtBs(s.ultimo.monto_bs)})` : ''} · {METODO[s.ultimo.metodo]} ref. {s.ultimo.referencia}</p>
          <p className="mt-1 text-xs">Lo confirmamos a mano en el banco y te avisamos. {acceso ? 'Al aprobarlo tu cuenta se reactiva sola y vuelves a entrar normal.' : 'Mientras tanto tu cuenta sigue funcionando.'}</p>
        </section>
      ) : s.ultimo.estado === 'rechazado' ? (
        <section className="rounded-xl border border-problema-linea bg-problema-fondo px-4 py-3 text-sm text-problema-texto-fuerte">
          <p className="font-semibold">No pudimos confirmar tu último pago</p>
          <p className="mt-1">{s.ultimo.motivo}</p>
          <p className="mt-1 text-xs">Revisa los datos y vuelve a reportarlo abajo.</p>
        </section>
      ) : (
        <section className="rounded-xl border border-marca-linea bg-marca-fondo px-4 py-3 text-sm text-marca-texto-fuerte">
          <p className="font-semibold">✓ Pago aprobado</p>
          <p className="mt-1">{titulo(s.ultimo)} · {METODO[s.ultimo.metodo]} ref. {s.ultimo.referencia}{s.ultimo.hasta ? ` · activo hasta el ${ddmm(s.ultimo.hasta)}` : ''}</p>
        </section>
      ))}

      {!enRevision && !s.conectadas && !s.soloRadar && !s.sinML && (
        <section className="rounded-xl border border-atencion-linea bg-atencion-fondo px-4 py-3 text-sm text-atencion-texto-fuerte">
          <p className="font-semibold">Primero conecta tu cuenta de MercadoLibre</p>
          <p className="mt-1">Tu plan se calcula con las ventas de tus cuentas de ML.{acceso ? '' : <> Conéctala en <a href="/cuentas-ml" className="underline">Cuentas de ML</a> y vuelve aquí.</>}</p>
        </section>
      )}

      {!enRevision && s.sinML && !s.soloRadar && (
        // 03-12 (el dueño): vencida sin ML conectada no puede entrar a conectarla → paga el primer escalón y,
        // al volver a entrar, la conecta; el próximo pago ya se calcula con sus ventas.
        <section className="rounded-xl border border-info-linea bg-info-fondo px-4 py-3 text-sm text-info-texto-fuerte">
          <p>Todavía no conectaste tu cuenta de MercadoLibre, así que pagas el <b className="font-semibold">primer escalón</b>. Al volver a entrar, conéctala en Cuentas de ML: el próximo pago se calcula con tus ventas.</p>
        </section>
      )}

      {!enRevision && (s.conectadas > 0 || s.soloRadar || s.sinML) && (
        // 06-11 (el dueño): en pantalla ancha, a la izquierda el plan y a la derecha cómo pagar (antes una columna angosta).
        <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0 items-start">
          {/* 1 · Lo que te toca */}
          <section className="rounded-2xl border border-linea bg-tarjeta p-4 sm:p-5 shadow-sm space-y-4">
            <Titulo n={1}>{s.soloRadar ? 'Tu Radar' : s.estado === 'activo' ? 'Qué quieres pagar' : 'Elige tu plan'}</Titulo>
            {s.soloRadar && (
              <div className="space-y-2">
                <div className="rounded-lg border border-marca-linea bg-marca-fondo px-3 py-2 text-sm text-texto space-y-1">
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <b>Radar PRO todos los días · 1 mes</b>
                    <span className="num">{s.radarMes.promo && <s className="mr-1.5 text-texto-tenue">{fmtUsd(s.radarMes.lista)}</s>}<b>{fmtUsd(s.radarMes.precio)}</b></span>
                  </p>
                  {s.radarMes.promo && <p className="text-xs font-semibold text-marca-texto-medio">{s.radarMes.promo}</p>}
                  <p className="text-xs text-texto-suave">Catálogo completo con lo nuevo del mes, sellos, techo de ganancia, todos los filtros, Competencia y Tendencias.</p>
                  <p className="text-xs text-texto-suave">Cubre del {ddmm(s.radarMes.desde)} al {ddmm(s.radarMes.nuevoHasta)}{s.radarMes.hasta ? ' (a continuación del que ya tienes)' : ''}. Se activa cuando confirmamos el pago.</p>
                </div>
                <p className="text-xs text-texto-tenue">¿Además quieres automatizar tus ventas de MercadoLibre? Mira los planes en <a href="/precios" target="_blank" className="text-info-texto hover:underline">elcomerciantedigital.com/precios</a>.</p>
              </div>
            )}
            {!s.soloRadar && (s.radarProCompra || s.mejoras.length > 0 || puedeRecargar) && (
              <div className="flex flex-wrap gap-2 text-sm">
                {([['plan', s.estado === 'activo' ? 'Renovar plan' : 'Plan'], ...(s.radarProCompra ? [['radar_pro', 'Agregar Radar PRO']] : []), ...(s.mejoras.length ? [['upgrade', 'Mejorar mi plan']] : []), ...(puedeRecargar ? [['recarga', 'Créditos de IA']] : [])] as [typeof compra, string][]).map(([c, t]) => (
                  <button key={c} type="button" onClick={() => setCompra(c)}
                    className={`rounded-full border px-3 py-1 ${tipo === c ? 'border-info-linea-fuerte bg-info-fondo text-info-texto-fuerte' : 'border-linea text-texto-suave'}`}>{t}</button>
                ))}
              </div>
            )}
            {tipo === 'recarga' && (
              <div className="space-y-2">
                {s.saldoIA != null && (s.creditosPlan || s.creditosGuardados > 0) && (
                  <dl className="divide-y divide-linea rounded-lg border border-linea text-sm">
                    {s.creditosPlan && (
                      <div className="flex items-baseline justify-between gap-3 px-3 py-2">
                        <dt className="text-texto-medio">{s.estado === 'prueba' ? 'De tu prueba' : 'De tu plan'} <span className="block text-xs text-texto-tenue">{mayus(venceTxt(s.creditosPlan))}. {s.estado === 'prueba' ? 'Con tu plan recibes nuevos en cada pago.' : 'Se renuevan con cada pago de tu plan.'}</span></dt>
                        <dd className="whitespace-nowrap num"><b>{mil(s.creditosPlan.quedan)}</b> <span className="text-texto-tenue">de {mil(s.creditosPlan.total)}</span></dd>
                      </div>
                    )}
                    {s.creditosGuardados > 0 && <div className="flex items-baseline justify-between gap-3 px-3 py-2">
                      <dt className="text-texto-medio">De recargas <span className="block text-xs text-texto-tenue">No vencen.{s.creditosPlan ? ' Se usan cuando se acaban los de tu plan.' : ''}</span></dt>
                      <dd className="num"><b>{mil(s.creditosGuardados)}</b></dd>
                    </div>}
                  </dl>
                )}
                <p className="text-sm text-texto-suave">1 crédito = 1 respuesta de la IA (pregunta o mensaje). Los que compras <b>no vencen</b>.</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {RECARGAS_IA.map((r, i) => (
                    <button key={r.creditos} type="button" onClick={() => setPaquete(i)}
                      className={`text-left rounded-lg border px-3 py-2 ${paquete === i ? 'border-info-linea-fuerte bg-info-fondo' : 'border-linea hover:border-linea-control'}`}>
                      <p className="text-sm font-semibold num">{r.creditos.toLocaleString('de-DE')} créditos</p>
                      <p className="text-sm num">{fmtUsd(r.precio)}</p>
                      <p className="text-xs text-texto-tenue">${(r.precio / r.creditos).toLocaleString('de-DE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} por crédito</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {tipo === 'radar_pro' && s.radarProCompra && (
              <div className="rounded-lg border border-marca-linea bg-marca-fondo px-3 py-2 text-sm text-texto space-y-1">
                <p><b>Radar PRO todos los días · 1 mes · {fmtUsd(s.radarProCompra.precio)}</b></p>
                <p className="text-xs text-texto-suave">Sellos, filtros, productos nuevos, competencia y tendencias. Precio completo, sin descuento.</p>
                <p className="text-xs text-texto-suave">Cubre del {ddmm(s.radarProCompra.desde)} al {ddmm(s.radarProCompra.hasta)}{s.radarProHasta && s.radarProHasta >= s.radarProCompra.desde && s.radarProHasta === s.radarProCompra.desde ? ' (a continuación del que ya tienes)' : ''}. Puedes agregar otro mes cuando quieras.</p>
              </div>
            )}
            {tipo === 'upgrade' && mej && (
              <div className="space-y-2">
                {s.mejoras.length > 1 && (
                  <div className="flex flex-wrap gap-2 text-sm">
                    {s.mejoras.map(m => (
                      <button key={m.plan} type="button" onClick={() => setMejora(m.plan)}
                        className={`rounded-lg border px-3 py-1 ${mej.plan === m.plan ? 'border-info-linea-fuerte bg-info-fondo' : 'border-linea'}`}>{m.nombre}</button>
                    ))}
                  </div>
                )}
                <div className="rounded-lg border border-info-linea bg-info-fondo px-3 py-2 text-sm">
                  <p className="font-semibold">Pasar a {mej.nombre} desde hoy</p>
                  {ganaAlSubir(s.plan, mej.plan).length > 0 && <>
                    <p className="mt-1 text-xs font-medium text-bien-texto-medio">Ganas:</p>
                    <Lista items={ganaAlSubir(s.plan, mej.plan)} cls="text-bien-texto-fuerte" />
                  </>}
                  <ul className="mt-1 space-y-0.5 text-xs text-texto-medio">
                    {mej.lineas.map((l, i) => (
                      <li key={i} className="flex justify-between gap-3"><span>{l.texto}</span><span className="num whitespace-nowrap">{l.usd < 0 ? '−' : ''}{fmtUsd(Math.abs(l.usd))}</span></li>
                    ))}
                  </ul>
                  {mej.creditos > 0 && <p className="mt-1 text-xs text-bien-texto-fuerte">Recibes <b className="num">{mil(mej.creditos)} créditos de IA</b> más, para usar hasta el {ddmm(s.vence)}.</p>}
                  <p className="mt-1 text-xs text-texto-suave">Tu plan sigue venciendo el {ddmm(s.vence)}; ahí renuevas ya con {mej.nombre}. Para bajar de plan, elige el otro al renovar.</p>
                </div>
              </div>
            )}
            {tipo === 'plan' && <>
            <p className="text-sm text-texto-suave">
              Con tus <b className="num">{s.ventasMes.toLocaleString('de-DE')}</b> ventas de {s.mes} en MercadoLibre (todas tus cuentas, del 1 al último día)
              te corresponde el escalón <b>{s.escalonNombre} ventas al mes</b>.
            </p>
            {!cambiarPlan ? (
              <div className="flex items-start justify-between gap-3 rounded-xl border border-info-linea bg-gradient-to-br from-info-fondo to-tarjeta px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-texto-fuerte">{op.nombre}</p>
                  <p className="mt-0.5 text-xs text-texto-suave">{op.resumen}</p>
                  <p className="mt-0.5 text-xs font-medium text-texto-medio num">{mil(op.creditosMes)} créditos de IA al mes incluidos</p>
                  <button type="button" onClick={() => setCambiarPlan(true)} className="mt-1.5 text-xs font-medium text-info-texto hover:underline">Cambiar plan</button>
                </div>
                <div className="shrink-0 text-right">
                  {porMes(op) < listaMes && <s className="block text-xs text-texto-apagado num">{fmtUsd(listaMes)}</s>}
                  <p className="num"><span className="text-xl font-bold text-texto-fuerte">{fmtUsd(porMes(op))}</span><span className="text-xs text-texto-tenue">/mes</span></p>
                  {esDescFundador && <span className="mt-0.5 inline-block rounded-full bg-marca-fondo-fuerte px-2 py-0.5 text-[10px] font-semibold text-marca-texto-medio">−{descCiclo}% Fundador</span>}
                </div>
              </div>
            ) : (
              <div className="grid gap-2 sm:grid-cols-3">
                {s.opciones.map(o => {
                  const pronto = !s.disponibles.includes(o.id)   // 21-11: Completo se abre con la oferta de Inventario
                  return (
                  <button key={o.id} type="button" disabled={pronto} onClick={() => { setPlan(o.id) }} aria-disabled={pronto}
                    className={`relative text-left rounded-xl border-2 px-3 py-2.5 transition ${pronto ? 'cursor-not-allowed border-linea bg-suave opacity-60' : plan === o.id ? 'border-info-vivo bg-info-fondo ring-2 ring-info-linea-suave' : 'border-linea hover:border-linea-control'}`}>
                    {pronto && <span className="absolute -top-2.5 right-2 rounded-full bg-punto-fuerte px-2 py-0.5 text-[10px] font-bold text-sobre-color">Próximamente</span>}
                    <p className="text-sm font-semibold">{o.nombre}{s.plan === o.id ? <span className="ml-1 text-xs font-normal text-texto-tenue">(tu plan)</span> : null}</p>
                    <p className="num"><span className="text-base font-bold">{fmtUsd(porMes(o))}</span><span className="text-xs text-texto-tenue">/mes</span></p>
                    <p className="text-xs font-medium text-texto-medio num">{mil(o.creditosMes)} créditos de IA al mes</p>
                    <p className="text-xs text-texto-tenue mt-1">{o.resumen}</p>
                  </button>
                  )
                })}
              </div>
            )}
            {/* 15-11 (el dueño): al elegir un plan con menos herramientas que el que tiene (o que la prueba, que es
                Automatizaciones), qué deja de tener. Solo informa: sin datos de uso ni casilla de confirmación. */}
            {pierde.length > 0 && (
              <div className="rounded-xl border border-atencion-linea bg-atencion-fondo px-3 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-atencion-texto-fuerte">Con {op.nombre} dejas de tener:</p>
                  {difMes < 0 && <span className="shrink-0 text-xs text-atencion-texto-medio num">Pagas {fmtUsd(-difMes)} menos al mes</span>}
                </div>
                <Lista items={pierde} cls="text-atencion-texto-fuerte" />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-atencion-texto-medio">Tus datos se conservan: si después pasas a un plan mayor, vuelve todo como estaba.</p>
                  {opBase && (
                    <button type="button" onClick={() => setPlan(base)} className="text-xs font-medium text-atencion-texto-fuerte underline underline-offset-2 hover:text-atencion-texto-intenso">
                      Seguir con {opBase.nombre}
                    </button>
                  )}
                </div>
              </div>
            )}
            {gana.length > 0 && (
              <div className="rounded-xl border border-bien-linea bg-bien-fondo px-3 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-bien-texto-fuerte">Con {op.nombre} {sinUsar && s.estado === 'prueba' && op.id === 'completo' ? 'sigues teniendo' : 'ganas'}:</p>
                  {difMes > 0 && <span className="shrink-0 text-xs text-bien-texto-medio num">{fmtUsd(difMes)} más al mes</span>}
                </div>
                <Lista items={gana} cls="text-bien-texto-fuerte" />
              </div>
            )}
            {/* 29-12 (el dueño): probó el Inventario Completo sin usarlo → se le propone Automatizaciones y aquí se aclara. */}
            {sinUsar && op.id !== 'completo' && opCompleto && s.disponibles.includes('completo') && (
              <div className="rounded-xl border border-info-linea bg-info-fondo/60 px-3 py-2.5">
                <p className="text-sm font-semibold text-texto">En tu prueba también {s.estado === 'prueba' ? 'tienes' : 'tuviste'} el Inventario Completo</p>
                <p className="mt-0.5 text-xs text-texto-suave">
                  {op.id === 'automatizaciones' ? 'Este plan trae el Inventario Básico.' : 'Este plan no trae Inventario.'} Si quieres seguir con el Completo,
                  son <b className="num text-texto">{fmtUsd(r2(porMes(opCompleto) - porMes(op)))}</b> más al mes.
                </p>
                <button type="button" data-uso="plan_elegir_completo" onClick={() => { setPlan('completo'); setCambiarPlan(true) }}
                  className="mt-1 inline-flex min-h-9 items-center text-xs font-semibold text-info-texto hover:underline">Elegir Completo</button>
              </div>
            )}
            {/* Sí lo usó → se le propone Completo, con la opción más barata a la vista. */}
            {s.inventarioPrueba === 'usado' && op.id === 'completo' && opAutom && (
              <div className="rounded-xl border border-linea bg-tarjeta px-3 py-2.5">
                <p className="text-sm font-semibold text-texto">¿No necesitas el Inventario Completo?</p>
                <p className="mt-0.5 text-xs text-texto-suave">Automatizaciones cuesta <b className="num text-texto">{fmtUsd(r2(porMes(op) - porMes(opAutom)))}</b> menos al mes.</p>
                <button type="button" data-uso="plan_ver_automatizaciones" onClick={() => { setPlan('automatizaciones'); setCambiarPlan(true) }}
                  className="mt-1 inline-flex min-h-9 items-center text-xs font-semibold text-info-texto hover:underline">Ver Automatizaciones</button>
              </div>
            )}
            {opSig && (
              <div className="rounded-xl border border-linea bg-tarjeta px-3 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-semibold text-texto">¿Pasas a {opSig.nombre}?</p>
                  {opBase && porMes(opSig) > porMes(opBase) && <span className="shrink-0 text-xs text-texto-tenue num">Por {fmtUsd(r2(porMes(opSig) - porMes(opBase)))} más al mes</span>}
                </div>
                <Lista items={ganaAlSubir(base, opSig.id)} cls="text-texto-suave" />
                <button type="button" onClick={() => { setPlan(opSig.id); setCambiarPlan(true) }}
                  className="mt-1.5 text-xs font-medium text-info-texto hover:underline">Ver {opSig.nombre}</button>
              </div>
            )}
            {/* Mensual o trimestral (12-11): dos tarjetas con el precio por mes y lo que se ahorra. */}
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cada cuánto pagas">
              {(['mensual', 'trimestral'] as const).map(c => {
                const sel = ciclo === c
                const pm = r2(c === 'trimestral' ? op.trimestral / 3 : op.mensual)
                return (
                  <button key={c} type="button" role="radio" aria-checked={sel} onClick={() => setCiclo(c)}
                    className={`relative rounded-xl border-2 px-3 py-2.5 text-left transition ${sel ? 'border-info-vivo bg-info-fondo ring-2 ring-info-linea-suave' : 'border-linea bg-tarjeta hover:border-linea-control'}`}>
                    {c === 'trimestral' && ahorro > 0 && (
                      <span className="absolute -top-2.5 right-2 rounded-full bg-bien-solido px-2 py-0.5 text-[10px] font-bold text-sobre-color shadow-sm">−{s.fundador ? op.desc.trimestral : pctAhorro}%</span>
                    )}
                    <p className={`text-xs font-semibold ${sel ? 'text-info-texto-medio' : 'text-texto-tenue'}`}>{c === 'mensual' ? 'Mensual' : 'Trimestral'}</p>
                    <p className="num">
                      {pm < listaMes && <s className="mr-1 text-xs text-texto-apagado">{fmtUsd(listaMes)}</s>}
                      <span className="text-lg font-bold text-texto-fuerte">{fmtUsd(pm)}</span><span className="text-xs text-texto-tenue">/mes</span>
                    </p>
                    <p className="text-[11px] leading-snug text-texto-tenue">
                      {c === 'mensual'
                        ? (s.fundador && op.desc.mensual > 0 ? <>Pagas mes a mes · <span className="font-semibold text-marca-texto">−{op.desc.mensual}% Fundador</span></> : 'Pagas mes a mes')
                        : <>{fmtUsd(op.trimestral)} cada 3 meses
                          {s.fundador && op.desc.trimestral > 0 && <> · <span className="font-semibold text-marca-texto">−{op.desc.trimestral}% Fundador</span></>}
                          {ahorro > 0 && <> · <span className="font-semibold text-bien-texto">ahorras {fmtUsd(ahorro)}</span></>}</>}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-texto-medio"><b className="num">{mil(op.creditosMes * (c === 'trimestral' ? 3 : 1))}</b> créditos de IA{c === 'trimestral' ? ' de una vez' : ''}</p>
                  </button>
                )
              })}
            </div>
            {/* 22-12 (mig. 234): los créditos de IA que trae este pago y hasta cuándo. */}
            {op.creditosMes > 0 && (
              <p className="text-xs text-texto-suave">
                Con este pago recibes <b className="num text-texto">{mil(op.creditosMes * meses)} créditos de IA</b> para usar en {ciclo === 'trimestral' ? 'los 3 meses' : 'el mes'}. {NOTA_CREDITOS}
              </p>
            )}
            {/* Regalo del primer plan: 1 mes de Radar PRO. */}
            {op.radar && s.radarPro.regalo && (
              <div className="rounded-xl border border-bien-linea bg-gradient-to-br from-bien-fondo to-marca-fondo px-4 py-3">
                <p className="text-xs font-semibold text-bien-texto-fuerte">🎁 Tu primer plan incluye de regalo</p>
                <ul className="mt-1.5 space-y-1 text-xs text-texto-medio">
                  {op.radar && s.radarPro.regalo && (
                    <li className="flex gap-1.5"><span className="text-bien-texto-suave">✓</span><span><b>1 mes de Radar PRO</b> todos los días · <QueEsRadar /></span></li>
                  )}
                </ul>
                {op.radar && s.radarPro.regalo && (
                  <p className="mt-1.5 text-[11px] text-texto-tenue">Después, Radar PRO cuesta {fmtUsd(s.radarPro.precio)} por mes{mesesPro > 0 ? ': puedes sumarlo abajo' : ''} o agregarlo cuando quieras en «Agregar Radar PRO».</p>
                )}
              </div>
            )}
            {mesesPro > 0 && (
              <label className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 px-4 py-3 text-sm transition ${conPro ? 'border-marca-vivo bg-marca-fondo' : 'border-linea hover:border-marca-linea-media'}`}>
                <input type="checkbox" className="mt-0.5 h-4 w-4 accent-marca-solido" checked={conPro} onChange={e => setConPro(e.target.checked)} />
                <span className="flex-1 text-texto">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span>Sumar <b>Radar PRO</b> {s.radarPro.regalo ? (mesesPro === 2 ? 'los meses 2 y 3' : '') : mesesPro === 1 ? 'este mes' : `los ${mesesPro} meses`}</span>
                    <b className="num">+{fmtUsd(s.radarPro.precio * mesesPro)}</b>
                  </span>
                  <span className="block text-xs text-texto-tenue">{s.radarPro.regalo ? 'El mes 1 es de regalo. ' : ''}{fmtUsd(s.radarPro.precio)} por mes, sin descuento: Radar PRO todos los días. <QueEsRadar /></span>
                </span>
              </label>
            )}
            {s.cuentasExtra > 0 && <p className="text-xs text-texto-tenue">Incluye {s.cuentasExtra} cuenta(s) de MercadoLibre extra (tienes {s.cuentas}; el plan trae 2).</p>}
            </>}
            {/* Resumen tipo factura (12-11): de dónde sale el total. */}
            <div className="rounded-xl border border-linea bg-suave px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-texto-tenue">Resumen</p>
              <ul className="mt-1.5 space-y-1 text-sm">
                {lineas.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="text-texto-suave">{l.t}</span>
                    <span className={`num whitespace-nowrap ${l.usd < 0 ? 'font-medium text-bien-texto' : 'text-texto'}`}>{l.usd < 0 ? '−' : ''}{fmtUsd(Math.abs(l.usd))}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex items-end justify-between gap-3 border-t border-linea pt-2">
                <span className="text-sm font-semibold text-texto">Total a pagar{tipo === 'plan' && ciclo === 'trimestral' ? ' (3 meses)' : ''}</span>
                <span className="text-right">
                  <span className="block text-2xl font-bold text-texto-fuerte num">{fmtUsd(total)}</span>
                  {bs && <span className="block text-xs text-texto-tenue num">≈ {fmtBs(bs)} a tasa BCV</span>}
                </span>
              </div>
            </div>
            {/* 12-11 (el dueño): el Fundador conserva su descuento mientras renueve a tiempo (lib/planesCuenta.ts lo quita al pausarse). */}
            {tipo === 'plan' && esDescFundador && (
              <p className="text-[11px] leading-snug text-texto-apagado">
                <b className="font-semibold text-texto-tenue">Importante:</b> Conservas tu descuento de Fundador (−{op.desc.mensual}% mensual, −{op.desc.trimestral}% trimestral) mientras renueves a tiempo. Si tu plan vence sin pago, dejas de ser Fundador y pierdes el beneficio.
              </p>
            )}
          </section>

          <div className="space-y-4">
          {/* 2 · Paga */}
          <section className="rounded-2xl border border-linea bg-tarjeta p-4 sm:p-5 shadow-sm space-y-4">
            <Titulo n={2}>Paga</Titulo>
            <p className="text-sm text-texto-suave">Por <b>Pago Móvil</b>, en bolívares a tasa BCV del día.</p>
            {/* El monto exacto, grande y con copiar (12-11). */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-info-linea bg-info-fondo px-4 py-3">
              <div>
                <p className="text-xs font-medium text-info-texto-medio">Monto a pagar</p>
                <p className="text-2xl font-bold text-info-texto-intenso num">
                  {bs ? fmtBs(bs) : 'Sin tasa BCV hoy'}
                </p>
                {bs && s.tasaBcv && (
                  <p className="text-[11px] text-info-texto-medio/70 num">{fmtUsd(total)} × tasa BCV {s.tasaBcv.toLocaleString('de-DE', { maximumFractionDigits: 2 })}</p>
                )}
              </div>
              {bs && <Copiar texto={fmtBs(bs).replace(/^Bs /, '')} />}
            </div>
            <div>
                <Dato etiqueta="Banco" valor={s.datos.pago_movil.banco} copiar={false} />
                <Dato etiqueta="Teléfono" valor={s.datos.pago_movil.telefono} />
                <Dato etiqueta="Cédula" valor={s.datos.pago_movil.cedula} />
            </div>
          </section>

          {/* 3 · Ya pagué */}
          <section className="rounded-2xl border border-linea bg-tarjeta p-4 sm:p-5 shadow-sm space-y-4">
            <Titulo n={3}>Ya pagué</Titulo>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="text-texto-suave">Referencia del pago</span>
                <input value={referencia} onChange={e => setReferencia(e.target.value)} maxLength={80}
                  className="mt-1 w-full rounded-lg border border-linea-control px-3 py-2 focus:border-info-vivo focus:outline-none focus:ring-2 focus:ring-info-linea-suave" placeholder="Ej.: 001234" />
              </label>
              <label className="text-sm">
                <span className="text-texto-suave">Fecha del pago</span>
                <input type="date" value={fecha} max={hoyLocal()} onChange={e => setFecha(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-linea-control px-3 py-2 focus:border-info-vivo focus:outline-none focus:ring-2 focus:ring-info-linea-suave" />
              </label>
            </div>
            <div className="text-sm">
              <span className="text-texto-suave">Captura del pago (imagen o PDF)</span>
              {archivo ? (
                // Vista previa antes de enviar: así no se manda la imagen equivocada.
                <div className="mt-1 flex items-center gap-3 rounded-xl border border-bien-linea bg-bien-fondo/60 px-3 py-2.5">
                  {vista
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={vista} alt="Captura elegida" className="h-14 w-14 shrink-0 rounded-lg border border-linea bg-foto object-cover" />
                    : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-linea bg-tarjeta text-xl">📄</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-texto-fuerte">{archivo.name}</span>
                    <span className="text-xs text-bien-texto">✓ Lista para enviar</span>
                  </span>
                  <label className="cursor-pointer text-xs font-medium text-info-texto hover:underline">
                    Cambiar
                    <input type="file" accept={TIPOS_CAPTURA.join(',')} onChange={e => { tomarArchivo(e.target.files?.[0]); e.target.value = '' }} className="sr-only" />
                  </label>
                  <button type="button" onClick={() => setArchivo(null)} className="text-xs text-texto-tenue hover:text-problema-texto" aria-label="Quitar captura">Quitar</button>
                </div>
              ) : (
                <label
                  onDragOver={e => { e.preventDefault(); setArrastrando(true) }}
                  onDragLeave={() => setArrastrando(false)}
                  onDrop={e => { e.preventDefault(); setArrastrando(false); tomarArchivo(e.dataTransfer.files?.[0]) }}
                  className={`mt-1 flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed px-3 py-4 text-center transition ${arrastrando ? 'border-info-vivo bg-info-fondo' : 'border-linea-control hover:border-info-linea-fuerte hover:bg-info-fondo/50'}`}>
                  <span className="rounded-lg bg-info-solido-fuerte px-3 py-1.5 text-xs font-semibold text-sobre-color">📎 Adjuntar captura</span>
                  <span className="text-xs text-texto-tenue">o arrástrala aquí · también puedes pegarla con Ctrl+V</span>
                  <input type="file" accept={TIPOS_CAPTURA.join(',')} onChange={e => { tomarArchivo(e.target.files?.[0]); e.target.value = '' }} className="sr-only" />
                </label>
              )}
            </div>
            {error && <p className="rounded-lg bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</p>}
            <button type="button" onClick={enviar} disabled={enviando}
              className="w-full rounded-xl bg-info-solido-fuerte px-4 py-3 text-sm font-semibold text-sobre-color shadow-sm transition hover:bg-info-solido-intenso disabled:opacity-50">
              {enviando ? 'Enviando…' : `Enviar pago de ${fmtUsd(total)}`}
            </button>
            <p className="text-xs text-texto-tenue">Lo confirmamos a mano y te avisamos. Si lo reportas antes de que venza, tu cuenta no se corta mientras lo revisamos.</p>
          </section>
          </div>
        </div>
      )}

      {/* Anteriores. 22-12 (el dueño): sin monto; quien quiera verlo abre la captura. Tampoco viaja en la respuesta (lib/cobros.ts). */}
      {(s.anteriores.length > 0 || (s.ultimo && s.ultimo.estado !== 'revision')) && (
        <details className="rounded-xl border border-linea bg-tarjeta px-4 py-3 text-sm">
          <summary className="cursor-pointer text-texto-suave">Pagos anteriores</summary>
          <ul className="mt-2 space-y-1">
            {[...(s.ultimo ? [s.ultimo] : []), ...s.anteriores].map(k => (
              <li key={k.id} className="flex flex-wrap justify-between gap-2 border-b border-linea-suave py-1 last:border-0">
                <span>{ddmm(k.fecha_pago)} · {titulo(k)} · {METODO[k.metodo]} ref. {k.referencia}</span>
                <span className={k.estado === 'aprobado' ? 'text-marca-texto' : k.estado === 'rechazado' ? 'text-problema-texto' : 'text-atencion-texto'}>
                  {k.estado === 'aprobado' ? 'Aprobado' : k.estado === 'rechazado' ? 'Rechazado' : 'En revisión'}
                  {k.tiene_comprobante && <a href={comprobante(k)} target="_blank" rel="noopener noreferrer" className="ml-2 text-info-texto hover:underline">captura</a>}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}
