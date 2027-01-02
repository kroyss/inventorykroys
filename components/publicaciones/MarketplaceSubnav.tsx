import Link from 'next/link'
import { Nuevo } from '@/components/ui/Nuevo'

/** Publicaciones → Marketplace: Publicar (llevar de ML a Facebook) · Mensajes (mig. 222, PC de Marketplace). */
export default function MarketplaceSubnav({ actual }: { actual: 'publicar' | 'mensajes' }) {
  const c = (k: string) => `rounded-full px-3 py-1 text-sm font-medium ${actual === k ? 'bg-principal text-sobre-principal' : 'bg-relleno text-texto-medio hover:bg-relleno-fuerte'}`
  return (
    <nav className="flex gap-2" aria-label="Marketplace">
      <Link href="/publicaciones/marketplace" className={c('publicar')} aria-current={actual === 'publicar' ? 'page' : undefined}>Publicar</Link>
      <Link href="/publicaciones/marketplace/mensajes" className={`${c('mensajes')} inline-flex items-center gap-1.5`} aria-current={actual === 'mensajes' ? 'page' : undefined}>
        Mensajes <Nuevo clave="marketplace_mensajes" />
      </Link>
    </nav>
  )
}
