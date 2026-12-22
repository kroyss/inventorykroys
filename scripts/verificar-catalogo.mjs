// Centro de control: verifica que todo lo nuevo esté declarado en el catálogo (lib/catalogoModulos.ts).
//   npm run verificar:catalogo        → sale con error (1) si falta algo; se corre antes de commitear.
// Revisa: (1) cada pantalla de app/(main) pertenece a un módulo; (2) cada clave de anotarAuto/errorAuto está en `autos`;
//         (3) cada automatización de AUTOMATICAS_USO tiene módulo.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const raiz = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const leer = p => readFileSync(join(raiz, p), 'utf8')
const cat = leer('lib/catalogoModulos.ts')
const prefijos = [...cat.matchAll(/rutas:\s*\[([^\]]*)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]))
const autos = new Set([...cat.matchAll(/autos:\s*\[([^\]]*)\]/g)].flatMap(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1])))
const problemas = []

// (1) pantallas: cada carpeta de app/(main) (menos grupos y dinámicas) debe caer bajo algún prefijo
const base = join(raiz, 'app/(main)')
for (const d of readdirSync(base)) {
  if (!statSync(join(base, d)).isDirectory() || d.startsWith('(') || d.startsWith('[') || d.startsWith('_')) continue
  if (!prefijos.some(p => p === '/' + d || p.startsWith('/' + d + '/'))) problemas.push(`Pantalla /${d}: ningún módulo del catálogo la incluye (agregarla a «rutas» en lib/catalogoModulos.ts)`)
}

// (2) claves usadas en el código
function recorrer(dir, salida = []) {
  for (const f of readdirSync(dir)) {
    if (['node_modules', '.next', '.git', 'scripts'].includes(f)) continue
    const p = join(dir, f); const s = statSync(p)
    if (s.isDirectory()) recorrer(p, salida); else if (/\.(ts|tsx)$/.test(f)) salida.push(p)
  }
  return salida
}
for (const dir of ['app', 'lib', 'components']) for (const f of recorrer(join(raiz, dir))) {
  const t = readFileSync(f, 'utf8')
  for (const m of t.matchAll(/\b(?:anotarAuto|errorAuto)\(\s*'([a-z0-9_]+)'/g))
    if (m[1] !== 'sistema' && !autos.has(m[1])) problemas.push(`${f.replace(raiz, '').replace(/\\/g, '/')}: la automatización «${m[1]}» no está en «autos» de ningún módulo`)
}

// (3) nombres de automatizaciones
const nombres = leer('lib/usoNombres.ts')
const bloque = nombres.match(/AUTOMATICAS_USO[^{]*\{([\s\S]*?)\n\}/)?.[1] ?? ''
for (const m of bloque.matchAll(/^\s*([a-z0-9_]+):/gm)) if (!autos.has(m[1])) problemas.push(`AUTOMATICAS_USO «${m[1]}» no tiene módulo (agregarla a «autos»)`)

// (4) 22-12 (el dueño): Marketplace de Facebook es interno (solo SolucionesMC) y el revisor de Meta usa la Demo: no puede salir
// en el manual visible ni en la Ayuda con IA. Lo suyo va en docs/ayuda/sistema.md dentro de <!-- INTERNO … -->.
const visible = leer('docs/ayuda/sistema.md').replace(/<!--[\s\S]*?-->\n?/g, '')
if (/marketplace/i.test(visible)) problemas.push('docs/ayuda/sistema.md menciona Marketplace fuera de <!-- … --> (lo verían la Ayuda y el revisor de Meta)')

if (problemas.length) { console.error('Catálogo incompleto:\n - ' + problemas.join('\n - ')); process.exit(1) }
console.log(`Catálogo al día: ${prefijos.length} rutas, ${autos.size} automatizaciones.`)
