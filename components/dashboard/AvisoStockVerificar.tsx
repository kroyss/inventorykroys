import Link from '@/components/ui/Link'

/** Inicio: productos importados desde MercadoLibre con el stock sin verificar (lib/importarML.ts). */
export default function AvisoStockVerificar({ n }: { n: number }) {
  if (!n) return null
  return (
    <Link href="/inventario?verificar=1"
      className="flex items-center justify-between gap-3 rounded-xl border border-atencion-linea bg-atencion-fondo/70 px-4 py-2.5 text-sm transition-colors hover:border-atencion-linea-media">
      <span className="flex items-center gap-2 text-atencion-texto-fuerte">
        <span className="h-2 w-2 shrink-0 rounded-full bg-atencion-vivo" />
        <span><b className="num">{n}</b> {n === 1 ? 'producto tiene' : 'productos tienen'} el stock que dijo MercadoLibre, sin verificar</span>
      </span>
      <span className="shrink-0 text-xs font-medium text-atencion-texto-medio">Revisar →</span>
    </Link>
  )
}
