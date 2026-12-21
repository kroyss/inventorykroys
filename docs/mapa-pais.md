# Mapa por país: ¿a quién afecta un cambio?

> Regla 12 de `TRASPASO.md`. Antes de cada commit se miran los archivos tocados contra este mapa para poner **[VE]**, **[CO]** o **[Ambos]**.
> Si un cambio cae en la **canasta 3**, se anota abajo en **Pendientes para Colombia**.
> Venezuela es el país líder: las mejoras se construyen allá; Colombia hereda el núcleo sola y solo se trabaja lo que es distinto.
> Solo documento: el sistema no lo lee.

---

## Canasta 1 — Núcleo: llega solo a los dos países → [Ambos]

Mismo comportamiento en VE y CO. Cambiarlo = cambia en las dos empresas (y en los clientes).

| Área | Dónde vive |
|---|---|
| Productos, Inventario, Compras, Importaciones | `app/(main)/(inventario)/{productos,inventario,compras}`, `app/api/{products,inventory,purchases,imports,suppliers}` |
| Ventas (flujo, estados, Nueva venta) | `app/(main)/(inventario)/ventas`, `app/api/sales`, `components/ventas` |
| Reportes, Inicio, Métricas | `reportes`, `dashboard`, `app/api/{reports,dashboard}` |
| Cuentas ML y conexión (OAuth, tokens, cola) | `lib/ml.ts`, `app/api/ml`, `cuentas-ml`, `lib/colaML.ts` |
| Bandeja de Preguntas y Mensajes (sin la IA) | `preguntas`, `mensajes`, `lib/preguntas*.ts`, `lib/mensajesML.ts`, `lib/mensajesRapidos.ts` |
| Calificaciones, Reputación, Por confirmar | `lib/calificaciones*.ts`, `lib/porConfirmar.ts`, `lib/reputacionML.ts` |
| Stock, Publicaciones, Vincular con ML, Kits | `alertas-stock`, `publicaciones`, `vincular-ml`, `lib/stockConML.ts`, `lib/publicacionesML.ts` |
| Lógica de la IA (verificador, frenos, créditos, Modo Seguro, correcciones, pruebas) | `lib/ia*.ts`, `lib/verificadorIA.ts`, `lib/miIA*.ts`, `lib/mensajesIA*.ts` (la lógica, no los textos) |
| Usuarios, permisos, módulos, sesión, Telegram, Ayuda | `lib/{permisos,modulos,session,auth,db}.ts`, `usuarios`, `lib/avisosTelegram.ts` (salvo avisos VE) |
| Plataforma, Mi plan, cobros, Novedades | `plataforma`, `mi-plan`, `lib/cobros.ts` (hoy pensados para VE: ver canasta 3) |

> **Ojo:** «llega solo» quiere decir que en CO aparece apenas el módulo esté prendido. Hoy CO no tiene IA, Preguntas ni Stock: lo de esas áreas le llega el día que se prendan.

---

## Canasta 2 — Venezuela por naturaleza: nunca llega a CO → [VE]

Bloqueado por país en el código (`country !== 'VE'`) o sin sentido en Colombia. Cambiarlo no afecta a CO.

| Área | Dónde vive | Por qué es solo VE |
|---|---|---|
| Pagos ME (vigilante, cuadre, comprobador de banco) | `pagos-me`, `lib/pagosME*.ts`, `lib/conciliacionBanco.ts`, `lib/cuadrePagosME.ts` | En CO cobra ML |
| Despachos, Reportador, Retiros, Otra agencia | `despachos`, `reportador`, `lib/despachos*.ts`, `lib/reportador*.ts`, `lib/retiros.ts`, `lib/otraAgencia.ts` | Guías ZOOM/TEALCA del portal ME VE |
| Tasa BCV / paralelo, exceso, descuento ML global | `lib/{rateUtils,binanceP2P,tasaDia,ratesRefresh}.ts`, `app/api/rates/*` (no `co/`) | Moneda venezolana |
| Precios VE, MercadoEnvíos por peso, Márgenes < $5 | `lib/{pricingVE,mlShipping,mlShippingDb,tablasEnvioGlobal}.ts`, `productos/{mercadoenvios,margenes}` | Reglas de ML Venezuela |
| Promociones por envío gratis, Precio vs sistema, Crear pack | `lib/promociones*.ts`, `publicaciones/precios`, `app/api/publicaciones/pack` | Exceso y envío VE |
| Facturas (formato fiscal VE) | `facturas`, `lib/invoices*.ts`, `app/factura` | En CO es DIAN |
| Recordatorios de pago, Bonos | `lib/recordatoriosPago.ts`, `lib/bonus.ts` | Pago por fuera / decisión vieja |

---

## Canasta 3 — Lógica común con texto o regla venezolana → [Ambos] con cuidado

La lógica sirve para los dos, pero algo adentro **asume Venezuela**. Hoy CO no lo usa; el día que lo prenda hay que adaptarlo. **Todo cambio aquí se anota en Pendientes.**

| Área | Qué asume Venezuela | Dónde |
|---|---|---|
| Textos de la IA (Preguntas) | «Español de Venezuela», «no hay carrito», ZOOM/TEALCA, Bs | `lib/preguntas.ts` (prompt), `lib/preguntasTexto.ts` |
| Textos de la IA (Mensajes) | «Cómo va una venta en ML Venezuela», pago móvil, embalaje, retiro | `lib/mensajesIA.ts` |
| Cuestionario Mi IA | Datos para pagar, cuentas, pago móvil, transportistas VE | `lib/miIA.ts`, `lib/miIAEsquema.ts`, `lib/miIAPoliticas.ts` |
| Mensaje al comprar, respuestas rápidas | Texto por defecto «cómo pagar y coordinar el envío»; variables `{precio_bs}`, `{tasa_bcv}` | `lib/mensajeAlComprar.ts`, `lib/variablesTexto.ts` |
| Calificaciones «no concretada» | En VE: sin venta ni pago a los N días = no concretada | `lib/calificacionesML.ts`, `lib/noConcretada.ts` (CO ya ajustado: `PAGO_ML`) |
| Registro, Precios, Mi plan, cobros | Pago Móvil BCV / Binance, USD, oferta VE | `app/registro`, `app/precios`, `lib/cobros.ts` |
| Novedades, Central de aprendizaje, manual | Escritos para VE (ZOOM, Pagos ME…) | `novedades`, `aprendizaje`, `docs/ayuda/sistema.md` |
| Fotos IA, compatibilidad | Ejemplos y marcas del mercado VE | `lib/fotosIA.ts`, `lib/iaCompatibilidad.ts` |

---

## Canasta CO — Solo Colombia → [CO]

| Área | Dónde |
|---|---|
| TRM, Ajustes CO, simulador | `app/api/rates/co/*`, `components/tasas/TasasCoClient*`, `lib/coPricing.ts`, `lib/localCost.ts` |
| Venta pagada en ML (`PAGO_ML`) | `lib/calificacionesML.ts`, `lib/porConfirmar.ts` |
| Despachos ML (Flex / drop-off, módulo `despachos_ml`, mig. 231) | `app/(main)/despachos-ml`, `app/api/despachos-ml/*`, `lib/despachosML*.ts`, `components/despachos/DespachosML.tsx`, `services/etiquetas/flex_co.py` (`/armar-ml`) |
| Flex detectado al registrar venta | `app/api/sales/ml-orden` (`envio`), `components/ventas/VentasForm.tsx` |
| A futuro: ventas automáticas desde ML, ganancia real por orden | por construir (fases 2 y 3 de la propuesta) |

**Cómo se separa un país en el código:** `session.user.country` (`'VE' | 'CO'`) o `ml_conexiones.site_id` (`'MLV' | 'MCO'`). **Nunca** por el estado de la orden: en MLV también hay órdenes `paid`.

---

## Pendientes para Colombia

Lo que un cambio de Venezuela dejó escrito «a la venezolana» y habrá que revisar cuando Colombia prenda ese módulo. Lo más nuevo arriba. Se tacha cuando se resuelve.

| Fecha | Área | Qué revisar en CO | Cuándo |
|---|---|---|---|
| 02-12 | IA Preguntas | Prompt: «español de Venezuela», «no hay carrito» (en CO sí hay), ZOOM/TEALCA, Bs | Al prender `ia_automatica` en CO |
| 02-12 | IA Mensajes | «Cómo va una venta en ML Venezuela» (pago por fuera, formulario ME); en CO cobra ML y envía Mercado Envíos | Al prender `mensajes_ia` en CO |
| 02-12 | Mi IA | Preguntas de datos para pagar / pago móvil / transportistas: en CO no aplican; faltan Full/Flex | Al prender `mi_ia` en CO |
| 02-12 | Mi IA (commits 1266697, 3378487) | Correcciones de mi equipo y guardado del cuestionario: lógica común, sin texto VE → llega sola, nada que adaptar | — |
| 02-12 | Mensaje al comprar | Texto por defecto habla de «cómo pagar»: en CO el pago ya lo hizo en ML | Si se prende en CO |
| 02-12 | Mensajes / Calificaciones | Confirmar con una venta real qué deja ML en MCO (mensajería con Mercado Envíos, calificar) | Al conectar KROYS/VAPERK |
| 02-12 | Registro / Precios / Mi plan | Todo en USD con Pago Móvil y Binance | Antes del primer cliente de CO |
