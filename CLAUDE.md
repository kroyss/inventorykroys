@AGENTS.md

**Antes de empezar:** leer `docs/TRASPASO.md` (estado del proyecto, reglas del dueño y pendientes) y la memoria en `docs/memoria/` (índice en `MEMORY.md`).

**País en cada cambio:** toda propuesta y todo commit dicen **[VE]**, **[CO]** o **[Ambos]**. Si es [Ambos] o toca algo compartido, decir antes del OK qué pasa en Venezuela y qué pasa en Colombia; si es de un solo país, demostrar que el otro no cambia. Una sola base de código (ver regla 12 de `docs/TRASPASO.md`).

**Nada falla en silencio:** si algo no se guarda, se descarta o se recorta, se avisa en pantalla y queda en el log (regla 13 de `docs/TRASPASO.md`).

**Gestor de eventos (REGLA 21-12-2026):** todo lo nuevo que se haga entra al gestor de eventos («Quién usa qué», Plataforma → Negocio), porque servirá para depurar qué se usa y qué no.
- Pantalla nueva: se registra sola; agregarla a `PANTALLAS` de `lib/usoNombres.ts` (así sale en «Nunca usado»).
- Botón importante nuevo: ponerle `data-uso="clave"` (nombre fijo; `BOTONES_USO` en `lib/usoNombres.ts` le da nombre lindo). Los botones sin `data-uso` se cuentan solos por su texto, salvo en tablas/listas repetidas y en pantallas con texto de compradores (`SOLO_EXPLICITO` en `components/layout/RegistroClics.tsx`).
- Momento clave (acción de fondo, no un clic): `anotarUso('clave')` + la clave en `ACCIONES_USO`.
- Contenedor con datos de clientes/compradores: `data-uso-ignorar`.
- **Automatización nueva** (cron, IA, aviso, tarea de fondo): al terminar cada pasada llamar `anotarAuto('clave', empresaId, { items, fallos })` (`lib/uso.ts`; solo anota si hizo algo, junta en memoria y escribe cada 30 s) y agregar la clave a `AUTOMATICAS_USO` en `lib/usoNombres.ts`. Tabla `uso_automaticos` (mig 232).
- Catálogo vivo: `RegistroClics` también anota (una vez por pantalla y día por navegador, tipo `boton`) qué botones se muestran; «Nunca usado» cruza eso con los clics.
- Sin pesar: nada de llamadas por clic; `RegistroClics` junta y manda un lote cada 30 s. No agregar otro registro paralelo.
