'use client'
import { useEffect, useState } from 'react'
import { comun } from '@/lib/comun'

/** Avisa a <UsoIA /> que se pidió un borrador (para que actualice el contador). */
export const avisarUsoIA = () => window.dispatchEvent(new Event('uso-ia'))

/** Lo que cuesta cada botón, en créditos (ver cupoIA en lib/ia.ts). */
export const CREDITOS_TXT = '1 crédito'
export const CREDITOS_WEB_TXT = 'hasta 4 créditos'
const AYUDA_CREDITOS = 'Cada «Proponer con IA» usa 1 crédito, se use o no la respuesta. Las respuestas parecidas y las rápidas no gastan créditos.'
/** Cómo funcionan (mig. 234): los del plan vencen y los guardados no (clientes), o tope por mes (la propietaria). */
const ayuda = (u: { renueva?: string }) =>
  `${AYUDA_CREDITOS}${u.renueva ? ` Tus créditos ${u.renueva}.` : ''}`

/** Créditos de IA: el cliente ve su saldo (el detalle, al pasar el mouse); la propietaria, "usados de su tope del mes";
 *  el dueño de la plataforma (sin límite) ve además lo que costaron. */
export function UsoIA() {
  const [uso, setUso] = useState<{ total?: number; creditos: number; limite: number | null; quedan?: number | null; periodo?: 'saldo' | 'mes'; renueva?: string } | null>(null)
  useEffect(() => {
    let vivo = true
    // Al abrir va junto con los pedidos comunes (lib/comun.ts, 12-11); después de usar la IA, fresco.
    comun<NonNullable<typeof uso>>('ia_uso').then(d => { if (vivo) setUso(d) })
    const cargar = () => comun<NonNullable<typeof uso>>('ia_uso', { fresco: true }).then(d => { if (vivo) setUso(d) })
    window.addEventListener('uso-ia', cargar)
    return () => { vivo = false; window.removeEventListener('uso-ia', cargar) }
  }, [])
  if (!uso) return null
  if (uso.limite !== null) {
    const quedan = uso.quedan ?? Math.max(0, uso.limite - uso.creditos)
    // En ámbar desde que queda el 10% de lo recibido (09-11, el dueño).
    const ambar = quedan <= 0 ? 'text-problema-texto' : quedan <= uso.limite * 0.1 ? 'text-atencion-texto' : 'text-texto-tenue'
    if (uso.periodo === 'saldo') return (
      <span className={`text-xs whitespace-nowrap ${ambar}`} title={ayuda(uso)}>
        Créditos IA: te quedan <b className="num">{quedan.toLocaleString('de-DE')}</b>
      </span>
    )
    return (
      <span className={`text-xs whitespace-nowrap ${ambar}`} title={ayuda(uso)}>
        Créditos IA: <b className="num">{uso.creditos}</b> de {uso.limite} · te quedan <b className="num">{quedan}</b>
      </span>
    )
  }
  // Sin límite y sin costo (el costo solo llega al dueño de la plataforma): solo los créditos usados.
  if (uso.total === undefined) {
    return (
      <span className="text-xs text-texto-tenue whitespace-nowrap" title={ayuda(uso)}>
        Créditos IA usados este mes: <b className="text-texto num">{uso.creditos}</b>
      </span>
    )
  }
  const total = uso.total
  return (
    <span className="text-xs text-texto-tenue whitespace-nowrap" title={`Costo de la IA este mes. ${AYUDA_CREDITOS}`}>
      IA este mes: <b className="text-texto num">${total.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: total > 0 && total < 0.995 ? 4 : 2 })}</b>
      {' '}· {uso.creditos} crédito{uso.creditos === 1 ? '' : 's'}
    </span>
  )
}

export interface Sugerencia { pregunta: string; respuesta: string; parecido: number; mismaPublicacion?: boolean; titulo?: string | null }

/** Lo que ya respondiste a algo parecido (gratis, sin IA), en UNA fila de chips compactos:
 *  el texto completo y la pregunta original salen al pasar el mouse; un clic y queda en el cuadro. */
export function Sugerencias({ lista, onUsar, etiqueta }: { lista: Sugerencia[]; onUsar: (texto: string) => void; etiqueta: string }) {
  if (!lista.length) return null
  return (
    <div className="flex items-center gap-1.5 min-w-0">
      <span className="text-xs text-texto-apagado shrink-0" title="Respuestas tuyas a preguntas parecidas · gratis, sin IA">{etiqueta}</span>
      <div className="flex gap-1.5 min-w-0 overflow-x-auto [scrollbar-width:none] md:flex-wrap md:overflow-visible">
        {lista.map((s, i) => (
          <button key={i} type="button" onClick={() => onUsar(s.respuesta)}
            title={`${s.respuesta}\n\n— a “${s.pregunta}”${s.mismaPublicacion ? ' (misma publicación)' : s.titulo ? ` (${s.titulo})` : ''} · ${Math.round(s.parecido * 100)}% parecida`}
            className="shrink-0 max-w-[16rem] truncate px-2.5 py-1 text-xs rounded-full border border-marca-linea bg-marca-fondo/60 text-texto-medio hover:border-marca-linea-fuerte hover:bg-marca-fondo-fuerte transition-colors">
            {s.mismaPublicacion && <span className="text-marca-texto">● </span>}{s.respuesta}
          </button>
        ))}
      </div>
    </div>
  )
}
