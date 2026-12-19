import { GUIAS } from '@/lib/guias'
import { metaPublica, JsonLd, ldMigas } from '@/lib/seo'
import { Cabecera, Pie } from '@/components/publico/Marco'

// Índice de guías públicas (02-12-2026, posicionamiento web). Sin login (proxy.ts: "guias").
export const metadata = metaPublica({
  titulo: 'Guías para vender en MercadoLibre Venezuela',
  descripcion: 'Guías prácticas para vender en MercadoLibre Venezuela: comisiones, envío gratis por peso, precios con tasa BCV, preguntas y reputación.',
  ruta: '/guias',
})

export default function GuiasPage() {
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Guías', ruta: '/guias' }])} />
      <Cabecera />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-10 sm:px-8 sm:py-14">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime-700">Guías</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-semibold tracking-tight text-neutral-900 sm:text-4xl">Vender en MercadoLibre Venezuela, explicado claro</h1>
        <p className="mt-3 max-w-2xl text-neutral-600">Lo que aprendimos vendiendo y acompañando vendedores: cuentas reales, sin vueltas.</p>
        {/* 19-12: las mismas guías en orden, de empezar a crecer (/aprende). */}
        <a href="/aprende" className="mt-5 inline-flex items-center gap-2 rounded-xl border border-lime-400 bg-lime-50 px-4 py-2.5 text-sm font-semibold text-lime-800 transition hover:bg-lime-100">¿Empiezas de cero? Síguelas en orden, paso a paso →</a>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {GUIAS.map(g => (
            <a key={g.slug} href={`/guias/${g.slug}`} className="group rounded-2xl border border-neutral-200 bg-white p-5 transition hover:border-lime-400 hover:shadow-sm">
              <h2 className="text-lg font-semibold tracking-tight text-neutral-900 group-hover:text-lime-800">{g.titulo}</h2>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600">{g.descripcion}</p>
              <p className="mt-3 text-xs text-neutral-400">{g.lectura} min de lectura</p>
            </a>
          ))}
        </div>
        <div className="mt-10 rounded-2xl bg-neutral-950 p-6 text-white sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <p className="font-semibold">Todas tus cuentas de MercadoLibre, en un solo lugar</p>
            <p className="mt-1 text-sm text-neutral-400">Preguntas y mensajes con IA, guías ZOOM y TEALCA, pagos de MercadoEnvíos e inventario.</p>
          </div>
          <a href="/como-funciona" className="mt-4 inline-flex shrink-0 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300 sm:mt-0">Ver cómo funciona</a>
        </div>
      </main>
      <Pie />
    </div>
  )
}
