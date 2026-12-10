import BajaCorreo from '@/components/correo/BajaCorreo'

// «Darme de baja» de los boletines (mig. 219): pública, sin sesión (proxy.ts "correo(?:/.*)?$").
export const metadata = { title: 'Novedades por correo · El Comerciante Digital', robots: { index: false } }

export default async function BajaPage({ searchParams }: { searchParams: Promise<{ t?: string; que?: string }> }) {
  const q = await searchParams
  return <BajaCorreo token={q.t ?? ''} resumen={q.que === 'resumen'} />
}
