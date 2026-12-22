'use client'
// Botón fijo abajo en el teléfono (portada pública): sale al bajar y se esconde cuando ya se ve otro botón igual
// (los que llevan data-cta), para no repetirlo en pantalla.
import { useEffect, useState } from 'react'

export default function BotonFijo({ href, texto }: { href: string; texto: string }) {
  const [ver, setVer] = useState(false)
  useEffect(() => {
    const visibles = new Set<Element>()
    const o = new IntersectionObserver(es => {
      for (const e of es) { if (e.isIntersecting) visibles.add(e.target); else visibles.delete(e.target) }
      setVer(visibles.size === 0)
    })
    document.querySelectorAll('[data-cta]').forEach(x => o.observe(x))
    return () => o.disconnect()
  }, [])
  return (
    <div inert={!ver} className={`fixed inset-x-0 bottom-0 z-20 border-t border-neutral-200 bg-white/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur transition-transform duration-300 motion-reduce:transition-none lg:hidden ${ver ? 'translate-y-0' : 'translate-y-full'}`}>
      <a href={href} className="flex min-h-12 items-center justify-center rounded-xl bg-lime-400 px-5 text-base font-semibold text-neutral-950">{texto}</a>
    </div>
  )
}
