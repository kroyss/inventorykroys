import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { tieneModulo } from '@/lib/modulos'
import { dbDeSesion } from '@/lib/session'
import { PageHeader } from '@/components/ui'
import CuentasConectadas, { type CuentaML } from '@/components/automatizaciones/CuentasConectadas'
import InicioAutomatizaciones, { type Herramienta } from '@/components/automatizaciones/InicioAutomatizaciones'
import { puede } from '@/lib/permisos'
import { leerCuentaVista } from '@/lib/cuentaVista'

export const metadata = { title: 'Automatiza' }

// Inicio del espacio Automatizaciones: lo pendiente ahora + todas las herramientas sobre
// MercadoLibre, agrupadas por momento de la venta. Lo que la empresa no tiene se muestra
// apagado (para saber que existe), salvo los módulos en pruebas, que ni aparecen.
export default async function AutomatizacionesPage() {
  const session = await getServerSession(authOptions)
  const u = session!.user
  const ve = u.country === 'VE'
  const ml = tieneModulo(u, 'preguntas')
  const despachos = ve && tieneModulo(u, 'despachos')
  const reportador = despachos && tieneModulo(u, 'reportador')
  const stock = ml && tieneModulo(u, 'alertas_stock')

  // Primer paso de una empresa nueva: sin cuentas de MercadoLibre conectadas casi nada funciona.
  const db = dbDeSesion(session!)
  const cuentas: CuentaML[] = ml ? (await db.query(
    `SELECT id, nickname, estado, ultimo_error IS NOT NULL AS con_error FROM ml_conexiones ORDER BY nickname`)).rows : []
  // 08-12 (mig. 216): «Qué cuentas ver» (ojos, mig. 217) se elige en el mismo botón (con 2 o más cuentas activas).
  const vista = ml ? await leerCuentaVista(db, u) : null
  const sinCuentas = ml && !cuentas.some(c => c.estado === 'activa')

  const grupos: { titulo: string; texto: string; items: Herramienta[] }[] = [
    {
      titulo: 'Antes y durante la venta', texto: 'Atender a los compradores de todas tus cuentas en un solo lugar.',
      items: [
        { href: '/preguntas', titulo: 'Preguntas', icono: 'preguntas', activa: ml, aviso: 'preguntas', urgente: true,
          pendiente: 'sin responder',
          texto: 'Todas tus cuentas en una bandeja; la IA responde con tu publicación y tu stock.' },
        { href: '/alertas-stock', titulo: 'Stock', icono: 'stock', activa: stock, aviso: 'alertas',
          pendiente: 'agotadas',
          texto: 'Lo que vendiste en los últimos 30 días y ya se agotó o está por agotarse en tus cuentas (por variante). Se revisa sola cada hora.' },
        { href: '/mensajes', titulo: 'Mensajes', icono: 'mensajes', activa: ml, aviso: 'mensajes', urgente: true,
          pendiente: 'conversaciones sin leer',
          texto: 'Los mensajes de tus ventas sin leer, de todas las cuentas, con el producto y el estado de la venta. Respondes desde aquí.' },
      ],
    },
    {
      titulo: 'Después de la venta', texto: 'Despachar, avisar la guía y cerrar cada venta con su calificación.',
      items: [
        { href: '/despachos', titulo: 'Despachos', icono: 'despachos', activa: despachos, aviso: 'despachos',
          pendiente: 'impresos, falta cerrar jornada',
          texto: 'Subes las etiquetas de Mercado Envíos (Zoom y Tealca) y salen 4 por hoja (o una por etiqueta en impresora térmica 10×15) con el producto y la nota de cada venta. Manifiesto por transportista.' },
        // 16-12 (mig. 227): rastreo de las guías ZOOM impresas; el pendiente = paquetes trabados (N días sin moverse).
        { href: '/despachos/rastreo?filtro=trabados', titulo: 'Rastreo ZOOM', icono: 'despachos', activa: despachos, aviso: 'zoom_trabados',
          pendiente: 'paquetes ZOOM trabados',
          texto: 'El estado en ZOOM de cada guía que imprimiste, consultado solo cada hora: en tránsito, en oficina, entregado. Te avisa los paquetes trabados y los que nadie retira.' },
        { href: '/reportador', titulo: 'Reportador', icono: 'reportador', activa: reportador, aviso: 'reportador',
          pendiente: 'guías por avisar',
          texto: 'Le escribe a cada comprador su número de guía después de cerrar la jornada: por la API, sin programa, o con el programa de la PC.' },
        { href: '/calificaciones', titulo: 'Calificaciones', icono: 'calificaciones', activa: ml, aviso: 'calificaciones',
          pendiente: 'ventas por calificar',
          texto: 'Las ventas sin calificar cruzadas con el sistema: lo cargado se concretó (positiva), lo que nunca entró no. Calificas en bloque.' },
        { href: '/calificaciones?ver=recibidas', titulo: 'Reputación', icono: 'reputacion', activa: ml, aviso: 'negativas', urgente: true,
          pendiente: 'negativas nuevas',
          texto: 'Tu termómetro de MercadoLibre y un aviso apenas te dejan una neutral o una negativa, con los 30 días que tienes para pedir que la cambien.' },
      ],
    },
  ]

  return (
    <div>
      <PageHeader title="Automatiza" subtitle="Lo que pasa en MercadoLibre, atendido desde aquí: preguntas, mensajes, despachos, guías y calificaciones"
        actions={ml && !sinCuentas ? <CuentasConectadas cuentas={cuentas} esAdmin={puede(u, 'ml_cuentas')}
          ocultas={vista ? cuentas.filter(c => c.estado === 'activa' && !vista.ids.includes(c.id)).map(c => c.id) : []} /> : undefined} />
      <InicioAutomatizaciones grupos={grupos} sinCuentas={sinCuentas} esAdmin={puede(u, 'ml_cuentas')} guia={ml && puede(u, 'ml_cuentas')} />
    </div>
  )
}
