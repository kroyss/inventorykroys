// Captura recortada a la zona que importa (22-12-2026): así se lee en el teléfono y no se muestra lo que sobra. `m` y `d`
// son la zona [x, y, ancho, alto] en píxeles de la captura (1360 × 860) para teléfono y computadora. Solo CSS.
import type { CSSProperties } from 'react'

export type Zona = readonly [number, number, number, number]
const ANCHO = 1360
const vars = (k: 'm' | 'd', [x, y, w, h]: Zona) => ({
  [`--a${k}`]: `${w} / ${h}`, [`--w${k}`]: `${ANCHO / w * 100}%`, [`--l${k}`]: `${-x / w * 100}%`, [`--t${k}`]: `${-y / h * 100}%`,
})

export default function Recorte({ img, alt, m, d }: { img: string; alt: string; m: Zona; d: Zona }) {
  return (
    <picture style={{ ...vars('m', m), ...vars('d', d), maxWidth: d[2] < 700 ? d[2] : undefined } as CSSProperties}
      className="relative mx-auto block w-full overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-lg shadow-neutral-900/5 [aspect-ratio:var(--am)] sm:[aspect-ratio:var(--ad)]">
      <source srcSet={`${img}.webp`} type="image/webp" />
      <img src={`${img}.png`} alt={alt} width={1360} height={860} loading="lazy" decoding="async"
        className="absolute left-[var(--lm)] top-[var(--tm)] h-auto w-[var(--wm)] max-w-none sm:left-[var(--ld)] sm:top-[var(--td)] sm:w-[var(--wd)]" />
    </picture>
  )
}
