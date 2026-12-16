# APIs de ZOOM y TEALCA — Fase 0 (16-12-2026)

**País:** [VE]. Colombia no usa ZOOM ni TEALCA: no cambia nada.
**Estado:** solo investigación. No se tocó código ni la base.

## ZOOM

Documentación: https://zoom.red/api-documentacion-zoom-envios/. Lista completa en la colección de Postman
(`documenter.gw.postman.com/api/collections/6789630/S1Zz6V2v`).

### Públicos (sin clave) — PROBADOS el 16-12

- **Producción:** `https://api.zoom.red/canguroazul/<servicio>` (la doc solo publica el sandbox; la ruta
  `baaszoom/public/...` NO existe en producción).
- **Pruebas:** `https://sandbox.zoom.red/baaszoom/public/canguroazul/<servicio>`.
- Respuesta JSON: `{codrespuesta: "COD_000", mensaje, entidadRespuesta}`. Los errores son `CODE_000`…`CODE_007`.

| Servicio | Para qué | Resultado de la prueba |
|---|---|---|
| `getZoomTrackWs?codigo=<guía>&tipo_busqueda=1&web=1` | Rastreo completo de una guía: origen, destino, oficina de destino y eventos | ✅ responde con una guía de ejemplo (2016) |
| `getInfoTracking?tipo_busqueda=1\|2&codigo=…&codigo_cliente=…` | Eventos por guía (1) o por referencia (2), con receptor y sello | ✅ necesita el código de cliente del remitente |
| `getLastTracking` | Último estado | ❌ no devolvió nada con el ejemplo |
| `getEstatus` | Catálogo de estados (siglas, nombre, color) | ✅ |
| `getCiudades` / `getCiudadesOfi` / `getEstados` / `getMunicipios` / `getParroquias` | Geografía | ✅ 38 ciudades con oficina operativa |
| `wsgeneric.zoom.red/getCiudadesWs?tipoEntrega=2` | Ciudades con entrega | ✅ 130 ciudades |
| `getOficinas?codciudad=&codservicio=1` / `getOficinasGE` / `getSucursales` / `getOficinaEstadoWs` | Oficinas | ✅ |
| `CalcularTarifa` / `ConsultaPreciosWs` | Precio del envío en Bs (flete, comisión, franqueo, IVA, total, tasa) | ✅ responde, pero devuelve `tasa: 939,76` igual que el sandbox: **hay que compararlo con la web de ZOOM antes de confiar** |
| `getTipoTarifa` (COD / Nacional / Internacional), `getModalidadTarifa` (oficina / puerta a puerta), `zonasNoServidasWs` | Catálogos | ✅ |

**Probado con guías reales de MercadoEnvíos (16-12, 4 guías del día de PIKEKE y SOLUCION-MC): FUNCIONA.**
`getZoomTrackWs` devuelve para cada guía:
- `referencia` = **número de venta de ML** (2000…) → se cruza solo con la venta, sin tipear nada.
- `codestatus` + `descripcion_estatus` (p. ej. 527 «EN TRANSITO A SU DESTINO»; catálogo en `getEstatus`, con color).
- Oficina de origen, ciudad y **oficina de destino** (donde retira el comprador), `fecha`, `peso`, `nombreservicio`.
- **Historial completo** en `entidadRespuesta.tracking` (corrección 16-12: antes miré solo `infoZoom`): cada
  evento con `estatus.nombreweb`, `fechahorareal`, `codoficinaori`, `receptor`. Es lo mismo que muestra la web de
  ZOOM («Ingresado por el portal MiZoom» → «Envío procesado en origen» → «En tránsito a su destino»). No hace falta
  guardar historial propio.
- Link público con la guía ya cargada: `https://zoom.red/tracking-de-envios-personas/?nro-guia=<guía>` (con
  guion; con `nro_guia` no funciona). La página carga el resultado por JavaScript.
- Buscar por número de venta (`tipo_busqueda=2`) no devolvió nada: se busca por guía.

### Privados (con inscripción en Ventas ZOOM + certificación)

`crearToken`, `createShipment`, `etiquetaTermica`, `crearRecolectaWs`, `serviciosClientes`, `informeCliente`
(hosts `miws-qa.zoom.red` y `test-wsgeneric.zoom.red`). Sirven para crear guías propias (fase 4). No hay webhooks.

## TEALCA

Documentación: https://connect.tealca.com/api/docs. Especificación OpenAPI 3.0.3 completa en
`https://connect.tealca.com/api/schema` (v1.8.1, 10-12-2026). Rutas bajo `/api/v1/`.

- **Todo pide token** (JWT, dura 24 h), salvo `healthcheck`. El token sale de `POST /api/v1/auth/get-token` con
  Basic `client_id:client_secret`, **entregados por TEALCA**. Hay flujo de credenciales de cliente (servidor a
  servidor), usuario-contraseña y código de autorización (tipo OAuth, para conectar la cuenta de cada cliente).
- **Lo que nos interesa:**
  - `GET /tracking/shipment/{lista}`: rastreo de varias guías juntas. Acepta **número de guía, ID del socio o
    número de pre-guía**. Si acepta la pre-guía de la etiqueta de MercadoEnvíos, la guía final llega sola y se
    elimina el tipeo manual de `GuiasTealca`.
  - `GET /customer/{V-123456}/shipments`: guías donde esa cédula/RIF es **remitente o destinatario** (91 días,
    hasta 1.500 por página). Podría listar todas las guías del vendedor, incluso las que creó Mercado Libre.
  - **Avisos automáticos de rastreo** a una URL configurada en la cuenta de facturación (+ `POST /tracking/example`
    para probar). Es lo único parecido a un webhook de las dos agencias.
  - `GET /pod/{guía}` (prueba de entrega), `GET /shipment/{guía}`, `GET /preshipment/{pre-guía}`.
  - Oficinas (`/store`, `/store/coverage` por coordenadas), ubicaciones (`/location`), cotizar
    (`POST /shipment/price-calculation`, a veces pide `account_code`), tasa Bs/USD (`/exchange-rate`).
  - Crear guías / pre-guías (hasta 20 por llamada, con cobro a destino), etiquetas, cancelar, manifiestos,
    incidencias (reclamos), almacén. Esto depende de un convenio (cuenta de facturación).
- Sin token responde `security.AccessToken.7` (probado 16-12 con una guía real). La web pública
  (tealca.com/rastrear-envio) rastrea por un plugin de WordPress propio: es su página, no la API, y no conviene
  depender de ella.
- **Duda que solo TEALCA responde:** si con una cuenta nuestra (o la del vendedor) se pueden rastrear las guías y
  pre-guías que genera MercadoEnvíos con su propio convenio.

## Fases propuestas (sin aprobar)

1. **Rastreo ZOOM** (público, todas las empresas VE con Despachos): estado de cada guía en Despachos/Mensajes,
   aviso de paquetes trabados, «entregado» como disparador del recordatorio de calificación.
2. **TEALCA sin tipear la guía final** (necesita credenciales de TEALCA).
3. **Precios y oficinas de ZOOM** para la IA de Preguntas/Mensajes y un cotizador en Mensajes.
4. **Crear guías propias** ZOOM/TEALCA para «Otra agencia» / cobro a destino (convenio + certificación).

## Consulta para TEALCA (borrador, la envía el dueño)

Contacto de la API según la propia especificación: **Soporte de API, soportetecnico@tealca.com**. Pedir que nos
registren como **aplicación** (client_id + client_secret + redirect_uri `https://app.elcomerciantedigital.com/...`)
para el flujo de código de autorización: así cada vendedor conecta SU cuenta TEALCA con un clic, como con ML.

> Buenos días. Somos El Comerciante Digital, un sistema de gestión para vendedores de Mercado Libre en Venezuela.
> Muchos de nuestros clientes despachan por TEALCA con las guías que genera MercadoEnvíos. Vimos la documentación
> de TEALCA Connect (v1.8.1) y queremos integrarla. Preguntas:
> 1. ¿Cómo solicitamos un `client_id` y `client_secret` (flujo de credenciales de cliente) y hay ambiente de pruebas?
> 2. Con esas credenciales, ¿podemos consultar `GET /tracking/shipment/{...}` con las pre-guías y guías generadas
>    por MercadoEnvíos (convenio de Mercado Libre), o solo las de nuestra propia cuenta?
> 3. ¿`GET /customer/{identificación}/shipments` devuelve las guías donde nuestro cliente (vendedor) es el
>    remitente aunque las haya creado MercadoEnvíos?
> 4. ¿Cómo se configura la URL de avisos de rastreo de la cuenta de facturación?
> 5. ¿Tiene algún costo o requisito de contrato?
> Gracias.
