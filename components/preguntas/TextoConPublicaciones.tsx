'use client'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type TextareaHTMLAttributes } from 'react'

// Cuadro de respuesta con "#" (2026-10-13): escribir "#bolsa" (o "#bolsa grande", o el código "#747862977")
// busca entre las publicaciones activas de la MISMA cuenta y, al elegir una, el "#bolsa" se cambia por su link.
// Flechas + Enter o clic para elegir; Esc lo cierra y deja el texto como está.
// 17-10: el título va en una línea que se desliza (con el dedo en el celular; sola en la fila marcada en la PC).
// Celular (táctil o pantalla angosta): la lista NO flota; es un bloque fijo justo ENCIMA del cuadro (como las
// sugerencias de un chat) y el cuadro se queda donde estaba, sobre el teclado. Calcular el teclado falló (el
// iPhone no lo informa). PC: flota abajo del cuadro, o arriba si abajo no entra.

interface Publicacion {
  item_id: string; titulo: string; precio: number | null; moneda: string | null
  disponible: number | null; permalink: string; thumbnail: string | null
}

// "#" al inicio o después de un espacio, seguido de lo que se busca (hasta el cursor, sin saltos de línea).
const DISPARADOR = /(^|\s)#([^\s#][^#\n]{0,40})$/

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  value: string
  onTexto: (t: string) => void
  cuenta: string
  /** 16-12 (mig. 227): «#guia» ofrece primero el rastreo de la venta (Mensajes). Recibe el texto de antes y de después del «#». */
  onRastreo?: (partes: { antes: string; despues: string }) => void
}

// «#g», «#gu», «#guia», «#guía», «#rastreo»… → primera opción: el rastreo de esta venta.
const sinAcento = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const pideRastreo = (q: string) => { const n = sinAcento(q.trim()); return !!n && ('guia'.startsWith(n) || 'rastreo'.startsWith(n) || n === 'guias') }

/** Título en una línea que se puede leer completo: se desliza con el dedo, o solo (ida y vuelta) si `animar`. */
function TituloDeslizable({ texto, animar }: { texto: string; animar: boolean }) {
  const caja = useRef<HTMLSpanElement>(null)
  // Queda texto a la derecha: se desvanece el borde y sale "›" (19-10: no se notaba que se podía deslizar).
  const [hayMas, setHayMas] = useState(false)
  const medir = () => { const el = caja.current; if (el) setHayMas(el.scrollLeft + el.clientWidth < el.scrollWidth - 2) }
  useEffect(() => {
    const el = caja.current
    if (!el) return
    el.scrollLeft = 0
    medir()
    if (!animar || el.scrollWidth <= el.clientWidth + 2) return
    let pos = 0, dir = 1, pausa = 40          // ~0,7 s quieto en cada punta
    const t = setInterval(() => {
      if (pausa > 0) { pausa--; return }
      pos += dir * 1.5
      const max = el.scrollWidth - el.clientWidth
      if (pos >= max) { pos = max; dir = -1; pausa = 50 }
      if (pos <= 0) { pos = 0; dir = 1; pausa = 50 }
      el.scrollLeft = pos
    }, 16)
    return () => clearInterval(t)
  }, [animar, texto])
  return (
    <span className="relative block">
      {/* touch-action propio: deslizar de lado mueve el título; de arriba abajo, la lista. */}
      <span ref={caja} title={texto} onScroll={medir} style={{ touchAction: 'pan-x pan-y' }}
        className="block overflow-x-auto whitespace-nowrap text-sm text-texto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {texto}
      </span>
      {hayMas && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 flex w-8 items-center justify-end bg-gradient-to-l from-tarjeta via-tarjeta/80 to-transparent text-sm font-semibold text-texto-apagado">›</span>
      )}
    </span>
  )
}

export default function TextoConPublicaciones({ value, onTexto, cuenta, onRastreo, onKeyDown, ...resto }: Props) {
  const area = useRef<HTMLTextAreaElement>(null)
  const [busqueda, setBusqueda] = useState<{ q: string; desde: number; hasta: number } | null>(null)
  const [lista, setLista] = useState<Publicacion[]>([])
  const [activa, setActiva] = useState(0)
  const [cerradoEn, setCerradoEn] = useState<number | null>(null)   // Esc: no volver a abrir en ese "#"
  // Dónde abrir la lista y cuánto alto tiene (según el espacio libre en pantalla, con o sin teclado).
  const [lugar, setLugar] = useState<{ arriba: boolean; alto: number }>({ arriba: false, alto: 320 })
  const [conMouse, setConMouse] = useState(false)   // PC: el título de la fila marcada se desliza solo
  const [enCelular, setEnCelular] = useState(false)  // táctil o angosta: lista en bloque encima del cuadro
  useEffect(() => {
    const ver = () => {
      setConMouse(window.matchMedia('(hover: hover) and (pointer: fine)').matches)
      setEnCelular(window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 640)
    }
    ver()
    window.addEventListener('resize', ver)
    return () => window.removeEventListener('resize', ver)
  }, [])
  const topAntes = useRef<number | null>(null)   // dónde estaba el cuadro en pantalla antes de abrir el bloque

  const leerCursor = (texto: string) => {
    const el = area.current
    const cursor = el?.selectionStart ?? texto.length
    const m = texto.slice(0, cursor).match(DISPARADOR)
    if (!m) { setBusqueda(null); return }
    const desde = cursor - m[2].length - 1   // posición del "#"
    if (desde === cerradoEn) { setBusqueda(null); return }
    setBusqueda({ q: m[2].trim(), desde, hasta: cursor })
  }

  useEffect(() => {
    if (!busqueda || busqueda.q.length < 2) { setLista([]); return }
    const ctl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/preguntas/publicaciones?cuenta=${encodeURIComponent(cuenta)}&q=${encodeURIComponent(busqueda.q)}`, { signal: ctl.signal })
        .then(r => (r.ok ? r.json() : [])).then((l: Publicacion[]) => { setLista(l); setActiva(0) }).catch(() => {})
    }, 150)
    return () => { clearTimeout(t); ctl.abort() }
  }, [busqueda?.q, cuenta])   // eslint-disable-line react-hooks/exhaustive-deps

  const conRastreo = !!onRastreo && !!busqueda && pideRastreo(busqueda.q)
  const total = lista.length + (conRastreo ? 1 : 0)   // la fila 0 es el rastreo cuando está
  const abierta = !!busqueda && total > 0

  // Celular: al aparecer (o cambiar de alto) el bloque, la página se corre lo mismo para que el cuadro no se mueva.
  useLayoutEffect(() => {
    const el = area.current
    if (!enCelular || !el) return
    const top = el.getBoundingClientRect().top
    if (topAntes.current != null && Math.abs(top - topAntes.current) > 1) window.scrollBy(0, top - topAntes.current)
    topAntes.current = el.getBoundingClientRect().top
  }, [abierta, lista.length, enCelular])

  // PC: abajo si entra; si no, arriba del cuadro.
  useLayoutEffect(() => {
    if (!abierta || enCelular) return
    const medir = () => {
      const el = area.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const vv = window.visualViewport
      const top = vv ? vv.offsetTop : 0
      const alto = vv ? vv.height : window.innerHeight
      const abajo = top + alto - r.bottom - 12
      const arriba = r.top - top - 12
      // Celular/tablet (táctil): el teclado SIEMPRE está abajo y en el iPhone no achica la página (el cálculo
      // de "abajo" daba lugar y la lista quedaba detrás del teclado, 17-10): arriba, salvo que no haya espacio.
      // También pantallas angostas (celular, o la vista de celular en la PC), aunque tengan mouse.
      const tactil = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 640
      const usarArriba = tactil ? arriba >= 140 || arriba > abajo : abajo < 220 && arriba > abajo
      setLugar({ arriba: usarArriba, alto: Math.max(120, Math.min(320, usarArriba ? arriba : abajo)) })
    }
    medir()
    const vv = window.visualViewport
    vv?.addEventListener('resize', medir)
    window.addEventListener('scroll', medir, true)
    return () => { vv?.removeEventListener('resize', medir); window.removeEventListener('scroll', medir, true) }
  }, [abierta, enCelular])

  const elegirRastreo = () => {
    if (!busqueda || !onRastreo) return
    const antes = value.slice(0, busqueda.desde)
    const despues = value.slice(busqueda.hasta)
    onTexto(antes + despues)
    setBusqueda(null); setLista([])
    onRastreo({ antes, despues })
  }
  const elegirFila = (i: number) => {
    if (conRastreo && i === 0) elegirRastreo()
    else { const p = lista[i - (conRastreo ? 1 : 0)]; if (p) elegir(p) }
  }

  const elegir = (p: Publicacion) => {
    if (!busqueda) return
    const antes = value.slice(0, busqueda.desde)
    const despues = value.slice(busqueda.hasta)
    const link = p.permalink + (despues.startsWith(' ') ? '' : ' ')
    onTexto(antes + link + despues)
    setBusqueda(null); setLista([])
    const pos = antes.length + link.length
    requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(pos, pos) })
  }

  const teclas = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (abierta) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActiva(i => (i + 1) % total); return }
      if (e.key === 'ArrowUp') { e.preventDefault(); setActiva(i => (i - 1 + total) % total); return }
      if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); elegirFila(Math.min(activa, total - 1)); return }
      if (e.key === 'Escape') { e.preventDefault(); setCerradoEn(busqueda!.desde); setBusqueda(null); return }
    }
    onKeyDown?.(e)
  }

  // Con las flechas, la fila marcada siempre a la vista.
  const listaRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    listaRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [activa])

  const listaPublicaciones = abierta ? (
        <ul ref={listaRef} role="listbox" style={enCelular ? undefined : { maxHeight: lugar.alto }}
          className={`overflow-y-auto overscroll-contain rounded-lg border border-linea bg-tarjeta py-1 ${
            enCelular ? 'mb-1 max-h-52' : `absolute left-0 right-0 z-20 shadow-lg ${lugar.arriba ? 'bottom-full mb-1' : 'top-full mt-1'}`}`}>
          {conRastreo && (
            <li role="option" aria-selected={activa === 0}
              onMouseDown={e => e.preventDefault()} onClick={elegirRastreo} onMouseEnter={() => setActiva(0)}
              className={`flex cursor-pointer items-center gap-2.5 px-3 py-2 ${activa === 0 ? 'bg-marca-fondo' : ''}`}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-atencion-fondo text-lg">📦</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-texto">Rastreo de esta venta</span>
                <span className="block text-[11px] text-texto-tenue">Consulta la guía en ZOOM y deja el texto listo para revisar (no envía nada)</span>
              </span>
            </li>
          )}
          {lista.length > 0 && <li className="px-3 pb-1 pt-0.5 text-[11px] text-texto-apagado">Publicaciones de {cuenta} · desliza el título para leerlo · toca para poner el link</li>}
          {lista.map((p, j) => { const i = j + (conRastreo ? 1 : 0); return (
            // El clic elige (no el "mousedown"): así deslizar el título o la lista con el dedo no elige sin querer.
            <li key={p.item_id} role="option" aria-selected={i === activa}
              onMouseDown={e => e.preventDefault()} onClick={() => elegir(p)} onMouseEnter={() => setActiva(i)}
              className={`flex cursor-pointer items-center gap-2.5 px-3 py-1.5 ${i === activa ? 'bg-marca-fondo' : ''}`}>
              {p.thumbnail
                ? <img src={p.thumbnail} alt="" className="h-9 w-9 shrink-0 rounded border border-linea-suave object-contain bg-foto" /> // eslint-disable-line @next/next/no-img-element
                : <span className="h-9 w-9 shrink-0 rounded bg-relleno" />}
              <span className="min-w-0 flex-1">
                <TituloDeslizable texto={p.titulo} animar={conMouse && i === activa} />
                <span className="block text-[11px] text-texto-tenue">
                  {p.precio != null && <>{p.moneda === 'VES' ? 'Bs' : '$'} {p.precio.toLocaleString('de-DE', { maximumFractionDigits: 2 })} · </>}
                  {p.disponible} disponibles
                </span>
              </span>
            </li>
          ) })}
        </ul>
  ) : null

  return (
    <div className="relative">
      {/* Celular: el bloque va ANTES del cuadro (encima), en el flujo normal de la página. */}
      {enCelular && listaPublicaciones}
      <textarea ref={area} {...resto} value={value}
        onChange={e => { if (!abierta) topAntes.current = area.current?.getBoundingClientRect().top ?? null; onTexto(e.target.value); leerCursor(e.target.value) }}
        onKeyDown={teclas}
        onKeyUp={e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') leerCursor(value) }}
        onClick={() => leerCursor(value)}
        onBlur={() => setTimeout(() => setBusqueda(null), 150)} />
      {!enCelular && listaPublicaciones}
      {!abierta && !value.includes('#') && (
        <p className="mt-0.5 text-[11px] text-texto-apagado">
          Tip: escribe <b className="font-medium text-texto-tenue">#</b> y una palabra (p.ej. <i>#bolsa</i>) para poner el link de otra publicación tuya.
          {onRastreo && <> Con <b className="font-medium text-texto-tenue">#guia</b>, el rastreo de esta venta.</>}
        </p>
      )}
    </div>
  )
}
