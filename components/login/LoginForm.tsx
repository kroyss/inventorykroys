'use client'
import { signIn } from 'next-auth/react'
import { CUENTA_VENCIDA, RADAR_URL, SOLO_RADAR, TELEGRAM_SOPORTE, textoCuentaPausada } from '@/lib/cuenta'
import { useState, FormEvent, KeyboardEvent } from 'react'

import { SelloMeta } from '@/components/publico/SelloMeta'
import type { Marca } from '@/lib/marca'

// Formulario de entrada. La marca (logo, nombre) llega del servidor: app/login/page.tsx.
// No se pide país ni empresa: se entra a la primera empresa del usuario y, si tiene más
// de una (VE / CO), se cambia arriba a la derecha.
export default function LoginForm({ marca }: { marca: Marca }) {
  const [error, setError]       = useState('')
  const [pausada, setPausada]   = useState<string | null>(null)   // cuenta pausada: motivo (lib/cuenta.ts)
  // Cuenta vencida (prueba o plan, mig. 141): "Pagar mi plan" entra a /renovar con los mismos datos, sin volver a escribirlos.
  const [renovar, setRenovar]   = useState<{ usuario: string; clave: string } | null>(null)
  const [abriendo, setAbriendo] = useState(false)
  const [loading, setLoading]   = useState(false)
  const [verClave, setVerClave] = useState(false)
  const [mayus, setMayus]       = useState(false)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const form    = new FormData(e.currentTarget)
    const result  = await signIn('credentials', {
      username: form.get('username'),
      password: form.get('password'),
      redirect: false,
    })

    if (result?.ok) {
      // Cada inicio de sesión vuelve a ofrecer el video de bienvenida (BienvenidaVideo): el
      // "Verlo después" de antes vivía en la pestaña y pasaba a otro usuario o a otro ingreso.
      try { sessionStorage.removeItem('bienvenida_pospuesta') } catch { /* sin storage */ }
      // Vuelve a donde iba (p. ej. el link /conectar abierto sin sesión); solo rutas propias.
      const destino = new URLSearchParams(window.location.search).get('callbackUrl') ?? '/'
      let ruta = '/'
      try {
        const u = new URL(destino, window.location.origin)
        if (u.origin === window.location.origin) ruta = u.pathname + u.search
      } catch { /* destino inválido: inicio */ }
      // Navegación COMPLETA (no router.push): si la sesión venció estando en una página, el navegador
      // guardó "esa página → /login" y router.push lo reusaba, volviendo al login hasta un F5.
      window.location.assign(ruta)
    } else {
      // Cuenta pausada (19-10): recuadro con el motivo y el botón a Telegram, no la línea roja de clave mala.
      const [codigo, motivo, fecha] = (result?.error ?? '').split('|')
      if (codigo === CUENTA_VENCIDA) {
        setPausada(textoCuentaPausada(motivo ?? 'prueba', fecha)); setError('')
        setRenovar(motivo === 'corte_fundadores' ? null : { usuario: String(form.get('username') ?? ''), clave: String(form.get('password') ?? '') })
      }
      else if (codigo === SOLO_RADAR) {
        setPausada(`Tu cuenta es del Radar de Oportunidades: entra en ${RADAR_URL.replace('https://', '')}. Si quieres el Sistema de automatizaciones, escríbenos.`)
        setError('')
      }
      else { setPausada(null); setError('Usuario o contraseña incorrectos') }
      setLoading(false)
    }
  }

  // Acceso de 2 h solo para Mi plan (lib/cobros.ts): queda en la pestaña y /renovar lo usa.
  async function abrirRenovar() {
    if (!renovar) return
    setAbriendo(true)
    const r = await fetch('/api/mi-plan/entrar', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(renovar) }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    if (!r?.ok || !d.acceso) { setAbriendo(false); setError(d.error ?? 'No se pudo abrir: vuelve a intentar'); return }
    try { sessionStorage.setItem('renovar', d.acceso) } catch { /* sin storage: /renovar pide los datos */ }
    window.location.assign('/renovar')
  }

  const revisarMayus = (e: KeyboardEvent<HTMLInputElement>) => setMayus(e.getModifierState('CapsLock'))
  const campo = 'w-full border border-linea-control rounded-lg px-3 py-2.5 text-sm bg-tarjeta focus:outline-none focus:border-marca-solido focus:ring-2 focus:ring-marca-linea-fuerte/50'
  // Automatizaciones primero: es con lo que arranca todo cliente; Inventario es opcional (2026-10-03).
  // 22-10: Pagos MercadoEnvíos y Despachos con nombre propio (antes no se veían en la entrada).
  const productos = [
    { t: 'Automatiza',         d: 'Preguntas con IA, mensajes, calificaciones y stock de todas tus cuentas' },
    { t: 'Pagos MercadoEnvíos', d: 'Los pagos de tus ventas verificados solos, con recordatorio al comprador que no pagó' },
    { t: 'Despachos',          d: 'Las guías de todas tus cuentas en un solo PDF listo para imprimir, con manifiesto y aviso al comprador' },
    { t: 'Inventario',         d: 'Opcional: stock, ventas, compras y la ganancia real de cada venta' },
    { t: 'Radar',              d: 'Qué se vende en MercadoLibre y dónde está la oportunidad' },
  ]

  return (
    <div className="min-h-screen grid grid-rows-[auto_1fr] lg:grid-rows-1 lg:grid-cols-[1.1fr_1fr] bg-tarjeta">

      {/* Panel de marca (solo en pantallas grandes; sin logo: el dueño lo pidió, 2026-10-03) */}
      <aside className="relative overflow-hidden bg-oscuro-intenso text-sobre-oscuro px-14 py-12 hidden lg:flex flex-col">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 w-[34rem] h-[34rem] rounded-full border border-sobre-oscuro-marca/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 w-[24rem] h-[24rem] rounded-full border border-sobre-oscuro-marca/20" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 w-[14rem] h-[14rem] rounded-full bg-sobre-oscuro-marca/10 blur-2xl" />

        <div className="relative hidden lg:flex flex-col flex-1 justify-center max-w-md">
          <h1 className="text-4xl font-semibold leading-tight tracking-tight">
            Tu negocio en MercadoLibre, <span className="text-sobre-oscuro-marca">bajo control.</span>
          </h1>
          <p className="text-sobre-oscuro-tenue mt-3 text-sm leading-relaxed">{marca.lema}</p>
          <ul className="mt-9 space-y-4">
            {productos.map(p => (
              <li key={p.t} className="flex gap-3">
                <span className="mt-1.5 w-2 h-2 rounded-full bg-sobre-oscuro-marca shadow-[0_0_10px_2px_rgba(163,230,53,0.5)] shrink-0" />
                <span>
                  <span className="block text-sm font-semibold">{p.t}</span>
                  <span className="block text-sm text-sobre-oscuro-tenue">{p.d}</span>
                </span>
              </li>
            ))}
          </ul>
          {marca.id === 'ecd' && <SelloMeta oscuro className="mt-9" />}
        </div>

        <p className="relative hidden lg:block text-xs text-sobre-oscuro-apagado">
          © {new Date().getFullYear()} El Comerciante Digital · Todos los derechos reservados
        </p>
      </aside>

      {/* Celular (22-10): el panel de marca no entra; queda una franja negra con el nombre y el lema,
          para que no sea un formulario suelto sin decir de quién es. */}
      <header className="lg:hidden relative overflow-hidden bg-oscuro-intenso text-sobre-oscuro px-6 py-6">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 w-48 h-48 rounded-full border border-sobre-oscuro-marca/20" />
        <p className="relative text-[11px] uppercase tracking-[0.18em] text-sobre-oscuro-apagado">{marca.nombre}</p>
        <p className="relative mt-1 text-xl font-semibold leading-snug tracking-tight">
          Tu negocio en MercadoLibre, <span className="text-sobre-oscuro-marca">bajo control.</span>
        </p>
        {marca.id === 'ecd' && <SelloMeta oscuro className="relative mt-2" />}
      </header>

      {/* Formulario */}
      <main className="flex flex-col items-center justify-center px-6 py-10 bg-suave lg:bg-tarjeta">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold text-texto-fuerte tracking-tight">Entrar</h2>
          <p className="text-sm text-texto-tenue mt-1 mb-7">Una sola cuenta para Inventario, Automatiza y Radar.</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium text-texto-medio mb-1">Usuario o correo</label>
              <input id="username" name="username" type="text" required autoFocus
                autoComplete="username" autoCapitalize="none" spellCheck={false}
                className={campo} />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-texto-medio mb-1">Contraseña</label>
              <div className="relative">
                <input id="password" name="password" type={verClave ? 'text' : 'password'} required
                  autoComplete="current-password" onKeyUp={revisarMayus} onKeyDown={revisarMayus}
                  className={`${campo} pr-11`} />
                <button type="button" onClick={() => setVerClave(v => !v)}
                  aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'} title={verClave ? 'Ocultar' : 'Mostrar'}
                  className="absolute inset-y-0 right-0 px-3 flex items-center text-texto-apagado hover:text-texto-medio">
                  <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8}
                    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
                    {verClave && <path d="M4 4l16 16" />}
                  </svg>
                </button>
              </div>
              {mayus && <p className="text-xs text-atencion-texto mt-1">Tienes activadas las mayúsculas</p>}
            </div>

            {error && (
              <p role="alert" className="text-sm text-problema-texto-suave bg-problema-fondo border border-problema-linea rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            {pausada && (
              <div role="alert" className="rounded-xl border border-atencion-linea bg-atencion-fondo px-4 py-3 space-y-3">
                <p className="text-sm text-atencion-texto-intenso">{pausada}</p>
                <p className="text-xs text-atencion-texto-medio">Tus datos siguen guardados.</p>
                {renovar && (
                  <button type="button" disabled={abriendo} onClick={abrirRenovar}
                    className="w-full rounded-lg bg-marca-solido-apagado px-4 py-2.5 text-sm font-semibold text-sobre-marca hover:bg-marca-solido-suave disabled:opacity-50">
                    {abriendo ? 'Abriendo…' : 'Pagar mi plan'}
                  </button>
                )}
                <a href={TELEGRAM_SOPORTE} target="_blank" rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 rounded-lg bg-telegram px-4 py-2.5 text-sm font-semibold text-sobre-color hover:bg-telegram-hover">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                    <path d="M21.9 4.6 18.7 19.7c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.3-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13.3l-4.8-1.5c-1-.3-1.1-1 .2-1.5l18.8-7.2c.9-.3 1.7.2 1.5 1.5z" />
                  </svg>
                  Escribirnos por Telegram
                </a>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-marca-solido-apagado text-sobre-marca py-2.5 rounded-lg text-sm font-semibold
                         hover:bg-marca-solido-suave transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Entrando…' : 'Entrar'}
            </button>
          </form>

          <p className="text-xs text-texto-tenue mt-6">
            <a href="/login/recuperar" className="font-medium text-texto-medio underline-offset-2 hover:underline">¿Olvidaste tu contraseña?</a>
          </p>
          <a href="/registro" className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-marca-linea-media bg-marca-fondo px-4 py-3 text-sm transition hover:border-marca-linea-fuerte">
            <span><span className="block font-semibold text-texto-fuerte">¿No tienes cuenta?</span><span className="block text-xs text-texto-suave">Prueba 15 días gratis con tus propias ventas</span></span>
            <span aria-hidden="true" className="text-marca-texto">→</span>
          </a>
          <p className="lg:hidden text-xs text-texto-apagado mt-10 text-center">
            © {new Date().getFullYear()} El Comerciante Digital · Todos los derechos reservados
          </p>
        </div>
      </main>
    </div>
  )
}
