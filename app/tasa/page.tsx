import { getPublicRates } from '@/lib/publicRates'
import TasaBoard from '@/components/tasa/TasaBoard'
import { marca } from '@/lib/marca'
import { metaPublica, JsonLd, ldPreguntas } from '@/lib/seo'

// 02-12 (posicionamiento web): título y texto pensados para «tasa BCV hoy». Solo se nombra la tasa oficial del BCV
// (la referencial se muestra en el tablero pero no se usa como palabra clave ni en el texto).
export const metadata = metaPublica({
  titulo: 'Tasa BCV hoy: dólar oficial en Venezuela',
  descripcion: 'Tasa oficial del BCV de hoy en Venezuela, actualizada varias veces al día, con conversor de dólares a bolívares. También la TRM de Colombia.',
  ruta: '/tasa',
})
export const dynamic = 'force-dynamic' // siempre lee la última tasa, nunca cachea el HTML

const PREGUNTAS = [
  { p: '¿Cada cuánto se actualiza la tasa?', r: 'Varias veces al día de lunes a viernes y una vez el sábado en la mañana, desde la publicación oficial del BCV.' },
  { p: '¿Qué tasa se usa para cobrar en MercadoLibre Venezuela?', r: 'Lo habitual es publicar en dólares y cobrar el equivalente en bolívares a la tasa BCV del día.' },
]

export default async function TasaPage() {
  const initial = await getPublicRates()
  const m = marca()
  return (
    <>
      <JsonLd data={ldPreguntas(PREGUNTAS)} />
      <TasaBoard initial={initial} marca={m.id === 'ecd' ? m.nombre : 'Syncsora'} />
      <section className="bg-[#14171C] px-4 pb-14 text-[#B9B5AB]">
        <div className="mx-auto w-full max-w-sm space-y-4 text-sm leading-relaxed">
          <h2 className="text-base font-semibold text-[#E8E4DA]">Tasa BCV de hoy</h2>
          <p>La tasa oficial del Banco Central de Venezuela (BCV) es la que se usa para cobrar en bolívares lo que se publica en dólares. Acá la ves al día, con la hora de la última actualización y un conversor rápido.</p>
          {PREGUNTAS.map(x => (
            <div key={x.p}>
              <h3 className="font-medium text-[#E8E4DA]">{x.p}</h3>
              <p className="mt-1">{x.r}</p>
            </div>
          ))}
          <p>
            ¿Vendes en MercadoLibre? Calcula cuánto te queda de cada venta con la tasa de hoy en la{' '}
            <a href="/calculadora" className="font-medium text-[#FFB020] underline underline-offset-2">calculadora de ganancia</a>, o lee las{' '}
            <a href="/guias" className="font-medium text-[#FFB020] underline underline-offset-2">guías para vender en MercadoLibre Venezuela</a>.
          </p>
        </div>
      </section>
    </>
  )
}
