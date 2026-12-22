'use client'
// Número que sube al verse (portada pública): arranca en lo que había hace 7 días y llega al total real de hoy. El HTML ya
// trae el total (buscadores y sin JavaScript); con «reducir movimiento» no se anima.
import { useEffect, useRef, useState } from 'react'

export default function Contador({ desde, hasta }: { desde: number; hasta: number }) {
  const [n, setN] = useState(hasta)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || desde >= hasta || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let cuadro = 0
    const ver = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      ver.disconnect()
      const t0 = performance.now()
      const paso = (t: number) => {
        const k = Math.min(1, Math.max(0, (t - t0) / 1800))
        setN(Math.round(desde + (hasta - desde) * (1 - Math.pow(1 - k, 3))))
        if (k < 1) cuadro = requestAnimationFrame(paso)
      }
      cuadro = requestAnimationFrame(paso)
    }, { threshold: 0.5 })
    ver.observe(el)
    return () => { ver.disconnect(); cancelAnimationFrame(cuadro) }
  }, [desde, hasta])
  return <span ref={ref} className="tabular-nums">{n.toLocaleString('de-DE')}</span>
}
