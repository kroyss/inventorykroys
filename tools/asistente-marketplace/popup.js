const $ = id => document.getElementById(id)

async function pintar() {
  const c = await chrome.storage.local.get(['servidor', 'clave', 'ultimo', 'basica'])
  const pc = $('pc'), acc = $('acciones')
  acc.innerHTML = ''
  if (!c.clave) {
    pc.className = 'caja'
    pc.innerHTML = 'Este Chrome no es la PC de Marketplace.<br><span class="gris">Para conectarlo: en este Chrome abre El Comerciante Digital → Publicaciones → Marketplace → Mensajes → «Conectar esta PC».</span>'
  } else {
    pc.className = 'caja ok'
    pc.innerHTML = `Conectada a <b>${c.servidor.replace(/^https?:\/\//, '')}</b>`
      + (c.ultimo ? `<br><span class="gris">${c.ultimo.hora} · ${c.ultimo.texto}</span>` : '')
    const ya = document.createElement('button'); ya.textContent = 'Revisar ahora'
    ya.onclick = async () => { ya.disabled = true; ya.textContent = 'Revisando…'; await chrome.runtime.sendMessage({ tipo: 'latido-pc' }).catch(() => {}); pintar() }
    const des = document.createElement('button'); des.textContent = 'Desconectar'; des.style.marginLeft = '6px'
    des.onclick = async () => { await chrome.runtime.sendMessage({ tipo: 'desconectar-pc' }); pintar() }
    acc.append(ya, des)
  }
  $('basica').value = c.basica || ''
}

$('guardarBasica').onclick = async () => {
  const v = $('basica').value.trim()
  if (v) await chrome.storage.local.set({ basica: v }); else await chrome.storage.local.remove('basica')
  $('guardarBasica').textContent = 'Guardado ✓'
}
pintar()
