// Boletines por correo (10-12-2026, mig. 219; Fase 2 de correos). Los escribe el dueño en Plataforma → Comunicación →
// Correos y salen por la cola (lib/correo.ts) DESPUÉS de los avisos y con el tope diario: con más destinatarios que
// cupo, terminan al otro día (el panel muestra el avance).
// A quién: administradores con correo de las cuentas de clientes (no la plataforma ni las internas), que no se dieron
// de baja (users.correo_novedades IS NOT FALSE), según el destino: todos · en prueba · con plan · vencidos.
// Cada correo lleva «Darme de baja» (página /correo/baja) y la cabecera List-Unsubscribe (baja con un clic en Gmail).
// Texto: párrafos separados por una línea en blanco, **negrita**, y las direcciones (https://…) quedan como enlace.
import { dbGlobal } from '@/lib/db'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { esc } from '@/lib/telegram'
import { empujarCola, encolarCorreo, enviarCorreo, armarCorreo, escA, tokenCorreo, urlBaja } from '@/lib/correo'

export type Destino = 'todos' | 'prueba' | 'plan' | 'vencidos'
export const DESTINOS: Record<Destino, string> = {
  todos: 'Todos los clientes', prueba: 'En prueba gratis', plan: 'Con plan activo', vencidos: 'Vencidos (prueba o plan)',
}

// Estado de la cuenta HOY (hora de Caracas), igual que lib/cuenta.ts: la prueba pasada cuenta como vencida.
const SQL_DESTINO: Record<Destino, string> = {
  todos: 'TRUE',
  prueba: `o.estado = 'prueba' AND o.prueba_hasta >= (NOW() AT TIME ZONE 'America/Caracas')::date`,
  plan: `o.estado = 'activo'`,
  vencidos: `(o.estado = 'vencido' OR (o.estado = 'prueba' AND o.prueba_hasta < (NOW() AT TIME ZONE 'America/Caracas')::date))`,
}

/** Personas que reciben un boletín con ese destino (una vez cada una, aunque administre varias cuentas). */
export async function destinatarios(destino: Destino) {
  const { rows } = await dbGlobal().query(
    `SELECT DISTINCT ON (u.id) u.id, u.full_name, lower(u.email) AS email
     FROM users u
     JOIN usuario_empresas ue ON ue.user_id = u.id AND ue.role = 'admin'
     JOIN empresas e ON e.id = ue.empresa_id AND e.is_active
     JOIN organizaciones o ON o.id = e.organizacion_id
     WHERE u.is_active AND NULLIF(u.email, '') IS NOT NULL AND u.correo_novedades IS NOT FALSE
       AND o.id <> $1 AND NOT o.interna AND o.estado <> 'propietario' AND (${SQL_DESTINO[destino]})
     ORDER BY u.id`, [ORGANIZACION_PLATAFORMA])
  return rows as { id: number; full_name: string | null; email: string }[]
}

/** Cuántos recibirían cada destino (y cuántos se dieron de baja, para que el número no sorprenda). */
export async function conteoDestinos() {
  const r = {} as Record<Destino, number>
  for (const d of Object.keys(DESTINOS) as Destino[]) r[d] = (await destinatarios(d)).length
  const { rows: [b] } = await dbGlobal().query(`SELECT count(*)::int AS n FROM users WHERE correo_novedades IS FALSE`)
  return { porDestino: r, deBaja: b.n as number }
}

/** El texto del boletín a párrafos HTML: escapa, **negrita** y enlaces. */
export function parrafosBoletin(cuerpo: string): string[] {
  return cuerpo.replace(/\r/g, '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p =>
    esc(p)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, m => `<a href="${escA(m.replace(/&amp;/g, '&'))}" style="color:#0369a1">${m}</a>`)
      .replace(/\n/g, '<br>'))
}

interface Boletin { id: number; asunto: string; cuerpo: string; boton_texto: string | null; boton_url: string | null; destino: Destino }
const primerNombre = (n: string | null) => (n ?? '').trim().split(/\s+/)[0] || null
const contenido = (b: Boletin, nombre: string | null, token: string) => ({
  hola: primerNombre(nombre), parrafos: parrafosBoletin(b.cuerpo),
  boton: b.boton_texto && b.boton_url ? { texto: b.boton_texto, url: b.boton_url } : null,
  bajaUrl: urlBaja(token),
})

async function leer(id: number): Promise<Boletin & { estado: string }> {
  const { rows: [b] } = await dbGlobal().query(
    `SELECT id, asunto, cuerpo, boton_texto, boton_url, destino, estado FROM correo_boletines WHERE id = $1`, [id])
  if (!b) throw new ErrorBoletin('Ese boletín no existe')
  return b
}

export class ErrorBoletin extends Error {}

/** Vista previa (el HTML tal cual llega), con el nombre de quien la pide. */
export async function vistaPrevia(id: number, userId: number) {
  const b = await leer(id)
  const { rows: [u] } = await dbGlobal().query(`SELECT full_name FROM users WHERE id = $1`, [userId])
  return armarCorreo(contenido(b, u?.full_name ?? null, 'vista-previa')).html
}

/** «Enviarme una prueba»: directo (sin cola) al correo de quien la pide. */
export async function enviarPrueba(id: number, userId: number) {
  const b = await leer(id)
  const { rows: [u] } = await dbGlobal().query(`SELECT full_name, NULLIF(email, '') AS email FROM users WHERE id = $1`, [userId])
  if (!u?.email) throw new ErrorBoletin('Tu usuario no tiene correo: agrégalo en Mi cuenta')
  const token = await tokenCorreo(userId)
  const { html, texto } = armarCorreo(contenido(b, u.full_name, token))
  await enviarCorreo({ para: u.email, asunto: `[Prueba] ${b.asunto}`, html, texto })
  return u.email as string
}

/** Enviar de verdad: arma un correo por persona en la cola y la empuja. Devuelve cuántos quedaron en la cola. */
export async function enviarBoletin(id: number) {
  const b = await leer(id)
  if (b.estado !== 'borrador') throw new ErrorBoletin('Ese boletín ya se envió')
  const lista = await destinatarios(b.destino)
  if (!lista.length) throw new ErrorBoletin('No hay nadie para ese destino')
  // Se marca primero (si dos clics llegan juntos, el segundo no encuentra el borrador).
  const { rowCount } = await dbGlobal().query(
    `UPDATE correo_boletines SET estado = 'enviando', total = $2, enviado_at = NOW() WHERE id = $1 AND estado = 'borrador'`, [id, lista.length])
  if (!rowCount) throw new ErrorBoletin('Ese boletín ya se envió')
  let n = 0
  for (const u of lista) {
    const token = await tokenCorreo(u.id)
    if (await encolarCorreo({ userId: u.id, para: u.email, tipo: 'boletin', clave: `b${id}:u${u.id}`, asunto: b.asunto,
      contenido: contenido(b, u.full_name, token), boletinId: id })) n++
  }
  empujarCola()
  return n
}
