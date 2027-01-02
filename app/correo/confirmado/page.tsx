import Link from 'next/link'

// Después de «Confirmar mi correo» (mig. 219): pública, sin sesión (proxy.ts "correo(?:/.*)?$").
export const metadata = { title: 'Correo · El Comerciante Digital', robots: { index: false } }

export default async function CorreoConfirmado({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const ok = (await searchParams).ok === '1'
  return (
    <main className="min-h-dvh bg-suave flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-linea bg-tarjeta p-6 text-center shadow-sm">
        <p className="text-xs font-bold tracking-wide text-info-texto">El Comerciante Digital</p>
        <p className="mt-4 text-4xl" aria-hidden>{ok ? '✅' : '⚠️'}</p>
        <h1 className="mt-2 text-lg font-semibold text-texto-fuerte">{ok ? 'Tu correo quedó confirmado' : 'Este enlace no sirve'}</h1>
        <p className="mt-2 text-sm text-texto-suave">
          {ok ? 'Ya te pueden llegar los avisos de tu cuenta y recuperar tu clave con él.'
            : 'Puede que el correo de tu cuenta haya cambiado. Entra y pide otro enlace desde Mi cuenta.'}
        </p>
        <Link href={ok ? '/' : '/mi-cuenta'} className="mt-5 inline-block rounded-lg bg-info-solido px-4 py-2 text-sm font-medium text-sobre-color hover:bg-info-solido-fuerte">
          {ok ? 'Entrar al sistema' : 'Ir a Mi cuenta'}
        </Link>
      </div>
    </main>
  )
}
