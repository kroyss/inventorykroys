import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'
import { SITIO, RUTAS_PUBLICAS, RUTAS_APP_PUBLICAS } from '@/lib/seo'
import { ES_STAGING } from '@/lib/entorno'
import { marca } from '@/lib/marca'

// robots.txt según el dominio que lo pide (02-12-2026, posicionamiento web):
//   elcomerciantedigital.com      → todo abierto + sitemap (es el sitio público).
//   app.elcomerciantedigital.com  → solo las páginas públicas; login y paneles cerrados (no aportan y gastan rastreo).
//   staging / marca vieja         → todo cerrado (copia de pruebas: nunca debe salir en Google).
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = ((await headers()).get('host') ?? '').toLowerCase().split(':')[0]
  if (ES_STAGING || marca().id !== 'ecd' || host.startsWith('staging.')) {
    return { rules: { userAgent: '*', disallow: '/' } }
  }
  if (host === 'elcomerciantedigital.com' || host === 'www.elcomerciantedigital.com') {
    return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: `${SITIO}/sitemap.xml`, host: SITIO }
  }
  // La app: las páginas públicas sí (por si alguien enlaza la dirección vieja: Google ve la canónica y la junta), lo demás no.
  const abiertas = [...RUTAS_PUBLICAS.filter(r => r !== '/'), ...RUTAS_APP_PUBLICAS]
  return {
    rules: { userAgent: '*', allow: [...abiertas.map(r => `${r}$`), ...abiertas.map(r => `${r}/`), '/marca/', '/_next/'], disallow: '/' },
    sitemap: `${SITIO}/sitemap.xml`,
  }
}
