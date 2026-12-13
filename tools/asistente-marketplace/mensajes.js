// Asistente de Marketplace 0.2 · Mensajes en El Comerciante Digital (10-12-2026, mig. 222; Fase A, solo SolucionesMC).
//
// Para la «PC de Marketplace»: un Chrome con la sesión de Facebook que nadie usa. Cada 30 s le pregunta al sistema
// (latido). Cada ~4 min lee la bandeja de Marketplace (pestaña Venta) y abre, de a uno y con pausas, los chats con algo
// nuevo para subir sus mensajes. Las respuestas escritas en el sistema las escribe y envía en Facebook, UNA por vez, y
// confirma si salieron. Nunca responde sola: solo envía lo que una persona escribió en el sistema.
//
// Si Facebook pide verificación, captcha o iniciar sesión: se DETIENE, avisa al sistema (pantalla + Telegram) y no
// vuelve a tocar Facebook hasta que alguien lo resuelva en la PC y toque «Ya lo resolví» en el sistema.
//
// Las funciones que corren en la página de Facebook son sincrónicas: las esperas se hacen aquí (el service worker) y
// no en la página, porque Chrome frena los temporizadores de las pestañas en segundo plano.

const BANDEJA = 'https://www.facebook.com/marketplace/inbox/'
const CADA_MIN = 0.5
const OCUPADO_MAX_MS = 4 * 60_000

const dormir = ms => new Promise(r => setTimeout(r, ms))
const pausa = (min, max) => dormir(min + Math.random() * (max - min))   // pausas de persona

chrome.runtime.onInstalled.addListener(() => chrome.alarms.create('latido-fb', { periodInMinutes: CADA_MIN }))
chrome.runtime.onStartup.addListener(() => chrome.alarms.create('latido-fb', { periodInMinutes: CADA_MIN }))
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'latido-fb') latidoFB().catch(e => anotar('Error: ' + (e?.message || e))) })

chrome.runtime.onMessage.addListener((m, sender, responder) => {
  if (m?.tipo === 'conectar-pc' && /^fb_[0-9a-f]{48}$/.test(m.clave || '') && sender.url) {
    const servidor = new URL(sender.url).origin
    chrome.storage.local.set({ servidor, clave: m.clave }).then(async () => {
      chrome.alarms.create('latido-fb', { periodInMinutes: CADA_MIN })
      await anotar('Conectada a ' + servidor)
      responder({ ok: true })
      latidoFB().catch(e => anotar('Error: ' + (e?.message || e)))
    })
    return true
  }
  if (m?.tipo === 'estado-pc') {
    chrome.storage.local.get(['servidor', 'clave', 'ultimo']).then(c => responder({
      conectada: !!c.clave, servidor: c.servidor || null, ultimo: c.ultimo || null,
      esteSistema: !!c.clave && !!sender.url && new URL(sender.url).origin === c.servidor,
    }))
    return true
  }
  if (m?.tipo === 'desconectar-pc') {
    chrome.storage.local.remove(['servidor', 'clave']).then(() => anotar('Desconectada')).then(() => responder({ ok: true }))
    return true
  }
  if (m?.tipo === 'latido-pc') { latidoFB().then(() => responder({ ok: true })).catch(e => responder({ error: String(e?.message || e) })); return true }
})

// 0.2.5 (13-12): el paso también va al sistema (tarjeta de la PC → «Ahora»), solo el texto corto y solo si cambió.
let ultimoAlSistema = ''
async function anotar(texto) {
  await chrome.storage.local.set({ ultimo: { hora: new Date().toLocaleString('es-VE'), texto } })
  if (texto === ultimoAlSistema) return
  ultimoAlSistema = texto
  await api('actividad', { texto: String(texto).slice(0, 300) }).catch(() => {})
}

async function api(ruta, body) {
  const cfg = await chrome.storage.local.get(['servidor', 'clave', 'basica'])
  if (!cfg.servidor || !cfg.clave) throw new Error('sin-config')
  const headers = { 'Content-Type': 'application/json', 'x-fb-clave': cfg.clave }
  if (cfg.basica) headers.Authorization = 'Basic ' + btoa(cfg.basica)   // clave de nginx en staging
  const r = await fetch(`${cfg.servidor}/api/marketplace/pc/${ruta}`, { method: 'POST', headers, body: JSON.stringify(body ?? {}) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`)
  return d
}

/** 0.2.1: Facebook escribe «7:18am» (hoy) o «miércoles 13:30» con la hora de ESTA PC: el sistema las pasa a fecha con esto. */
function relojPC() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return { hoy: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }
}

let ocupadoDesde = 0
async function latidoFB() {
  if (Date.now() - ocupadoDesde < OCUPADO_MAX_MS) return
  const { clave } = await chrome.storage.local.get('clave')
  if (!clave) return
  ocupadoDesde = Date.now()
  try {
    const d = await api('latido', { version: chrome.runtime.getManifest().version })
    if (d.pausada) return anotar('Pausada desde el sistema')
    if (d.detenida) return anotar(d.estado === 'verificacion'
      ? 'Detenida: Facebook pidió una verificación. Resuélvela aquí y toca «Ya lo resolví» en el sistema'
      : 'Detenida: Facebook cerró la sesión. Inicia sesión aquí y toca «Ya lo resolví» en el sistema')
    if (d.enviar) await enviar(d.enviar)
    if (d.revisar) await revisar()
  } finally {
    ocupadoDesde = 0
  }
}

// ── Pestaña de Facebook (una, fija, en segundo plano) ────────────────────────
async function pestana(irABandeja) {
  const { pestanaFB } = await chrome.storage.local.get('pestanaFB')
  let tab = pestanaFB ? await chrome.tabs.get(pestanaFB).catch(() => null) : null
  if (!tab || !/^https:\/\/(www|web)\.facebook\.com\//.test(tab.url || tab.pendingUrl || '')) {
    tab = await chrome.tabs.create({ url: BANDEJA, active: false, pinned: true })
    await chrome.storage.local.set({ pestanaFB: tab.id })
    await cargada(tab.id)
  } else if (irABandeja || !/\/marketplace\/inbox/.test(tab.url || '')) {
    await chrome.tabs.update(tab.id, { url: BANDEJA })
    await cargada(tab.id)
  }
  return tab.id
}

function cargada(tabId) {
  return new Promise(ok => {
    const listo = (id, info) => { if (id === tabId && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(listo); ok() } }
    chrome.tabs.onUpdated.addListener(listo)
    setTimeout(() => { chrome.tabs.onUpdated.removeListener(listo); ok() }, 30000)
  })
}

/** 0.2.2: la pestaña de Facebook al frente (y la ventana sin minimizar). En segundo plano Facebook no termina de dibujar
 *  la ventanita del chat ni toma el texto. Es la PC de Marketplace: nadie la usa. */
async function alFrente(tabId) {
  const t = await chrome.tabs.get(tabId)
  const w = await chrome.windows.get(t.windowId).catch(() => null)
  if (w?.state === 'minimized') await chrome.windows.update(t.windowId, { state: 'normal' }).catch(() => {})
  await chrome.windows.update(t.windowId, { focused: true }).catch(() => {})
  await chrome.tabs.update(tabId, { active: true })
}

async function en(tabId, func, ...args) {
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func, args })
  return result
}

/** Espera hasta que `func` devuelva algo (o hasta `ms`). */
async function esperar(tabId, ms, func, ...args) {
  const fin = Date.now() + ms
  while (Date.now() < fin) {
    const r = await en(tabId, func, ...args).catch(() => null)
    if (r) return r
    await dormir(700)
  }
  return null
}

/** Facebook pide algo que una persona debe resolver: se avisa y se detiene. Devuelve true si hay bloqueo. */
async function bloqueado(tabId) {
  const b = await en(tabId, pgBloqueo).catch(() => null)
  if (!b) return false
  await api('alerta', b).catch(() => {})
  await anotar(b.estado === 'verificacion' ? 'Detenida: Facebook pidió una verificación' : 'Detenida: Facebook cerró la sesión')
  return true
}

// ── Leer la bandeja y los chats nuevos ───────────────────────────────────────
async function revisar() {
  await anotar('Leyendo la bandeja de Facebook…')
  const tabId = await pestana(true)
  await alFrente(tabId)
  const lista = await esperar(tabId, 20000, pgBandeja)
  if (await bloqueado(tabId)) return
  if (!lista) {
    await api('alerta', { estado: 'error', detalle: 'No encontré la bandeja de Marketplace (¿Facebook cambió la página?)' }).catch(() => {})
    return anotar('No encontré la bandeja de Marketplace')
  }
  const { abrir } = await api('bandeja', { filas: lista.filas })
  await anotar(`Bandeja leída: ${lista.filas.length} chats` + (abrir.length ? `, abriendo ${abrir.length}` : ''))
  let fallos = 0
  const fallidos = []
  for (const [i, c] of abrir.entries()) {
    await anotar(`Abriendo el chat de ${c.comprador} (${i + 1} de ${abrir.length})…`)
    await pausa(3000, 7000)
    const error = await leerUno(tabId, c.comprador, c.publicacion)
    if (error) {
      fallos++
      fallidos.push(`${c.comprador}: ${error}`)
      // Se cuenta en el sistema y el chat se reintenta en la próxima vuelta (nada se pierde en silencio).
      await api('chat', { comprador: c.comprador, publicacion: c.publicacion, error, ...relojPC() }).catch(() => {})
    }
  }
  await en(tabId, pgCerrarChats).catch(() => {})
  const traidos = abrir.length - fallos
  await anotar(`✓ Listo: bandeja leída (${lista.filas.length} chats)` +
    (!abrir.length ? ', nada nuevo para traer' : traidos ? `, ${traidos} ${traidos === 1 ? 'chat traído' : 'chats traídos'}` : '') +
    (fallos ? `; no se pudo: ${fallidos.join(' · ')} (se reintenta)` : ''))
}

/** 0.2.6 (13-12): Facebook carga ~23 chats y el resto al bajar. Si el chat no está en lo cargado, baja de a poco (con
 *  pausas, como una persona) hasta encontrarlo; se rinde si la lista deja de crecer o tras 12 bajadas. */
async function abrirBuscando(tabId, comprador, publicacion) {
  let filas = -1, quietas = 0
  for (let i = 0; i < 13; i++) {
    if (await en(tabId, pgAbrirChat, comprador, publicacion).catch(() => false)) return true
    if (i === 12) break
    const n = await en(tabId, pgBajar).catch(() => 0)
    quietas = n === filas ? quietas + 1 : 0
    if (quietas >= 2) break   // ya no carga más: el chat no está
    filas = n
    await pausa(1200, 2500)
  }
  return false
}

/** Abre un chat y sube sus mensajes. Devuelve null si salió bien, o el motivo si no. */
async function leerUno(tabId, comprador, publicacion) {
  await en(tabId, pgCerrarChats).catch(() => {})
  const ok = await abrirBuscando(tabId, comprador, publicacion)
  if (!ok) return 'No apareció en la bandeja de Facebook (ni bajando por la lista)'
  if (!(await esperar(tabId, 12000, pgCaja, comprador))) {
    return (await en(tabId, pgBloqueo).catch(() => null)) ? 'Facebook pidió verificación o iniciar sesión' : 'Facebook no abrió la ventanita del chat'
  }
  // Se lee hasta que la cantidad de mensajes deja de cambiar (Facebook los va dibujando).
  let antes = -1, msgs = null
  const fin = Date.now() + 15000
  while (Date.now() < fin) {
    await dormir(900)
    if (await bloqueado(tabId)) return 'Facebook pidió verificación o iniciar sesión'
    msgs = await en(tabId, pgLeerChat, comprador).catch(() => null)
    if (msgs && msgs.length && msgs.length === antes) break
    antes = msgs ? msgs.length : -1
  }
  if (!msgs || !msgs.length) return 'Abrí el chat pero no encontré los mensajes (¿cambió Facebook?)'
  await api('chat', { comprador, publicacion, mensajes: msgs, ...relojPC() })
  return null
}

// ── Enviar una respuesta escrita en el sistema ───────────────────────────────
async function enviar(m) {
  const fallo = async error => { await api('resultado', { id: m.id, ok: false, error }).catch(() => {}); await anotar(`✗ No salió la respuesta a ${m.comprador}: ${error}`) }
  try {
    await anotar(`Escribiendo la respuesta a ${m.comprador}…`)
    const tabId = await pestana(true)
    if (!(await esperar(tabId, 20000, pgBandeja))) {
      if (await bloqueado(tabId)) return fallo('Facebook pidió verificación o iniciar sesión: la PC se detuvo')
      return fallo('No encontré la bandeja de Marketplace')
    }
    await en(tabId, pgCerrarChats)
    await pausa(1500, 3500)
    if (!(await abrirBuscando(tabId, m.comprador, m.publicacion))) return fallo('No apareció este chat en la bandeja de Facebook (ni bajando por la lista)')
    if (!(await esperar(tabId, 12000, pgCaja, m.comprador))) return fallo('El chat no abrió el cuadro para escribir')
    // 0.2.1: la pestaña al frente (PC dedicada): el cuadro de Facebook solo toma el texto con el foco de verdad.
    await alFrente(tabId)
    await pausa(2000, 4000)
    const previo = await en(tabId, pgTextoCaja, m.comprador)
    if (previo === null) return fallo('No encontré el cuadro para escribir')
    if (previo) return fallo('El cuadro de Facebook ya tenía algo escrito: no envié para no mezclarlo (bórralo en la PC)')
    // Facebook dibuja el texto un instante DESPUÉS de escribirlo: se escribe UNA vez y se comprueba esperando.
    const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
    let puesto = ''
    for (const modo of ['pegar', 'escribir']) {
      const e = await en(tabId, pgEscribir, m.comprador, m.texto, modo)
      if (e !== true) return fallo(e || 'No pude escribir el mensaje')
      for (let i = 0; i < 4 && !puesto; i++) { await dormir(500); puesto = (await en(tabId, pgTextoCaja, m.comprador)) || '' }
      if (puesto) break
    }
    if (!puesto) return fallo('Facebook no tomó el texto en el cuadro (no se envió nada)')
    if (n(puesto) !== n(m.texto)) return fallo('El texto quedó distinto en el cuadro de Facebook: no lo envié (bórralo en la PC)')
    await dormir(Math.min(8000, 1500 + m.texto.length * 35))   // lo que tardaría en escribirlo una persona
    const r = await en(tabId, pgEnviar, m.comprador)
    if (r !== true) return fallo(r || 'No pude tocar Enviar')
    // Enter casi siempre lo manda; el botón Enviar SOLO si después de esperar el texto sigue en el cuadro (nunca dos veces).
    await dormir(2000)
    if (await en(tabId, pgTextoCaja, m.comprador)) {
      const b = await en(tabId, pgBotonEnviar, m.comprador)
      if (b !== true) return fallo(b || 'Enter no envió y no encontré el botón Enviar')
    }
    const ok = await esperar(tabId, 12000, pgConfirmar, m.comprador, m.texto)
    if (!ok) {
      if (await bloqueado(tabId)) return fallo('Facebook pidió verificación al enviar: la PC se detuvo. Revisa en Facebook si salió')
      return fallo('Facebook no mostró el mensaje como enviado: revisa en Facebook si salió antes de reintentar')
    }
    await api('resultado', { id: m.id, ok: true })
    await anotar(`✓ Respuesta enviada a ${m.comprador}`)
    // Con el chat abierto, de paso se suben sus mensajes (la respuesta queda con su fecha de Facebook).
    const msgs = await en(tabId, pgLeerChat, m.comprador).catch(() => null)
    if (msgs?.length) await api('chat', { comprador: m.comprador, publicacion: m.publicacion, mensajes: msgs, ...relojPC() }).catch(() => {})
    await en(tabId, pgCerrarChats).catch(() => {})
  } catch (e) {
    await fallo(String(e?.message || e))
  }
}

// ══ Corren DENTRO de la página de Facebook (sincrónicas; todo va por argumentos) ══

function pgBloqueo() {
  const p = location.pathname
  // Solo la dirección, el título y el captcha: el texto de la página puede traer mensajes de compradores.
  if (/^\/(checkpoint|two_step_verification|auth_platform)/.test(p)
    || document.querySelector('iframe[src*="captcha" i], iframe[title*="captcha" i], #captcha')
    || /(confirma tu identidad|control de seguridad|security check|confirm (it's|that it's) you)/i.test(document.title || '')) {
    return { estado: 'verificacion', detalle: 'Facebook muestra: ' + (document.title || p).slice(0, 120) }
  }
  if (/^\/login/.test(p) || document.querySelector('input[name="pass"], input[name="email"][type="text"], form[action*="login"]')) {
    return { estado: 'sin_sesion', detalle: 'Facebook pide iniciar sesión' }
  }
  return null
}

function pgBandeja() {
  const ROTULO_NO_LEIDO = /^(no leído|no leido|unread|not read)$/i
  const pgFilas = () => {
  const main = document.querySelector('[role="main"]')
  if (!main) return []
  return [...main.querySelectorAll('div[role="button"]:not([aria-label])')].map(el => {
    // 0.2.3 (13-12): Facebook antepone un rótulo oculto «No leído» a las filas sin leer; sin quitarlo, justo esas se saltaban.
    const lineas = String(el.innerText || '').split('\n').map(s => s.trim()).filter(Boolean)
    const rotulo = ROTULO_NO_LEIDO.test(lineas[0] || '')
    if (rotulo) lineas.shift()
    if (lineas.length < 2) return null
    let comprador, publicacion, resto
    if (lineas[1]?.startsWith('·')) { comprador = lineas[0]; publicacion = lineas[1].replace(/^·\s*/, ''); resto = lineas.slice(2) }
    else if (lineas[0].includes(' · ')) { const i = lineas[0].indexOf(' · '); comprador = lineas[0].slice(0, i); publicacion = lineas[0].slice(i + 3); resto = lineas.slice(1) }
    else return null
    const resumen = resto[0] || ''
    const no_leido = rotulo || [...el.querySelectorAll('span')].some(s => !s.querySelector('span') && +getComputedStyle(s).fontWeight >= 600 && s.innerText.trim().length > 2)
    return { el, comprador, publicacion, resumen, no_leido, espera: /esperando tu respuesta|waiting for your response/i.test(resumen) }
  }).filter(Boolean)
  }
  const pestanas = [...document.querySelectorAll('[role="tab"]')]
  const venta = pestanas.find(t => /^(venta|selling)$/i.test(t.innerText.trim()))
  if (venta && venta.getAttribute('aria-selected') !== 'true') { venta.click(); return null }
  const filas = pgFilas()
  if (!filas.length) return null
  return { filas: filas.map(({ el, ...f }) => (void el, f)) }
}

function pgAbrirChat(comprador, publicacion) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const f = pgFilasDe().find(x => n(x.comprador) === n(comprador) && n(x.publicacion) === n(publicacion))
  if (!f) return false
  f.el.scrollIntoView({ block: 'center' })
  f.el.click()
  return true
  function pgFilasDe() {
    const main = document.querySelector('[role="main"]')
    if (!main) return []
    return [...main.querySelectorAll('div[role="button"]:not([aria-label])')].map(el => {
      const l = String(el.innerText || '').split('\n').map(s => s.trim()).filter(Boolean)
      if (/^(no leído|no leido|unread|not read)$/i.test(l[0] || '')) l.shift()   // 0.2.3: rótulo oculto de las sin leer
      if (l[1]?.startsWith('·')) return { el, comprador: l[0], publicacion: l[1].replace(/^·\s*/, '') }
      if (l[0]?.includes(' · ')) { const i = l[0].indexOf(' · '); return { el, comprador: l[0].slice(0, i), publicacion: l[0].slice(i + 3) } }
      return null
    }).filter(Boolean)
  }
}

/** Baja por la bandeja para que Facebook cargue más chats. Devuelve cuántas filas hay cargadas. */
function pgBajar() {
  const main = document.querySelector('[role="main"]')
  if (!main) return 0
  const filas = main.querySelectorAll('div[role="button"]:not([aria-label])')
  filas[filas.length - 1]?.scrollIntoView({ block: 'end' })
  window.scrollBy(0, 600)
  return filas.length
}

/** El cuadro para escribir del chat de este comprador (la ventanita de chat de abajo a la derecha). */
// 0.2.4 (13-12): la ventanita puede llamar al comprador distinto que la bandeja (bandeja «Moli», chat «Fran»). Antes de abrir
// un chat se cierran todos, así que si el nombre no aparece y hay UN solo cuadro abierto, es el del chat que se acaba de abrir.
function pgCaja(comprador) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const caja = (l => l.find(t => n(t.getAttribute('aria-label')).includes(n(comprador))) || (l.length === 1 ? l[0] : undefined))(
    [...document.querySelectorAll('[role="textbox"][contenteditable="true"]')])
  return !!caja
}

function pgLeerChat(comprador) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const caja = (l => l.find(t => n(t.getAttribute('aria-label')).includes(n(comprador))) || (l.length === 1 ? l[0] : undefined))(
    [...document.querySelectorAll('[role="textbox"][contenteditable="true"]')])
  if (!caja) return null
  let raiz = caja
  while (raiz && !raiz.querySelector('[aria-label="Cerrar chat"], [aria-label="Close chat"]')) raiz = raiz.parentElement
  if (!raiz) return null
  const RE = /^(?:Presionar Enter|Press Enter|Pulsa Intro)[,.]?\s*(?:Mensaje enviado|Message sent)\s+(?:el\s+)?(.+?)\s+(?:por|by)\s+(.+?):\s?([\s\S]*)$/i
  const vistos = new Set()
  const out = []
  for (const b of raiz.querySelectorAll('[role="button"][aria-label]')) {
    const m = RE.exec(b.getAttribute('aria-label') || '')
    if (!m) continue
    const clave = m[1] + '|' + m[2] + '|' + m[3]
    if (vistos.has(clave)) continue
    // Aviso automático de Facebook, no es un mensaje de nadie.
    if (/^(meta podr[ií]a usar tecnolog[ií]a|meta may use technology)/i.test(m[3].trim())) continue
    vistos.add(clave)
    out.push({ fecha_txt: m[1].trim(), autor: m[2].trim(), out: /^(tú|tu|you)$/i.test(m[2].trim()), texto: m[3].trim() })
  }
  return out
}

/** Lo que hay escrito en el cuadro de este chat ('' vacío, null si no está el cuadro). */
function pgTextoCaja(comprador) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const caja = (l => l.find(t => n(t.getAttribute('aria-label')).includes(n(comprador))) || (l.length === 1 ? l[0] : undefined))(
    [...document.querySelectorAll('[role="textbox"][contenteditable="true"]')])
  return caja ? caja.innerText.trim() : null
}

/** Escribe UNA vez (pegar, o como texto); no comprueba aquí: Facebook lo dibuja después. */
function pgEscribir(comprador, texto, modo) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const caja = (l => l.find(t => n(t.getAttribute('aria-label')).includes(n(comprador))) || (l.length === 1 ? l[0] : undefined))(
    [...document.querySelectorAll('[role="textbox"][contenteditable="true"]')])
  if (!caja) return 'No encontré el cuadro para escribir'
  caja.focus()
  const sel = window.getSelection()
  const r = document.createRange()
  r.selectNodeContents(caja)
  r.collapse(false)
  sel.removeAllRanges()
  sel.addRange(r)
  if (modo === 'pegar') {
    const dt = new DataTransfer()
    dt.setData('text/plain', texto)
    caja.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  } else {
    document.execCommand('insertText', false, texto)
  }
  return true
}

/** Solo Enter (la comprobación y el botón los decide el fondo, esperando). */
function pgEnviar(comprador) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const caja = (l => l.find(t => n(t.getAttribute('aria-label')).includes(n(comprador))) || (l.length === 1 ? l[0] : undefined))(
    [...document.querySelectorAll('[role="textbox"][contenteditable="true"]')])
  if (!caja) return 'No encontré el cuadro para escribir'
  caja.focus()
  const ev = t => new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true })
  caja.dispatchEvent(ev('keydown'))
  caja.dispatchEvent(ev('keypress'))
  caja.dispatchEvent(ev('keyup'))
  return true
}

function pgBotonEnviar(comprador) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const caja = (l => l.find(t => n(t.getAttribute('aria-label')).includes(n(comprador))) || (l.length === 1 ? l[0] : undefined))(
    [...document.querySelectorAll('[role="textbox"][contenteditable="true"]')])
  if (!caja) return 'No encontré el cuadro para escribir'
  let raiz = caja
  while (raiz && !raiz.querySelector('[aria-label="Cerrar chat"], [aria-label="Close chat"]')) raiz = raiz.parentElement
  const btn = raiz && [...raiz.querySelectorAll('[role="button"][aria-label]')]
    .find(b => /^(presiona enter para enviar|pulsa intro para enviar|press enter to send|enviar|send)$/i.test(b.getAttribute('aria-label').trim()))
  if (!btn) return 'Enter no envió y no encontré el botón Enviar'
  btn.click()
  return true
}

function pgConfirmar(comprador, texto) {
  const n = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
  const caja = (l => l.find(t => n(t.getAttribute('aria-label')).includes(n(comprador))) || (l.length === 1 ? l[0] : undefined))(
    [...document.querySelectorAll('[role="textbox"][contenteditable="true"]')])
  if (!caja || caja.innerText.trim()) return false
  let raiz = caja
  while (raiz && !raiz.querySelector('[aria-label="Cerrar chat"], [aria-label="Close chat"]')) raiz = raiz.parentElement
  if (!raiz) return false
  const RE = /(?:por|by)\s+(?:tú|tu|you):\s?([\s\S]*)$/i
  const mios = [...raiz.querySelectorAll('[role="button"][aria-label]')].map(b => RE.exec(b.getAttribute('aria-label') || '')).filter(Boolean)
  const ultimo = mios[mios.length - 1]
  return !!ultimo && n(ultimo[1]) === n(texto)
}

function pgCerrarChats() {
  for (const b of document.querySelectorAll('[role="button"][aria-label="Cerrar chat"], [role="button"][aria-label="Close chat"]')) b.click()
  return true
}
