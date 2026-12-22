import NovedadesPagina from '@/components/layout/NovedadesPagina'

export const metadata = { title: 'Avisos y novedades' }

// Celular: "Más" → Avisos y novedades (en la computadora es la campana de la barra, components/layout/NovedadesNav.tsx).
export default function Novedades() {
  return <NovedadesPagina />
}
