import { after, NextRequest, NextResponse } from 'next/server'
import { createHash } from 'crypto'
import { z } from 'zod'
import { apiError } from '@/lib/apiError'
import { dbGlobal } from '@/lib/db'
import { ORGANIZACION_PLATAFORMA } from '@/lib/empresa'
import { PASSWORD_MAX, PASSWORD_MIN, USERNAME_RE } from '@/lib/usuarios'
import { choqueAlta, crearCuenta } from '@/lib/altaCuenta'
import { usuarioDesdeCorreo } from '@/lib/loginUsuario'
import { avisarDuenoPlataforma, MODULOS_PRUEBA } from '@/lib/registro'
import { precioRadarMes } from '@/lib/planes'
import { currentDate } from '@/lib/tz'
import { esc } from '@/lib/telegram'
import { anotarEvento, corto } from '@/lib/registroEmbudo'
import { correoBienvenida } from '@/lib/correosSistema'

// POST /api/registro — autoregistro público (26-10, migración 125): crea la cuenta al instante en prueba de 15 días
// (arranca al conectar MercadoLibre, como siempre). Sin sesión. Protecciones: trampa para bots, tope por conexión,
// y la importante en api/ml/callback: una cuenta de ML ya usada no empieza otra prueba. Al dueño le llega un Telegram.
const Registro = z.object({
  negocio:  z.string().trim().min(2, 'Escribe el nombre de tu negocio').max(80),
  nombre:   z.string().trim().min(2, 'Escribe tu nombre').max(100),
  // 19-11: /registro ya no lo pide (se arma desde el correo, lib/loginUsuario.ts); el registro del Radar lo sigue mandando.
  usuario:  z.string().trim().toLowerCase().regex(USERNAME_RE, 'Usuario: 3 a 30 caracteres, solo letras, números, punto, guion o guion bajo (sin espacios)').optional().or(z.literal('')),
  correo:   z.string().trim().toLowerCase().email('Revisa el correo').max(120),
  // WhatsApp o Telegram: los dos opcionales, pero al menos uno (26-10, pedido del dueño).
  whatsapp: z.string().trim().regex(/^([+\d\s()-]{7,20})?$/, 'Revisa el número de WhatsApp').max(20).optional(),
  telegram: z.string().trim().transform(t => t.replace(/^@/, '')).pipe(z.string().regex(/^[A-Za-z0-9_]{0,32}$/, 'Revisa tu usuario de Telegram')).optional(),
  clave:    z.string().min(PASSWORD_MIN, `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres`).max(PASSWORD_MAX),
  sitio:    z.string().max(200).optional(),          // trampa para bots: un humano no lo ve ni lo llena
  // 29-10 (migración 133): desde el Radar (radar.elcomerciantedigital.com/registro → /registro?para=radar). Misma cuenta
  // única, pero SOLO con el Radar: sin empresa ni prueba del Sistema. Entra los días del grupo de entrada del Radar.
  para:     z.enum(['radar']).optional(),
  // 09-11 (mig. 159): link de promoción del Radar (registro?promo=…): solo esos entran al grupo de prueba de un día.
  // Sin promo el registro del Radar paga para entrar (Radar mensual).
  promo:    z.string().trim().regex(/^[a-z0-9_-]{0,30}$/i).optional(),
  // 23-11 (mig. 196): de qué anuncio vino (utm_source / utm_campaign del link), para el embudo de Plataforma.
  origen:   z.string().max(200).optional(),
  campana:  z.string().max(200).optional(),
}).refine(b => b.whatsapp || b.telegram, { message: 'Déjanos tu WhatsApp o tu Telegram (al menos uno) para ayudarte' })

function ipDe(req: NextRequest) {
  // Detrás de Cloudflare: la IP real viene en cf-connecting-ip (igual que /api/fundadores).
  return req.headers.get('cf-connecting-ip') ?? req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? ''
}

/** Más de esto desde la misma conexión en un día no se crea (en Venezuela mucha gente comparte IP: no se baja más). */
const MAX_POR_IP_DIA = 3

// 30-10: el Radar muestra su propio formulario (radar.elcomerciantedigital.com/registro, para que todo quede en su
// dirección) y lo envía aquí desde el navegador. Solo ese sitio puede: CORS para su origen, y nada más.
const ORIGENES = ['https://radar.elcomerciantedigital.com']
function conCors(req: NextRequest, res: NextResponse) {
  const origen = req.headers.get('origin')
  if (origen && ORIGENES.includes(origen)) {
    res.headers.set('Access-Control-Allow-Origin', origen)
    res.headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.headers.set('Access-Control-Allow-Headers', 'Content-Type')
    res.headers.set('Vary', 'Origin')
  }
  return res
}

export async function OPTIONS(req: NextRequest) {
  return conCors(req, new NextResponse(null, { status: 204 }))
}

export async function POST(req: NextRequest) {
  return conCors(req, await registrar(req))
}

async function registrar(req: NextRequest): Promise<NextResponse> {
  const r = Registro.safeParse(await req.json().catch(() => null))
  if (!r.success) return NextResponse.json({ error: r.error.issues[0]?.message ?? 'Datos inválidos' }, { status: 400 })
  const b = r.data
  if (b.sitio) return NextResponse.json({ ok: true })      // bot: se le dice que sí y no se crea nada

  const ip = ipDe(req)
  const ipHash = ip ? createHash('sha256').update(`${ip}|${process.env.NEXTAUTH_SECRET ?? ''}`).digest('hex').slice(0, 32) : null
  const client = await dbGlobal().connect()
  try {
    if (ipHash) {
      const { rows: [n] } = await client.query(
        `SELECT COUNT(*)::int AS n FROM organizaciones WHERE origen IN ('autoregistro', 'radar') AND registro->>'ip_hash' = $1
           AND created_at > NOW() - INTERVAL '1 day'`, [ipHash])
      if (n.n >= MAX_POR_IP_DIA) {
        return NextResponse.json({ error: 'Ya se crearon varias cuentas desde esta conexión hoy. Escríbenos por Telegram y te ayudamos.' }, { status: 429 })
      }
    }
    const { rows: [mismoCorreo] } = await client.query(`SELECT 1 FROM users WHERE lower(email) = $1`, [b.correo])
    if (mismoCorreo) return NextResponse.json({ error: 'Ese correo ya tiene una cuenta. Entra con tu usuario o escríbenos si no lo recuerdas.' }, { status: 400 })

    const contacto = [b.whatsapp && `WhatsApp ${esc(b.whatsapp)}`, b.telegram && `@${esc(b.telegram)}`, esc(b.correo)].filter(Boolean).join(' · ')
    await client.query('BEGIN')
    const usuario = b.usuario || await usuarioDesdeCorreo(client, b.correo)
    const choque = await choqueAlta(client, b.negocio, usuario)
    if (choque) { await client.query('ROLLBACK'); return NextResponse.json({ error: choque }, { status: 400 }) }
    const radar = b.para === 'radar'
    // Desde el Radar: la misma empresa de siempre, pero con SOLO el módulo Radar (sin prueba del Sistema). Los demás
    // módulos se prenden en Plataforma si los paga o se le incluyen.
    const c = await crearCuenta(client, {
      // 18-11 (el dueño, mig 186): la prueba de 15 días trae también el Radar, en su vista de prueba (10 búsquedas en 7 días).
      nombre: b.negocio, country: 'VE', modulos: radar ? ['radar'] : [...MODULOS_PRUEBA, 'radar'], alta: radar ? 'radar' : 'prueba',
      admin: { username: usuario, full_name: b.nombre, password: b.clave, email: b.correo },
      origenOrgId: ORGANIZACION_PLATAFORMA, origen: radar ? 'radar' : 'autoregistro',
      registro: { correo: b.correo, whatsapp: b.whatsapp || null, telegram: b.telegram || null, ip_hash: ipHash,
                  ...(radar && b.promo ? { promo: b.promo.toLowerCase() } : {}),
                  origen: corto(b.origen), campana: corto(b.campana, 80),
                  navegador: req.headers.get('user-agent')?.slice(0, 200) ?? null },
    })
    await client.query('COMMIT')
    // 10-12 (mig. 219): correo de bienvenida con «Confirmar mi correo» (después de responder: el alta no lo espera).
    after(() => correoBienvenida(c.userId).catch(e => console.error('[registro] correo', e instanceof Error ? e.message : e)))
    if (!radar) await anotarEvento(req, { evento: 'registro', origen: corto(b.origen), campana: corto(b.campana, 80) })

    avisarDuenoPlataforma(radar
      ? `📡 <b>Nuevo registro al Radar</b> ${b.promo ? `(promo ${esc(b.promo)})` : `(Radar mensual ${precioRadarMes(currentDate()).precio} USD: falta que pague)`}\n${esc(b.negocio)} · ${esc(b.nombre)} · ${esc(usuario)}\n${contacto}`
      : `🆕 <b>Nueva prueba gratis (15 días)</b>\n${esc(b.negocio)} · ${esc(b.nombre)}\n`
        + contacto + '\n'
        + 'Sus 15 días corren desde hoy.')
      .catch(e => console.error('[registro] aviso', e instanceof Error ? e.message : e))
    return NextResponse.json({ ok: true, empresa: c.empresaId, radar, usuario }, { status: 201 })
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    return apiError(err)
  } finally {
    await client.query('RESET ALL').catch(() => {})
    client.release()
  }
}
