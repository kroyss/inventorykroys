'use client'
// Registrar una venta tras otra desde Por confirmar, sin cerrar la ventana (01-01-2027). Lo usan Ventas y Pagos ME.
import { useMemo, useState } from 'react'
import type { PorConfirmar as Fila } from '@/lib/porConfirmar'
import { faltan, mover, reanudar, type Cadena, type Hecha } from '@/lib/cadenaVentas'

/** Lo que el formulario necesita saber de la cadena. */
export interface CadenaForm {
  fila: Fila; pos: number; total: number; siguiente: string | null; ultima: Hecha | null
  onSaltar: () => void; onAnterior: (() => void) | null; onVer?: (id: number) => void
}

export function useCadena(datos: { filas: Fila[] } | null) {
  const [c, setC] = useState<Cadena<Fila> | null>(null)
  const vivas = useMemo(() => datos ? new Set(datos.filas.map(f => f.numero)) : null, [datos])
  const activa = !!c && !c.pausada
  const quedan = c ? faltan(c, vivas).length : 0

  /** Anota lo guardado y pasa a la próxima; `pausar`: se abrió su detalle. Devuelve si hay que dejar el formulario abierto. */
  const guardada = (v: { id: number; procesada: boolean } | undefined, pausar = false) => {
    if (!c) return false
    const x = { ...c, hechas: v ? [...c.hechas, { numero: c.filas[c.i].numero, ...v }] : c.hechas }
    const k = mover(x, 1, vivas)
    setC({ ...x, i: k < 0 ? x.i : k, pausada: pausar || k < 0 })
    return !pausar && k >= 0
  }
  const abrir = (numero: string, cola?: Fila[]) => {
    const filas = cola?.length ? cola : datos?.filas.filter(f => f.numero === numero) ?? []
    const i = filas.findIndex(f => f.numero === numero)
    setC(i < 0 ? null : { filas, i, hechas: [], pausada: false })
  }
  /** Se cerró la ventana: si no se registró nada no queda rastro; si no, la barra ofrece seguir. */
  const cerrar = () => setC(x => x && (x.hechas.length ? { ...x, pausada: true } : null))
  const seguir = () => {
    if (!c) return false
    const k = reanudar(c, vivas)
    if (k < 0) return false
    setC({ ...c, i: k, pausada: false })
    return true
  }
  const form = (onCierre: () => void, onVer?: (id: number) => void): CadenaForm | undefined => {
    if (!c || !activa) return undefined
    const sig = mover(c, 1, vivas), ant = mover(c, -1, vivas)
    return {
      fila: c.filas[c.i], pos: c.i + 1, total: c.filas.length, siguiente: sig < 0 ? null : c.filas[sig].numero, ultima: c.hechas.at(-1) ?? null,
      onSaltar: () => { if (sig >= 0) setC({ ...c, i: sig }); else { cerrar(); onCierre() } },
      onAnterior: ant < 0 ? null : () => setC({ ...c, i: ant }),
      onVer,
    }
  }
  return { numero: activa ? c!.filas[c!.i].numero : null, activa, pausada: !!c?.pausada, hechas: c?.hechas ?? [], quedan, abrir, guardada, cerrar, seguir, form, limpiar: () => setC(null) }
}

/** Al salir de la cadena: cuántas se registraron y «Seguir» con las que faltan. */
export function BarraCadena({ hechas, quedan, onSeguir, onCerrar }: { hechas: Hecha[]; quedan: number; onSeguir: () => void; onCerrar: () => void }) {
  const n = hechas.length, borradores = hechas.filter(h => !h.procesada).length
  return (
    <div role="status" className={`mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-4 py-2.5 text-sm ${quedan ? 'border-info-linea bg-info-fondo text-info-texto-fuerte' : 'border-bien-linea bg-bien-fondo text-bien-texto-fuerte'}`}>
      <span className="min-w-0 flex-1">
        <b>{quedan ? '' : '✓ Listo: '}{n === 1 ? 'registraste 1 venta' : `registraste ${n} ventas`}</b>
        {borradores > 0 && ` (${borradores} sin procesar todavía)`}
        {quedan > 0 && ` · ${quedan === 1 ? 'falta 1' : `faltan ${quedan}`}`}
      </span>
      {quedan > 0 && <button type="button" data-uso="ventas_cadena_seguir" onClick={onSeguir} className="btn-primary text-sm">Seguir →</button>}
      <button type="button" onClick={onCerrar} aria-label="Cerrar aviso" className="btn-ghost !px-2 !py-1">✕</button>
    </div>
  )
}
