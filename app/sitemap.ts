import type { MetadataRoute } from 'next'
import { SITIO } from '@/lib/seo'
import { GUIAS } from '@/lib/guias'
import { SOLUCIONES } from '@/lib/soluciones'

// sitemap.xml del sitio público (02-12-2026). Solo direcciones del dominio raíz: las de la app (registro, legales) se
// encuentran por los enlaces. Al sumar una guía nueva en lib/guias.ts entra sola.
export default function sitemap(): MetadataRoute.Sitemap {
  const hoy = new Date()
  const u = (ruta: string) => (ruta === '/' ? `${SITIO}/` : `${SITIO}${ruta}`)
  return [
    { url: u('/'), lastModified: hoy, changeFrequency: 'weekly', priority: 1 },
    { url: u('/precios'), lastModified: hoy, changeFrequency: 'monthly', priority: 0.9 },
    { url: u('/como-funciona'), lastModified: hoy, changeFrequency: 'monthly', priority: 0.9 },
    // 19-12: páginas por función (lib/soluciones.ts), la ruta de aprendizaje y la comunidad.
    { url: u('/soluciones'), lastModified: hoy, changeFrequency: 'monthly', priority: 0.9 },
    ...SOLUCIONES.map(x => ({ url: u(`/soluciones/${x.slug}`), lastModified: hoy, changeFrequency: 'monthly' as const, priority: 0.8 })),
    { url: u('/aprende'), lastModified: hoy, changeFrequency: 'weekly', priority: 0.8 },
    { url: u('/comunidad'), lastModified: hoy, changeFrequency: 'monthly', priority: 0.6 },
    { url: u('/videos'), lastModified: hoy, changeFrequency: 'weekly', priority: 0.7 },
    { url: u('/guias'), lastModified: hoy, changeFrequency: 'weekly', priority: 0.8 },
    ...GUIAS.map(g => ({ url: u(`/guias/${g.slug}`), lastModified: new Date(g.actualizada), changeFrequency: 'monthly' as const, priority: 0.7 })),
    { url: u('/despegue'), lastModified: hoy, changeFrequency: 'monthly', priority: 0.8 },
    { url: u('/tasa'), lastModified: hoy, changeFrequency: 'daily', priority: 0.6 },
  ]
}
