// «Proveedor de tecnología de Meta» (29-12-2026, el dueño: que se vea en la web). Es el nombre exacto de lo que Meta dio ese
// día: negocio verificado, app revisada y aprobada (WhatsApp, Instagram y Messenger) y rol de proveedor de tecnología.
// NO decir «Meta Business Partner» ni usar el logo de Meta: es otro programa, con su propia insignia, que todavía no tenemos.
const CHECK = 'm9 12 2 2 4-4M12 2.5l2.4 1.8 3-.1 1 2.800 2.400 1.700-.900 2.800.900 2.800-2.400 1.700-1 2.800-3-.100L12 20.500l-2.400-1.800-3 .100-1-2.800-2.400-1.700.900-2.800-.900-2.800 2.400-1.700 1-2.800 3 .100z'
function Check({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={CHECK} /></svg>
  )
}

/** Una línea para fondos oscuros (portada) o claros (pies de página, registro). */
export function SelloMeta({ oscuro = false, className = '' }: { oscuro?: boolean; className?: string }) {
  return (
    <p className={`inline-flex items-center gap-2 text-sm font-medium ${oscuro ? 'text-neutral-200' : 'text-neutral-700'} ${className}`}>
      <Check className={`h-5 w-5 shrink-0 ${oscuro ? 'text-lime-400' : 'text-lime-700'}`} />
      Proveedor de tecnología de Meta
    </p>
  )
}

/** Bloque de la portada: qué significa. */
export function BloqueMeta() {
  return (
    <section className="grid gap-6 rounded-3xl bg-neutral-950 p-6 text-white sm:p-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-12">
      <div>
        <h2 className="text-3xl font-semibold tracking-tight [text-wrap:balance] sm:text-4xl">Somos proveedor de tecnología de Meta.</h2>
        <p className="mt-4 max-w-lg leading-relaxed text-neutral-300 lg:text-lg">
          La empresa detrás de WhatsApp, Instagram y Facebook verificó nuestro negocio, revisó nuestra app y la aprobó.
        </p>
      </div>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {['Negocio verificado por Meta', 'App aprobada para WhatsApp, Instagram y Messenger', 'Conexión oficial, sin pedirte tus claves'].map(t => (
          <li key={t} className="flex items-center gap-3 py-4 font-medium"><Check className="h-6 w-6 shrink-0 text-lime-400" />{t}</li>
        ))}
      </ul>
    </section>
  )
}
