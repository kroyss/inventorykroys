import { connection } from 'next/server'
import { getPublicRates } from '@/lib/publicRates'
import { metaPublica, JsonLd, ldMigas, ldPreguntas, SITIO, NOMBRE } from '@/lib/seo'
import { Cabecera, Pie, Texto } from '@/components/publico/Marco'
import Calculadora from '@/components/publico/Calculadora'
import { PLANES } from '@/lib/planes'

// Calculadora pública de ganancia en MercadoLibre Venezuela (02-12-2026, posicionamiento web). Sin login
// (proxy.ts: "calculadora$"). La tasa BCV sale de la última guardada por el cron (lib/publicRates.ts, nunca llama afuera).
export const metadata = metaPublica({
  titulo: 'Calculadora de ganancia de MercadoLibre Venezuela',
  descripcion: 'Calcula cuánto te queda de cada venta en MercadoLibre Venezuela: comisión, envío gratis por peso y tasa BCV del día. Gratis y sin registro.',
  ruta: '/calculadora',
})

const PREGUNTAS = [
  { p: '¿Cómo se calcula la ganancia en MercadoLibre Venezuela?', r: 'Al precio cobrado se le resta la comisión de MercadoLibre, el envío que te toque y el costo del producto. Si repones mercancía a una tasa distinta a la BCV, también se resta esa diferencia de cambio.' },
  { p: '¿Qué comisión cobra MercadoLibre Venezuela?', r: 'En las cuentas que manejamos la comisión por venta es del 12 %. Puede variar: confirma la tuya en tu facturación y cámbiala en la calculadora.' },
  { p: '¿Qué es el mínimo para envío gratis?', r: 'Es el precio mínimo que necesita un producto, según el peso de su paquete, para mantener el envío gratis de MercadoEnvíos. Si el precio con descuento queda por debajo, lo pierde.' },
]

const completo = PLANES.find(p => p.id === 'completo')

export default async function CalculadoraPage() {
  await connection()   // la tasa cambia durante el día
  const tasas = await getPublicRates().catch(() => null)
  const bcv = tasas?.ve.official_rate ?? 0
  const actualizada = tasas?.ve.updated_at
    ? new Date(tasas.ve.updated_at).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    : null
  const app = {
    '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Calculadora de ganancia de MercadoLibre Venezuela',
    url: `${SITIO}/calculadora`, applicationCategory: 'BusinessApplication', operatingSystem: 'Web', inLanguage: 'es-VE',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, publisher: { '@type': 'Organization', name: NOMBRE, url: `${SITIO}/` },
  }
  return (
    <div className="flex min-h-screen flex-col bg-neutral-50">
      <JsonLd data={app} />
      <JsonLd data={ldMigas([{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Calculadora', ruta: '/calculadora' }])} />
      <JsonLd data={ldPreguntas(PREGUNTAS)} />
      <Cabecera />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-8 sm:px-8 sm:py-12">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-lime-700">Gratis · sin registro</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight text-neutral-900 sm:text-4xl">Calculadora de ganancia de MercadoLibre Venezuela</h1>
        <p className="mt-3 max-w-2xl text-neutral-600">Pon el costo, el precio y el peso: te dice cuánto te queda después de la comisión, el envío y la tasa, si mantienes el envío gratis y a qué precio publicar.</p>
        <div className="mt-8"><Calculadora bcv={bcv} actualizada={actualizada} /></div>

        {completo && (
          <div className="mt-8 rounded-2xl bg-neutral-950 p-6 text-white sm:flex sm:items-center sm:justify-between sm:gap-6">
            <div>
              <p className="font-semibold">¿Tienes muchos productos?</p>
              <p className="mt-1 text-sm text-neutral-400">Con el plan {completo.nombre} ves la rentabilidad real y el envío gratis de cada producto de tu catálogo.</p>
            </div>
            <a href="/precios" className="mt-4 inline-flex shrink-0 rounded-xl bg-lime-400 px-5 py-3 text-sm font-semibold text-neutral-950 transition hover:bg-lime-300 sm:mt-0">Ver planes</a>
          </div>
        )}

        <section className="mt-12 max-w-3xl space-y-4">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Cómo funciona</h2>
          <p className="leading-relaxed text-neutral-700"><Texto t="Al precio cobrado (el publicado menos el descuento) se le resta la **comisión de MercadoLibre**, la parte del **envío gratis** que te toca y el **costo del producto**. Si repones mercancía a una tasa más alta que la BCV, la calculadora resta también esa **diferencia de cambio**. La explicación completa, con ejemplo, está en [comisión de MercadoLibre Venezuela](/guias/comision-mercadolibre-venezuela)." /></p>
          <p className="leading-relaxed text-neutral-700"><Texto t="El mínimo para envío gratis sale de la tabla de MercadoEnvíos por peso: [ver la tabla completa](/guias/envio-gratis-mercadoenvios-venezuela)." /></p>
        </section>

        <section className="mt-10 max-w-3xl">
          <h2 className="text-xl font-semibold tracking-tight text-neutral-900 sm:text-2xl">Preguntas frecuentes</h2>
          <div className="mt-4 divide-y divide-neutral-200 rounded-2xl border border-neutral-200 bg-white">
            {PREGUNTAS.map(x => (
              <details key={x.p} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-medium text-neutral-900"><span className="mr-2 inline-block text-lime-600 transition group-open:rotate-90">›</span>{x.p}</summary>
                <p className="mt-2 pl-5 text-sm leading-relaxed text-neutral-700">{x.r}</p>
              </details>
            ))}
          </div>
        </section>
      </main>
      <Pie />
    </div>
  )
}
