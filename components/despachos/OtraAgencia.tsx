'use client'
// «Otra agencia» (29-11, el dueño · mig 200): ventas que salen por MRW, Domesa u otra agencia (cobro a destino o
// pagado en origen). En la cabecera de Mensajes:
//   - sin pedido y con la venta disponible → enlace «Otra agencia» (texto, como Ver ME);
//   - con pedido → su estado «MRW · cobro a destino» (clic = corregir, hasta que se imprima).
// La ventana pide la agencia (campo aparte, con sugerencias), los datos de envío tal cual, cobro a destino / pagado en
// origen y el comprobante: una imagen del chat, un archivo o una imagen pegada con Ctrl+V (lo que mandó por WhatsApp),
// o la casilla «Pago ya confirmado» si ya se vio el pago y no hay imagen (entra a Pagos ME ya verificado, a nombre de
// quien lo marcó). En Por confirmar se usa la misma ventana para corregir.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Ventana } from '@/components/ui/Ventana'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { tieneModulo } from '@/lib/modulos'
import { esTextoRetiro } from '@/lib/entregaPersonal'

// 'entrega' (01-12, mig 205, pedido de SHOPIT_VE): ENTREGA PERSONAL ya pagada: pagó antes y pasa a buscarlo.
type Cobro = 'destino' | 'origen' | 'casillero' | 'entrega'
interface Pedido { id: number; agencia: string; cobro: Cobro; datos: string; verificacion: 'pendiente' | 'valido' | 'invalido'; impresa: boolean; comprobante: boolean; confirmadoPor: string | null }
export interface Estado {
  disponible: boolean; motivo: string | null; pedido: Pedido | null; sugerencias: string[]; soloEntrega?: boolean
  /** 02-12 (mig 207): pago de un pedido anterior que se quitó: se vuelve a usar al guardar. */
  pagoAnterior?: { comprobante: boolean; verificado: boolean; quitadoAt: string; quitadoPor: string | null; agencia: string | null } | null
}
export interface AdjuntoChat { archivo: string; nombre: string; tipo: string | null }

// 01-12 (el dueño): «Cobro Destino», «Pagado en Origen» y «Casillero».
const COBRO: Record<Cobro, string> = { destino: 'Cobro Destino', origen: 'Pagado en Origen', casillero: 'Casillero', entrega: 'Pagó antes' }
export const ENTREGA_PERSONAL = 'ENTREGA PERSONAL'
/** Cómo se nombra el pedido en una línea («MRW · Cobro Destino» o «Entrega personal · pagó antes»). */
export const nombrePedido = (p: { agencia: string; cobro: Cobro }) =>
  p.cobro === 'entrega' ? 'Entrega personal · pagó antes' : `${p.agencia} · ${COBRO[p.cobro]}`
const esImagen = (a: AdjuntoChat) => /\.(jpe?g|png|webp|gif)$/i.test(a.archivo) || (a.tipo ?? '').startsWith('image/')
const esComprobante = (a: AdjuntoChat) => esImagen(a) || /\.pdf$/i.test(a.archivo) || (a.tipo ?? '').includes('pdf')

/** ¿Esta persona puede usarlo? (Despachos solo existe en Venezuela). */
export function useOtraAgencia() {
  const { data } = useSession()
  return !!data?.user && data.user.country === 'VE' && tieneModulo(data.user, 'despachos')
}

/** Lo que va en la cabecera de la conversación de Mensajes. `adjuntos`: los que mandó el comprador en el chat. */
export function AgenciaEnCabecera({ pack, adjuntos, onCambio }: { pack: string; adjuntos: AdjuntoChat[]; onCambio?: () => void }) {
  const puede = useOtraAgencia()
  const [estado, setEstado] = useState<Estado | null>(null)
  const [abierta, setAbierta] = useState(false)
  const cargar = useCallback(async () => {
    const r = await fetch(`/api/otra-agencia?pack=${pack}`).catch(() => null)
    setEstado(r?.ok ? await r.json().catch(() => null) : null)
  }, [pack])
  useEffect(() => { if (puede) void cargar() }, [puede, cargar])
  if (!puede || !estado) return null
  const p = estado.pedido
  if (!p && !estado.disponible) return null

  return (
    <>
      {p ? (
        <button type="button" onClick={() => setAbierta(true)}
          title={p.impresa ? 'Etiqueta ya impresa · tocar para corregir (sale una etiqueta nueva y la impresa queda cancelada)' : p.cobro === 'entrega' ? 'Entrega personal ya pagada · tocar para corregir' : 'Despacho por otra agencia · tocar para corregir'}
          className={`inline-flex h-6 shrink-0 items-center gap-1 text-[11px] font-medium enabled:hover:underline underline-offset-2 disabled:cursor-default ${p.cobro === 'entrega' ? 'text-atencion-texto-medio' : 'text-especial-texto'}`}>
          {nombrePedido(p)}
          {p.verificacion === 'pendiente' && <span className="text-atencion-texto">· pago por verificar</span>}
          {p.verificacion === 'valido' && p.confirmadoPor && <span className="text-bien-texto">· ✓ pago confirmado a mano</span>}
          {p.verificacion === 'invalido' && <span className="text-problema-texto">· pago inválido</span>}
        </button>
      ) : null}
      {p && <BotonCambioME pack={pack} impresa={p.impresa} onCambio={() => { void cargar(); onCambio?.() }} />}
      {/* La entrega personal se quita con el «Quitar» del retiro (va al lado). */}
      {p && p.cobro !== 'entrega' && <BotonQuitarAgencia pack={pack} impresa={p.impresa} onCambio={() => { void cargar(); onCambio?.() }} />}
      {!p && (
        <button type="button" onClick={() => setAbierta(true)}
          title="El comprador quiere que se lo envíes por MRW, Domesa u otra agencia (fuera de MercadoEnvíos)"
          className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-texto-suave hover:text-texto-fuerte hover:underline underline-offset-2">
          Otra agencia
        </button>
      )}
      {abierta && <VentanaAgencia pack={pack} estado={estado} adjuntos={adjuntos}
        onCerrar={() => setAbierta(false)} onGuardado={e => { setEstado(e); setAbierta(false); onCambio?.() }} />}
    </>
  )
}

/** «Cambió a MercadoEnvíos» (01-12): el comprador terminó llenando el formulario de MercadoEnvíos. Quita el pedido de
 *  otra agencia (su etiqueta queda cancelada como historial) para que «Traer pagos y guías» traiga el de MercadoEnvíos. */
/** 02-12: con la etiqueta YA IMPRESA el aviso lo dice primero: hay un paquete armado que no se despacha. */
const AVISO_IMPRESA = '⚠ Su etiqueta YA SE IMPRIMIÓ: saca ese paquete, no lo despaches (queda cancelada en Despachos y no entra al manifiesto).\n\n'

export function BotonCambioME({ pack, onCambio, corto = false, impresa = false }: { pack: string; onCambio?: () => void; corto?: boolean; impresa?: boolean }) {
  const confirm = useConfirm()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cambiar = async () => {
    if (!await confirm({
      title: '¿El comprador cambió a MercadoEnvíos?', confirmText: 'Sí, cambió a MercadoEnvíos',
      message: (impresa ? AVISO_IMPRESA : '') + 'Se quita el pedido de otra agencia (el pago y su comprobante quedan guardados en el historial). Su etiqueta queda cancelada en Despachos (solo historial: no sale en manifiestos nuevos ni en Guías de otras agencias); si ya la imprimiste, no despaches ese paquete por la agencia. Toca «Traer pagos y guías»: entra el pedido de MercadoEnvíos con su guía y, al verificarlo, la guía pasa a Despachos como cualquier otra. La venta registrada en Ventas no cambia.',
    })) return
    setOcupado(true); setError(null)
    const r = await fetch(`/api/otra-agencia?pack=${pack}`, { method: 'DELETE' }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    setOcupado(false)
    if (!r?.ok) { setError(d.error ?? 'No se pudo'); return }
    onCambio?.()
  }
  return (
    <>
      <button type="button" onClick={cambiar} disabled={ocupado}
        title="El comprador terminó llenando el formulario de MercadoEnvíos: quitar el pedido de otra agencia"
        className={corto
          ? 'text-xs text-texto-tenue hover:text-texto-fuerte underline underline-offset-2 whitespace-nowrap disabled:opacity-50'
          : 'inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-texto-tenue hover:text-texto-fuerte hover:underline underline-offset-2 disabled:opacity-50'}>
        {ocupado ? 'Cambiando…' : corto ? 'Cambió a ME' : 'Cambió a MercadoEnvíos'}
      </button>
      {error && <span role="alert" className="text-[11px] text-problema-texto">{error}</span>}
    </>
  )
}

/** «Quitar» (01-12, el dueño: «Descartar» en Despachos tiraba el lote pero el pedido seguía en la venta): quita el envío
 *  por fuera y la venta vuelve a ser normal. Su etiqueta queda cancelada en Despachos. No se puede si ya salió. */
export function BotonQuitarAgencia({ pack, onCambio, corto = false, impresa = false }: { pack: string; onCambio?: () => void; corto?: boolean; impresa?: boolean }) {
  const confirm = useConfirm()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const quitar = async () => {
    if (!await confirm({
      title: '¿Quitar el envío por fuera?', confirmText: 'Quitar', danger: true,
      message: (impresa ? AVISO_IMPRESA : '') + 'La venta vuelve a ser normal, sin envío elegido: el pedido sale de Pagos ME / Por confirmar (el pago y su comprobante quedan guardados: si vuelve a ir por fuera se recuperan solos) y su etiqueta queda cancelada en Despachos (no se imprime ni sale en manifiestos).' + (impresa ? '' : ' Si ya la imprimiste, no despaches ese paquete.') + ' La venta registrada en Ventas no cambia. Después puedes elegir otra agencia o retiro personal en «Envío por fuera».',
    })) return
    setOcupado(true); setError(null)
    const r = await fetch(`/api/otra-agencia?pack=${pack}&quitar=1`, { method: 'DELETE' }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    setOcupado(false)
    if (!r?.ok) { setError(d.error ?? 'No se pudo'); return }
    onCambio?.()
  }
  return (
    <>
      <button type="button" onClick={quitar} disabled={ocupado}
        title="Quitar el envío por fuera: la venta vuelve a ser normal"
        className={corto
          ? 'text-xs text-texto-tenue hover:text-problema-texto underline underline-offset-2 whitespace-nowrap disabled:opacity-50'
          : 'inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-texto-tenue hover:text-problema-texto hover:underline underline-offset-2 disabled:opacity-50'}>
        {ocupado ? 'Quitando…' : 'Quitar'}
      </button>
      {error && <span role="alert" className="text-[11px] text-problema-texto">{error}</span>}
    </>
  )
}

/** 29-11 (el dueño): Por confirmar (Ventas y Pagos ME) — crear el pedido de otra agencia sin pasar por Mensajes, para
 *  quien trabaja desde ahí (el comprobante llega por WhatsApp: se sube o se pega con Ctrl+V). Trae el estado al tocar. */
export function BotonNuevaAgencia({ pack, onCambio }: { pack: string; onCambio?: () => void }) {
  const puede = useOtraAgencia()
  const [estado, setEstado] = useState<Estado | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!puede) return null
  const abrir = async () => {
    setCargando(true); setError(null)
    const r = await fetch(`/api/otra-agencia?pack=${pack}`).catch(() => null)
    const b = r?.ok ? await r.json().catch(() => null) as Estado | null : null
    setCargando(false)
    if (!b) return setError('No se pudo abrir')
    if (!b.disponible) return setError(b.motivo ?? 'No se puede en esta venta')
    setEstado(b)
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 text-[11px]">
      <button type="button" onClick={abrir} disabled={cargando}
        title="El comprador quiere que se lo envíes por MRW, Domesa u otra agencia (fuera de MercadoEnvíos)"
        className="font-medium text-texto-suave underline-offset-2 hover:text-especial-texto-medio hover:underline">
        {cargando ? 'Abriendo…' : 'Otra agencia'}
      </button>
      {error && <span className="text-problema-texto">{error}</span>}
      {estado && <VentanaAgencia pack={pack} estado={estado} onCerrar={() => setEstado(null)}
        onGuardado={() => { setEstado(null); onCambio?.() }} />}
    </span>
  )
}

/** Por confirmar: «Corregir» un pedido de otra agencia (trae el estado al tocar). */
export function BotonCorregirAgencia({ pack, onCambio }: { pack: string; onCambio?: () => void }) {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abrir = async () => {
    setCargando(true); setError(null)
    const r = await fetch(`/api/otra-agencia?pack=${pack}`).catch(() => null)
    const b = r?.ok ? await r.json().catch(() => null) as Estado | null : null
    setCargando(false)
    if (!b?.pedido) return setError('No se pudo abrir')
    if (!b.disponible) return setError(b.motivo ?? 'Ya no se puede corregir')
    setEstado(b)
  }
  return (
    <>
      <button type="button" onClick={abrir} disabled={cargando} className="font-medium underline underline-offset-2 hover:text-especial-texto-intenso">
        {cargando ? 'Abriendo…' : 'Corregir'}
      </button>
      {error && <span className="text-problema-texto">{error}</span>}
      {estado && <VentanaAgencia pack={pack} estado={estado} onCerrar={() => setEstado(null)}
        onGuardado={() => { setEstado(null); onCambio?.() }} />}
    </>
  )
}

// Borrador (29-11, pedido de SHOPIT_VE): el comprador manda sus datos por partes y hay que cerrar la ventana para ver el
// chat. Lo escrito queda en este navegador por venta (localStorage, 7 días) y se borra al guardar. El archivo subido o
// pegado queda en memoria mientras no se recargue la página (no se puede guardar en el navegador).
const BORRADOR = 'otra-agencia-borrador:'
const BORRADOR_DIAS = 7
interface Borrador { agencia: string; datos: string; cobro: Cobro; adjunto: string | null; confirmado: boolean; at: number }
const archivosBorrador = new Map<string, File>()
function leerBorrador(pack: string): Borrador | null {
  try {
    const limite = Date.now() - BORRADOR_DIAS * 86_400_000
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (!k?.startsWith(BORRADOR)) continue
      const at = Number((JSON.parse(localStorage.getItem(k) ?? '{}') as Partial<Borrador>).at) || 0
      if (at < limite) localStorage.removeItem(k)
    }
    const b = JSON.parse(localStorage.getItem(BORRADOR + pack) ?? 'null') as Borrador | null
    return b && typeof b.datos === 'string' ? b : null
  } catch { return null }
}
function borrarBorrador(pack: string) {
  archivosBorrador.delete(pack)
  try { localStorage.removeItem(BORRADOR + pack) } catch { /* sin almacenamiento: nada que borrar */ }
}

/** Ventana de crear / corregir. Se usa también desde Por confirmar (sin adjuntos del chat: solo subir archivo). */
export function VentanaAgencia({ pack, estado, adjuntos = [], onCerrar, onGuardado, entregaInicial = false, retiro }: {
  pack: string; estado: Estado; adjuntos?: AdjuntoChat[]; onCerrar: () => void; onGuardado: (e: Estado) => void
  /** Abrir directo en «Retiro personal · Ya pagó» (cabecera: estaba marcada «paga al retirar» y al final pagó antes). */
  entregaInicial?: boolean
  /** Desde «Envío por fuera» (01-12, una sola pantalla): «Retiro personal» es una opción más junto a las agencias y
   *  los botones de cobro pasan a «Paga al retirar» / «Ya pagó». `marcar` = paga al retirar (mig 203). */
  retiro?: { puede: boolean; motivo: string | null; marcar: () => Promise<unknown> }
}) {
  const p = estado.pedido
  const ant = p ? null : estado.pagoAnterior ?? null
  const confirm = useConfirm()
  const { data: ses } = useSession()
  const conPagosME = tieneModulo(ses?.user, 'pagos_me')
  const [borrador] = useState(() => leerBorrador(pack))
  const [recuperado, setRecuperado] = useState(!!borrador)
  const desdeEnvio = !!retiro
  // 01-12 (el dueño): el formulario se va abriendo. 1) ¿Por dónde sale? (una agencia o «Retiro personal»);
  // 2a) agencia → Envío (Cobro Destino / Pagado en Origen / Casillero) + datos de envío + comprobante (obligatorios);
  // 2b) retiro → ¿Cuándo paga?: «Paga al retirar» (solo marca) o «Ya pagó» (observaciones y comprobante OPCIONALES).
  const iniRetiro = entregaInicial || !!estado.soloEntrega || p?.cobro === 'entrega' || borrador?.cobro === 'entrega'
  const [via, setVia] = useState<'agencia' | 'retiro' | null>(
    iniRetiro ? 'retiro' : p || borrador?.agencia || !desdeEnvio ? 'agencia' : null)
  const [cuando, setCuando] = useState<'retirar' | 'pagado' | null>(iniRetiro ? 'pagado' : null)
  const [agencia, setAgencia] = useState(borrador?.agencia ?? (p && p.cobro !== 'entrega' ? p.agencia : ''))
  const [datos, setDatos] = useState(borrador?.datos ?? p?.datos ?? '')
  const [cobro, setCobro] = useState<Exclude<Cobro, 'entrega'>>(() => {
    const c = borrador?.cobro ?? p?.cobro
    return c && c !== 'entrega' ? c : 'destino'
  })
  const esRetiro = via === 'retiro'
  // Entrega personal ya pagada (mig 205): sin agencia ni tipo de envío; la etiqueta dice ENTREGA PERSONAL.
  const entrega = esRetiro && cuando === 'pagado'
  // «Retiro personal · Paga al retirar»: no pide datos ni comprobante; solo marca el retiro.
  const alRetirar = esRetiro && cuando === 'retirar'
  const cobroFinal: Cobro = entrega ? 'entrega' : cobro
  // Volver a «otra agencia» se puede salvo que la venta esté marcada como retiro personal (paga al retirar).
  const puedeAgencia = !estado.soloEntrega
  // «Paga al retirar» solo desde «Envío por fuera»; «Ya pagó» también al corregir un pedido de agencia (02-12: conserva
  // el comprobante y lo verificado).
  const puedeAlRetirar = !!retiro?.puede
  const puedeRetiro = puedeAlRetirar || (!!p && p.cobro !== 'entrega')
  const agenciaRef = useRef<HTMLInputElement>(null)
  // Atajos: las agencias que usa la empresa (las 6 primeras); la × las oculta para toda la empresa.
  const [ocultas, setOcultas] = useState<Set<string>>(new Set())
  // Si se ocultan todas en esta ventana, quedan las que vinieron (nunca solo «Retiro personal»).
  const visibles = estado.sugerencias.filter(a => a !== ENTREGA_PERSONAL && !ocultas.has(a))
  const atajos = (visibles.length ? visibles : estado.sugerencias.filter(a => a !== ENTREGA_PERSONAL)).slice(0, 6)
  // Con un chip marcado se esconde el campo de escribir (01-12, el dueño: se prestaba a confusión); al desmarcarlo vuelve.
  // `escrita` evita que desaparezca mientras se tipea un nombre igual a un chip.
  const [escrita, setEscrita] = useState(false)
  const elegirAgencia = (a: string) => { setAgencia(a); setEscrita(false); setVia('agencia'); setCuando(null); setError(null) }
  const elegirRetiro = () => { setAgencia(''); setEscrita(false); setVia('retiro'); setCuando(estado.soloEntrega ? 'pagado' : null); setError(null) }
  const conChip = esRetiro || (via === 'agencia' && !escrita && atajos.includes(agencia.trim().toUpperCase()))
  const escribirAgencia = (v: string) => {
    // «RETIRO PERSONAL», «ENTREGA»… escrito como agencia: es un retiro personal (no se crea una agencia falsa).
    if (esTextoRetiro(v) && (desdeEnvio || puedeRetiro)) { elegirRetiro(); return }
    setAgencia(v); setEscrita(true); setError(null)
    if (v.trim()) { setVia('agencia'); setCuando(null) }
  }
  const ocultar = (a: string) => {
    setOcultas(o => new Set(o).add(a))
    if (agencia.trim().toUpperCase() === a) setAgencia('')
    void fetch('/api/otra-agencia', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ocultar: a }) }).catch(() => {})
  }
  const [adjunto, setAdjunto] = useState<string | null>(borrador?.adjunto ?? null)
  const [archivo, setArchivo] = useState<File | null>(() => archivosBorrador.get(pack) ?? null)
  const [confirmado, setConfirmado] = useState(borrador?.confirmado ?? false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const delChat = adjuntos.filter(esComprobante)
  const yaVerificado = p?.verificacion === 'valido' || (!p && !!ant?.verificado && !archivo && !adjunto)
  // Con agencia el comprobante es obligatorio (o «Pago ya confirmado»); en «Ya pagó» es opcional.
  const faltaComprobante = !entrega && conPagosME && !p && !ant && !archivo && !adjunto && !confirmado
  const listo = via === 'agencia' || (esRetiro && !!cuando)

  // Guarda el borrador con cada cambio (solo si difiere de lo que ya estaba guardado en el pedido).
  useEffect(() => {
    const igual = agencia === (p && p.cobro !== 'entrega' ? p.agencia : '') && datos === (p?.datos ?? '')
      && cobroFinal === (p?.cobro ?? 'destino') && !adjunto && !confirmado && !archivo
    if (archivo) archivosBorrador.set(pack, archivo); else archivosBorrador.delete(pack)
    try {
      if (igual) localStorage.removeItem(BORRADOR + pack)
      else localStorage.setItem(BORRADOR + pack, JSON.stringify({ agencia, datos, cobro: cobroFinal, adjunto, confirmado, at: Date.now() } satisfies Borrador))
    } catch { /* sin almacenamiento (privado): la ventana sigue funcionando sin borrador */ }
  }, [pack, p, agencia, datos, cobroFinal, adjunto, confirmado, archivo])

  const empezarDeNuevo = () => {
    borrarBorrador(pack)
    const r = entregaInicial || !!estado.soloEntrega || p?.cobro === 'entrega'
    setVia(r ? 'retiro' : p || !desdeEnvio ? 'agencia' : null); setCuando(r ? 'pagado' : null)
    setAgencia(p && p.cobro !== 'entrega' ? p.agencia : ''); setDatos(p?.datos ?? '')
    setCobro(p && p.cobro !== 'entrega' ? p.cobro : 'destino')
    setAdjunto(null); setArchivo(null); setConfirmado(false); setRecuperado(false); setError(null)
  }

  const tomarArchivo = useCallback((f: File | null) => {
    setError(null)
    if (f && f.size > 5 * 1024 * 1024) return setError('El comprobante pesa más de 5 MB')
    if (f && !/^image\/(jpeg|png|webp)$|pdf$/.test(f.type)) return setError('El comprobante debe ser una imagen (JPG, PNG, WEBP) o un PDF')
    setArchivo(f)
    if (f) setAdjunto(null)
  }, [])

  // Ctrl+V con una imagen copiada (captura del pago): se toma como comprobante. Pegar texto en los campos sigue igual.
  useEffect(() => {
    const alPegar = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find(x => x.type.startsWith('image/') || x.type.includes('pdf'))
      if (!f) return
      e.preventDefault()
      const ext = f.type.includes('pdf') ? 'pdf' : f.type === 'image/jpeg' ? 'jpg' : f.type.split('/')[1]
      tomarArchivo(new File([f], f.name && f.name !== 'image.png' ? f.name : `pegado.${ext}`, { type: f.type }))
    }
    document.addEventListener('paste', alPegar)
    return () => document.removeEventListener('paste', alPegar)
  }, [tomarArchivo])

  // Miniatura del archivo subido o pegado.
  const vista = useMemo(() => archivo?.type.startsWith('image/') ? URL.createObjectURL(archivo) : null, [archivo])
  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista) }, [vista])

  const guardar = async () => {
    setError(null)
    if (alRetirar) {
      if (!retiro) return
      setGuardando(true)
      try { await retiro.marcar() } catch (e) { setGuardando(false); return setError(e instanceof Error ? e.message : 'No se pudo') }
      setGuardando(false)
      borrarBorrador(pack)
      return onGuardado(estado)
    }
    if (!via) return setError('Elige por dónde sale: una agencia o «Retiro personal»')
    if (esRetiro && !cuando) return setError('Elige cuándo paga')
    if (!entrega && !agencia.trim()) return setError('Elige o escribe la agencia (o «Retiro personal»)')
    if (!entrega && !datos.trim()) return setError('Pega los datos de envío del comprador')
    if (faltaComprobante) return setError('Falta el comprobante de pago: elige uno del chat, súbelo o pégalo con Ctrl+V. O marca «Pago ya confirmado».')
    // 02-12: corregir con la etiqueta ya impresa = etiqueta nueva; la impresa queda cancelada (ese paquete no sale así).
    if (p?.impresa && !await confirm({
      title: '¿Corregir un envío ya impreso?', confirmText: 'Sí, sacar etiqueta nueva',
      message: AVISO_IMPRESA + 'Sale una etiqueta nueva con los datos corregidos: entra al lote pendiente de Despachos para imprimirla con las próximas. El pago y el comprobante se conservan.',
    })) return
    setGuardando(true)
    const f = new FormData()
    f.set('pack', pack); f.set('agencia', entrega ? ENTREGA_PERSONAL : agencia); f.set('cobro', cobroFinal); f.set('datos', datos)
    if (archivo) f.set('archivo', archivo)
    else if (adjunto) f.set('adjunto', adjunto)
    if (confirmado && !yaVerificado) f.set('pago_confirmado', '1')
    const r = await fetch('/api/otra-agencia', { method: 'POST', body: f }).catch(() => null)
    const b = await r?.json().catch(() => null)
    setGuardando(false)
    if (!r?.ok) return setError(b?.error ?? 'No se pudo guardar. Prueba de nuevo.')
    borrarBorrador(pack)
    onGuardado(b as Estado)
  }

  return (
    <Ventana titulo={p ? (entrega ? 'Corregir retiro personal (ya pagó)' : 'Corregir envío por otra agencia') : desdeEnvio ? 'Envío por fuera' : entrega ? 'Retiro personal · ya pagó' : 'Despachar por otra agencia'} onCerrar={onCerrar}>
      {!p && (
        <p className="text-sm text-texto-suave">
          {desdeEnvio ? 'No sale por MercadoEnvíos.' : esRetiro ? 'El comprador ya pagó y pasa a buscarlo.' : 'Para cuando el comprador pide MRW, Domesa u otra agencia fuera de MercadoEnvíos.'}
          {' '}Se dejan de mandar los recordatorios de pago.
        </p>
      )}
      {recuperado && (
        <p className="rounded-lg border border-especial-linea bg-especial-fondo px-3 py-2 text-xs text-especial-texto-fuerte">
          Borrador recuperado: sigue donde lo dejaste.{' '}
          <button type="button" onClick={empezarDeNuevo} className="font-medium underline hover:text-especial-texto">Empezar de nuevo</button>
        </p>
      )}
      {!recuperado && !p && listo && (
        <p className="text-xs text-texto-tenue">Puedes cerrar para mirar el chat: lo que escribas queda guardado hasta que toques Guardar.</p>
      )}

      {/* 1) ¿Por dónde sale? Las agencias que usa la empresa (× = ocultarla), escribir otra o «Retiro personal». */}
      {(puedeAgencia || desdeEnvio || entrega) && (
        <div className="text-sm">
          <span className="font-medium text-texto">¿Por dónde sale?</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {puedeAgencia && atajos.map(a => {
              const activa = via === 'agencia' && agencia.trim().toUpperCase() === a
              return (
                <span key={a} className={`inline-flex items-center rounded-full border ${activa ? 'border-principal bg-principal text-sobre-principal' : 'border-linea-control text-texto-medio hover:border-linea-intensa'}`}>
                  <button type="button" onClick={() => activa ? (setAgencia(''), setVia(null), setError(null)) : elegirAgencia(a)} aria-pressed={activa} className="py-1.5 pl-3 pr-1 text-xs font-medium sm:py-1">{a}</button>
                  <button type="button" onClick={() => ocultar(a)} aria-label={`Quitar ${a} de los atajos`}
                    title="Quitar de los atajos (vuelve sola si la escribes otra vez)"
                    className={`mr-0.5 flex h-6 w-6 items-center justify-center rounded-full text-sm leading-none ${activa ? 'text-sobre-principal/60 hover:text-sobre-principal' : 'text-texto-apagado hover:bg-relleno hover:text-texto-medio'}`}>×</button>
                </span>
              )
            })}
            {(desdeEnvio || entrega || puedeRetiro) && (
              <button type="button" aria-pressed={esRetiro} disabled={!esRetiro && !puedeRetiro} onClick={() => {
                  if (!esRetiro) elegirRetiro()
                  // Tocarlo otra vez lo quita y vuelve a «¿Por dónde sale?» (salvo que la venta ya sea solo retiro).
                  else if (puedeAgencia) { setVia(null); setCuando(null); setError(null) }
                }}
                title={!esRetiro && !puedeRetiro ? retiro?.motivo ?? 'No se puede en esta venta' : 'Pasa a buscarlo'}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium sm:py-1 disabled:cursor-not-allowed disabled:opacity-50 ${esRetiro ? 'border-principal bg-principal text-sobre-principal' : 'border-linea-control text-texto-medio enabled:hover:border-linea-intensa'}`}>
                Retiro personal
              </button>
            )}
          </div>
          {puedeAgencia && !conChip && (
            <>
              <input id={`agencia-${pack}`} ref={agenciaRef} list={`agencias-${pack}`} value={agencia} onChange={e => escribirAgencia(e.target.value)} maxLength={40}
                aria-label="Otra agencia" placeholder="Otra agencia: escríbela (ej. MRW)"
                className={`mt-2 w-full rounded-lg border px-3 py-2 text-base uppercase placeholder:normal-case focus:border-linea-intensa focus:outline-none sm:text-sm ${via === 'agencia' && agencia.trim() && !atajos.includes(agencia.trim().toUpperCase()) ? 'border-principal' : 'border-linea-control'}`} />
              <datalist id={`agencias-${pack}`}>{estado.sugerencias.filter(a => a !== ENTREGA_PERSONAL).map(a => <option key={a} value={a} />)}</datalist>
            </>
          )}
          {!esRetiro && !puedeRetiro && desdeEnvio && retiro?.motivo && (
            <p className="mt-1 text-xs text-texto-tenue">Retiro personal no disponible: {retiro.motivo}</p>
          )}
        </div>
      )}

      {/* 2a) Agencia: tipo de envío. 2b) Retiro personal: cuándo paga. */}
      {via === 'agencia' && (
        <div className="text-sm">
          <span className="font-medium text-texto">Envío</span>
          <div className="mt-1.5 grid grid-cols-3 gap-2">
            {(['destino', 'origen', 'casillero'] as const).map(c => (
              <button key={c} type="button" onClick={() => setCobro(c)} aria-pressed={cobro === c}
                className={`rounded-lg border px-2 py-2 text-xs font-medium sm:px-3 sm:text-sm ${cobro === c ? 'border-principal bg-principal text-sobre-principal' : 'border-linea-control text-texto-medio hover:border-linea-intensa'}`}>
                {COBRO[c]}
              </button>
            ))}
          </div>
        </div>
      )}
      {esRetiro && (
        <div className="text-sm">
          <span className="font-medium text-texto">¿Cuándo paga?</span>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <button type="button" disabled={!puedeAlRetirar && !alRetirar} aria-pressed={alRetirar} onClick={() => { setCuando('retirar'); setError(null) }}
              title={!puedeAlRetirar && !alRetirar ? 'Aquí no se puede cambiar a «paga al retirar»' : undefined}
              className={`rounded-lg border px-2 py-2 text-xs font-medium sm:px-3 sm:text-sm disabled:cursor-not-allowed disabled:opacity-50 ${alRetirar ? 'border-principal bg-principal text-sobre-principal' : 'border-linea-control text-texto-medio enabled:hover:border-linea-intensa'}`}>
              Paga al retirar
            </button>
            <button type="button" aria-pressed={entrega} onClick={() => { setCuando('pagado'); setError(null) }}
              className={`rounded-lg border px-2 py-2 text-xs font-medium sm:px-3 sm:text-sm ${entrega ? 'border-principal bg-principal text-sobre-principal' : 'border-linea-control text-texto-medio hover:border-linea-intensa'}`}>
              Ya pagó
            </button>
          </div>
          {alRetirar && (
            <p className="mt-1.5 text-xs text-texto-suave">La unidad queda apartada. Su etiqueta sale en Despachos → Retiros; cuando venga y pague: «Entregado», si no viene: «No retiró».</p>
          )}
          {entrega && (
            <p className="mt-1.5 text-xs text-texto-suave">
              {conPagosME ? 'El pago pasa a Pagos ME para verificarlo y s' : 'S'}u etiqueta «ENTREGA PERSONAL» (con el nombre del comprador, sin fecha) entra al lote de Despachos para imprimirla con las demás. Cuando venga: «Entregado» en Despachos → Retiros.
            </p>
          )}
        </div>
      )}

      {(via === 'agencia' || entrega) && <>
      <label className="block text-sm">
        <span className="font-medium text-texto">{entrega ? 'Observaciones' : 'Datos de envío'}</span>
        <span className="ml-1 text-texto-tenue">{entrega
          ? '(opcional: lo que quieras que salga en la etiqueta; el nombre del comprador ya va)'
          : '(pégalos tal cual del chat: nombre, cédula, teléfono, oficina o dirección…)'}</span>
        <textarea value={datos} onChange={e => setDatos(e.target.value)} rows={entrega ? 3 : 5} maxLength={600}
          className="mt-1 w-full rounded-lg border border-linea-control px-3 py-2 text-base sm:text-sm focus:border-linea-intensa focus:outline-none font-mono" />
        <span className="block text-right text-xs text-texto-apagado">{datos.length}/600</span>
      </label>

      <div className="text-sm">
        <span className="font-medium text-texto">Comprobante de pago</span>
        {entrega && !p?.comprobante && <span className="ml-1 text-texto-tenue">(opcional)</span>}
        {p?.comprobante && !adjunto && !archivo && <span className="ml-1 text-texto-tenue">(ya tiene uno; elige otro solo si quieres cambiarlo)</span>}
        {ant && !adjunto && !archivo && (
          <span className="mt-1 block rounded-lg border border-bien-linea bg-bien-fondo px-3 py-2 text-xs text-bien-texto-fuerte">
            Se usa el pago del pedido anterior{ant.agencia ? ` (${ant.agencia === ENTREGA_PERSONAL ? 'entrega personal' : ant.agencia})` : ''}, quitado
            el {new Date(ant.quitadoAt).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit' })}{ant.quitadoPor ? ` por ${ant.quitadoPor}` : ''}:
            {ant.verificado ? ' ✓ ya verificado' : ' por verificar'}{ant.comprobante ? ', con su comprobante' : ''}. Elige otro solo si quieres cambiarlo.
          </span>
        )}
        {/* Todo en una fila: las del chat, el archivo subido o pegado y el cuadro para subir. */}
        <div className="mt-1.5 flex flex-wrap gap-2">
          {delChat.map(a => {
            const url = `/api/mensajes/${pack}/adjunto?f=${encodeURIComponent(a.archivo)}`
            const elegido = adjunto === a.archivo && !archivo
            return (
              <button key={a.archivo} type="button" onClick={() => { setAdjunto(elegido ? null : a.archivo); setArchivo(null); setError(null) }}
                title={a.nombre} aria-pressed={elegido}
                className={`relative h-16 w-16 overflow-hidden rounded-md border-2 bg-suave ${elegido ? 'border-especial-solido' : 'border-linea hover:border-linea-fuerte'}`}>
                {esImagen(a)
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={url} alt="" className="h-full w-full object-cover" />
                  : <span className="flex h-full items-center justify-center text-xs text-texto-tenue">PDF</span>}
                {elegido && <span className="absolute right-0.5 top-0.5 rounded-full bg-especial-solido px-1 text-[10px] font-bold text-sobre-color">✓</span>}
              </button>
            )
          })}
          {adjunto && !archivo && !delChat.some(a => a.archivo === adjunto) && (
            // Elegida en Mensajes y recuperada del borrador en otra pantalla (Por confirmar / Pagos ME, sin el chat).
            <div className="relative flex h-16 w-16 items-center justify-center rounded-md border-2 border-especial-solido bg-especial-fondo text-center text-[10px] leading-tight text-especial-texto-fuerte">
              Del chat ✓
              <button type="button" onClick={() => setAdjunto(null)} aria-label="Quitar el comprobante"
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-principal/80 text-[11px] font-bold text-sobre-principal hover:bg-principal">✕</button>
            </div>
          )}
          {archivo && (
            <div className="relative h-16 w-16 overflow-hidden rounded-md border-2 border-especial-solido bg-suave" title={archivo.name}>
              {vista
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={vista} alt="" className="h-full w-full object-cover" />
                : <span className="flex h-full items-center justify-center text-xs text-texto-tenue">PDF</span>}
              <button type="button" onClick={() => setArchivo(null)} aria-label="Quitar el comprobante"
                className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-principal/80 text-[11px] font-bold text-sobre-principal hover:bg-principal">✕</button>
            </div>
          )}
          <button type="button" onClick={() => inputRef.current?.click()}
            className="flex h-16 w-16 flex-col items-center justify-center rounded-md border-2 border-dashed border-linea-control text-[11px] leading-tight text-texto-suave hover:border-linea-intensa hover:text-texto-fuerte">
            <span className="text-lg leading-none">+</span>
            {archivo ? 'Cambiar' : 'Subir'}
          </button>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden"
            onChange={e => { tomarArchivo(e.target.files?.[0] ?? null); e.target.value = '' }} />
        </div>
        <p className="mt-1 text-xs text-texto-tenue">
          {delChat.length ? 'Toca una del chat o súbela' : 'Súbela'}<span className="hidden sm:inline"> (o pégala con Ctrl+V)</span>: imagen o PDF, hasta 5 MB.
        </p>
        {conPagosME && (yaVerificado ? (
          <p className="mt-2 text-xs text-bien-texto">
            ✓ Pago ya verificado{p?.confirmadoPor ? ` (confirmado a mano por ${p.confirmadoPor})` : ''}.
          </p>
        ) : (
          <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-lg border border-linea px-3 py-2 hover:border-linea-fuerte">
            <input type="checkbox" checked={confirmado} onChange={e => { setConfirmado(e.target.checked); setError(null) }}
              className="mt-0.5 h-4 w-4 shrink-0 accent-especial-solido-fuerte" />
            <span>
              <span className="font-medium text-texto">Pago ya confirmado</span>
              <span className="block text-xs text-texto-tenue">Ya lo viste en el banco: pasa a Pagos ME ya verificado, a tu nombre{archivo || adjunto ? '' : ', sin comprobante'}.</span>
            </span>
          </label>
        ))}
      </div>

      </>}

      {error && <p role="alert" className="text-sm text-problema-texto">{error}</p>}
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCerrar} className="btn-secondary text-sm">Cancelar</button>
        <button type="button" onClick={guardar} disabled={guardando || !listo} className="btn-primary text-sm disabled:opacity-50">
          {guardando ? 'Guardando…' : alRetirar ? 'Marcar retiro personal' : p ? 'Guardar cambios' : conPagosME && !confirmado ? 'Guardar y pasar a Pagos ME' : 'Guardar y pasar a Despachos'}
        </button>
      </div>
    </Ventana>
  )
}
