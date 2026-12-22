import { GUIAS } from '@/lib/guias'
import { SOLUCIONES } from '@/lib/soluciones'
import { CUOTAS_IA, PLANES, PRECIO_DESDE } from '@/lib/planes'
import { SITIO, APP, TELEGRAM, INSTAGRAM } from '@/lib/seo'

// /llms.txt (02-12-2026, posicionamiento web): resumen del sitio para asistentes de IA (ChatGPT, Perplexity, Gemini…),
// formato llmstxt.org. Se arma con los mismos datos que las páginas (planes, guías): nunca queda desactualizado.
export const dynamic = 'force-static'

export function GET() {
  const t = [
    '# El Comerciante Digital',
    '',
    '> Herramientas y acompañamiento para vendedores de MercadoLibre Venezuela: preguntas y mensajes con IA, calificaciones, guías ZOOM y TEALCA, pagos de MercadoEnvíos, inventario, Radar de Oportunidades y el Programa Despegue. No es parte de MercadoLibre.',
    '',
    `Planes desde $${PRECIO_DESDE}/mes, cobrados en bolívares a tasa BCV, sin porcentaje de las ventas. Cada plan incluye créditos de IA todos los meses (de ${CUOTAS_IA.esencial[0]} a ${CUOTAS_IA.completo[CUOTAS_IA.completo.length - 1]} según el plan y las ventas); las recargas no vencen. Prueba gratis de 15 días. Soporte por Telegram.`,
    '',
    '## Páginas',
    `- [Inicio](${SITIO}/): qué hacemos.`,
    `- [Planes y precios](${SITIO}/precios): ${PLANES.map(p => `${p.nombre} (${p.resumen.replace(/\.$/, '')})`).join('; ')}.`,
    `- [Cómo funciona](${SITIO}/como-funciona): cada parte del sistema con capturas (preguntas y mensajes con IA, calificaciones, guías ZOOM y TEALCA, reporte de guías, pagos de MercadoEnvíos, stock, inventario y Radar).`,
    `- [Sistema para vendedores de MercadoLibre Venezuela](${SITIO}/soluciones): resumen de lo que resuelve y cómo elegir un sistema.`,
    ...SOLUCIONES.map(x => `- [${x.nombre}](${SITIO}/soluciones/${x.slug}): ${x.bajada}`),
    `- [Aprende a vender en MercadoLibre Venezuela](${SITIO}/aprende): las guías gratis en orden, paso a paso.`,
    `- [Videos](${SITIO}/videos): Curso Vendedor y la serie Vendedor Desde Cero (de cero a MercadoLíder en 60 días), en YouTube.`,
    `- [Comunidad de vendedores](${SITIO}/comunidad): grupo gratis de Telegram de vendedores de MercadoLibre Venezuela.`,
    `- [Dólar BCV hoy](${SITIO}/tasa): tasa oficial del BCV del día.`,
    `- [Programa Despegue](${SITIO}/despegue): 8 semanas de acompañamiento para vender en MercadoLibre Venezuela.`,
    `- [Prueba gratis 15 días](${APP}/registro)`,
    '',
    '## Guías',
    ...GUIAS.map(g => `- [${g.titulo}](${SITIO}/guias/${g.slug}): ${g.resumen}`),
    '',
    '## Contacto',
    `- Telegram: ${TELEGRAM}`,
    `- Instagram: ${INSTAGRAM}`,
    '',
  ].join('\n')
  return new Response(t, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } })
}
