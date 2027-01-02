'use client'
// Mensajes (09-12-2026, el dueño): el mismo botón «Ver ME» de la conversación cambia según lo que ya trajimos de
// MercadoEnvíos. Sin pago traído → «Ver ME ↗» (el portal, como siempre). Con pago → «Ver pago»; con pago y guía →
// «Ver pago y guía»: abre el comprobante y la guía guardados (sirve aunque la venta ya salió de Por confirmar y de
// Pagos ME) y, abajo, «Abrir en MercadoEnvíos ↗». Solo Venezuela con Pagos ME; en Colombia VerME no se muestra.
// La ventana se carga aparte (dynamic): PagoYContexto importa la conversación de Mensajes y así no se cruzan.
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { VerME } from '@/components/preguntas/FichaPublicacion'
import type { PagoME } from '@/lib/pagosMEComun'

const DetallePago = dynamic(() => import('@/components/ventas/PagoYContexto').then(m => m.DetallePago), { ssr: false })

export default function VerPagoYGuia({ orden }: { orden: string | number }) {
  const { data } = useSession()
  const numero = String(orden)
  const conPagos = data?.user?.country === 'VE' && (data.user.modulos ?? []).includes('pagos_me') && /^\d{10,}$/.test(numero)
  const [pago, setPago] = useState<{ numero: string; p: PagoME | null } | null>(null)
  const [abierto, setAbierto] = useState(false)

  useEffect(() => {
    if (!conPagos) return
    let vivo = true
    fetch(`/api/pagos-me?venta=${numero}`)
      .then(r => (r.ok ? r.json() : null))   // sin permiso de Pagos ME (403): queda «Ver ME», como siempre
      .then((p: PagoME | null) => { if (vivo) setPago({ numero, p: p && p.id ? p : null }) })
      .catch(e => { console.error('[ver pago y guia]', numero, e); if (vivo) setPago({ numero, p: null }) })
    return () => { vivo = false }
  }, [conPagos, numero])

  const p = pago?.numero === numero ? pago.p : null
  if (!conPagos || !p || !(p.tiene_comprobante || p.tiene_guia)) return <VerME orden={orden} />
  const texto = p.tiene_comprobante && p.tiene_guia ? 'Ver pago y guía' : p.tiene_guia ? 'Ver guía' : 'Ver pago'
  return (
    <>
      <button type="button" onClick={e => { e.stopPropagation(); setAbierto(true) }}
        title="El comprobante y la guía que ya trajimos de MercadoEnvíos (adentro: abrir en MercadoEnvíos)"
        className="inline-flex h-6 shrink-0 items-center text-[11px] font-medium text-texto-suave underline-offset-2 hover:text-texto-fuerte hover:underline">
        {texto}
      </button>
      {abierto && <DetallePago p={p} conGuia puedeMarcar={false} onMarcar={() => {}} onCerrar={() => setAbierto(false)} />}
    </>
  )
}
