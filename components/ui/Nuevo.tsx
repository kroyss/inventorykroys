'use client'
// Marca «Nuevo» (10-11, pedido del dueño): junto a una sección recién lanzada, hasta que la persona entra
// (se guarda en su navegador) o hasta la fecha tope. Para la próxima novedad: agregar la clave aquí, poner
// <Nuevo clave="…" /> en el menú/pestaña y llamar vistoNuevo('…') al abrir la pantalla.
import { useEffect, useSyncExternalStore } from 'react'

/** clave → último día (YYYY-MM-DD) en que se muestra. */
export const NUEVOS = {
  mi_ia: '2026-12-10',
  seguimiento: '2026-12-11',
  // 18-11 (Fase 1, orden de Publicaciones e Inventario).
  preparar: '2026-12-18',
  reponer: '2026-12-18',
  // 18-11 Fase 4: Mis publicaciones (lista con avisos por fila).
  mis_publicaciones: '2026-12-18',
  // 18-11: central de actualización (botón de arriba, junto a la campana).
  actualizar: '2026-12-18',
  // 18-11: Manual de Automatizaciones (tarjeta en Aprendizaje).
  manual_automatizaciones: '2026-12-18',
  // 22-11: Configuración en Mensajes (Al recibir compra con hasta 2 mensajes, Mi IA, Respuestas rápidas, Datos, IA en prueba).
  config_mensajes: '2026-12-22',
  // 22-11: Publicaciones → Precio vs sistema (solo SolucionesMC).
  precio_vs_ml: '2026-12-22',
  // 10-12: Publicaciones → Marketplace de Facebook (solo SolucionesMC, en prueba).
  marketplace: '2027-01-10',
  marketplace_mensajes: '2027-01-10',
  // 14-12: botón «Chats» del menú (Instagram y Messenger por la vía oficial de Meta).
  chats: '2027-01-14',
  // 23-11: Calificar desde Mensajes y el tipo «No concretada, sin problema».
  calificar_mensajes: '2026-12-23',
  // 24-11: Productos → Catálogo PDF para todos los que llevan Inventario.
  catalogo_pdf: '2026-12-24',
  // 03-12: Presupuestos para todos los que llevan Inventario (antes solo SolucionesMC) y en el Inventario Básico.
  presupuestos: '2027-01-03',
  // 05-12: punto verde en los íconos de Inventario (Básico) y Radar del selector de espacios; se quita al primer clic.
  // Claves nuevas (antes inventario_basico / radar_menu): en los navegadores donde ya se había entrado no volvía a salir
  // aunque la cuenta recién recibiera el Básico (el 05-12 se prendió a todos los de Automatizaciones).
  // espacio_inventario2: renombrada el 05-12 a la tarde para que vuelva a salir a quien la perdió sin tocar el ícono.
  espacio_inventario2: '2027-01-05',
  espacio_radar: '2027-01-05',
  // 28-11: Modo Total en Mensajes abierto a todos. Tres marcas en cadena (pedido del dueño): el menú «Mensajes» se
  // quita al entrar a Mensajes, «Configuración» al abrirla y «Mi IA» al tocarla. Solo quien puede usar Mi IA.
  modo_total_menu: '2026-12-01',
  modo_total_config: '2026-12-01',
  modo_total_mi_ia: '2026-12-01',
  // 16-12 (mig. 227): Despachos → Rastreo ZOOM y el atajo #guia / Rastreo de Mensajes.
  // 16-12 tarde: el botón pasó a «👁 ZOOM»; clave nueva para que la marca vuelva a salir hasta el primer clic.
  zoom_despachos: '2027-01-16',
  rastreo_mensajes: '2027-01-16',
  // 18-12 (mig. 229): Despachos → «Pasar lista» (hasta el primer clic).
  pasar_lista: '2027-01-18',
  // 22-12 (mig. 235): Publicaciones → Modo vacaciones (hasta el primer clic).
  modo_vacaciones: '2027-01-22',
  // 29-12 (mig. 243): Mis publicaciones → Duplicar en otra cuenta (solo SolucionesMC, en prueba; hasta el primer clic).
  duplicar_publicaciones: '2027-01-29',
  // 01-01: registrar ventas una tras otra desde Por confirmar.
  ventas_cadena: '2027-02-01',
} as const
export type ClaveNuevo = keyof typeof NUEVOS

const EVENTO = 'nuevo-visto'
const llave = (c: ClaveNuevo) => `nuevo:${c}`

function mostrar(c: ClaveNuevo) {
  if (new Date().toISOString().slice(0, 10) > NUEVOS[c]) return false
  try { return !localStorage.getItem(llave(c)) } catch { return false }
}
function suscribir(cb: () => void) {
  window.addEventListener(EVENTO, cb); window.addEventListener('storage', cb)
  return () => { window.removeEventListener(EVENTO, cb); window.removeEventListener('storage', cb) }
}

export function vistoNuevo(c: ClaveNuevo) {
  try { localStorage.setItem(llave(c), '1') } catch { /* sin almacenamiento: se va sola en la fecha tope */ }
  window.dispatchEvent(new Event(EVENTO))
}

export function useNuevo(c: ClaveNuevo) {
  return useSyncExternalStore(suscribir, () => mostrar(c), () => false)
}

/** La pantalla nueva la llama al abrirse: la marca se quita en todos los menús. */
export function useVistoNuevo(c: ClaveNuevo) {
  useEffect(() => { vistoNuevo(c) }, [c])
}

export function Nuevo({ clave, className = '' }: { clave: ClaveNuevo; className?: string }) {
  const ver = useNuevo(clave)
  if (!ver) return null
  return <span className={`ml-1.5 inline-block rounded-full bg-marca-fondo-fuerte px-1.5 py-px align-middle text-[10px] font-semibold uppercase leading-4 text-marca-texto-medio ${className}`}>Nuevo</span>
}

/** Para usar desde un componente del servidor: quita la marca al abrir la pantalla (no dibuja nada). */
export function VistoNuevo({ clave }: { clave: ClaveNuevo }) {
  useVistoNuevo(clave)
  return null
}
