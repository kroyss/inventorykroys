import { notFound } from 'next/navigation'
import { SOLUCIONES, solucionPorSlug } from '@/lib/soluciones'
import { metaPublica } from '@/lib/seo'
import { PaginaSolucion } from '@/components/publico/PaginaSolucion'

// Una página por función (19-12-2026, posicionamiento web). Solo existen las de lib/soluciones.ts (las demás dan 404).
// Sin login (proxy.ts: "soluciones"); en la raíz la deja pasar nginx (snippets/ecd_seo.conf).
export const dynamicParams = false
export function generateStaticParams() {
  return SOLUCIONES.map(s => ({ slug: s.slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const s = solucionPorSlug((await params).slug)
  if (!s) return {}
  return metaPublica({ titulo: s.titulo, descripcion: s.descripcion, ruta: `/soluciones/${s.slug}` })
}

export default async function SolucionPage({ params }: { params: Promise<{ slug: string }> }) {
  const s = solucionPorSlug((await params).slug)
  if (!s) notFound()
  return <PaginaSolucion s={s} />
}
