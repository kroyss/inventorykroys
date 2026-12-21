'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { enviarUso } from '@/lib/usoCliente'

// Gestor de eventos (21-12-2026, el dueño, mig. 232): cuenta los clics en botones y enlaces de TODA la web sin tocar
// cada pantalla. Pensado para no pesar:
//  · un solo escuchador pasivo en el documento (no uno por botón), que solo suma en un Map;
//  · los clics se juntan y salen en UN envío cada 30 s (o al cerrar/ocultar la pestaña), con sendBeacon;
//  · tope de botones distintos por pantalla abierta y de clics por lote; nunca espera ni rompe nada.
// Qué se anota: «/ruta#botón». Con data-uso="clave" el botón lleva nombre fijo (mejor: no cambia si cambia el texto).
// Sin data-uso se usa el texto/aria-label del botón (corto, en minúsculas, números → #). Privacidad: no se anota
// dentro de tablas/filas ni de listas repetidas (ahí van nombres de clientes/productos), ni en pantallas de chats,
// mensajes, ventas… salvo botones con data-uso; data-uso-ignorar en un contenedor lo apaga por completo.

const ENVIO_MS = 30_000
const MAX_DISTINTOS = 150
const MAX_LOTE = 40
// Pantallas con texto de compradores: ahí solo cuentan los botones con data-uso explícito.
const SOLO_EXPLICITO = ['/mensajes', '/preguntas', '/chats', '/calificaciones', '/ventas', '/despachos', '/pagos-me', '/usuarios', '/reportador']
const CLAVE_OK = /^[a-z0-9_.:-]{1,40}$/i

const CANDIDATOS = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], summary'

function etiqueta(origen: EventTarget | null, ruta: string): string | null {
  return origen instanceof Element ? etiquetaDe(origen, ruta) : null
}

/** Nombre con el que se cuenta un botón (o null si no se cuenta). Lo usan el clic y el catálogo, así coinciden. */
function etiquetaDe(origen: Element, ruta: string): string | null {
  if (origen.closest('[data-uso-ignorar]')) return null
  const marcado = origen.closest('[data-uso]')
  const dado = marcado?.getAttribute('data-uso') ?? ''
  if (dado) return CLAVE_OK.test(dado) ? `@${dado}` : null
  if (SOLO_EXPLICITO.some(r => ruta === r || ruta.startsWith(r + '/'))) return null
  const b = origen.closest(CANDIDATOS)
  if (!b || (b as HTMLButtonElement).disabled || b.getAttribute('aria-disabled') === 'true') return null
  if (b.closest('tbody, [role="row"], [role="gridcell"]')) return null
  const esMenu = b.matches('[role="tab"], [role="menuitem"]') || !!b.closest('nav, header, [role="tablist"], [role="menu"]')
  if (!esMenu) {
    // Lista repetida (4+ hermanos iguales): son filas con datos de clientes o productos, no un botón de la pantalla.
    const padre = b.parentElement
    if (padre && padre.children.length >= 4) {
      const cls = (b.closest('li, div, article') ?? b).className
      let iguales = 0
      for (const h of Array.from(padre.children)) if (h.tagName === (b.closest('li, div, article') ?? b).tagName && h.className === cls) iguales++
      if (iguales >= 4) return null
    }
  }
  let t = (b.getAttribute('aria-label') || b.getAttribute('title') || b.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase()
  if (!t || t.length > 32 || /\d{3,}|@|https?:/.test(t)) return null
  t = t.replace(/\d+/g, '#')
  return t
}

/** Opciones (interruptores, casillas, listas y botones de opción): se anota QUE se cambió, nunca el valor. El nombre sale de
 *  data-uso, o del aria-label / <label> / name del control. Prefijo «opción:» para distinguirlo de un clic. */
const OPCIONES = 'input[type="checkbox"], input[type="radio"], select, [role="switch"], [role="checkbox"]'
function etiquetaOpcion(origen: EventTarget | null, ruta: string): string | null {
  if (!(origen instanceof Element)) return null
  const c = origen.closest(OPCIONES)
  if (!c || c.closest('[data-uso-ignorar]')) return null
  const dado = (c.closest('[data-uso]')?.getAttribute('data-uso')) ?? ''
  if (dado) return CLAVE_OK.test(dado) ? `@${dado}` : null
  if (SOLO_EXPLICITO.some(r => ruta === r || ruta.startsWith(r + '/'))) return null
  if (c.closest('tbody, [role="row"], [role="gridcell"]')) return null
  const id = c.getAttribute('id')
  const lbl = (c.getAttribute('aria-label') || (id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent : '') || c.closest('label')?.textContent || c.getAttribute('name') || '')
  let t = String(lbl).replace(/\s+/g, ' ').trim().toLowerCase()
  if (!t || t.length > 32 || /\d{3,}|@|https?:/.test(t)) return null
  return 'opción: ' + t.replace(/\d+/g, '#')
}

const CAT_MAX = 80

/** Catálogo vivo: los botones que se ven en esta pantalla, UNA vez por pantalla y día en este navegador. Sirve para
 *  saber qué botones existen y nadie toca («Nunca usado»). Corre en un momento libre del navegador, tras 3 s. */
function catalogar(ruta: string) {
  try {
    const hoy = new Date().toISOString().slice(0, 10)
    const llave = `uso_cat:${ruta}`
    if (localStorage.getItem(llave) === hoy) return
    const unicos = new Set<string>()
    for (const el of Array.from(document.querySelectorAll(`${CANDIDATOS}, ${OPCIONES}, [data-uso]`)).slice(0, 400)) {
      if ((el as HTMLElement).offsetParent === null && getComputedStyle(el).position !== 'fixed') continue   // oculto
      const e = etiquetaDe(el, ruta) ?? etiquetaOpcion(el, ruta)
      if (e) unicos.add(e)
      if (unicos.size >= CAT_MAX) break
    }
    localStorage.setItem(llave, hoy)
    if (unicos.size) enviarUso({ t: 'catalogo', c: [...unicos].map(e => [ruta, e] as [string, string]) })
  } catch { /* sin localStorage o navegador viejo: no se cataloga */ }
}

export default function RegistroClics() {
  const pathname = usePathname()
  useEffect(() => {
    const t = setTimeout(() => {
      const ruta = window.location.pathname
      const ocioso = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback
      if (ocioso) ocioso(() => catalogar(ruta), { timeout: 4000 }); else catalogar(ruta)
    }, 3000)
    return () => clearTimeout(t)
  }, [pathname])
  useEffect(() => {
    const cola = new Map<string, number>()   // «ruta\tetiqueta» → veces
    const vistos = new Set<string>()
    let timer: ReturnType<typeof setTimeout> | null = null

    const enviar = () => {
      if (timer) { clearTimeout(timer); timer = null }
      if (!cola.size) return
      const lote: [string, string, number][] = []
      for (const [k, n] of cola) {
        if (lote.length >= MAX_LOTE) break
        const [ruta, etq] = k.split('\t')
        lote.push([ruta, etq, n])
        cola.delete(k)
      }
      enviarUso({ t: 'clics', c: lote })
      if (cola.size) timer = setTimeout(enviar, ENVIO_MS)
    }

    const alClic = (e: MouseEvent) => {
      try {
        const ruta = window.location.pathname
        const etq = etiqueta(e.target, ruta)
        if (!etq) return
        const k = `${ruta}\t${etq}`
        if (!cola.has(k) && !vistos.has(k) && vistos.size >= MAX_DISTINTOS) return
        vistos.add(k)
        cola.set(k, (cola.get(k) ?? 0) + 1)
        if (!timer) timer = setTimeout(enviar, ENVIO_MS)
      } catch { /* nunca debe romper un clic */ }
    }
    const alCambiar = (e: Event) => {
      try {
        const ruta = window.location.pathname
        const etq = etiquetaOpcion(e.target, ruta)
        if (!etq) return
        const k = `${ruta}\t${etq}`
        if (!cola.has(k) && !vistos.has(k) && vistos.size >= MAX_DISTINTOS) return
        vistos.add(k)
        cola.set(k, (cola.get(k) ?? 0) + 1)
        if (!timer) timer = setTimeout(enviar, ENVIO_MS)
      } catch { /* nunca debe romper un cambio */ }
    }
    const alOcultar = () => { if (document.visibilityState === 'hidden') enviar() }

    document.addEventListener('click', alClic, { capture: true, passive: true })
    document.addEventListener('change', alCambiar, { capture: true, passive: true })
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', enviar)
    return () => {
      document.removeEventListener('click', alClic, { capture: true })
      document.removeEventListener('change', alCambiar, { capture: true })
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', enviar)
      enviar()
    }
  }, [])
  return null
}
