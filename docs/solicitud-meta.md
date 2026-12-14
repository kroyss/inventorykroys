# Solicitud a Meta: verificación del negocio, revisión de la app y WhatsApp

Preparado el 13-12-2026. **[Ambos]**: la app «ECD Mensajes» es una sola para toda la plataforma. Para SolucionesMC no cambia
nada hasta el último paso, y los clientes de Venezuela y Colombia la usarían igual.

**Para qué sirve:**
- Hoy Instagram y Messenger solo reciben mensajes de personas con rol en la app, es decir, del dueño.
- Al terminar, entran los mensajes de **cualquier cliente**: los compradores de los clientes de la plataforma.
- Además, WhatsApp con coexistencia se hace **sin socio pago**.

Orden: **A → B → C → D**. Cada paso necesita el anterior.

## Lo que dicen Meta y quienes ya pasaron por esto (investigado el 13-12)

**Reglas oficiales que cambian el plan:**
- **«Access Verification» se eliminó el 09-10-2026.** Para ser proveedor de tecnología (Tech Provider) ya no hace falta
  ese formulario aparte. Sigue siendo obligatorio el **negocio verificado** para tocar datos de otros negocios.
- **Revisión de la app:**
  - **Un video por permiso**, en 1080p o más, que muestre al usuario **concediendo** el permiso y **usándolo**.
    Interfaz en inglés o con subtítulos. No hace falta audio. Un permiso sin video no se aprueba.
  - **Descripción propia por permiso**: no copiar y pegar el mismo texto.
  - Por cada permiso, **al menos una llamada exitosa a la API en los 30 días previos** al envío. Ya las tenemos, porque
    usamos Instagram y Messenger con tu cuenta. No hay que dejar de usarlo antes de enviar.
  - Meta prueba con **sus propias cuentas**: no se dan tus claves personales, solo instrucciones de cómo entrar y probar.
  - Si el revisor no puede entrar a la app, **se rechaza todo el envío**.
  - Pedir permisos que no se usan es «motivo común de rechazo».
  - Decisión en **~1 semana**. Como mucho 3 envíos en curso a la vez.
- **Política de privacidad:** dirección pública y accesible, que diga qué datos, para qué y **cómo pedir el borrado**. En
  la configuración básica de la app es obligatorio poner una dirección de instrucciones de borrado o el aviso automático.
- **Messenger e Instagram:** las respuestas van dentro de las **24 h** desde el último mensaje del cliente. «Human agent»
  (7 días para responder a mano) es un **permiso aparte**: no pedirlo en el primer envío.
- **WhatsApp (Tech Provider):**
  - La revisión pide **2 videos**: (a) un mensaje enviado desde la app que llega al WhatsApp del cliente y (b) **crear una
    plantilla** desde la app. Se puede reemplazar por una grabación de la prueba de la API («API Setup») o de WhatsApp
    Manager. Esto importa porque nosotros no vamos a tener pantalla de plantillas.
  - Coexistencia:
    - Requiere **WhatsApp Business 2.24.17 o más**. El WhatsApp **personal no entra**: hay que pasarlo a Business.
    - Trae **6 meses** de chats, si se acepta compartir el historial dentro de las 24 h.
    - Los **grupos no se sincronizan**.
    - Los mensajes que mandás desde el teléfono siguen gratis y sin ventana de 24 h.
  - **Países:** Meta ya no publica una lista. El propio registro avisa si un número no se puede. Venezuela (+58) y
    Colombia no aparecen ni incluidos ni excluidos en ningún lado, así que hay que **probar con un número**.
  - Registro integrado: las versiones v2 y v3 se dieron de baja el 15-10-2026. Hay que usar **v4**.

**Experiencia de otros:**
- **Reddit no se puede leer con mis herramientas** (bloquea el acceso automático, también desde tu Chrome). Lo de abajo
  sale de foros de desarrolladores, la comunidad de Shopify, GitHub y guías de agencias que tramitan revisiones.
- **Verificación como persona natural:**
  - Las opiniones se dividen. Les va bien a quienes tienen un **registro oficial** que Meta pueda cotejar (tu matrícula
    mercantil lo es). Les va mal a quienes no tienen registro: un vendedor británico sin número de empresa quedó trabado.
  - Rechazo más común: **el nombre no coincide**. Hay que poner el nombre **legal**, nunca el comercial, si el comercial
    no figura en los papeles.
  - Elegir mal el tipo de negocio provoca un rechazo automático.
  - Documentos cortados o borrosos se rechazan.
  - Verificar el **dominio antes** de enviar.
  - No reenviar los mismos papeles 5 o 6 veces: si se rechaza, se corrige el dato o se pide ayuda a soporte.
- **Revisión de la app:**
  - El **video** es lo que más rechaza: «no muestra la experiencia de punta a punta» (política 1.6).
  - Funciona: un video por permiso, con subtítulos tipo «ahora el vendedor elige su página», partiendo del **login →
    pantalla de permisos de Meta → el permiso en uso**.
  - Que el texto del caso de uso diga **exactamente** lo que se ve en el video.
  - Mostrar una conversación **real de atención al cliente** (cliente pregunta → vendedor responde), no un mensaje suelto.
  - El aviso de mensajes nuevos (webhook) tiene que estar funcionando. El nuestro ya funciona.
- **WhatsApp:**
  - Error típico: el registro funciona para el dueño y no para clientes porque falta el acceso avanzado de los 2 permisos.
  - En coexistencia hay casos de «Error while pairing» justo después del QR, por la configuración del registro integrado.

**Técnica más efectiva (lo que hacemos):**
1. Dominio verificado → negocio verificado → recién ahí la revisión de la app.
2. **Dos envíos separados**:
   - Primero Instagram y Messenger, que es lo más simple y ya funciona.
   - Con eso aprobado, WhatsApp.
   - Si uno se rechaza, no arrastra al otro.
3. Pedir **solo** los permisos que el código usa. Hoy usa los 7 de la tabla de abajo, y ninguno sobra.
4. Grabar con la cuenta **Demo**, en inglés, 1080p, un video por permiso, con subtítulos.
5. Dejar al revisor una forma de entrar que no falle: usuario de prueba en el sistema, con Instagram y Messenger de prueba
   ya conectados, más instrucciones paso a paso.
6. Antes de enviar: política de privacidad con la parte de Meta y el borrado, más la dirección de instrucciones de
   borrado cargada en la app.

---

## A. Papeles (el dueño)

**Revisado el 14-12** (archivos en `D:\Documentos Meta`): el certificado de matrícula (expedido 03-03-2026, **renovada 2026**)
y el RUT (generado 14-12-2026) **coinciden** en nombre, NIT, dirección, municipio, correo y teléfono celular. Los datos no se
copian aquí: van tal cual de los papeles al formulario de Meta. Pendiente: sacar un certificado nuevo, porque el código
de verificación en línea del actual venció a los 60 días.


| # | Qué | Estado |
|---|-----|--------|
| A1 | Matrícula mercantil de persona natural (Cámara de Comercio de Bogotá) **renovada en 2026** | por confirmar |
| A2 | **Certificado de matrícula nuevo**, sacado como mucho unos días antes de enviar. El que hay es del 28-01-2025 y está vencido para Meta | falta |
| A3 | **RUT** actualizado en PDF, con la **misma dirección** que el certificado | falta |
| A4 | Acceso al **teléfono comercial** del certificado, porque Meta manda el código de confirmación ahí | por confirmar |

Revisión antes de enviar (Claude): comparar **letra por letra** nombre legal, dirección y teléfono entre el certificado,
el RUT y lo que se escribe en Meta.

## B. Lo público que Meta mira (propuestas: el dueño aprueba cada texto antes)

**B1. Pie de la web:** «El Comerciante Digital · info@elcomerciantedigital.com». **El dueño NO quiere su nombre publicado**
(13-12): ni en el pie ni en la privacidad. No hace falta, porque Meta verifica con los papeles y el dominio (B4). Si Meta lo
pidiera (por ejemplo, para el nombre visible de WhatsApp), se consulta con el dueño, se agrega solo mientras dura la revisión
y se quita al aprobar.

**B2. Política de privacidad** (`/privacidad`): le falta lo de Meta. Propuesta de sección nueva:
> **Instagram, Messenger y WhatsApp.** Si conectas tu página de Facebook, tu Instagram o tu WhatsApp, el sistema recibe los
> mensajes que te escriben tus clientes y envía las respuestas que tú o tu equipo escriben, para que atiendas todo desde un
> mismo lugar. Guardamos el nombre que muestra cada persona, sus mensajes y las fotos o archivos que envíe, solo para
> mostrártelos. No los usamos para publicidad ni los compartimos con nadie. Puedes desconectar cada cuenta cuando quieras
> desde el sistema (Mensajes → Desconectar) o desde la configuración de Facebook (Integraciones comerciales).

Y en «Cuánto tiempo los guardamos y cómo borrarlos», agregar:
> Para pedir que borremos tus datos, escribe a info@elcomerciantedigital.com o por Telegram. Al desconectar una cuenta de
> Meta dejamos de recibir sus mensajes, y los guardados se borran junto con tu cuenta o cuando lo pidas, en un plazo de 30 días.

En «Contacto», sumar el correo, además de Telegram.

**B3. Página de instrucciones de borrado** (Meta pide una dirección). Puede ser `/privacidad#borrar-datos`, la misma
sección de B2. Más adelante, opcional: el aviso automático de Meta cuando alguien quita la app («deauthorize»/«data
deletion callback»).

**✓ Negocio VERIFICADO por Meta el 14-12-2026** (Centro de seguridad: «Verificada»).

**B4. ✓ HECHO 14-12:** dominio agregado al portafolio «Comerciante Digital» y **verificado** por TXT en Cloudflare (`@`, `facebook-domain-verification=…`). No borrar ese registro. Antes decía: **Verificar el dominio** `elcomerciantedigital.com` en el portafolio: Meta da un registro TXT y se agrega en Cloudflare
(DNS). Lo hace el dueño con guía, o Claude con su OK.

## C. Verificación del negocio (el dueño, con guía)

**✓ ENVIADA 14-12:** Colombia, «Sociedad unipersonal», «Registrado». Meta encontró la matrícula en registros públicos (no hubo que subir documento); confirmada por SMS al celular comercial. Estado: «en breve actualizaremos el estado». Ver en Centro de seguridad del portafolio.

14-12: el Centro de seguridad dice «Cumple los requisitos para la verificación» con el botón «Iniciar verificación», caso de uso «La app requiere acceso a los permisos en Meta for Developers».

1. business.facebook.com → portafolio **Comerciante Digital** → Configuración → **Centro de seguridad** → Iniciar verificación.
2. País: **Colombia**. Nombre legal: **exacto** como el certificado. Dirección, teléfono y web: `https://elcomerciantedigital.com`.
3. Documento: el **certificado de matrícula** (A2). Si pide dirección o teléfono aparte, el **RUT** (A3).
4. Confirmar con el código, por teléfono (A4) o por el dominio (B4).
5. Esperar de unos días a 2 semanas. Si lo rechazan, el motivo casi siempre es que un dato no coincide. Se corrige y se reenvía.

El nombre visible sigue siendo «Comerciante Digital» y la app sigue siendo «ECD Mensajes». Visto el 13-12: la pantalla
de «Conectar con Facebook» solo muestra «ECD Mensajes». **Antes de abrir a clientes, repetir esa prueba.**

## D. Revisión de la app y WhatsApp (después de C)

### D1. Ajustes de la app (developers.facebook.com → ECD Mensajes)
- Ícono de 1024×1024, categoría «Mensajería empresarial» o similar, dominio de la app, política de privacidad
  (`/privacidad`), condiciones (`/terminos`), instrucciones de borrado (B3) y correo de contacto.
- Vincular la app al portafolio verificado (Configuración básica → Verificación).

### D2. Revisión de la app: «acceso avanzado» para Instagram y Messenger de clientes
Permisos (los 7 de la configuración «Mensajes ECD»). Justificaciones en inglés, porque los revisores trabajan en inglés:

| Permiso | Justificación (en inglés, para el formulario) |
|---|---|
| `pages_show_list` | After the seller logs in, we list their Facebook Pages so they can choose which Page to connect to their inbox. |
| `pages_manage_metadata` | We subscribe the selected Page to our webhook so new Messenger and Instagram messages reach the seller's inbox in real time. |
| `pages_messaging` | Sellers read and answer their customers' Messenger conversations from our unified inbox. Messages are only sent when the seller writes a reply. |
| `pages_read_engagement` | Needed to read the Page's basic info (name, picture) and the conversation participants shown in the inbox. |
| `instagram_basic` | We read the connected Instagram professional account's username and picture to label the conversations in the inbox. |
| `instagram_manage_messages` | Sellers read and answer Instagram Direct messages from their customers in the same inbox. Replies are written by the seller. |
| `business_management` | Required by Facebook Login for Business to access the Pages and Instagram accounts that belong to the seller's business portfolio. |

**Videos** (**uno por permiso**, 1080p, en inglés o con subtítulos; con la cuenta **Demo**, nunca con datos reales). Guion base:
1. Iniciar sesión en El Comerciante Digital con la cuenta Demo → Publicaciones → Marketplace → Mensajes.
2. Tocar «Conectar con Facebook» → pantalla de Meta → elegir la página y el Instagram de prueba → Continuar.
3. Volver al sistema: tarjeta «Instagram y Messenger conectados».
4. Desde otro teléfono, escribir a la página por Messenger y a Instagram por Direct → los mensajes aparecen en la bandeja.
5. Responder desde el sistema → la respuesta llega al teléfono.
6. «Desconectar», para mostrar que el vendedor lo controla.
- Pantalla en inglés si es posible, o con subtítulos. Duración: 2 a 4 minutos.
- Para el revisor: usuario y clave de **prueba** de la cuenta Demo, más instrucciones.

### D3. WhatsApp con coexistencia (proveedor de tecnología, «Tech Provider»)
1. Agregar el producto **WhatsApp** a la app y pedir los permisos `whatsapp_business_management` y
   `whatsapp_business_messaging`. Videos: un mensaje que sale del sistema y llega al WhatsApp, y la creación de una
   plantilla (grabada desde «API Setup» o WhatsApp Manager).
2. Pasar la app a **Tech Provider** desde el panel. Desde el 09-10-2026 ya no hay «Access Verification» aparte.
3. **Antes de programar nada:** probar un número +58 en el registro integrado para confirmar que Venezuela admite
   coexistencia.
4. Desarrollo en el sistema (Claude):
   - **Registro integrado** (Embedded Signup v4) con la opción **«WhatsApp Business app» (coexistencia)**: el usuario
     escanea un QR y su número sigue en el teléfono.
   - Webhook de mensajes de WhatsApp en la misma bandeja: «WhatsApp» como otra red, con el número en cada chat.
   - Respuesta solo dentro de las 24 h desde el último mensaje del cliente. Pasadas las 24 h, WhatsApp exige una
     plantilla aprobada, así que se avisa en pantalla.
   - Migración nueva para los números de WhatsApp y su token cifrado.
5. Los 4 números del dueño (3 Business + 1 personal). Antes de conectarlo, el personal se pasa a **WhatsApp Business**
   en el mismo teléfono.
6. Costo: solo mensajes de Meta (1.000 respuestas gratis por número al mes). Sin socio pago.

---

**Decidido 13-12:** textos de B2 aprobados y publicados; el nombre del dueño no se publica.

---

**Fuentes (13-12-2026):**
- Meta:
  - App Review: guía de envío y proceso.
  - Business Verification.
  - Blog del 09-10-2026 «Retiring Access Verification for Tech Provider Apps».
  - Get started for Tech Providers.
  - Coexistencia (onboarding-business-app-users).
  - Política de Messenger.
  - Condiciones de la plataforma (secciones 3.d y 4).
  - Callback de eliminación de datos.
  - Referencia de permisos instagram_manage_messages y pages_messaging.
- Otros:
  - Elma, ask4lead y Reverbico (rechazos de verificación de autónomos).
  - Comunidad Shopify (autónomo sin registro).
  - singhamandeep y woopsocial (rechazos de revisión de la app).
  - jabee.ai (registro integrado v4).
  - Discusión de Chatwoot en GitHub (errores de coexistencia).
  - chakrahq (países de coexistencia, sin lista oficial).

---

## Checklist para que la revisión salga a la primera (14-12)

**Hecho:**
- [x] Negocio verificado (14-12).
- [x] Dominio verificado.
- [x] Política de privacidad con Meta y borrado de datos.
- [x] Términos.
- [x] App «Publicada».
- [x] Configuración básica de la app: correo de contacto info@, URL de borrado `/privacidad#borrar-datos`, dominios
  `app.` y raíz, plataforma «Sitio web» `https://elcomerciantedigital.com/`, categoría «Negocios y páginas».
- [x] El webhook ya recibe mensajes: suscripción `messages`, `message_echoes` y `messaging_postbacks`. Los mensajes
  borrados (`is_deleted`) se ignoran.

**Pendiente:**
1. **Ícono de la app:** lo sube el dueño arrastrando `D:\ComercianteDigital\Logos\telegram.png` en Configuración → Básica.
2. **Vincular la app al negocio verificado:** revisar en la app la sección de verificación, para que figure «Verificado».
3. **✓ 14-12 cuenta del revisor CREADA:** usuario `meta.review` (la clave está en `D:\Documentos Meta\usuario-revisor-meta.txt`, no en el repo), admin solo de la empresa DEMO (id 10, organización 9). Al final la Demo NO lleva Marketplace (se le quitó: Meta prohíbe leer Facebook con programas y el revisor no debe verlo); lleva el módulo nuevo **Chats** (14-12, botón «Chats» del menú) con Instagram y Messenger solamente. El revisor conecta SUS páginas de prueba: no hace falta crear una. Falta que el dueño la pruebe en incógnito. Antes decía: **Cuenta para el revisor:**
   - Usuario de prueba **en nuestro sistema**, dentro de la empresa **Demo**, con el módulo `marketplace_fb` y el permiso
     `ml_cuentas` activos.
   - Sin vencimientos, sin pagos, sin pasos previos que bloqueen.
   - Probado en una ventana de incógnito.
   - Meta usa **sus propias** cuentas de Facebook: no se le dan las nuestras.
4. **Página de Facebook e Instagram de prueba** conectadas en la Demo, para grabar y para que el revisor les escriba.
   Página publicada.
5. **Videos (sin audio, 1080p, ancho de pantalla de 1440 o menos, subtítulos en inglés, cursor grande, una sola toma):**
   - Arrancar sin sesión iniciada → entrar al sistema → «Conectar con Facebook» → pantalla de permisos → elegir página e
     Instagram → volver al sistema.
   - Desde otra cuenta, escribir por Messenger → llega a la bandeja → responder → la respuesta aparece en Messenger.
   - Lo mismo por Instagram Direct.
   - Mostrar «Desconectar».
   - Un archivo por permiso, con el nombre del permiso (por ejemplo `pages_messaging.mp4`), o uno general y recortes.
6. **Texto por permiso:**
   - En inglés, propio de cada permiso, con la forma «cuando el usuario hace clic en X, la app usa este permiso para Y».
   - `business_management`: «se pide como dependencia de pages_messaging, pages_show_list e instagram_manage_messages»
     (Facebook Login for Business para negocios ajenos).
   - Sin lenguaje de marketing.
7. **Instrucciones para el revisor:**
   - Elegir «I use Facebook Login for Business» y dar el usuario y la clave del sistema.
   - 4 a 8 pasos con los nombres exactos de los botones.
   - El @ de Instagram y el nombre de la página a los que tiene que escribir.
8. **Preguntas sobre manejo de datos** («Data Handling Questions»): responderlas en el panel.
9. **No pedir «Human agent» ahora.** Más adelante va en una revisión aparte.
10. **Antes de enviar:**
    - Abrir privacidad, términos y borrado en incógnito.
    - Hacer todo el recorrido como un extraño, solo con las instrucciones escritas.
    - **No cambiar la Demo mientras dura la revisión.**
11. **Plazo:** ~1 semana según Meta. Terceros hablan de hasta 20 días en 2026. Cada rechazo cuesta un ciclo completo.

Fuentes:
- Meta: «Apps for other businesses», revisión de la app de Messenger y grabaciones de pantalla.
- Otros: checklist de xudi3235 en GitHub, dojolabs, bundle.social y la plantilla de revisión de Instagram de Chatwoot.

---

## E. Envío único a revisión (plan A, decidido 14-12)

**Por qué un solo envío:** el dueño prefiere que aprueben todo de una vez. WhatsApp ya está construido y en producción (mig
226), pero **Meta no deja conectar números por el registro integrado hasta aprobar el acceso avanzado** («Comerciante
Digital no puede registrar clientes en este momento», visto 14-12 con el número del dueño). Por eso los 2 videos de
WhatsApp se graban con las herramientas de Meta (API Setup + WhatsApp Manager), que Meta acepta expresamente.

**Inscripción como Tech Provider:** Casos de uso → WhatsApp → «Conviértete en proveedor de tecnología» → *Independent
Tech Provider*. Pasos: (1) verificar el negocio ✓ hecho; (2) revisión de la app = este envío.

**Estado de la app (14-12):** caso de uso WhatsApp agregado, número de prueba **+1 555 190 3581**, webhook verificado
(`messages`, `smb_message_echoes`), configuración del registro integrado `1713488947126213` en el servidor, SDK de
JavaScript permitido en `https://app.elcomerciantedigital.com/`.

### E1. Qué se pide (10 ítems; nada más)

Messenger e Instagram (configuración «Mensajes ECD» `1150586700921763`): los 7 de D2 + la función **Business Asset User
Profile Access** (leemos nombre y apellido de quien escribe a la página, `first_name,last_name`). WhatsApp: 2 permisos.
`public_profile` es automático. **No** pedir: `email`, `human_agent`, `whatsapp_business_manage_events`,
`manage_app_solution`.

### E2. Textos en inglés por ítem (para el formulario; cada uno distinto, sin marketing)

**pages_show_list**
> El Comerciante Digital is a sales management system for small online sellers. In the "Redes" (Social inbox) screen, when
> the seller clicks "Conectar con Facebook" and completes Facebook Login for Business, our app uses pages_show_list to list
> the Facebook Pages the seller manages, so the seller can choose which Page to connect with the "Conectar" button. We only
> store the Page ID and name of the Pages the seller connects.

**pages_manage_metadata**
> When the seller clicks "Conectar" on one of their Pages, our app uses pages_manage_metadata to subscribe that Page to our
> webhook (fields messages, message_echoes, messaging_postbacks). This is how new Messenger and Instagram messages from the
> seller's customers reach the seller's inbox in real time. When the seller clicks "Desconectar", we remove the subscription.

**pages_messaging**
> Sellers use our inbox to answer customer questions about their products. Our app uses pages_messaging to receive the
> Messenger conversations of the connected Page and to send the reply that the seller types and sends with the "Enviar"
> button. Replies are only sent within the 24-hour standard messaging window and always by a human; the app never sends
> messages automatically.

**pages_read_engagement**
> Our app uses pages_read_engagement to read the connected Page's basic information (Page name and the Instagram
> professional account linked to it) so the inbox can show which Page and which Instagram account each conversation
> belongs to.

**instagram_basic**
> When the seller connects a Page, our app uses instagram_basic to read the username of the Instagram professional account
> linked to that Page. We show it in the connection card ("Instagram @username") and as the label of each Instagram
> conversation, so the seller knows which account received the message.

**instagram_manage_messages**
> Our app uses instagram_manage_messages so the seller can read the Instagram Direct messages their customers send to the
> connected Instagram professional account and answer them from the same inbox. The reply is typed by the seller and sent
> with the "Enviar" button, within the 24-hour messaging window.

**business_management**
> business_management is requested as a dependency of pages_show_list, pages_messaging and instagram_manage_messages:
> Facebook Login for Business needs it to access the Pages and Instagram accounts that belong to the seller's business
> portfolio, and the WhatsApp Embedded Signup flow needs it to access the seller's WhatsApp Business Account. We do not
> create or modify business portfolios.

**Business Asset User Profile Access**
> When a customer writes to the seller's Page on Messenger for the first time, our app reads the customer's first and last
> name (fields first_name, last_name) once, to show who wrote in the conversation list of the inbox. We do not use it for
> anything else and we do not share it.

**whatsapp_business_management**
> Our app lets sellers connect their WhatsApp Business number through Embedded Signup (button "Conectar WhatsApp") as a
> Tech Provider. We use whatsapp_business_management to subscribe our app to the seller's WhatsApp Business Account
> webhooks, read the connected phone number's display number and verified name, and list and create the seller's message
> templates (screen "WhatsApp → Plantillas"), which the seller needs to contact a customer after the 24-hour window.

**whatsapp_business_messaging**
> Our app uses whatsapp_business_messaging to receive the WhatsApp messages customers send to the seller's connected
> number and to send the seller's replies from the inbox, within the 24-hour customer service window. Outside the window
> the seller can only send an approved template. Messages are always written and sent by the seller; the app never sends
> messages on its own.

### E3. Videos (sin audio, 1080p, ventana ≤1440 px de ancho, cursor grande, subtítulos en inglés, una sola toma)

Antes de grabar: la Demo conectada a **Syncsora** (que tiene Instagram) y un teléfono con Messenger e Instagram de una
cuenta **que no sea** comerciantedigital.ve ni vital.ve. Grabar 3 tomas largas y sacar de ellas un archivo por ítem, cada
uno con sus subtítulos («Now our app uses `pages_messaging` to…»).

**Toma 1: Conectar (→ pages_show_list, business_management, pages_manage_metadata, instagram_basic, pages_read_engagement)**
1. Sin sesión: abrir https://app.elcomerciantedigital.com → entrar con `meta.review`. Sub: *The seller logs in to El
   Comerciante Digital.*
2. Se abre Redes. Tocar «Conectar con Facebook». Sub: *The seller starts Facebook Login for Business.*
3. Pantallas de Meta: elegir la página **Syncsora** y su Instagram, ver los permisos, Guardar. Sub: *The seller grants
   access to the Page and its Instagram account.*
4. De vuelta: lista de páginas → «Conectar» en Syncsora. Sub: *pages_show_list lists the seller's Pages;
   pages_manage_metadata subscribes the chosen Page to our webhook.*
5. Tarjeta «Messenger e Instagram conectados · Instagram @…». Sub: *instagram_basic / pages_read_engagement show the Page
   and Instagram username.*

**Toma 2: Messenger (→ pages_messaging, Business Asset User Profile Access)**
1. En el teléfono (pantalla espejada o segunda ventana): escribir a Syncsora por Messenger «Hi, do you have this in
   stock?». Sub: *A customer writes to the Page on Messenger.*
2. En Redes aparece el chat con nombre y apellido del cliente. Sub: *The message arrives in the inbox; the customer's name
   comes from Business Asset User Profile Access.*
3. Responder «Yes, we have 3 units. Do you want it?» → Enviar → se ve en Messenger. Sub: *pages_messaging sends the
   seller's reply.*

**Toma 3: Instagram (→ instagram_manage_messages)** — igual que la toma 2 pero por Instagram Direct a @syncsora.
Al final mostrar «Desconectar» (sin confirmarlo).

**Toma 4: WhatsApp mensaje (→ whatsapp_business_messaging)** — App Dashboard → WhatsApp → Configurar y enviar mensajes:
«Enviar desde» +1 555 190 3581, «Enviar a» el celular del dueño (agregado y verificado antes en *Manage recipients*),
plantilla `hello_world` → Send message → mostrar el mensaje llegando al WhatsApp del celular. Sub: *Our app sends a
WhatsApp message with whatsapp_business_messaging and it arrives in the customer's WhatsApp.*

**Toma 5: WhatsApp plantilla (→ whatsapp_business_management)** — WhatsApp Manager → Plantillas → Crear: categoría
Utility, nombre `order_update`, español, cuerpo «Hola {{1}}, tu pedido {{2}} ya salió.» con ejemplos → Enviar → estado.
Sub: *The seller creates a message template with whatsapp_business_management.*

### E4. Instrucciones para el revisor (campo «Reviewer instructions», en inglés)

> 1. Go to https://app.elcomerciantedigital.com/login and sign in with the test user below (it belongs to a demo company
>    with sample data; no payment or setup is needed).
> 2. You land on "Redes" (social inbox). Click "Conectar con Facebook" and log in with your own test Facebook account
>    that manages a test Page (with an Instagram professional account linked, if you want to test Instagram).
> 3. Select your Page and Instagram account and accept the permissions. Back in our app, click "Conectar" next to your Page.
> 4. From another Facebook/Instagram account, send a message to your Page on Messenger or to the Instagram account by
>    Direct. It appears in the "Redes" list within seconds.
> 5. Open the conversation, type a reply and click "Enviar". The reply arrives in Messenger / Instagram.
> 6. "Desconectar" removes the Page. WhatsApp: our Embedded Signup ("Conectar WhatsApp") onboards customers only after
>    advanced access is granted, so the WhatsApp videos were recorded with the API Setup test number and WhatsApp Manager.
>
> Test user: meta.review — Password: (se escribe en el formulario, sale de `D:\Documentos Meta\usuario-revisor-meta.txt`)

### E5. Preguntas de manejo de datos (borrador)
- ¿Procesadores externos con datos de Meta? Sí: hosting (VPS propio) y Cloudflare (red). Nadie más.
- ¿Compartimos datos con terceros? No. ¿Publicidad? No.
- ¿Autoridades / pedidos legales? Política: solo con orden judicial válida; no hubo ninguno.
- Responsable: El Comerciante Digital, Colombia; contacto info@elcomerciantedigital.com.
- Borrado: `/privacidad#borrar-datos`, 30 días.

### E6. Orden
1. Demo → Syncsora (el dueño, en incógnito con `meta.review`).
2. Agregar el celular del dueño como destinatario del número de prueba (código por WhatsApp).
3. Grabar tomas 1-5 (el dueño graba; Claude arma subtítulos y cortes si hace falta).
4. Llamadas a la API ✓ (Messenger/IG ya usados; WhatsApp: el envío de la toma 4 cuenta).
5. Cargar textos E2, videos, instrucciones E4 y E5 → Enviar. Plazo ~24 h a 1 semana.
6. Aprobado → el dueño conecta su WhatsApp Business (316…) en Redes con «Conectar WhatsApp».
