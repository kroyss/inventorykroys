import type { Metadata } from 'next'

// Posicionamiento web (02-12-2026). Una sola fuente para las direcciones y los metadatos de las páginas públicas.
//
// El sitio público vive en el dominio raíz (SITIO). La app (login, paneles) vive en APP. Las páginas públicas también
// se pueden abrir en APP (por compatibilidad con enlaces viejos), pero su dirección CANÓNICA es siempre la del dominio
// raíz: así Google junta todo en un solo dominio y no las ve como contenido duplicado.
// nginx del dominio raíz deja pasar solo las rutas de RUTAS_PUBLICAS (ver docs/SEO.md).

export const SITIO = 'https://elcomerciantedigital.com'
export const APP = 'https://app.elcomerciantedigital.com'
export const NOMBRE = 'El Comerciante Digital'
export const IMAGEN_COMPARTIR = `${SITIO}/marca/ecd-compartir.png`
export const LOGO = `${SITIO}/marca/ecd.png`
export const INSTAGRAM = 'https://www.instagram.com/comerciantedigital.ve/'
export const TELEGRAM = 'https://t.me/elcomerciantedigital'
export const YOUTUBE_PLAYLIST = 'https://www.youtube.com/playlist?list=PLECJe7v2_uYU'
// 02-12 (el dueño): perfiles oficiales. Van en `sameAs` (así Google une la web con sus redes) y en el pie.
export const YOUTUBE = 'https://www.youtube.com/@elcomerciantedigital'
export const TIKTOK = 'https://www.tiktok.com/@comerciantedigital.ve'
export const COMUNIDAD = 'https://t.me/comerciantedigitalve'
export const REDES = [
  { t: 'Instagram', h: INSTAGRAM }, { t: 'TikTok', h: TIKTOK }, { t: 'YouTube', h: YOUTUBE },
  { t: 'Telegram', h: TELEGRAM }, { t: 'Comunidad de Vendedores', h: COMUNIDAD },
]

/** Páginas públicas del dominio raíz (van al sitemap; las guías se agregan aparte desde lib/guias.ts). */
export const RUTAS_PUBLICAS = ['/', '/como-funciona', '/precios', '/guias', '/despegue', '/tasa', '/soluciones', '/aprende', '/comunidad', '/videos'] as const
/** Páginas públicas que viven solo en la app (formulario y legales): robots las deja leer, el resto de la app no. */
export const RUTAS_APP_PUBLICAS = ['/registro', '/terminos', '/privacidad', '/fundadores', '/extension'] as const

/** Metadatos de una página pública: título, descripción, canónica en el dominio raíz y vista previa al compartir. */
export function metaPublica({ titulo, descripcion, ruta, absoluto, tipo = 'website', imagen = IMAGEN_COMPARTIR }: {
  titulo: string; descripcion: string; ruta: string; absoluto?: boolean; tipo?: 'website' | 'article'; imagen?: string
}): Metadata {
  const url = ruta === '/' ? `${SITIO}/` : `${SITIO}${ruta}`
  return {
    // 22-12: Google corta cerca de 60 letras. La marca va al final solo si cabe (Google ya muestra el nombre del sitio arriba).
    title: { absolute: absoluto || titulo.length + NOMBRE.length + 3 > 60 ? titulo : `${titulo} — ${NOMBRE}` },
    description: descripcion,
    alternates: { canonical: url },
    openGraph: {
      type: tipo, url, siteName: NOMBRE, locale: 'es_VE', title: titulo, description: descripcion,
      images: [{ url: imagen, width: 1200, height: 630, type: 'image/png', alt: NOMBRE }],
    },
    twitter: { card: 'summary_large_image', title: titulo, description: descripcion, images: [imagen] },
  }
}

/** Datos estructurados de la organización (van en la portada). */
export function ldOrganizacion() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization', '@id': `${SITIO}/#organizacion`, name: NOMBRE, url: `${SITIO}/`, logo: LOGO,
        sameAs: [INSTAGRAM, TIKTOK, YOUTUBE, TELEGRAM, COMUNIDAD],
        areaServed: { '@type': 'Country', name: 'Venezuela' },
        contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', url: TELEGRAM, availableLanguage: 'es' },
      },
      { '@type': 'WebSite', '@id': `${SITIO}/#sitio`, name: NOMBRE, url: `${SITIO}/`, inLanguage: 'es-VE', publisher: { '@id': `${SITIO}/#organizacion` } },
    ],
  }
}

/** Preguntas frecuentes en formato schema.org (ayuda a buscadores y asistentes de IA a entender las respuestas). */
export function ldPreguntas(preguntas: { p: string; r: string }[]) {
  return {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: preguntas.map(x => ({ '@type': 'Question', name: x.p, acceptedAnswer: { '@type': 'Answer', text: x.r } })),
  }
}

/** Migas de pan (Inicio › Guías › Artículo). */
export function ldMigas(items: { nombre: string; ruta: string }[]) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.nombre, item: x.ruta === '/' ? `${SITIO}/` : `${SITIO}${x.ruta}` })),
  }
}

/** Script JSON-LD listo para meter en la página (el `<` se escapa para que nunca cierre la etiqueta). */
export function JsonLd({ data }: { data: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
}

/** Video de YouTube en formato schema.org (19-12: así Google muestra la página con la miniatura y en la pestaña Videos). */
export function ldVideo(v: { id: string; titulo: string; desc: string; fecha: string; seg?: number }) {
  const d = v.seg ? `PT${Math.floor(v.seg / 60)}M${v.seg % 60}S` : undefined
  return {
    '@context': 'https://schema.org', '@type': 'VideoObject', name: v.titulo, description: v.desc || v.titulo,
    thumbnailUrl: [`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`], uploadDate: v.fecha, ...(d ? { duration: d } : {}),
    embedUrl: `https://www.youtube.com/embed/${v.id}`, inLanguage: 'es',
    publisher: { '@type': 'Organization', name: NOMBRE, logo: { '@type': 'ImageObject', url: LOGO } },
  }
}
