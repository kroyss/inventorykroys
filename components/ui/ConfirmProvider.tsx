'use client'
import { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react'

interface ConfirmOptions {
  title?: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
}

type ConfirmFn = (opts: ConfirmOptions | string) => Promise<boolean>

const ConfirmContext = createContext<ConfirmFn>(async () => false)

export function useConfirm() {
  return useContext(ConfirmContext)
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null)
  const resolver = useRef<((v: boolean) => void) | null>(null)

  const caja = useRef<HTMLDivElement>(null)
  const antes = useRef<HTMLElement | null>(null)

  const confirm = useCallback<ConfirmFn>((o) => {
    resolver.current?.(false) // si ya había una pregunta abierta, esa queda en «no»
    antes.current = document.activeElement as HTMLElement | null
    const normalized = typeof o === 'string' ? { message: o } : o
    setOpts(normalized)
    return new Promise<boolean>((resolve) => { resolver.current = resolve })
  }, [])

  const close = useCallback((result: boolean) => {
    const r = resolver.current
    resolver.current = null
    setOpts(null)
    antes.current?.focus?.()
    r?.(result)
  }, [])

  // Como el aviso del navegador: mientras está abierta, Escape solo la cierra a ella (no la ventana de atrás)
  // y Tab no sale de sus botones. Se escucha en window y en captura para llegar antes que las demás ventanas.
  useEffect(() => {
    if (!opts) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(false) }
      if (e.key === 'Tab') {
        const b = [...(caja.current?.querySelectorAll('button') ?? [])]
        if (!b.length) return
        e.preventDefault()
        const i = b.indexOf(document.activeElement as HTMLButtonElement)
        b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus()
      }
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [opts, close])

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {opts && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-velo/40" onClick={() => close(false)} />
          <div ref={caja} role="alertdialog" aria-modal="true" aria-labelledby="confirmar-titulo" aria-describedby="confirmar-texto"
            className="relative flex max-h-[90vh] w-full max-w-sm flex-col overflow-hidden rounded-xl bg-tarjeta shadow-2xl">
            <div className="overflow-y-auto px-5 pt-5 pb-4">
              <h3 id="confirmar-titulo" className="font-semibold text-texto-fuerte text-base">
                {opts.title ?? 'Confirmar'}
              </h3>
              <p id="confirmar-texto" className="text-sm text-texto-suave mt-2 leading-relaxed whitespace-pre-line">{opts.message}</p>
            </div>
            <div className="shrink-0 px-5 py-3 bg-suave border-t border-linea-suave flex justify-end gap-2">
              {opts.cancelText !== '' && (
                <button
                  onClick={() => close(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-linea-control text-texto-medio hover:bg-relleno"
                >
                  {opts.cancelText ?? 'Cancelar'}
                </button>
              )}
              <button
                autoFocus
                onClick={() => close(true)}
                className={`px-4 py-2 text-sm rounded-lg font-medium ${
                  opts.danger
                    ? 'bg-problema-solido text-sobre-color hover:bg-problema-solido-fuerte'
                    : 'bg-principal text-sobre-principal hover:bg-principal-hover'
                }`}
              >
                {opts.confirmText ?? 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  )
}
