// Colores con nombre (app/globals.css): que todo lo ya ordenado los use y que ninguno esté mal escrito.
//   npm run verificar:colores                       → sale con error (1) si algo falla; se corre antes de commitear.
//   npm run verificar:colores -- --detalle           → lista cada borde sin color y cada color que no pinta.
//   npm run verificar:colores -- --comparar <commit> → además, que cada archivo ordenado tenga los MISMOS colores que en ese commit.
// Revisa: (1) cada nombre vale exactamente lo mismo que el color de Tailwind que dice su comentario;
//         (2) en todo el sistema, menos la lista FIJO, no quedan colores sueltos (bg-white, text-red-700, #hex…);
//             Excepciones a propósito: «// colores: papel» … «// colores: fin» (hojas que se imprimen) y «// colores: fijo» (una línea).
//         (3) en TODO el sistema no hay un nombre inexistente (Tailwind no avisa: el color simplemente no sale).
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import ts from 'typescript'

const raiz = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const leer = p => readFileSync(join(raiz, p), 'utf8')
const git = (...a) => execFileSync('git', a, { cwd: raiz, encoding: 'utf8', maxBuffer: 64e6 })

// TODO el sistema usa colores con nombre, también lo que se agregue mañana. Fuera queda solo esta lista, a propósito:
const FIJO = [
  // web pública (siempre clara, con su propia paleta)
  'components/publico/', 'components/legal/', 'components/fundadores/', 'components/despegue/',
  'components/tasa/', 'app/inicio/', 'app/como-funciona/', 'app/precios/', 'app/soluciones/', 'app/aprende/', 'app/guias/', 'app/videos/', 'app/comunidad/',
  'app/despegue/', 'app/fundadores/', 'app/tasa/', 'app/extension/', 'app/privacidad/', 'app/terminos/',
  // hojas que se imprimen
  'components/inventario/HojaInventario.tsx', 'components/recepcion/ReceptionPrint.tsx', 'components/facturas/FacturaPrint', 'app/factura/prueba/',
  // correos, guías y fotos de ejemplo (no tienen nuestras hojas de estilo)
  'lib/correoPlantilla.ts', 'lib/resumenSemanal.ts', 'lib/demoPagosME.ts', 'app/api/preguntas/publicacion/',
  // colores de los gráficos: viven ahí, en un solo lugar
  'lib/coloresGrafico.ts',
]
const ordenado = f => !FIJO.some(x => f.startsWith(x))

const problemas = [], sinColor = [], noPinta = [], nativos = []
const css = leer('app/globals.css'), tema = leer('node_modules/tailwindcss/theme.css')
const nombres = new Map()
for (const m of css.matchAll(/--color-([a-z-]+):\s*([^;]+);\s*\/\* ([a-z]+(?:-\d+)?|#[0-9a-fA-F]{6}) \*\//g)) {
  nombres.set(m[1], m[3])
  const real = m[3][0] === '#' ? m[3] : tema.match(new RegExp(`--color-${m[3]}:\\s*([^;]+);`))?.[1]
  if (real !== m[2]) problemas.push(`globals.css: «${m[1]}» vale ${m[2]} y ${m[3]} es ${real ?? 'un color que no existe'}`)
}
if (!nombres.size) problemas.push('globals.css: no encontré los colores con nombre')

const USO = '(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|divide|from|via|to|accent|fill|stroke|outline|decoration|placeholder|caret|shadow)'
const RAIZ = [...new Set([...nombres.keys()].map(n => n.split('-')[0]))].join('|')
const suelto = new RegExp(`(?<![\\w-])${USO}-(white|black|(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3})(?![\\w-])`, 'g')
const arbitrario = new RegExp(`(?<![\\w-])${USO}-\\[(?:#|rgb|hsl|oklch)[^\\]]*\\]|['"]#[0-9a-fA-F]{3,8}['"]`, 'g')
const conNombre = new RegExp(`(?<![\\w-])(${USO})-((?:${RAIZ})(?:-[a-z]+)*)(?![\\w-])`, 'g')

// Lo que en Tailwind va tras bg-/text-/border-… y no es un color: en lo ordenado, cualquier otra palabra es un nombre mal escrito.
const NO_COLOR = /^(?:transparent|current|inherit|none|clip-\w+|cover|contain|center|top|bottom|left|right|fixed|local|repeat\S*|no-repeat|gradient\S*|linear\S*|xs|sm|base|lg|xl|justify|start|end|ellipsis|wrap|nowrap|balance|pretty|inset|solid|dashed|dotted|double|hidden|collapse|separate|spacing\S*|auto|[trblxyse](?:-(?:transparent|current|inherit|none|solid|dashed|dotted|spacing\S*))?)$/
const palabra = /(?<![\w-])(?:bg|text|border|ring|divide|accent)-([a-z]+(?:-[a-z]+)*)(?![\w-])/g

const archivos = git('ls-files', '-co', '--exclude-standard', 'app', 'components', 'lib').split('\n').filter(f => /\.(tsx?|css)$/.test(f))
let ordenados = 0
for (const f of archivos) {
  let texto; try { texto = leer(f) } catch { continue } // borrado sin commitear
  const esOrdenado = ordenado(f)
  if (esOrdenado) ordenados++
  let papel = false
  texto.split(/\r?\n/).forEach((l, i) => {
    const donde = `${f}:${i + 1}`
    for (const m of l.matchAll(conNombre)) if (!nombres.has(m[2])) problemas.push(`${donde}: «${m[0]}» no existe en globals.css (no pintaría nada)`)
    if (l.includes('colores: papel')) papel = true
    if (l.includes('colores: fin')) papel = false
    if (!esOrdenado || papel || l.includes('colores: fijo')) return
    if (f.endsWith('.tsx')) for (const m of l.matchAll(palabra)) if (!nombres.has(m[1]) && !NO_COLOR.test(m[1]) && ![...l.matchAll(conNombre)].some(x => x[0] === m[0]))
      problemas.push(`${donde}: «${m[0]}» no es un color de globals.css (¿mal escrito?)`)
    for (const m of [...l.matchAll(suelto), ...l.matchAll(arbitrario)]) problemas.push(`${donde}: «${m[0]}» es un color suelto; usar uno con nombre de globals.css`)
  })
  if (papel) problemas.push(`${f}: «colores: papel» sin su «colores: fin»`)
}

// Lo que no se ve buscando colores, en todo el sistema: (a) bordes sin color (toman el del texto: salen casi negros) y
// (b) un color puesto sobre un btn-* (no pinta: el estilo del botón le gana; con ! adelante sí) y (c) avisos del navegador
// (alert/confirm). En lo ordenado son error; en el resto se cuentan.
const BORDE = /(?:^|\s)border(?:-[trblxy])?(?:-[1-9])?(?=\s|$)/, BORDE_COLOR = /(?:^|\s)border(?:-[trblxy])?-(?!(?:[trblxy]|\d|solid|dashed|dotted|none|collapse)(?:\s|$|-\d))[a-z]/
for (const f of archivos.filter(x => x.endsWith('.tsx'))) {
  const src = leer(f), sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const textos = n => { const r = []; const v = x => { if (ts.isStringLiteralLike(x)) r.push(x.text); else if (ts.isTemplateExpression(x)) { r.push(x.head.text, ...x.templateSpans.map(t => t.literal.text)); x.templateSpans.forEach(t => v(t.expression)) } else ts.forEachChild(x, v) }; v(n); return r.join(' ') }
  const ver = n => {
    if (ts.isJsxAttribute(n) && n.name.getText() === 'className' && n.initializer) {
      const t = textos(n.initializer), d = `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`
      // borde en la parte fija: el color tiene que estar en la fija o en TODAS las ramas de alguna condición
      const ini = ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer
      const fija = ini && ts.isTemplateExpression(ini) ? [ini.head.text, ...ini.templateSpans.map(x => x.literal.text)].join(' ') : t
      const ramas = e => ts.isParenthesizedExpression(e) ? ramas(e.expression) : ts.isConditionalExpression(e) ? [...ramas(e.whenTrue), ...ramas(e.whenFalse)] : [e]
      const cubre = ini && ts.isTemplateExpression(ini) && ini.templateSpans.some(x => ts.isIdentifier(x.expression) ? !/^(className|cls)$/.test(x.expression.text) : ramas(x.expression).every(r => !ts.isStringLiteralLike(r) && !ts.isTemplateExpression(r) || BORDE_COLOR.test(textos(r))))
      if (BORDE.test(fija) && !BORDE_COLOR.test(fija) && !cubre) sinColor.push(d)
      if (/\bbtn-(primary|secondary|danger|warning|ghost)\b/.test(t) && (t.match(/(?<![\w:!-])(?:bg|text|border)-[a-z]+(?:-[a-z]+)*(?:-\d+)?(?![\w-])/g) ?? []).some(c => /^(bg|text|border)-(white|black|[a-z]+-\d+)$/.test(c) || nombres.has(c.replace(/^(bg|text|border)-/, '')))) noPinta.push(d)
    }
    if (ts.isCallExpression(n) && /^window\.(alert|confirm|prompt)$|^(alert|prompt)$/.test(n.expression.getText()) || ts.isCallExpression(n) && n.expression.getText() === 'confirm' && !/useConfirm/.test(src))
      nativos.push(`${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`)
    ts.forEachChild(n, ver)
  }; ver(sf)
}

// Mismos colores que antes: se deshace cada nombre a su color de origen y se compara con el commit dado.
const ref = process.argv.includes('--comparar') && process.argv[process.argv.indexOf('--comparar') + 1]
if (ref) {
  const original = t => t.replace(conNombre, (m, uso, n) => nombres.has(n) ? `${uso}-${nombres.get(n)}` : m)
  const limpio = t => t.replace(/\r/g, '').split('\n')
  let iguales = 0
  for (const f of archivos.filter(ordenado)) {
    let antes; try { antes = limpio(original(git('show', `${ref}:./${f}`))) } catch { console.log(`  (nuevo) ${f}`); continue }
    const ahora = limpio(original(leer(f)))
    const quita = ahora.filter(l => !antes.includes(l)), falta = antes.filter(l => !ahora.includes(l))
    if (antes.join('\n') === ahora.join('\n')) { iguales++; continue }
    console.log(`\n  ${f} cambió en algo más que los nombres:`)
    for (const l of falta) console.log(`    − ${l.trim().slice(0, 170)}`)
    for (const l of quita) console.log(`    + ${l.trim().slice(0, 170)}`)
  }
  console.log(`\n${iguales} archivos con exactamente los mismos colores que en ${ref}`)
}

const orden = l => l.filter(ordenado)
for (const [t, l] of [['Bordes sin color', sinColor], ['Color sobre un btn-* que no pinta', noPinta], ['Aviso del navegador (usar useConfirm)', nativos]]) {
  for (const d of orden(l)) problemas.push(`${d}: ${t.toLowerCase()}`)
  if (l.length) console.log(`${t}: ${l.length} en todo el sistema, ${orden(l).length} en lo ordenado${process.argv.includes('--detalle') ? '\n  ' + l.join('\n  ') : ''}`)
}
if (problemas.length) { console.error(`✗ ${problemas.length} problema(s) de color:\n  ${problemas.join('\n  ')}`); process.exit(1) }
console.log(`✓ Colores: ${nombres.size} nombres, ${ordenados} archivos ordenados, todo en orden`)
