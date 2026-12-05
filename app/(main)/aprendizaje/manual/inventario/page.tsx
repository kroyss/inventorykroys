import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { existsSync, statSync } from 'fs'
import path from 'path'
import { authOptions } from '@/lib/auth'
import { tieneModulo, inventarioFase1 } from '@/lib/modulos'
import { puede } from '@/lib/permisos'
import { manualInventario } from '@/lib/manual'
import ManualVista from '@/components/aprendizaje/ManualVista'
import { esDuenoPlataforma } from '@/lib/empresa'

export const metadata = { title: 'Manual de Inventario' }
export const dynamic = 'force-dynamic'

// Aprendizaje → Manuales → Inventario (14-11): sale de docs/ayuda/sistema.md (la misma fuente del asistente), así el
// manual web y el chat dicen siempre lo mismo. Las capturas las genera scripts/capturas-manual.js.
export default async function ManualInventarioPage({ searchParams }: { searchParams: Promise<{ modo?: string }> }) {
  const session = await getServerSession(authOptions)
  if (!session) redirect('/login')
  // 05-12: con el Inventario Básico, su propio manual (Inicio, Publicaciones, Reportes, Modo Completo ✦).
  // El dueño de la plataforma puede ver los dos (?modo=basico) para revisarlos.
  const dueno = esDuenoPlataforma(session.user)
  const basico = inventarioFase1(session.user) || (dueno && (await searchParams).modo === 'basico')
  if (!basico && !dueno && !tieneModulo(session.user, 'inventario')) redirect('/aprendizaje')
  const capitulos = await manualInventario(basico ? 'basico' : 'completo')
  const carpeta = basico ? 'inventario-basico' : 'inventario'
  const capturas: Record<string, number> = {}
  for (const c of capitulos) {
    const f = path.join(process.cwd(), 'public', 'manual', carpeta, `${c.id}.png`)
    if (existsSync(f)) capturas[c.id] = Math.round(statSync(f).mtimeMs)   // versión: cambia al recapturar (sin caché vieja)
  }
  return <ManualVista titulo={basico ? 'Manual del Inventario Básico' : 'Manual de Inventario'} capitulos={capitulos} capturas={capturas} base={`/manual/${carpeta}`}
    reabrirGuia={!basico && puede(session.user, 'ver_productos')} />
}
