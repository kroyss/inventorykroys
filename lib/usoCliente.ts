// Quién usa qué (06-12-2026): manda al servidor sin esperar respuesta (sendBeacon). Nunca frena ni rompe la pantalla.
export function enviarUso(datos: { t: 'vista'; p: string; q: string } | { t: 'accion'; k: string } | { t: 'clics'; c: [string, string, number][] } | { t: 'catalogo'; c: [string, string][] }) {
  try {
    const cuerpo = JSON.stringify(datos)
    if (navigator.sendBeacon?.('/api/uso', new Blob([cuerpo], { type: 'application/json' }))) return
    fetch('/api/uso', { method: 'POST', body: cuerpo, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {})
  } catch { /* sin red o navegador viejo: no se anota, la pantalla sigue igual */ }
}

/** Un momento clave (tiene que estar en ACCIONES_USO de lib/usoNombres.ts). */
export const anotarUso = (k: string) => enviarUso({ t: 'accion', k })
