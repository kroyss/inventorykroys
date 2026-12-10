// Plantilla de los correos (10-12-2026, mig. 219). Sin nada del servidor: la usan lib/correo.ts (lo que se envía) y la
// vista en vivo del editor de boletines en Plataforma, así lo que se ve al escribir es EXACTAMENTE lo que llega.
/** Texto seguro dentro de HTML. */
export const esc = (s: string | null | undefined) =>
  (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export interface Contenido {
  hola?: string | null            // nombre: «Hola X,» (sin nombre, «Hola,»)
  parrafos: string[]              // HTML YA escapado (se permite <b> y enlaces armados aquí)
  boton?: { texto: string; url: string } | null
  nota?: string | null            // letra chica bajo el botón (HTML escapado)
  bloques?: string | null         // HTML armado (tablas de cifras del resumen semanal), entre los párrafos y el botón
  bajaTexto?: string | null       // texto del enlace de baja (por defecto «Darme de baja»)
  bajaUrl?: string | null         // boletines: pie con «Darme de baja»
}

/** Para atributos (href): además de esc, las comillas. */
export const escA = (s: string) => esc(s).replace(/"/g, '&quot;')

const quitarTags = (h: string) => h.replace(/<br\s*\/?>/g, '\n').replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2 ($1)')
  .replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

/** HTML del correo con la marca (10-12, el dueño: «alinearlo al branding de la web»): franja negra con
 *  «El Comerciante Digital» (10-12: sin el logo, para no tener que cambiarlo aquí si cambia) (Digital en lima), línea lima, cuerpo blanco, botón lima con letra negra y pie negro con la
 *  dirección del sitio. Tablas e estilos en línea: así se ve igual en Gmail, Outlook y el celular. */
const LIMA = '#a3e635', LIMA_OSCURO = '#4d7c0f', NEGRO = '#0a0a0a'
const FUENTE = "font-family:'Segoe UI',system-ui,-apple-system,Roboto,Helvetica,Arial,sans-serif"
export function armarCorreo(c: Contenido): { html: string; texto: string } {
  const p = (h: string) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#262626">${h.replace(/<a href=/g, `<a style="color:${LIMA_OSCURO};font-weight:600" href=`)}</p>`
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"></head>
<body style="margin:0;padding:0;background:#f4f4f5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;border-radius:16px;overflow:hidden;background:#ffffff;border:1px solid #e4e4e7">
<tr><td style="background:${NEGRO};padding:18px 24px">
  <span style="${FUENTE};font-size:18px;font-weight:700;letter-spacing:-.2px;color:#ffffff">El Comerciante <span style="color:${LIMA}">Digital</span></span>
</td></tr>
<tr><td style="background:${LIMA};height:3px;line-height:3px;font-size:0">&nbsp;</td></tr>
<tr><td style="padding:28px 28px 12px;${FUENTE}">
${p(c.hola ? `Hola <b>${esc(c.hola)}</b>,` : 'Hola,')}
${c.parrafos.map(p).join('\n')}
${c.bloques ?? ''}
${c.boton ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 20px"><tr><td style="border-radius:10px;background:${LIMA}"><a href="${escA(c.boton.url)}" style="display:inline-block;padding:13px 26px;${FUENTE};font-size:15px;font-weight:700;color:${NEGRO};text-decoration:none;border-radius:10px">${esc(c.boton.texto)} &rarr;</a></td></tr></table>` : ''}
${c.nota ? `<p style="margin:0 0 16px;font-size:13px;line-height:1.55;color:#71717a">${c.nota}</p>` : ''}
</td></tr>
<tr><td style="background:${NEGRO};padding:18px 28px;${FUENTE};font-size:12px;line-height:1.6;color:#a1a1aa">
  <a href="https://elcomerciantedigital.com" style="color:${LIMA};font-weight:700;text-decoration:none">elcomerciantedigital.com</a><br>
  Herramientas y acompañamiento para vender en MercadoLibre Venezuela.<br>
  ${c.bajaUrl ? `Recibes este correo porque tienes una cuenta con nosotros. <a href="${escA(c.bajaUrl)}" style="color:#d4d4d8;text-decoration:underline">${esc(c.bajaTexto ?? 'Darme de baja')}</a>` : 'Es un aviso de tu cuenta: no respondas a este correo.'}
</td></tr>
</table></td></tr></table></body></html>`
  const texto = [
    c.hola ? `Hola ${c.hola},` : 'Hola,', '',
    ...c.parrafos.flatMap(h => [quitarTags(h), '']),
    ...(c.bloques ? [quitarTags(c.bloques.replace(/<\/(tr|p|div)>/g, '\n')).replace(/\n\s*\n+/g, '\n').trim(), ''] : []),
    ...(c.boton ? [`${c.boton.texto}: ${c.boton.url}`, ''] : []),
    ...(c.nota ? [quitarTags(c.nota), ''] : []),
    c.bajaUrl ? `${c.bajaTexto ?? 'Darme de baja'}: ${c.bajaUrl}` : 'El Comerciante Digital',
  ].join('\n')
  return { html, texto }
}


/** El texto del boletín a párrafos HTML: escapa, **negrita** y enlaces. */
export function parrafosBoletin(cuerpo: string): string[] {
  return cuerpo.replace(/\r/g, '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p =>
    esc(p)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, m => `<a href="${escA(m.replace(/&amp;/g, '&'))}">${m}</a>`)
      .replace(/\n/g, '<br>'))
}

