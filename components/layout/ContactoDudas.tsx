'use client'
import { TELEGRAM_SOPORTE } from '@/lib/cuenta'

// «¿Dudas? [soporte] [Telegram]» (25-11; 30-11 solo íconos, el dueño): en los avisos de la prueba gratis, para que
// quien se traba en el proceso nos escriba. «Escríbenos aquí» abre la burbuja de Ayuda en Soporte con el mensaje
// nuevo listo (te llega a Plataforma → Soporte y al Telegram del dueño, con el contexto de la pantalla).
export const EVENTO_ABRIR_SOPORTE = 'abrir-soporte'

export function LogoTelegram({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="var(--color-telegram)" />
      <path fill="var(--color-sobre-color)" d="M5.4 11.8 16.9 7.4c.5-.2 1 .1.8.9l-2 9.3c-.1.6-.5.8-1 .5l-3-2.2-1.4 1.4c-.2.2-.3.3-.6.3l.2-3.1 5.6-5c.2-.2 0-.3-.3-.1l-6.9 4.3-3-.9c-.6-.2-.6-.6.1-.9z" />
    </svg>
  )
}

/** Globo de chat: «Escríbenos aquí» (soporte del sistema). */
function IconoSoporte({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="var(--marca-fuerte)" />
      <path fill="var(--color-sobre-color)" d="M7 7.5h10a1.5 1.5 0 0 1 1.5 1.5v5.5A1.5 1.5 0 0 1 17 16h-5.2l-3 2.4c-.3.2-.7 0-.7-.4V16H7a1.5 1.5 0 0 1-1.5-1.5V9A1.5 1.5 0 0 1 7 7.5z" />
    </svg>
  )
}

// 30-11 (el dueño): solo íconos (ocupa menos y se entiende igual): soporte del sistema · Telegram.
// 07-12 (el dueño): fuera Instagram (soporte = chat interno con ticket o Telegram).
// El nombre de cada uno sale al pasar el mouse (title) y para lectores de pantalla (aria-label).
export default function ContactoDudas({ texto = '¿Dudas?' }: { texto?: string }) {
  const icono = 'inline-flex items-center rounded-full p-0.5 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-linea-fuerte'
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap align-middle">
      <span>{texto}</span>
      <button type="button" onClick={() => window.dispatchEvent(new Event(EVENTO_ABRIR_SOPORTE))}
        title="Escríbenos aquí" aria-label="Escríbenos aquí" className={icono}><IconoSoporte /></button>
      <a href={TELEGRAM_SOPORTE} target="_blank" rel="noreferrer" title="Escríbenos por Telegram" aria-label="Escríbenos por Telegram"
        className={icono}><LogoTelegram /></a>
    </span>
  )
}
