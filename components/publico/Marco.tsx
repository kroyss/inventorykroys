import { LineaTitular } from '@/components/legal/PaginaLegal'
import { SITIO, APP, REDES } from '@/lib/seo'
import { SelloMeta } from '@/components/publico/SelloMeta'
import type { Bloque } from '@/lib/guias'

// Cabecera y pie de las guías públicas (02-12-2026; 19-12: + Soluciones, Aprende y Comunidad). Mismo estilo que /inicio y /precios.
// Las páginas del sitio público van con ruta relativa (sirven igual en el dominio raíz y en la app); el inicio, el
// login y el registro, con la dirección completa (viven en un dominio fijo).

const MENU = [
  { t: 'Soluciones', h: '/soluciones' },
  { t: 'Cómo funciona', h: '/como-funciona' },
  { t: 'Precios', h: '/precios' },
  { t: 'Guías', h: '/guias' },
]

export function Cabecera() {
  return (
    <header className="bg-neutral-950 text-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <a href={`${SITIO}/`} className="whitespace-nowrap py-2.5 text-sm font-semibold tracking-tight">El Comerciante <span className="text-lime-400">Digital</span></a>
        <nav className="flex items-center gap-1 sm:gap-2">
          {MENU.map(m => (
            <a key={m.h} href={m.h} className="hidden rounded-lg px-2.5 py-1.5 text-sm text-neutral-300 transition hover:bg-white/5 hover:text-white sm:inline-block">{m.t}</a>
          ))}
          <a href={`${APP}/login`} className="hidden rounded-lg border border-white/20 px-3.5 py-2.5 text-sm font-medium min-[400px]:inline-block transition hover:border-white/40 hover:bg-white/5">Entrar</a>
          <a href={`${APP}/registro`} className="whitespace-nowrap rounded-lg bg-lime-400 px-3.5 py-2.5 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300">Prueba gratis</a>
        </nav>
      </div>
      {/* En el celular el menú va en una segunda fila (sin menú desplegable: son 3 enlaces + Entrar). */}
      <nav className="flex gap-1 overflow-x-auto px-3 pb-3 sm:hidden">
        {MENU.map(m => (
          <a key={m.h} href={m.h} className="shrink-0 rounded-lg bg-white/5 px-3 py-2.5 text-sm text-neutral-200">{m.t}</a>
        ))}
        {/* En pantallas muy angostas «Entrar» no entra arriba: va aquí. */}
        <a href={`${APP}/login`} className="ml-auto shrink-0 rounded-lg border border-white/20 px-3 py-2.5 text-sm font-medium min-[400px]:hidden">Entrar</a>
      </nav>
    </header>
  )
}

export function Pie() {
  const anio = new Date().getFullYear()
  return (
    <footer className="border-t border-neutral-200 bg-white py-8 text-center text-xs text-neutral-500">
      <nav className="mb-3 flex flex-wrap justify-center gap-x-4 gap-y-2 px-5 text-sm">
        <a href={`${SITIO}/`} className="inline-block py-2.5 hover:text-neutral-800">Inicio</a>
        <a href="/soluciones" className="inline-block py-2.5 hover:text-neutral-800">Soluciones</a>
        <a href="/como-funciona" className="inline-block py-2.5 hover:text-neutral-800">Cómo funciona</a>
        <a href="/guias" className="inline-block py-2.5 hover:text-neutral-800">Guías</a>
        <a href="/aprende" className="inline-block py-2.5 hover:text-neutral-800">Aprende</a>
        <a href="/videos" className="inline-block py-2.5 hover:text-neutral-800">Videos</a>
        <a href="/comunidad" className="inline-block py-2.5 hover:text-neutral-800">Comunidad</a>
        <a href="/tasa" className="inline-block py-2.5 hover:text-neutral-800">Tasa BCV</a>
        <a href="/precios" className="inline-block py-2.5 hover:text-neutral-800">Precios</a>
        <a href="/despegue" className="inline-block py-2.5 hover:text-neutral-800">Programa Despegue</a>
      </nav>
      <nav aria-label="Redes" className="mb-3 flex flex-wrap justify-center gap-x-4 gap-y-1 px-5">
        {REDES.map(r => <a key={r.h} href={r.h} target="_blank" rel="noreferrer" className="inline-block py-2.5 hover:text-neutral-800">{r.t}</a>)}
      </nav>
      <div className="mb-3"><SelloMeta /></div>
      © {anio} El Comerciante Digital
      {' · '}<a href={`${APP}/terminos`} className="inline-block py-2.5 hover:text-neutral-800">Términos</a>
      {' · '}<a href={`${APP}/privacidad`} className="inline-block py-2.5 hover:text-neutral-800">Privacidad</a>
      <p className="mx-auto mt-3 max-w-xl px-5 text-[11px] leading-relaxed text-neutral-400">
        No somos parte de MercadoLibre. MercadoLibre, MercadoEnvíos, WhatsApp, Instagram y Messenger son marcas de sus dueños; las usamos solo para describir con qué trabajan nuestras herramientas.
      </p>
      <LineaTitular />
    </footer>
  )
}

/** Convierte **negrita** y [texto](/ruta) de las guías en elementos (sin HTML crudo). */
export function Texto({ t }: { t: string }) {
  const partes: React.ReactNode[] = []
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)/g
  let ultimo = 0, m: RegExpExecArray | null, k = 0
  while ((m = re.exec(t))) {
    if (m.index > ultimo) partes.push(t.slice(ultimo, m.index))
    if (m[1]) partes.push(<strong key={k++} className="font-semibold text-neutral-900">{m[1]}</strong>)
    else partes.push(<a key={k++} href={m[3]} className="font-medium text-lime-700 underline decoration-lime-400/60 underline-offset-2 hover:text-lime-800">{m[2]}</a>)
    ultimo = re.lastIndex
  }
  if (ultimo < t.length) partes.push(t.slice(ultimo))
  return <>{partes}</>
}

/** Párrafos, listas, tablas y notas de las guías y de las páginas de soluciones (antes vivía en la página de la guía). */
export function Bloques({ b }: { b: Bloque[] }) {
  return <>{b.map((x, i) => {
    if (typeof x === 'string') return <p key={i} className="leading-relaxed text-neutral-700"><Texto t={x} /></p>
    if ('lista' in x) return (
      <ul key={i} className="list-disc space-y-1.5 pl-5 text-neutral-700 marker:text-lime-600">
        {x.lista.map((l, j) => <li key={j} className="leading-relaxed"><Texto t={l} /></li>)}
      </ul>
    )
    if ('tabla' in x) return (
      <div key={i} className="overflow-x-auto rounded-xl border border-neutral-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-neutral-100 text-left text-neutral-600"><tr>{x.tabla.cab.map(c => <th key={c} className="px-4 py-2 font-semibold">{c}</th>)}</tr></thead>
          <tbody>{x.tabla.filas.map((f, j) => <tr key={j} className="border-t border-neutral-100">{f.map((c, k) => <td key={k} className="px-4 py-2 tabular-nums text-neutral-800">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )
    return <p key={i} className="rounded-xl border border-lime-300 bg-lime-50 px-4 py-3 text-sm leading-relaxed text-neutral-800"><Texto t={x.nota} /></p>
  })}</>
}
