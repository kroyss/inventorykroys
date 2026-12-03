import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import { dbDeSesion } from '@/lib/session'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { PageHeader } from '@/components/ui'
import { VistoNuevo } from '@/components/ui/Nuevo'
import { ajustesPresupuesto } from '@/lib/presupuestos'
import PresupuestosClient, { type ProductoPres } from '@/components/ventas/PresupuestosClient'
import PublicacionesMLTabs from '@/components/productos/PublicacionesMLTabs'

export const metadata = { title: 'Presupuestos' }

// 03-12 (el dueño): Presupuestos del Inventario Básico, pestaña de Publicaciones. La misma pantalla que Ventas →
// Presupuestos, pero los productos son las publicaciones de MercadoLibre (título, precio y disponible; en VE lo que está
// en Bs pasa a $ con el BCV más reciente, igual que el Catálogo PDF) y «Aceptado» solo marca el estado (sin Ventas).
// Con el Inventario Completo se usa /ventas/presupuestos.
export default async function PresupuestosBasicoPage() {
  const session = await getServerSession(authOptions)
  const u = session!.user
  if (!inventarioFase1(u)) redirect('/ventas/presupuestos')
  if (!tieneModulo(u, 'presupuestos') || !puede(u, 'ver_productos')) redirect('/dashboard')
  const db = dbDeSesion(session!)
  const co = u.country === 'CO'
  const [{ rows }, ajustes] = await Promise.all([
    db.query(`
      SELECT ROW_NUMBER() OVER (ORDER BY c.titulo)::int AS id, c.item_id AS code, c.titulo AS name,
             COALESCE(c.disponible, 0)::int AS stock,
             COALESCE(ROUND((CASE WHEN c.moneda = 'VES' THEN c.precio / NULLIF(t.bcv, 0) ELSE c.precio END)::numeric, 2), 0)::float AS precio,
             c.thumbnail AS foto
      FROM ml_catalogo c
      LEFT JOIN LATERAL (SELECT r.official_rate::float AS bcv FROM venezuela_exchange_rates r
                         ORDER BY r.rate_date DESC, r.created_at DESC LIMIT 1) t ON c.moneda = 'VES'
      WHERE c.estado IN ('active', 'paused') AND c.titulo IS NOT NULL
      ORDER BY c.titulo`),
    ajustesPresupuesto(db, u.empresaNombre ?? ''),
  ])
  return (
    <div>
      <VistoNuevo clave="presupuestos" />
      <div className="print:hidden"><PublicacionesMLTabs user={u} actual="presupuestos" /></div>
      <div className="print:hidden"><PageHeader title="Presupuestos" subtitle="Cotizaciones con tu logo a partir de tus publicaciones, para mandar en PDF por WhatsApp" /></div>
      <PresupuestosClient productos={rows as ProductoPres[]} ajustes={ajustes} monedaBase={co ? 'COP' : 'USD'} deML />
    </div>
  )
}
