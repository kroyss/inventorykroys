# Asistente de Marketplace (extensión de Chrome)

Publicaciones → **Marketplace** del sistema (módulo `marketplace_fb`, mig. 221, en prueba solo SolucionesMC VE).

Meta no tiene API para publicar en Facebook Marketplace. Esta extensión abre «Crear artículo» en Facebook con la
sesión que la persona ya tiene abierta y **llena** título, precio, descripción y fotos con el borrador del sistema.
La persona elige categoría y estado y toca **Publicar**. Nunca publica sola, no hace nada en masa y no guarda claves.

Es hermana de la extensión de Pagos ME (`tools/vigilante-pagos-me`) pero va aparte: aquella vive en una PC dedicada con
un perfil de Chrome por cuenta de MercadoEnvíos; esta va en el Chrome de todos los días, donde está Facebook.

## Piezas
- `puente.js`: corre en las páginas del sistema; pasa los pedidos de la página (`window.postMessage`, fuente `ecd`)
  al fondo y devuelve el resultado (fuente `ecd-asistente-marketplace`).
- `background.js`: baja las fotos de ML (solo `http2.mlstatic.com`), abre Facebook y llena el formulario
  (`llenarFormulario`, corre dentro de la página). Muestra un recuadro en Facebook con lo que llenó y lo que no.

## Instalar (prueba)
1. Bajar `asistente-marketplace.zip` desde Publicaciones → Marketplace y descomprimir (o usar esta carpeta).
2. `chrome://extensions` → **Modo de desarrollador** → **Cargar descomprimida** → elegir la carpeta.
3. Recargar la pantalla de Marketplace del sistema: debe decir «Asistente instalado».

Armar el zip (PowerShell, desde `migracion/`):
`Compress-Archive -Path tools/asistente-marketplace/* -DestinationPath public/descargas/asistente-marketplace.zip -Force`

## Si Facebook cambia la página
Los campos se buscan por su rótulo (Título/Title, Precio/Price, Descripción/Description) y las fotos por el
`input[type=file]` de imágenes. Si algo no aparece, el recuadro lo dice y el sistema tiene botones «Copiar».

## 0.2 · Mensajes (PC de Marketplace, mig. 222)
- `mensajes.js` (lo carga `background.js` con `importScripts`): en la PC conectada con «Conectar este Chrome»
  (Publicaciones → Marketplace → Mensajes; la clave `fb_…` la genera el sistema y la página se la pasa a la extensión
  por `puente.js`). Alarma cada 30 s → `POST /api/marketplace/pc/latido` (cabecera `x-fb-clave`). Lee la bandeja en una
  pestaña fija (`/marketplace/inbox/`, pestaña Venta), sube las filas (`/bandeja`) y abre los chats que el sistema pide
  (`/chat`: mensajes leídos del `aria-label` «Presionar Enter, Mensaje enviado {fecha} por {autor}: {texto}»).
  Envía UNA respuesta por latido (pegar en el cuadro Lexical + Enter, confirma que aparece «por Tú») → `/resultado`.
- Verificación / captcha / login → `/alerta` y se queda quieta hasta «Ya lo resolví» en el sistema. Nunca lo resuelve.
- Las funciones de página son sincrónicas: las esperas van en el service worker (Chrome frena los temporizadores de las
  pestañas en segundo plano).
- Staging: en el popup, «Solo para staging» → usuario:clave de nginx.
