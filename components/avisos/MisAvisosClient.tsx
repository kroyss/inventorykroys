'use client'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { usePrimera } from '@/lib/primera'
import { PageHeader } from '@/components/ui'
import { useConfirm } from '@/components/ui/ConfirmProvider'
import { resumenAvisos, type ResumenAvisos } from '@/lib/avisosResumen'

// "Mis avisos" (2026-10-14): cada persona conecta SU Telegram y elige qué avisos recibir en la
// empresa actual. Avisa lo que la app de MercadoLibre no avisa (lib/avisosTelegram.ts).

interface Prefs {
  desconectada: boolean
  pregunta: boolean; pregunta_min: number
  mensaje: boolean; mensaje_min: number
  negativa: boolean; neutral: boolean
  contradictoria: boolean
  concreta_sola: boolean
  agotada: boolean; bajo: boolean
  vende_de_mas: boolean
  tienes_no_vendes: boolean
  numero_sinpub: boolean; numero_ajustar: boolean
  promos: boolean
  cierre: boolean; cierre_hora: number
  resumen: boolean; resumen_hora: number
  silencio: boolean; silencio_desde: number; silencio_hasta: number
}
interface Estado {
  bot: string | null
  conectado: { usuario: string | null; nombre: string | null; desde: string } | null
  error: string | null
  prefs: Prefs
  disponibles: { desconectada: boolean; pregunta: boolean; mensaje: boolean; negativa: boolean; stock: boolean; vende?: boolean; sinFisico?: boolean; promos: boolean; resumen: boolean }
  empresa: string | null
  staging: boolean
}

const MINUTOS = [0, 15, 30, 60, 120, 240]
const minTxt = (m: number) => m === 0 ? 'al instante (cada una que entre)' : m < 60 ? `${m} minutos` : m === 60 ? '1 hora' : `${m / 60} horas`
const horaTxt = (h: number) => `${String(h).padStart(2, '0')}:00`
const HORAS = Array.from({ length: 24 }, (_, h) => h)

/** Lo que la sección plegada de Mi cuenta muestra en su cabecera (30-11). `telegram`: @usuario, '' = vinculado sin
 *  usuario, null = sin vincular. */
export interface EstadoAvisos { telegram: string | null; resumen: ResumenAvisos }

export default function MisAvisosClient({ inicial = null, embebido = false, onEstado }: { inicial?: unknown
  /** 28-11: dentro de Mi cuenta (sección «Avisos en Telegram»), sin la cabecera de página. */
  embebido?: boolean
  /** 30-11: avisa cada cambio (interruptores, conectar/desconectar) para el resumen de la sección. */
  onEstado?: (x: EstadoAvisos) => void }) {
  const Cabecera = embebido ? Nada : CabeceraPagina
  const confirmar = useConfirm()
  const [e, setE] = useState<Estado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [esperando, setEsperando] = useState<string | null>(null)      // link mientras espera "Iniciar"
  const [guardado, setGuardado] = useState<'guardando' | 'listo' | null>(null)
  const [prueba, setPrueba] = useState<'enviando' | 'ok' | string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const primera = usePrimera(inicial as Estado | null)   // 12-11 (rapidez): la primera carga viene en el HTML
  const cargar = useCallback(async (revisar = false) => {
    const pre = revisar ? null : primera()
    if (pre) { setE(pre); setError(null); return pre }
    const r = await fetch(`/api/avisos-telegram${revisar ? '?revisar=1' : ''}`, { cache: 'no-store' })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? 'No se pudo cargar'); return null }
    setE(d); setError(null)
    return d as Estado
  }, [primera])
  useEffect(() => { cargar() }, [cargar])
  useEffect(() => {
    if (e && onEstado) onEstado({ telegram: e.conectado ? (e.conectado.usuario ?? '') : null, resumen: resumenAvisos(e.prefs, e.disponibles) })
  }, [e, onEstado])

  // Esperando que toque "Iniciar" en Telegram: revisa cada 2,5 s (hasta 15 min, lo que dura el código).
  useEffect(() => {
    if (!esperando) return
    const inicio = Date.now()
    const t = setInterval(async () => {
      const d = await cargar(true)
      if (d?.conectado || Date.now() - inicio > 15 * 60_000) { setEsperando(null); clearInterval(t) }
    }, 2500)
    return () => clearInterval(t)
  }, [esperando, cargar])

  const conectar = async () => {
    // La pestaña se abre YA (si se abre después del fetch, el navegador la bloquea como ventana emergente).
    const ventana = window.open('', '_blank')
    setOcupado(true); setError(null)
    try {
      const r = await fetch('/api/avisos-telegram/conectar', { method: 'POST' })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { ventana?.close(); setError(d.error ?? 'No se pudo generar el link'); return }
      if (ventana) ventana.location.href = d.link
      setEsperando(d.link)
    } finally { setOcupado(false) }
  }

  const desconectar = async () => {
    if (!await confirmar({ title: 'Desconectar Telegram', message: 'Ya no te llegarán avisos a este Telegram (en ninguna de tus empresas). Puedes volver a conectarlo cuando quieras.', confirmText: 'Desconectar', danger: true })) return
    setOcupado(true)
    await fetch('/api/avisos-telegram', { method: 'DELETE' })
    await cargar(); setOcupado(false); setPrueba(null)
  }

  const mandarPrueba = async (tipo: 'prueba' | 'resumen' = 'prueba') => {
    setPrueba('enviando')
    const r = await fetch('/api/avisos-telegram/prueba', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo }) })
    const d = await r.json().catch(() => ({}))
    setPrueba(r.ok ? 'ok' : d.error ?? 'No se pudo enviar')
    if (!r.ok) cargar()
  }

  // Cada cambio se guarda solo (con una pausa corta para agrupar los cambios seguidos).
  const cambiar = (parcial: Partial<Prefs>) => {
    if (!e) return
    const prefs = { ...e.prefs, ...parcial }
    setE({ ...e, prefs }); setGuardado('guardando')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const r = await fetch('/api/avisos-telegram', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prefs) })
      if (r.ok) { setGuardado('listo'); setTimeout(() => setGuardado(g => g === 'listo' ? null : g), 2500) }
      else { setGuardado(null); setError((await r.json().catch(() => ({}))).error ?? 'No se pudo guardar') }
    }, 450)
  }

  if (error && !e) return <><Cabecera /><p className="text-sm text-problema-texto-suave">{error}</p></>
  if (!e) return <><Cabecera /><div className="space-y-4 max-w-3xl">{[0, 1].map(i => <div key={i} className="h-40 rounded-2xl bg-relleno animate-pulse" />)}</div></>

  const p = e.prefs, d = e.disponibles
  const ocultos = !d.pregunta || !d.mensaje || !d.negativa

  return (
    <>
      <Cabecera />
      <div className="max-w-3xl space-y-4">
        {e.staging && (
          <p className="text-xs rounded-lg bg-atencion-fondo text-atencion-texto-medio ring-1 ring-inset ring-atencion-linea px-3 py-2">
            Copia de pruebas: los avisos de aquí salen con los datos de staging. Lo que conectes aquí no se conecta en el sistema real.
          </p>
        )}
        {error && <p className="text-sm text-problema-texto-suave">{error}</p>}

        {/* ── Conexión ── */}
        <section className="bg-tarjeta rounded-2xl border border-linea shadow-sm p-5">
          {e.conectado ? (
            <div className="flex flex-wrap items-center gap-4">
              <span className="relative shrink-0">
                <LogoTelegram className="h-12 w-12" />
                <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-bien-vivo ring-2 ring-tarjeta flex items-center justify-center">
                  <svg viewBox="0 0 24 24" className="h-3 w-3 text-sobre-color" fill="none" stroke="currentColor" strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                </span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-texto-fuerte">Telegram conectado</p>
                <p className="text-sm text-texto-tenue truncate">
                  {e.conectado.usuario ? `@${e.conectado.usuario}` : e.conectado.nombre ?? 'Tu cuenta'}
                  {e.conectado.usuario && e.conectado.nombre ? ` · ${e.conectado.nombre}` : ''}
                  {' · desde el '}{new Date(e.conectado.desde).toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                </p>
                {prueba && prueba !== 'enviando' && (
                  <p className={`text-xs mt-1 ${prueba === 'ok' ? 'text-bien-texto' : 'text-problema-texto-suave'}`}>
                    {prueba === 'ok' ? '✓ Enviado. Revisa tu Telegram.' : prueba}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button onClick={() => mandarPrueba()} disabled={prueba === 'enviando'} className="btn-secondary text-sm flex-1 sm:flex-none">
                  {prueba === 'enviando' ? 'Enviando…' : 'Mandar aviso de prueba'}
                </button>
                <button onClick={desconectar} disabled={ocupado} className="btn-ghost text-sm !text-texto-tenue hover:!text-problema-texto hover:!bg-problema-fondo">Desconectar</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-5">
              <LogoTelegram className="h-14 w-14 shrink-0" />
              <div className="min-w-0 flex-1 space-y-3">
                <div>
                  <p className="font-semibold text-texto-fuerte text-lg">Conecta tu Telegram</p>
                  <p className="text-sm text-texto-tenue mt-0.5">
                    Te avisamos al instante de lo que MercadoLibre no te avisa. El bot solo te escribe a ti, y solo lo que elijas abajo.
                  </p>
                </div>
                {e.error && <p className="text-xs rounded-lg bg-atencion-fondo text-atencion-texto-medio ring-1 ring-inset ring-atencion-linea px-3 py-2">{e.error}</p>}
                {esperando ? (
                  <div className="rounded-xl bg-info-fondo ring-1 ring-inset ring-info-linea p-4 space-y-2">
                    <p className="flex items-center gap-2 text-sm font-medium text-info-texto-fuerte">
                      <span className="h-4 w-4 rounded-full border-2 border-info-linea-media border-t-info-solido animate-spin" />
                      Esperando que toques <b>Iniciar</b> en Telegram…
                    </p>
                    <p className="text-xs text-info-texto-medio">
                      ¿No se abrió Telegram? <a href={esperando} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">Ábrelo aquí</a>.
                      En el teléfono se abre la app; en la computadora, Telegram Desktop o la web.
                    </p>
                    <button onClick={() => setEsperando(null)} className="text-xs text-info-texto hover:underline">Cancelar</button>
                  </div>
                ) : (
                  <>
                    <ol className="grid gap-2 sm:grid-cols-3 text-sm">
                      {['Toca “Conectar Telegram”', 'En Telegram, toca “Iniciar”', 'Listo: vuelve aquí'].map((t, i) => (
                        <li key={i} className="flex items-center gap-2 rounded-lg bg-suave px-3 py-2 text-texto-medio">
                          <span className="h-5 w-5 shrink-0 rounded-full bg-principal text-sobre-principal text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
                          {t}
                        </li>
                      ))}
                    </ol>
                    <button onClick={conectar} disabled={ocupado || !e.bot}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold text-sobre-color bg-telegram hover:bg-telegram-hover shadow-sm transition-colors disabled:opacity-50 w-full sm:w-auto">
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true"><path d="M21.5 4.3 18.4 19c-.2 1-.8 1.3-1.7.8l-4.6-3.4-2.2 2.1c-.2.2-.5.4-1 .4l.3-4.7 8.6-7.8c.4-.3-.1-.5-.6-.2L6.6 12.9 2 11.5c-1-.3-1-1 .2-1.5L20.2 3c.8-.3 1.6.2 1.3 1.3Z" /></svg>
                      {ocupado ? 'Abriendo…' : 'Conectar Telegram'}
                    </button>
                    {!e.bot && <p className="text-xs text-problema-texto-suave">El bot no responde en este momento. Prueba en unos minutos.</p>}
                  </>
                )}
              </div>
            </div>
          )}
        </section>

        {/* ── Qué avisar ── */}
        <section className="bg-tarjeta rounded-2xl border border-linea shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-linea-suave">
            <div>
              <h2 className="font-semibold text-texto-fuerte">Qué te avisamos</h2>
              <p className="text-xs text-texto-tenue">
                {e.empresa ? <>En <b className="font-medium text-texto-medio">{e.empresa}</b>. </> : null}
                {!e.conectado && 'Se aplican cuando conectes tu Telegram.'}
              </p>
            </div>
            <EstadoGuardado estado={guardado} />
          </header>
          <ul className="divide-y divide-linea-suave">
            {d.desconectada && (
              <Fila icono="⚠️" titulo="Cuenta de MercadoLibre desconectada" etiqueta="Recomendado" on={p.desconectada} onCambio={v => cambiar({ desconectada: v })}
                ejemplo={'⚠️ PIKEKE se desconectó de MercadoLibre\n\nMientras no la reconectes no entran preguntas, mensajes ni ventas de esa cuenta.\n\n[ 🔌 Reconectar ahora ]'}>
                Si una cuenta pierde la conexión (por ejemplo, cambiaron la clave de ML), no entra nada de esa cuenta hasta reconectarla. MercadoLibre no avisa de esto.
              </Fila>
            )}
            {d.pregunta && (
              <Fila icono="❓" titulo="Pregunta sin responder" on={p.pregunta} onCambio={v => cambiar({ pregunta: v })}
                ejemplo={'❓ Pregunta sin responder · SOLUCIONES_MC · hace 35 min\n📦 Cable USB C 120w Carga Rápida 1m\n\n💬 “Buenas, ¿tendrás 2 disponibles?”\n\n[ Responder en el sistema ]'}>
                Avisarme <Selector valor={p.pregunta_min} opciones={MINUTOS} texto={v => v ? `si lleva ${minTxt(v)} sin respuesta` : minTxt(v)} onCambio={v => cambiar({ pregunta_min: v })} disabled={!p.pregunta} />.{' '}
                {p.pregunta_min ? 'Si el equipo responde antes, no te llega nada.' : 'Te llega cada pregunta apenas entra (en menos de un minuto).'} Si entran varias juntas, llegan en un solo aviso.
              </Fila>
            )}
            {d.mensaje && (
              <Fila icono="✉️" titulo="Mensaje de comprador sin responder" on={p.mensaje} onCambio={v => cambiar({ mensaje: v })}
                ejemplo={'✉️ Mensaje sin responder · PIKEKE · hace 1 h\n👤 Juan Pérez · 📦 Audífonos Bluetooth\n\n💬 “Buenas, ya hice el pago móvil”\n\n[ Abrir conversación ]'}>
                Avisarme <Selector valor={p.mensaje_min} opciones={MINUTOS} texto={v => v ? `si lleva ${minTxt(v)} sin respuesta` : minTxt(v)} onCambio={v => cambiar({ mensaje_min: v })} disabled={!p.mensaje} />{' '}
                cuando un comprador escribe después de la venta. {p.mensaje_min ? 'Si alguien le responde o lo lee antes, no te llega nada.' : 'Te llega cada mensaje apenas entra.'}
              </Fila>
            )}
            {d.negativa && (
              <Fila icono="👎" titulo="Calificación negativa recibida" on={p.negativa} onCambio={v => cambiar({ negativa: v })}
                ejemplo={'👎 Calificación NEGATIVA recibida · PIKEKE\n👤 Juan Pérez · venta 2000018974287326\n📦 Audífonos Bluetooth\n\n💬 “Llegó tarde”\n\n[ Ver en Reputación ]'}>
                Apenas un comprador te califica negativo, con su comentario, para que puedas responderle a tiempo.
                <label className="mt-2 flex items-center gap-2 text-texto-suave">
                  <input type="checkbox" checked={p.neutral} onChange={ev => cambiar({ neutral: ev.target.checked })} className="h-4 w-4 accent-principal" />
                  Avisarme también las neutrales
                </label>
              </Fila>
            )}
            {d.negativa && (
              <Fila icono="🟣" titulo="Calificación contradictoria" on={p.contradictoria} onCambio={v => cambiar({ contradictoria: v })}
                ejemplo={'🟣 Calificación contradictoria · PIKEKE\n👤 DOUGLAJSA · venta 2000018742658414\n📦 Termómetro Digital Lcd\n\nEl comprador dijo que la venta SÍ se concretó (te calificó positiva) y tú la marcaste como no concretada.\n\n[ Corregir en Reputación ]'}>
                Cuando el comprador dice que la venta se concretó y tú la marcaste como no concretada. Se arregla con <b className="font-medium text-texto-medio">Corregir</b> en Reputación.
              </Fila>
            )}
            {d.negativa && (
              <Fila icono="⏰" titulo="Venta sin pago que ML concreta sola" etiqueta="Recomendado" on={p.concreta_sola} onCambio={v => cambiar({ concreta_sola: v })}
                ejemplo={'⏰ 3 ventas sin pago que ML concreta solas pronto\n\nMercadoLibre las da por concretadas a los 7 días y te cobra la comisión. Márcalas no concretadas antes:\n\n• PIKEKE · kelly mora · Receptor Bluetooth · se concreta el 25/10 a la 1 p. m.\n\n[ ⭐ Calificar ahora ]'}>
                Dos días antes de que MercadoLibre dé por concretada (y te cobre la comisión) una venta que nadie pagó. Una vez por venta.
              </Fila>
            )}
            {d.stock && (
              <Fila icono="📦" titulo="Publicación agotada" etiqueta="Recomendado" on={p.agotada} onCambio={v => cambiar({ agotada: v })}
                ejemplo={'📦 Se agotó · PIKEKE\nHub Usb C + 3.0 A Usb Adaptador Convertidor 4 En 1\nVendiste 12 en los últimos 30 días · ML la pausó\n\n[ Reponer en Stock ]'}>
                Cuando una publicación o variante <b className="font-medium text-texto-medio">que vende</b> se queda en 0 en MercadoLibre. El stock se revisa
                cada hora, así que puede llegar hasta 1 hora después. Las que marcaste “No hay, quitar” no avisan.
                <label className="mt-2 flex items-center gap-2 text-texto-suave">
                  <input type="checkbox" checked={p.bajo} onChange={ev => cambiar({ bajo: ev.target.checked })} className="h-4 w-4 accent-principal" />
                  Avisarme también cuando esté <b className="font-medium">por agotarse</b> (el límite que pusiste en Stock)
                </label>
              </Fila>
            )}
            {(d.vende || d.sinFisico) && (
              <Fila icono="🔴" titulo="Vende sin tener stock" etiqueta="Recomendado" on={p.vende_de_mas} onCambio={v => cambiar({ vende_de_mas: v })}
                ejemplo={'🔴 Quedó en 0 y sigue a la venta en ML\nCOD-0207 Kit Destornilladores 544 · PIKEKE ofrece 1\nSi alguien compra no vas a poder cumplir: ponlo en 0 en Stock en ML.\n\n[ Arreglar en Stock en ML ]'}>
                Cuando un producto se queda en <b className="font-medium text-texto-medio">0 en tu inventario</b> pero una publicación activa sigue
                ofreciéndolo en MercadoLibre. Se revisa cada 10 minutos. Una vez cada vez que pasa.
                {d.sinFisico && <> También cuando alguien de bodega marca <b className="font-medium text-texto-medio">Se acabó</b> en un producto (para que ajustes el inventario).</>}
              </Fila>
            )}
            {d.vende && (
              <Fila icono="🔵" titulo="Tienes y no vendes" on={p.tienes_no_vendes} onCambio={v => cambiar({ tienes_no_vendes: v })}
                ejemplo={'🔵 Tienes y no vendes\nCOD-0175 Hub USB C + 3.0 · tienes 161\nNinguna publicación activa lo ofrece en ML (pausadas o en 0).\n\n[ Ver en Stock en ML ]'}>
                Cuando un producto <b className="font-medium text-texto-medio">tiene unidades</b> y ninguna publicación activa lo ofrece en MercadoLibre
                (se pausó o quedó en 0, a propósito o sin querer). Una vez cada vez que pasa.
              </Fila>
            )}
            {d.vende && (
              <li className="px-5 py-4">
                <p className="text-sm font-semibold text-texto-fuerte">Numerito de Publicaciones → Stock</p>
                <p className="mt-0.5 text-sm text-texto-tenue">Siempre cuenta lo que <b className="font-medium text-texto-medio">vende sin tener stock</b> (rojo). Sumar también:</p>
                <label className="mt-2 flex items-center gap-2 text-sm text-texto-suave">
                  <input type="checkbox" checked={p.numero_sinpub} onChange={ev => cambiar({ numero_sinpub: ev.target.checked })} className="h-4 w-4 accent-principal" />
                  <span><b className="font-medium">Tienes y no vendes</b> (productos con unidades que ML no ofrece)</span>
                </label>
                <label className="mt-1.5 flex items-center gap-2 text-sm text-texto-suave">
                  <input type="checkbox" checked={p.numero_ajustar} onChange={ev => cambiar({ numero_ajustar: ev.target.checked })} className="h-4 w-4 accent-principal" />
                  <span><b className="font-medium">Por ajustar</b> (cantidades distintas a lo sugerido)</span>
                </label>
                <p className="mt-1.5 text-xs text-texto-apagado">Este numerito es solo tuyo y se ve aunque no tengas Telegram conectado.</p>
              </li>
            )}
            {d.promos && (
              <Fila icono="🏷️" titulo="Promociones de MercadoLibre" on={p.promos} onCambio={v => cambiar({ promos: v })}
                ejemplo={'🏷️ Campaña nueva de MercadoLibre\n\n• Autoweek · PIKEKE · entrar hasta el 26/10\n   24 publicaciones pueden entrar\n\n[ Ver en Promociones ]'}>
                Cuando MercadoLibre abre una campaña nueva para tus cuentas, y cuando a una le quedan menos de 2 días para entrar
                y todavía tienes publicaciones que pueden sumarse.
              </Fila>
            )}
            <Fila icono="☀️" titulo="Resumen diario" on={p.resumen} onCambio={v => cambiar({ resumen: v })}
              ejemplo={'☀️ Buenos días, Marcos. Tu resumen:\n\nAyer\n🛒 42 ventas en MercadoLibre\n❓ 61 preguntas, 59 respondidas · la mitad en menos de 18 min\n\nLo que hizo el sistema por ti\n✅ Calificó 31 ventas concretadas\n\nPendiente hoy\n🚚 3 guías sin reportar al comprador\n⭐ 8 ventas por calificar\n📦 Agotadas (2):\n   • Bolsa Seguridad 25×35 · Blanco · PIKEKE · 5 vendidas\n   • Hub Usb C + 3.0 · PIKEKE · 3 vendidas'}>
              Todos los días a las <Selector valor={p.resumen_hora} opciones={HORAS.filter(h => h >= 5 && h <= 21)} texto={horaTxt} onCambio={v => cambiar({ resumen_hora: v })} disabled={!p.resumen} />:
              cómo te fue ayer, lo que hizo el sistema solo y lo que queda pendiente.
              {e.conectado && (
                <button type="button" onClick={() => mandarPrueba('resumen')} disabled={prueba === 'enviando'}
                  className="block mt-1.5 text-xs text-info-texto hover:underline underline-offset-2 disabled:opacity-50">
                  Mandarme el resumen ahora
                </button>
              )}
            </Fila>
            <Fila icono="🌙" titulo="Cierre del día" on={p.cierre} onCambio={v => cambiar({ cierre: v })}
              ejemplo={'🌙 Cierre del día, Marcos. Quedó pendiente:\n\n❓ 2 preguntas sin responder\n✉️ 1 conversación con mensajes sin leer\n⭐ 12 ventas por calificar\n📦 Agotadas (3):\n   • Bolsa Seguridad 20×30 · Gris oscuro · PIKEKE · 5 vendidas\n   • …\n\n[ Abrir el sistema ]'}>
              A las <Selector valor={p.cierre_hora} opciones={HORAS.filter(h => h >= 12 && h <= 22)} texto={horaTxt} onCambio={v => cambiar({ cierre_hora: v })} disabled={!p.cierre} />:
              solo <b className="font-medium text-texto-medio">lo que quedó pendiente</b> del día, para no dejar nada abierto para mañana. Si no queda nada, no te llega.
            </Fila>
          </ul>
          {ocultos && (
            <p className="px-5 py-3 border-t border-linea-suave text-xs text-texto-apagado">
              Algunos avisos no aparecen porque tu usuario no tiene acceso a esa sección (Preguntas, Mensajes o Calificaciones).
            </p>
          )}
        </section>

        {/* ── Silencio ── */}
        <section className="bg-tarjeta rounded-2xl border border-linea shadow-sm">
          <ul><Fila icono="🌙" titulo="Horario de silencio" on={p.silencio} onCambio={v => cambiar({ silencio: v })}>
            De <Selector valor={p.silencio_desde} opciones={HORAS} texto={horaTxt} onCambio={v => cambiar({ silencio_desde: v })} disabled={!p.silencio} /> a{' '}
            <Selector valor={p.silencio_hasta} opciones={HORAS} texto={horaTxt} onCambio={v => cambiar({ silencio_hasta: v })} disabled={!p.silencio} /> no te llega nada.
            Lo que siga pendiente te llega al terminar el silencio.
          </Fila></ul>
        </section>
      </div>
    </>
  )
}

function Nada() { return null }

function CabeceraPagina() {
  return <PageHeader title="Mis avisos" subtitle="Avisos en tu Telegram de lo que MercadoLibre no te avisa. Cada persona del equipo elige los suyos." />
}

function EstadoGuardado({ estado }: { estado: 'guardando' | 'listo' | null }) {
  if (!estado) return null
  return (
    <span className={`text-xs ${estado === 'listo' ? 'text-bien-texto' : 'text-texto-apagado'}`}>
      {estado === 'listo' ? '✓ Guardado' : 'Guardando…'}
    </span>
  )
}

function Fila({ icono, titulo, etiqueta, on, onCambio, ejemplo, children }: {
  icono: string; titulo: string; etiqueta?: string; on: boolean; onCambio: (v: boolean) => void; ejemplo?: string; children: ReactNode
}) {
  const [ver, setVer] = useState(false)
  return (
    <li className="px-5 py-4">
      <div className="flex items-start gap-3">
        <span className="text-xl leading-none mt-0.5 shrink-0" aria-hidden="true">{icono}</span>
        <div className={`min-w-0 flex-1 transition-opacity ${on ? '' : 'opacity-60'}`}>
          <p className="text-sm font-semibold text-texto-fuerte flex flex-wrap items-center gap-2">
            {titulo}
            {etiqueta && <span className="text-[10px] font-semibold uppercase tracking-wide text-bien-texto bg-bien-fondo ring-1 ring-inset ring-bien-linea rounded-full px-1.5 py-0.5">{etiqueta}</span>}
          </p>
          <div className="text-sm text-texto-tenue mt-0.5 leading-relaxed">{children}</div>
          {ejemplo && (
            <button type="button" onClick={() => setVer(v => !v)} className="mt-1.5 text-xs text-info-texto hover:underline underline-offset-2">
              {ver ? 'Ocultar ejemplo' : 'Ver cómo llega'}
            </button>
          )}
          {ver && ejemplo && <Burbuja texto={ejemplo} />}
        </div>
        <Interruptor on={on} onCambio={onCambio} etiqueta={titulo} />
      </div>
    </li>
  )
}

/** Un mensaje como se ve en Telegram (los [ botones ] van aparte). */
function Burbuja({ texto }: { texto: string }) {
  const lineas = texto.split('\n')
  const botones = lineas.filter(l => /^\[ .* \]$/.test(l)).map(l => l.slice(2, -2))
  const cuerpo = lineas.filter(l => !/^\[ .* \]$/.test(l)).join('\n').trim()
  return ( // colores: papel — imita un mensaje de Telegram: colores fijos
    <div className="mt-2 rounded-xl bg-[#d9e7c8] p-3 max-w-md">
      <div className="rounded-lg rounded-tl-sm bg-white px-3 py-2 shadow-sm">
        <p className="text-[13px] text-neutral-800 whitespace-pre-line leading-snug">{cuerpo}</p>
      </div>
      {botones.map(b => (
        <div key={b} className="mt-1 rounded-lg bg-white/70 text-center text-[13px] font-medium text-sky-700 py-1.5">{b}</div>
      ))}
    </div>
  )
  // colores: fin
}

function Interruptor({ on, onCambio, etiqueta }: { on: boolean; onCambio: (v: boolean) => void; etiqueta: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={etiqueta} onClick={() => onCambio(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-linea-fuerte ${on ? 'bg-bien-vivo' : 'bg-relleno-intenso'}`}>
      <span className={`inline-block h-5 w-5 rounded-full bg-perilla shadow transition-transform ${on ? 'translate-x-5' : 'translate-x-0.5'}`} />
    </button>
  )
}

function Selector({ valor, opciones, texto, onCambio, disabled }: {
  valor: number; opciones: number[]; texto: (v: number) => string; onCambio: (v: number) => void; disabled?: boolean
}) {
  return (
    <select value={valor} onChange={ev => onCambio(Number(ev.target.value))} disabled={disabled}
      className="mx-0.5 inline-block rounded-md border border-linea-control bg-tarjeta px-1.5 py-0.5 text-sm font-medium text-texto disabled:opacity-60">
      {opciones.map(o => <option key={o} value={o}>{texto(o)}</option>)}
    </select>
  )
}

function LogoTelegram({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill="var(--color-telegram)" />
      <path fill="var(--color-sobre-color)" d="M35.6 14.3 31.9 33c-.3 1.3-1 1.6-2.1 1l-5.8-4.3-2.8 2.7c-.3.3-.6.6-1.2.6l.4-5.9 10.8-9.8c.5-.4-.1-.7-.7-.3l-13.4 8.4-5.7-1.8c-1.2-.4-1.3-1.2.3-1.8l22.4-8.6c1-.4 2 .2 1.5 1.9Z" />
    </svg>
  )
}
