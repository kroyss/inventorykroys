'use client'
// Aviso de paquetes ZOOM trabados / sin retirar (16-12, mig. 227) [VE]. Sale en Despachos y en el Inicio de
// Automatizaciones con los numeritos de /api/avisos (se refrescan cada minuto); lleva al filtro en Rastreo ZOOM.
import Link from '@/components/ui/Link'
import { useAvisos } from '@/components/layout/Avisos'

export function AvisoZoom() {
  const { zoom_trabados: t, zoom_sin_retirar: r } = useAvisos()
  if (!t && !r) return null
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
      <span className="flex-1">
        📦 {t > 0 && <><b className="font-semibold">{t}</b> paquete{t === 1 ? '' : 's'} ZOOM trabado{t === 1 ? '' : 's'} (varios días sin moverse)</>}
        {t > 0 && r > 0 && ' · '}
        {r > 0 && <><b className="font-semibold">{r}</b> en la oficina de destino sin retirar</>}
      </span>
      {t > 0 && <Link href="/despachos/rastreo?filtro=trabados" className="btn-secondary px-2 py-1 text-xs">Ver trabados</Link>}
      {r > 0 && <Link href="/despachos/rastreo?filtro=sin_retirar" className="btn-secondary px-2 py-1 text-xs">Ver sin retirar</Link>}
    </div>
  )
}
