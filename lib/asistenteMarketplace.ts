// Asistente de Marketplace (extensión de Chrome, tools/asistente-marketplace). Al sacar una versión: subir el número
// aquí y en su manifest.json, y rearmar el zip. 13-12: el enlace lleva la versión (?v=) para que el navegador no
// entregue un zip viejo guardado (pasó con la 0.2.4: se bajó la 0.2.3).
export const ASISTENTE_VERSION = '0.2.5'
export const ZIP_ASISTENTE = `/descargas/asistente-marketplace.zip?v=${ASISTENTE_VERSION}`
