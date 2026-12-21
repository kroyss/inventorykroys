// Alerta por Telegram de errores graves nuevos (Centro de control, Fase 3, 21-12-2026). Solo al dueño de la plataforma y solo
// en producción (staging tiene ruido de tokens vencidos). «Grave» = igual que el semáforo rojo de las tarjetas de salud:
// error de servidor, de MercadoLibre, de una automatización o del Radar (no de navegador), o repetido 3 veces o más.
// Anti-ruido: una pasada cada 10 min como máximo, un solo mensaje con hasta 5 errores, y solo los grupos NUEVOS desde
// la última alerta (marca en plataforma_ajustes.alertas_errores_desde). Nunca rompe al que lo llama.
import { dbGlobal } from '@/lib/db'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { ENTORNO, TelegramBloqueado, enviarTelegram, esc, corto, telegramConfigurado, urlSistema } from '@/lib/telegram'
import { MODULOS_CAT } from '@/lib/catalogoModulos'
import { anotarAuto } from '@/lib/uso'

const CLAVE = 'alertas_errores_desde'
const CADA_MS = 10 * 60_000
let ultimaPasada = 0

export async function alertarErroresGraves(): Promise<{ avisados: number; errores: number } | null> {
  if (ENTORNO !== 'produccion' || !telegramConfigurado()) return null
  if (Date.now() - ultimaPasada < CADA_MS) return null
  ultimaPasada = Date.now()
  const db = dbGlobal()
  const { rows: [m] } = await db.query<{ value: string }>(`SELECT value FROM plataforma_ajustes WHERE key = $1`, [CLAVE])
  const ahora = new Date().toISOString()
  const marcar = () => db.query(
    `INSERT INTO plataforma_ajustes (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [CLAVE, ahora])
  if (!m) { await marcar(); return null }   // primera vez: se parte de ahora, sin avisar lo viejo
  const { rows } = await db.query<{ modulo: string; origen: string; ruta: string | null; mensaje: string; veces: number; empresas: number }>(
    `SELECT g.modulo, g.origen, g.ruta, g.mensaje, g.veces,
            (SELECT COUNT(*)::int FROM errores_empresas q WHERE q.huella = g.huella AND q.empresa_id <> 0) AS empresas
     FROM errores_grupos g
     WHERE g.estado = 'nuevo' AND g.primera > $1::timestamptz AND (g.origen <> 'navegador' OR g.veces >= 3)
     ORDER BY g.veces DESC LIMIT 20`, [m.value])
  if (!rows.length) { await marcar(); return null }
  const { rows: chats } = await db.query<{ chat_id: string }>(
    `SELECT DISTINCT t.chat_id::text AS chat_id FROM telegram_usuarios t
     JOIN users u ON u.id = t.user_id AND u.is_active
     JOIN usuario_empresas ue ON ue.user_id = t.user_id AND ue.role = 'admin'
     JOIN empresas e ON e.id = ue.empresa_id AND e.organizacion_id = $1
     WHERE t.chat_id IS NOT NULL AND t.entorno = $2`, [ORGANIZACION_PLATAFORMA, ENTORNO])
  if (!chats.length) return null   // sin Telegram conectado: no se marca, así avisa apenas se conecte
  const lineas = rows.slice(0, 5).map(r =>
    `• <b>${esc(MODULOS_CAT[r.modulo]?.nombre ?? r.modulo)}</b> (${esc(r.origen)}${r.ruta ? ' · ' + esc(r.ruta) : ''}): ${esc(corto(r.mensaje, 140))} — ${r.veces} ${r.veces === 1 ? 'vez' : 'veces'}${r.empresas > 1 ? `, ${r.empresas} empresas` : ''}`)
  const extra = rows.length > 5 ? `\n… y ${rows.length - 5} más` : ''
  const html = `🚨 <b>${rows.length} ${rows.length === 1 ? 'error grave nuevo' : 'errores graves nuevos'}</b>\n\n${lineas.join('\n')}${extra}`
  let avisados = 0, errores = 0
  for (const c of chats) {
    try { await enviarTelegram(c.chat_id, html, [[{ texto: 'Abrir Centro de control', url: urlSistema('/plataforma?vista=control') }]]); avisados++ }
    catch (e) {
      errores++
      if (!(e instanceof TelegramBloqueado)) console.error('[alertas errores]', e instanceof Error ? e.message : e)
    }
  }
  if (avisados) await marcar()
  anotarAuto('alertas_errores', 0, { items: avisados, fallos: errores })
  return { avisados, errores }
}
