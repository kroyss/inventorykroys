// Puente entre la página de El Comerciante Digital (Publicaciones → Marketplace) y la extensión.
// La página manda { fuente: 'ecd', tipo: 'hola' | 'llenar' } con window.postMessage; aquí se pasa al fondo
// (background.js) y las respuestas vuelven a la página con fuente 'ecd-asistente-marketplace'.
// No guarda claves ni lee nada de la página: solo lo que la página le manda para llenar.
const FUENTE = 'ecd-asistente-marketplace'
const version = chrome.runtime.getManifest().version
const aPagina = m => window.postMessage({ fuente: FUENTE, ...m }, location.origin)

aPagina({ tipo: 'listo', version })

window.addEventListener('message', e => {
  if (e.source !== window || e.origin !== location.origin) return
  const m = e.data
  if (!m || m.fuente !== 'ecd') return
  if (m.tipo === 'hola') aPagina({ tipo: 'listo', version })
  // 0.2: PC de Marketplace (mensajes). La clave la genera el sistema en esta misma página y se guarda en la extensión.
  if (m.tipo === 'conectar-pc' && typeof m.clave === 'string') {
    chrome.runtime.sendMessage({ tipo: 'conectar-pc', clave: m.clave })
      .then(r => aPagina({ tipo: 'pc-conectada', ok: !!r?.ok }))
      .catch(err => aPagina({ tipo: 'pc-conectada', ok: false, error: String(err?.message || err) }))
  }
  if (m.tipo === 'estado-pc') {
    chrome.runtime.sendMessage({ tipo: 'estado-pc' })
      .then(r => aPagina({ tipo: 'estado-pc', ...(r || {}) }))
      .catch(() => aPagina({ tipo: 'estado-pc', conectada: false }))
  }
  if (m.tipo === 'llenar' && Number.isInteger(m.id) && m.datos) {
    chrome.runtime.sendMessage({ tipo: 'llenar', id: m.id, datos: m.datos })
      .then(r => aPagina({ tipo: 'aceptado', id: m.id, ...(r || {}) }))
      .catch(err => aPagina({ tipo: 'resultado', id: m.id, error: 'La extensión no respondió: ' + (err?.message || err) }))
  }
})

// Resultado del llenado (lo manda background.js a esta pestaña cuando termina en Facebook).
chrome.runtime.onMessage.addListener(m => {
  if (m?.tipo === 'resultado') aPagina(m)
})
