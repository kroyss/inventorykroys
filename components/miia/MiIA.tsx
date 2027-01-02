'use client'
import { useEffect, useRef, useState } from 'react'
import { usePrimera } from '@/lib/primera'
import type { MiIA as Config, Agencia, MotivoCambio } from '@/lib/miIA'
import { MOTIVOS_CAMBIO, motivosCambio, TEMAS_MI_IA, temasFaltanMensajes } from '@/lib/miIA'
import { ZONA_MAX } from '@/lib/miIAEsquema'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { useFrenos, FrenosCompartidos, EscapePreguntas, EscapeMensajes, type FrenosEstado } from '@/components/preguntas/FrenosIA'
import { ResponderTodo } from '@/components/ia/ResponderTodo'
import { useVistoNuevo } from '@/components/ui/Nuevo'

// Mi IA (06-11, lib/miIA.ts): cuestionario paso a paso (una pantalla por tema) + página con una tarjeta por tema.
// La misma en Preguntas → Configuración, en Mensajes y en el menú de usuario (/mi-ia). Guarda en cada "Siguiente".

type Paso = { id: string; titulo: string; tema: string; lleno: (c: Config) => boolean }
// Cuándo cuenta cada tema como completo: lib/miIA.ts (TEMAS_MI_IA), la misma regla que frena el encendido en el servidor.
const LLENO = (id: string) => TEMAS_MI_IA.find(t => t.id === id)!.lleno
const PASOS: Paso[] = [
  { id: 'tono', tema: 'Tono', titulo: '¿Cómo le hablas al comprador?', lleno: LLENO('tono') },
  { id: 'oferta', tema: 'Oferta fija', titulo: '¿Hay algo que siempre quieras mencionar?', lleno: LLENO('oferta') },
  { id: 'pago', tema: 'Pago', titulo: '¿Cómo te pagan?', lleno: LLENO('pago') },
  { id: 'envio', tema: 'Envío', titulo: '¿Por dónde envías?', lleno: LLENO('envio') },
  { id: 'despacho', tema: 'Despacho', titulo: '¿Cuándo despachas?', lleno: LLENO('despacho') },
  { id: 'ubicacion', tema: 'Ubicación y retiro', titulo: '¿Dónde estás y se puede retirar?', lleno: LLENO('ubicacion') },
  { id: 'factura', tema: 'Factura y garantía', titulo: 'Factura y garantía', lleno: LLENO('factura') },
  { id: 'cambios', tema: 'Cambios y devoluciones', titulo: '¿Aceptas cambios o devoluciones?', lleno: LLENO('cambios') },
  { id: 'negocio', tema: 'Al mayor, rebajas y apartados', titulo: 'Al mayor, rebajas y apartados', lleno: LLENO('negocio') },
  { id: 'atencion', tema: 'Horario de atención', titulo: '¿En qué horario atienden?', lleno: LLENO('atencion') },
  { id: 'desconocido', tema: 'Si no sabe algo', titulo: 'Si la IA no sabe un dato técnico, ¿qué hace?', lleno: LLENO('desconocido') },
  { id: 'persona', tema: 'Siempre una persona', titulo: '¿Qué temas responde siempre una persona?', lleno: LLENO('persona') },
  { id: 'extras', tema: 'Información extra', titulo: 'Información extra (opcional)', lleno: LLENO('extras') },
  { id: 'postventa', tema: 'Después de la compra', titulo: 'Después de la compra (Mensajes)', lleno: LLENO('postventa') },
]

/** Lo guardado en una línea (la tarjeta lo muestra para verificar sin entrar). */
const lista = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`
const corto = (s: string, n = 60) => s.length > n ? s.slice(0, n - 1) + '…' : s
function resumen(id: string, c: Config): string {
  switch (id) {
    case 'tono': return [c.tono?.saludo && `«${c.tono.saludo}»`, c.tono?.despedida && `«${c.tono.despedida}»`, c.tono?.trato === 'usted' ? 'de usted' : c.tono?.trato === 'tu' ? 'tuteo' : '', c.tono?.persona === 'yo' ? 'como «yo»' : ''].filter(Boolean).join(' · ')
    case 'oferta': return c.oferta?.texto?.trim() ? corto(c.oferta.texto.trim()) : c.oferta ? 'No tengo oferta fija' : ''
    case 'pago': return [c.pago?.tasa, c.pago?.medios?.length ? corto(lista(c.pago.medios), 70) : '', c.pago?.divisas ? `${c.pago.divisas.pct}% menos en divisas` : ''].filter(Boolean).join(' · ')
    case 'envio': {
      const ags = c.envio?.agencias ?? []
      const g = ags.filter(a => a.gratis).map(a => a.nombre), d = ags.filter(a => !a.gratis).map(a => a.nombre)
      return [g.length ? `${lista(g)} gratis` : '', d.length ? `${lista(d)} cobro a destino` : '',
        c.envio?.minimo ? `mínimo ${c.envio.minimo.unidades} u. bajo $${c.envio.minimo.precioMenor}` : ''].filter(Boolean).join(' · ')
    }
    case 'despacho': return [c.despacho?.dias, c.despacho?.corte ? (c.despacho.cortes?.length
      ? `mismo día: ${c.despacho.cortes.map(x => `${x.agencia} antes de las ${x.corte}`).join(', ')}` : `mismo día antes de las ${c.despacho.corte}`) : c.despacho?.plazo === 0 ? 'sale el mismo día' : c.despacho?.plazo === 1 ? 'sale al siguiente día hábil' : c.despacho?.plazo ? `sale a los ${c.despacho.plazo} días hábiles` : 'falta: ¿cuándo sale?'].filter(Boolean).join(' · ')
    case 'ubicacion': return [c.ubicacion?.zona, c.ubicacion?.decir === false ? 'no decirlo' : '',
      c.ubicacion?.retiro === 'no' ? 'sin retiro' : c.ubicacion?.retiro === 'acuerdo' ? 'retiro previo acuerdo' : c.ubicacion?.retiro === 'horario' ? `retiro ${c.ubicacion.retiroHorario ?? ''}`.trim() : ''].filter(Boolean).join(' · ')
    case 'factura': return [c.factura?.tipo === 'fiscal' ? 'Factura fiscal' : c.factura?.tipo === 'nota' ? 'Nota de entrega' : c.factura?.tipo === 'no' ? 'Sin factura' : '',
      c.factura?.garantiaDias ? `${c.factura.garantiaDias} días de garantía${c.factura.garantiaNoCubre ? ` (no cubre ${corto(c.factura.garantiaNoCubre, 40)})` : ''}` : ''].filter(Boolean).join(' · ')
    case 'desconocido': return [(c.desconocido ?? []).map((k, i) => `${i + 1}. ${{ verificar: 'verificarlo con un técnico', preguntar: 'preguntar', recomendar: 'recomendar otra', persona: 'una persona' }[k]}`).join(' · '), c.catalogo === false ? 'sin catálogo' : 'catálogo ante la duda'].filter(Boolean).join(' · ')
    case 'persona': return corto(lista(c.persona ?? []), 90)
    case 'cambios': return [c.cambios?.acepta === 'si' ? 'Sí' : c.cambios?.acepta === 'falla' ? `Solo: ${motivosCambio(c.cambios).map(m => MOTIVOS_CAMBIO[m].texto.split(' (')[0].toLowerCase()).join(', ')}` : c.cambios?.acepta === 'no' ? 'No' : '',
      c.cambios?.dias ? `${c.cambios.dias} días` : '', c.cambios?.envio === 'comprador' ? 'envío lo paga el comprador' : c.cambios?.envio === 'nosotros' ? 'envío lo pagamos' : ''].filter(Boolean).join(' · ')
    case 'negocio': return [c.negocio?.mayor === 'escribir' ? `al mayor${c.negocio.mayorDesde ? ` desde ${c.negocio.mayorDesde} u.` : ''}: que pregunte` : c.negocio?.mayor === 'mismo' ? 'sin precio al mayor' : '',
      c.negocio?.regateo === 'fijo' ? 'precio fijo' : c.negocio?.regateo === 'consultar' ? 'rebaja: lo consultamos' : '',
      c.negocio?.apartar === 'no' ? 'no aparta' : c.negocio?.apartar === 'si' ? `aparta${c.negocio.apartarHoras ? ` ${c.negocio.apartarHoras} h` : ''}` : ''].filter(Boolean).join(' · ')
    case 'atencion': return corto(c.atencion?.horario?.trim() ?? '')
    case 'extras': return c.extrasNoAplica && !c.extras?.length ? 'No hace falta' : corto(lista((c.extras ?? []).map(x => x.siempre ? `${x.titulo} (siempre)` : x.titulo)), 90)
    case 'postventa': {
      const pv = c.postventa, emb = pv?.embalaje
      const e = !emb ? '' : emb.cobra ? `embalaje ${pv?.embalaje?.monto?.trim() || 'opcional'}` : 'sin embalaje'
      const d = pv?.datosPago?.trim() ? (pv.mandaDatos === false ? 'datos de pago: los manda una persona' : 'con datos de pago') : ''
      return [pv?.noAplica ? 'No hace falta nada' : pv?.pasos?.length ? corto(lista(pv.pasos), 60) : '', e, d].filter(Boolean).join(' · ')
    }
  }
  return ''
}

const MEDIOS = ['Pago móvil', 'Transferencia', 'Efectivo en divisas', 'Zelle', 'Binance', 'Banesco Panamá']
const AGENCIAS = ['MercadoEnvíos', 'ZOOM', 'TEALCA', 'MRW', 'Domesa', 'Liberty Express', 'PedidosYa', 'Yummy', 'Delivery propio']
const PERSONA = ['Reclamos', 'Ventas al mayor', 'Cambios y devoluciones', 'Pagos con problemas', 'Factura a nombre de empresa', 'Pedidos de otros productos']
const PASOS_PV = ['Llenar el formulario de MercadoLibre', 'Mandar el comprobante de pago por el chat', 'Confirmar el color o la talla']
const DESC = { verificar: 'Decir lo que sabe y recomendar verificarlo con un técnico o en su equipo', preguntar: 'Preguntar el modelo o para qué lo necesita', recomendar: 'Recomendar otra publicación tuya que sí lo cumpla', persona: 'Dejarla para una persona' } as const
type Desc = keyof typeof DESC

const contacto = (s?: string) => !!s && (/\d[\d\s.-]{8,}\d/.test(s) || /@|https?:|www\.|\.com\b|wa\.me|whats?app|instagram|telegram/i.test(s))
const lleno = (c: Config) => PASOS.filter(p => p.lleno(c)).length
const TODOS = PASOS.map((_, i) => i)

// ── piezas ───────────────────────────────────────────────────────────────────
function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick}
    className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${activo ? 'bg-principal text-sobre-principal border-principal' : 'bg-tarjeta border-linea-control text-texto-medio hover:border-linea-fuerte'}`}>{children}</button>
}
function Opciones({ valor, opciones, onChange, otro = true, placeholder }: { valor?: string; opciones: string[]; onChange: (v: string) => void; otro?: boolean; placeholder?: string }) {
  const esOtro = !!valor && !opciones.includes(valor)
  const [abierto, setAbierto] = useState(esOtro)
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {opciones.map(o => <Chip key={o} activo={valor === o && !abierto} onClick={() => { setAbierto(false); onChange(o) }}>{o}</Chip>)}
        {otro && <Chip activo={abierto} onClick={() => { setAbierto(true); if (!esOtro) onChange('') }}>Otro</Chip>}
      </div>
      {abierto && <input autoFocus value={valor ?? ''} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />}
    </div>
  )
}
function Varios({ valor = [], opciones, onChange, otroPlaceholder }: { valor?: string[]; opciones: string[]; onChange: (v: string[]) => void; otroPlaceholder?: string }) {
  const [nuevo, setNuevo] = useState('')
  const extra = valor.filter(v => !opciones.includes(v))
  const alternar = (o: string) => onChange(valor.includes(o) ? valor.filter(x => x !== o) : [...valor, o])
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {[...opciones, ...extra].map(o => <Chip key={o} activo={valor.includes(o)} onClick={() => alternar(o)}>{o}</Chip>)}
      </div>
      {otroPlaceholder && (
        <div className="flex gap-2">
          <input value={nuevo} onChange={e => setNuevo(e.target.value)} placeholder={otroPlaceholder}
            onKeyDown={e => { if (e.key === 'Enter' && nuevo.trim()) { onChange([...valor, nuevo.trim()]); setNuevo('') } }}
            className="flex-1 rounded-lg border border-linea-control px-3 py-2 text-sm" />
          <button type="button" onClick={() => { if (nuevo.trim()) { onChange([...valor, nuevo.trim()]); setNuevo('') } }}
            className="px-3 rounded-lg border border-linea-control text-sm">Agregar</button>
        </div>
      )}
    </div>
  )
}
const Pregunta = ({ t, ayuda, children }: { t: string; ayuda?: string; children: React.ReactNode }) => (
  <div className="space-y-2">
    <p className="text-sm font-medium text-texto">{t}</p>
    {ayuda && <p className="text-xs text-texto-tenue -mt-1">{ayuda}</p>}
    {children}
  </div>
)
const num = (s: string) => { const n = parseFloat(s.replace(',', '.')); return Number.isFinite(n) ? n : null }

// ── cada pantalla ────────────────────────────────────────────────────────────
function Pantalla({ id, c, set, pais }: { id: string; c: Config; set: (f: (c: Config) => Config) => void; pais: string }) {
  switch (id) {
    case 'tono': return <>
      <Pregunta t="¿Cómo saludas?"><Opciones valor={c.tono?.saludo} opciones={['Buenas,', '¡Hola!', 'Buen día,']} placeholder="Tu saludo" onChange={v => set(c => ({ ...c, tono: { ...c.tono, saludo: v } }))} /></Pregunta>
      <Pregunta t="¿Cómo te despides?"><Opciones valor={c.tono?.despedida} opciones={['quedo a su orden', 'a la orden', 'saludos']} placeholder="Tu despedida" onChange={v => set(c => ({ ...c, tono: { ...c.tono, despedida: v } }))} /></Pregunta>
      <Pregunta t="¿Tuteas o hablas de usted?"><div className="flex gap-2">
        <Chip activo={c.tono?.trato === 'tu'} onClick={() => set(c => ({ ...c, tono: { ...c.tono, trato: 'tu' } }))}>Tuteo</Chip>
        <Chip activo={c.tono?.trato === 'usted'} onClick={() => set(c => ({ ...c, tono: { ...c.tono, trato: 'usted' } }))}>De usted</Chip>
      </div></Pregunta>
      <Pregunta t="¿Cómo habla de ti?" ayuda="Nunca como alguien de afuera («según la descripción…»).">
        <div className="flex flex-wrap gap-2">
          <Chip activo={c.tono?.persona !== 'yo'} onClick={() => set(c => ({ ...c, tono: { ...c.tono, persona: 'nosotros' } }))}>Como equipo («tenemos»)</Chip>
          <Chip activo={c.tono?.persona === 'yo'} onClick={() => set(c => ({ ...c, tono: { ...c.tono, persona: 'yo' } }))}>Como persona («tengo»)</Chip>
        </div>
      </Pregunta>
    </>
    case 'oferta': return <>
      <div className="flex gap-2">
        <Chip activo={!!c.oferta && !c.oferta.texto?.trim()} onClick={() => set(c => ({ ...c, oferta: { texto: '' } }))}>No tengo oferta fija</Chip>
      </div>
      <Pregunta t="Algo que quieras decir siempre" ayuda="Por ejemplo: 20% de descuento pagando en divisas.">
        <textarea rows={2} value={c.oferta?.texto ?? ''} onChange={e => set(c => ({ ...c, oferta: { ...c.oferta, texto: e.target.value } }))}
          className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
        {contacto(c.oferta?.texto) && <p className="text-xs text-problema-texto">Tiene un teléfono, correo o link: MercadoLibre borra o sanciona esas respuestas. Quítalo.</p>}
      </Pregunta>
      {!!c.oferta?.texto?.trim() && <Pregunta t="¿Cuándo lo menciona?"><div className="flex flex-wrap gap-2">
        {([['siempre', 'En todas las respuestas'], ['primera', 'Solo en la primera'], ['precio', 'Solo si preguntan precio o pago']] as const).map(([k, t]) =>
          <Chip key={k} activo={(c.oferta?.cuando ?? 'siempre') === k} onClick={() => set(c => ({ ...c, oferta: { ...c.oferta, cuando: k } }))}>{t}</Chip>)}
      </div></Pregunta>}
    </>
    case 'pago': return <>
      {pais === 'VE' && <Pregunta t="¿A qué tasa cobras?"><Opciones valor={c.pago?.tasa} opciones={['tasa BCV del día']} placeholder="Ej.: tasa BCV del momento del pago" onChange={v => set(c => ({ ...c, pago: { ...c.pago, tasa: v } }))} /></Pregunta>}
      <Pregunta t="¿Qué medios de pago aceptas?" ayuda="Marca todos los que uses.">
        <Varios valor={c.pago?.medios} opciones={pais === 'VE' ? MEDIOS : ['Nequi', 'Daviplata', 'Transferencia', 'PSE', 'Efectivo']} otroPlaceholder="Otro medio" onChange={v => set(c => ({ ...c, pago: { ...c.pago, medios: v } }))} />
      </Pregunta>
      {pais === 'VE' && <Pregunta t="¿Das descuento por pagar en divisas?">
        <div className="flex flex-wrap items-center gap-2">
          <Chip activo={!c.pago?.divisas} onClick={() => set(c => ({ ...c, pago: { ...c.pago, divisas: null } }))}>No</Chip>
          <Chip activo={!!c.pago?.divisas} onClick={() => set(c => ({ ...c, pago: { ...c.pago, divisas: c.pago?.divisas ?? { pct: 10 } } }))}>Sí</Chip>
          {c.pago?.divisas && <label className="text-sm text-texto-medio flex items-center gap-1">de
            <input inputMode="decimal" value={c.pago.divisas.pct} onChange={e => set(c => ({ ...c, pago: { ...c.pago, divisas: { ...c.pago!.divisas!, pct: num(e.target.value) ?? 0 } } }))}
              className="w-16 rounded-lg border border-linea-control px-2 py-1 text-sm" />%</label>}
        </div>
      </Pregunta>}
    </>
    case 'envio': {
      const ags = c.envio?.agencias ?? []
      const setAg = (a: Agencia[]) => set(c => ({ ...c, envio: { ...c.envio, agencias: a } }))
      return <>
        <Pregunta t="¿Qué agencias usas?" ayuda="Marca cada una y elige si es gratis o cobro a destino.">
          <div className="space-y-1.5">
            {[...AGENCIAS, ...ags.map(a => a.nombre).filter(n => !AGENCIAS.includes(n))].map(n => {
              const a = ags.find(x => x.nombre === n)
              return (
                <div key={n} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${a ? 'border-principal' : 'border-linea'}`}>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={!!a}
                    onChange={() => setAg(a ? ags.filter(x => x.nombre !== n) : [...ags, { nombre: n, gratis: true }])} />{n}</label>
                  {a && <select value={a.gratis ? 'g' : 'd'} onChange={e => setAg(ags.map(x => x.nombre === n ? { ...x, gratis: e.target.value === 'g' } : x))}
                    className="rounded border border-linea-control px-2 py-1 text-xs"><option value="g">Gratis</option><option value="d">Cobro a destino</option></select>}
                </div>
              )
            })}
          </div>
        </Pregunta>
        <Pregunta t="¿Hay un mínimo de unidades en productos baratos?">
          <div className="flex flex-wrap items-center gap-2 text-sm text-texto-medio">
            <Chip activo={!c.envio?.minimo} onClick={() => set(c => ({ ...c, envio: { ...c.envio, minimo: null } }))}>No</Chip>
            <Chip activo={!!c.envio?.minimo} onClick={() => set(c => ({ ...c, envio: { ...c.envio, minimo: c.envio?.minimo ?? { precioMenor: 3, unidades: 2 } } }))}>Sí</Chip>
            {c.envio?.minimo && <>menos de $<input inputMode="decimal" value={c.envio.minimo.precioMenor} onChange={e => set(c => ({ ...c, envio: { ...c.envio, minimo: { ...c.envio!.minimo!, precioMenor: num(e.target.value) ?? 0 } } }))}
              className="w-16 rounded-lg border border-linea-control px-2 py-1" /> → mínimo <input inputMode="numeric" value={c.envio.minimo.unidades} onChange={e => set(c => ({ ...c, envio: { ...c.envio, minimo: { ...c.envio!.minimo!, unidades: Math.round(num(e.target.value) ?? 2) } } }))}
              className="w-14 rounded-lg border border-linea-control px-2 py-1" /> unidades</>}
          </div>
        </Pregunta>
      </>
    }
    case 'despacho': return <>
      <Pregunta t="¿Qué días despachas?"><Opciones valor={c.despacho?.dias} opciones={['de lunes a viernes', 'de lunes a sábado']} placeholder="Ej.: martes y jueves" onChange={v => set(c => ({ ...c, despacho: { ...c.despacho, dias: v } }))} /></Pregunta>
      <Pregunta t="¿Despachas el mismo día?">
        <div className="flex flex-wrap items-center gap-2 text-sm text-texto-medio">
          <Chip activo={!c.despacho?.corte} onClick={() => set(c => ({ ...c, despacho: { ...c.despacho, corte: null } }))}>No</Chip>
          <Chip activo={!!c.despacho?.corte} onClick={() => set(c => ({ ...c, despacho: { ...c.despacho, corte: c.despacho?.corte ?? '13:00' } }))}>Sí</Chip>
          {c.despacho?.corte && <>si paga y llena el formulario antes de las <input type="time" value={c.despacho.corte} onChange={e => set(c => ({ ...c, despacho: { ...c.despacho, corte: e.target.value || null } }))}
            className="rounded-lg border border-linea-control px-2 py-1" /></>}
        </div>
        {/* 18-12 (pedido de una clienta): hora distinta por agencia, opcional. Solo las de envío gratis (el formulario de
            MercadoEnvíos: hoy ZOOM y TEALCA); las de cobro a destino (MRW…) no pasan por ese formulario. Con 2 o más. */}
        {c.despacho?.corte && (c.envio?.agencias ?? []).filter(a => a.gratis).length >= 2 && (() => {
          const ags = (c.envio?.agencias ?? []).filter(a => a.gratis)
          const porAgencia = !!c.despacho?.cortes?.length
          const horaDe = (n: string) => c.despacho?.cortes?.find(x => x.agencia.toLowerCase() === n.toLowerCase())?.corte ?? c.despacho!.corte!
          const fijar = (n: string, h: string) => set(c => ({ ...c, despacho: { ...c.despacho, cortes: ags.map(a => ({ agencia: a.nombre,
            corte: a.nombre === n ? h : (c.despacho?.cortes?.find(x => x.agencia.toLowerCase() === a.nombre.toLowerCase())?.corte ?? c.despacho!.corte!) })) } }))
          return (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap gap-2">
                <Chip activo={!porAgencia} onClick={() => set(c => ({ ...c, despacho: { ...c.despacho, cortes: [] } }))}>La misma hora en todas las agencias</Chip>
                <Chip activo={porAgencia} onClick={() => set(c => ({ ...c, despacho: { ...c.despacho, cortes: ags.map(a => ({ agencia: a.nombre, corte: c.despacho!.corte! })) } }))}>Una hora por agencia</Chip>
              </div>
              {porAgencia && (
                <div className="space-y-1.5 rounded-lg border border-linea bg-suave p-3 text-sm text-texto-medio">
                  {ags.map(a => (
                    <label key={a.nombre} className="flex flex-wrap items-center gap-2">
                      <span className="w-28 font-medium text-texto">{a.nombre}</span> antes de las
                      <input type="time" value={horaDe(a.nombre)} onChange={e => e.target.value && fijar(a.nombre, e.target.value)}
                        className="rounded-lg border border-linea-control bg-tarjeta px-2 py-1" />
                    </label>
                  ))}
                  <p className="text-xs text-texto-tenue">Solo las agencias de envío gratis por MercadoEnvíos (las del formulario). La IA usa la hora de la agencia que nombre el comprador; si no dice cuál, da las de cada una.</p>
                </div>
              )}
            </div>
          )
        })()}
      </Pregunta>
      {!c.despacho?.corte && <Pregunta t="¿Cuándo sale el pedido?" ayuda="Después de confirmado el pago y llenado el formulario. La IA lo dice cuando preguntan cuánto tarda.">
        <div className="flex flex-wrap items-center gap-2 text-sm text-texto-medio">
          {([[0, 'El mismo día'], [1, 'Al siguiente día hábil'], [2, 'A los 2 días hábiles']] as const).map(([k, t]) =>
            <Chip key={k} activo={c.despacho?.plazo === k} onClick={() => set(c => ({ ...c, despacho: { ...c.despacho, plazo: k } }))}>{t}</Chip>)}
          <label className="flex items-center gap-1">Otro: <input inputMode="numeric" value={c.despacho?.plazo != null && c.despacho.plazo > 2 ? c.despacho.plazo : ''}
            onChange={e => set(c => ({ ...c, despacho: { ...c.despacho, plazo: num(e.target.value) === null ? null : Math.min(30, Math.round(num(e.target.value)!)) } }))}
            className="w-14 rounded-lg border border-linea-control px-2 py-1" /> días hábiles</label>
        </div>
      </Pregunta>}
    </>
    case 'ubicacion': return <>
      <Pregunta t="¿En qué ciudad y zona estás?" ayuda="Sin dirección exacta: MercadoLibre no lo permite.">
        <input value={c.ubicacion?.zona ?? ''} maxLength={ZONA_MAX} onChange={e => set(c => ({ ...c, ubicacion: { ...c.ubicacion, zona: e.target.value } }))} placeholder="Ej.: Mérida, Las Lomas"
          className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
        {/* 18-12: tope visible (antes 80 sin aviso y el error salía en código al guardar). */}
        <p className={`-mt-1 text-right text-xs tabular-nums ${(c.ubicacion?.zona ?? '').length >= ZONA_MAX ? 'text-atencion-texto' : 'text-texto-apagado'}`}>
          {(c.ubicacion?.zona ?? '').length} / {ZONA_MAX}</p>
        <div className="flex gap-2">
          <Chip activo={c.ubicacion?.decir !== false} onClick={() => set(c => ({ ...c, ubicacion: { ...c.ubicacion, decir: true } }))}>Se puede decir</Chip>
          <Chip activo={c.ubicacion?.decir === false} onClick={() => set(c => ({ ...c, ubicacion: { ...c.ubicacion, decir: false } }))}>Mejor no decirlo</Chip>
        </div>
      </Pregunta>
      <Pregunta t="¿Se puede retirar en persona?">
        <div className="flex flex-wrap gap-2">
          {([['no', 'No, solo envíos'], ['acuerdo', 'Sí, previo acuerdo'], ['horario', 'Sí, en un horario']] as const).map(([k, t]) =>
            <Chip key={k} activo={c.ubicacion?.retiro === k} onClick={() => set(c => ({ ...c, ubicacion: { ...c.ubicacion, retiro: k } }))}>{t}</Chip>)}
        </div>
        {c.ubicacion?.retiro === 'horario' && <input value={c.ubicacion.retiroHorario ?? ''} onChange={e => set(c => ({ ...c, ubicacion: { ...c.ubicacion, retiroHorario: e.target.value } }))}
          placeholder="Ej.: lunes a viernes de 9 a 4" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />}
      </Pregunta>
      {(c.ubicacion?.retiro === 'acuerdo' || c.ubicacion?.retiro === 'horario') && (
        <Pregunta t="¿Cómo te contactan para coordinar el retiro?" ayuda="Solo lo da en Mensajes, cuando ya compraron (MercadoLibre lo permite ahí). En Preguntas nunca: son públicas.">
          <input value={c.ubicacion.retiroContacto ?? ''} maxLength={150} onChange={e => set(c => ({ ...c, ubicacion: { ...c.ubicacion, retiroContacto: e.target.value } }))}
            placeholder="Ej.: WhatsApp 0414-0000000 (Marcos)" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
          <input value={c.ubicacion.retiroComo ?? ''} maxLength={200} onChange={e => set(c => ({ ...c, ubicacion: { ...c.ubicacion, retiroComo: e.target.value } }))}
            placeholder="Cómo se coordina (opcional). Ej.: escríbenos para acordar día y hora en el centro" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
          <p className="text-xs text-texto-tenue">La IA lo copia exacto. Sin dirección exacta: se acuerda por ese contacto. Hace falta para encender la IA en Mensajes.</p>
        </Pregunta>
      )}
    </>
    case 'factura': return <>
      <Pregunta t="¿Das factura?"><div className="flex flex-wrap gap-2">
        {([['fiscal', 'Factura fiscal'], ['nota', 'Nota de entrega'], ['no', 'No']] as const).map(([k, t]) =>
          <Chip key={k} activo={c.factura?.tipo === k} onClick={() => set(c => ({ ...c, factura: { ...c.factura, tipo: k } }))}>{t}</Chip>)}
      </div></Pregunta>
      <Pregunta t="¿Cuántos días de garantía das?">
        <div className="flex items-center gap-2 text-sm text-texto-medio">
          <input inputMode="numeric" value={c.factura?.garantiaDias ?? ''} onChange={e => set(c => ({ ...c, factura: { ...c.factura, garantiaDias: e.target.value ? Math.round(num(e.target.value) ?? 0) : null } }))}
            className="w-20 rounded-lg border border-linea-control px-2 py-1" /> días
        </div>
      </Pregunta>
      <Pregunta t="¿Qué NO cubre la garantía?" ayuda="Lo que la IA aclara si preguntan por la garantía. Déjalo vacío si no hay excepciones.">
        <input value={c.factura?.garantiaNoCubre ?? ''} onChange={e => set(c => ({ ...c, factura: { ...c.factura, garantiaNoCubre: e.target.value } }))}
          placeholder="Ej.: mal uso, golpes ni gastos de envío de la devolución" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
      </Pregunta>
    </>
    case 'desconocido': {
      const orden = c.desconocido ?? []
      return <Pregunta t="Toca las opciones en tu orden de preferencia" ayuda="La IA usa la primera que aplique. Nunca inventa el dato.">
        <div className="space-y-1.5">
          {(Object.keys(DESC) as Desc[]).map(k => {
            const i = orden.indexOf(k)
            return <button key={k} type="button" onClick={() => set(c => ({ ...c, desconocido: i >= 0 ? orden.filter(x => x !== k) : [...orden, k] }))}
              className={`w-full text-left flex items-center gap-3 rounded-lg border px-3 py-2 text-sm ${i >= 0 ? 'border-principal' : 'border-linea'}`}>
              <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs ${i >= 0 ? 'bg-principal text-sobre-principal' : 'bg-relleno text-texto-apagado'}`}>{i >= 0 ? i + 1 : ''}</span>
              <span>{DESC[k]}{k === 'persona' && <span className="block text-xs text-texto-tenue">Solo en Modo Seguro. En Modo Total también salen solas.</span>}</span>
            </button>
          })}
        </div>
        <div className="pt-2 space-y-1">
          <p className="text-sm text-texto">Si no tiene el producto que piden o no sabe cuál es, ¿invita a ver tu catálogo?</p>
          <p className="text-xs text-texto-tenue">Pone el link a todas tus publicaciones en MercadoLibre (lo arma solo).</p>
          <div className="flex gap-2">
            <Chip activo={c.catalogo !== false} onClick={() => set(c => ({ ...c, catalogo: true }))}>Sí</Chip>
            <Chip activo={c.catalogo === false} onClick={() => set(c => ({ ...c, catalogo: false }))}>No</Chip>
          </div>
        </div>
      </Pregunta>
    }
    case 'persona': return <Pregunta t="Marca los temas" ayuda="En Modo Seguro esas preguntas y mensajes nunca salen solos: van a revisión. En Modo Total también salen solas.">
      <Varios valor={c.persona} opciones={PERSONA} otroPlaceholder="Otro tema" onChange={v => set(c => ({ ...c, persona: v }))} />
    </Pregunta>
    case 'cambios': return <>
      <Pregunta t="¿Aceptas cambios o devoluciones?" ayuda="Lo que cubre MercadoLibre (compra protegida) vale igual.">
        <div className="flex flex-wrap gap-2">
          {([['si', 'Sí, por cualquier motivo'], ['falla', 'Solo en algunos casos'], ['no', 'No']] as const).map(([k, t]) =>
            <Chip key={k} activo={c.cambios?.acepta === k} onClick={() => set(c => ({ ...c, cambios: { ...c.cambios, acepta: k } }))}>{t}</Chip>)}
        </div>
      </Pregunta>
      {c.cambios?.acepta === 'falla' && <Pregunta t="¿En qué casos?" ayuda="Marca todos los que aceptas.">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(MOTIVOS_CAMBIO) as MotivoCambio[]).map(k => {
            const sel = motivosCambio(c.cambios ?? {})
            return <Chip key={k} activo={sel.includes(k)} onClick={() => set(c => {
              const act = motivosCambio(c.cambios ?? {})
              const nuevo = act.includes(k) ? act.filter(x => x !== k) : [...act, k]
              return { ...c, cambios: { ...c.cambios, motivos: nuevo.length ? nuevo : act } }
            })}>{MOTIVOS_CAMBIO[k].texto}</Chip>
          })}
        </div>
      </Pregunta>}
      {c.cambios?.acepta && c.cambios.acepta !== 'no' && <>
        <Pregunta t="¿En cuántos días desde que lo recibe?">
          <div className="flex items-center gap-2 text-sm text-texto-medio">
            <input inputMode="numeric" value={c.cambios?.dias ?? ''} onChange={e => set(c => ({ ...c, cambios: { ...c.cambios, dias: e.target.value ? Math.round(num(e.target.value) ?? 0) : null } }))}
              className="w-20 rounded-lg border border-linea-control px-2 py-1" /> días
          </div>
        </Pregunta>
        <Pregunta t="¿Quién paga el envío del cambio?"><div className="flex flex-wrap gap-2">
          {([['comprador', 'El comprador'], ['nosotros', 'Nosotros'], ['depende', 'Depende del caso']] as const).map(([k, t]) =>
            <Chip key={k} activo={c.cambios?.envio === k} onClick={() => set(c => ({ ...c, cambios: { ...c.cambios, envio: k } }))}>{t}</Chip>)}
        </div></Pregunta>
      </>}
    </>
    case 'negocio': return <>
      <Pregunta t="¿Vendes al mayor?" ayuda="Igual, los pedidos de muchas unidades siempre los revisa una persona antes de salir.">
        <div className="flex flex-wrap items-center gap-2 text-sm text-texto-medio">
          <Chip activo={c.negocio?.mayor === 'escribir'} onClick={() => set(c => ({ ...c, negocio: { ...c.negocio, mayor: 'escribir' } }))}>Sí, que pregunte la cantidad</Chip>
          <Chip activo={c.negocio?.mayor === 'mismo'} onClick={() => set(c => ({ ...c, negocio: { ...c.negocio, mayor: 'mismo' } }))}>No, mismo precio</Chip>
          {c.negocio?.mayor === 'escribir' && <>desde <input inputMode="numeric" value={c.negocio.mayorDesde ?? ''} onChange={e => set(c => ({ ...c, negocio: { ...c.negocio, mayorDesde: e.target.value ? Math.round(num(e.target.value) ?? 0) : null } }))}
            className="w-16 rounded-lg border border-linea-control px-2 py-1" /> unidades</>}
        </div>
      </Pregunta>
      <Pregunta t="Si piden rebaja"><div className="flex flex-wrap gap-2">
        <Chip activo={c.negocio?.regateo === 'fijo'} onClick={() => set(c => ({ ...c, negocio: { ...c.negocio, regateo: 'fijo' } }))}>El precio es fijo</Chip>
        <Chip activo={c.negocio?.regateo === 'consultar'} onClick={() => set(c => ({ ...c, negocio: { ...c.negocio, regateo: 'consultar' } }))}>Decir que lo consultamos</Chip>
      </div></Pregunta>
      <Pregunta t="¿Apartas productos?">
        <div className="flex flex-wrap items-center gap-2 text-sm text-texto-medio">
          <Chip activo={c.negocio?.apartar === 'no'} onClick={() => set(c => ({ ...c, negocio: { ...c.negocio, apartar: 'no' } }))}>No, se asegura comprando</Chip>
          <Chip activo={c.negocio?.apartar === 'si'} onClick={() => set(c => ({ ...c, negocio: { ...c.negocio, apartar: 'si' } }))}>Sí</Chip>
          {c.negocio?.apartar === 'si' && <>por <input inputMode="numeric" value={c.negocio.apartarHoras ?? ''} onChange={e => set(c => ({ ...c, negocio: { ...c.negocio, apartarHoras: e.target.value ? Math.round(num(e.target.value) ?? 0) : null } }))}
            className="w-16 rounded-lg border border-linea-control px-2 py-1" /> horas</>}
        </div>
      </Pregunta>
    </>
    case 'atencion': return <Pregunta t="¿En qué horario atienden?" ayuda="La IA lo dice si preguntan cuándo responden o escriben fuera de horario.">
      <Opciones valor={c.atencion?.horario} opciones={['de lunes a viernes de 8 am a 5 pm', 'de lunes a sábado de 8 am a 6 pm']} placeholder="Ej.: lunes a viernes de 9 a 6 y sábados hasta la 1"
        onChange={v => set(c => ({ ...c, atencion: { horario: v } }))} />
    </Pregunta>
    case 'extras': {
      const xs = c.extras ?? []
      const setX = (v: NonNullable<Config['extras']>) => set(c => ({ ...c, extras: v, extrasNoAplica: v.length ? false : c.extrasNoAplica }))
      return <>
        <div className="flex gap-2">
          <Chip activo={!!c.extrasNoAplica && !xs.length} onClick={() => set(c => ({ ...c, extras: [], extrasNoAplica: true }))}>No hace falta</Chip>
        </div>
        <p className="text-xs text-texto-tenue">Textos largos (garantía detallada, compatibilidades, cómo se usa). La IA lee cada sección <b>solo cuando la pregunta trata de eso</b>: por su título o por las palabras que pongas. Así gasta menos y no se confunde. Las reglas que valen para todo (ej. «respuestas cortas») márcalas <b>Siempre</b>.</p>
        {xs.map((x, i) => (
          <div key={i} className="rounded-lg border border-linea p-3 space-y-2">
            <div className="flex gap-2">
              <input value={x.titulo} maxLength={60} onChange={e => setX(xs.map((y, j) => j === i ? { ...y, titulo: e.target.value } : y))} placeholder="Título (ej. Compatibilidad)"
                className="flex-1 rounded-lg border border-linea-control px-3 py-1.5 text-sm font-medium" />
              <button type="button" onClick={() => setX(xs.filter((_, j) => j !== i))} className="text-xs text-problema-texto-suave px-2">Quitar</button>
            </div>
            <textarea rows={x.titulo === TITULO_CORRECCIONES ? 6 : 3} maxLength={x.titulo === TITULO_CORRECCIONES ? 6000 : 1500} value={x.texto} onChange={e => setX(xs.map((y, j) => j === i ? { ...y, texto: e.target.value } : y))}
              placeholder="Lo que la IA debe saber de este tema" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
            {/* 02-12: antes se borraban solas las más viejas; ahora se ve cuánto queda y nada se pierde sin aviso. */}
            {x.titulo === TITULO_CORRECCIONES && <p className={`text-xs ${x.texto.length > 5400 ? 'text-atencion-texto' : 'text-texto-tenue'}`}>
              {x.texto.length.toLocaleString('es')} de 6.000 letras. Nada se borra solo: si se llena, te avisamos para que elijas qué quitar.</p>}
            <div className="flex flex-wrap items-center gap-2 text-xs text-texto-suave">
              <span>La IA lo lee:</span>
              <Chip activo={!x.siempre} onClick={() => setX(xs.map((y, j) => j === i ? { ...y, siempre: false } : y))}>Cuando la pregunta trata de eso</Chip>
              <Chip activo={!!x.siempre} onClick={() => setX(xs.map((y, j) => j === i ? { ...y, siempre: true } : y))}>Siempre</Chip>
            </div>
            {!x.siempre && <input value={x.palabras ?? ''} maxLength={200} onChange={e => setX(xs.map((y, j) => j === i ? { ...y, palabras: e.target.value } : y))}
              placeholder="Palabras que la activan, separadas por coma (ej. sirve, compatible, modelo)" className="w-full rounded-lg border border-linea-control px-3 py-1.5 text-xs" />}
            {contacto(x.texto) && <p className="text-xs text-problema-texto">Tiene un teléfono, correo o link: MercadoLibre borra o sanciona esas respuestas. Quítalo.</p>}
          </div>
        ))}
        {xs.length < 12 && <button type="button" onClick={() => setX([...xs, { titulo: '', texto: '' }])} className="btn-secondary !px-3 !py-1.5">+ Agregar sección</button>}
      </>
    }
    case 'postventa': {
      const pv = c.postventa ?? {}, emb = pv.embalaje
      const setPv = (x: Partial<NonNullable<Config['postventa']>>) => set(c => ({ ...c, postventa: { ...c.postventa, ...x } }))
      const manda = pv.mandaDatos !== false && (pv.mandaDatos === true || !!pv.datosPago?.trim())
      return <>
      <div className="flex gap-2">
        <Chip activo={!!pv.noAplica} onClick={() => setPv({ noAplica: !pv.noAplica })}>No hace falta nada</Chip>
      </div>
      {!pv.noAplica && <Pregunta t="Después de comprar, ¿qué tiene que hacer el comprador?">
        <Varios valor={pv.pasos} opciones={PASOS_PV} otroPlaceholder="Otro paso" onChange={v => setPv({ pasos: v })} />
      </Pregunta>}
      <Pregunta t="¿Cobras embalaje (u otro adicional opcional)?" ayuda="Así la IA dice el monto correcto cuando el comprador pregunta o avisa que lo pagó.">
        <div className="flex flex-wrap gap-2">
          <Chip activo={emb?.cobra === true} onClick={() => setPv({ embalaje: { ...emb, cobra: true } })}>Sí, cobro embalaje</Chip>
          <Chip activo={emb?.cobra === false} onClick={() => setPv({ embalaje: { cobra: false } })}>No cobro</Chip>
        </div>
        {emb?.cobra && <div className="mt-2 space-y-2">
          <input value={emb.monto ?? ''} maxLength={60} onChange={e => setPv({ embalaje: { ...emb, monto: e.target.value } })}
            placeholder="¿Cuánto? Ej.: 500 Bs" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
          <input value={emb.incluye ?? ''} maxLength={150} onChange={e => setPv({ embalaje: { ...emb, incluye: e.target.value } })}
            placeholder="¿Qué incluye? (opcional) Ej.: bolsa de seguridad y embalaje interno" className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
          <p className="text-xs text-atencion-texto-medio rounded-lg bg-atencion-fondo px-3 py-2">Si el monto cambia más adelante, recuerda actualizarlo aquí: la IA usa siempre el que está guardado.</p>
        </div>}
      </Pregunta>
      <Pregunta t="¿Quieres que la IA mande tus datos para pagar cuando el comprador los pide?" ayuda="Para pagar la compra o el embalaje. Si eliges que no, esos mensajes quedan para que los responda una persona.">
        <div className="flex flex-wrap gap-2">
          <Chip activo={manda} onClick={() => setPv({ mandaDatos: true })}>Sí, que los mande</Chip>
          <Chip activo={pv.mandaDatos === false} onClick={() => setPv({ mandaDatos: false })}>No, los mando yo</Chip>
        </div>
        {manda && <div className="mt-2 space-y-1">
          <textarea rows={3} value={pv.datosPago ?? ''} onChange={e => setPv({ datosPago: e.target.value })}
            placeholder={'Ej.: Pago móvil Mercantil (0105)\nCédula 12.345.678\nTeléfono 0414-0000000'} className="w-full rounded-lg border border-linea-control px-3 py-2 text-sm" />
          <p className="text-xs text-texto-tenue">La IA los copia exactos, sin cambiar nada. Escribe una sola versión (banco, cédula o RIF, teléfono) para que no mezcle datos. Si cambian, actualízalos aquí.</p>
        </div>}
      </Pregunta>
    </>
    }
  }
  return null
}

// ── Parte C: sugerencia (solo propone) ───────────────────────────────────────
type Sugerencia = { sugerido: Partial<Config>; avisos: { tema: string; texto: string }[]; fuentes: { respuestas: number; descripciones: number; bloque: string | null; politicas: boolean }; fecha: string }
const TEMA_DE_CAMPO: Record<string, string> = { tono: 'tono', oferta: 'oferta', pago: 'pago', envio: 'envio', despacho: 'despacho', ubicacion: 'ubicacion', factura: 'factura', desconocido: 'desconocido', persona: 'persona', postventa: 'postventa', cambios: 'cambios', negocio: 'negocio', atencion: 'atencion', extras: 'extras' }
const ddmm = (iso: string) => { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}` }

/** Mezcla lo sugerido SOLO en los temas que están vacíos; devuelve la config y qué temas vinieron sugeridos. */
function mezclar(c: Config, s: Partial<Config>) {
  const nueva: Config = { ...c }
  const temas: string[] = []
  for (const p of PASOS) {
    const campo = Object.keys(TEMA_DE_CAMPO).find(k => TEMA_DE_CAMPO[k] === p.id) as keyof Config | undefined
    if (!campo || p.lleno(c) || s[campo] === undefined) continue
    const prueba = { ...nueva, [campo]: s[campo] } as Config
    if (!p.lleno(prueba)) continue
    Object.assign(nueva, { [campo]: s[campo] })
    temas.push(p.id)
  }
  return { nueva, temas }
}

// ── Parte D: prueba con casos reales (Preguntas y, desde el 09-11, Mensajes) ─────────────────────────────────────
// 09-11 (el dueño): al marcar «Mal» se elige qué estuvo mal y se recomienda qué mejorar (completar un tema de Mi IA,
// la descripción, la ficha o las fotos…). Las marcas no se guardan: son para que el cliente decida si la enciende.
type Caso = { id: string; texto: string; titulo: string | null; permalink?: string | null; itemId?: string | null; tuya: string | null; ia: string; decision: 'sola' | 'revisar' | 'nada'; motivos: string[]; error?: string }
type Error_ = 'falta' | 'dato' | 'regla' | 'tono' | 'persona' | 'otro'
const ERRORES: { id: Error_; t: string }[] = [
  { id: 'falta', t: 'Le faltó un dato del producto' },
  { id: 'dato', t: 'Dio un dato equivocado' },
  { id: 'regla', t: 'No siguió cómo trabajo (pago, envío, despacho…)' },
  { id: 'tono', t: 'El tono o la forma' },
  { id: 'persona', t: 'Esto lo debía ver una persona' },
  { id: 'otro', t: 'Otra cosa' },
]
function recomendacion(e: Error_, tipo: 'preguntas' | 'mensajes'): { texto: string; tema?: string; boton?: string } {
  switch (e) {
    case 'falta': return { texto: tipo === 'preguntas'
      ? 'Agrega ese dato a la descripción de la publicación en MercadoLibre (o anótalo con «Anotar dato del producto» desde la pregunta). La IA responde con la ficha técnica, la descripción y las fotos de cada publicación.'
      : 'Agrega ese dato a la descripción de la publicación en MercadoLibre. Si es algo de cómo trabajas después de la compra, complétalo en «Después de la compra».',
      ...(tipo === 'mensajes' ? { tema: 'postventa', boton: 'Abrir «Después de la compra»' } : {}) }
    case 'dato': return { texto: 'Revisa esa publicación en MercadoLibre: que la ficha técnica, la descripción y las fotos digan lo mismo (voltaje, medidas, qué incluye). Si se contradicen, la IA puede tomar el dato equivocado.' }
    case 'regla': return { texto: 'Revisa en Mi IA el tema que corresponda (Pago, Envío, Despacho, Ubicación…). Lo que escribas ahí manda sobre todo lo demás.', tema: '*', boton: 'Revisar Mi IA paso a paso' }
    case 'tono': return { texto: 'Ajusta el tema Tono (saludo y despedida) y revisa tus Respuestas rápidas: la IA copia tu forma de escribir.', tema: 'tono', boton: 'Abrir Tono' }
    case 'persona': return { texto: 'Agrega ese tema en «Siempre una persona»: así esas respuestas nunca salen solas y quedan escritas para tu equipo.', tema: 'persona', boton: 'Abrir «Siempre una persona»' }
    default: return { texto: 'Corrige lo que haga falta en Mi IA o en la publicación y prueba otra vez.' }
  }
}

const TEXTOS = {
  preguntas: { titulo: 'preguntas reales', sub: 'Preguntas que tu equipo ya contestó. La IA responde con lo que configuraste. No se publica nada.',
    url: '/api/mi-ia/probar', vacio: 'No hay preguntas contestadas en los últimos 30 días para probar.', equipo: 'Tu equipo',
    encender: 'Encender respuestas automáticas en Preguntas', encendido: 'Respuestas automáticas en Preguntas: encendidas.' },
  mensajes: { titulo: 'mensajes reales', sub: 'Mensajes de compradores que tu equipo ya contestó. La IA ve la conversación hasta ese mensaje y responde. No se manda nada.',
    url: '/api/mi-ia/probar-mensajes', vacio: 'No hay mensajes contestados en los últimos 30 días para probar.', equipo: 'Tu equipo',
    encender: 'Encender respuestas automáticas en Mensajes', encendido: 'Respuestas automáticas en Mensajes: encendidas.' },
} as const

const ACEPTO = 'La IA responde en tu nombre.\n\nSolo salen solas las respuestas en que está segura. Lo delicado siempre pasa a una persona: reclamos, pagos, datos personales, cuando dice que no hay y los temas que marcaste en «Siempre una persona». Esas quedan escritas para que tu equipo las revise y las mande (Modo Seguro). Después puedes pasar a Modo Total, que responde todo.\n\nCada respuesta usa 1 crédito de IA. La apagas cuando quieras desde aquí.'

// 10-11 (el dueño): la tarjeta de cada lado (Preguntas / Mensajes) es corta: encender, el modo y probar. La prueba se abre
// en su propia pantalla, con el historial de pruebas anteriores y sus correcciones (mig 164, lib/miIAPruebas.ts). Lo que el
// usuario corrige se aprende: dato del producto → Datos del producto; regla → Mi IA «Correcciones de mi equipo».
type MarcaCaso = { marca: 'bien' | 'mal' | null; error?: string | null; correccion?: string | null; aprendido?: { producto?: string; regla?: string; reglaError?: string } | null }
const TITULO_CORRECCIONES = 'Correcciones de mi equipo'
const textoCorrecciones = (c: { extras?: { titulo: string; texto: string }[] } | null | undefined) =>
  c?.extras?.find(x => x.titulo === TITULO_CORRECCIONES)?.texto ?? null
function conCorrecciones(c: Config, texto: string | null): Config {
  if (texto === null) return c
  const xs = [...(c.extras ?? [])]
  const i = xs.findIndex(x => x.titulo === TITULO_CORRECCIONES)
  if (i >= 0) xs[i] = { ...xs[i], texto, siempre: true }
  else xs.push({ titulo: TITULO_CORRECCIONES, texto, siempre: true })
  return { ...c, extras: xs, extrasNoAplica: false }
}
type PruebaG = { id: string | null; creado_at: string; casos: Caso[]; marcas: Record<string, MarcaCaso> }
const aCaso = (x: Caso & { pregunta?: string; mensaje?: string }): Caso => ({ ...x, texto: x.texto ?? x.pregunta ?? x.mensaje ?? '' })
const fechaPrueba = (s: string) => new Date(s).toLocaleString('es-VE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

function Prueba({ tipo, encendida, todo = false, onCambio, abrir, quedan: quedanAl, faltan, nuevos = [], fr, soloSeguro = false }: { tipo: 'preguntas' | 'mensajes'; encendida: boolean | null; todo?: boolean; onCambio: () => void; abrir: (tema: string) => void
  quedan: number | null; faltan: string[]; nuevos?: { tema: string; ir: string }[]; fr: FrenosEstado; soloSeguro?: boolean }) {
  const [usadas, setUsadas] = useState(0)
  const quedan = quedanAl === null ? null : Math.max(0, quedanAl - usadas)
  const confirm = useConfirm()
  const T = TEXTOS[tipo]
  const [error, setError] = useState<string | null>(null)
  const [cambiando, setCambiando] = useState(false)
  const [pantalla, setPantalla] = useState<null | 'probar' | 'historial'>(null)
  const cambiar = async (encender: boolean) => {
    if (encender && !(await confirm({ title: T.encender, message: ACEPTO, confirmText: 'Acepto, encender' }))) return
    if (!encender && !(await confirm({ title: 'Apagar respuestas automáticas', message: 'La IA deja de responder sola. Puedes seguir usando «Proponer con IA».', confirmText: 'Apagar' }))) return
    setCambiando(true); setError(null)
    const r = tipo === 'preguntas'
      ? await fetch('/api/preguntas/ia-auto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'modo', modo: encender ? 'real' : 'apagado' }) })
      : await fetch('/api/mensajes/ia-prueba', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ auto: encender }) })
    const d = await r.json().catch(() => ({}))
    setCambiando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo cambiar'); return }
    onCambio()
  }
  return (
    <div className="rounded-xl border border-linea bg-tarjeta p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-texto-fuerte">{tipo === 'preguntas' ? 'Preguntas' : 'Mensajes'}</p>
        {/* 28-11 (el dueño: «no veo cómo apagarla»): un interruptor a la vista en lugar del botón «Encender» y del texto
            chico de «Apagar» al final. Encender pide aceptar las condiciones; apagar pide confirmar. */}
        {encendida !== null && (
          <label className={`inline-flex items-center gap-2 text-xs font-medium ${encendida ? 'text-listo-texto-medio' : 'text-texto-suave'}`}
            title={!encendida && faltan.length > 0 ? 'Primero completa Mi IA' : undefined}>
            {cambiando ? (encendida ? 'Apagando…' : 'Encendiendo…') : encendida ? `Encendida · ${todo ? 'Modo Total' : 'Modo Seguro'}` : 'Apagada'}
            <button type="button" role="switch" aria-checked={encendida} aria-label={`Respuestas automáticas en ${tipo === 'preguntas' ? 'Preguntas' : 'Mensajes'}`}
              disabled={cambiando || (!encendida && faltan.length > 0)} onClick={() => cambiar(!encendida)}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${encendida ? 'bg-listo-solido' : 'bg-relleno-intenso'}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-perilla shadow transition-transform ${encendida ? 'translate-x-5' : 'translate-x-0.5'} left-0`} />
            </button>
          </label>
        )}
      </div>

      {encendida === null && <div className="rounded-lg bg-suave px-3 py-2 text-sm text-texto-medio">
        Las respuestas automáticas vienen con los planes <b>Automatizaciones</b> y <b>Completo</b>, con créditos de IA incluidos cada mes. <a href="/mi-plan" className="text-info-texto">Ver Mi plan →</a></div>}

      {encendida === false && faltan.length > 0 && <p className="text-xs text-atencion-texto-fuerte rounded-lg bg-atencion-fondo border border-atencion-linea px-3 py-2">
        Para encenderla, primero completa Mi IA. Te {faltan.length === 1 ? 'falta 1 tema' : `faltan ${faltan.length} temas`}: <b>{faltan.join(', ')}</b>.
        {nuevos.length > 0 && <>{' '}<button type="button" onClick={() => abrir(nuevos[0].ir)} className="underline">Completarlo</button></>}</p>}
      {encendida === true && nuevos.length > 0 && <p className="text-xs text-info-texto-fuerte rounded-lg bg-info-fondo border border-info-linea px-3 py-2">
        Hay {nuevos.length === 1 ? 'un dato nuevo' : 'datos nuevos'} que tomar en cuenta: <b>{nuevos.map(t => t.tema).join(', ')}</b>.{' '}
        <button type="button" onClick={() => abrir(nuevos[0].ir)} className="underline">Completarlo</button></p>}
      {encendida === false && faltan.length === 0 && <p className="text-xs text-texto-suave">Mi IA está completa: enciende el interruptor para que la IA responda sola.</p>}

      {encendida && <div className="space-y-2">
        <ResponderTodo tipo={tipo} todo={todo} onCambio={onCambio} soloSeguro={soloSeguro} />
        {/* 27-11: la frase de escape de cada módulo vive en su tarjeta (en Preguntas sin teléfonos ni links). */}
        {tipo === 'preguntas' ? <EscapePreguntas fr={fr} total={todo} /> : <EscapeMensajes fr={fr} total={todo} soloSeguro={soloSeguro} />}
      </div>}

      {encendida !== null && <p className="text-xs text-texto-tenue">En los dos modos cada {tipo === 'preguntas' ? 'pregunta' : 'mensaje'} usa 1 crédito, salga {tipo === 'preguntas' ? 'sola' : 'solo'} o quede escrit{tipo === 'preguntas' ? 'a' : 'o'} para revisar.</p>}
      {error && <p className="text-sm text-problema-texto">{error}</p>}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-linea-suave pt-3">
        <button type="button" onClick={() => setPantalla('probar')} disabled={quedan === 0}
          className="px-3 py-1.5 rounded-lg border border-linea-control text-sm disabled:opacity-50">
          {quedan === 0 ? 'Puedes volver a probar mañana' : `Probar con 10 ${T.titulo}`}</button>
        <button type="button" onClick={() => setPantalla('historial')} className="text-sm text-info-texto">Pruebas anteriores</button>
        <span className="w-full text-xs text-texto-tenue">Opcional y gratis{quedan !== null ? ` · ${quedan === 1 ? 'te queda 1 prueba hoy' : `te quedan ${quedan} pruebas hoy`}` : ''}. No se publica ni se manda nada.</span>
      </div>

      {pantalla && <PantallaPruebas tipo={tipo} probarAlAbrir={pantalla === 'probar'} quedan={quedan}
        onProbada={() => setUsadas(u => u + 1)} onCerrar={() => setPantalla(null)} abrir={t => { setPantalla(null); abrir(t) }} />}
    </div>
  )
}

function PantallaPruebas({ tipo, probarAlAbrir, quedan, onProbada, onCerrar, abrir }: {
  tipo: 'preguntas' | 'mensajes'; probarAlAbrir: boolean; quedan: number | null; onProbada: () => void; onCerrar: () => void; abrir: (tema: string) => void
}) {
  const T = TEXTOS[tipo]
  const [pruebas, setPruebas] = useState<PruebaG[] | null>(null)
  const [sel, setSel] = useState<number>(0)
  const [probando, setProbando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [arrancada, setArrancada] = useState(false)
  const cargar = async () => {
    const r = await fetch(`/api/mi-ia/pruebas?tipo=${tipo}`).catch(() => null)
    const d = await r?.json().catch(() => null)
    const ps: PruebaG[] = r?.ok ? (d.pruebas as PruebaG[]).map(p => ({ ...p, casos: (p.casos ?? []).map(aCaso), marcas: p.marcas ?? {} })) : []
    return ps
  }
  const probar = async () => {
    setProbando(true); setError(null)
    const r = await fetch(T.url, { method: 'POST' }); const d = await r.json().catch(() => ({}))
    setProbando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo probar'); return }
    onProbada()
    const nueva: PruebaG = { id: d.id ?? null, creado_at: new Date().toISOString(), casos: (d.casos as Caso[]).map(aCaso), marcas: {} }
    const ps = await cargar()
    setPruebas([nueva, ...ps.filter(p => p.id !== nueva.id)]); setSel(0)
  }
  useEffect(() => {
    const t = document.body.style.overflow; document.body.style.overflow = 'hidden'
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', esc)
    return () => { document.body.style.overflow = t; window.removeEventListener('keydown', esc) }
  }, [onCerrar])
  useEffect(() => {
    if (arrancada) return
    setArrancada(true)
    if (probarAlAbrir) { setPruebas([]); probar() } else cargar().then(setPruebas)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const p = pruebas?.[sel] ?? null
  const marcar = (casoId: string, m: MarcaCaso) => setPruebas(ps => ps && ps.map((x, i) => i === sel ? { ...x, marcas: { ...x.marcas, [casoId]: m } } : x))
  const resumenDe = (x: PruebaG) => {
    const solas = x.casos.filter(c => c.decision === 'sola').length
    const ms = Object.values(x.marcas).filter(m => m.marca)
    return `${solas} de ${x.casos.length} solas${ms.length ? ` · ${ms.filter(m => m.marca === 'bien').length} de ${ms.length} bien` : ''}`
  }
  // «Para mejorar»: una recomendación por tipo de error marcado en esta prueba (las más repetidas primero).
  const cuenta = new Map<Error_, number>()
  for (const m of Object.values(p?.marcas ?? {})) if (m.marca === 'mal' && m.error) cuenta.set(m.error as Error_, (cuenta.get(m.error as Error_) ?? 0) + 1)
  const recs = [...cuenta.entries()].sort((a, b) => b[1] - a[1])

  return (
    <div className="fixed inset-0 z-50 bg-velo/40 flex items-stretch justify-center p-0 sm:p-4" onClick={onCerrar}>
      <div className="bg-suave w-full max-w-6xl sm:rounded-xl shadow-xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea bg-tarjeta px-4 py-3">
          <div className="min-w-0">
            <p className="font-semibold text-texto-fuerte">Prueba de Mi IA · {tipo === 'preguntas' ? 'Preguntas' : 'Mensajes'}</p>
            <p className="text-xs text-texto-tenue">{T.sub}</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={probar} disabled={probando || quedan === 0} className="px-3 py-1.5 rounded-lg bg-principal text-sobre-principal text-sm disabled:opacity-50">
              {probando ? 'Probando… (puede tardar 1 minuto)' : quedan === 0 ? 'Vuelve a probar mañana' : 'Probar otra vez'}</button>
            <button type="button" onClick={onCerrar} className="px-3 py-1.5 rounded-lg border border-linea-control bg-tarjeta text-sm">Cerrar</button>
          </div>
        </div>
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          <aside className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-linea bg-tarjeta overflow-x-auto md:overflow-y-auto">
            <p className="hidden md:block px-4 pt-3 pb-1 text-xs font-medium text-texto-tenue">Pruebas</p>
            <div className="flex md:flex-col gap-1 p-2">
              {pruebas === null && <p className="px-2 py-1 text-sm text-texto-tenue">Cargando…</p>}
              {pruebas?.length === 0 && !probando && <p className="px-2 py-1 text-sm text-texto-tenue">Todavía no hay pruebas.</p>}
              {probando && <p className="px-2 py-1 text-sm text-texto-tenue whitespace-nowrap">Probando…</p>}
              {pruebas?.map((x, i) => (
                <button key={x.id ?? i} type="button" onClick={() => setSel(i)}
                  className={`text-left shrink-0 rounded-lg px-3 py-2 text-sm ${i === sel ? 'bg-principal text-sobre-principal' : 'hover:bg-relleno text-texto'}`}>
                  <span className="block whitespace-nowrap">{fechaPrueba(x.creado_at)}</span>
                  <span className={`block text-xs whitespace-nowrap ${i === sel ? 'text-texto-minimo' : 'text-texto-tenue'}`}>{resumenDe(x)}</span>
                </button>
              ))}
            </div>
          </aside>
          <div className="flex-1 min-w-0 overflow-y-auto p-4 space-y-3">
            {error && <p className="text-sm text-problema-texto">{error}</p>}
            {probando && <p className="text-sm text-texto-suave">La IA está respondiendo {T.titulo} que tu equipo ya contestó…</p>}
            {p && !p.casos.length && <p className="text-sm text-texto-tenue">{T.vacio}</p>}
            {p && p.casos.length > 0 && <p className="text-sm text-texto-medio">
              {p.casos.filter(c => c.decision === 'sola').length} de {p.casos.length} saldrían solas en Modo Seguro; el resto quedaría escrito para revisar.
              Marca cada una y, si está mal, escribe qué debió decir: <b>la IA lo aprende</b>.</p>}
            {recs.length > 0 && <div className="rounded-lg border border-atencion-linea bg-atencion-fondo p-3 space-y-2">
              <p className="text-sm font-medium text-atencion-texto-fuerte">Para mejorar</p>
              {recs.map(([e, n]) => {
                const r = recomendacion(e, tipo)
                return <div key={e} className="text-sm text-atencion-texto-fuerte space-y-1">
                  <p><b>{ERRORES.find(x => x.id === e)?.t}</b>{n > 1 ? ` (${n})` : ''}: {r.texto}</p>
                  {r.tema && r.boton && <button type="button" onClick={() => abrir(r.tema!)} className="text-sm text-info-texto">{r.boton} →</button>}
                </div>
              })}
            </div>}
            {p?.casos.map(x => <CasoPrueba key={x.id} x={x} pruebaId={p.id} m={p.marcas[x.id]} equipo={T.equipo} onMarca={m => marcar(x.id, m)} />)}
          </div>
        </div>
      </div>
    </div>
  )
}

function CasoPrueba({ x, pruebaId, m, equipo, onMarca }: { x: Caso; pruebaId: string | null; m?: MarcaCaso; equipo: string; onMarca: (m: MarcaCaso) => void }) {
  const [error, setError] = useState<Error_ | null>((m?.error as Error_) ?? null)
  const [texto, setTexto] = useState(m?.correccion ?? '')
  const [estado, setEstado] = useState<'' | 'guardando' | string>('')
  const guardar = async (n: MarcaCaso) => {
    onMarca({ ...n, aprendido: m?.aprendido ?? null })
    if (!pruebaId) return
    setEstado('guardando')
    const r = await fetch('/api/mi-ia/pruebas', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pruebaId, caso: x.id, marca: n.marca, error: n.error ?? null, correccion: n.correccion ?? null }) }).catch(() => null)
    const d = await r?.json().catch(() => null)
    if (!r?.ok) { setEstado(d?.error ?? 'No se pudo guardar'); return }
    setEstado(''); onMarca(d.marca)
  }
  const ap = m?.aprendido
  return (
    <div className="rounded-xl border border-linea bg-tarjeta p-3 space-y-2 text-sm">
      {x.titulo && (x.permalink ? <a href={x.permalink} target="_blank" rel="noreferrer" className="block text-xs text-info-texto truncate">{x.titulo}</a>
        : <p className="text-xs text-texto-tenue truncate">{x.titulo}</p>)}
      <p className="font-medium text-texto-fuerte whitespace-pre-line">{x.texto}</p>
      <div className="grid gap-2 md:grid-cols-2">
        <div className="rounded-lg bg-suave p-2"><p className="text-xs text-texto-apagado">{equipo}</p><p className="text-texto-medio whitespace-pre-line">{x.tuya || '—'}</p></div>
        <div className="rounded-lg bg-info-fondo p-2"><p className="text-xs text-info-texto">IA</p><p className="text-texto-fuerte whitespace-pre-line">{x.ia || (x.decision === 'nada' ? '(no hace falta responder)' : '—')}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs px-2 py-0.5 rounded-full ${x.decision === 'revisar' ? 'bg-atencion-fondo text-atencion-texto-medio' : 'bg-listo-fondo text-listo-texto-medio'}`}>
          {x.decision === 'sola' ? 'Saldría sola' : x.decision === 'nada' ? 'No hace falta responder' : `En Modo Seguro iría a revisar: ${x.motivos.join(' · ')}`}</span>
        {x.ia && <div className="flex gap-1">
          <Chip activo={m?.marca === 'bien'} onClick={() => guardar({ marca: m?.marca === 'bien' ? null : 'bien' })}>Bien</Chip>
          <Chip activo={m?.marca === 'mal'} onClick={() => onMarca({ ...(m ?? {}), marca: 'mal' })}>Mal</Chip>
        </div>}
      </div>
      {m?.marca === 'mal' && <div className="space-y-2 rounded-lg border border-linea bg-suave p-2">
        <p className="text-xs text-texto-suave">¿Qué estuvo mal?</p>
        <div className="flex flex-wrap gap-1">
          {ERRORES.map(e => <Chip key={e.id} activo={error === e.id} onClick={() => setError(e.id)}>{e.t}</Chip>)}
        </div>
        <p className="text-xs text-texto-suave"><b>¿Qué debió decir?</b> Escríbelo como se lo dirías a tu equipo. La IA lo guarda como dato del producto o como regla para todas.</p>
        <div className="flex flex-col sm:flex-row gap-2">
          <textarea rows={2} value={texto} onChange={e => setTexto(e.target.value)} maxLength={500}
            placeholder="Ej.: Sirve para cualquier vehículo, no solo Twingo. / Si piden Cashea, di que no y nombra nuestros medios de pago."
            className="flex-1 min-w-0 border border-linea-control rounded-lg px-2 py-1.5 text-sm bg-tarjeta" />
          <button type="button" disabled={estado === 'guardando'} onClick={() => guardar({ marca: 'mal', error, correccion: texto.trim() || null })}
            className="sm:self-start px-3 py-1.5 rounded-lg bg-principal text-sobre-principal text-sm disabled:opacity-50">{estado === 'guardando' ? 'Aprendiendo…' : 'Guardar'}</button>
        </div>
        {estado && estado !== 'guardando' && <p className="text-xs text-problema-texto">{estado}</p>}
        {m?.correccion && !estado && (ap?.producto || ap?.regla
          ? <div className="text-xs text-listo-texto-medio space-y-0.5">
              {ap.producto && <p>✓ Aprendido en <b>Datos del producto</b>: {ap.producto}</p>}
              {ap.regla && <p>✓ Aprendido como <b>regla para todas</b> (Mi IA → Información extra → «Correcciones de mi equipo»): {ap.regla}</p>}
            </div>
          : ap?.reglaError ? <p className="text-xs text-atencion-texto-medio">No se guardó la regla: {ap.reglaError}</p>
          : <p className="text-xs text-texto-tenue">Guardado. No había un dato nuevo para recordar (o ya estaba anotado).</p>)}
      </div>}
    </div>
  )
}

// ── Pasar mis Políticas a Mi IA (08-11) ─────────────────────────────────────
// Un solo lugar: lo de "Políticas para la IA" se reparte en los temas; si choca con lo que ya hay, elige la persona
// (por defecto queda lo de Mi IA). Lo que no encaja en un tema va a Información extra (general = Siempre). Las Políticas quedan vacías.
type Pase = { propuesto: Partial<Config>; politicas: string }
type Fila = { id: string; tema: string; ahora: string; nuevo: string; valor: unknown; estado: 'nuevo' | 'igual' | 'choca' }

function filasPase(c: Config, propuesto: Partial<Config>): Fila[] {
  const out: Fila[] = []
  const prop = propuesto as unknown as Record<string, unknown>, act = c as unknown as Record<string, unknown>
  for (const p of PASOS) {
    if (p.id === 'extras' || prop[p.id] === undefined) continue
    const v = prop[p.id], a = act[p.id]
    const valor = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a === 'object' && !Array.isArray(a) ? { ...a, ...v } : v
    const conNuevo = { ...c, [p.id]: valor } as Config
    const ahora = p.lleno(c) ? resumen(p.id, c) || 'Completo' : ''
    const nuevo = resumen(p.id, conNuevo) || 'Completo'
    out.push({ id: p.id, tema: p.tema, ahora, nuevo, valor, estado: !ahora ? 'nuevo' : ahora === nuevo ? 'igual' : 'choca' })
  }
  return out
}

function PasarPoliticas({ c, pase, onListo, onCerrar, correccionesBase }: { c: Config; pase: Pase; onListo: () => void; onCerrar: () => void; correccionesBase: string | null }) {
  const filas = filasPase(c, pase.propuesto)
  const extras = pase.propuesto.extras ?? []
  const [elige, setElige] = useState<Record<string, 'mi' | 'pol'>>({})
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const guardar = async () => {
    const final = { ...c } as unknown as Record<string, unknown>
    for (const f of filas) if (f.estado === 'nuevo' || (f.estado === 'choca' && elige[f.id] === 'pol')) final[f.id] = f.valor
    if (extras.length) { final.extras = [...(c.extras ?? []), ...extras].slice(0, 12); delete final.extrasNoAplica }
    setGuardando(true); setError(null)
    const r = await fetch('/api/mi-ia/politicas', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ miIA: final, correccionesBase }) })
    const d = await r.json().catch(() => ({}))
    setGuardando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo guardar'); return }
    onListo()
  }

  const chocan = filas.filter(f => f.estado === 'choca')
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-velo/40 p-4">
      <div className="w-full max-w-2xl rounded-xl bg-tarjeta p-5 shadow-xl space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-texto-fuerte">Pasar mis Políticas a Mi IA</h2>
          <p className="text-sm text-texto-suave">Así queda todo en un solo lugar. Revisa y guarda: nada cambia hasta que guardes.</p>
        </div>
        {!filas.length && !extras.length && <p className="text-sm text-texto-suave">No encontré nada de tus Políticas que vaya en los temas de Mi IA.</p>}
        {chocan.length > 0 && <div className="space-y-2">
          <p className="text-sm font-medium text-atencion-texto-fuerte">Esto no coincide: elige cuál vale</p>
          {chocan.map(f => (
            <div key={f.id} className="rounded-lg border border-atencion-linea bg-atencion-fondo p-3 space-y-1.5">
              <p className="text-sm font-medium text-texto-fuerte">{f.tema}</p>
              {([['mi', 'Lo de Mi IA', f.ahora], ['pol', 'Lo de mis Políticas', f.nuevo]] as const).map(([k, t, v]) => (
                <label key={k} className="flex items-start gap-2 text-sm text-texto cursor-pointer">
                  <input type="radio" name={`pase-${f.id}`} checked={(elige[f.id] ?? 'mi') === k} onChange={() => setElige(e => ({ ...e, [f.id]: k }))} className="mt-1" />
                  <span><b>{t}:</b> {v}</span>
                </label>
              ))}
            </div>
          ))}
        </div>}
        {filas.some(f => f.estado === 'nuevo') && <div className="space-y-1">
          <p className="text-sm font-medium text-texto-fuerte">Se agrega a Mi IA</p>
          <ul className="space-y-0.5 text-sm text-texto-medio">{filas.filter(f => f.estado === 'nuevo').map(f => <li key={f.id}><b>{f.tema}:</b> {f.nuevo}</li>)}</ul>
        </div>}
        {extras.length > 0 && <div className="space-y-1">
          <p className="text-sm font-medium text-texto-fuerte">Se agrega a Información extra</p>
          <ul className="space-y-1 text-sm text-texto-medio">{extras.map((x, i) => <li key={i}>
            <b>{x.titulo}</b> <span className="text-xs text-texto-tenue">({x.siempre ? 'la IA lo lee siempre' : `cuando preguntan por ${x.palabras || x.titulo}`})</span>: {x.texto}</li>)}</ul>
        </div>}
        {filas.some(f => f.estado === 'igual') && <p className="text-xs text-texto-tenue">Ya estaba igual en Mi IA: {lista(filas.filter(f => f.estado === 'igual').map(f => f.tema))}.</p>}
        <p className="text-xs text-texto-tenue">Al guardar, tus Políticas viejas quedan vacías: todo vive en Mi IA. Lo puedes corregir después en cada tarjeta.</p>
        <details className="text-xs text-texto-tenue">
          <summary className="cursor-pointer">Ver mis Políticas como estaban</summary>
          <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-suave p-3 text-texto-medio">{pase.politicas}</pre>
        </details>
        {error && <p className="text-sm text-problema-texto">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCerrar} className="px-3 py-2 rounded-lg text-sm text-texto-tenue hover:text-texto">Cancelar</button>
          <button type="button" onClick={guardar} disabled={guardando} className="px-4 py-2 rounded-lg bg-principal text-sobre-principal text-sm disabled:opacity-50">
            {guardando ? 'Guardando…' : 'Guardar en Mi IA'}</button>
        </div>
      </div>
    </div>
  )
}

// ── componente ───────────────────────────────────────────────────────────────
export default function MiIA({ inicial = null, frenosInicial = null }: { inicial?: unknown; frenosInicial?: unknown }) {
  useVistoNuevo('mi_ia')   // al entrar se quita la marca «Nuevo» de los menús
  const fr = useFrenos(frenosInicial)   // 27-11: un solo estado de frenos para las dos tarjetas y los compartidos
  const [datos, setDatos] = useState<{ miIA: Config | null; pais: string; texto: { preguntas: string; mensajes: string } | null; iaAuto: string | null; msgAuto?: boolean | null; msgPronto?: boolean; msgSoloSeguro?: boolean; iaTodo?: boolean; msgTodo?: boolean; politicas?: boolean; pruebas?: { preguntas: number; mensajes: number; sugerir?: number; politicas?: number } | null } | null>(null)
  const [c, setC] = useState<Config>({ version: 1 })
  const [sug, setSug] = useState<Sugerencia | null>(null)
  const [sugeridos, setSugeridos] = useState<string[]>([])
  const [sugiriendo, setSugiriendo] = useState(false)
  const sugerir = async (empezar: boolean) => {
    setSugiriendo(true); setError(null)
    const r = await fetch('/api/mi-ia/sugerir', { method: 'POST' }); const d = await r.json().catch(() => ({}))
    setSugiriendo(false)
    if (!r.ok) { setError(d.error ?? 'No se pudo sugerir'); return }
    // 12-11: tope de 3 por día; se descuenta aquí para no recargar (recargar pisaría lo sugerido).
    setDatos(x => x?.pruebas?.sugerir != null ? { ...x, pruebas: { ...x.pruebas, sugerir: Math.max(0, x.pruebas.sugerir - 1) } } : x)
    const { nueva, temas } = mezclar(c, d.sugerido ?? {})
    setSug(d); setC(nueva); setSugeridos(temas)
    // Arranca en el primer tema sugerido (o el primero que falte): revisar y dar Siguiente lo guarda.
    const ruta1 = empezar ? TODOS : PASOS.map((p, i) => temas.includes(p.id) || !p.lleno(nueva) ? i : -1).filter(i => i >= 0)
    if (empezar || temas.length) recorrer(ruta1.length ? ruta1 : TODOS)
  }
  const [paso, setPaso] = useState<number | null>(null)     // null = página; n = pantalla del cuestionario
  const [ruta, setRuta] = useState<number[]>(TODOS)         // las pantallas de este recorrido (todas, o solo las que faltan)
  const recorrer = (r: number[]) => { setRuta(r); setUnaSola(false); setPaso(r[0]) }
  const [, setUnaSola] = useState(false)   // (11-11: ya no cambia la pantalla; se navega igual entre todos los temas)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [verTexto, setVerTexto] = useState(false)
  const [pase, setPase] = useState<Pase | null>(null)
  const [pasando, setPasando] = useState(false)
  const pasarPoliticas = async () => {
    setPasando(true); setError(null)
    const r = await fetch('/api/mi-ia/politicas', { method: 'POST' }); const d = await r.json().catch(() => ({}))
    setPasando(false)
    if (!r.ok) { setError(d.error ?? 'No se pudieron leer tus Políticas'); return }
    setPase(d)
  }

  const primera = usePrimera(inicial as any)   // eslint-disable-line @typescript-eslint/no-explicit-any -- 12-11 (rapidez): la primera carga viene en el HTML
  const cargar = async () => {
    let d = primera()
    if (!d) {
      const r = await fetch('/api/mi-ia'); d = await r.json()
      if (!r.ok) { setError(d!.error ?? 'No se pudo cargar'); return }
    }
    setDatos(d); if (d.miIA) setC(d.miIA); setSugeridos([])
    ultimoGuardado.current = d.miIA ? JSON.stringify(d.miIA) : null
    corrBase.current = textoCorrecciones(d.miIA)
  }
  useEffect(() => { cargar() }, [])
  // Desde las recomendaciones de la prueba (09-11): abre el tema de Mi IA que hay que mejorar ('*' = todos).
  const abrirTema = (id: string) => {
    if (id === '*') recorrer(TODOS)
    else { const i = PASOS.findIndex(p => p.id === id); if (i >= 0) { setRuta(TODOS); setUnaSola(true); setPaso(i) } }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // 11-11 (el dueño: "demora al pasar de tema"): sin cambios no se guarda nada, y los guardados van en fila (uno detrás
  // de otro) para que uno lento no pise al siguiente.
  const ultimoGuardado = useRef<string | null>(null)
  // 02-12: la lista «Correcciones de mi equipo» tal como se cargó. Va con cada guardado para que el servidor no borre las
  // reglas aprendidas después (en una prueba o con «Corregir a la IA») y devuelve la lista que quedó, que pasa a ser la base.
  const corrBase = useRef<string | null>(null)
  const [dir, setDir] = useState<'adelante' | 'atras'>('adelante')
  const [guardadoOk, setGuardadoOk] = useState(false)
  const timerOk = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tarjeta = useRef<HTMLDivElement>(null)
  const colaGuardar = useRef<Promise<boolean>>(Promise.resolve(true))
  // 12-11 (BUG: «llené Pago, Envío… y siguen faltando»): el tema por el que se pasa deja de ser «sugerido» AL INSTANTE
  // (ref), no cuando termina de guardarse. Antes, pasando rápido de tema, el guardado siguiente todavía lo veía como
  // sugerido sin revisar y lo borraba. El ref evita además leer una lista vieja desde un render anterior.
  const sugeridosRef = useRef<string[]>([])
  sugeridosRef.current = sugeridos
  const guardar = (): Promise<boolean> => {
    // Lo sugerido de los temas por los que todavía no pasó (Siguiente/Guardar) NO se guarda: solo se propone.
    const actual = paso !== null ? PASOS[paso].id : null
    if (actual && sugeridosRef.current.includes(actual)) {
      sugeridosRef.current = sugeridosRef.current.filter(t => t !== actual)
      setSugeridos(sugeridosRef.current)
    }
    const pendientes = sugeridosRef.current
    const cuerpo: Config = { ...c }
    for (const t of pendientes) delete (cuerpo as unknown as Record<string, unknown>)[t]
    if (datos?.miIA) for (const t of pendientes) if ((datos.miIA as unknown as Record<string, unknown>)[t] !== undefined) (cuerpo as unknown as Record<string, unknown>)[t] = (datos.miIA as unknown as Record<string, unknown>)[t]
    const json = JSON.stringify(cuerpo)
    if (json === ultimoGuardado.current) return colaGuardar.current
    setGuardando(true); setError(null)
    const p = colaGuardar.current.then(async () => {
      const r = await fetch('/api/mi-ia', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...cuerpo, correccionesBase: corrBase.current }) }).catch(() => null)
      const d = await r?.json().catch(() => ({}))
      setGuardando(false)
      if (!r?.ok) { setError(d?.error ?? 'No se pudo guardar (revisa tu conexión)'); return false }
      ultimoGuardado.current = json
      if (d?.correcciones !== undefined) {
        corrBase.current = d.correcciones
        // Se sumaron reglas aprendidas mientras el formulario estaba abierto: se muestran sin recargar.
        if (d.correcciones !== textoCorrecciones(cuerpo)) setC(prev => conCorrecciones(prev, d.correcciones))
      }
      setGuardadoOk(true)
      if (timerOk.current) clearTimeout(timerOk.current)
      timerOk.current = setTimeout(() => setGuardadoOk(false), 1800)
      return true
    })
    colaGuardar.current = p
    return p
  }
  // 11-11 (el dueño): moverse entre temas con un toque (barra de temas, Anterior / Siguiente con su nombre). Al moverse se
  // guarda el tema actual; null = volver a la página de Mi IA.
  // Entre temas se pasa al instante y se guarda por detrás; si no se pudo guardar, vuelve al tema con el aviso.
  // 12-11 (el dueño: "no debería dejarlo salir hasta que revise y complete los temas"): con temas que llenó el sistema y
  // nadie revisó NO se sale (lo lleva al primero); con temas vacíos avisa cuáles y deja «Salir igual» (para volver otro día).
  const [freno, setFreno] = useState<{ tipo: 'revisar' | 'vacios'; temas: string[] } | null>(null)
  const ir = async (destino: number | null, salirIgual = false) => {
    if (destino === null) {
      const actualId = paso !== null ? PASOS[paso].id : null
      const sinRevisar = sugeridosRef.current.filter(t => t !== actualId)
      if (sinRevisar.length) {
        setFreno({ tipo: 'revisar', temas: sinRevisar })
        return ir(PASOS.findIndex(p => p.id === sinRevisar[0]))
      }
      const vacios = PASOS.filter(p => !p.lleno(c)).map(p => p.id)
      if (vacios.length && !salirIgual) {
        setFreno({ tipo: 'vacios', temas: vacios })
        if (paso !== null && !vacios.includes(PASOS[paso].id)) return ir(PASOS.findIndex(p => p.id === vacios[0]))
        return
      }
      setFreno(null)
      if (!(await guardar())) return
      setPaso(null); setUnaSola(false); cargar()
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    const desde = paso
    const g = guardar()
    const r = ruta.includes(destino) ? ruta : TODOS
    if (r !== ruta) setRuta(r)
    setDir(desde === null || r.indexOf(destino) > r.indexOf(desde) ? 'adelante' : 'atras')
    setPaso(destino)
    // Solo sube si el comienzo del tema quedó fuera de la vista (no salta cuando ya se ve).
    requestAnimationFrame(() => {
      const top = tarjeta.current?.getBoundingClientRect().top
      if (top !== undefined && top < 8) tarjeta.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    })
    if (!(await g) && desde !== null) { setDir('atras'); setPaso(desde) }
  }
  useEffect(() => {
    if (paso !== null) document.getElementById(`tema-${PASOS[paso].id}`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [paso])
  // Si cierra la pestaña con temas sugeridos sin revisar, el navegador pregunta (esos temas todavía no están guardados).
  useEffect(() => {
    if (paso === null || !sugeridos.length) return
    const avisar = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [paso, sugeridos.length])
  // El aviso de freno se va solo cuando ya no queda nada de lo que avisaba.
  useEffect(() => {
    if (!freno) return
    const quedan = freno.tipo === 'revisar' ? freno.temas.filter(t => sugeridos.includes(t)) : freno.temas.filter(t => !PASOS.find(p => p.id === t)!.lleno(c))
    if (!quedan.length) setFreno(null)
    else if (quedan.length !== freno.temas.length) setFreno({ ...freno, temas: quedan })
  }, [freno, sugeridos, c])

  if (error && !datos) return <div className="rounded-xl border border-problema-linea bg-problema-fondo p-4 text-sm text-problema-texto">{error}</div>
  if (!datos) return <p className="text-sm text-texto-tenue">Cargando…</p>

  const aviso = <p className="text-xs text-texto-tenue">Esto lo usa la IA en <b>Preguntas</b> y en <b>Mensajes</b>.</p>

  // Cuestionario
  if (paso !== null) {
    const p = PASOS[paso]
    const pos = Math.max(0, ruta.indexOf(paso)), ultimo = pos === ruta.length - 1
    const anterior = pos > 0 ? ruta[pos - 1] : null, proximo = ultimo ? null : ruta[pos + 1]
    const recorrido = ruta.length < PASOS.length   // «Continuar» con solo los que faltan
    // 11-11 (el dueño): sin «Cancelar» (confundía: solo descartaba el tema actual). Si cambió algo de este tema y se
    // arrepiente, «Deshacer cambios de este tema» lo deja como está guardado.
    const guardadoTema = (() => { try { return ultimoGuardado.current ? (JSON.parse(ultimoGuardado.current) as Record<string, unknown>)[p.id] : undefined } catch { return undefined } })()
    const actualTema = (c as unknown as Record<string, unknown>)[p.id]
    const cambiado = !sugeridos.includes(p.id) && JSON.stringify(actualTema ?? null) !== JSON.stringify(guardadoTema ?? null)
    const deshacer = () => setC(prev => {
      const n = { ...prev } as unknown as Record<string, unknown>
      if (guardadoTema === undefined) delete n[p.id]; else n[p.id] = guardadoTema
      return n as unknown as Config
    })
    return (
      <div className="max-w-3xl space-y-3">
        {/* Todos los temas a la vista: tocar uno guarda el actual y salta a ese. */}
        <nav aria-label="Temas de Mi IA" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
          {PASOS.map((t, i) => {
            // 12-11: lo que llenó el sistema y nadie revisó NO sale con ✓: punto azul «por revisar».
            const revisar = sugeridos.includes(t.id) && !(i === paso)
            const ok = t.lleno(c) && !revisar, actual = i === paso
            return (
              <button key={t.id} id={`tema-${t.id}`} type="button" onClick={() => !actual && ir(i)}
                aria-current={actual ? 'step' : undefined} title={revisar ? 'Lo llené con lo que ya respondes: pasa por aquí para revisarlo' : undefined}
                className={`shrink-0 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition disabled:opacity-60 ${
                  actual ? 'border-principal bg-principal text-sobre-principal shadow-sm'
                  : revisar ? 'border-info-linea-media bg-info-fondo text-info-texto-fuerte hover:bg-info-fondo-fuerte'
                  : ok ? 'border-linea bg-tarjeta text-texto-medio hover:border-linea-fuerte'
                  : 'border-atencion-linea-media bg-atencion-fondo text-atencion-texto-fuerte hover:bg-atencion-fondo-fuerte'}`}>
                {ok || (actual && t.lleno(c)) ? <span className={actual ? 'text-sobre-principal-bien' : 'text-bien-texto-suave'}>✓</span>
                  : revisar ? <span className="h-1.5 w-1.5 rounded-full bg-info-vivo" aria-label="por revisar" />
                  : <span className="h-1.5 w-1.5 rounded-full bg-atencion-vivo" aria-label="falta" />}
                {t.tema}
              </button>
            )
          })}
        </nav>
        {sugeridos.filter(t => t !== p.id).length > 0 && !freno && (
          <p className="flex items-center gap-1.5 text-xs text-info-texto-medio"><span className="h-1.5 w-1.5 rounded-full bg-info-vivo" aria-hidden="true" />
            Los temas en azul los llené con lo que ya respondes: pasa por cada uno para revisarlo y guardarlo.</p>
        )}
        {freno && (
          <div role="alert" className={`aparecer flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border px-3 py-2 text-sm ${freno.tipo === 'revisar' ? 'border-info-linea bg-info-fondo text-info-texto-fuerte' : 'border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte'}`}>
            <span className="min-w-0 flex-1">
              {freno.tipo === 'revisar'
                ? <>Antes de salir revisa {freno.temas.length === 1 ? 'el tema' : `los ${freno.temas.length} temas`} que llené con lo que ya respondes: <b>{freno.temas.map(t => PASOS.find(x => x.id === t)!.tema).join(', ')}</b>. Si está bien, solo pasa al siguiente.</>
                : <>Te {freno.temas.length === 1 ? 'falta 1 tema' : `faltan ${freno.temas.length} temas`} para poder encender la IA: <b>{freno.temas.map(t => PASOS.find(x => x.id === t)!.tema).join(', ')}</b>.</>}
            </span>
            {freno.tipo === 'vacios' && (
              <button type="button" onClick={() => ir(null, true)} className="shrink-0 text-xs font-medium underline underline-offset-2">Salir igual y completar después</button>
            )}
          </div>
        )}
        <div ref={tarjeta} className="scroll-mt-4 overflow-x-clip rounded-xl border border-linea bg-tarjeta shadow-sm">
          {/* Avance: una rayita por tema del recorrido (la actual más oscura); se llena con transición. */}
          <div className="flex gap-1 px-5 pt-4" aria-hidden="true">
            {ruta.map((t, i) => (
              <span key={t} className={`h-1 flex-1 rounded-full transition-colors duration-300 ${i < pos ? 'bg-punto' : i === pos ? 'bg-principal' : 'bg-relleno-fuerte'}`} />
            ))}
          </div>
          <div className="space-y-4 p-5 pt-3">
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs text-texto-tenue">{p.tema} · {pos + 1} de {ruta.length}{recorrido ? ' que faltan' : ''}</p>
              <span className="h-4 shrink-0 text-xs" aria-live="polite">
                {guardando ? <span className="aparecer text-texto-apagado">Guardando…</span>
                  : guardadoOk ? <span className="aparecer text-bien-texto-suave">Guardado ✓</span> : null}
              </span>
            </div>
            <div key={paso} className={`space-y-4 ${dir === 'adelante' ? 'tema-adelante' : 'tema-atras'}`}>
              <h2 className="-mt-3 text-lg font-semibold text-texto-fuerte">{p.titulo}</h2>
              {sugeridos.includes(p.id) && sug && <p className="rounded-lg bg-info-fondo px-3 py-2 text-xs text-info-texto-medio">
                Sugerido de lo que ya respondes ({ddmm(sug.fecha)}). Revísalo y cámbialo si hace falta; se guarda al pasar a otro tema.</p>}
              {/* 12-11: la diferencia entre fuentes que la IA ya resolvió, solo en su tema y en una línea. */}
              {sugeridos.includes(p.id) && sug?.avisos.filter(a => a.tema === p.id).map((a, i) => (
                <p key={i} className="-mt-2 flex gap-1.5 text-xs text-texto-tenue"><span aria-hidden="true">ℹ︎</span><span>{a.texto}</span></p>
              ))}
              <Pantalla id={p.id} c={c} set={f => setC(f)} pais={datos.pais} />
            </div>
            {error && <p className="aparecer rounded-lg bg-problema-fondo px-3 py-2 text-sm text-problema-texto">{error}</p>}
            {cambiado && (
              <button type="button" onClick={deshacer}
                className="aparecer inline-flex items-center gap-1 text-xs text-texto-tenue underline-offset-2 hover:text-texto hover:underline">
                <span aria-hidden="true">↺</span> Deshacer cambios de este tema</button>
            )}
          </div>
          {/* Botones siempre a mano: quedan pegados abajo de la pantalla mientras el tema es largo. */}
          <div className="sticky bottom-0 z-10 flex items-center gap-2 rounded-b-xl border-t border-linea-suave bg-tarjeta/95 px-3 py-3 backdrop-blur sm:px-5">
            {anterior !== null ? (
              <button type="button" onClick={() => ir(anterior)} title={`Volver a ${PASOS[anterior].tema}`}
                className="inline-flex h-10 min-w-0 items-center gap-1.5 rounded-lg border border-linea-control bg-tarjeta px-3 text-sm text-texto-medio transition hover:bg-suave active:scale-[0.98]">
                <span aria-hidden="true">←</span><span className="hidden truncate sm:inline">{PASOS[anterior].tema}</span><span className="sm:hidden">Atrás</span></button>
            ) : <span className="hidden sm:block" />}
            <div className="ml-auto flex min-w-0 items-center gap-2">
              {proximo !== null && (
                <button type="button" onClick={() => ir(null)} disabled={guardando} title="Guarda lo que cambiaste y vuelve a Mi IA"
                  className="h-10 shrink-0 rounded-lg border border-linea-control bg-tarjeta px-3 text-sm text-texto-medio transition hover:bg-suave active:scale-[0.98] disabled:opacity-50">
                  <span className="hidden sm:inline">Guardar y salir</span><span className="sm:hidden">Salir</span></button>
              )}
              <button type="button" onClick={() => ir(proximo)}
                className="inline-flex h-10 min-w-0 items-center gap-1.5 rounded-lg bg-principal px-4 text-sm font-medium text-sobre-principal transition hover:bg-principal-fuerte active:scale-[0.98]">
                {proximo !== null ? <><span className="truncate">{PASOS[proximo].tema}</span><span aria-hidden="true">→</span></> : 'Guardar y terminar'}</button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Primera vez
  if (!datos.miIA) return (
    <div className="max-w-xl rounded-xl border border-linea bg-tarjeta p-5 shadow-sm space-y-3">
      <h2 className="text-lg font-semibold text-texto-fuerte">Configura tu IA</h2>
      <p className="text-sm text-texto-suave">Unos 4 minutos: {PASOS.length} pantallas cortas sobre cómo trabajas (envío, pago, tono, límites). Con eso la IA responde como tú en Preguntas y en Mensajes.</p>
      {error && <p className="text-sm text-problema-texto">{error}</p>}
      <button type="button" onClick={() => sugerir(true)} disabled={sugiriendo} className="w-full px-4 py-2 rounded-lg bg-principal text-sobre-principal text-sm disabled:opacity-50">
        {sugiriendo ? 'Leyendo tus respuestas y descripciones… (unos segundos)' : 'Empezar con lo que ya respondo (recomendado)'}</button>
      <p className="text-xs text-texto-tenue -mt-1">Lee tus últimas respuestas y lo que repites en tus descripciones, y te propone cada tema. Tú lo revisas.</p>
      <button type="button" onClick={() => recorrer(TODOS)} disabled={sugiriendo} className="w-full px-4 py-2 rounded-lg border border-linea-control text-sm">Empezar vacío</button>
    </div>
  )


  // Página Mi IA (el título lo pone la página o la pestaña: aquí no se repite)
  const n = lleno(c)
  const faltan = PASOS.map((p, i) => p.lleno(c) ? -1 : i).filter(i => i >= 0)
  const nuevosMsg = temasFaltanMensajes(c)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {aviso}
        <span className={`text-xs px-2 py-1 rounded-full ${n === PASOS.length ? 'bg-listo-fondo text-listo-texto-medio' : 'bg-atencion-fondo text-atencion-texto-medio'}`}>
          {Math.round((n / PASOS.length) * 100)}% completa</span>
      </div>
      {/* 21-11: lo que pide Mensajes (datos para pagar, embalaje, contacto de retiro). Sin Mi IA guardado no se muestra: ya sale en «te faltan». */}
      {c.actualizado && nuevosMsg.length > 0 && !datos.msgPronto && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-info-linea bg-info-fondo px-4 py-3">
          <p className="text-sm text-info-texto-fuerte"><b>Para la IA en Mensajes falta{nuevosMsg.length === 1 ? '' : 'n'}:</b> {lista(nuevosMsg.map(t => t.tema))}. Se contesta{nuevosMsg.length === 1 ? '' : 'n'} en «{nuevosMsg[0].ir === 'ubicacion' ? 'Ubicación y retiro' : 'Después de la compra'}».</p>
          <button type="button" onClick={() => abrirTema(nuevosMsg[0].ir)} className="px-4 py-2 rounded-lg bg-principal text-sobre-principal text-sm">Completarlo →</button>
        </div>
      )}
      {faltan.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-atencion-linea bg-atencion-fondo px-4 py-3">
          <p className="text-sm text-atencion-texto-fuerte">Te {faltan.length === 1 ? 'falta 1 tema' : `faltan ${faltan.length} temas`}: <b>{lista(faltan.map(i => PASOS[i].tema))}</b></p>
          <button type="button" onClick={() => recorrer(faltan)} className="px-4 py-2 rounded-lg bg-principal text-sobre-principal text-sm">Continuar →</button>
        </div>
      )}
      {pase && <PasarPoliticas c={c} pase={pase} correccionesBase={corrBase.current} onCerrar={() => setPase(null)} onListo={() => { setPase(null); cargar() }} />}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {PASOS.map((p, i) => {
          const ok = p.lleno(c), r = ok ? resumen(p.id, c) : ''
          return <button key={p.id} type="button" onClick={() => { setRuta(TODOS); setUnaSola(true); setPaso(i) }}
            className={`text-left rounded-xl border px-4 py-3 hover:border-linea-fuerte ${ok ? 'border-linea bg-tarjeta' : 'border-dashed border-atencion-linea-media bg-atencion-fondo/40'}`}>
            <p className="text-sm font-medium text-texto-fuerte">{p.tema}</p>
            <p className={`text-xs mt-0.5 ${ok ? 'text-texto-suave' : 'text-atencion-texto-medio'}`}>{ok ? (r || 'Completo') : 'Falta: toca para completarlo'}</p>
          </button>
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" onClick={() => recorrer(TODOS)} className="text-sm text-info-texto">Revisar todo paso a paso</button>
        {n < PASOS.length && <button type="button" onClick={() => sugerir(false)} disabled={sugiriendo || datos.pruebas?.sugerir === 0} className="text-sm text-info-texto disabled:opacity-50">
          {sugiriendo ? 'Leyendo tus respuestas…' : 'Sugerir lo que falta desde mis respuestas'}
          {!sugiriendo && datos.pruebas?.sugerir != null && <span className="ml-1 text-xs text-texto-apagado">({datos.pruebas.sugerir === 1 ? 'te queda 1 hoy' : `te quedan ${datos.pruebas.sugerir} hoy`})</span>}</button>}
        {datos.texto && <button type="button" onClick={() => setVerTexto(v => !v)} className="text-sm text-texto-tenue">{verTexto ? 'Ocultar' : 'Ver'} cómo lo lee la IA (solo tú)</button>}
      </div>
      {sug && !sugeridos.length && <p className="text-xs text-texto-tenue">No encontré nada claro para los temas que faltan.</p>}
      {error && <p className="text-sm text-problema-texto">{error}</p>}
      {verTexto && datos.texto && <pre className="whitespace-pre-wrap rounded-xl border border-linea bg-suave p-4 text-xs text-texto-medio">{datos.texto.mensajes}</pre>}
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0 items-start">
      <Prueba tipo="preguntas" encendida={datos.iaAuto === null ? null : datos.iaAuto === 'real'} todo={!!datos.iaTodo} onCambio={cargar} abrir={abrirTema}
        quedan={datos.pruebas ? datos.pruebas.preguntas : null} faltan={faltan.map(i => PASOS[i].tema)} fr={fr} />
      {datos.msgPronto ? (
        <div className="rounded-xl border border-dashed border-linea-control bg-suave/60 p-4 space-y-2" aria-disabled="true">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-texto-tenue">Mensajes</p>
            <span className="rounded-full bg-relleno-fuerte px-2 py-0.5 text-xs font-medium text-texto-suave">Próximamente</span>
          </div>
          <p className="text-sm text-texto-tenue">Las respuestas automáticas en Mensajes (después de la venta) las estamos afinando. Por ahora la IA responde sola en <b>Preguntas</b>; en Mensajes puedes seguir usando «Proponer con IA».</p>
          <button type="button" disabled className="w-full cursor-not-allowed rounded-lg border border-linea bg-tarjeta px-4 py-2 text-sm text-texto-apagado">Encender en Mensajes</button>
        </div>
      ) : (
      <Prueba tipo="mensajes" encendida={datos.msgAuto ?? null} todo={!!datos.msgTodo} soloSeguro={!!datos.msgSoloSeguro} onCambio={cargar} abrir={abrirTema}
        quedan={datos.pruebas ? datos.pruebas.mensajes : null} faltan={[...faltan.map(i => PASOS[i].tema), ...nuevosMsg.map(t => t.tema)]} nuevos={nuevosMsg} fr={fr} />
      )}
      </div>
      {(datos.iaAuto === 'real' || datos.msgAuto === true) && <FrenosCompartidos fr={fr} />}
    </div>
  )
}
