import { NextResponse } from 'next/server'
import { z } from 'zod'
import { sesionMarketplace } from '@/lib/preguntasSesion'
import { puede } from '@/lib/permisos'
import { apiError } from '@/lib/apiError'
import { urlSistema } from '@/lib/telegram'
import { configMeta, conectarPagina, desconectarPagina, ErrorMeta, firmarEstado, PERMISOS_META, REGRESO } from '@/lib/metaMensajes'


async function sesionConectar() {
  const s = await sesionMarketplace()
  if ('error' in s) return s
  if (!puede(s.session.user, 'ml_cuentas')) {
    return { error: NextResponse.json({ error: 'Para conectar Instagram y Facebook hace falta el permiso «Conectar cuentas» (Usuarios → Permisos)' }, { status: 403 }) } as const
  }
  return s
}

// GET → a Facebook Login (la persona elige la página y su Instagram y acepta los permisos).
export async function GET() {
  const s = await sesionConectar()
  if ('error' in s) return s.error
  const { appId, lista } = configMeta()
  if (!lista) return NextResponse.json({ error: 'Falta configurar la app de Meta en el servidor (META_APP_ID / META_APP_SECRET)' }, { status: 503 })
  const url = new URL(`https://www.facebook.com/${process.env.META_GRAPH_VERSION || 'v24.0'}/dialog/oauth`)
  url.searchParams.set('client_id', appId)
  url.searchParams.set('redirect_uri', urlSistema(REGRESO))
  url.searchParams.set('state', firmarEstado(s.session.user.empresaId, Number(s.session.user.id)))
  // Apps de tipo Empresa: «Facebook Login for Business» usa una configuración (con los permisos) en vez de `scope`.
  if (process.env.META_LOGIN_CONFIG_ID) url.searchParams.set('config_id', process.env.META_LOGIN_CONFIG_ID)
  else url.searchParams.set('scope', PERMISOS_META.join(','))
  url.searchParams.set('response_type', 'code')
  return NextResponse.redirect(url)
}

const Pagina = z.object({ page_id: z.string().regex(/^\d{5,30}$/) }).strict()

// PUT { page_id } → conecta una de las páginas de la persona (cuando tiene varias; se pueden conectar varias).
export async function PUT(req: Request) {
  const s = await sesionConectar()
  if ('error' in s) return s.error
  const p = Pagina.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Página inválida' }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, ...(await conectarPagina(s.db, p.data.page_id, Number(s.session.user.id) || null)) })
  } catch (err) {
    if (err instanceof ErrorMeta) {
      console.error('[meta] elegir página', err.message)
      return NextResponse.json({ error: err.message }, { status: 502 })
    }
    return apiError(err)
  }
}

// DELETE { page_id } → desconectar esa página y su Instagram (los chats quedan en la bandeja).
export async function DELETE(req: Request) {
  const s = await sesionConectar()
  if ('error' in s) return s.error
  const p = Pagina.safeParse(await req.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: 'Página inválida' }, { status: 400 })
  try {
    if (!(await desconectarPagina(s.db, p.data.page_id))) return NextResponse.json({ error: 'Esa página ya no estaba conectada' }, { status: 404 })
    return NextResponse.json({ ok: true })
  } catch (err) {
    return apiError(err)
  }
}
