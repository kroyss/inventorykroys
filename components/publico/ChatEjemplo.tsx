// Conversación de ejemplo respondida por la IA (portada y Cómo funciona). En el teléfono sale solo la primera.
const CHAT = [
  { h: '11:42 p. m.', p: '¿Sirve para carro y moto?', r: 'Sí, sirve para los dos. Trae el soporte para manubrio y el de rejilla.' },
  { h: '11:58 p. m.', p: '¿Cuánto tarda en llegar a Mérida?', r: 'Despachamos mañana. Por ZOOM o TEALCA suele llegar en 2 a 3 días hábiles.' },
]
export default function ChatEjemplo() {
  return (
    <div className="space-y-5 rounded-2xl border border-neutral-200 bg-white p-5 shadow-lg shadow-neutral-900/5 sm:p-8">
      {CHAT.map((m, k) => (
        <div key={m.h} className={`${k ? 'hidden sm:block ' : ''}space-y-2 text-sm sm:text-base`}>
          <p className="text-xs tabular-nums text-neutral-500">{m.h}</p>
          <p className="w-fit max-w-[85%] rounded-2xl rounded-tl-sm bg-neutral-100 px-4 py-2.5 text-neutral-900">{m.p}</p>
          <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-lime-200 px-4 py-2.5 text-neutral-950">{m.r}</p>
        </div>
      ))}
      <p className="text-right text-xs text-neutral-500">Conversación de ejemplo, respondida por la IA</p>
    </div>
  )
}
