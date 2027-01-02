'use client'
import { signIn } from 'next-auth/react'
import { useEffect, useRef, useState, FormEvent } from 'react'
import { TELEGRAM_SOPORTE } from '@/lib/cuenta'
import type { Marca } from '@/lib/marca'
import { eventoPixel, iniciarPixel } from '@/lib/metaPixel'
import { LineaLegal } from '@/components/legal/PaginaLegal'
import { SelloMeta } from '@/components/publico/SelloMeta'
import { CREDITOS_PRUEBA } from '@/lib/planes'
import { INVENTARIO_BASICO } from '@/lib/modoCompleto'

// Prueba gratis de 15 días (26-10, app/registro/page.tsx → POST /api/registro). Mismo formato que la entrada:
// panel negro de marca a la izquierda y el formulario a la derecha. Al crear la cuenta entra sola y va al inicio,
// donde el primer paso es conectar MercadoLibre (sin eso no funciona nada y los 15 días no arrancan).
// 19-11 (el dueño): título y lista al día con el anuncio (la IA responde sola, Radar incluido, Inventario como paso
// opcional); sin «Usuario para entrar» (se arma desde el correo y se entra con usuario o correo).
const TITULO = <>Automatiza tu tienda de MercadoLibre y <span className="text-sobre-oscuro-marca">recupera tu tiempo.</span></>
const INCLUYE = [
  { t: 'Preguntas con IA',     d: 'La IA responde sola tus preguntas, a cualquier hora, en todas tus cuentas' },
  { t: 'Mensajes y calificaciones', d: 'Ninguna venta sin atender, calificaciones en bloque' },
  { t: 'Pagos MercadoEnvíos',  d: 'Los pagos y comprobantes traídos solos, listos para verificar' },
  { t: 'Despachos',            d: 'Las guías de todas tus cuentas en un PDF, con manifiesto y aviso al comprador' },
  { t: 'Stock y avisos por Telegram', d: 'Lo que se agota y lo pendiente del día, aunque no entres' },
  { t: 'Radar',                d: 'Mira qué se vende en MercadoLibre y a qué precio' },
]
// 09-12 (el dueño): la prueba trae el Inventario Básico desde el 03-12 (lib/altaCuenta.ts → conBasico); antes la página
// decía que el Inventario «se activa después». Texto = el de los planes (lib/modoCompleto.ts), no uno nuevo.
const BASICO_DETALLE = INVENTARIO_BASICO.replace(/^Inventario Básico:\s*/, '')
const EN_CELULAR = ['La IA responde sola', 'Pagos de MercadoEnvíos', 'Guías en un clic', 'Inventario Básico']
type Campo = 'negocio' | 'nombre' | 'whatsapp' | 'telegram' | 'correo' | 'clave'
/** 09-12 (el dueño): WhatsApp y Telegram lado a lado con una «o» en medio: uno de los dos, o ambos. Se acepta el link
 *  t.me/usuario (queda @usuario); el servidor quita la @. */
const limpiarTelegram = (v: string) => v.trim().replace(/^https?:\/\/(www\.)?t\.me\//i, '@')
function validar(d: Record<string, string>): Partial<Record<Campo, string>> {
  const e: Partial<Record<Campo, string>> = {}
  if (!d.negocio.trim()) e.negocio = 'Escribe el nombre de tu negocio.'
  if (!d.nombre.trim()) e.nombre = 'Escribe tu nombre.'
  const whatsapp = d.whatsapp.trim(), telegram = limpiarTelegram(d.telegram)
  if (!whatsapp && !telegram) e.whatsapp = 'Pon tu WhatsApp o tu Telegram (uno de los dos, o ambos).'
  if (whatsapp && (!/^[+\d\s()-]+$/.test(whatsapp) || whatsapp.replace(/\D/g, '').length < 7 || whatsapp.length > 20)) e.whatsapp = 'Revisa el número de WhatsApp (ejemplo: 0414 1234567).'
  if (telegram && !/^@?[A-Za-z0-9_]{1,32}$/.test(telegram)) e.telegram = 'Revisa tu usuario de Telegram (ejemplo: @usuario, sin espacios).'
  const correo = d.correo.trim()
  if (!correo) e.correo = 'Escribe tu correo.'
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) e.correo = 'Revisa el correo: falta algo (ejemplo: nombre@gmail.com).'
  if (d.clave.length < 8) e.clave = d.clave ? `La contraseña necesita al menos 8 caracteres (tiene ${d.clave.length}).` : 'Elige una contraseña (mínimo 8 caracteres).'
  return e
}
const PASOS = [
  'Crea tu cuenta (1 minuto).',
  'Conecta tu cuenta de MercadoLibre: tus 15 días corren desde que te registras.',
  'Al terminar, escríbenos para seguir sin perder nada.',
]

export default function RegistroForm({ marca }: { marca: Marca }) {
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)
  const [verClave, setVerClave] = useState(false)
  const [creada, setCreada]     = useState<{ usuario: string; correo: string } | null>(null)
  const [errores, setErrores]   = useState<Partial<Record<Campo, string>>>({})
  // Embudo (23-11, migración 196; lib/registroEmbudo.ts): de dónde vino, si tocó el formulario, el último campo que
  // tocó y cuánto estuvo. Nunca se manda lo que escribe, solo el nombre del campo.
  const link = useRef({ origen: '', campana: '' })
  const paso = useRef({ inicio: 0, empezo: false, campo: '', listo: false })

  function anotar(evento: string, extra: Record<string, unknown> = {}, alSalir = false) {
    const body = JSON.stringify({ evento, ...link.current, ...extra })
    try {
      if (alSalir && navigator.sendBeacon) { navigator.sendBeacon('/api/registro/visita', new Blob([body], { type: 'text/plain' })); return }
    } catch {}
    fetch('/api/registro/visita', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
  }

  // Contador de visitas (27-10, migración 128): una por carga en el navegador; de dónde vino = utm_source o el sitio.
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    let ref = ''
    try { const h = document.referrer ? new URL(document.referrer).hostname : ''; ref = h && h !== location.hostname ? h.replace(/^(www|l|lm|m)\./, '') : '' } catch {}
    link.current = { origen: q.get('utm_source') || (q.has('fbclid') ? 'facebook' : '') || ref, campana: [q.get('utm_campaign'), q.get('utm_content')].filter(Boolean).join(' · ') }
    // 09-12: + utm_content (el video del anuncio: «promo1_ab_dic26 · a_mientras-descansas») para ver A y B por separado.
    paso.current.inicio = Date.now()
    anotar('vista')
    iniciarPixel()   // 19-11: píxel de Meta solo en esta página (lib/metaPixel.ts)
    // Se fue sin registrarse: una sola vez (pagehide = cerrar o volver atrás; en el celular, pasar a otra app).
    let avisado = false
    const salir = () => {
      if (avisado || paso.current.listo) return
      avisado = true
      anotar('salio', { detalle: paso.current.campo, segundos: (Date.now() - paso.current.inicio) / 1000 }, true)
    }
    const oculto = () => { if (document.visibilityState === 'hidden') salir() }
    window.addEventListener('pagehide', salir)
    document.addEventListener('visibilitychange', oculto)
    return () => { window.removeEventListener('pagehide', salir); document.removeEventListener('visibilitychange', oculto) }
  }, [])

  function tocoCampo(nombre: string) {
    if (!nombre || nombre === 'sitio') return
    paso.current.campo = nombre
    if (!paso.current.empezo) { paso.current.empezo = true; anotar('empezo') }
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const f = new FormData(form)
    const leidos = Object.fromEntries(['negocio', 'nombre', 'correo', 'whatsapp', 'telegram', 'clave', 'sitio'].map(k => [k, String(f.get(k) ?? '')]))
    const malos = validar(leidos)
    const datos: Record<string, string> = { ...leidos, whatsapp: leidos.whatsapp.trim(), telegram: limpiarTelegram(leidos.telegram) }
    setErrores(malos)
    const primero = Object.keys(malos)[0]
    if (primero) {
      setError('')
      ;(form.elements.namedItem(primero) as HTMLInputElement | null)?.focus()
      anotar('error', { detalle: `Revisa: ${Object.keys(malos).join(', ')}` })
      return
    }
    setLoading(true); setError('')
    // 19-12: si se cae la conexión el fetch lanza y el botón quedaba en «Creando tu cuenta…» para siempre.
    let r: Response
    try {
      r = await fetch('/api/registro', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...datos, ...link.current }) })
    } catch (err) {
      const msg = 'No se pudo crear la cuenta. Intenta de nuevo.'
      console.warn('[registro] sin conexión al crear la cuenta', err)
      setError(msg); setLoading(false); anotar('error', { detalle: `Sin conexión: ${msg}` }); return
    }
    const d = await r.json().catch(() => ({}))
    if (!r.ok) {
      const msg = d.error ?? 'No se pudo crear la cuenta. Intenta de nuevo.'
      setError(msg); setLoading(false); anotar('error', { detalle: msg }); return
    }
    const usuario = String(d.usuario ?? '')
    // 19-12: sin «usuario» la cuenta NO se creó (p. ej. el autorrelleno llenó la trampa «sitio» y el servidor
    // contesta ok sin crear nada). Ni píxel ni «cuenta lista»: error en pantalla y en el embudo.
    if (!usuario) {
      const msg = 'No se pudo crear la cuenta. Intenta de nuevo.'
      console.warn('[registro] el servidor respondió bien pero sin usuario: la cuenta no se creó')
      setError(msg); setLoading(false); anotar('error', { detalle: 'Respuesta sin usuario: la cuenta no se creó' }); return
    }
    paso.current.listo = true   // el registro lo anota el servidor
    await eventoPixel('CompleteRegistration')   // Meta aprende quién se registra (sin datos personales); solo con cuenta creada
    const s = await signIn('credentials', { username: usuario, password: datos.clave, redirect: false })
    // Le mostramos con qué entra (no eligió usuario) y sigue solo. Navegación completa: la sesión se lee del servidor.
    setCreada({ usuario, correo: datos.correo.trim().toLowerCase() })
    setTimeout(() => window.location.assign(s?.ok ? '/' : '/login'), 4500)
  }

  const aviso = (c: Campo) => errores[c] ? <p id={`${c}-error`} className="mt-1 text-xs text-problema-texto-suave">{errores[c]}</p> : null
  const marca_ = (c: Campo) => ({ 'aria-invalid': !!errores[c] || undefined, 'aria-describedby': errores[c] ? `${c}-error` : undefined })
  const borrar = (n: string) => { if (n in errores) setErrores(prev => { const resto = { ...prev }; delete resto[n as Campo]; return resto }) }
  // 09-12: 16 px en el celular (con menos, iPhone y el navegador de Instagram hacen zoom al tocar la caja); 14 px en la computadora.
  const campo = 'w-full border border-linea-control rounded-lg px-3 py-2 lg:py-2.5 text-base lg:text-sm bg-tarjeta focus:outline-none focus:border-marca-solido focus:ring-2 focus:ring-marca-linea-fuerte/50 aria-[invalid=true]:border-problema-linea-fuerte'
  const etiqueta = 'block text-sm font-medium text-texto-medio mb-1'

  return (
    <div className="min-h-screen grid grid-rows-[auto_1fr] lg:grid-rows-1 lg:grid-cols-[1.1fr_1fr] bg-tarjeta">

      {/* Panel de marca */}
      <aside className="relative overflow-hidden bg-oscuro-intenso text-sobre-oscuro px-14 py-12 hidden lg:flex flex-col">
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 -top-40 w-[34rem] h-[34rem] rounded-full border border-sobre-oscuro-marca/15" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 w-[24rem] h-[24rem] rounded-full border border-sobre-oscuro-marca/20" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 w-[14rem] h-[14rem] rounded-full bg-sobre-oscuro-marca/10 blur-2xl" />

        <div className="relative flex flex-col flex-1 justify-center max-w-md">
          <p className="inline-flex w-fit rounded-full bg-sobre-oscuro-marca px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-oscuro-intenso">15 días gratis</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight tracking-tight">{TITULO}</h1>
          <p className="text-sobre-oscuro-tenue mt-3 text-sm leading-relaxed">Sin tarjeta ni pago por adelantado. Incluye {CREDITOS_PRUEBA} créditos de IA para probar. {marca.lema}</p>
          <ul className="mt-8 space-y-4">
            {INCLUYE.map(p => (
              <li key={p.t} className="flex gap-3">
                <span className="mt-1.5 w-2 h-2 rounded-full bg-sobre-oscuro-marca shadow-[0_0_10px_2px_rgba(163,230,53,0.5)] shrink-0" />
                <span>
                  <span className="block text-sm font-semibold">{p.t}</span>
                  <span className="block text-sm text-sobre-oscuro-tenue">{p.d}</span>
                </span>
              </li>
            ))}
          </ul>
          <ul className="mt-4 space-y-4">
            <li className="flex gap-3">
              <span className="mt-1.5 w-2 h-2 rounded-full bg-sobre-oscuro-marca shadow-[0_0_10px_2px_rgba(163,230,53,0.5)] shrink-0" />
              <span>
                <span className="block text-sm font-semibold">Inventario Básico</span>
                <span className="block text-sm text-sobre-oscuro-tenue">{BASICO_DETALLE}</span>
              </span>
            </li>
          </ul>
          <p className="mt-4 flex gap-3 text-sm text-sobre-oscuro-apagado">
            <span className="mt-1.5 w-2 h-2 rounded-full border border-sobre-oscuro-apagado shrink-0" aria-hidden="true" />
            <span><span className="font-semibold text-sobre-oscuro-suave">Cuando quieras: Inventario Completo</span> · stock, compras y la
              ganancia de cada venta.</span>
          </p>
          <SelloMeta oscuro className="mt-8" />
          <ol className="mt-9 space-y-2 border-t border-sobre-oscuro/10 pt-6">
            {PASOS.map((p, i) => (
              <li key={p} className="flex gap-3 text-sm text-sobre-oscuro-suave">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-sobre-oscuro-marca/60 text-[11px] font-semibold text-sobre-oscuro-marca">{i + 1}</span>{p}
              </li>
            ))}
          </ol>
        </div>

        <p className="relative text-xs text-sobre-oscuro-apagado">
          © {new Date().getFullYear()} El Comerciante Digital · Todos los derechos reservados
        </p>
      </aside>

      {/* Celular: franja negra con lo esencial */}
      <header className="lg:hidden relative overflow-hidden bg-oscuro-intenso text-sobre-oscuro px-5 py-4">
        <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 w-48 h-48 rounded-full border border-sobre-oscuro-marca/20" />
        <p className="relative text-[11px] uppercase tracking-[0.18em] text-sobre-oscuro-marca">15 días gratis</p>
        <p className="relative mt-1 text-lg min-[400px]:text-xl font-semibold leading-snug tracking-tight">{TITULO}</p>
        <ul className="relative mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-sobre-oscuro-medio">
          {EN_CELULAR.map(t => <li key={t} className="flex items-center gap-1"><span className="text-sobre-oscuro-marca" aria-hidden="true">✓</span>{t}</li>)}
        </ul>
      </header>

      {/* Formulario */}
      {/* 09-12: en el celular arriba (no centrado) y más apretado, para que el botón se vea sin bajar (iPhone y Android). */}
      <main className="flex flex-col items-center justify-start lg:justify-center px-5 pt-5 pb-8 lg:px-6 lg:py-10 bg-suave lg:bg-tarjeta">
        <div className="w-full max-w-sm">
          {creada ? (
            <div role="status" className="rounded-2xl border border-marca-linea-media bg-marca-fondo p-6">
              <p className="text-2xl font-semibold text-texto-fuerte tracking-tight">¡Tu cuenta está lista!</p>
              <p className="mt-3 text-sm text-texto-medio">Para entrar usa tu correo <b className="break-all">{creada.correo}</b>
                {creada.usuario && <> o tu usuario <b>{creada.usuario}</b></>}, con la contraseña que elegiste.</p>
              <p className="mt-4 flex items-center gap-2 text-sm text-texto-tenue">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-marca-solido border-t-transparent" aria-hidden="true" />
                Entrando a tu cuenta…
              </p>
            </div>
          ) : <>
          <h2 className="text-xl lg:text-2xl font-semibold text-texto-fuerte tracking-tight">Crea tu cuenta</h2>
          <p className="text-sm text-texto-tenue mt-0.5 mb-4 lg:mt-1 lg:mb-6">MercadoLibre Venezuela · prueba de 15 días.</p>

          <form onSubmit={enviar} noValidate onInput={e => { const n = (e.target as HTMLInputElement).name; borrar(n); if (n === 'telegram') borrar('whatsapp') }} onFocusCapture={e => tocoCampo((e.target as unknown as HTMLInputElement).name ?? "")} className="space-y-3 lg:space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="negocio" className={etiqueta}>Tu negocio</label>
                <input id="negocio" name="negocio" required maxLength={80} autoComplete="organization" className={campo} {...marca_('negocio')} />
                {aviso('negocio')}
              </div>
              <div className="min-w-0">
                <label htmlFor="nombre" className={etiqueta}>Tu nombre</label>
                <input id="nombre" name="nombre" required maxLength={100} autoComplete="name" className={campo} {...marca_('nombre')} />
                {aviso('nombre')}
              </div>
            </div>
            <div>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
                <div>
                  <label htmlFor="whatsapp" className={etiqueta}>WhatsApp</label>
                  <input id="whatsapp" name="whatsapp" type="tel" inputMode="tel" placeholder="0414 1234567" maxLength={20} autoComplete="tel"
                    className={campo} {...marca_('whatsapp')} />
                </div>
                <span className="pb-2.5 lg:pb-3 text-sm font-medium text-texto-apagado" aria-hidden="true">o</span>
                <div>
                  <label htmlFor="telegram" className={etiqueta}>Telegram</label>
                  <input id="telegram" name="telegram" placeholder="@usuario" maxLength={40} autoCapitalize="none" autoCorrect="off"
                    spellCheck={false} className={campo} {...marca_('telegram')} />
                </div>
              </div>
              {errores.whatsapp || errores.telegram
                ? <>{aviso('whatsapp')}{aviso('telegram')}</>
                : <p className="mt-1 text-xs text-texto-apagado">Uno de los dos, o ambos.</p>}
            </div>
            <div>
              <label htmlFor="correo" className={etiqueta}>Correo</label>
              <input id="correo" name="correo" type="email" required maxLength={120} autoComplete="email" className={campo} {...marca_('correo')} />
              {aviso('correo')}
            </div>
            <div>
              <label htmlFor="clave" className={etiqueta}>Contraseña</label>
              <div className="relative">
                <input id="clave" name="clave" type={verClave ? 'text' : 'password'} required minLength={8} maxLength={72}
                  autoComplete="new-password" placeholder="Mínimo 8 caracteres" className={`${campo} pr-11`} {...marca_('clave')} />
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
              {aviso('clave')}
            </div>
            {/* Trampa para bots: una persona no la ve ni la llena. */}
            <input name="sitio" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />

            {error && (
              <p role="alert" className="text-sm text-problema-texto-suave bg-problema-fondo border border-problema-linea rounded-lg px-3 py-2">{error}</p>
            )}

            <button type="submit" disabled={loading}
              className="w-full bg-marca-solido-apagado text-sobre-marca py-3 lg:py-2.5 rounded-lg text-base lg:text-sm font-semibold hover:bg-marca-solido-suave transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? 'Creando tu cuenta…' : 'Empezar mi prueba gratis'}
            </button>
            <p className="lg:hidden text-center text-xs text-texto-tenue">Sin tarjeta · {CREDITOS_PRUEBA} créditos de IA para probar · los 15 días corren desde que te registras.</p>
            <div className="text-center lg:hidden"><SelloMeta /></div>
            <LineaLegal accion="Al crear tu cuenta" className="text-center" />
          </form>

          {/* 09-12 (el dueño): en el celular no se veía qué incluye (la lista es del panel de la computadora). Debajo del
              botón y cerrado, para que el formulario siga arriba. */}
          <details className="lg:hidden mt-5 rounded-xl border border-linea bg-tarjeta group">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-texto [&::-webkit-details-marker]:hidden">
              Ver todo lo que incluye
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-texto-apagado transition-transform group-open:rotate-180" fill="none" stroke="currentColor"
                strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </summary>
            <ul className="space-y-3 border-t border-linea-suave px-4 py-3">
              {[...INCLUYE, { t: 'Inventario Básico', d: BASICO_DETALLE }].map(p => (
                <li key={p.t} className="flex gap-2.5">
                  <span className="mt-0.5 text-marca-texto-suave" aria-hidden="true">✓</span>
                  <span><span className="block text-sm font-semibold text-texto-fuerte">{p.t}</span>
                    <span className="block text-sm text-texto-tenue">{p.d}</span></span>
                </li>
              ))}
              <li className="flex gap-2.5 text-sm text-texto-tenue">
                <span className="mt-0.5 text-texto-minimo" aria-hidden="true">○</span>
                <span><span className="font-semibold text-texto-medio">Cuando quieras: Inventario Completo</span> · stock, compras y la ganancia de cada venta.</span>
              </li>
            </ul>
          </details>

          <p className="text-sm text-texto-tenue mt-6">Al terminar la prueba eliges tu plan, con créditos de IA cada mes · <a href="/precios" className="font-medium text-marca-texto underline underline-offset-2">Ver planes</a></p>
          <p className="text-sm text-texto-tenue mt-2">¿Ya tienes cuenta? <a href="/login" className="font-medium text-marca-texto underline underline-offset-2">Entrar</a></p>
          <p className="text-xs text-texto-apagado mt-2">¿Dudas? <a href={TELEGRAM_SOPORTE} target="_blank" rel="noopener noreferrer" className="underline">Escríbenos por Telegram</a>.</p>
          </>}
          <p className="lg:hidden text-xs text-texto-apagado mt-10 text-center">
            © {new Date().getFullYear()} El Comerciante Digital · Todos los derechos reservados
          </p>
        </div>
      </main>
    </div>
  )
}
