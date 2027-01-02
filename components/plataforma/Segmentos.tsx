'use client'

/** Selector segmentado de Plataforma (14-11): el mismo control en Clientes, Comunicación, Ofertas e Interno.
 *  `n` = contador gris; `alerta` = contador rojo (algo por atender). En celular se desliza de lado. */
export type Segmento<K extends string> = { k: K; t: string; n?: number | null; alerta?: number | null }

export default function Segmentos<K extends string>({ items, valor, onCambio, etiqueta }: {
  items: Segmento<K>[]; valor: K; onCambio: (k: K) => void; etiqueta: string
}) {
  return (
    <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
      <div role="tablist" aria-label={etiqueta} className="inline-flex rounded-lg bg-relleno p-0.5">
        {items.map(s => (
          <button key={s.k} role="tab" aria-selected={valor === s.k} onClick={() => onCambio(s.k)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-sm transition-colors ${valor === s.k ? 'bg-tarjeta font-medium text-texto-fuerte shadow-sm' : 'text-texto-tenue hover:text-texto'}`}>
            {s.t}
            {s.alerta ? <span className="rounded-full bg-problema-vivo px-1.5 text-[11px] font-semibold leading-4 text-sobre-color">{s.alerta}</span>
              : s.n != null ? <span className="tabular-nums text-texto-apagado">{s.n}</span> : null}
          </button>
        ))}
      </div>
    </div>
  )
}
