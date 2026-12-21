// Simulación sin base: limpieza de mensajes y mapa módulo/ruta del Centro de control (mig. 233).
//   npx tsx scripts/sim-errores.ts
import { limpiarTexto } from '../lib/errores'
import { moduloDeRuta, moduloDeAuto, productoDe } from '../lib/catalogoModulos'
let mal = 0
const ok = (c: boolean, t: string) => { console.log((c ? 'OK  ' : 'MAL ') + t); if (!c) mal++ }

const t = limpiarTexto('Falló para juan@correo.com con Bearer abcdefghijklmnop1234 orden 123456789 en C:\\Users\\kr0ys\\app\\x.ts token APP_USR-1234567890-abc', 300)
ok(!t.includes('@') && !t.includes('abcdefghijklmnop') && !t.includes('123456789') && !t.includes('kr0ys') && !t.includes('APP_USR-1234'), `limpia datos sensibles → ${t}`)
ok(limpiarTexto('ab '.repeat(200), 300).length === 300 && limpiarTexto('x'.repeat(500), 300) === '<clave>', 'recorta a 300 y una cadena larga sin espacios es una clave')
ok(limpiarTexto(new Error('boom'), 50) === 'boom', 'acepta Error')
ok(moduloDeRuta('/despachos/historial') === 'despachos', '/despachos/historial → despachos')
ok(moduloDeRuta('/productos/margenes') === 'productos', '/productos/margenes → productos')
ok(moduloDeRuta('/inventario-completo') === 'modo_completo' && moduloDeRuta('/inventario') === 'inventario', 'prefijo más largo gana')
ok(moduloDeRuta('/algo-nuevo') === 'sistema' && moduloDeRuta(null) === 'sistema', 'desconocida → sistema')
ok(moduloDeAuto('cuadre_pagos_me') === 'pagos_me' && moduloDeAuto('nada') === 'sistema', 'automatizaciones → módulo')
ok(productoDe('pagos_me') === 'despachos' && productoDe('radar_catalogo') === 'radar', 'módulo → producto')
if (mal) { console.error(`${mal} controles fallaron`); process.exit(1) }
console.log('Todo bien')
