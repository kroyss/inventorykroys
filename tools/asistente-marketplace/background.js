// Asistente de Marketplace (El Comerciante Digital) · 10-12-2026, versión de prueba (solo SolucionesMC).
//
// Meta no tiene API para publicar en Facebook Marketplace. Esta extensión, con la sesión de Facebook que la persona ya
// tiene abierta en su Chrome, abre «Crear artículo» y LLENA el formulario (título, precio, descripción y fotos) con el
// borrador del sistema. NO toca Publicar, no elige categoría ni estado y no hace nada en masa: la persona revisa y
// publica. Así se usa Facebook como lo usaría una persona (la automatización masiva hace bloquear cuentas).
//
// Flujo: página del sistema → puente.js → aquí (mensaje 'llenar') → bajar fotos de ML → abrir Facebook → llenar →
// resultado a la pestaña del sistema (puente.js lo pasa a la página, que lo guarda y lo muestra).

// 0.2: mensajes de Marketplace en el sistema (PC de Marketplace).
importScripts('mensajes.js')

const CREAR = 'https://www.facebook.com/marketplace/create/item'
const FOTOS_OK = /^https:\/\/http2\.mlstatic\.com\//   // solo fotos de MercadoLibre (nada que mande otra página)
const MAX_FOTOS = 10

chrome.runtime.onMessage.addListener((m, sender, responder) => {
  if (m?.tipo !== 'llenar' || !sender.tab?.id) return
  const pestanaSistema = sender.tab.id
  llenar(m.id, m.datos)
    .then(llenado => chrome.tabs.sendMessage(pestanaSistema, { tipo: 'resultado', id: m.id, llenado }))
    .catch(err => chrome.tabs.sendMessage(pestanaSistema, { tipo: 'resultado', id: m.id, error: String(err?.message || err) }))
    .catch(() => {})   // la pestaña del sistema se cerró: el resultado queda en el aviso de Facebook
  responder({ ok: true })
})

async function llenar(_id, datos) {
  const titulo = String(datos?.titulo || '').slice(0, 100)
  const descripcion = String(datos?.descripcion || '').slice(0, 5000)
  const precio = Number(datos?.precio)
  const urls = (Array.isArray(datos?.fotos) ? datos.fotos : []).filter(u => FOTOS_OK.test(String(u))).slice(0, MAX_FOTOS)

  // Fotos: se bajan aquí (la página de Facebook no puede pedirlas a ML) y se pasan como texto base64.
  const fotos = []
  let fotosFallidas = 0
  for (const [i, url] of urls.entries()) {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error('HTTP ' + r.status)
      const tipo = r.headers.get('content-type') || 'image/jpeg'
      const b = new Uint8Array(await r.arrayBuffer())
      let bin = ''
      for (let j = 0; j < b.length; j += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(j, j + 0x8000))
      fotos.push({ nombre: `foto-${i + 1}.${tipo.includes('png') ? 'png' : tipo.includes('webp') ? 'webp' : 'jpg'}`, tipo, b64: btoa(bin) })
    } catch (e) {
      fotosFallidas++
      console.warn('[asistente] no se pudo bajar la foto', url, e)
    }
  }

  const tab = await chrome.tabs.create({ url: CREAR, active: true })
  await cargada(tab.id)
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id }, world: 'MAIN', func: llenarFormulario,
    args: [{ titulo, descripcion, precio }, fotos, fotosFallidas, chrome.runtime.getManifest().version],
  })
  return { ...result, fotosFallidas, version: chrome.runtime.getManifest().version }
}

function cargada(tabId) {
  return new Promise(ok => {
    const listo = (id, info) => { if (id === tabId && info.status === 'complete') { chrome.tabs.onUpdated.removeListener(listo); ok() } }
    chrome.tabs.onUpdated.addListener(listo)
    setTimeout(() => { chrome.tabs.onUpdated.removeListener(listo); ok() }, 30000)
  })
}

// ── Corre DENTRO de la página de Facebook (no ve nada de este archivo: todo va por argumentos) ──
async function llenarFormulario(datos, fotos, fotosFallidas, version) {
  const res = { ok: [], fallo: [], fotos: 0 }
  const espera = ms => new Promise(r => setTimeout(r, ms))
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
  const visible = el => !!el && el.getClientRects().length > 0
  const etiqueta = el => {
    const partes = [el.getAttribute('aria-label'), el.getAttribute('placeholder')]
    const ids = el.getAttribute('aria-labelledby')
    if (ids) partes.push(ids.split(/\s+/).map(i => document.getElementById(i)?.innerText).join(' '))
    const l = el.closest('label')
    if (l) partes.push(String(l.innerText || '').split('\n').find(x => x.trim()))
    return partes.filter(Boolean).map(norm)
  }
  const campo = (nombres, sel) => [...document.querySelectorAll(sel)]
    .find(el => visible(el) && etiqueta(el).some(t => nombres.some(n => t === n || t.startsWith(n + ' '))))
  const poner = (el, valor) => {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    el.focus()
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, valor)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    el.blur()
    return el.value === valor
  }

  // Esperar el formulario (Facebook lo dibuja después de cargar). Sin sesión, Facebook muestra el inicio de sesión.
  const TXT = 'input[type="text"], input:not([type])'
  let titulo = null
  for (let i = 0; i < 40 && !titulo; i++) { titulo = campo(['titulo', 'title'], TXT); if (!titulo) await espera(500) }
  if (!titulo) {
    res.fallo.push(/login|checkpoint/.test(location.pathname)
      ? 'Facebook pide iniciar sesión: inicia sesión y vuelve a tocar «Abrir en Facebook y llenar»'
      : 'No encontré el formulario de Facebook (¿cambió la página?). Usa los botones Copiar del sistema')
    aviso(res, fotos.length, fotosFallidas, null)
    return res
  }

  if (poner(titulo, datos.titulo)) res.ok.push('titulo'); else res.fallo.push('Título: no lo pude poner')

  // Precio: Facebook usa números enteros en el campo (sin separador de miles).
  let precioTxt = null
  const precio = campo(['precio', 'price'], TXT)
  if (!precio) res.fallo.push('Precio: no encontré el campo')
  else if (!(datos.precio > 0)) res.fallo.push('Precio: el borrador no tiene precio')
  else {
    precioTxt = String(Math.round(datos.precio))
    if (poner(precio, precioTxt)) res.ok.push('precio'); else res.fallo.push('Precio: no lo pude poner')
  }

  if (datos.descripcion) {
    // La descripción a veces aparece más abajo o en «Más detalles»: se busca un rato.
    let desc = null
    for (let i = 0; i < 6 && !desc; i++) { desc = campo(['descripcion', 'description'], 'textarea'); if (!desc) await espera(500) }
    if (!desc) res.fallo.push('Descripción: no encontré el campo (cópiala desde el sistema)')
    else if (poner(desc, datos.descripcion)) res.ok.push('descripcion')
    else res.fallo.push('Descripción: no la pude poner')
  }

  if (fotos.length) {
    const input = [...document.querySelectorAll('input[type="file"]')].find(el => /image/.test(el.accept || '')) || document.querySelector('input[type="file"]')
    if (!input) res.fallo.push('Fotos: no encontré dónde subirlas')
    else {
      try {
        const dt = new DataTransfer()
        for (const f of fotos) {
          const bin = atob(f.b64)
          const b = new Uint8Array(bin.length)
          for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i)
          dt.items.add(new File([b], f.nombre, { type: f.tipo }))
        }
        input.files = dt.files
        input.dispatchEvent(new Event('change', { bubbles: true }))
        res.fotos = fotos.length
        res.ok.push('fotos')
      } catch (e) {
        res.fallo.push('Fotos: ' + (e?.message || e))
      }
    }
  }
  if (fotosFallidas) res.fallo.push(`${fotosFallidas} foto(s) no se pudieron bajar de MercadoLibre`)

  aviso(res, fotos.length, fotosFallidas, precioTxt)
  return res

  // Recuadro en Facebook: qué se llenó, qué falta y qué hacer después (nada falla en silencio).
  function aviso(r, nFotos, nFallidas, precioPuesto) {
    document.getElementById('ecd-asistente')?.remove()
    const d = document.createElement('div')
    d.id = 'ecd-asistente'
    d.style.cssText = 'position:fixed;top:72px;right:16px;z-index:2147483647;max-width:340px;background:#fff;border:1px solid #d4d4d4;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:14px 16px;font:13px/1.45 system-ui,sans-serif;color:#222'
    const li = t => `<li style="margin:2px 0">${t}</li>`
    const nombre = { titulo: 'Título', precio: precioPuesto ? `Precio (${precioPuesto})` : 'Precio', descripcion: 'Descripción', fotos: `Fotos (${nFotos})` }
    d.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:6px">
        <b style="font-size:14px">El Comerciante Digital</b>
        <button id="ecd-cerrar" style="border:0;background:none;font-size:18px;cursor:pointer;color:#777" aria-label="Cerrar">×</button>
      </div>
      ${r.ok.length ? `<div style="color:#065f46">Llené:</div><ul style="margin:2px 0 8px 18px;padding:0">${r.ok.map(k => li('✓ ' + nombre[k])).join('')}</ul>` : ''}
      ${r.fallo.length ? `<div style="color:#991b1b">No pude:</div><ul style="margin:2px 0 8px 18px;padding:0;color:#991b1b">${r.fallo.map(t => li(t)).join('')}</ul>` : ''}
      <div style="background:#f5f5f5;border-radius:8px;padding:8px">Te falta: <b>Categoría</b> y <b>Estado</b> (y revisar la moneda y la ubicación). Después toca <b>Publicar</b> y, en El Comerciante Digital, <b>«Ya lo publiqué»</b>.</div>
      <div style="margin-top:6px;color:#999;font-size:11px">Asistente de Marketplace ${version}</div>`
    document.body.appendChild(d)
    d.querySelector('#ecd-cerrar').onclick = () => d.remove()
    void nFallidas
  }
}
