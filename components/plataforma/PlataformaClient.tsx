'use client'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePrimera } from '@/lib/primera'
import { useSession } from 'next-auth/react'
import { PageHeader } from '@/components/ui'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import PersonasEmpresa from './CuentasPanel'
import ContactoEmpresa, { type Registro } from './ContactoEmpresa'
import ProgramasPanel from './ProgramasPanel'
import AvisosTelegramCard from './AvisosTelegramCard'
import IaClientesPanel from './IaClientesPanel'
import FrenosMensajesPanel from './FrenosMensajesPanel'
import NovedadesCard from './NovedadesCard'
import CorreosPanel from './CorreosPanel'
import AprendizajePanel from './AprendizajePanel'
import AdopcionPanel, { UsoFicha, type BaseCliente, type FiltroUso } from './AdopcionPanel'
import { PantallasFicha } from './QuienUsaQue'
import PlanCliente from './PlanCliente'
import InventarioCliente from './InventarioCliente'
import SoportePanel from './SoportePanel'
import { PanelPagos, type PestanaPagos } from './CobrosPanel'
import Segmentos from './Segmentos'
import SeccionPlegable from '@/components/ui/SeccionPlegable'
import FranjaClientes from './FranjaClientes'
import NegocioPanel from './NegocioPanel'
import CentroControl from './CentroControl'
import { Icono, Punto, Pliegue, type NombreIcono } from './Iconos'
import { soloRadar as soloRadarModulos } from '@/lib/modulos'
import { DIAS_PRUEBA, ETIQUETA_ESTADO, estadoEfectivo, type EstadoCuenta } from '@/lib/cuenta'
import { corteDeAlta, corteISO } from '@/lib/fundadoresCortes'

interface Empresa {
  id: number
  nombre: string
  country: 'VE' | 'CO'
  modulos: string[]
  is_active: boolean
  created_at: string
  organizacion_id: number
  organizacion: string
  usuarios: number
  admins: string | null
  personas?: string | null   // usuario, nombre y correo de su gente (para el buscador)
  estado: EstadoCuenta
  prueba_hasta: string | null
  prueba_dias: number | null
  fundador: boolean
  interna?: boolean          // mig. 172: cuenta interna (EmpresaPruebas, DEMO): no paga ni vence
  origen?: string | null      // 'autoregistro' = se registró solo en /registro (26-10); 'radar' = desde el Radar (29-10)
  registro?: Registro | null
  admin_id?: number | null         // 13-11: con quién se entra en «Ver como» desde la lista
  admin_whatsapp?: string | null   // 13-11: el que puso el admin en Mi cuenta (respaldo del de registro)
  ia_limite_mes: number | null
  motivo_pausa: string | null
  pausa_fecha: string | null
  plan: 'esencial' | 'automatizaciones' | 'completo' | null   // plan pagado (mig 138, Plataforma → Plan y pagos)
  escalon: number | null
  ciclo: 'mensual' | 'trimestral' | null
  plan_hasta: string | null
  inv_prueba_hasta?: string | null   // 28-11: último día de la prueba de Inventario (si la tuvo)
  radar_pro_hasta: string | null
  radar_mes_hasta?: string | null
  creada: string
  cuentas: string | null      // cuentas de MercadoLibre conectadas (null = ninguna)
  inventario?: UsoInventario | null   // solo con el módulo inventario (25-10)
  // 15-12 (el dueño): perfil para ver quién se inactiva (app/api/plataforma/empresas).
  pagos_n?: number                    // pagos de plan registrados
  pago_desde?: string | null          // primer pago de plan
  pagos_total?: number                // todo lo que pagó
  ultimo_uso?: string | null          // último día que alguien de la cuenta la usó
  fundador_perdido?: string | null    // último día que perdió Fundador (y por qué)
  fundador_perdido_motivo?: string | null
  inicio_uso?: string | null         // vino del Radar: cuándo se le activó la prueba de herramientas (si no, cuenta desde el alta)
}
interface UsoInventario { ultima: string | null; sin_registrar: number; sin_registrar_con_pago: number }

/** ¿Usa el inventario? (25-10) Última venta registrada y ventas de ML de los últimos 7 días sin registrar. */
function LineaInventario({ u, conPagos }: { u: UsoInventario; conPagos: boolean }) {
  // Con Pagos ME se cuentan solo las que trajeron pago (en VE muchas compras nunca se pagan).
  const n = conPagos ? u.sin_registrar_con_pago : u.sin_registrar
  const dias = u.ultima ? Math.floor((Date.now() - new Date(u.ultima).getTime()) / 86_400_000) : null
  const tono = dias == null || dias > 7 ? 'text-problema-texto-suave' : dias > 2 || n > 5 ? 'text-atencion-texto' : 'text-bien-texto'
  const punto = dias == null || dias > 7 ? 'rojo' : dias > 2 || n > 5 ? 'ambar' : 'verde'
  return (
    <div className={`text-[11px] ${tono}`} title={`Ventas de MercadoLibre de los últimos 7 días${conPagos ? ' con pago' : ''} que no se registraron en Ventas: su stock no está al día`}>
      <Punto tono={punto} /> Inventario: {dias == null ? 'nunca registró una venta' : `última venta registrada ${dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`}`}
      {' · '}<b>{n}</b> {conPagos ? 'con pago ' : ''}sin registrar (7 días)
    </div>
  )
}

// Clientes (20-10, "los inactivos me hacen ruido"): a la vista solo los que PUEDEN ENTRAR (en prueba o pagando);
// las pausadas y las apagadas a mano quedan guardadas y plegadas al final ("Inactivos guardados"), con su motivo y
// el botón Reactivar. El buscador las encuentra igual.
const puedeEntrar = (e: Empresa, hoy: string) => e.is_active && (!!e.interna || estadoEfectivo(e.estado, e.prueba_hasta, hoy) !== 'vencido')
const diasHasta = (f: string, hoy: string) => Math.round((Date.parse(`${f}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000)
/** 15-12 (el dueño): «perdió Fundador» se muestra solo el primer mes; después ya no importa. */
const FUNDADOR_PERDIDO_DIAS = 30
const perdioFundadorReciente = (e: Empresa, hoy: string) =>
  !e.fundador && !!e.fundador_perdido && diasHasta(e.fundador_perdido, hoy) >= -FUNDADOR_PERDIDO_DIAS
const motivoFundador = (m: string | null | undefined) =>
  m === 'plan sin pagar' ? 'venció sin pagar' : m === 'prueba sin pagar' ? 'terminó la prueba sin pagar'
    : m?.startsWith('pausada') ? (m.includes('corte_fundadores') ? 'corte por no conectar ML' : 'cuenta pausada') : m ?? ''
/** Días entre el alta y el último uso (no cuenta días sueltos: el sistema guarda solo el último uso). */
const diasDeUso = (e: Empresa) => (e.ultimo_uso ? Math.max(0, diasHasta(e.ultimo_uso, e.inicio_uso ?? e.creada)) : null)

/** El estado de la cuenta en una frase (lo que se lee en la lista). */
function fraseCuenta(e: Empresa, hoy: string, corta = false): { icono: NombreIcono; texto: string; extra?: string; alerta?: boolean } {
  const est = estadoEfectivo(e.estado, e.prueba_hasta, hoy)
  if (!e.is_active) return { icono: 'prohibido', texto: 'Apagada a mano', extra: 'nadie puede entrar' }
  if (est === 'propietario') return { icono: 'casa', texto: 'Tu empresa' }
  if (e.interna) return { icono: 'matraz', texto: 'Interna', extra: 'no paga ni vence' }
  if (est === 'activo') {
    // Con plan registrado (mig 138): hasta cuándo pagó; al día siguiente del vencimiento el cron la pausa.
    const d = e.plan_hasta ? diasHasta(e.plan_hasta, hoy) : null
    const nombrePlan = e.plan ? `${e.plan.charAt(0).toUpperCase()}${e.plan.slice(1)}${e.escalon ? ` ${e.escalon}` : ''}` : null
    if (corta) return { icono: 'check', texto: 'Pagando', extra: [nombrePlan, e.cuentas ? null : 'sin ML'].filter(Boolean).join(' · ') }
    const pago = e.plan_hasta ? `pagado hasta ${ddmm(e.plan_hasta)}${d! <= 3 ? ` · ${d! < 0 ? 'vencido' : d === 0 ? 'vence hoy' : `quedan ${d} día${d === 1 ? '' : 's'}`}` : ''}` : null
    return { icono: d != null && d <= 3 ? 'alerta' : 'check', texto: 'Pagando', extra: [pago, e.cuentas ? null : 'sin ML'].filter(Boolean).join(' · '), alerta: d != null && d <= 3 }
  }
  // Se registró desde el Radar (29-10): solo el módulo Radar; qué días entra lo decide su grupo en el Radar.
  if (e.origen === 'radar' && est === 'prueba' && soloRadarModulos(e.modulos)) return { icono: 'radar', texto: 'Solo Radar', extra: 'se registró desde el Radar' }
  if (est === 'vencido') {
    if (e.motivo_pausa === 'corte_fundadores') return { icono: 'pausa', texto: 'Pausada', extra: `no conectó ML (corte ${e.pausa_fecha ? ddmm(e.pausa_fecha) : ''})` }
    if (e.motivo_pausa === 'plan') return { icono: 'pausa', texto: 'Pausada', extra: 'venció su plan' }
    if (e.motivo_pausa === 'manual') return { icono: 'pausa', texto: 'Pausada por ti', extra: e.pausa_fecha ? `el ${ddmm(e.pausa_fecha)}` : undefined }
    return { icono: 'pausa', texto: 'Pausada', extra: e.prueba_hasta ? `terminó su prueba el ${ddmm(e.prueba_hasta)}` : 'terminó su prueba' }
  }
  // En prueba
  const partes: string[] = []
  let alerta = false
  if (e.prueba_dias != null) partes.push(`sus ${e.prueba_dias} días empiezan al conectar ML`)
  else if (e.prueba_hasta && !corta) {
    const d = diasHasta(e.prueba_hasta, hoy)
    partes.push(`vence ${ddmm(e.prueba_hasta)}${d <= 5 ? ` · quedan ${d} día${d === 1 ? '' : 's'}` : ''}`)
    alerta = d <= 5
  }
  if (!e.cuentas) {
    const c = e.fundador ? corteDeAlta(e.creada) : null
    const pendiente = !!c && Date.parse(corteISO(c)) > Date.now()
    partes.push(pendiente ? `sin ML · corte ${ddmm(c!.fecha)} ${c!.hora > 12 ? `${c!.hora - 12} pm` : `${c!.hora} am`}` : 'sin ML')
    alerta = alerta || pendiente
  }
  return { icono: alerta ? 'alerta' : 'reloj', texto: corta ? 'Prueba de cuenta' : 'En prueba', extra: partes.join(' · '), alerta }
}

function FraseCuenta({ e, hoy, corta = false }: { e: Empresa; hoy: string; corta?: boolean }) {
  // 28-11 (el dueño: menos ruido): una sola línea. Estado en negro y el detalle en gris al lado (antes dos líneas y el
  // chip «Autoregistro»: de dónde vino se ve en la ficha → Contacto).
  const f = fraseCuenta(e, hoy, corta)  // corta: en la lista de Clientes el vencimiento va en su columna
  return (
    <div className="min-w-0 text-xs">
      <span className="whitespace-nowrap font-medium text-texto"><Icono n={f.icono} className={`mr-1 h-3.5 w-3.5 ${f.alerta ? 'text-atencion-texto-suave' : 'text-texto-tenue'}`} />{f.texto}{e.fundador && <span className="ml-1 text-atencion-texto-suave" title="Fundador"><Icono n="estrella" className="h-3 w-3" titulo="Fundador" /></span>}</span>
      {f.extra && <span className={f.alerta ? 'text-atencion-texto' : 'text-texto-tenue'}> · {f.extra}</span>}
      {perdioFundadorReciente(e, hoy) && (
        <span className="text-atencion-texto" title={`Perdió Fundador el ${ddmm(e.fundador_perdido!)}: ${motivoFundador(e.fundador_perdido_motivo)}`}> · Perdió Fundador</span>
      )}
    </div>
  )
}

// 28-11 (Fase 2): pestañas de Plataforma y de la ficha, con su nombre en la dirección.
type Vista = 'uso' | 'negocio' | 'control' | 'soporte' | 'programas' | 'novedades' | 'interno'
const VISTA_URL: Record<Vista, string> = { uso: 'clientes', negocio: 'negocio', control: 'control', soporte: 'soporte', programas: 'ofertas', novedades: 'comunicacion', interno: 'interno' }
// 30-11 (el dueño): la ficha pasó de pestañas a secciones plegables con su estado en una línea (como Mi cuenta).
// ?ficha= sigue abriendo esa sección ('resumen' = Cuenta), así que los enlaces guardados siguen sirviendo.
type TabFicha = 'resumen' | 'uso' | 'contacto' | 'plan' | 'modulos' | 'personas' | 'historial' | 'acciones'
const TABS_FICHA: TabFicha[] = ['resumen', 'uso', 'contacto', 'plan', 'modulos', 'personas', 'historial', 'acciones']
function leerUrl(search: string) {
  const q = new URLSearchParams(search)
  const v = q.get('vista')
  const caso = Number(q.get('soporte')) || null
  const vista = caso ? 'soporte' : ((Object.keys(VISTA_URL) as Vista[]).find(k => VISTA_URL[k] === v) ?? 'uso')
  const cliente = Number(q.get('cliente')) || null
  const f = q.get('ficha')
  return { vista, caso, pagos: v === 'cobros', cliente, ficha: (TABS_FICHA.find(t => t === f) ?? 'resumen') as TabFicha }
}

/** Secciones de la ficha que se abren solas: Cómo lo usa siempre (es a lo que se entra casi siempre), Cuenta si pide
 *  atención o está en prueba, Plan y pagos si vence en 7 días o menos, y la que pidió el enlace (?ficha=). */
function porDefectoFicha(e: Empresa, hoy: string, pedida: TabFicha | null): Set<TabFicha> {
  const s = new Set<TabFicha>(['uso'])
  if (hoy) {
    const f = fraseCuenta(e, hoy)
    if (f.alerta || estadoEfectivo(e.estado, e.prueba_hasta, hoy) === 'prueba' || !e.is_active) s.add('resumen')
    const d = e.estado === 'activo' && e.plan_hasta ? diasHasta(e.plan_hasta, hoy) : null
    if (d != null && d <= 7) s.add('plan')
  }
  if (pedida && pedida !== 'resumen') s.add(pedida)
  return s
}

/** El estado de cada sección de la ficha en una línea (y su chip de alerta). */
function resumenFicha(e: Empresa, hoy: string) {
  const f = hoy ? fraseCuenta(e, hoy) : null
  const d = hoy && e.estado === 'activo' && e.plan_hasta ? diasHasta(e.plan_hasta, hoy) : null
  const plan = e.plan ? `${e.plan.charAt(0).toUpperCase()}${e.plan.slice(1)}${e.escalon ? ` esc. ${e.escalon}` : ''}` : null
  const mods = e.modulos.filter(m => m !== 'radar_dia')
  const wa = e.registro?.whatsapp ?? e.admin_whatsapp ?? null
  return {
    cuenta: f ? [f.texto, f.extra].filter(Boolean).join(' · ') : '…',
    cuentaAlerta: f?.alerta ? 'Atención' : null,
    uso: e.cuentas ? `MercadoLibre: ${e.cuentas}` : 'Sin MercadoLibre conectado',
    contacto: [wa ? `WhatsApp ${wa}` : 'sin WhatsApp', e.registro?.telegram ? 'Telegram' : null,
      e.origen === 'autoregistro' ? 'se registró solo' : e.origen === 'radar' ? 'vino del Radar' : null].filter(Boolean).join(' · '),
    plan: e.estado === 'propietario' ? 'Tu empresa: no paga'
      : e.interna ? 'Interna: no paga ni vence'
      : [plan ?? 'Sin plan pagado', e.ciclo, e.fundador ? 'Fundador' : null, e.plan_hasta ? `hasta ${ddmm(e.plan_hasta)}` : null,
         e.inv_prueba_hasta ? `prueba Inventario hasta ${ddmm(e.inv_prueba_hasta)}` : null].filter(Boolean).join(' · '),
    planAlerta: d == null || d > 7 ? null : d < 0 ? 'Vencido' : d === 0 ? 'Vence hoy' : `Vence en ${d} día${d === 1 ? '' : 's'}`,
    modulos: `${mods.length} módulo${mods.length === 1 ? '' : 's'}${mods.length ? ` (${mods.slice(0, 3).join(', ')}${mods.length > 3 ? '…' : ''})` : ''} · IA ${e.ia_limite_mes == null ? 'sin límite' : 'con su saldo'}`,
    personas: `${e.usuarios} ${e.usuarios === 1 ? 'persona' : 'personas'}${e.admins ? ` · ${e.admins}` : ''}`,
    historial: e.estado === 'propietario' ? 'Tu empresa: sin altas ni pagos que contar' : 'Altas, pausas, pagos y cambios',
    acciones: e.estado === 'propietario' ? 'Activar o desactivar' : 'Ver como cliente · pausar · eliminar',
  }
}

const input = 'mt-1 w-full border border-linea-control rounded px-2 py-1.5 text-sm bg-tarjeta'

// Encender Inventario cambia cómo trabaja Despachos: deja de armar con las ventas de MercadoLibre
// y exige cada venta cargada en Ventas. Regla (2026-10-06): todos arrancan sin Inventario y se
// enciende en la sesión de configuración, después de la serie de videos de Automatizaciones.
const AVISO_INVENTARIO = 'Al encender Inventario, Despachos deja de usar las ventas de MercadoLibre: cada venta debe '
  + 'estar cargada en Ventas (con sus productos) para poder imprimir su etiqueta. Hazlo en la sesión de configuración, '
  + 'con el cliente ya listo para cargar productos y ventas.'

// Clave inicial legible (sin 0/O/1/l): el cliente la cambia al entrar.
function claveInicial() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  const r = crypto.getRandomValues(new Uint32Array(10))
  return Array.from(r, n => abc[n % abc.length]).join('')
}

export default function PlataformaClient({ empresaActual, inicial = null }: { empresaActual: number
  /** 12-11 (rapidez): empresas y el resumen de Hoy, ya en el HTML. */
  inicial?: { empresas: unknown; cobros: unknown; visitas: unknown } | null }) {
  const [empresas, setEmpresas] = useState<Empresa[]>([])
  const [modulos, setModulos]   = useState<Record<string, string>>({})
  const [nueva, setNueva]       = useState(false)
  const [error, setError]       = useState<string | null>(null)
  const [aviso, setAviso]       = useState<string | null>(null)
  // 5 pestañas (17-10, cada cosa en un solo lugar): Hoy (resumen + los más activos) · Clientes (por actividad,
  // ficha al tocar) · Fundadores (la lista arriba, el programa plegado) · Contenido (Novedades y videos, lo que
  // ven los clientes) · Interno (IA, Telegram, cuentas de personas).
  // ?soporte=ID (el botón del aviso de Telegram) abre la bandeja de Soporte en ese caso.
  const [casoSoporte, setCasoSoporte] = useState<number | null>(null)
  // 12-11 (el dueño, fase 1): Uso (quién usa y cuánto: antes Hoy + Clientes) y Cuentas y cobros (vencimientos, quién paga
  // y los pagos: antes repartido en Hoy, Clientes y Cobros).
  // 12-11 (fase 2): Novedades y cursos (antes Contenido), Programas y promos (precios vigentes + historial de Fundadores
  // y Despegue) e Interno con todo lo técnico adentro (IA, Soporte, Telegram, cuentas de personas).
  // 28-11 (el dueño, Fase 1): por lo que haces, no por tipo de cosa. Hoy (la bandeja de pendientes) · Clientes ·
  // Soporte (antes dentro de Interno) · Ofertas (antes Programas y promos; lo que terminó va a «Archivo») ·
  // Comunicación (Novedades, curso y avisos por Telegram) · Interno (gasto de IA e IA automática por cliente).
  // 28-11 (el dueño: «Hoy y Clientes dan casi la misma info»): sin Hoy. Clientes es la entrada y arriba lleva la franja
  // con lo que pide algo de ti (pagos, soporte, borradores) y la línea de IA.
  const [vista, setVista]       = useState<Vista>('uso')
  // 28-11 (uso real 14-28/11): el gasto de IA, que se mira casi a diario, pasó a Negocio; aquí queda lo ocasional.
  // 30-11: secciones plegables (antes subpestañas); entra con la IA abierta, como antes.
  const [interno, setInterno]   = useState<Set<'auto' | 'telegram' | 'frenos'>>(() => new Set(['auto']))
  const alternarInterno = (k: 'auto' | 'telegram' | 'frenos') => setInterno(a => { const s = new Set(a); if (s.has(k)) s.delete(k); else s.add(k); return s })
  const [resumenInterno, setResumenInterno] = useState<{ ia?: string; telegram?: string; frenos?: string }>({})
  const onResumenIA = useCallback((t: string) => setResumenInterno(r => ({ ...r, ia: t })), [])
  const onResumenFrenos = useCallback((t: string) => setResumenInterno(r => ({ ...r, frenos: t })), [])
  const onResumenTelegram = useCallback((t: string) => setResumenInterno(r => ({ ...r, telegram: t })), [])
  const [novedadesSub, setNovedadesSub] = useState<'novedades' | 'correos' | 'curso' | 'alumnos'>('novedades')
  // 13-11 (el dueño, un solo panel por cliente): «Clientes» junta Uso y Cuentas y cobros. Los pagos por revisar se abren
  // desde «Por atender»; Vencen/Pagando son filtros de la lista; las personas viven en la ficha y el buscador las encuentra.
  const [filtroUso, setFiltroUso] = useState<FiltroUso>('activos')
  const [verPagos, setVerPagos] = useState(false)
  // 28-11: desde Hoy se abren los pagos por revisar; desde Negocio, los ya pagados.
  const [pestanaPagos, setPestanaPagos] = useState<PestanaPagos>('pendientes')
  const verSoporte = (caso?: number) => { if (caso) setCasoSoporte(caso); setVista('soporte') }
  const [hoy, setHoy]           = useState('')
  const [borrar, setBorrar]     = useState<Empresa | null>(null)
  const [abierta, setAbierta]   = useState<number | null>(null)
  // 28-11 (Fase 2): la ficha en pestañas. Se guarda con su empresa: al abrir otra, arranca en Resumen.
  const [ficha, setFicha]       = useState<{ id: number; tab: TabFicha } | null>(null)
  const tabFicha: TabFicha = ficha && ficha.id === abierta ? ficha.tab : 'resumen'
  // 30-11: qué secciones de la ficha están abiertas (por cliente; al abrir otro, arranca con las de por defecto).
  const [abiertasF, setAbiertasF] = useState<{ id: number; s: Set<TabFicha> } | null>(null)

  // 28-11 (Fase 2): la pestaña, el cliente abierto y la pestaña de su ficha viven en la dirección
  // (/plataforma?vista=clientes&cliente=12&ficha=plan): el enlace se puede guardar o compartir y «Atrás» vuelve.
  // Lo que viene de la dirección (al entrar o con Atrás) la reemplaza; lo que toca el usuario agrega un paso.
  const leidaUrl = useRef(false)
  const reemplazar = useRef(true)
  useEffect(() => {
    if (!leidaUrl.current) return
    const p = new URLSearchParams()
    if (vista !== 'uso') p.set('vista', VISTA_URL[vista])
    if (abierta != null) { p.set('cliente', String(abierta)); if (tabFicha !== 'resumen') p.set('ficha', tabFicha) }
    const url = `${window.location.pathname}${p.size ? `?${p}` : ''}`
    if (url !== `${window.location.pathname}${window.location.search}`) {
      if (reemplazar.current) window.history.replaceState(null, '', url)
      else window.history.pushState(null, '', url)
    }
    reemplazar.current = false
  }, [vista, abierta, tabFicha])
  useEffect(() => {
    const aplicar = () => {
      const u = leerUrl(window.location.search)
      reemplazar.current = true
      setVista(u.vista)
      setAbierta(u.cliente)
      setFicha(u.cliente != null ? { id: u.cliente, tab: u.ficha } : null)
      if (u.caso) setCasoSoporte(u.caso)
      // ?vista=cobros: el botón del aviso de Telegram de un pago reportado (mig. 141).
      if (u.pagos) setVerPagos(true)
    }
    aplicar()
    leidaUrl.current = true
    window.addEventListener('popstate', aplicar)
    return () => window.removeEventListener('popstate', aplicar)
  }, [])
  const cerrarPagos = useCallback(() => setVerPagos(false), [])
  // 13-11 (el dueño): «Ver como» directo desde la fila (el ojo), como su administrador. Solo lectura y queda
  // registrado en soporte_accesos (solo lo ve Plataforma; el cliente no se entera).
  const { update: actualizarSesion } = useSession()
  const verComo = async (empresaId: number, usuarioId: number) => {
    await actualizarSesion({ soporte: { empresaId, usuarioId } })
    window.location.assign('/')
  }
  const [eligiendoRadar, setEligiendoRadar] = useState<number | null>(null)   // empresa a la que se le está prendiendo el Radar
  const [verInactivos, setVerInactivos] = useState(false)
  const [verRadar, setVerRadar] = useState(false)
  const [reactivar, setReactivar] = useState<Empresa | null>(null)
  const [buscar, setBuscar]     = useState('')
  const confirm = useConfirm()

  // Lo que espera por ti (franja de Uso y número en las pestañas): pagos reportados y casos de soporte abiertos.
  const [pendientes, setPendientes] = useState<{ pagos: number; casos: number }>(() => ({
    pagos: ((inicial?.cobros as { pendientes?: unknown[] } | null)?.pendientes ?? []).length, casos: 0 }))
  const leerPendientes = useCallback(() => {
    Promise.all([
      fetch('/api/plataforma/cobros').then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/plataforma/casos-soporte').then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([c, s]) => {
      setPendientes(p => ({
        pagos: c?.pendientes ? c.pendientes.length : p.pagos,
        casos: s?.casos ? s.casos.filter((x: { estado: string }) => x.estado === 'abierto').length : p.casos,
      }))
    })
  }, [])
  useEffect(() => { leerPendientes(); const t = setInterval(leerPendientes, 120_000); return () => clearInterval(t) }, [leerPendientes])
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const primera = usePrimera(inicial?.empresas as any)
  const cargar = useCallback(async () => {
    let d = primera() as any // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!d) {
      const r = await fetch('/api/plataforma/empresas')
      d = await r.json().catch(() => ({}))
      if (!r.ok) { setError(d.error ?? 'No se pudo cargar'); return }
    }
    setEmpresas(d.empresas); setModulos(d.modulos); setHoy(d.hoy)
  }, [primera])
  useEffect(() => { cargar() }, [cargar])

  const actualizar = async (e: Empresa, cambios: Partial<Pick<Empresa, 'nombre' | 'modulos' | 'is_active' | 'ia_limite_mes'>>) => {
    setError(null); setAviso(null)
    const r = await fetch(`/api/plataforma/empresas/${e.id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cambios),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'Error'); return }
    setAviso(`${e.nombre}: cambios guardados. Sus usuarios los ven en su próximo clic.`)
    cargar()
  }

  const pausar = async (e: Empresa) => {
    if (!await confirm({
      title: `Pausar ${e.organizacion}`, confirmText: 'Pausar',
      message: 'Sus usuarios no podrán entrar desde su próximo clic (verán que su cuenta está pausada, con el botón de Telegram). Los datos se conservan y la reactivas cuando quieras.',
    })) return
    setError(null); setAviso(null)
    const r = await fetch(`/api/plataforma/organizaciones/${e.organizacion_id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'vencido' }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo pausar'); return }
    setAviso(`${e.organizacion}: pausada. Queda en "Inactivos guardados".`)
    cargar()
  }

  // 12-11 (mig. 172): interna = no paga ni vence y no suma en pagos, ingresos ni clientes.
  const marcarInterna = async (e: Empresa, interna: boolean) => {
    if (!await confirm({
      title: interna ? `${e.organizacion}: marcar como interna` : `${e.organizacion}: quitar «Interna»`, confirmText: interna ? 'Marcar' : 'Quitar',
      message: interna ? 'No paga ni vence, y no suma en pagos, ingresos ni clientes. Por dentro se ve igual que un cliente.'
        : 'Vuelve a contar como cliente: vence según su plan o su prueba.',
    })) return
    setError(null); setAviso(null)
    const r = await fetch(`/api/plataforma/organizaciones/${e.organizacion_id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ interna }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo guardar'); return }
    setAviso(interna ? `${e.organizacion}: interna.` : `${e.organizacion}: ya no es interna.`)
    cargar()
  }

  // 28-11: el nombre se cambia en la misma ficha (antes una ventana del navegador).
  const [renombrando, setRenombrando] = useState<{ id: number; t: string } | null>(null)
  const guardarNombre = (e: Empresa) => {
    const nombre = (renombrando?.id === e.id ? renombrando.t : '').trim()
    setRenombrando(null)
    if (nombre && nombre !== e.nombre) actualizar(e, { nombre })
  }

  const alternarModulo = async (e: Empresa, m: string) => {
    const enciende = !e.modulos.includes(m)
    if (m === 'inventario' && enciende && !await confirm({
      title: `Encender Inventario en ${e.nombre}`, message: AVISO_INVENTARIO, confirmText: 'Encender Inventario',
    })) return
    // Radar: al prenderlo se elige si es acceso completo o solo el día de prueba (radar_dia); al apagarlo se va todo.
    if (m === 'radar') {
      if (!enciende) return actualizar(e, { modulos: e.modulos.filter(x => x !== 'radar' && x !== 'radar_dia') })
      return setEligiendoRadar(e.id)
    }
    actualizar(e, { modulos: enciende ? [...e.modulos, m] : e.modulos.filter(x => x !== m) })
  }
  const prenderRadar = (e: Empresa, soloDia: boolean) => {
    setEligiendoRadar(null)
    actualizar(e, { modulos: [...e.modulos.filter(x => x !== 'radar' && x !== 'radar_dia'), 'radar', ...(soloDia ? ['radar_dia'] : [])] })
  }

  const sel = empresas.find(e => e.id === abierta) ?? null
  const abiertasSel: Set<TabFicha> = !sel ? new Set() : abiertasF?.id === sel.id ? abiertasF.s
    : porDefectoFicha(sel, hoy, ficha?.id === sel.id ? ficha.tab : null)
  const alternarF = (k: TabFicha) => {
    if (!sel) return
    const s = new Set(abiertasSel)
    if (s.has(k)) s.delete(k)
    else { s.add(k); setFicha({ id: sel.id, tab: k }) }
    setAbiertasF({ id: sel.id, s })
  }
  // Cobros trae la organización: se abre su primera empresa (la ficha muestra plan, usuarios y pagos de la cuenta).
  const abrirEmpresa = (id: number) => { setError(null); setAviso(null); setAbierta(id) }
  const abrirOrganizacion = (orgId: number) => {
    const e = empresas.filter(x => x.organizacion_id === orgId).sort((a, b) => a.id - b.id)[0]
    if (e) abrirEmpresa(e.id)
  }
  // Escape cierra el panel
  useEffect(() => {
    if (abierta == null) return
    const k = (ev: KeyboardEvent) => { if (ev.key === 'Escape') setAbierta(null) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [abierta])
  const q = buscar.trim().toLowerCase()
  const coincide = (e: Empresa) => !q || e.nombre.toLowerCase().includes(q) || (e.admins ?? '').toLowerCase().includes(q) || e.organizacion.toLowerCase().includes(q)
    || (e.personas ?? '').toLowerCase().includes(q)
  // 12-11 (el dueño): los de solo Radar no piden seguimiento: van plegados aparte, como los inactivos.
  // 13-11: con la prueba de 15 días (más módulos que el Radar) ya no cuenta como «Solo Radar».
  const soloRadar = (e: Empresa) => e.origen === 'radar' && e.estado === 'prueba' && soloRadarModulos(e.modulos)
  const activas = empresas.filter(e => puedeEntrar(e, hoy) && !soloRadar(e) && coincide(e))
  const radares = empresas.filter(e => puedeEntrar(e, hoy) && soloRadar(e) && coincide(e))
  const totalRadar = empresas.filter(e => puedeEntrar(e, hoy) && soloRadar(e))
  const mostrarRadar = verRadar || (!!q && radares.length > 0)
  // 15-12 (el dueño): primero los que pagaban, después los que más lo usaron (los más recuperables).
  const ordenInactivos = (a: Empresa, b: Empresa) => (b.pagos_n ?? 0) - (a.pagos_n ?? 0) || (diasDeUso(b) ?? -1) - (diasDeUso(a) ?? -1)
  const inactivas = empresas.filter(e => !puedeEntrar(e, hoy) && coincide(e)).sort(ordenInactivos)
  const totalInactivas = empresas.filter(e => !puedeEntrar(e, hoy))
  const clientesActivos = empresas.filter(e => puedeEntrar(e, hoy) && !soloRadar(e) && e.estado !== 'propietario' && !e.interna).length
  const mostrarInactivas = verInactivos || (!!q && inactivas.length > 0)
  // Cada empresa como la lee la lista de Clientes y la bandeja de Hoy.
  const aBase = (e: Empresa): BaseCliente => {
    // 31-12: con Completo ya pagado la prueba no apaga nada (vencerPruebasInventario): sin cuenta atrás.
    const pagoCompleto = e.estado === 'activo' && e.plan === 'completo'
    const inv = e.inv_prueba_hasta && !pagoCompleto && !e.interna && e.estado !== 'propietario' ? diasHasta(e.inv_prueba_hasta, hoy) : null
    return {
    id: e.id, nombre: e.nombre, activa: true, pagando: e.estado === 'activo', prueba: e.estado === 'prueba',
    verComo: e.id !== empresaActual && e.is_active && e.admin_id ? e.admin_id : null,
    interna: !!e.interna, whatsapp: e.registro?.whatsapp ?? e.admin_whatsapp ?? null, telegram: e.registro?.telegram ?? null,
    vence: e.interna || e.estado === 'propietario' ? null
      : e.estado === 'activo' ? (e.plan_hasta ? diasHasta(e.plan_hasta, hoy) : null)
      : e.estado === 'prueba' && e.prueba_dias == null && e.prueba_hasta ? diasHasta(e.prueba_hasta, hoy) : null,
    venceFecha: e.estado === 'activo' ? e.plan_hasta : e.estado === 'prueba' && e.prueba_dias == null ? e.prueba_hasta : null,
    invQuedan: inv != null && inv >= 0 ? inv : null, invHasta: e.inv_prueba_hasta ?? null,
    detalle: `${e.country}${e.organizacion !== e.nombre ? ` · ${e.organizacion}` : ''}${e.admins ? ` · ${e.admins}` : ''}`,
    cuenta: <FraseCuenta e={e} hoy={hoy} corta />,
  }}

  return (
    <div className="foco-visible space-y-4">
      <PageHeader
        title="Plataforma"
        subtitle="Tus clientes, cómo usan el sistema y lo interno de El Comerciante Digital. Solo lo ves tú."
        actions={vista === 'uso'
          ? <button onClick={() => { setNueva(true); setError(null) }} className="btn-primary text-sm">+ Nueva empresa</button>
          : undefined}
      />

      {/* En celular las pestañas no caben: se deslizan de lado dentro de su línea (antes ensanchaban la página). */}
      <div role="tablist" aria-label="Secciones de Plataforma" className="flex gap-1 shadow-[inset_0_-1px_0_var(--color-linea)] overflow-x-auto [scrollbar-width:none]">
        {/* 14-11: el número gris = cuántos; el rojo = algo por atender (pagos por revisar, casos de soporte abiertos). */}
        {([['uso', 'Clientes', empresas.length ? clientesActivos : null, pendientes.pagos], ['negocio', 'Negocio', null, 0], ['control', 'Centro de control', null, 0],
           ['soporte', 'Soporte', null, pendientes.casos], ['programas', 'Ofertas', null, 0],
           ['novedades', 'Comunicación', null, 0], ['interno', 'Interno', null, 0]] as const).map(([v, t, n, alerta]) => (
          <button key={v} role="tab" aria-selected={vista === v} onClick={() => setVista(v)}
            className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors ${vista === v ? 'border-principal font-semibold text-texto-fuerte' : 'border-transparent text-texto-tenue hover:text-texto'}`}>
            {t}
            {n != null && <span className={`rounded-full px-1.5 text-[11px] font-medium leading-4 tabular-nums ${vista === v ? 'bg-principal text-sobre-principal' : 'bg-relleno text-texto-tenue'}`}>{n}</span>}
            {alerta ? <span className="rounded-full bg-problema-vivo px-1.5 text-[11px] font-semibold leading-4 text-sobre-color" title="Por atender">{alerta}</span> : null}
          </button>
        ))}
      </div>

      {vista === 'negocio' ? <NegocioPanel onPagos={() => { setPestanaPagos('pagados'); setVerPagos(true) }} />
        : vista === 'control' ? <CentroControl />
        : vista === 'soporte' ? <SoportePanel inicial={casoSoporte} />
        : vista === 'novedades' ? <>
          <Segmentos etiqueta="Comunicación" valor={novedadesSub} onCambio={setNovedadesSub} items={[
            { k: 'novedades', t: 'Novedades' }, { k: 'correos', t: 'Correos' }, { k: 'curso', t: 'Curso' }, { k: 'alumnos', t: 'Quién vio los cursos' }]} />
          {novedadesSub === 'novedades' ? <NovedadesCard /> : novedadesSub === 'correos' ? <CorreosPanel /> : <AprendizajePanel sub={novedadesSub === 'curso' ? 'videos' : 'clientes'} />}
        </>
        : vista === 'programas' ? <ProgramasPanel hoy={hoy} visitas={inicial?.visitas ?? null} />
        : vista === 'interno' ? (
          // 30-11 (el dueño): secciones plegables con su estado en una línea (antes dos subpestañas). Avisos por
          // Telegram va siempre montada (es liviana) para que su resumen se vea sin abrirla; la IA, al abrirla.
          <div className="space-y-3">
            <SeccionPlegable id="interno-ia" titulo="IA automática por cliente" icono={<Icono n="cohete" className="h-4 w-4" />}
              resumen={resumenInterno.ia ?? 'Quién la tiene encendida y cuánto respondió sola (30 días)'}
              abierta={interno.has('auto')} onAlternar={() => alternarInterno('auto')}>
              <IaClientesPanel embebido onResumen={onResumenIA} />
            </SeccionPlegable>
            {/* 06-12 (el dueño): qué frenos de la IA de Mensajes sobran, comparando con lo que mandó el equipo después. */}
            <SeccionPlegable id="interno-frenos" titulo="Frenos de la IA de Mensajes" icono={<Icono n="cohete" className="h-4 w-4" />}
              resumen={resumenInterno.frenos ?? 'Qué frenos sobran: lo que mandó el equipo contra lo que había escrito la IA'}
              abierta={interno.has('frenos')} onAlternar={() => alternarInterno('frenos')}>
              <FrenosMensajesPanel onResumen={onResumenFrenos} />
            </SeccionPlegable>
            <SeccionPlegable id="interno-telegram" titulo="Avisos por Telegram" icono={<Icono n="megafono" className="h-4 w-4" />} siempreMontada
              resumen={resumenInterno.telegram ?? 'Abrirlos a todas las empresas o solo a tu organización'}
              abierta={interno.has('telegram')} onAlternar={() => alternarInterno('telegram')}>
              <AvisosTelegramCard embebido onResumen={onResumenTelegram} />
            </SeccionPlegable>
          </div>
        ) : <>

      <FranjaClientes pagos={pendientes.pagos} casos={pendientes.casos} refrescar={`${pendientes.pagos}-${pendientes.casos}`}
        onPagos={() => { setPestanaPagos('pendientes'); setVerPagos(true) }} onSoporte={() => verSoporte()}
        onNovedades={() => { setNovedadesSub('novedades'); setVista('novedades') }}
        onGastoIA={() => { setVista('negocio'); setTimeout(() => document.getElementById('gasto-ia')?.scrollIntoView({ behavior: 'smooth' }), 500) }} />

      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-4 py-2 rounded text-sm">{error}</div>}
      {aviso && <div className="bg-suave border border-linea text-texto-medio px-4 py-2 rounded text-sm">{aviso}</div>}

      {nueva && (
        <NuevaEmpresa modulos={modulos}
          onCancelar={() => setNueva(false)}
          onCreada={msg => { setNueva(false); setAviso(msg); cargar() }} />
      )}

      <AdopcionPanel filtro={filtroUso} onFiltro={setFiltroUso} abierta={abierta} onAbrir={id => { setError(null); setAviso(null); setAbierta(id) }}
        onVerComo={verComo} buscar={buscar} onBuscar={setBuscar} base={activas.map(aBase)} />

      {/* Solo Radar (12-11): plegados como los inactivos. Con la búsqueda se abren solos si hay coincidencias. */}
      {totalRadar.length > 0 && (
        <div className="rounded-xl border border-linea bg-tarjeta">
          <button onClick={() => setVerRadar(v => !v)} aria-expanded={mostrarRadar}
            className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm text-texto-suave hover:bg-suave">
            <span className="inline-flex items-center gap-1.5"><Pliegue abierto={mostrarRadar} /><Icono n="radar" className="h-3.5 w-3.5 text-texto-tenue" /> Solo Radar: <b className="text-texto">{totalRadar.length}</b></span>
            <span className="text-xs text-texto-apagado">{mostrarRadar ? 'Ocultar' : 'Ver todos'}</span>
          </button>
          {mostrarRadar && (
            <ul className="divide-y divide-linea-suave border-t border-linea-suave">
              {radares.length === 0 && <li className="px-4 py-3 text-sm text-texto-apagado">Ninguno coincide con la búsqueda.</li>}
              {radares.map(e => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                  <button onClick={() => { setError(null); setAviso(null); setAbierta(e.id) }} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-sm font-medium text-texto hover:underline">{e.nombre}</div>
                    <div className="truncate text-[11px] text-texto-apagado">{e.country}{e.admins ? ` · ${e.admins}` : ''}</div>
                  </button>
                  <FraseCuenta e={e} hoy={hoy} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Inactivos: guardados, fuera de la vista rápida. Con la búsqueda se abren solos si hay coincidencias. */}
      {totalInactivas.length > 0 && (
        <div className="rounded-xl border border-linea bg-tarjeta">
          <button onClick={() => setVerInactivos(v => !v)} aria-expanded={mostrarInactivas} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm text-texto-suave hover:bg-suave">
            <span>
              <Pliegue abierto={mostrarInactivas} /> Inactivos guardados:{' '}
              <b className="text-texto">{totalInactivas.filter(e => e.is_active).length}</b> pausados ·{' '}
              <b className="text-texto">{totalInactivas.filter(e => !e.is_active).length}</b> apagados a mano
            </span>
            <span className="text-xs text-texto-apagado">{mostrarInactivas ? 'Ocultar' : 'Ver todos'}</span>
          </button>
          {mostrarInactivas && <ResumenInactivos lista={totalInactivas.filter(e => !e.interna && e.estado !== 'propietario')} />}
          {mostrarInactivas && (
            <ul className="divide-y divide-linea-suave border-t border-linea-suave">
              {inactivas.length === 0 && <li className="px-4 py-3 text-sm text-texto-apagado">Ninguno coincide con la búsqueda.</li>}
              {inactivas.map(e => (
                <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                  <button onClick={() => { setError(null); setAviso(null); setAbierta(e.id) }} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-sm font-medium text-texto hover:underline">{e.nombre}</div>
                    <div className="truncate text-[11px] text-texto-apagado">{e.country}{e.admins ? ` · ${e.admins}` : ''}{e.cuentas ? ` · ${e.cuentas}` : ' · sin ML'}</div>
                    <PerfilInactivo e={e} />
                  </button>
                  <FraseCuenta e={e} hoy={hoy} />
                  {e.is_active
                    ? <button onClick={() => { setError(null); setAviso(null); setReactivar(e) }} className="btn-secondary text-xs">Reactivar…</button>
                    : <button onClick={() => actualizar(e, { is_active: true })} className="btn-secondary text-xs">Encender</button>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      </>}

      {/* 14-11 (el dueño): los pagos en un panel lateral (por revisar · pagados · datos), abierto desde «cobrado este mes»
          o desde el botón del aviso de Telegram (?vista=cobros). 28-11: también desde Hoy, por eso va fuera de Clientes. */}
      {verPagos && (
        <PanelPagos inicial={inicial?.cobros ?? null} pendientes={pendientes.pagos} pestana={pestanaPagos} onCerrar={cerrarPagos}
          onCambio={() => { leerPendientes(); cargar() }} onAbrir={id => { setVerPagos(false); abrirOrganizacion(id) }} />
      )}

      {/* 13-11: la ficha se abre desde la lista, los pagos por revisar y el buscador. */}
      {reactivar && (
        <Reactivar e={reactivar} hoy={hoy} onCancelar={() => setReactivar(null)} onError={msg => { setReactivar(null); setError(msg) }}
          onListo={msg => { setReactivar(null); setAviso(msg); cargar() }} />
      )}

      {/* Panel lateral con todo el detalle de la empresa */}
      {sel && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="ficha-nombre">
          <div className="absolute inset-0 bg-velo/20" onClick={() => setAbierta(null)} aria-hidden="true" />
          <aside className="absolute right-0 top-0 h-full w-full max-w-md bg-tarjeta shadow-2xl flex flex-col">
            <div className="px-5 py-4 border-b border-linea flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                {renombrando?.id === sel.id ? (
                  <form onSubmit={ev => { ev.preventDefault(); guardarNombre(sel) }} className="flex items-center gap-1.5">
                    <label htmlFor="ficha-renombrar" className="sr-only">Nuevo nombre</label>
                    <input id="ficha-renombrar" name="nombre" autoComplete="off" autoFocus value={renombrando.t}
                      onChange={ev => setRenombrando({ id: sel.id, t: ev.target.value })} onKeyDown={ev => { if (ev.key === 'Escape') { ev.stopPropagation(); setRenombrando(null) } }}
                      className="min-w-0 flex-1 rounded-lg border border-linea-control px-2 py-1 text-base font-semibold" />
                    <button type="submit" className="btn-primary px-3 py-1 text-xs">Guardar</button>
                    <button type="button" onClick={() => setRenombrando(null)} className="btn-secondary px-3 py-1 text-xs">Cancelar</button>
                  </form>
                ) : (
                  <h2 id="ficha-nombre" className="flex items-center gap-1.5 text-lg font-semibold text-texto-fuerte">
                    <span className="truncate">{sel.nombre}</span>
                    <button onClick={() => setRenombrando({ id: sel.id, t: sel.nombre })} aria-label="Cambiar el nombre" title="Cambiar el nombre"
                      className="rounded p-1 text-texto-apagado hover:bg-relleno hover:text-texto-medio"><Icono n="lapiz" className="h-3.5 w-3.5" /></button>
                  </h2>
                )}
                <div className="text-xs text-texto-tenue">
                  {sel.country} · {sel.organizacion} · {sel.usuarios} usuario{sel.usuarios === 1 ? '' : 's'}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button onClick={() => setAbierta(null)} aria-label="Cerrar la ficha" className="rounded p-1 text-texto-apagado hover:bg-relleno hover:text-texto-medio"><Icono n="x" className="h-5 w-5" /></button>
              </div>
            </div>
            {/* 30-11 (el dueño): secciones plegables con su estado en una línea (antes 5 pestañas que escondían el estado). */}
            <div className="flex-1 overflow-y-auto overscroll-contain bg-suave px-3 py-3 space-y-2 text-sm">
              {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded text-sm">{error}</div>}
              {aviso && <div className="bg-suave border border-linea text-texto-medio px-3 py-2 rounded text-sm">{aviso}</div>}
              {(() => {
                const r = resumenFicha(sel, hoy)
                const sec = (k: TabFicha, titulo: string, icono: NombreIcono, resumen: string, alerta: string | null, contenido: ReactNode) => (
                  <SeccionPlegable key={k} id={`ficha-${k}`} compacta titulo={titulo} icono={<Icono n={icono} className="h-3.5 w-3.5" />}
                    resumen={resumen} alerta={alerta} abierta={abiertasSel.has(k)} onAlternar={() => alternarF(k)}>
                    {contenido}
                  </SeccionPlegable>
                )
                return <>
              {sec('resumen', 'Cuenta', 'casa', r.cuenta, r.cuentaAlerta, <div className="space-y-2">
                <div className="mb-2 space-y-0.5"><FraseCuenta e={sel} hoy={hoy} />
                  {sel.inventario && <LineaInventario u={sel.inventario} conPagos={sel.modulos.includes('pagos_me')} />}</div>
                {sel.estado !== 'propietario' && sel.is_active && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    <button onClick={() => marcarInterna(sel, !sel.interna)} className="btn-secondary text-xs"
                      title="Interna: no paga ni vence y no suma en pagos, ingresos ni clientes. Por dentro se ve igual que un cliente.">
                      {sel.interna ? 'Quitar «Interna»' : <><Icono n="matraz" /> Marcar como interna</>}</button>
                    {sel.interna ? null : puedeEntrar(sel, hoy)
                      ? <button onClick={() => pausar(sel)} className="btn-secondary text-xs">Pausar (no podrá entrar)</button>
                      : <button onClick={() => setReactivar(sel)} className="btn-primary text-xs">Reactivar…</button>}
                  </div>
                )}
                {/* 13-11 (el dueño): prueba de 15 días para quien entró por otro lado (Radar) o ya la venció. */}
                {sel.estado !== 'propietario' && sel.estado !== 'activo' && !sel.interna && sel.is_active && (
                  <DarPrueba key={sel.organizacion_id} e={sel} hoy={hoy} onListo={msg => { setError(null); setAviso(msg); cargar() }} onError={setError} />
                )}
                {sel.estado !== 'propietario' && (
                  <details className="text-xs text-texto-tenue">
                    <summary className="cursor-pointer select-none">Cambiar estado, fecha o Fundador a mano</summary>
                    <div className="mt-2"><Cuenta e={sel} hoy={hoy} onGuardada={msg => { setAviso(msg); cargar() }} onError={setError} /></div>
                  </details>
                )}
              </div>)}
              {sec('uso', 'Cómo lo usa', 'repetir', r.uso, null, <>
                <UsoFicha key={sel.id} empresaId={sel.id} />
                <div className="mt-3"><PantallasFicha key={`p${sel.id}`} empresaId={sel.id} /></div>
              </>)}
              {sec('contacto', 'Contacto', 'whatsapp', r.contacto, null, <>
                <ContactoEmpresa key={sel.id} empresaId={sel.id} registro={sel.registro} origen={sel.origen} creada={sel.creada}
                  onGuardado={msg => { setError(null); setAviso(msg); cargar() }} onError={setError} />
              </>)}
              {sec('plan', 'Plan y pagos', 'dinero', r.plan, r.planAlerta, <div className="space-y-4">
                <PlanCliente key={sel.organizacion_id} hoy={hoy}
                  d={{ organizacion_id: sel.organizacion_id, fundador: sel.fundador, estado: sel.estado, plan: sel.plan, escalon: sel.escalon,
                    ciclo: sel.ciclo, plan_hasta: sel.plan_hasta, radar_pro_hasta: sel.radar_pro_hasta, radar_mes_hasta: sel.radar_mes_hasta ?? null,
                    empresas: empresas.filter(x => x.organizacion_id === sel.organizacion_id).map(x => ({ id: x.id, nombre: x.nombre })) }}
                  onCambio={msg => { setError(null); setAviso(msg); cargar() }} onError={msg => { setAviso(null); setError(msg) }} />
                <div>
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-texto-tenue">Inventario</h3>
                <InventarioCliente key={sel.organizacion_id} organizacionId={sel.organizacion_id}
                  onCambio={msg => { setError(null); setAviso(msg); cargar() }} onError={msg => { setAviso(null); setError(msg) }} />
                </div>
              </div>)}
              {sec('modulos', 'Módulos e IA', 'pieza', r.modulos, null, <div className="space-y-4">
                <div>
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(modulos).filter(([m]) => m !== 'radar_dia').map(([m, desc]) => (
                    <button key={m} onClick={() => alternarModulo(sel, m)} title={desc} aria-pressed={sel.modulos.includes(m)}
                      className={`px-2 py-0.5 rounded-full text-xs border ${
                        sel.modulos.includes(m) ? 'bg-listo-fondo-fuerte border-listo-linea text-listo-texto-medio' : 'bg-tarjeta border-linea text-texto-apagado'
                      }`}>
                      {sel.modulos.includes(m) && <Icono n="check" className="mr-0.5 h-3 w-3" />}{m}{m === 'radar' && sel.modulos.includes('radar_dia') ? ' (solo día de prueba)' : ''}
                    </button>
                  ))}
                </div>
                {eligiendoRadar === sel.id && (
                  <div className="mt-2 rounded-lg border border-linea bg-suave p-2.5 text-xs space-y-2">
                    <p className="font-medium text-texto-medio">¿Cómo entra al Radar?</p>
                    <div className="flex flex-wrap gap-1.5">
                      <button onClick={() => prenderRadar(sel, true)} className="btn-primary text-xs">Solo el día de prueba</button>
                      <button onClick={() => prenderRadar(sel, false)} className="btn-secondary text-xs">Acceso completo (pagado)</button>
                      <button onClick={() => setEligiendoRadar(null)} className="text-texto-tenue hover:text-texto px-2">Cancelar</button>
                    </div>
                    <p className="text-texto-tenue">Día de prueba: sus usuarios entran solo los días del grupo de prueba vigente del Radar (Admin → Grupos). Para pasarlo a completo, apaga y vuelve a prender radar.</p>
                  </div>
                )}
                <p className="text-xs text-texto-apagado mt-1.5">Tocar un módulo lo prende o lo apaga (pasa el mouse encima para ver qué es).</p>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-linea-suave pt-3">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-texto-tenue">Créditos de IA</h3>
                  <p className="text-xs text-texto-apagado">Vacío = sin límite. Con un número, el cliente usa sus créditos: los de la prueba o del plan (vencen con su período) y los de recargas (no vencen; se suman en Plan y pagos → Recargar, $0 = regalo). En tu empresa, el número es el tope del mes.</p>
                </div>
                <LimiteIA key={`${sel.id}-${sel.ia_limite_mes}`} valor={sel.ia_limite_mes} onGuardar={v => actualizar(sel, { ia_limite_mes: v })} />
                </div>
              </div>)}
              {sec('personas', 'Personas', 'persona', r.personas, null, <>
                <PersonasEmpresa key={sel.id} empresaId={sel.id} />
              </>)}
              {sec('historial', 'Historial', 'calendario', r.historial, null, <>
              {/* 28-11 (Fase 2): la historia tiene su pestaña (antes plegada al fondo). */}
              {sel.estado !== 'propietario'
                ? <Historia key={`${sel.organizacion_id}-${sel.estado}-${sel.prueba_hasta}-${sel.is_active}`} organizacionId={sel.organizacion_id} />
                : <p className="text-xs text-texto-apagado">Es tu empresa: no tiene altas, pausas ni pagos que contar.</p>}
              </>)}
              {sec('acciones', 'Acciones', 'alerta', r.acciones, null, <div className="space-y-4">
                {sel.id !== empresaActual && sel.is_active && (
                  <div>
                    <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-texto-tenue">Ver como cliente</h3>
                  <VerComoCliente key={sel.id} empresaId={sel.id} />
                  </div>
                )}
                <div className="space-y-2 border-t border-linea-suave pt-3">
                <div className="flex flex-wrap gap-2">
                  {/* 28-11 (el dueño: sin opciones repetidas): a un cliente se lo para con «Pausar» (arriba, en Cuenta);
                      desactivar queda dentro del paso de eliminar. Aquí solo para tus empresas, las internas (no se pausan) o para volver a activar. */}
                  {(!sel.is_active || sel.estado === 'propietario' || sel.interna) && (
                    <button disabled={sel.id === empresaActual}
                      onClick={() => actualizar(sel, { is_active: !sel.is_active })}
                      title={sel.id === empresaActual ? 'Es la empresa en la que estás' : undefined}
                      className="btn-secondary text-xs disabled:opacity-50 disabled:cursor-not-allowed">
                      {sel.is_active ? 'Desactivar (saca a sus usuarios)' : 'Activar'}
                    </button>
                  )}
                  {sel.estado !== 'propietario' && (
                    <button onClick={() => { setError(null); setAviso(null); setBorrar(sel) }}
                      className="btn-secondary text-xs !text-problema-texto-suave">Eliminar con todos sus datos…</button>
                  )}
                </div>
                <p className="text-xs text-texto-apagado">
                  Eliminar la borra con TODOS sus datos y no se puede deshacer. Para que solo deje de entrar, usa «Pausar».
                </p>
                {/* 26-10: el cuadro de eliminar va aquí, donde se tocó el botón (antes salía arriba de la página y no se veía). */}
                {borrar?.id === sel.id && (
                  <EliminarEmpresa e={sel} onCancelar={() => setBorrar(null)}
                    onDesactivar={() => actualizar(sel, { is_active: false })}
                    onEliminada={msg => { setBorrar(null); setAbierta(null); setAviso(msg); cargar() }} />
                )}
                </div>
              </div>)}
                </>
              })()}
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

function NuevaEmpresa({ modulos, onCancelar, onCreada }: {
  modulos: Record<string, string>; onCancelar: () => void; onCreada: (msg: string) => void
}) {
  const [f, setF] = useState({
    nombre: '', country: 'VE' as 'VE' | 'CO', modulos: ['despachos', 'reportador', 'preguntas', 'alertas_stock'],   // un Fundador: Automatizaciones, sin Inventario
    alta: 'fundador' as 'fundador' | 'prueba' | 'activo' | 'demo',
    username: '', full_name: '', email: '', password: claveInicial(),
  })
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const crear = async () => {
    setGuardando(true); setError(null)
    const r = await fetch('/api/plataforma/empresas', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: f.nombre, country: f.country, modulos: f.modulos, alta: f.alta,
        admin: { username: f.username, full_name: f.full_name, email: f.email, password: f.password },
      }),
    })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d.error ?? 'Error'); return }
    onCreada(`Empresa "${f.nombre}" creada. Su administrador entra con el usuario "${f.username}" y la contraseña ${f.password}.`)
  }

  return (
    <section className="bg-tarjeta rounded-xl border border-linea shadow-sm p-4 space-y-3">
      <h2 className="text-sm font-semibold text-texto">Nueva empresa</h2>
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded text-sm">{error}</div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-xs text-texto-suave">Nombre de la empresa
          <input className={input} value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} placeholder="p.ej. Tienda Pérez" />
        </label>
        <label className="text-xs text-texto-suave">País
          <select className={input} value={f.country} onChange={e => setF({ ...f, country: e.target.value as 'VE' | 'CO' })}>
            <option value="VE">Venezuela</option>
            <option value="CO">Colombia</option>
          </select>
        </label>
        <label className="text-xs text-texto-suave">Cuenta
          <select className={input} value={f.alta} onChange={e => setF({ ...f, alta: e.target.value as typeof f.alta })}>
            <option value="fundador">Fundador: {DIAS_PRUEBA.fundador} días gratis desde que conecte ML</option>
            <option value="prueba">Prueba: {DIAS_PRUEBA.normal} días gratis desde que conecte ML</option>
            <option value="activo">Activo (ya paga)</option>
            <option value="demo">Demo para videos: datos ficticios, nada sale a MercadoLibre</option>
          </select>
          {f.alta === 'demo' && <span className="block mt-1 text-[11px] text-texto-tenue">Se crea con 2 cuentas de ML ficticias y todo pendiente (Automatiza). Se restaura desde el menú de la cuenta → Demo.</span>}
        </label>
        <label className="text-xs text-texto-suave">Administrador: nombre completo
          <input className={input} value={f.full_name} onChange={e => setF({ ...f, full_name: e.target.value })} />
        </label>
        <label className="text-xs text-texto-suave">Administrador: usuario (para entrar)
          <input className={`${input} font-mono`} value={f.username} autoComplete="off"
            onChange={e => setF({ ...f, username: e.target.value.toLowerCase().replace(/\s/g, '') })} placeholder="p.ej. perez" />
        </label>
        <label className="text-xs text-texto-suave">Administrador: correo{f.alta === 'demo' ? ' (opcional en la demo)' : ''}
          <input className={input} type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} placeholder="con él recupera su clave" />
        </label>
        <label className="text-xs text-texto-suave">Contraseña inicial (se la pasas; la puede cambiar)
          <div className="flex gap-2">
            <input className={`${input} font-mono`} value={f.password} autoComplete="new-password"
              onChange={e => setF({ ...f, password: e.target.value })} />
            <button type="button" onClick={() => setF({ ...f, password: claveInicial() })} className="btn-secondary text-xs mt-1">Otra</button>
          </div>
        </label>
        <div className="text-xs text-texto-suave">Módulos
          <div className="mt-1 flex flex-wrap gap-1.5">
            {Object.entries(modulos).filter(([m]) => m !== 'radar_dia').map(([m, desc]) => (
              <label key={m} className="flex items-center gap-1 border border-linea rounded px-2 py-1" title={desc}>
                <input type="checkbox" checked={f.modulos.includes(m)}
                  onChange={() => setF({ ...f, modulos: f.modulos.includes(m) ? f.modulos.filter(x => x !== m) : [...f.modulos, m] })} />
                {m}
              </label>
            ))}
          </div>
          {f.modulos.includes('inventario') && <p className="mt-1.5 text-atencion-texto"><Icono n="alerta" className="mr-1 h-3.5 w-3.5" />{AVISO_INVENTARIO}</p>}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button onClick={onCancelar} className="btn-secondary text-sm">Cancelar</button>
        <button onClick={crear} disabled={guardando} className="btn-primary text-sm">{guardando ? 'Creando…' : 'Crear empresa'}</button>
      </div>
    </section>
  )
}

const COLOR_ESTADO: Record<EstadoCuenta, string> = {
  propietario: 'bg-principal text-sobre-principal',
  prueba:      'bg-info-fondo-fuerte text-info-texto-medio',
  activo:      'bg-listo-fondo-fuerte text-listo-texto-medio',
  vencido:     'bg-problema-fondo-fuerte text-problema-texto',
}
const ddmm = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/')

/** 15-12 (el dueño): qué perfil de cliente se inactiva. Una línea arriba de la lista de «Inactivos guardados». */
function ResumenInactivos({ lista }: { lista: Empresa[] }) {
  if (!lista.length) return null
  const pagaban = lista.filter(e => (e.pagos_n ?? 0) > 0).length
  const usos = lista.map(diasDeUso)
  const nunca = usos.filter(d => d == null).length
  const unDia = usos.filter(d => d === 0).length
  const semana = usos.filter(d => d != null && d >= 1 && d <= 7).length
  const mas = usos.filter(d => d != null && d > 7).length
  const conMl = lista.filter(e => !!e.cuentas).length
  const fundadores = lista.filter(e => !!e.fundador_perdido).length
  const partes = [
    `${pagaban} pagaban`, `${nunca} nunca entraron`, `${unDia} solo el primer día`, `${semana} de 1 a 7 días`,
    `${mas} más de una semana`, `${conMl} con ML`, fundadores ? `${fundadores} eran Fundador` : null,
  ].filter(Boolean)
  return (
    <p className="border-t border-linea-suave bg-suave px-4 py-2 text-xs text-texto-suave">
      <b className="text-texto">{lista.length} inactivos:</b> {partes.join(' · ')}
      <span className="text-texto-apagado"> · días de uso = del alta (o de la prueba, si vino del Radar) al último día que entró</span>
    </p>
  )
}

/** 15-12 (el dueño): qué era antes de inactivarse, cuánto lo usó y si era Fundador. */
function PerfilInactivo({ e }: { e: Empresa }) {
  const dias = diasDeUso(e)
  const era = (e.pagos_n ?? 0) > 0
    ? `Pagaba desde ${ddmm(e.pago_desde!)} · ${e.pagos_n} pago${e.pagos_n === 1 ? '' : 's'} · $${(e.pagos_total ?? 0).toLocaleString('de-DE', { maximumFractionDigits: 2 })}`
    : 'Prueba, nunca pagó'
  const desde = e.pausa_fecha ?? (e.estado === 'prueba' ? e.prueba_hasta : null)   // prueba vencida: no se pausa, se corta por fecha
  const uso = !e.ultimo_uso ? 'nunca entró' : `último uso ${ddmm(e.ultimo_uso)} · ${dias === 0 ? 'solo el primer día' : `usó ${dias} día${dias === 1 ? '' : 's'}`}`
  return (
    <div className="truncate text-[11px] text-texto-tenue">
      {era} · alta {ddmm(e.creada)} · {uso}{desde ? ` · inactivo desde ${ddmm(desde)}` : ''}
      {e.fundador_perdido && <span className="text-atencion-texto"> · era Fundador</span>}
    </div>
  )
}

/** Estado de la cuenta de la organización (lib/cuenta.ts): pastilla + editor al tocarla. */
/** Límite de borradores de IA por mes: se guarda al salir del campo (vacío = sin límite). Se
 *  rearma (key) cuando cambia el valor guardado. */
function LimiteIA({ valor, onGuardar }: { valor: number | null; onGuardar: (v: number | null) => void }) {
  const [v, setV] = useState(valor == null ? '' : String(valor))
  const guardar = () => {
    const n = v.trim() === '' ? null : Math.max(0, Math.round(Number(v)))
    if (n !== null && !Number.isFinite(n)) { setV(valor == null ? '' : String(valor)); return }
    if (n !== valor) onGuardar(n)
  }
  return (
    <input value={v} onChange={ev => setV(ev.target.value.replace(/[^0-9]/g, ''))} onBlur={guardar}
      onKeyDown={ev => { if (ev.key === 'Enter') (ev.target as HTMLInputElement).blur() }}
      inputMode="numeric" placeholder="sin límite" title="Vacío = sin límite; con número = usa su saldo (la propietaria: tope del mes)"
      className="w-20 border border-linea rounded px-1.5 py-0.5 text-xs text-right num" />
  )
}

function Cuenta({ e, hoy, onGuardada, onError }: {
  e: Empresa; hoy: string; onGuardada: (msg: string) => void; onError: (msg: string) => void
}) {
  const [editando, setEditando] = useState(false)
  const [f, setF] = useState({ estado: e.estado, prueba_hasta: e.prueba_hasta ?? '', fundador: e.fundador })
  const ef = estadoEfectivo(e.estado, e.prueba_hasta, hoy)
  const esperando = ef === 'prueba' && e.prueba_dias != null      // aún no conecta ML (migración 067)
  const dias = e.prueba_hasta && ef === 'prueba' && !esperando
    ? Math.round((Date.parse(`${e.prueba_hasta}T12:00:00Z`) - Date.parse(`${hoy}T12:00:00Z`)) / 86_400_000) : null

  const pastilla = (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={`px-2 py-0.5 rounded-full text-xs whitespace-nowrap ${COLOR_ESTADO[ef]}`}>
        {ETIQUETA_ESTADO[ef]}
        {esperando ? ` · ${e.prueba_dias} días al conectar ML` : ef === 'prueba' && e.prueba_hasta ? ` · hasta ${ddmm(e.prueba_hasta)}` : ''}
        {ef === 'vencido' && e.estado === 'prueba' && e.prueba_hasta ? ` · el ${ddmm(e.prueba_hasta)}` : ''}
      </span>
      {esperando && e.prueba_hasta && <span className="text-[11px] text-texto-tenue whitespace-nowrap"
        title={`Si no conecta su cuenta de MercadoLibre, los días corren igual: vence a más tardar el ${ddmm(e.prueba_hasta)}`}>
        tope {ddmm(e.prueba_hasta)}</span>}
      {e.fundador && <span className="text-xs text-atencion-texto whitespace-nowrap" title="Programa Fundadores: precio especial"><Icono n="estrella" className="mr-0.5 h-3 w-3" />Fundador</span>}
      {dias != null && dias <= 5 && <span className="text-[11px] text-atencion-texto whitespace-nowrap">quedan {dias} día{dias === 1 ? '' : 's'}</span>}
    </span>
  )
  if (e.estado === 'propietario') return pastilla

  const guardar = async () => {
    const r = await fetch(`/api/plataforma/organizaciones/${e.organizacion_id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ estado: f.estado, fundador: f.fundador, prueba_hasta: f.estado === 'prueba' ? (f.prueba_hasta || null) : undefined }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { onError(d.error ?? 'No se pudo guardar'); return }
    setEditando(false)
    onGuardada(`${e.organizacion}: cuenta actualizada. Sus usuarios lo notan en su próximo clic.`)
  }
  const sumar = (n: number) => {
    const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n)
    setF({ ...f, estado: 'prueba', prueba_hasta: d.toISOString().slice(0, 10) })
  }

  if (!editando) {
    return (
      <button onClick={() => { setF({ estado: e.estado, prueba_hasta: e.prueba_hasta ?? '', fundador: e.fundador }); setEditando(true) }}
        title="Cambiar la cuenta" className="text-left hover:opacity-80">{pastilla}</button>
    )
  }
  return (
    <div className="space-y-1.5 min-w-[13rem] text-xs">
      <select className={input} value={f.estado} onChange={ev => setF({ ...f, estado: ev.target.value as EstadoCuenta })}>
        <option value="prueba">En prueba</option>
        <option value="activo">Activo (paga)</option>
        <option value="vencido">Vencido (no entra)</option>
      </select>
      {f.estado === 'prueba' && (
        <div className="space-y-1">
          <input type="date" className={input} value={f.prueba_hasta} onChange={ev => setF({ ...f, prueba_hasta: ev.target.value })} />
          <div className="flex gap-1">
            {[DIAS_PRUEBA.normal, DIAS_PRUEBA.fundador].map(n => (
              <button key={n} type="button" onClick={() => sumar(n)} className="btn-ghost px-1.5 py-0.5 text-[11px]">hoy + {n}</button>
            ))}
          </div>
        </div>
      )}
      <label className="flex items-center gap-1.5 text-texto-suave">
        <input type="checkbox" checked={f.fundador} onChange={ev => setF({ ...f, fundador: ev.target.checked })} /> <Icono n="estrella" className="h-3 w-3 text-atencion-texto-suave" /> Fundador
      </label>
      <div className="flex gap-1.5">
        <button onClick={guardar} className="btn-primary text-xs px-2 py-1">Guardar</button>
        <button onClick={() => setEditando(false)} className="btn-secondary text-xs px-2 py-1">Cancelar</button>
      </div>
    </div>
  )
}

/** Eliminar una empresa: muestra lo que se pierde y pide escribir su nombre (api DELETE, migración 068). */
function EliminarEmpresa({ e, onCancelar, onDesactivar, onEliminada }: {
  e: Empresa; onCancelar: () => void; onDesactivar: () => void; onEliminada: (msg: string) => void
}) {
  const [filas, setFilas] = useState<Record<string, number> | null>(null)
  const [texto, setTexto] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [borrando, setBorrando] = useState(false)

  useEffect(() => {
    fetch(`/api/plataforma/empresas/${e.id}`).then(r => r.json()).then(d => d.error ? setError(d.error) : setFilas(d.filas ?? {}))
      .catch(() => setError('No se pudo revisar la empresa'))
  }, [e.id])

  const NOMBRES: Record<string, string> = {
    sales: 'ventas', products: 'productos', purchase_orders: 'compras', import_orders: 'importaciones',
    inventory_movements: 'movimientos de inventario', ml_conexiones: 'cuentas de MercadoLibre conectadas',
    ml_preguntas: 'preguntas', ml_mensajes: 'mensajes', despacho_lotes: 'despachos', reportador_ordenes: 'órdenes reportadas',
    invoices: 'facturas', finance_movements: 'movimientos de finanzas', ia_uso: 'usos de IA (salen de Interno)',
  }
  const importantes = filas ? Object.entries(NOMBRES).filter(([t]) => filas[t]).map(([t, n]) => `${filas[t].toLocaleString('de-DE')} ${n}`) : []

  const eliminar = async () => {
    setBorrando(true); setError(null)
    const r = await fetch(`/api/plataforma/empresas/${e.id}`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmar: texto }),
    })
    const d = await r.json().catch(() => ({}))
    setBorrando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo eliminar'); return }
    onEliminada(`"${e.nombre}" eliminada con todos sus datos.` +
      (d.usuarios_borrados ? ` Se borraron ${d.usuarios_borrados} usuario(s).` : '') +
      (d.usuarios_desactivados ? ` ${d.usuarios_desactivados} usuario(s) quedaron desactivados (tenían registros globales).` : ''))
  }

  return (
    <section className="bg-tarjeta rounded-xl border-2 border-problema-linea shadow-sm p-4 space-y-3">
      <h2 className="text-sm font-semibold text-problema-texto-medio">Eliminar “{e.nombre}”</h2>
      {error && <div className="bg-problema-fondo border border-problema-linea text-problema-texto px-3 py-2 rounded text-sm">{error}</div>}
      {e.is_active ? (
        <p className="text-sm text-texto-medio">Primero hay que <b>desactivarla</b>: sus usuarios dejan de entrar. Si solo quieres que no entre más, con eso basta y sus datos se conservan.</p>
      ) : !filas ? <p className="text-sm text-texto-apagado">Revisando sus datos…</p> : (
        <>
          <p className="text-sm text-texto-medio">
            Se borra <b>para siempre</b> la empresa con todo lo suyo
            {importantes.length ? <>: {importantes.join(' · ')}</> : ' (no tiene ventas, productos ni cuentas de ML)'}.
            También sus usuarios que no entren a otra empresa. <b>No se puede deshacer.</b>
          </p>
          <label className="text-xs text-texto-suave block">Para confirmar escribe el nombre exacto: <b>{e.nombre}</b>
            <input className={input} value={texto} onChange={ev => setTexto(ev.target.value)} autoComplete="off" />
          </label>
        </>
      )}
      <div className="flex gap-2">
        {e.is_active && (
          <button onClick={onDesactivar} className="px-3 py-1.5 rounded text-sm bg-problema-solido text-sobre-color">Desactivar ahora</button>
        )}
        {!e.is_active && filas && (
          <button onClick={eliminar} disabled={borrando || texto.trim() !== e.nombre}
            className="px-3 py-1.5 rounded text-sm bg-problema-solido text-sobre-color disabled:opacity-40">{borrando ? 'Eliminando…' : 'Eliminar para siempre'}</button>
        )}
        <button onClick={onCancelar} className="btn-secondary text-sm">Cancelar</button>
      </div>
    </section>
  )
}

/** Reactivar una cuenta pausada (20-10): cuántos días le das, en un paso. Vuelve a "en prueba" hasta esa fecha. */
function Reactivar({ e, hoy, onCancelar, onListo, onError }: {
  e: Empresa; hoy: string; onCancelar: () => void; onListo: (msg: string) => void; onError: (msg: string) => void
}) {
  const sumar = (n: number) => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
  const [hasta, setHasta] = useState(sumar(7))
  const [enviando, setEnviando] = useState(false)
  const guardar = async () => {
    setEnviando(true)
    const r = await fetch(`/api/plataforma/organizaciones/${e.organizacion_id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estado: 'prueba', prueba_hasta: hasta }),
    })
    const d = await r.json().catch(() => ({}))
    setEnviando(false)
    if (!r.ok) { onError(d.error ?? 'No se pudo reactivar'); return }
    onListo(`${e.organizacion}: reactivada hasta el ${ddmm(hasta)}. Ya puede entrar.`)
  }
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-velo/30" onClick={onCancelar} />
      <div className="relative w-full max-w-sm space-y-3 rounded-2xl bg-tarjeta p-5 shadow-2xl">
        <h3 className="font-semibold">Reactivar {e.organizacion}</h3>
        <p className="text-sm text-texto-suave">¿Cuántos días le das? Puede entrar desde ya y vuelve a pausarse sola al vencer.</p>
        <div className="flex gap-2">
          {[7, 15, 30].map(n => (
            <button key={n} type="button" onClick={() => setHasta(sumar(n))}
              className={`flex-1 rounded-lg border px-3 py-2 text-sm ${hasta === sumar(n) ? 'border-principal bg-principal text-sobre-principal' : 'border-linea text-texto-medio'}`}>
              {n} días
            </button>
          ))}
        </div>
        <label className="block text-xs text-texto-tenue">O hasta el día
          <input type="date" value={hasta} min={hoy} onChange={ev => setHasta(ev.target.value)} className={input} />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onCancelar} className="btn-secondary text-sm">Cancelar</button>
          <button onClick={guardar} disabled={enviando || !hasta || hasta < hoy} className="btn-primary text-sm disabled:opacity-50">
            {enviando ? 'Reactivando…' : `Reactivar hasta el ${hasta ? ddmm(hasta) : '—'}`}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Historia de la cuenta (mig. 106): creada, conectó ML, pausas y reactivaciones, de la más vieja a la más nueva. */
function Historia({ organizacionId }: { organizacionId: number }) {
  const [d, setD] = useState<{ creada: string; conectada: string | null; eventos: { fecha: string; tipo: string; detalle: string | null; por: string | null }[] } | null>(null)
  useEffect(() => {
    let vivo = true
    fetch(`/api/plataforma/organizaciones/${organizacionId}`).then(r => r.ok ? r.json() : null).then(x => { if (vivo) setD(x) })
    return () => { vivo = false }
  }, [organizacionId])
  if (!d) return <p className="text-xs text-texto-apagado">Cargando…</p>
  const fecha = (f: string) => new Date(f).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Caracas' })
  const MOTIVO: Record<string, string> = { corte_fundadores: 'no conectó MercadoLibre a tiempo (corte)', manual: 'la pausaste tú', plan: 'venció su plan' }
  // 28-11: icono SVG + texto (antes emojis).
  const texto = (t: string, det: string | null): [NombreIcono | null, string] =>
    t === 'pausada' ? ['pausa', `Pausada: ${MOTIVO[det ?? ''] ?? 'terminó su prueba'}`]
    : t === 'reactivada' ? ['play', `Reactivada${det ? ` hasta el ${ddmm(det)}` : ''}`]
    : t === 'activa' ? ['check', `Pasó a pagar${det ? `: ${det.replace(/(\d{4})-(\d{2})-(\d{2})$/, '$3/$2')}` : ''}`]
    : t === 'renovada' ? ['repetir', `Renovó${det ? `: ${det.replace(/(\d{4})-(\d{2})-(\d{2})$/, '$3/$2')}` : ''}`]
    : t === 'fecha' ? ['calendario', `Vencimiento cambiado al ${det ? ddmm(det) : '—'}`]
    : t === 'apagada' ? ['prohibido', `Apagada a mano${det ? ` (${det})` : ''}`]
    : t === 'encendida' ? ['enchufe', `Encendida de nuevo${det ? ` (${det})` : ''}`]
    : t === 'renombrada' ? ['lapiz', `Cambió el nombre${det ? `: ${det}` : ''}`]
    : [null, t]
  const filas: { f: string; i: NombreIcono | null; t: string; por?: string | null }[] = [
    { f: d.creada, i: 'nuevo' as const, t: 'Creada' },
    ...(d.conectada ? [{ f: d.conectada, i: 'enlace' as const, t: 'Conectó MercadoLibre' }] : []),
    ...d.eventos.map(v => { const [i, t] = texto(v.tipo, v.detalle); return { f: v.fecha, i, t, por: v.por } }),
  ].sort((a, b) => a.f.localeCompare(b.f))
  return (
    <ol className="space-y-1 text-xs">
      {filas.map((x, i) => (
        <li key={i} className="flex gap-2">
          <span className="w-20 shrink-0 tabular-nums text-texto-apagado">{fecha(x.f)}</span>
          <span className="text-texto-medio">{x.i && <Icono n={x.i} className="mr-1 h-3 w-3 text-texto-apagado" />}{x.t}{x.por ? <span className="text-texto-apagado"> · {x.por}</span> : null}</span>
        </li>
      ))}
      {!d.conectada && <li className="text-texto-apagado">Todavía no conecta MercadoLibre.</li>}
    </ol>
  )
}

/** "Ver como cliente" (28-10): entrar a la empresa tal como la ve uno de sus usuarios, en solo lectura (lib/auth.ts,
 *  proxy.ts). Cada entrada queda registrada; el registro solo se ve aquí (el cliente no lo ve). */
function VerComoCliente({ empresaId }: { empresaId: number }) {
  const { update } = useSession()
  const [d, setD] = useState<{ usuarios: { id: number; username: string; nombre: string | null; role: string }[]
                               accesos: { inicio_at: string; fin_at: string | null; como_nombre: string | null; quien: string }[] } | null>(null)
  const [entrando, setEntrando] = useState<number | null>(null)
  useEffect(() => {
    let vivo = true
    fetch(`/api/plataforma/soporte?empresa=${empresaId}`).then(r => r.ok ? r.json() : null).then(x => { if (vivo) setD(x) })
    return () => { vivo = false }
  }, [empresaId])
  const entrar = async (usuarioId: number) => {
    setEntrando(usuarioId)
    await update({ soporte: { empresaId, usuarioId } })
    window.location.assign('/')
  }
  if (!d) return <p className="text-xs text-texto-apagado">Cargando…</p>
  const cuando = (f: string) => new Date(f).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Caracas' })
  return (
    <div className="space-y-2">
      <p className="text-xs text-texto-tenue">Entras a su cuenta y ves lo mismo que esa persona, en <b>solo lectura</b> (no se guarda nada). Queda registrado; el cliente no lo ve.</p>
      {d.usuarios.length === 0 ? <p className="text-xs text-texto-apagado">No tiene usuarios activos.</p> : (
        <div className="flex flex-wrap gap-2">
          {d.usuarios.map(u => (
            <button key={u.id} onClick={() => entrar(u.id)} disabled={entrando !== null} className="btn-secondary text-xs disabled:opacity-60"
              title={`Ver el sistema como ${u.username} (${u.role === 'admin' ? 'administrador' : 'empleado'})`}>
              {entrando === u.id ? 'Entrando…' : <><Icono n="ojo" className="mr-1 h-3.5 w-3.5" />{u.nombre ?? u.username}</>}
              <span className="ml-1 text-texto-apagado">{u.role === 'admin' ? 'admin' : 'empleado'}</span>
            </button>
          ))}
        </div>
      )}
      {d.accesos.length > 0 && (
        <details className="text-xs text-texto-tenue">
          <summary className="cursor-pointer select-none">Últimas entradas ({d.accesos.length})</summary>
          <ul className="mt-1 space-y-0.5">
            {d.accesos.map((a, i) => (
              <li key={i}>{cuando(a.inicio_at)}{a.fin_at ? ` – ${cuando(a.fin_at).slice(-5)}` : ''} · {a.quien} como {a.como_nombre ?? '—'}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

/** 13-11 (el dueño): «Dar prueba de 15 días» a una cuenta del Radar (u otra sin plan): los módulos de la prueba gratis,
 *  con o sin Inventario, sin quitarle el Radar; 500 créditos de IA si nunca los recibió. */
function DarPrueba({ e, hoy, onListo, onError }: { e: Empresa; hoy: string; onListo: (m: string) => void; onError: (m: string) => void }) {
  // Prueba vigente (no Solo Radar): el botón la REINICIA (15 días desde hoy); los créditos no se repiten.
  const vigente = e.estado === 'prueba' && !!e.prueba_hasta && e.prueba_hasta >= hoy && !soloRadarModulos(e.modulos)
  const [abierto, setAbierto] = useState(false)
  const [inventario, setInventario] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const dar = async () => {
    setOcupado(true)
    const r = await fetch(`/api/plataforma/organizaciones/${e.organizacion_id}/prueba`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ inventario }),
    })
    const d = await r.json().catch(() => ({}))
    setOcupado(false)
    if (!r.ok) { onError(d.error ?? 'No se pudo dar la prueba'); return }
    setAbierto(false)
    onListo(`${e.organizacion}: prueba de ${DIAS_PRUEBA.normal} días hasta el ${String(d.hasta).split('-').reverse().slice(0, 2).join('/')}${inventario ? ', con Inventario' : ''}. Ya puede entrar al Sistema.`)
  }
  if (!abierto) return vigente ? (
    <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-texto-tenue">
      <span>Vence el {ddmm(e.prueba_hasta!)}</span>
      <button onClick={() => setAbierto(true)} className="btn-secondary text-xs"
        title="Vuelve a empezar la prueba: 15 días desde hoy. Los créditos de IA no se repiten.">
        <Icono n="repetir" /> Reiniciar prueba ({DIAS_PRUEBA.normal} días desde hoy)</button>
    </div>
  ) : (
    <button onClick={() => setAbierto(true)} className="btn-secondary mb-2 text-xs"
      title="Prueba gratis de 15 días con los módulos de Automatizaciones (y si quieres Inventario). Lo que ya tiene (Radar) sigue.">
      <Icono n="regalo" /> Dar prueba de {DIAS_PRUEBA.normal} días</button>
  )
  return (
    <div className="mb-2 space-y-2 rounded-lg border border-marca-linea-media bg-marca-fondo/50 p-3 text-xs text-texto-medio">
      {vigente && <p className="text-texto-tenue">Ya tiene prueba hasta el {ddmm(e.prueba_hasta!)}: se reinicia y vence {DIAS_PRUEBA.normal} días desde hoy.</p>}
      <p><b>Prueba de {DIAS_PRUEBA.normal} días desde hoy</b>: Preguntas, Mensajes, Despachos, Reportador, Stock, Pagos ME y la IA
        (500 créditos si nunca los tuvo). Lo que ya tiene, como el Radar, sigue igual.</p>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={inventario} onChange={ev => setInventario(ev.target.checked)} />
        Con Inventario <span className="text-texto-apagado">(productos, ventas, compras)</span>
      </label>
      {inventario && <p className="text-atencion-texto">{AVISO_INVENTARIO}</p>}
      <div className="flex gap-2">
        <button onClick={dar} disabled={ocupado} className="btn-primary text-xs disabled:opacity-50">{ocupado ? 'Guardando…' : vigente ? 'Reiniciar prueba' : 'Dar prueba'}</button>
        <button onClick={() => setAbierto(false)} disabled={ocupado} className="btn-secondary text-xs">Cancelar</button>
      </div>
    </div>
  )
}
