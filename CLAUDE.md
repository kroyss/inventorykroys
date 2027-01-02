@AGENTS.md

**Antes de empezar:** leer `docs/TRASPASO.md` (estado del proyecto, reglas del dueño y pendientes) y la memoria en `docs/memoria/` (índice en `MEMORY.md`).

**País en cada cambio:** toda propuesta y todo commit dicen **[VE]**, **[CO]** o **[Ambos]**. Si es [Ambos] o toca algo compartido, decir antes del OK qué pasa en Venezuela y qué pasa en Colombia; si es de un solo país, demostrar que el otro no cambia. Una sola base de código (ver regla 12 de `docs/TRASPASO.md`).

**Nada falla en silencio:** si algo no se guarda, se descarta o se recorta, se avisa en pantalla y queda en el log (regla 13 de `docs/TRASPASO.md`).

**Gestor de eventos (REGLA 21-12-2026):** todo lo nuevo que se haga entra al gestor de eventos («Quién usa qué», Plataforma → Centro de control), porque servirá para depurar qué se usa y qué no.
- Pantalla nueva: se registra sola; agregarla a `PANTALLAS` de `lib/usoNombres.ts` (así sale en «Nunca usado»).
- Botón importante nuevo: ponerle `data-uso="clave"` (nombre fijo; `BOTONES_USO` en `lib/usoNombres.ts` le da nombre lindo). Los botones sin `data-uso` se cuentan solos por su texto, salvo en tablas/listas repetidas y en pantallas con texto de compradores (`SOLO_EXPLICITO` en `components/layout/RegistroClics.tsx`).
- Momento clave (acción de fondo, no un clic): `anotarUso('clave')` + la clave en `ACCIONES_USO`.
- Contenedor con datos de clientes/compradores: `data-uso-ignorar`.
- **Automatización nueva** (cron, IA, aviso, tarea de fondo): al terminar cada pasada llamar `anotarAuto('clave', empresaId, { items, fallos })` (`lib/uso.ts`; solo anota si hizo algo, junta en memoria y escribe cada 30 s) y agregar la clave a `AUTOMATICAS_USO` en `lib/usoNombres.ts`. Tabla `uso_automaticos` (mig 232).
- Catálogo vivo: `RegistroClics` también anota (una vez por pantalla y día por navegador, tipo `boton`) qué botones se muestran; «Nunca usado» cruza eso con los clics.
- Sin pesar: nada de llamadas por clic; `RegistroClics` junta y manda un lote cada 30 s. No agregar otro registro paralelo.

**Centro de control · Errores y catálogo (REGLA 21-12-2026, mig 233):** `lib/catalogoModulos.ts` es la ÚNICA fuente de producto → módulo → pantallas/automatizaciones. Todo lo nuevo se declara ahí y se verifica con `npm run verificar:catalogo` (correrlo antes de commitear, igual que `tsc`).
- Pantalla nueva → sus `rutas` en el módulo que corresponda (o un módulo nuevo). Automatización nueva → su clave en `autos` + su nombre en `AUTOMATICAS_USO`.
- Errores: todo pasa por `lib/errores.ts` (`registrarError`, `errorAuto(clave, err, empresaId)`); nunca un `console.error` suelto en una automatización sin `errorAuto`. Los 500 de API ya entran solos por `apiError`; los errores de ML (401/429/5xx) por `mlFetch`; los del navegador por `RegistroErrores` y `app/(main)/error.tsx`; los del Radar por `radar_error_anotar`.
- Se ven en Plataforma → Centro de control → Errores. Se agrupan por huella (mensaje sin números), en lote cada 30 s, tope 300 huellas nuevas/hora, retención 90 días. No guardar datos de clientes en el mensaje (`limpiarTexto` ya quita correos, tokens y números largos).
- **Tarjetas de salud (Plataforma → Centro de control → Resumen, `/api/plataforma/salud`):** una por módulo del catálogo, con semáforo (verde sano · ámbar errores abiertos o algún fallo · rojo errores nuevos graves (servidor/ML/automatización, ≥3 veces o ≥2 empresas) o la mitad de las pasadas fallando; un error de navegador aislado = ámbar · gris sin uso). Un módulo nuevo del catálogo aparece solo; para que su tarjeta diga algo útil, que sus pantallas estén en `rutas` y sus automatizaciones usen `anotarAuto`/`errorAuto`.

**Colores con nombre (02-01-2027):** los colores se llaman por su función y viven en `app/globals.css` (`bg-tarjeta`, `border-linea`, `text-texto-tenue`, `bg-problema-fondo`…; `bg-foto` = siempre blanco, detrás de fotos y PDF). Control: `npm run verificar:colores`, antes de commitear igual que `tsc`.
- **Todo el sistema** está ordenado (fases 1 a 5): no se escriben colores sueltos (`bg-white`, `text-red-700`, `#hex`) en ninguna pantalla; el control falla si aparece uno, aunque sea en un archivo nuevo. Lo que se queda fijo a propósito (web pública, hojas impresas, correos) está en la lista `FIJO` del script.
- Según dónde va: `bg-foto` detrás de fotos, `bg-perilla` bolita de interruptores, `sobre-principal` / `sobre-color` / `sobre-marca` letra encima de un botón, `oscuro` y `sobre-oscuro-*` zonas siempre oscuras (visor de fotos, barras negras, tu mensaje), `listo` (verde) y `alerta` (naranja) esperan decisión del dueño de unirlos a `bien` y `atencion`.
- Gráficos y barras pintadas por código: solo `lib/coloresGrafico.ts`.
- El control también falla con: borde sin color (sale casi negro), color sobre un `btn-*` sin `!` (no pinta) y `alert`/`confirm` del navegador (usar `useConfirm`).
- Si falta un tono, agregarlo en `globals.css` con el color de origen en el comentario. No hay modo oscuro todavía: esto lo prepara.
- Hojas que se imprimen: `// colores: papel` … `// colores: fin` (colores fijos); una línea suelta: `// colores: fijo`.
- Al ordenar una sección: `npm run verificar:colores -- --comparar <commit anterior>` demuestra que nada cambió de color.
