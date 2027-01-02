'use client'

// Las conexiones de Redes en una línea (29-12): la bandeja va primero. Cada red dice si anda bien; lo que hay que atender
// sale con su motivo y «Ver». Las tarjetas completas (conectar, desconectar, historial) se abren con «Conexiones».
import type { EstadoMeta } from '@/lib/metaMensajes'
import { nombreNumero } from '@/lib/nombreNumero'
import type { EstadoWA } from '@/lib/whatsapp'

const PUNTO = { bien: 'bg-bien-vivo', atento: 'bg-atencion-vivo', mal: 'bg-problema-solido', nada: 'bg-relleno-intenso' } as const
type Nivel = keyof typeof PUNTO

/** Lo que hay que atender de las conexiones, lo más grave primero. */
export function problemasConexion(meta: EstadoMeta | null, wa: EstadoWA | null) {
  const p: { nivel: 'mal' | 'atento'; texto: string }[] = []
  for (const n of wa?.numeros ?? []) {
    const q = nombreNumero(n)
    if (n.estado === 'desconectado') p.push({ nivel: 'mal', texto: `WhatsApp ${q} se desconectó: sus mensajes no llegan aquí.` })
    else if (n.vence_en_dias !== null) p.push({ nivel: 'atento', texto: `El permiso de WhatsApp ${q} ${n.vence_en_dias > 0 ? `vence en ${n.vence_en_dias} día${n.vence_en_dias === 1 ? '' : 's'}` : 'venció'}.` })
    if (n.estado === 'limitado') p.push({ nivel: 'atento', texto: n.estado_detalle ?? `Meta limitó WhatsApp ${q}.` })
    if (n.plantilla_aviso) p.push({ nivel: 'atento', texto: n.plantilla_aviso })
    if (n.historial && (n.historial.estado === 'error' || (n.historial.error && n.historial.reintentable))) p.push({ nivel: 'atento', texto: `No se pudo traer todo el historial de WhatsApp ${q}.` })
  }
  for (const g of meta?.paginas ?? []) if (g.ig_cerrado) p.push({ nivel: 'atento', texto: `Instagram @${g.instagram ?? g.nombre} no entrega sus mensajes.` })
  if (meta?.error) p.push({ nivel: 'atento', texto: meta.error })
  return p.sort((a, b) => Number(b.nivel === 'mal') - Number(a.nivel === 'mal'))
}

export default function BarraConexiones({ meta, wa, abierta, onAlternar, onPlantillas }: {
  meta: EstadoMeta | null; wa: EstadoWA | null; abierta: boolean; onAlternar: () => void; onPlantillas: (() => void) | null
}) {
  const nums = wa?.numeros ?? [], pags = meta?.paginas ?? []
  const trayendo = nums.find(n => n.historial?.estado === 'trayendo' || n.historial?.estado === 'pedido')
  const nivelWA: Nivel = !nums.length ? 'nada' : nums.some(n => n.estado === 'desconectado') ? 'mal'
    : nums.some(n => n.estado === 'limitado' || n.plantilla_aviso || n.vence_en_dias !== null) ? 'atento' : 'bien'
  const conIG = pags.filter(p => p.instagram)
  const redes: { nombre: string; nivel: Nivel; detalle: string | null }[] = [
    { nombre: 'WhatsApp', nivel: nivelWA, detalle: !nums.length ? 'sin conectar' : trayendo ? `trayendo chats${trayendo.historial?.progreso ? ` ${trayendo.historial.progreso} %` : '…'}` : nums.length > 1 ? `${nums.length} números` : null },
    { nombre: 'Instagram', nivel: !conIG.length ? 'nada' : conIG.some(p => p.ig_cerrado) ? 'atento' : 'bien', detalle: conIG.length ? null : 'sin conectar' },
    { nombre: 'Messenger', nivel: pags.length ? 'bien' : 'nada', detalle: pags.length ? null : 'sin conectar' },
  ]
  const problemas = problemasConexion(meta, wa)
  const boton = 'min-h-9 shrink-0 rounded-lg border border-linea-control bg-tarjeta px-3 text-xs font-medium text-texto hover:bg-suave'
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-linea bg-tarjeta px-3 py-2">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {redes.map(r => (
            <li key={r.nombre} className="flex items-center gap-1.5 text-texto">
              <span className={`h-2 w-2 rounded-full ${PUNTO[r.nivel]}`} aria-hidden />{r.nombre}
              {r.detalle && <span className="text-xs text-texto-tenue">{r.detalle}</span>}
              <span className="sr-only">{{ bien: 'conectado', atento: 'necesita atención', mal: 'desconectado', nada: '' }[r.nivel]}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          {onPlantillas && <button onClick={onPlantillas} data-uso="redes_plantillas" className={boton}>Plantillas</button>}
          <button onClick={onAlternar} aria-expanded={abierta} data-uso="redes_conexiones" className={boton}>{abierta ? 'Ocultar conexiones' : 'Conexiones'}</button>
        </div>
      </div>
      {!abierta && problemas.length > 0 && (
        <div role="status" className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${problemas[0].nivel === 'mal' ? 'border-problema-linea bg-problema-fondo text-problema-texto-fuerte' : 'border-atencion-linea bg-atencion-fondo text-atencion-texto-fuerte'}`}>
          <span className="min-w-0 flex-1 basis-56">{problemas[0].texto}{problemas.length > 1 ? ` Y ${problemas.length - 1} aviso${problemas.length > 2 ? 's' : ''} más.` : ''}</span>
          <button onClick={onAlternar} className={boton}>Ver</button>
        </div>
      )}
    </div>
  )
}
