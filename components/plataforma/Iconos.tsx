// Iconos de Plataforma (28-11, el dueño: nada de emojis como iconos). Trazo de 24×24, heredan el color del texto.
// Decorativos por defecto (aria-hidden); con `titulo` se anuncian.

const TRAZOS = {
  check: <path d="M20 6 9 17l-5-5" />,
  x: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  alerta: <><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4" /><path d="M12 17h.01" /></>,
  derecha: <path d="m9 18 6-6-6-6" />,
  abajo: <path d="m6 9 6 6 6-6" />,
  pausa: <><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></>,
  play: <path d="m6 3 14 9-14 9V3Z" />,
  casa: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></>,
  matraz: <><path d="M9 3h6" /><path d="M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3" /><path d="M7 15h10" /></>,
  radar: <><circle cx="12" cy="12" r="2" /><path d="M16.2 7.8a6 6 0 0 1 0 8.4" /><path d="M7.8 16.2a6 6 0 0 1 0-8.4" /><path d="M19.1 4.9a10 10 0 0 1 0 14.2" /><path d="M4.9 19.1a10 10 0 0 1 0-14.2" /></>,
  estrella: <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1Z" />,
  lapiz: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  cohete: <><path d="M4.5 16.5c-1.5 1.3-2 5-2 5s3.7-.5 5-2c.7-.8.7-2.1-.1-2.9a2.2 2.2 0 0 0-2.9-.1Z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.9A12.9 12.9 0 0 1 22 2c0 2.7-.8 7.5-6 11a22 22 0 0 1-4 2Z" /><path d="M9 12H4s.6-3 2-4c1.6-1.1 5 0 5 0" /><path d="M12 15v5s3-.6 4-2c1.1-1.6 0-5 0-5" /></>,
  nota: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" /><path d="M14 2v6h6" /><path d="M8 13h8" /><path d="M8 17h5" /></>,
  video: <><rect x="2" y="6" width="14" height="12" rx="2" /><path d="m22 8-6 4 6 4Z" /></>,
  repetir: <><path d="M21 12a9 9 0 0 1-15 6.7L3 16" /><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M3 21v-5h5" /><path d="M21 3v5h-5" /></>,
  calendario: <><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4" /><path d="M8 2v4" /><path d="M3 10h18" /></>,
  enchufe: <><path d="M12 22v-5" /><path d="M9 8V2" /><path d="M15 8V2" /><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" /></>,
  enlace: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  ojo: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  regalo: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13" /><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></>,
  pieza: <path d="M19.4 12.5a2 2 0 0 0 0-4H18V6a2 2 0 0 0-2-2h-2.5v-.5a2 2 0 0 0-4 0V4H7a2 2 0 0 0-2 2v2.5h.5a2 2 0 0 1 0 4H5V18a2 2 0 0 0 2 2h2.5v-.5a2 2 0 0 1 4 0v.5H16a2 2 0 0 0 2-2v-5.5Z" />,
  ubicacion: <><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
  clip: <path d="m21.4 11.1-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />,
  pulgarArriba: <><path d="M7 10v12" /><path d="M15 5.9 14 10h5.8a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.4 22H7V10l4-8a3.1 3.1 0 0 1 4 3.9Z" /></>,
  pulgarAbajo: <><path d="M17 14V2" /><path d="M9 18.1 10 14H4.2a2 2 0 0 1-2-2.3l1.4-8A2 2 0 0 1 5.6 2H17v12l-4 8a3.1 3.1 0 0 1-4-3.9Z" /></>,
  salvavidas: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="4" /><path d="m4.9 4.9 4.3 4.3" /><path d="m14.8 14.8 4.3 4.3" /><path d="m14.8 9.2 4.3-4.3" /><path d="m4.9 19.1 4.3-4.3" /></>,
  prohibido: <><circle cx="12" cy="12" r="10" /><path d="m4.9 4.9 14.2 14.2" /></>,
  nuevo: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  dinero: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /><path d="M6 12h.01M18 12h.01" /></>,
  persona: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  megafono: <><path d="m3 11 15-6v14L3 13Z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></>,
  reloj: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  whatsapp: <><path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.4Z" /><path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1-1.2 2 .8-.4 1.6c-3.5.3-7.5-3.6-7.2-7.2L10.5 7l.8 2Z" /></>,
}
export type NombreIcono = keyof typeof TRAZOS

export function Icono({ n, className = 'h-3.5 w-3.5', titulo }: { n: NombreIcono; className?: string; titulo?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
      className={`inline-block shrink-0 align-[-0.125em] ${className}`} role={titulo ? 'img' : undefined}
      aria-hidden={titulo ? undefined : true} aria-label={titulo}>
      {TRAZOS[n]}
    </svg>
  )
}

/** Punto de estado (en lugar de los círculos de colores). */
export function Punto({ tono, titulo }: { tono: 'rojo' | 'ambar' | 'verde' | 'gris'; titulo?: string }) {
  const c = { rojo: 'bg-problema-vivo', ambar: 'bg-atencion-vivo', verde: 'bg-bien-vivo', gris: 'bg-relleno-intenso' }[tono]
  return <span className={`inline-block h-2 w-2 shrink-0 rounded-full align-middle ${c}`} role={titulo ? 'img' : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true} />
}

/** Flecha de plegar/desplegar. */
export const Pliegue = ({ abierto }: { abierto: boolean }) => <Icono n={abierto ? 'abajo' : 'derecha'} className="h-3.5 w-3.5 text-texto-apagado" />
