import { withAuth, type NextRequestWithAuth } from 'next-auth/middleware'
import { getToken } from 'next-auth/jwt'
import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server'

const paginas = withAuth({ pages: { signIn: '/login' } })

// "Ver como este usuario" (2026-10-12, lib/auth.ts) es SOLO LECTURA: mientras un admin mira el sistema
// como otra persona no se guarda nada. Es para no cambiar algo sin querer a nombre de otro (el admin
// igual puede todo), no un control de seguridad: los permisos los chequea cada página y cada API.
//   - /api con POST/PUT/PATCH/DELETE → 403, salvo /api/auth (entrar, salir y el propio "volver").
//   - Los GET que escriben: Excel de ventas (marca DESCARGADA) y el CSV del bot (marca las guías)
//     → 403; abrir una conversación de Mensajes no la marca como leída.
const GET_QUE_ESCRIBEN = [/^\/api\/sales\/export-excel/, /^\/api\/despachos\/jornadas\/[^/]+\/bot-csv/]
const SOLO_LECTURA = 'Estás viendo como otro usuario (solo lectura). Vuelve a tu cuenta para hacer cambios.'

async function api(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl
  if (pathname.startsWith('/api/auth/')) return NextResponse.next()
  const lee = req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS'
  const marcaLeida = pathname.startsWith('/api/mensajes/') && searchParams.get('leida') === '1'
  if (lee && !marcaLeida && !GET_QUE_ESCRIBEN.some(r => r.test(pathname))) return NextResponse.next()
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token?.verComo && !token?.soporte) return NextResponse.next()   // soporte: "Ver como cliente" (Plataforma)
  if (marcaLeida) {
    const url = req.nextUrl.clone()
    url.searchParams.delete('leida')
    return NextResponse.rewrite(url)
  }
  return NextResponse.json({ error: SOLO_LECTURA }, { status: 403 })
}

// Capturas del manual (public/manual/…): solo con sesión (22-12-2026, el dueño: que nadie de afuera vea pantallas del
// sistema). Sin sesión, 404. `private`/`no-store`: Cloudflare no debe guardar copia (si la guarda, la entrega sin sesión).
async function capturas(req: NextRequest) {
  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })
  if (!token) return new NextResponse('No encontrado', { status: 404, headers: { 'Cache-Control': 'private, no-store' } })
  const res = NextResponse.next()
  res.headers.set('Cache-Control', 'private, max-age=3600')
  return res
}

export default async function proxy(req: NextRequest, ev: NextFetchEvent) {
  if (req.nextUrl.pathname.startsWith('/api/')) return api(req)
  if (/^\/+manual\//i.test(req.nextUrl.pathname)) return capturas(req)
  const res = await paginas(req as NextRequestWithAuth, ev)
  // Sin sesión: withAuth ya redirige al login con callbackUrl.
  if (res && (res.headers.get('location') || res.status >= 300)) return res
  // Con sesión: la ruta pedida viaja al layout (x-ruta). Si la sesión vence ahí (12 h sin uso, lib/auth.ts),
  // el layout manda al login con callbackUrl y al volver a entrar se vuelve a esa sección (2026-10-15).
  const headers = new Headers(req.headers)
  headers.set('x-ruta', req.nextUrl.pathname + req.nextUrl.search)
  return NextResponse.next({ request: { headers } })
}

export const config = {
  // Excluye login, api, /tasa exacto (board público de lectura, sin login —
  // ver app/tasa/page.tsx; "tasa(?:/.*)?$" para NO excluir también /tasas,
  // la página interna de administración que sí requiere login), assets de
  // Next y CUALQUIER archivo estático (con extensión: logo.jpg, favicon*.png,
  // .ico, .webmanifest, etc.) para que el auth no los redirija. "fundadores$": la página
  // pública del Programa Fundadores (solicitudes de vendedores sin cuenta). "despegue$": la del Programa Despegue (21-10). "inicio$": la de inicio de elcomerciantedigital.com (21-10). "registro$": la prueba gratis de 15 días (26-10). "precios$": planes y precios (27-10). "privacidad$"/"terminos$": páginas legales públicas (21-11, las pide Meta para la publicidad). "renovar$": Mi plan de la cuenta vencida, que no puede iniciar sesión (02-11). "extension(?:/.*)?$": todo lo de la
  // extensión de Chrome (link, política de privacidad), público: lo pide la Chrome Web Store. "como-funciona$",
  // "guias(?:/.*)?$" y "calculadora$" (redirige a como-funciona): páginas públicas (02-12, posicionamiento web; lib/seo.tsx).
  // 19-12: "soluciones(?:/.*)?$", "aprende$", "comunidad$" y "videos$" (19-12) (páginas por función, ruta de aprendizaje y comunidad).
  // "correo(?:/.*)?$": confirmar el correo y darse de baja de las novedades, desde el enlace del correo (10-12, mig. 219).
  // /api pasa aparte solo por el candado de "Ver como" (no pide sesión: cada ruta la chequea).
  // '/manual/:path*': las capturas del manual, solo con sesión (22-12).
  matcher: ['/((?!login|registro$|precios$|renovar$|fundadores$|despegue$|inicio$|privacidad$|terminos$|extension(?:/.*)?$|como-funciona$|calculadora$|guias(?:/.*)?$|soluciones(?:/.*)?$|aprende$|comunidad$|videos$|correo(?:/.*)?$|api|tasa(?:/.*)?$|_next/static|_next/image|.*\\.).*)', '/api/:path*', '/manual/:path*'],
}
