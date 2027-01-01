# Manual del Sistema · El Comerciante Digital

<!-- INTERNO (se quita antes de mandarlo a la IA, lib/ayuda.ts):
**Para qué es este archivo.** Es la explicación completa del Sistema (app.elcomerciantedigital.com) para los
clientes y su equipo. Es la ÚNICA fuente del asistente de ayuda: lo que no esté aquí, el asistente no lo sabe
y manda a Soporte. **Regla:** cada cambio que el usuario vea (pantalla, botón, texto, flujo, módulo, permiso) se
actualiza aquí en el mismo commit. El Radar tiene su propio manual (radar.elcomerciantedigital.com/ayuda).

Cada sección trae una línea *«Cómo lo pregunta la gente»* con las palabras que usan los clientes, para que el
asistente encuentre la sección aunque no usen el nombre del menú. El asistente recibe además la pantalla donde está
el usuario y le da prioridad a esa sección.

Última revisión: 30-10-2026.
-->

---

## 1. Qué es el Sistema

El Comerciante Digital es un sistema para vendedores de **MercadoLibre** (sobre todo Venezuela) que atiende desde
un solo lugar lo que pasa en todas tus cuentas de ML: preguntas, mensajes, despachos, guías, calificaciones,
stock y pagos de MercadoEnvíos. Opcionalmente lleva también tu **inventario** (productos, ventas, compras,
reportes).

Está organizado en **espacios**, cada uno con su propio menú:

| Espacio | Qué tiene | Quién lo ve |
|---|---|---|
| **Automatizaciones** | Preguntas, Mensajes, Stock, Pagos ME, Despachos, Calificaciones, Reportador, Cuentas de ML, Mis avisos | Todas las empresas |
| **Inventario** | Inicio, Ventas, Inventario, Compras, Productos, Publicaciones, Reportes, Ajustes | Solo si la empresa tiene el módulo Inventario (Inventario Completo) |
| **Inventario Básico** | El mismo espacio Inventario, recortado: Inicio, Publicaciones (con Promociones, Catálogo PDF y Presupuestos) y Reportes, todo llenado solo desde MercadoLibre | Viene con Automatizaciones (desde 03-12-2026) |
| **Radar de Oportunidades** | Otra aplicación (radar.elcomerciantedigital.com) para buscar productos que conviene vender | Solo si la empresa tiene el módulo Radar |

Lo que no es de ningún espacio (Usuarios, Aprendizaje, Novedades) está en todos.

**Cambiar de espacio** (21-11-2026; 05-12 explicado con los íconos): arriba a la izquierda hay hasta **3 íconos**, y
cada uno es un lugar: el **cubo** = **Inventario** (ventas, publicaciones, reportes), el **robot** = **Automatiza**
(preguntas, mensajes, stock, despachos…) y el **radar** (círculos) = **Radar de Oportunidades** (lo que más se vende en
MercadoLibre; se abre en otra pestaña, ya con tu sesión, si tienes el Radar por prueba o plan). Tocas uno y cambias; el
que muestra su nombre es donde estás (en el celular, solo los íconos: el marcado es donde estás). **Punto rojo** en
Automatiza = algo urgente (preguntas, mensajes o calificaciones negativas; al pasar el mouse dice qué: «Automatiza: 2
preguntas, 1 mensaje»); lo que puede esperar (guías, despachos, por calificar) tiene su número adentro. **Punto verde**
en Inventario o Radar = es nuevo para ti (se quita al primer clic). El Radar se abre solo desde su ícono (desde el 05-12-2026
ya no está en el menú de tu cuenta).

**Inicio de Automatizaciones** (el primer botón del menú de Automatizaciones):
- **Primeros pasos** (20-11-2026; arriba, solo para quien conecta las cuentas de ML): una lista corta que se marca sola.
  Lo único **necesario** es **Conectar tu cuenta de MercadoLibre** (sin eso no se traen preguntas, mensajes ni ventas);
  lo demás es **opcional** (se puede trabajar a mano solo con la cuenta conectada): **Completar Mi IA** (dice cuántos
  temas faltan), **Prender las respuestas automáticas** (Modo Seguro o Total) y **Recibir avisos por Telegram**. Se ve
  **un paso a la vez** («Paso 2 de 4», empieza en el primero pendiente): las flechas **‹ ›** (o los puntos de la barra)
  pasan al anterior o al siguiente, así se salta un opcional. Cada paso tiene su botón y un librito 📖 que abre su
  parte del manual. **Comprendo, ocultar** la quita para toda la
  empresa y no vuelve a salir (sin ML conectado no se puede ocultar). Con todo hecho, se va sola.
- **Pendiente ahora**: lo que espera hoy (preguntas sin responder, mensajes sin leer, etc.) y abajo todas las
  herramientas agrupadas. En la tarjeta **Preguntas** sale una línea chica con **cómo te fue en 7 días**:
  cuántas respondiste, el tiempo **típico** de respuesta (la mitad se respondió en menos de eso; «< 1 min» si fue casi al
  instante; ↓ verde si fue más rápido que la semana anterior, ↑ ámbar si más lento) y qué % respondió la IA sola. Si no hubo preguntas, no sale. En **Mensajes**, la misma línea
  (05-12-2026): cuántos mensajes de compradores respondiste en 7 días y el tiempo **típico**, sin el % de IA.

**Avisos de tu cuenta** (desde el 22-12-2026). Salen según lo importantes que sean:

- **Urgente: una sola línea roja, arriba de todas las pantallas.** Solo si algo ya se detuvo o se detiene si no haces nada
  hoy: una cuenta de MercadoLibre **desconectada**, tu prueba o tu plan **vence hoy o mañana** (o desde el viernes, si vence
  domingo o lunes), o te quedaste **sin créditos de IA** teniendo la IA respondiendo sola. Trae el botón para resolverlo
  (**Reconectar**, **Pagar mi plan**, **Recargar**). No se cierra a mano: se quita sola al resolverlo. Si hay más de uno, sale
  el más importante y **«y 1 más»** abre la campana. Si no lo puedes resolver tú, dice **Avísale al administrador**.
- **Por vencer: una tarjeta en el Inicio**, desde **3 días hábiles** antes (lunes a viernes, así el fin de semana no te toma por
  sorpresa): tu prueba, tu plan, tu Radar PRO o la prueba de Inventario; también si te quedan pocos créditos de IA (10 %) o
  falta conectar MercadoLibre. La **×** la cierra **por hoy**, en todos tus equipos.
- **Todo lo demás, solo en la campana** (arriba a la derecha; en el celular, **Más → Avisos y novedades**): días que quedan de
  prueba, créditos del plan que vencen sin usar, pago recibido y ofertas.

La **campana** (antes el megáfono de Novedades) muestra **Tu cuenta**, las **Novedades** y **¿Dudas?** (chat o Telegram). Punto
**rojo** = hay algo por resolver (se quita al resolverlo); punto **verde** = una novedad que no has visto (se quita al abrirla).

**Nada se publica solo sin que lo decidas:** el sistema propone (respuestas, calificaciones, mensajes) y tú
revisas, salvo en lo que tú mismo prendas como automático (respuestas automáticas, calificación automática,
mensaje al comprador nuevo, recordatorios de pago).

### Módulos

Cada empresa tiene prendidos unos **módulos**. Un módulo apagado no aparece en el menú. Si alguien de tu equipo
no ve una sección, puede ser porque (a) la empresa no tiene ese módulo, o (b) su usuario no tiene el permiso
(ver [Usuarios y permisos](#14-usuarios-y-permisos)). Los módulos los prende El Comerciante Digital según tu plan:
escríbenos a Soporte.

Algunas secciones son **solo de Venezuela** (Pagos ME, Despachos, Reportador): trabajan con ZOOM y TEALCA y con
el portal de MercadoEnvíos de Venezuela.

---


## 1b. Actualizar (botón de arriba, junto a la campana)

Casi todo se actualiza solo (ventas y preguntas cada minuto, publicaciones y stock cada hora, tasa 3 veces al día).
Para traer algo **ya**, toca **↻ Actualizar** arriba, junto a la campana (también en el teléfono). El puntito dice cómo
está: **verde** todo al día, **amarillo** algo viejo. Abre un panel con cada cosa y cuándo se actualizó:

- Las líneas: **Ventas** · **Preguntas y mensajes** · **Publicaciones y stock** (Mis publicaciones, Stock, Stock vs
  inventario, Importar) · **Promociones** · **Pagos, guías y pesos** (lo trae el programa de Pagos ME en tu PC, 1 a 3 min).
- **Actualizar todo** trae solo lo que no está al día (Promociones, que es lo más pesado, entra si tiene más de 6 h).
- Cada línea tiene su **↻** para traer solo eso (por ejemplo solo Pagos antes de despachar). Sirve también si acabas
  de cambiar algo en MercadoLibre: relee si pasaron **2 minutos** desde la última vez (Pagos ME, 10). Si estaba
  recién actualizado, la línea lo dice («Ya estaba al día») en vez de «listo».
- **Publicaciones y stock** y **Promociones** se actualizan **en segundo plano** y muestran el avance **cuenta por
  cuenta** (✓ la que terminó, ! la que falló con su motivo). No importa cuánto tarde: no se corta. Si otra persona ya
  la está actualizando, ves ese mismo avance en vez de arrancar otra. Si el sistema se reinicia en medio, la línea
  dice «Se cortó antes de terminar» y la vuelves a tocar.
- Se ve solo lo que tu cuenta tiene encendido y tus permisos dejan ver. Si el programa de Pagos ME no está abierto,
  la línea lo dice («abre el programa de Pagos ME») y lo demás se actualiza igual.
- Puedes cerrar el panel y seguir: las pantallas se ponen al día solas al terminar.
- Reemplaza a «Actualizar desde ML», «Revisar ahora», «Actualizar ahora», «Actualizar ventas», «⬇ Traer pesos de ML»
  y «Traer ME y ML». **Traer pagos y guías** sigue en Pagos ME, Por confirmar y Calificaciones (es la misma traída).

## 2. Entrar, cuenta y prueba gratis

*Cómo lo pregunta la gente:* clave, contraseña, no puedo entrar, login, registrarme, crear cuenta, prueba gratis, días de prueba, vencida.

- **Dirección:** app.elcomerciantedigital.com. Se entra con **usuario o correo** y contraseña (desde el 19-11-2026 el correo también sirve; si dos cuentas tuvieran el mismo correo, entra con tu usuario).
- **Una cuenta por persona.** Si una persona trabaja en varias empresas, usa el mismo usuario y elige la empresa
  en el selector de arriba (navbar).
- **Olvidé mi contraseña:** en la pantalla de entrar toca **«¿Olvidaste tu contraseña?»**, escribe tu usuario o
  tu correo y te llega un **código de 6 números** al correo de tu cuenta y a tu Telegram (si lo vinculaste en Mis
  avisos). Escribe el código y tu clave nueva (mínimo 8 caracteres). El código vale 15 minutos y tiene 5 intentos;
  al cambiarla se cierran tus sesiones abiertas en otros equipos. La pantalla te dice a dónde lo mandó (correo y
  Telegram a medio tapar, p. ej. con•••@gmail.com y @con•••; si escribiste el correo, se ve completo). Si no te llega el correo, mira en spam o promociones.
  Si tu cuenta no tiene correo ni Telegram, la pantalla te lo dice: si eres empleado, el administrador de tu empresa
  te pone una nueva en **Mi cuenta → Mi equipo → Cambiar contraseña**; si eres el administrador, escríbenos a Soporte por Telegram.
- **Crear cuenta:** app.elcomerciantedigital.com/registro (tu negocio, tu nombre, **WhatsApp o Telegram** lado a lado
  —uno de los dos, o ambos—, correo y contraseña; en el celular el botón se ve sin bajar, 09-12-2026). El **usuario se arma solo** desde tu correo (marcos.c@… → marcos.c; si ya existe,
  marcos.c2) y te lo muestra al crear la cuenta; entras con ese usuario **o con tu correo**. Lo ves en **Mi cuenta**.
  La página lista lo que trae la prueba (la IA responde sola tus preguntas, Mensajes, Pagos MercadoEnvíos, Despachos,
  Stock, Radar, Inventario Básico y los créditos de IA para probar; desde el 09-12-2026 también en el celular, en
  **Ver todo lo que incluye**, debajo del botón) y el **Inventario Completo** como paso opcional. Si falta un dato o
  está mal escrito (correo, contraseña de menos de 8, ningún contacto), el aviso sale en rojo debajo de ese campo. Abajo del formulario están los
  **Términos** y la **Política de privacidad** (app.elcomerciantedigital.com/terminos y /privacidad): la prueba es sin
  tarjeta y sin cobros automáticos. La privacidad explica también qué se guarda de Instagram, Messenger y WhatsApp y cómo pedir el
  borrado de datos (correo info@elcomerciantedigital.com o Telegram, en 30 días; sección «Cuánto tiempo los guardamos y
  cómo borrarlos», /privacidad#borrar-datos). El pie de las páginas públicas trae el correo de contacto.
- **Prueba gratis de 15 días:** incluye Automatizaciones, Pagos ME y el Inventario Básico (sin el Inventario Completo). Los días **corren desde que te
  registras**: conecta tu cuenta de MercadoLibre cuanto antes para aprovecharlos. Cada cuenta de MercadoLibre puede usar
  una sola prueba. Al terminar la prueba, para seguir se elige el plan y se paga en **Mi plan** (ver
  [Planes](#3-planes-y-créditos-de-ia)). Si eliges un plan con menos herramientas que el que tienes (la prueba es
  Automatizaciones), Mi plan muestra en ámbar **«Con <plan> dejas de tener:»**, la lista, cuánto menos pagas al mes y
  **Seguir con <tu plan>** para volver con un clic; tus datos se conservan y vuelve todo si después pasas a un plan
  mayor. Si eliges uno mayor, en verde **«Con <plan> ganas:»** y cuánto más al mes (con tu escalón, ciclo y descuento).
  Con tu plan elegido, abajo sale la invitación al plan siguiente (**¿Pasas a…?**, con lo que suma y **Ver <plan>**);
  los planes «Próximamente» no se ofrecen. **Mejorar mi plan** también muestra lo que ganas.
- **Prueba de Inventario 15 días** (Modo Completo): se activa desde **Inventario → Modo Completo ✦** (solo el
  administrador, una sola vez, siempre 15 días; las pruebas de antes del 05-12-2026 no cuentan: quien la tuvo puede volver a activarla). Desde el 05-12-2026 ya **no se ofrece en los avisos de arriba** (antes
  salían «Prueba Inventario 15 días gratis» y «📦 Activa Prueba Inventario Gratis»): todas las cuentas con Automatizaciones
  tienen el Inventario Básico y desde ahí la activan si quieren. Mientras corre, los días que quedan se ven en la
  campana (y en Mi plan); **3 días hábiles antes** sale una tarjeta en el Inicio con el monto para pasar a Completo, y llega una línea en
  tu resumen diario de Telegram. **Para seguir:** Mi plan → **Mejorar mi plan** → Completo: pagas la diferencia entre tu
  plan y Completo **solo por los días que le quedan a tu plan, contados desde que termina la prueba** (pagar antes no te
  quita días gratis), con tu descuento (Fundador −20 % mensual o −30 % trimestral; los demás, trimestral −10 %). En tu
  próxima renovación pagas Completo. **Si no sigues**, al día siguiente del fin se apaga solo y vuelves al Inventario
  Básico; tus datos (productos, movimientos) se guardan 60 días: si pasas a Completo en ese tiempo, vuelve todo. **Si tu
  plan vence durante la prueba** y no lo renuevas, se pausa toda la cuenta como siempre (datos guardados); si lo
  renuevas, la prueba sigue hasta su fecha, o renuévalo directamente en Completo para quedarte con Inventario. **En tu
  prueba gratis de la cuenta**, la de Inventario va gratis hasta el mismo día que vence tu prueba. Al pagar, **Mi plan
  te propone el plan según lo que usaste**: si usaste el Inventario Completo (productos cargados y, además, una venta registrada o
  movimientos de stock en 3 días distintos), **Completo**, con **Ver Automatizaciones** si quieres pagar menos; si no lo usaste,
  **Automatizaciones** (trae el Inventario Básico), con una nota que dice cuánto más cuesta seguir con el Completo y el botón
  **Elegir Completo**. Siempre puedes escoger otro en **Cambiar plan**. Si pagas un plan sin Inventario Completo, este se
  apaga al terminar tu prueba y tus datos se guardan 60 días.
- **Cuenta solo del Radar:** si te registraste desde radar.elcomerciantedigital.com, tu cuenta entra solo al
  Radar; si intentas entrar al Sistema te lo indica. Para usar el Sistema, escríbenos.
- **Radar mensual (solo Radar):** el registro del Radar está siempre abierto. Desde el 18-11-2026 el registro invita a **probarlo
  gratis** («¡Pruébalo gratis!», también en la página de inicio y en los precios del Radar). Después se paga el mes:
  **$20 al mes** (hasta el 28 de febrero de 2027, **$16**, −20%), y ese mes tienes el **Radar PRO todos los días**. Mientras no
  pagas, al entrar al Radar ves 5 productos de ejemplo y el botón **Pagar y activar**, que te lleva a **Mi plan**
  (app.elcomerciantedigital.com/renovar) con tu mismo usuario y contraseña; pagas por Pago Móvil y, cuando
  lo confirmamos, se abre el Radar completo. Al vencer el mes vuelve la pantalla de pago; si pagas antes, el mes nuevo
  se suma a continuación. Solo hay pago mensual. Desde 5 días antes del vencimiento, el Radar avisa arriba «Tu mes de
  Radar vence en N días».
- **Prueba del Radar (cuentas nuevas desde el 18-11-2026):** quien se registra en /registro (prueba de 15 días) o en el
  Radar tiene, al entrar al Radar por primera vez, **10 búsquedas en 7 días** con la vista bloqueada: solo ve productos al
  gastar una búsqueda, solo la primera página, sin lo nuevo del mes, sellos, filtros Pro ni Competencia. Al terminar queda
  en solo lectura con su cabina y el botón para activar el Radar. Una prueba por persona (mismo equipo y conexión en 30 días
  = sin prueba). El dueño la sigue en **Plataforma → Ofertas → Prueba Radar** (búsquedas usadas, si sigue,
  terminó o pagó, contacto) y con el **ojo** ve su Radar tal como lo ven, en solo lectura (no gasta sus búsquedas).

---

## 3. Planes y créditos de IA

*Cómo lo pregunta la gente:* precio, cuánto cuesta, plan, pagar, mensualidad, cómo pago, pago móvil, binance, renovar, mi pago no aparece, créditos, se me acabaron los créditos, recargar, IA.

Los precios están en app.elcomerciantedigital.com/precios. Hay tres planes, y el precio depende de cuántas
ventas haces al mes (sumando todas tus cuentas, sin canceladas):

| Ventas al mes | Esencial | Automatizaciones | Completo |
|---|---|---|---|
| Hasta 50 | $8 | $10 | $15 |
| 51 a 300 | $12 | $15 | $23 |
| 301 a 1.000 | $18 | $23 | $33 |
| Más de 1.000 | $27 | $35 | $45 |

En la página de precios eliges primero cuántas ventas haces y cada plan muestra tu precio y sus créditos de IA. **Ver todo lo que trae**
(en cada plan) y **Ver todos los precios** abren el detalle; las recargas, la cuenta adicional y el Radar están en **Si necesitas más**.

- **Esencial:** Preguntas con IA, Mensajes, Calificaciones, Stock + avisos por Telegram, guías ZOOM/TEALCA
  (Despachos) y Reporte de guías (Reportador).
- **Automatizaciones** (recomendado): lo de Esencial + respuestas automáticas con IA en Preguntas y Mensajes (las activa
  el cliente; cada respuesta usa 1 crédito) + Pagos MercadoEnvíos (programa en la PC y cruce con el banco)
  + Radar de Oportunidades.
- **Prueba de Automatizaciones (cuentas en Esencial, 07-12-2026):** cuando tu plan Esencial está por vencer (desde 3
  días hábiles antes), el aviso de vencimiento en la campana trae **🎁 Prueba Automatizaciones gratis →** (solo el administrador). Con un clic tienes
  todo lo de Automatizaciones (Pagos ME, respuestas con IA, Radar e Inventario Básico) **hasta el día que vence tu plan**,
  con **100 créditos de IA** para probar la IA. Al vencer decides: si pagas **Esencial** todo vuelve como estaba y los
  créditos de la prueba que no usaste no se guardan; si pagas **Automatizaciones** (o Completo) te quedas con todo y con
  los créditos. Se ofrece cada vez que tu plan Esencial está por vencer, aunque ya la hayas probado; cada prueba trae sus
  100 créditos (no se suman a los que sobraron de la anterior). Mientras la tienes, Mi plan te sugiere Automatizaciones.
- **Completo:** lo anterior + Inventario, vincular publicaciones de ML, pesos y precios (rentabilidad real), Promociones y reportes (top de vendidos, stock con aviso de reposición y sugerencias de compra).
- Incluye 2 cuentas de MercadoLibre; cada cuenta extra +$3. Usuarios ilimitados. Pago trimestral −10%
  (Fundadores: −20% mensual o −30% trimestral, desde el 22-12-2026; no se suman). El descuento es solo del plan: cuentas extra,
  Radar PRO y recargas de IA van a precio completo. El Fundador conserva su descuento mientras renueve a tiempo: si su mes gratis o
  su plan vence sin pago (ni pago reportado antes de vencer), la cuenta se pausa y deja de ser Fundador; al volver paga precio normal. Se puede pagar en bolívares a tasa BCV.
- **Créditos de IA:** cada respuesta de la IA usa 1 crédito: «Proponer con IA» y cada respuesta automática, en
  Preguntas o en Mensajes. Las respuestas rápidas, las parecidas y las que el sistema ya aprendió son **gratis**.
  Desde el 22-12-2026 hay **dos saldos**: los **de tu plan** (o de tu prueba), que vencen, y los **de recargas**, que no
  vencen. Primero se usan los del plan y, cuando se acaban, los de recargas.
  - La **prueba gratis** trae **500 créditos**, que vencen cuando termina la prueba.
  - **Tu plan trae créditos cada mes**, según el plan y tus ventas:

    | Ventas al mes | Esencial | Automatizaciones | Completo |
    |---|---|---|---|
    | Hasta 50 | 100 | 500 | 1.000 |
    | 51 a 300 | 200 | 1.000 | 2.000 |
    | 301 a 1.000 | 300 | 1.500 | 3.000 |
    | Más de 1.000 | 500 | 2.500 | 5.000 |

  - Llegan **cuando confirmamos tu pago**. Si pagas **trimestral**, recibes los 3 meses de una vez. **Vencen al terminar el
    período que pagaste** y no se acumulan con los del siguiente.
  - Si **renuevas antes**, recibes los nuevos de inmediato; los que te quedaban sirven hasta su fecha y se usan primero.
  - Si reportaste el pago a tiempo y sigue en revisión, tus créditos del plan siguen funcionando mientras lo confirmamos.
  - **Aviso antes de que venzan:** si te quedan créditos del plan (20 o más), 3 días hábiles antes el administrador lo ve
    en la campana, con el botón para usarlos en Preguntas. Por Telegram y por correo se avisa cuando queda el 10 % o menos y cuando se acaban.
  - Si **mejoras el plan** a mitad de período, recibes la diferencia por los días que te quedan. Si bajas, al renovar
    recibes los del plan menor.
  - Si tu plan vence sin pago, los del plan se pierden y los de recargas te esperan para cuando vuelvas.
  - **Recargas** (no vencen): 500 por $4, 2.000 por $12, 5.000 por $25. Se compran en **Mi plan → Créditos de IA**,
    igual que se paga el plan (Pago Móvil + captura); al confirmar el pago se suman a tus recargas y llega aviso.
  - El contador (en Preguntas y Mensajes) dice cuántos te quedan. Cuando queda el **10%** y cuando **se acaban** sale un
    aviso arriba en el sistema y le llega un Telegram al administrador (con el botón Recargar, que abre Mi plan directo en **Créditos de IA**; si la cuenta está vencida abre en Plan,
    porque primero hay que pagar el plan). El aviso es corto («Sin créditos de IA: la IA dejó de responder sola» o «Te
    quedan X créditos de IA») y al final trae **¿Dudas?** (chat de Soporte o Telegram). Si se acaban, la IA deja
    de responder (también la automática) hasta que recargues; las respuestas rápidas y parecidas siguen.
  - Mi plan → Créditos de IA muestra cuántos te quedan de tu plan, cuándo vencen y, si compraste, cuántos tienes de recargas.
- **Radar de Oportunidades:** los planes **Automatizaciones y Completo** traen el **Radar Gratis todos los días** (Esencial no) (catálogo con precio real, buscador
  y cabina). **Radar PRO** (sellos, filtros, productos nuevos del mes, Competencia, Tendencias) es **todos los días** (desde el 05-12-2026; antes solo sábado y domingo) por **+$6 al mes**; el primer mes de PRO va de regalo **solo una vez, en tu primer plan**
  (si renuevas, o suspendes y vuelves, ya no). Los demás meses se pagan ($6 cada uno, sin descuento): al pagar el plan
  marca **«Agregar Radar PRO»** (en el trimestral con regalo, los meses 2 y 3: +$12), o después, con el plan activo, en
  **Mi plan → Agregar Radar PRO** (1 mes, cada uno a continuación del que ya tengas). Desde el Radar, **Agregar PRO** abre Mi plan con esa opción ya elegida. Quien tiene el Radar (prueba o plan) ve su **ícono** junto a Inventario y Automatiza, arriba a la izquierda (con un **punto verde** hasta el primer clic): abre el Radar en otra pestaña, ya con su sesión. El ícono entra directo, sin volver a
  escribir la clave. Sin plan, el Radar queda en
  solo lectura (ve lo que guardó).
- **Vencimiento del plan:** el plan queda pagado hasta una fecha. Desde 3 días hábiles antes sale una tarjeta en el
  Inicio y, si vence hoy o mañana, una línea roja arriba de todas las pantallas (igual al terminar la prueba gratis;
  ver «Avisos de tu cuenta»). Si ya reportaste el pago y está en revisión, en vez del aviso sale «Recibimos tu
  pago, lo estamos confirmando» (y por Telegram en el resumen de la mañana, si lo tienes activo). Si no se renueva, al día
  siguiente del vencimiento la cuenta se pausa: los datos se conservan y vuelve a funcionar apenas se renueva.
- **Si pagas durante la prueba gratis**, el plan empieza a contar cuando termina la prueba: no pierdes los días que
  te quedaban.
- **Pagar o renovar: Mi plan** (menú de tu cuenta, arriba a la derecha → **Mi plan**, la primera opción; solo el
  administrador). Cuando a tu plan o a tu prueba le quedan **5 días o menos**, en ese menú Mi plan dice
  «vence en N días»:
  1. Ves tu estado y **lo que te toca pagar**: el sistema cuenta tus ventas de MercadoLibre del **mes pasado**
     (del 1 al último día; todas tus cuentas conectadas, también las que procesas por fuera del sistema) y te dice tu
     escalón y el precio. El escalón es exacto y se calcula cada mes con el mes anterior: si vendiste más, sube; si
     vendiste menos, baja. Para pagar tienes que haber conectado tu cuenta de MercadoLibre (al conectarla se traen tus ventas de
     los últimos 90 días, así que no hace falta esperar un mes).
     El plan viene elegido (el tuyo, o Automatizaciones si vienes de la prueba); «cambiar plan» muestra los tres. **Completo** (21-11) trae Inventario: al confirmarse el pago se prende solo y
     aparece el interruptor **Inventario | Automatiza** junto al logo; si después renuevas con un plan menor, Inventario se
     apaga (tus datos se guardan).
     Puedes elegir **mensual** o **trimestral (−10%)**: cada opción muestra el precio por mes y, en el trimestral, cuánto
     pagas cada 3 meses y cuánto ahorras. Debajo dice cuántos créditos de IA recibes con ese pago. El regalo del primer plan (1 mes de Radar PRO) sale
     en un recuadro. Debajo puedes marcar **Sumar Radar PRO** para los meses que no cubre el regalo. El **Resumen** muestra
     línea por línea de dónde sale el total (precio de lista del plan, descuento, cuentas extra, Radar PRO) y su
     equivalente en bolívares: son las mismas líneas que quedan registradas en el cobro. Los **Fundadores** ven su precio
     de lista tachado y su descuento (−20% mensual, −30% trimestral), con
     el recordatorio de que lo conservan mientras renueven a tiempo. Abajo, «Pagos anteriores» muestra la fecha, el plan, la referencia y el estado de cada pago; el monto se ve en la captura. En Créditos de IA, cada paquete dice cuánto sale cada crédito. El link **«¿Qué es el Radar?»** abre una ventanita con lo que es y
     lo que trae cada plan.
     Con un plan activo, arriba eliges **qué pagar**: **Renovar plan**, **Agregar Radar PRO** (1 mes, $6) o
     **Mejorar mi plan** (pasar a uno más caro desde hoy: pagas solo la diferencia por mes, con el mismo descuento que
     tiene tu plan, por los días que le quedan; la fecha de vencimiento no cambia y ahí renuevas ya con el nuevo).
     Para **bajar de plan**, elige el otro al renovar (no hay devolución de lo ya pagado).
  2. Pagas por **Pago Móvil** (en bolívares, a tasa BCV del día: el monto ya sale convertido) (por ahora es la única forma de pago).
     El monto a pagar sale grande, y los datos tienen botón de copiar.
  3. Tocas **Ya pagué**: escribes la referencia, la fecha y adjuntas la captura
     (con el botón, arrastrándola o pegándola con Ctrl+V; ves la miniatura antes de enviar).
  El pago queda **En revisión**: lo confirmamos a mano y, al aprobarlo, tu plan se activa o renueva solo y lo ves
  como **Pago aprobado · activo hasta dd/mm** (y por Telegram, si lo tienes conectado). Si algo no cuadra, ves el
  motivo y lo puedes volver a reportar. **No hace falta volver a Mi plan para enterarte:** abajo a la derecha, en
  cualquier pantalla, sale una cajita con el estado («Tu pago está en revisión» → «Pago aprobado · activo
  hasta dd/mm» o «Pago no aprobado · ver motivo»); tocándola vas a Mi plan y la ✕ la oculta hasta que cambie. **Si lo reportas antes de que venza, tu cuenta no se pausa** mientras lo
  revisamos. Pagar antes no hace perder días: el nuevo período arranca donde termina el actual.
- **Cuenta ya vencida:** al intentar entrar aparece el aviso con el botón **Pagar mi plan**, que abre Mi plan sin
  iniciar sesión (también en app.elcomerciantedigital.com/renovar con tu usuario y contraseña). Al aprobarse el
  pago vuelves a entrar normal. Si nunca conectaste tu cuenta de MercadoLibre, igual puedes pagar: pagas el
  **primer escalón** y, al volver a entrar, la conectas; el próximo pago ya se calcula con tus ventas.
  **Qué pasa mientras está vencida (prueba o plan, igual para los dos):** el sistema sigue **trayendo tus datos de
  MercadoLibre 30 días** (ventas, preguntas, mensajes), así al pagar encuentras todo al día. Desde el día que vence
  **se detiene todo lo automático**: respuestas automáticas e IA, mensajes al comprar, recordatorios de pago,
  calificaciones automáticas, avisos por Telegram, fichas de IA y desactivar las que no repones. Al aprobarse el pago
  vuelve a funcionar solo.
- Recargas de créditos de IA: en Mi plan → Créditos de IA (como el pago del plan).

---

## 4. Cuentas de MercadoLibre (Automatizaciones → Cuentas de MercadoLibre)

*Cómo lo pregunta la gente:* conectar ML, vincular mi cuenta de MercadoLibre, agregar otra cuenta, se desconectó, reconectar, token.

Es el primer paso: sin una cuenta de ML conectada no entra nada (ni preguntas, ni mensajes, ni ventas).

**Conectar:** toca **Conectar cuenta**, entra a MercadoLibre con la cuenta que quieres conectar y acepta los
permisos. Vuelves solo al sistema con la cuenta ya conectada. Para conectar otra cuenta, **cierra sesión en
MercadoLibre** (o usa otra ventana/perfil) y repite: si no, ML vuelve a conectar la misma.

**Reconectar:** si cambiaste la clave de ML o la cuenta perdió la conexión, aparece como desconectada y no entra
nada de ella hasta que toques **Reconectar**. Mientras esté desconectada sale un aviso rojo arriba de todas las
pantallas con el botón **Reconectar →**. Con Telegram conectado te avisamos apenas pase (ver
[Mis avisos](#13-mis-avisos-telegram)).

**Desconectar:** en Cuentas de MercadoLibre, **Desconectar** deja de traer sus preguntas, mensajes y ventas
(lo guardado se conserva). Se vuelve a conectar con **Reconectar**.

**Pasar una cuenta a otra empresa (08-12-2026):** una cuenta de ML está **activa en una sola empresa a la vez** (así no
se pisan ni responden lo mismo dos veces). Para llevarla a otra empresa: **Desconectar** en la empresa donde está y,
en la otra, **Conectar cuenta**. Pasa sola; en la empresa vieja queda guardado lo que tenía (si algún día vuelve allá,
la desconectas de la nueva y la reconectas allá, y recupera todo). Si todavía está activa en otra empresa, al conectarla
sale «La cuenta X está conectada en otra empresa. Desconéctala primero allá» (con el nombre de la empresa si es tuya).

**Qué cuentas ver (ojos, 09-12-2026):** con **2 o más cuentas** conectadas, en el botón **Cuentas de MercadoLibre**
del Inicio de Automatizaciones cada cuenta tiene su **ojo**: abierto = se ve, tachado = oculta (el nombre queda
atenuado). Puedes ocultar una o varias; tocar los ojos no recarga nada: el cambio se aplica **al cerrar el menú** (o con
**Aplicar ahora**) con una sola recarga. **Al menos una cuenta tiene que verse**: el último ojo abierto no se cierra.
Con alguna oculta, el botón dice **«Viendo 2 de 3»** y solo ves lo de las cuentas visibles en **Preguntas, Mensajes**
(también Seguimiento y Pedir calificación), **Stock, Calificaciones, Reputación, Publicaciones, Pagos ME**, los **números
del menú** y, en el **Inventario Básico**, el **Inicio y los Reportes** de ventas de ML. Arriba de esas pantallas sale
**«Viendo A y B (oculta: C) · Cambiar · Ver todas»** (Cambiar abre los mismos ojos) para que nadie crea que faltan
ventas. Queda **guardado en tu usuario**: si lo cambias en el celular, en la PC también lo ves así. Cada usuario elige
las suyas (útil cuando cada empleado atiende una cuenta). Es un **filtro, no un bloqueo**: cualquiera vuelve a ver
todas. **No se filtran:** Despachos y Reportador (la jornada es una sola para todas las cuentas), lo del negocio
(productos, inventario, compras, costos, Mi IA, plan), el resumen de atención, los avisos de Telegram ni la IA
automática, que siguen trabajando con todas. En «Ver como» se ven las cuentas que eligió esa persona, pero no se cambian.

El sistema nunca publica, cambia precios ni borra nada en ML sin que lo pidas.

**Video:** Central de aprendizaje → «Conectar tu cuenta de MercadoLibre».

---

## 5. Preguntas (Automatizaciones → Preguntas)

*Cómo lo pregunta la gente:* responder preguntas, IA, respuesta automática, que responda solo, respuestas rápidas, plantillas, políticas, datos del producto.

Todas las preguntas sin responder de todas tus cuentas, en una sola lista. La **ⓘ** junto al título resume cómo funciona.

**Cómo se usa:**
1. Abre una pregunta: ves la publicación, la pregunta y las preguntas anteriores de ese comprador.
2. Responde escribiendo, con una **respuesta rápida** (botón con un texto guardado; puede llevar **datos que se llenan
   solos**: `{producto}`, `{precio}`, `{precio_bs}` = precio × tasa BCV del día y `{tasa_bcv}`) o con **Proponer con IA**: la
   IA lee la publicación, tus políticas y lo que el sistema aprendió de ese producto y propone una respuesta.
   **No se envía nada sin que la revises.**
   Antes de mostrarla, una segunda revisión busca cada dato de la propuesta (colores, medidas, envío, ubicación,
   garantía) en la publicación y en tus políticas: si algo no está escrito o falta contestar una parte, la propuesta
   sale con **confianza baja** y te dice qué revisar.
4. Envía. La respuesta sale en MercadoLibre a tu nombre.

**Respuestas automáticas con IA:** se encienden, se configuran y se prueban en **Mi IA** (capítulo «Mi IA», antes
de este).

**Para que la IA responda mejor:**
- **Mi IA:** lo general de tu negocio (horarios, envíos, formas de pago, garantía, retiro en persona…), tema por
  tema. Se llena una vez y la IA lo usa en todas las respuestas. (La vieja pestaña «Políticas para la IA» ya no existe:
  la reemplazó Mi IA.)
- **Anotar dato del producto:** cuando respondes algo que la IA no sabía (ej. «sí trae cargador»), guárdalo como
  dato de ese producto y la próxima vez lo usa sin gastar créditos de más. **No hace falta hacerlo siempre:** si la IA
  avisó «No encontré: …» y tú publicas tu propia respuesta, la IA saca de ella el dato fijo del producto (material,
  medida, qué incluye…) y lo anota sola en Datos del producto como «aprendido de tu respuesta» (sin descontar
  créditos). También aprende cuando **corriges** lo que propuso la IA con un dato fijo (ej. «sirve para cualquier
  vehículo», «envío gratis solo por TEALCA»). Lo anotado vale también para las otras publicaciones vinculadas al mismo
  producto de tu inventario. Precios, stock o tiempos no se anotan. Si anotó algo mal, bórralo o corrígelo ahí mismo.
- **Lo aprendido de cada producto:** el sistema aprende con tus respuestas qué publicaciones tienen envío gratis y
  cuáles no, para no sugerir la respuesta rápida de envío gratis donde no aplica (gratis). Si tu empresa tiene los
  pesos de MercadoEnvíos cargados (Promociones), esto lo calcula solo con el peso y el precio de hoy (también si es
  solo TEALCA) y la pestaña se llama **Datos de productos** (ahí quedan los datos anotados).

**Respuesta sugerida:** cuando una pregunta se parece mucho a otra que ya respondiste, la respuesta aparece ya
escrita; la revisas y la envías (también varias juntas con «Enviar las sugeridas»). La respuesta sugerida **no se
envía sola**: siempre la envía una persona (lo que sale solo es la respuesta automática con IA, si la encendiste).
- Solo aparece si el sistema entiende **toda** la pregunta. Si trae otra cosa («¿disponible? ¿son rojos?», «¿me lo
  envías hoy?»), no aparece ya escrita y queda para que la respondas tú.
- Antes de mostrarla, el sistema revisa que conteste **cada parte** de la pregunta. Si falta una parte y el dato está
  en la publicación (color, material, qué incluye), puede agregar una frase: sale marcada «+ frase agregada por la IA ·
  revísala», no entra en «Enviar las sugeridas» y conviene leerla antes de enviar.
- Esta revisión no gasta tus créditos de IA.
- **Tallas y colores:** si la publicación tiene variantes y preguntan «¿tienes en talla M?» o «¿hay en rojo?», el
  sistema revisa el stock de ESA variante en MercadoLibre (y en tu inventario, si la variante está vinculada). Solo la
  confirma si alcanza para lo que piden; si no hay, no alcanza o no se entiende cuál piden, queda para que respondas tú.
- La IA también tiene en cuenta lo que ese mismo comprador preguntó antes (si te pregunta «¿cuánto tarda?» y después
  «sería a Valencia», entiende que es lo mismo).
- **ZOOM o TEALCA:** en Preguntas y en Mensajes la IA responde según el envío gratis de ESE producto (lo que ves al
  lado: «Gratis ZOOM y TEALCA», «⚠ SOLO TEALCA» = gratis solo por Tealca, o sin envío gratis), no según tus políticas generales. Si es solo
  TEALCA y preguntan por ZOOM, dice que el envío gratis es por TEALCA y por ZOOM sería cobro a destino. Sin peso
  cargado, no lo afirma y queda para que respondas tú.

**Otras acciones:** reponer stock desde la pregunta («¿tienes disponible?» con la publicación agotada) y eliminar
preguntas (spam, ofensivas).

**Problemas comunes:**
- *No me aparecen preguntas:* revisa que la cuenta esté conectada (Cuentas de MercadoLibre).
- *«No tienes créditos»:* se acabaron los de la prueba o los de tu plan; puedes responder a mano o con respuestas rápidas (gratis), o
  recargar.

**Video:** «Preguntas con IA».

---

## 5a. Mi IA y respuestas automáticas (Automatizaciones → Preguntas o Mensajes → Mi IA)

**Respuestas automáticas con IA (planes Automatizaciones y Completo, y la prueba gratis)**

*Cómo lo pregunta la gente:* que la IA responda sola, activar respuestas automáticas, encender la IA, responder de
noche, mensajes automáticos, cómo configuro la IA.

La IA contesta sola, a toda hora, las preguntas y los mensajes en que está segura. Lo delicado siempre queda escrito
para que tu equipo lo revise y lo mande. Viene **apagada**: la enciendes tú. Para arrancar (unos 10 minutos):
1. Abre **Mi IA** (Preguntas → Configuración → Mi IA, o en Mensajes). Si es la primera vez, toca **«Empezar con lo que
   ya respondo»**: lee tus respuestas y descripciones y te propone cada tema. Si tus fuentes no coinciden, elige
   sola (primero tus respuestas más recientes, luego tus descripciones) y dentro de ese tema te
   deja una línea chica: «Usé X (de tus respuestas). En tus descripciones dice Y». Los temas que llenó el sistema salen
   en **azul («por revisar»)** hasta que pasas por ellos; **no se puede salir** sin revisarlos (te lleva al primero).
   Si falta completar algún tema te avisa cuáles, y puedes «Salir igual y completar después». Revisa cada pantalla y corrige lo que haga
   falta (pago, envío, despacho, tono, lo que siempre responde una persona…). Arriba de cada pantalla están **todos los temas** (✓ = completo, punto naranja = falta): tocas uno y saltas directo; abajo, **← tema anterior** y **tema siguiente →** con su nombre. Al pasar de un tema a otro se guarda solo; **Guardar y salir** vuelve a Mi IA; si te arrepientes de lo que cambiaste en un tema, **Deshacer cambios de este tema** lo deja como estaba. **Hay que completar todos los temas:**
   mientras falte alguno, la respuesta automática no se puede encender (te dice cuáles faltan).
   **Sugerir lo que falta desde mis respuestas** (y «Empezar con lo que ya respondo») se puede usar hasta **3 veces por día**; dice cuántas te quedan.
2. Abajo de los temas están las tarjetas **Preguntas** y **Mensajes** (en computadora, una al lado de la otra; en el
   celular, una debajo de la otra). Cada una muestra si está **Encendida** o **Apagada** y en qué modo.
3. **Probar (opcional y gratis):** toca **Probar con 10 preguntas reales** (o mensajes). Se abre una pantalla aparte:
   la IA responde preguntas que tu equipo ya contestó, sin publicar nada, y ves lado a lado tu respuesta y la de la IA,
   y si habría salido sola. No usa créditos; máximo **2 pruebas por día** en Preguntas y 2 en Mensajes (cuando ya encendiste la respuesta automática de ese módulo, **1 por día**).
   - Marca cada una **Bien** o **Mal**. Si está Mal, elige **qué estuvo mal** y escribe **qué debió decir**, como se lo
     dirías a tu equipo, y toca **Guardar**. **La IA lo aprende:** si es un dato fijo del producto lo guarda en
     **Datos del producto** de esa publicación, y si es una forma de trabajar lo guarda como regla en Mi IA →
     Información extra → «Correcciones de mi equipo». Te muestra qué aprendió.
     Esa lista guarda hasta **6.000 letras** y **nunca se borra nada sola** (desde el 02-12; antes guardaba 1.500 y las
     más viejas se perdían sin aviso). Si se llena, te avisa que la regla no se guardó: borra las que ya no sirvan en
     Mi IA → Información extra y vuelve a guardar. Debajo de la lista ves cuántas letras llevas.
     Si tenías Mi IA abierto mientras la IA aprendía algo (en una prueba o con «Corregir a la IA»), al guardar Mi IA
     esas reglas nuevas **se conservan** y aparecen en la lista; lo que tú borraste o cambiaste a mano se respeta.
   - Arriba aparece **«Para mejorar»** con qué arreglar (un tema de Mi IA o la publicación) y un botón para ir directo.
   - A la izquierda (arriba en el celular) quedan las **pruebas anteriores**, con sus marcas y correcciones, para ver
     cómo va mejorando. También se abren con **Pruebas anteriores** en la tarjeta.
4. Enciende el **interruptor** de arriba a la derecha en la tarjeta de Preguntas (dice «Apagada»; no hace falta probar
   antes) y acepta el aviso. Haz lo mismo en Mensajes.
- **En «Después de la compra» (Mi IA) hay dos datos nuevos:** **¿Cobras embalaje?** (Sí/No, cuánto y qué incluye) y
  **¿Quieres que la IA mande tus datos para pagar?** (Sí/No y los datos, escritos una sola vez, como los copiaría el
  comprador). Con esto la IA contesta sola cuánto es el embalaje y, solo si el comprador los pide, dónde pagar (sea la compra —le recuerda subir el comprobante en MercadoEnvíos— o el embalaje); si eliges
  No, esas preguntas te quedan para revisar. **Si el monto del embalaje cambia, actualízalo ahí** (la IA usa siempre el
  que esté escrito).
- **Retiro en persona (21-11-2026):** en «Ubicación y retiro», si marcas que se puede retirar, Mi IA pregunta **cómo te
  contactan para coordinar el retiro** (teléfono o WhatsApp) y, opcional, **cómo se coordina** («escríbenos para acordar
  día y hora»). **Solo en Mensajes** (ya compraron; MercadoLibre Venezuela permite el teléfono en los mensajes de la
  compra): si el comprador pide retirar, la IA le confirma que se puede, le recuerda la opción de envío y le da ese
  contacto, copiado exacto. **En Preguntas nunca da teléfonos** (son públicas): sigue diciendo que al comprar recibe
  los datos.
- **Mejoras de la IA en Mensajes (22-12-2026, para todos):** todas las empresas usan la misma IA de Mensajes, con el
  control de calidad completo (un segundo repaso revisa cada respuesta antes de mandarla y corrige las que tienen un
  problema de forma). Además:
  - **El día de envío lo calcula el sistema** con la hora de corte y los días de despacho de Mi IA → Despacho: a «listo
    el pago» o «ya llené el formulario» contesta con el día concreto («sale mañana martes»). Si cerca hay un feriado o
    los días no se entienden, no da día. Por ahora solo Venezuela.
  - **Lo que tu equipo ya prometió en el chat manda:** si alguien ya le dijo «sale el lunes», la IA respeta ese día; si
    ya pasó y no consta el despacho, te lo deja a ti.
  - **A un «gracias» u «ok»** contesta solo una frase corta.
  - **Los colores, tallas y modelos salen de las variantes de la publicación**, con lo que queda de cada una en
    MercadoLibre. Mandan sobre la descripción: si la descripción quedó vieja y nombra un color que ya no está o está
    en 0, la IA no lo ofrece. Si otro dato de la publicación no cuadra (la ficha dice una medida y la descripción otra)
    y la respuesta lo usa, el mensaje no sale solo: lo revisa tu equipo («Los datos de la publicación no cuadran»).
  - Un aviso de pago de una venta que MercadoLibre ya muestra pagada ya no se frena (sí se frena si habla de un pago
    aparte: embalaje, diferencia, divisas, otro banco).
- **Para encender la IA en Mensajes hacen falta 3 datos más** (Preguntas no los pide): **Datos para pagar** (o «No, los
  mando yo»), **Embalaje** (Sí o No) y, si hay retiro en persona, **el contacto para el retiro**. Si ya la tenías
  encendida no se apaga: Mi IA muestra «Para la IA en Mensajes falta…» con **Completarlo →** hasta que los llenes.
- Para apagarla: el mismo **interruptor** de la tarjeta (Preguntas o Mensajes) en Mi IA. Pide confirmar y se apaga al instante.
- **Todo se enciende y se cambia en Mi IA**: encendido, modo y frenos.
- **Mensajes automáticos** (desde el 27-11, para todos los que tienen la IA automática): se encienden en la tarjeta de
  **Mensajes** de Mi IA, en **Modo Seguro** o **Modo Total** (desde el 28-11 el Modo Total también para todos, con la
  advertencia al elegirlo: es a riesgo de cada uno). Para encenderla
  hay que completar Mi IA, incluidos los 3 datos de Mensajes (datos para pagar, embalaje y contacto de retiro). Cada
  mensaje usa 1 crédito. Lo que la IA no manda sola queda en **«Por atender»** con su respuesta escrita para tu equipo.
- **«Gracias» y «ok» en Mensajes** (28-11): si el comprador solo agradece o confirma («ok», «gracias», «agradecido»,
  «mil gracias»…), sale una respuesta fija y corta, **sin IA y sin gastar crédito**: «¡Con gusto! Quedamos a su orden.»
  (con el trato de Mi IA: tú o usted; «Quedo» si hablas en primera persona). Si lo último que escribió tu equipo ya fue
  una despedida («con gusto», «a la orden»…), **no se contesta**: la conversación se marca leída y sale de «Por atender».
  Un «Hola» solo, o un «ok gracias, ¿cuándo llega?», lo responde la IA normal.
- **Lo que tu equipo ya acordó manda** (28-11): si en la conversación tu equipo le dijo al comprador otro color, otra
  cantidad o un cambio, la IA respeta eso por encima de la variante que compró y no se lo contradice. Y si la venta ya
  tiene un **pedido especial** anotado y la respuesta habla de color, variante o cantidad, **no sale sola** (tampoco en
  Modo Total): queda en «Por atender» para que la revise tu equipo.
- **Modo Seguro o Modo Total** (se elige aparte en Preguntas y en Mensajes, una vez encendida):
  - **Modo Seguro** (de fábrica): responde sola solo cuando está segura. Lo dudoso (reclamos, pagos, «no hay», temas
    de «Siempre una persona») te lo deja escrito para que lo revises y lo mandes tú. Acierta cerca
    del **95 %** en Preguntas y en Mensajes (según las marcas Bien/Mal; se ve en la descripción del modo).
    Si la respuesta quedó frenada solo por cómo estaba escrita (decía algo que no está en tus datos, hablaba como
    alguien de afuera, prometía confirmar después o salió vacía), la IA **la corrige sola** y la vuelve a revisar
    entera; si pasa, sale. Cancelaciones, devoluciones y reclamos los contesta siempre una persona. No gasta créditos
    extra.
  - **Modo Total**: responde todo sola, sin dejarte nada para revisar. Solo respeta tu horario y el máximo por
    comprador. Acierta cerca del 94 % con Mi IA completo. Al elegirlo sale una advertencia que tienes que aceptar, con la
    recomendación de revisar tu **frase de escape** (en la misma tarjeta) para que las respuestas sean más efectivas. En Modo Total no valen **«Siempre una persona»** ni la
    opción **«Dejarla para una persona»** de «Si no sabe algo» (si era la única opción, recomienda verificarlo con un
    técnico).
    La **posventa nunca la escribe la IA**, ni en Modo Total: en Preguntas (cancelar, devolver, reclamo) contesta con
    la frase de escape; en **Mensajes** (garantías, reclamos, devoluciones o pedidos distintos a lo publicado) manda
    **siempre** la frase de escape de Mensajes y deja la conversación en «Por atender». Puedes agregarle tu
    **WhatsApp o teléfono**; si la dejas vacía sale el texto de ejemplo («¡Hola! Gracias por escribirnos. Para más
    información, cambios en tu pedido o compras al mayor, en breve te atendemos personalmente por aquí.»).
  - **En los dos modos cada pregunta o mensaje usa 1 crédito**, salga sola o quede escrita para revisar (la IA hace el
    mismo trabajo para decidir; en Modo Seguro te deja la respuesta lista).
- **¿Quién respondió?** En Preguntas (Respondidas) y en las conversaciones de Mensajes, lo que salió solo dice
  **«Respondió la IA»** (o «Respondió la IA (Modo Total)»), en el mismo lugar donde sale el nombre de quien respondió
  de tu equipo.
- **¿La IA respondió mal?** En Preguntas (Respondidas) y, desde el 28-11, **en Mensajes** (en la conversación, en cada
  mensaje que dice «Respondió la IA»), toca **✗ Corregir a la IA**. Lo ven quienes pueden configurar Mi IA. Se abre una ventana: escribe **cómo la hubieras
  respondido tú** (la respuesta correcta completa) y toca **Guardar**. La IA saca de ahí lo que es de ese producto (queda en
  sus datos guardados) y lo que vale para todas (queda en Mi IA → Información extra → «Correcciones de mi equipo»), y te
  muestra lo que aprendió. Si ya lo tenía anotado, no guarda nada repetido. No pongas precios ni teléfonos: no se guardan. En Preguntas, la respuesta que
  corriges deja además de usarse como ejemplo, y si la IA y tu equipo contestaron distinto algo parecido, manda tu equipo.
  Las correcciones son **una sola lista** para Preguntas y Mensajes. Si una línea tiene un teléfono, correo o link, la
  usa solo Mensajes: Preguntas la salta (en Preguntas MercadoLibre no permite datos de contacto). En Mensajes, si la venta
  tiene un solo producto, lo que es de ese producto queda en los datos guardados de esa publicación.
  La respuesta ya publicada en MercadoLibre no cambia.
- **Frase de escape de la IA**: en el historial marca las preguntas que la IA no se animó a responder y contestó con la
  frase de escape (al pasar el mouse se ve por qué se frenó). También tienen **✗ Corregir a la IA** para enseñarle.
- **N datos guardados** (al lado, o en cada pregunta sin responder) abre una ventana con lo que la IA sabe de esa
  publicación: ahí se editan o borran.
- **Agregar datos antes de que pregunten:** Preguntas → Configuración → Datos de productos (también en Mensajes →
  Datos de productos) → **+ Agregar datos a un producto**. Buscas la publicación (activas y pausadas, todas tus
  cuentas), la eliges y escribes uno o varios datos fijos (material, medidas, compatibilidad). La IA los usa en Preguntas y Mensajes.
- **Esta publicación solo la responde mi equipo:** casilla en «Datos para la IA» de cada publicación. La IA no responde
  sola en esa publicación (ni en Modo Total ni con la frase de escape): las preguntas quedan en Sin responder con el motivo
  «Esta publicación la responde tu equipo». Se quita desmarcando la casilla. Sirve, por ejemplo, si el precio publicado no es el real.
- Cada respuesta de la IA usa **1 crédito** (las de prueba no). Si se acaban los créditos, deja de responder sola
  hasta que recargues en Mi plan.
- Responde solo lo que llega **después** de encenderla.
- **Siempre pasa a una persona:** reclamos, devoluciones y garantías, pagos y comprobantes, datos personales o de
  envío, cuando la IA diría que no hay, pedidos de otro color o cantidad, montos que no están escritos y los temas que
  pusiste en «Siempre una persona». Desde el 02-12 también **preguntas por un color, tono, talla o «modelo 3» en una
  publicación sin variantes en MercadoLibre** (ahí el stock no es por color y los colores solo están en fotos o
  descripción): las confirma una persona, salvo que hayas anotado los colores o modelos en **Datos del producto** de
  esa publicación. Y si la IA corrige sola una respuesta que recomendaba otra publicación y en la corrección se pierde
  ese link, queda para revisar (esto es en Modo Seguro; en Modo Total salen todas). En Mensajes esos quedan con la respuesta de la IA ya escrita en la conversación
  («Borrador de la IA · Usar»); en Preguntas, en «Sin responder» con la respuesta escrita.
- **En Mensajes la IA entiende qué quiso decir el comprador** (06-12), no solo palabras sueltas. Lo claro frena siempre
  («ya pagué», «le mando el comprobante», «llegó dañado», «quiero cancelar la compra»). Lo que puede querer decir otra
  cosa frena solo si la IA también entendió un pago o un reclamo: «¿me da los datos para cancelar?» (cancelar = pagar),
  «necesito el pago móvil para concretar», «la capturadora» o «no me aparece el envío gratis» ya no frenan y la IA
  contesta sola (con los datos para pagar de Mi IA, si los pide). «Disculpe la molestia» tampoco cuenta como queja.
- Al encenderla quedan unos **frenos de fábrica** (los cambias en Mi IA → Frenos): máximo 3 respuestas automáticas por
  comprador en 24 horas, sin horario (responde a cualquier hora) y, en Mensajes, una frase corta («¡Hola! Recibimos tu
  mensaje, en breve te respondemos por aquí.») cuando el mensaje queda para una persona.
- El plan Esencial no la trae: en Mi IA, las tarjetas dicen «vienen con los planes Automatizaciones y Completo».

**Pantalla IA en prueba** (Preguntas → Configuración): solo la ve la organización de la plataforma
(evaluación interna). Los clientes encienden, eligen el modo y prueban en Mi IA.
- **Apagada:** la IA solo responde cuando tocas «Proponer con IA».
- (Si tienes Mi IA, el encendido y el modo se cambian allí; esta pantalla solo muestra el estado y el historial.)
- **Activa:** solo se puede elegir con todos los temas de Mi IA completos. Se publican solas solo las de confianza alta que pasan todas las revisiones. Nunca sale sola una respuesta
  que diga que no hay, que recomiende otra publicación o con datos que no están en la publicación o tus políticas. El
  resto te queda con la respuesta ya escrita para revisar y enviar.
- Cada pregunta que la IA procesa usa 1 crédito. La pausa de respuestas automáticas también la detiene.
- **Frenos de la IA automática.** En Mi IA cada tarjeta (Preguntas / Mensajes) trae **su propia frase de escape**
  debajo del modo, y abajo queda un recuadro **«Frenos para Preguntas y Mensajes»** con lo que vale para los dos
  (horario y máximo por comprador); solo se ve con la IA automática encendida en alguno:
  - **Horario:** días y horas en que la IA responde sola (ej. de 19:00 a 08:00). Fuera de ese horario deja la
    respuesta escrita para una persona. Sin horario responde a cualquier hora.
  - **Máximo por comprador:** cuántas respuestas automáticas recibe un mismo comprador en 24 horas (de fábrica 3);
    la siguiente queda para una persona. En Mensajes, una despedida corta sin datos ni montos («Perfecto, quedo a su
    orden») sale igual aunque se haya llegado al máximo (06-12). Cuando frena por el máximo, la frase de escape tampoco
    se manda: ese comprador ya recibió sus respuestas automáticas.
  - **Frase de escape de Mensajes** (en la tarjeta de Mensajes, **solo en Modo Total**; puede llevar teléfono o web):
    en garantías, reclamos, devoluciones o pedidos distintos la IA no responde y manda esta frase para que el comprador
    no quede sin contestar. El campo muestra de fondo el texto de ejemplo; si lo dejas vacío se usa ese, y si escribes
    el tuyo se usa el tuyo. Una vez por conversación cada 24 horas. **En Modo Seguro no hay frase de escape**: lo que
    la IA no responde ya queda en «Por atender» para tu equipo.
  - **Frase de escape de Preguntas** (en la tarjeta de Preguntas; **sin teléfonos ni links**, MercadoLibre no los
    deja: la pantalla avisa si pones uno): **solo en Modo Total**. El campo muestra de fondo el texto de ejemplo
    («¡Hola! Para atenderte con todo el detalle, haz la compra de 1 unidad y escríbenos por la mensajería de la compra:
    ahí te atendemos personalmente con cantidades, pedidos al mayor o lo que necesites.»); vacío = ese. En Modo Total
    la posventa (cancelar, devolver, reclamo), lo que llega fuera de horario o si la IA no logró escribir nada se
    contestan con la frase, así **todo tiene respuesta** y lo especial pasa a la mensajería de la compra. **En Modo
    Seguro no hay frase de escape**: MercadoLibre acepta **una sola respuesta** por pregunta y la frase la dejaba
    cerrada sin que pudieras contestarla bien; lo que la IA no sabe queda para ti. No se usa si frenó el máximo por
    comprador ni si la publicación está pausada.
- **Mi IA** también pregunta por cambios y devoluciones, ventas al mayor, rebajas, apartados, horario de atención e
  **información extra** por secciones (la IA lee cada sección solo cuando la pregunta trata de eso).
- En **Despacho** hay que decir **cuándo sale el pedido** (el mismo día, al siguiente día hábil o a los N días hábiles
  de confirmado el pago y llenado el formulario). Sin eso el tema queda incompleto: es lo que la IA responde cuando
  preguntan cuánto tarda.
- **Hora de corte por agencia (18-12-2026):** si despachas el mismo día y tienes 2 o más agencias de **envío gratis**
  (las del formulario de MercadoEnvíos: hoy ZOOM y TEALCA; las de cobro a destino como MRW no cuentan) en **Envío**, en
  Despacho eliges **«La misma hora en todas las agencias»** (lo de siempre) o **«Una hora por agencia»** (ej. ZOOM antes de
  las 9:00 a. m. y TEALCA antes de las 3:00 p. m.). La IA usa la hora de la agencia que nombre el comprador; si no dice cuál,
  da las de cada una.
- **Ciudad y zona** (Ubicación y retiro) admite hasta **100 letras** y muestra el contador mientras escribes. Sin dirección
  exacta: la referencia para llegar va en «cómo se coordina el retiro», que solo sale en Mensajes.
- Si algo de Mi IA no se puede guardar, el aviso dice **en palabras** qué tema y qué campo revisar (ej. «Ubicación y
  retiro → ciudad y zona: admite hasta 100 letras (tienes 112)»).
- En **Tono** eliges si la IA habla **como equipo** («tenemos») o **como persona** («tengo»). Nunca habla como alguien
  de afuera («según la descripción…»): si se le escapa, el sistema lo quita solo.
- En **Si no sabe algo**, «verificarlo» ahora significa decir lo que sí sabe y **recomendarle al comprador verificarlo
  con un técnico o en su equipo** (después de publicar no se puede volver a responder, así que no promete «lo
  verificamos»). Ahí mismo eliges si, cuando no tienes lo que piden o no sabe cuál es, **invita a ver tu catálogo**
  (el link a todas tus publicaciones de MercadoLibre; viene en Sí).
- **Disponibilidad:** la IA se guía por la publicación de MercadoLibre (activa y con unidades = disponible), uses o no
  el inventario. Solo lo deja para una persona si piden más unidades de las que tiene la publicación o la variante.
- Si preguntan por un medio de pago que no aceptas (ej. Cashea), dice que no trabajas con ese y nombra los tuyos.
- Si el comprador no pregunta nada («ok, quedo atento», «gracias»), contesta corto y cordial.

---

## 6. Mensajes (Automatizaciones → Mensajes)

*Cómo lo pregunta la gente:* mensajes de compradores, posventa, chat, adjuntar foto, enviar comprobante, nota de la venta, mensaje de bienvenida, recordar el pago, pedir calificación.

Los mensajes de tus ventas en MercadoLibre (posventa), de todas tus cuentas, para que ninguno quede sin respuesta. La **ⓘ** junto al título resume cómo funciona.

**Cómo se usa:**
- Elige una conversación. Ves los mensajes, los productos, el total de la venta y, si usas Despachos, si su guía ya
  salió.
- **Arriba de la conversación, el color es solo para lo que avisa:** publicación pausada o agotada, «⚠ SOLO TEALCA»,
  «⚠ Sin envío gratis» y la IA con algo pendiente. Lo demás va como texto: la cuenta, el color del producto, «● Activa ·
  N disp.» (con el lápiz para cambiar el stock), «Gratis ZOOM y TEALCA», **Ver ME ↗**, **Calificar** y **Envío por
  fuera** (01-12: una sola entrada y una sola pantalla para lo que no sale por MercadoEnvíos: en **¿Por dónde sale?**
  eliges la agencia —MRW, Domesa…, ver Despachos → Otra agencia— o **Retiro personal** —pasa a buscarlo—, y abajo cómo
  paga: Cobro Destino / Pagado en Origen / Casillero, o con retiro **Paga al retirar** / **Ya pagó**, ver Despachos →
  Retiro personal). Ya elegido, queda su estado: «MRW · Cobro Destino», «Retiro personal · por
  retirar» o «Entrega personal · pagó antes», con Entregado / No retiró / Quitar (y **Ya pagó** si al final pagó antes).
- **Ver pago y guía (09-12-2026, Venezuela con Pagos ME):** si ya trajimos el pago o la guía de esa venta, **Ver ME ↗** se
  convierte en **Ver pago**, **Ver guía** o **Ver pago y guía**: abre el comprobante (monto, referencia, banco, si está
  verificado) y la guía de MercadoEnvíos guardados (pestañas Comprobante | Guía), aunque la venta ya haya salido de Por
  confirmar y de Pagos ME; abajo, **Abrir en MercadoEnvíos ↗**. Sin nada traído sigue siendo **Ver ME ↗**. **Envío por
  fuera** lleva una flechita (abre opciones). La línea dice «· despachada 09/12» cuando su guía salió en Despachos; si no,
  no dice nada. El nombre del comprador, si tiene 4 palabras o más, sale corto (primer nombre y primer apellido: «Julio
  Gonzalez»); el completo, al pasar el cursor.
- **Calificar desde la conversación:** arriba, junto al comprador y el número de venta, un botón dice cómo está su
  calificación: **☆ Calificar** (con un reloj si está en tus días de espera: la fecha sale al pasar el cursor) o **✓ Calificada: concretada / no concretada**.
  Al tocarlo eliges **Concretada**, **No concretada** o **No concretada · sin problema** (compra duplicada o anulada de
  acuerdo), el mensaje de tu plantilla sale ya escrito y lo puedes cambiar para esa venta; luego **Calificar**. Si la
  venta sigue en tus días de espera (o el sistema todavía no la ve despachada) primero pregunta **«¿El comprador ya lo
  recibió o retiró?»**. Si el sistema ve que es una compra repetida (mismo comprador, mismo producto, mismo día y la
  otra sí se concretó), te sugiere «sin problema». Solo lo ve quien tiene acceso a Calificaciones. Es público en ML.
- **Rastreo de la guía (16-12-2026, Venezuela con Despachos):** escribe **#guia** en la respuesta (la primera opción es
  «Rastreo de esta venta») o toca **Rastreo**, junto a Adjuntar (botón con ícono de paquete; al pasar el mouse: «Consulta guía ZOOM y deja texto con resumen»). El sistema busca la guía impresa en Despachos de
  esa venta (o del carrito), la consulta en ZOOM al momento y **deja el texto escrito en la caja, sin enviarlo**: lo revisas
  y tocas Responder. Según el estado: «Tu paquete va en camino. Guía ZOOM … Destino final: ZOOM … · Última actualización: dd/mm
  hh:mm», «Tu paquete ya llegó. Guía ZOOM … Disponible para retirar en ZOOM …» o «Tu paquete fue entregado. Guía ZOOM …» (sin emojis), siempre con
  el link de la guía en zoom.red (ese link no da el aviso de «link que no es de MercadoLibre»). Avisos que **solo ves
  tú**: si ZOOM todavía no procesa la guía en origen (creada, pero el paquete aún no entra a su sistema: a veces tarda
  horas) no se escribe nada y tienes **Usar texto de espera** («ya tiene guía ZOOM … está registrado en ZOOM y en las
  próximas horas aparecerán sus movimientos»); si hay una novedad (retraso, retenido, devuelto…) te dice el estado y tú
  decides qué responder; si ZOOM tiene otra venta en la guía, también te avisa. Si el texto no cabe en los 350
  caracteres junto con lo que ya escribiste, te avisa y no recorta nada. TEALCA: solo el número de guía final (todavía no
  podemos leer su estado).
- **Leer un mensaje aquí NO lo marca como leído en MercadoLibre:** se marca cuando respondes o tocas el sobre.
- **Cuándo entra un mensaje nuevo:** al instante con el aviso de MercadoLibre; si ML se atrasa con los avisos, el sistema
  igual revisa los sin leer de cada cuenta **cada 2 minutos**, así que ninguno queda más de eso fuera de Por atender.
- **Por atender tiene tres chips:** **Responder** (lo de siempre: mensajes del comprador sin contestar), **Pedir pago**
  y **Escribirle**. «Pedir pago» = ventas de ML sin ninguna señal de pago dentro de los días de plazo que pusiste en
  Calificaciones (no concretada). Una venta sale de la lista si tiene alguna de estas: el mensaje automático de ML «El
  número de guía para tu envío es…» (llega cuando el comprador llena el formulario de MercadoEnvíos), su pago en Pagos
  ME, la venta registrada en Ventas, su guía en Despachos o «Ya pagó» en Recordatorios. «Escribirle» = de esas, las
  que llevan más de 12 h (o más de 24 h, botones «+12 h» / «+24 h») sin mensajes del comprador ni del equipo; los
  recordatorios y demás mensajes automáticos no cuentan. Cada fila dice si **nunca escribió** o **escribió y no pagó**,
  cuándo vence (en rojo si quedan menos de 12 h), cuánto lleva sin mensajes, el día del plazo y los recordatorios
  enviados; las dos listas van primero la que vence antes. Si el mismo comprador tiene varias compras sin pagar sale en
  una sola fila con «N compras» y un número por compra para abrir cada una. Un clic abre la conversación. La **✕** de
  arriba a la derecha quita la venta
  del seguimiento cuando ya pagó, no va a pagar o no quieres seguirla (tampoco se le mandan más recordatorios); se puede
  **Deshacer** unos segundos, o volver a activarla en Recordatorios. Con Pagos ME, si todavía no trajiste los pagos de hoy, arriba sale «Falta traer los pagos de hoy →». Pasado el plazo, la
  venta sigue en Calificaciones → Por definir. **Atendidas** tiene el buscador.
- Escribe la respuesta. Puedes **adjuntar fotos (JPG/PNG) o PDF**, también pegándolas con **Ctrl+V**. **Ctrl+Enter**
  envía.
- **Respuestas rápidas de mensajes:** botones con textos guardados; un clic pone el texto y lo puedes retocar.
  Pueden llevar datos que se llenan solos: `{nombre}` (primer nombre del comprador), `{producto}`, `{precio}`,
  `{precio_bs}` (precio × tasa BCV del día) y `{tasa_bcv}`. Si falta un dato (ej. la venta tiene varios productos),
  queda escrito entre llaves y no se puede enviar hasta que lo escribas a mano.
  Si no tienes ninguna, el sistema ofrece unos ejemplos para empezar.
- **Respuestas automáticas con IA:** se encienden y se prueban en **Mi IA** (ver el capítulo
  «Mi IA»). Con la automática encendida, los mensajes que la IA no manda sola quedan con su respuesta escrita en la
  conversación: tocas **Usar**, la revisas y la envías.
- **Proponer con IA:** lee la conversación, la nota y la venta y propone una respuesta (no envía nada). Si la guía
  no salió de Despachos, usa la de MercadoEnvíos. Si preguntan algo que depende de tu equipo (cuándo sale el paquete,
  desde dónde se envía), no lo inventa: propone «lo verificamos con el equipo y te avisamos por aquí».
- **Nota de la venta:** una nota interna que se guarda en MercadoLibre; **el comprador no la ve** (ej. «cambia a
  talla L», «garantía, espera fotos»). Va en una sola línea (sale corrida en la guía): **Enter la guarda**. En Pagos ME,
  «📝 Nota» abre directo para escribir y se cierra sola al guardar.
  - **Si MercadoLibre no deja editar notas en tu cuenta** (desde dic-2026 lo hace con algunas cuentas, ni desde su propia
    web): al editar, el sistema la **guarda como nota nueva** y aquí ves **solo la última**; al borrar, la quita del
    sistema pero en MercadoLibre sigue. Te avisa con un mensaje. En MercadoLibre quedan todas (el comprador no las ve).
    Es automático: cuando MercadoLibre vuelve a dejar, el sistema lo nota solo (lo prueba una vez al día) y edita normal.
- **La nota de la IA:** cuando la respuesta de la IA deja algo pendiente («lo revisamos con el equipo», «le
  confirmamos»), un pedido especial o un reclamo, lo anota en la nota de la venta con los datos que dio el comprador
  (ej. «FACTURA - verificar: a nombre de … RIF …»). Es **una sola nota por venta que va sumando**: si después aparece
  otro pendiente, la misma nota pasa a «VARIAS SOLICITUDES (FACTURA, RECLAMO…) - verificar: …» con cada tema
  resumido (ML admite hasta 300 caracteres). Un tema repetido reemplaza al anterior. Temas: PEDIDO ESPECIAL, RECLAMO,
  FACTURA, CAMBIO, PAGO, DATOS, ARCHIVO, ENVÍO y PENDIENTE (lo demás). Tus notas propias no las toca.
- **Pendiente de la IA (en Por atender):** si la IA **respondió sola** y en esa respuesta dejó algo para el equipo (lo
  que va a la nota), la conversación **sigue en Por atender**. Si lo único que quedó es verificar el **pago del embalaje** (solo el embalaje: si también habla del producto, del monto o de que falta plata, la marca queda) y
  tienes Pagos ME, no queda la marca (ese pago se verifica en Pagos ME; la nota en la venta sí queda). Fuera de ese caso, sigue en Por atender aunque MercadoLibre la marque leída, con la etiqueta
  morada **«IA»** (junto a la etiqueta **«Nota»** si la venta tiene nota). En la lista van solo las etiquetas: pasando
  el cursor por encima se lee el texto completo, y adentro de la conversación está todo. Sale sola cuando
  alguien del equipo escribe en esa conversación, o tocando el ícono **IA** morado que está junto al sobre, dentro de
  la conversación, si se resolvió sin escribir: pasa a gris. El **IA gris** queda como marca de que la IA intervino en
  esa conversación. Cuenta en el numerito de Mensajes. Las notas viejas o escritas por el equipo no la hacen aparecer; sin IA automática en Mensajes no aparece nunca.
- **Formulario de MercadoEnvíos:** lo llena el comprador desde su cuenta; la IA no ofrece llenarlo por él (no hay
  acceso): le explica y lo guía.
  Si dice que **el formulario no le avanza** (no se envía, no le deja poner la dirección, no pudo subir el
  comprobante), la IA contesta con **tu guía**: la respuesta rápida de Mensajes que tenga los links de MercadoEnvíos o
  de YouTube (ingreso, video, borrar la caché, probar desde la computadora), con los links tal cual. Si no tienes esa
  respuesta rápida, no inventa links. Decir «dirección» en ese caso no cuenta como «recibimos sus datos».
- **Ya hizo otra compra:** si el comprador dice que ya compró de nuevo con la cantidad correcta y pregunta qué hace con
  esta, la IA le contesta que trabajan con la nueva y esta no tiene que pagarla, y deja en la nota «calificar esta
  No concretada · sin problema».
- **Factura:** si Mi IA dice que emites factura fiscal, la IA pide de una vez la razón social o nombre, el RIF o
  cédula y la dirección fiscal.
- **Mínimo de unidades (Mi IA):** si compró menos del mínimo que pusiste para productos baratos (ej. menos de 2 de un
  producto de menos de $3), la IA le dice que con esa compra MercadoEnvíos no activa el envío gratis y que debe volver
  a ofertar con el mínimo. Si dice que pagó otra cantidad («ya pagué 3»), le contesta lo mismo y el pago queda
  anotado en la nota (PAGO).
- **Buscar:** por comprador, nº de venta, producto o algo que se habló.

**Pestañas:** Por atender · Atendidas · Recordatorios · Pedir calificación · **Configuración**. Dentro de
**Configuración** (igual que en Preguntas): **Mi IA** (se abre primero), **Al recibir compra**, **Respuestas rápidas**, **Datos de
productos** (y «IA en prueba», solo para la plataforma). Mi IA y Datos de productos son **los mismos que en Preguntas**:
lo que guardas en un lado lo usan las dos IA. Las Respuestas rápidas de Mensajes son otras (llevan `{nombre}`, `{precio_bs}`…).

- **Al recibir compra (Configuración):** manda **hasta 2 mensajes** a cada venta nueva (a los pocos segundos, unos 10,
  después de los dos de ML; el segundo, unos segundos después del primero), una sola vez por venta, solo a ventas que
  entren desde que lo prendes. No se manda si la venta se canceló o si el comprador escribió primero (su mensaje queda en
  «Por atender»; en el historial sale «No se mandó» con el motivo). `{nombre}` = primer nombre del comprador.
  **Datos que se llenan solos** (también en los Recordatorios de pago): `{nombre}`, `{producto}`, `{precio}` = **total**
  de la compra en $ (todas las unidades y productos del carrito, con los descuentos de ML; en Colombia, en pesos),
  `{precio_bs}` = ese total × tasa BCV del día en que sale el mensaje y `{tasa_bcv}` = esa tasa. Si falta un dato (ej. no
  hay tasa del día), **esa línea no se manda**: nunca le llega al comprador un «{precio}» suelto. Al guardar avisa si
  escribiste una variable que no existe (ej. `{monto}`).
  MercadoLibre corta cada mensaje de más de **350 caracteres** sin avisar: si no te alcanza, toca **+ Agregar un
  segundo mensaje**. Se edita uno a la vez (al abrir uno se cierra el otro) y el campo crece con el texto.
  **Ver cómo llega** muestra la conversación como la ve el comprador. ML limita los mensajes seguidos sin respuesta:
  usa el segundo solo si hace falta; si ML lo rechaza, el primero igual llega y el motivo queda en el historial
  (**Últimos 7 días**, de a 20 por página). Lo configura un administrador.
- **Recordatorios de pago:** le recuerda el pago a quien compró y no ha concretado (1 vez al día a las 10:00, o 2
  veces: 10:00 y 17:00). Puedes poner otro texto para el último aviso. Si ya pagó, toca **Ya pagó, no recordar**.
  Los recordatorios salen cuando tocas **Traer pagos y guías** (Pagos ME), desde 4 horas antes de cada turno: así no se
  le recuerda a quien ya pagó. Nada se trae solo. Si no los traes, en la última hora del turno (12:00 o 19:00) se le
  manda solo a quien no tiene en el chat el aviso automático de ML con el número de guía (sale al pagar MercadoEnvíos) y
  nunca te escribió, como máximo 1 vez por compra; los demás esperan a que traigas los pagos.
  Se saltan las ventas canceladas y las conversaciones abiertas: el comprador te escribió y todavía no le contestas, o
  te escribió hace menos de 24 h. Si le contestaste y no volvió a escribir en 24 h, se le sigue recordando.
- **Pedir calificación:** cuando calificaste una venta como concretada y positiva y el comprador no te calificó
  después de 2 días, aparece para pedírsela. **Nada se envía solo:** revisas el texto y lo envías, una vez por
  venta. Arriba ves **una sola vez el mensaje que va** a cada comprador (con su nombre y el link de su venta) y
  **Cambiar el texto**; la explicación completa está en **¿Cómo funciona?**. Cada venta es un renglón (cuenta, comprador,
  producto), con su botón **Enviar** para mandarla sola: con **✎** ves o cambias el texto de esa venta y la puedes mandar con **Enviar solo esta**; con **✕** la
  sacas sin enviar nada. Dentro de cada bloque van agrupadas por plazo: **Último día para calificar** (abierto),
  **Quedan 2 o 3 días** y **Con más tiempo** (plegados: tócalos para abrirlos). La lista viene en dos bloques:
  - **Listas para enviar:** el comprador nunca te escribió (tus mensajes automáticos, como el de la guía, no cuentan), no hay nada que revisar. Con **Enviar las N** se las
    mandas a todas de una vez: confirmas en una línea (cuántas van por cuenta y cuánto tarda; el texto es el que ves arriba) y se envían de a
    una, espaciadas, en segundo plano: ves «Enviando 37 de 140» con una barra, puedes salir de la pantalla y sigue, y
    **Detener** frena lo que falta. Al terminar dice cuántas se enviaron y, si alguna no se pudo, cuál y por qué
    (siguen en la lista para enviarlas de nuevo). Si a alguna le cambiaste el texto con ✎, va con tu texto; si no
    quieres pedírsela a alguna, sácala antes con ✕. Solo una tanda a la vez por empresa: si otra persona ya la
    lanzó, ves ese mismo avance. Las cuentas que tienes ocultas (ojos) no se envían.
  - **Revisa antes:** el comprador te escribió después de comprar (💬). Ábrelo por si hubo un problema y envíala
    con **Enviar**, o todas juntas con su propio **Enviar las N** (te avisa que esos compradores escribieron, para que
    saques antes con ✕ los que tuvieron algún problema). Cada bloque se manda por separado.

**Problemas comunes:**
- *«MercadoLibre moderó el mensaje»:* ML bloqueó el texto (puede pasar con links externos, redes sociales o
  palabras como «pago fuera»). Reescríbelo. En los mensajes de una venta sí puedes poner un teléfono o un correo
  (en Venezuela ML los deja pasar); en las **Preguntas**, que son públicas, no.
- *Llegó al límite de MercadoLibre:* ML limita cuántos mensajes puedes mandar seguidos en una venta si el comprador
  no responde.

**Video:** «Mensajes».

---

## 6b. Redes (ícono de globos de chat, el primero del selector de espacios)

**Redes** es un espacio propio: el primer ícono del selector de arriba a la izquierda, antes de Inventario y Automatiza
(globos de chat; al pasar el mouse dice cuántos chats hay sin abrir, con un punto rojo si hay alguno). La pantalla se llama
«Redes» y tiene los chats. Lo trae el **módulo Chats** (se prende por empresa en Plataforma) y cada empleado necesita el
permiso **«Redes (WhatsApp, Instagram y Messenger)»**: los administradores lo tienen siempre; a un empleado hay que marcárselo en
Usuarios → Permisos (no viene por defecto).

- Junta en una sola bandeja los mensajes de **WhatsApp**, **Instagram** y **Messenger** de la empresa, por
  la **vía oficial de Meta**: llegan al momento y lo que se responde sale enseguida (✓ Enviado, o en rojo **No salió**
  con el motivo y **Reintentar** / **Descartar**).
- **Conectar:** botón **«Conectar con Facebook»** (hace falta el permiso «Conectar cuentas»). Facebook pide elegir las
  páginas y sus Instagram y aceptar los permisos; con varias páginas se toca **Conectar** en cada una. **Conectar otra
  página** y **Desconectar** son por página; al desconectar, los chats que ya están quedan.
- El Instagram tiene que ser **profesional** (empresa o creador), estar unido a su página y tener activado «Permitir
  acceso a los mensajes» (Instagram → Configuración → Mensajes → Herramientas conectadas).
- **Si no llegan mensajes**, Redes dice por qué:
  - **«Instagram no entrega sus mensajes»** (debajo de esa cuenta): tiene apagado el acceso. Se enciende en la app de
    Instagram: Configuración → Mensajes y respuestas a historias → Solicitudes de mensajes → Permitir acceso a los mensajes.
    El aviso se quita solo a los pocos minutos.
<!-- INTERNO (no sale en el manual ni en la Ayuda; solo SolucionesMC):
  - **«Marketplace detenido»** (arriba, solo con el módulo Marketplace): la PC está sin sesión de Facebook, con una
    verificación pendiente, en pausa o apagada. **Resolver** lleva a Publicaciones → Marketplace → Mensajes.
-->
- Meta deja responder hasta **24 horas** después del último mensaje del cliente; pasado eso sale el aviso de responder
  desde Instagram o Messenger. Si el cliente vuelve a escribir, se puede responder de nuevo en Redes.
- **WhatsApp:** botón **«Conectar WhatsApp»** (permiso «Conectar cuentas»): abre la ventana de Meta, donde se elige la
  empresa y el número. Se puede usar el número de la **app WhatsApp Business del celular**: sigue funcionando allá y los
  mensajes llegan también a Redes (etiqueta «también en el celular»; lo que se responde desde el celular aparece como
  «Desde el celular»). O un número nuevo, que queda solo en el sistema. **Desconectar** por número; los chats quedan.
- **Historial y contactos de WhatsApp:** al conectar el número del celular, Redes trae sus **contactos** (para ponerle nombre
  a los chats) y los **chats de los últimos 6 meses**, sin grupos. WhatsApp pregunta en el celular si se comparte el
  historial: hay que aceptar y dejar abierta la app unos minutos. La tarjeta muestra cómo va («Trayendo tus chats… 55 %»).
  Meta solo lo permite en las primeras **24 horas** y una vez: si falla sale el motivo con **«Volver a pedir»**; pasado ese
  plazo hay que desconectar y conectar de nuevo. Los chats traídos quedan en **Todos** (no en «Por responder») y no avisan
  por Telegram. De las fotos y audios, Meta solo entrega los de los últimos 14 días; los demás se ven en el celular. Para responder a uno de esos chats
  el cliente tiene que volver a escribir, o se le envía una plantilla. Al desconectar el número, sus contactos se borran.
- **Avisos de Meta sobre WhatsApp** (en la tarjeta y por Telegram a quien tiene el permiso de Redes): si Meta
  **desconecta** el número sale en rojo con el motivo (por ejemplo, el celular pasó unos 14 días sin abrir WhatsApp Business) y
  el botón **«Volver a conectar»**; si **limita** la cuenta o **rechaza, pausa o desactiva una plantilla**, sale el motivo
  y se quita con **«Entendido»**.
- **Respaldo de Meta:** El Comerciante Digital es **proveedor de tecnología de Meta** (negocio verificado y app aprobada el
  29-12-2026 para WhatsApp, Instagram y Messenger). La conexión es la oficial y nunca se pide la clave. No decir «Meta Business
  Partner»: es otro programa de Meta.
- **Conexiones** están en una línea arriba de la bandeja: cada red con un punto verde (bien), ámbar (hay algo que atender) o
  rojo (desconectada). El botón **«Conexiones»** abre las tarjetas para conectar, desconectar o sumar otro número o página.
- **Varios WhatsApp en el mismo panel:** en «Conexiones» toca **«Conectar otro número»**. Todos llegan a la misma bandeja y cada
  respuesta sale por el número al que escribió el cliente (debajo del cuadro dice «Sale por…»). Con **«Poner nombre»** cada
  número puede llamarse como quieras (ej. Ventas, Soporte; opcional, hasta 30 letras, solo lo ve tu equipo): ese nombre sale en
  la lista de chats, en el filtro y en los avisos de Telegram. Sin nombre se ve el teléfono. El filtro permite ver un solo
  número. Reconectar conserva el nombre; desconectar lo borra. Si un cliente escribe a dos números, son dos chats. Las
  plantillas son de cada cuenta de WhatsApp: al enviar una a un teléfono nuevo se elige desde qué número sale.
- **Buscador:** encuentra por nombre, teléfono o por lo que se dijo en un mensaje, en **todos** los chats, también los viejos.
  La lista muestra los **300 chats más recientes de cada red** (y todos los que están por responder); los demás salen con el
  buscador. Cada chat muestra sus últimos 500 mensajes.
- **«Marcar atendido»:** saca un chat de «Por responder» sin enviar nada (por ejemplo, si el cliente solo dijo «gracias»).
  Si vuelve a escribir, regresa solo. **«Dejar por responder»** hace lo contrario, para no olvidarlo.
- **Respuestas rápidas:** botón «Respuestas rápidas» o escribir **«/»** y parte del nombre. Al tocarla queda en el cuadro para
  revisarla; no se envía sola. {nombre} se cambia por el primer nombre del cliente. Son propias de Redes (no las de Preguntas
  o Mensajes de MercadoLibre). Se crean con «+ Nueva» y para eso hace falta el permiso «Configurar automatizaciones».
- **Borradores:** lo que se deja escrito sin enviar se queda en ese chat al abrir otro (dice «Borrador» en la lista), mientras
  no se cierre la pestaña.
- **Fotos, audios, videos y archivos** que manda el cliente se ven dentro del chat. El sistema no guarda copia: se los pide a
  Meta, que los conserva un tiempo limitado; si ya no están, lo dice y se ven en la app del celular. Desde Redes todavía
  no se envían fotos: solo texto.
- **Tiempo para responder:** debajo del cuadro dice hasta qué hora se puede responder, y en la lista sale en rojo «Quedan 2 h»
  cuando faltan menos de 6 horas. En lo enviado por WhatsApp se ve ✓ Enviado, ✓✓ Entregado o ✓✓ Leído, y quién respondió.
- **«Abrir en WhatsApp»** abre ese chat en la app, útil cuando ya pasaron las 24 horas.
- **Plantillas de WhatsApp** (WhatsApp → Plantillas): pasadas **24 horas** sin mensaje del cliente, WhatsApp solo deja
  escribirle con una **plantilla aprobada por Meta**. Se crean ahí (nombre en minúsculas, tipo Servicio o Promoción, texto
  con {{1}}, {{2}}… para los datos que cambian y un ejemplo de cada uno); Meta las revisa, normalmente en minutos (En
  revisión → Aprobada o Rechazada con el motivo). En un chat de WhatsApp con la ventana cerrada aparece el selector de
  plantillas en lugar del cuadro de texto; también se puede **escribirle a un número** nuevo con una plantilla. Crear
  plantillas pide el permiso «Configurar automatizaciones».
- Filtros: **Por responder / Todos** y, con más de una red, un selector para ver una sola.
- Aviso por **Telegram** de cada mensaje nuevo (si la persona lo tiene activado en Mis avisos), con el botón
  «Responder en el sistema» que abre ese chat en Redes.
<!-- INTERNO (no sale en el manual ni en la Ayuda; solo SolucionesMC):
- Con el **módulo Marketplace** (solo SolucionesMC), los chats de Marketplace también aparecen en Redes con su etiqueta;
  la PC de Marketplace se sigue manejando en Publicaciones → Marketplace → Mensajes. Sin ese módulo, Redes no muestra
  nada de Marketplace.
-->
- La empresa de demostración entra directo a Redes al iniciar sesión.

## 7. Stock (Automatizaciones → Stock)

*Cómo lo pregunta la gente:* agotado, sin stock, reponer, actualizar stock en ML, pausadas, reactivar publicación, por agotarse.

Lo que vendiste en los últimos 30 días y se **agotó** o está **por agotarse** en MercadoLibre, por variante.

- **Agotadas / Por agotarse:** el límite de «por agotarse» lo eliges tú (por defecto, menos de 3) con **✎ cambiar
  límite**, junto a esa pestaña. Escribe el stock nuevo en cada fila y abajo aparece la barra **Actualizar en
  MercadoLibre (N)**: solo cambia la cantidad disponible, nada más. En Pausadas, al marcar aparece **Reactivar**.
- La **ⓘ** junto al título explica cómo cuenta (30 días, aviso de 7 días, revisión cada hora); arriba dice cuándo se revisó
  (al tocarlo abre ↻ Actualizar).
- **Pausadas:** publicaciones pausadas a mano (o por ML al quedar en 0). Márcalas y toca **Reactivar en
  MercadoLibre** (o ▶ en cada una).
- **Cada fila (con Inventario):** a la derecha, siempre **inventario N** (lo que hay en tu inventario) y, si conviene
  subir el stock en ML, **sugerido X** (al tocarlo lo escribe como stock nuevo). Debajo, **hace 17 h / hace 2 días / hace 40 min**:
  desde cuándo está agotada, por agotarse o pausada.
- **No hay para reponer:** deja de avisar de ese producto hasta que lo repongas y vuelva a agotarse.
- **Llegó mercancía (con Inventario):** arriba de Agotadas y de Pausadas, un **desplegable cerrado** («▸ Llegó mercancía ·
  N») con las publicaciones en 0 o pausadas cuyo producto recibió mercancía después de agotarse o pausarse (compra o
  importación recibida, entrada o ajuste hacia arriba, en 14 días; no lo que vuelve de una venta corregida o anulada),
  aunque las hubieras quitado con «No hay» o «Quitar». **No suma** al número de la pestaña ni del menú: la lista del día
  sigue siendo lo que se agota. Al abrirlo, cada una dice «Llegó mercancía hace … · OC-…», se activa como siempre o con
  **Ahora no** sale hasta la próxima entrada. **Ver en Mis publicaciones →** abre el filtro «Para activar» (cada variante
  y cada cuenta como está en ML).
- **Revisar ya:** con **↻ Actualizar** (arriba, junto a la campana), línea Publicaciones y stock (relee si pasaron 2 minutos). Además se revisa sola cada hora.
- Si la empresa lleva Inventario, cada fila muestra cuánto tienes en inventario y un botón «usar» para ponerlo
  como stock nuevo, y arriba el botón **Comparar con inventario →**: aquí ves **lo que dice MercadoLibre**; compararlo
  con tu inventario y arreglarlo en un clic está en **Publicaciones → Stock vs inventario** (dos pantallas a propósito).
- «MercadoLibre la frenó (en revisión)»: ML la tiene en revisión; hay que verla en MercadoLibre.
- **📦 En Full (Colombia, 09-12-2026):** en Full el stock es lo que hay en la bodega de MercadoLibre y solo cambia
  cuando envías mercancía a Full, así que el sistema no ofrece cambiarlo («Lo repone ML») ni lo intenta en los cambios
  en lote: avisa «Está en Full». En Venezuela no existe Full y nada cambia. Desde el 12-12-2026: muchas publicaciones en
  Full tienen **también stock en tu depósito** (en MercadoLibre: «En tu depósito: … | En Full: …»). En Stock la fila
  «📦 En Full» tiene la casilla **Depósito**: lo que escribes cambia el stock de tu depósito; el de Full no se toca
  (lo maneja ML). Si la publicación está **solo en Full** (sin depósito), avisa «Está solo en Full» y no cambia nada;
  si tiene varios depósitos, pide hacerlo en MercadoLibre. Antes de cambiar, el sistema le pregunta a ML si está en
  Full aunque la fila no estuviera marcada.
- **Lectura de publicaciones (12-12-2026):** MercadoLibre dejó de permitir leer varias publicaciones a la vez
  (desde el 11-12). El sistema las lee de a una; las revisiones de Stock y del catálogo pueden tardar un poco más
  en cuentas con muchas publicaciones, pero no se saltea ninguna (las que ML no deja leer quedan como estaban y se
  anotan en el registro).

**Video:** «Calificaciones y Stock».

---

## 7b. Publicaciones (Inventario → Publicaciones)

*Cómo lo pregunta la gente:* editar publicación, cambiar precio en ML, cambiar fotos, características, ficha técnica, descripción, variantes, pausar publicación, cambiar precios a muchas, subir precios en lote, pie de descripción, encabezado, condiciones de compra, plantilla de descripción, cambiar la info de abajo de la descripción en todas.

Todo lo de tus publicaciones de MercadoLibre en un solo menú, con pestañas ordenadas por trabajo (18-11;
cada una aparece si tu empresa y tu usuario la tienen). Al tocar **Publicaciones** en el menú se abre la primera:
- **Mis publicaciones** (antes «Editar»; viene con el Inventario; permiso **Publicaciones (editar en MercadoLibre)**):
  la lista de todas tus publicaciones, como en ML. Cada fila lleva una **etiqueta corta solo si algo pide atención**:
  - **«N disp. ✎»** y **«N variantes»** (en las que puedes editar): abren **Cambiar stock** ahí mismo, con un cuadro por
    variante; lo que pones va directo a ML (por ejemplo, dejar en 0 la variante que se agotó sin entrar a la publicación).
    La flecha **→** abre la publicación.
  - **Activa · Pausar** / **Pausada · Activar** (siempre): el estado en ML; al tocarlo pide confirmar y la pausa o la
    activa. Pausada desde aquí queda «pausada a mano» (el stock automático no la reactiva). Para varias: elígelas y
    abajo **Pausar** o **Activar** (van por la cola, con el avance abajo a la derecha y en Historial de tareas; las que ya estaban así no se tocan; solo se activan las
    que tienen stock en ML).
  <!-- INTERNO (en prueba solo SolucionesMC VE, módulo duplicar_publicaciones; 29-12):
  - **Duplicar en otra cuenta** (Venezuela; permiso **Publicaciones**): copia publicaciones a otra cuenta conectada. Con el
    filtro **«Que faltan en…»** se ven solo las que todavía no están en esa cuenta (se compara producto vinculado, SKU y título).
    Se eligen, se toca **Duplicar** y en una sola ventana se elige la cuenta, el precio (igual o ±%), el stock (1, igual u otra
    cantidad) y se corrige el título o el precio de cada una. Lo que ya está allá sale sin marcar. Antes de crear, se
    comprueba con MercadoLibre si las acepta: si a la original le falta un dato que hoy es obligatorio (por ejemplo «Tipo de
    producto»), se elige en la misma lista y con un toque se pone en las demás que lo necesiten; va solo en las copias, la original no
    cambia. Si no la aceptaría por otro motivo, sale sin marcar y dice cuál. Se copian fotos, categoría,
    características, variantes, garantía, envío, video y descripción; quedan **pausadas** y vinculadas al mismo producto. No se
    copian ventas, visitas, opiniones, preguntas, promociones ni vehículos compatibles; las de catálogo no se duplican. Hasta 50
    por vez y 100 por día en cada cuenta. Al terminar dice cuáles no se pudieron y por qué, y **Revisar copias** las deja solas
    en la lista. Las copias llevan la etiqueta **«Copia nueva · por activar»** (con enlace a la original) y salen juntas en el
    filtro **Copias por activar**; se quita sola al activarlas, y **Ya la revisé** la quita sin activarla. Si el sistema se corta al crear una, no la repite: avisa que hay que buscarla en la cuenta.
  -->
  - **Modo vacaciones** (botón arriba, junto a los filtros; Venezuela y Colombia; permiso **Publicaciones**): pausa de una
    vez **todas las publicaciones activas** de las cuentas que elijas y recuerda cuáles eran. Al volver se reactivan **solo
    esas**; las que ya estaban pausadas siguen pausadas. Tú decides cómo volver: **a mano** («Reactivar ahora», cuando
    quieras) o **en una fecha y hora** (se puede poner, cambiar o quitar mientras dura; hora de tu país). Mientras dura sale un aviso
    amarillo por cuenta con desde cuándo, cuántas hay pausadas y cuándo vuelve. Durante ese tiempo el sistema no activa ni
    sube el stock de ninguna publicación de esa cuenta (ni con Igualar, Cambiar stock o Activar): lo dice en pantalla. Va por la cola,
    unas 60 por minuto. Lo que no se pudo pausar o activar (sin stock, en revisión…) sale con su motivo en **Ver cuáles** y se repite
    con **Reintentar**. **Solo Colombia:** eliges **qué
    pausar**. **Solo lo que despacho yo** (viene marcada): se pausan las que despachas tú; las de Full siguen activas y venden lo
    que está en Full, y si alguna también tiene stock en tu depósito, ese pasa a 0 para que no te caiga una venta (el sistema
    guarda cuánto había y al volver lo repone igual; el stock de Full y tu inventario no se tocan; si durante las vacaciones le
    cargaste stock a mano, no se pisa). **Todo, también las de Full**: se pausan todas y no se toca ningún stock. La ventana dice
    cuántas de cada una antes de confirmar. Si de alguna no se pudo saber, sigue activa y sale en **Ver cuáles**. En Venezuela no hay Full: se pausan todas. MercadoLibre no deja responder preguntas en publicaciones pausadas: responde las pendientes antes. Las ventas ya hechas
    siguen igual. Si tu empresa no tiene Mis publicaciones, el botón está en **Stock vs inventario**.
  - **Para activar** (filtro, con Inventario): las publicaciones que tienen con qué venderse y no lo están — vinculadas
    a un producto con inventario y **pausadas**, **en 0**, con **alguna variante en 0** cuyo producto sí tiene (llegaron unas
    variantes y otras no), o **recién llegadas** (su producto recibió mercancía en los últimos 14 días). Primero las
    pausadas o en 0. Cada fila dice **«Inventario N»** (con variantes, la suma y cuántas son) y **«llegó hace…»**: pones el
    stock con «N disp. ✎» y la activas con **Pausada · Activar** (o eliges varias y **Activar** abajo; ML solo activa las
    que tienen stock). Al **recibir o finalizar una compra o importación**, o cargar una entrada en el inventario, si algo
    pausado o en 0 ya tiene inventario sale el aviso **«Entró mercancía · Ver y activar →»** (abajo a la izquierda), que abre
    esta lista con el filtro puesto.
  - **Stock distinto** (ámbar) o **Vende de más** (rojo): el stock de ML no coincide con tu inventario (la misma cuenta
    de Stock vs inventario). Dice la diferencia (ML X · inventario Y, o cuántas variantes no cuadran; el detalle al
    pasar el cursor). Solo avisa: al tocarla abre **Stock vs inventario** con ese producto, donde se analiza y arregla.
  - **Sin vincular**: activa con stock y sin producto. Lleva a **Vincular** con esa publicación.
  - **Sin peso** (Venezuela): su producto no tiene peso. Lleva a **Pesos y envío gratis**.
  - **En promo** (Venezuela): está en una promoción (según la última lectura de Promociones). Al pasar el cursor dice
    en qué campañas; al tocarla abre **Promociones** buscando esa publicación.
  - **Muchas visitas, pocas ventas** (20-11-2026): al menos 100 visitas en los últimos 30 días y menos de 1 venta cada
    100 visitas. Mucha gente la mira y casi nadie compra: revisa el precio, las fotos o el título. Al pasar el cursor dice
    cuántas visitas y ventas tuvo.
  **Visitas:** debajo del título de cada publicación sale **«N visitas/mes»** (las de los últimos 30 días). Se traen de
  MercadoLibre **una vez al día**; las ventas salen de las ventas de ML que ya tiene el sistema. Las recién publicadas
  o las que todavía no se leyeron no muestran el número.
  **Al día:** la lista es una copia del catálogo de ML (se relee sola **cada hora**, junto con la revisión de stock, o ya con
  **↻ Actualizar** (arriba, junto a la campana)). Cuando llega una venta nueva, se relee al momento **solo la publicación vendida** (su stock y
  si ML la pausó al quedar en 0) y con esa misma lectura quedan al día Mis publicaciones, Stock vs inventario y
  **Automatizaciones → Stock** (cada lectura de ML se aprovecha para todas). Lo que cambies directo en ML sin vender
  aparece en la próxima relectura. Al abrir una publicación, el editor la lee en vivo.
  Arriba, los filtros con su número (**Stock distinto · Sin vincular · Sin peso · En promo · Muchas visitas, pocas ventas**) muestran solo lo que hay
  que arreglar. Cada etiqueta sale solo si tienes permiso para esa pantalla. Arriba a la derecha: **Vincular** y
  **Pesos y envío gratis** (con lo que falta: publicaciones activas con stock sin producto, el mismo número que el filtro «Sin vincular»; al pasar el cursor, cuántos colores/modelos) y **Textos de descripción**. Tocar la fila abre
  el editor (ver abajo).
- **Promociones** (ver abajo).
- **Stock vs inventario:** el stock que muestra cada cuenta de ML contra tu inventario, con sus grupos y arreglos en lote.
<!-- INTERNO (no sale en el manual ni en la Ayuda; solo SolucionesMC):
- **Marketplace** (pestaña de Publicaciones; por ahora solo SolucionesMC, módulo «Marketplace de Facebook» en Plataforma):
  llevar publicaciones de MercadoLibre a **Facebook Marketplace**. Facebook no deja publicar en Marketplace desde otros
  sistemas, así que se usa el **Asistente de Marketplace**, una extensión de Chrome que va en el Chrome donde está abierta
  la sesión de Facebook (se instala desde la misma pantalla: «Cómo instalarlo», zip + chrome://extensions → Modo de
  desarrollador → Cargar descomprimida). Pasos: **Llevar una publicación** (busca por título o código; solo activas con
  stock que todavía no están) → se arma el **borrador** con el título, el precio, la descripción (sin el encabezado y el pie
  guardados de ML, si la publicación los tiene separados) y hasta 10 fotos de ML → **Editar** (cambiar todo, quitar u ordenar
  fotos; cada campo tiene **Copiar** para hacerlo a mano sin la extensión) → **Abrir en Facebook y llenar**: abre «Crear
  artículo» en otra pestaña y llena título, precio (entero: Facebook no usa decimales), descripción y fotos; en Facebook sale
  un recuadro con lo que llenó y lo que no. La persona elige **categoría y estado**, revisa moneda y ubicación y toca
  **Publicar**: el asistente nunca publica solo. Después, **Ya lo publiqué** (con el enlace de Facebook, opcional). Si una
  publicada se **agota en ML** (sin stock, pausada o cerrada) sale arriba en rojo para quitarla en Facebook → **Ya la quité**.
  Filtros: Por publicar · Publicadas · Quitadas; una quitada se puede **Volver a llevar** (se rearma desde ML).
  **Mensajes** (arriba, junto a Publicar): los chats de Marketplace para responder desde el sistema. Facebook tampoco deja
  leer ni responder Marketplace desde afuera, así que una **PC de Marketplace** (un Chrome con la sesión de Facebook y el
  Asistente 0.2.6 o más nuevo, que nadie use; con uno más viejo la tarjeta de la PC avisa en rojo que hay que
  actualizarlo, porque no trae los chats sin leer) se conecta con **«Conectar este Chrome»** abierto en esa misma PC (una sola PC
  por empresa; conectar otra desconecta la anterior). Cada 30 s le pregunta al sistema; cada ~4 min lee la bandeja de
  Marketplace (pestaña Venta) y abre, de a uno, con pausas y con la pestaña de Facebook al frente, los chats con algo que el
  sistema todavía no trajo (hasta 5 por vuelta; el que no se pudo abrir se reintenta en la vuelta siguiente y la tarjeta
  dice cuáles no se pudieron leer y por qué, con clic para abrir ese chat; Facebook carga solo los ~23 chats de arriba, así que para un chat pendiente que quedó más abajo la PC baja por la lista hasta encontrarlo, y si tras 3 vueltas no aparece deja de reintentarlo y queda en rojo «Ya no se reintenta») para traer sus mensajes; **Revisar ahora** la hace leer ya. La línea **Ahora** de la tarjeta muestra qué está haciendo la PC mientras trabaja («Pedido enviado · la PC lo toma en menos de 30 s» → «Leyendo la bandeja…» → «Abriendo el chat de X (1 de 2)…» → «✓ Listo: …»; al responder, «Escribiendo la respuesta a X…» → «✓ Respuesta enviada a X» o «✗ No salió…») y se actualiza sola cada pocos segundos (Asistente 0.2.6). Lo que se responde aquí queda **En cola** y la PC lo escribe y lo envía en
  Facebook (uno por vez, con pausas de persona), confirma que salió (**✓ Enviado**) o lo deja en rojo **No salió** con el
  motivo (**Reintentar** o **Descartar**; una que se estaba enviando y no se confirmó en 5 min queda en rojo para revisar
  en Facebook antes de reintentar, así no sale dos veces). **Nunca responde sola.** Filtros: Por responder (el último
  mensaje es del comprador, o hay una que no salió) · Todos; punto azul = mensaje nuevo sin abrir en el sistema. Aviso por
  Telegram de los mensajes nuevos (a quien puede editar publicaciones y tiene «Mensajes» prendido en Mis avisos; uno cada
  10 min por chat). Si Facebook pide **verificación, captcha o iniciar sesión**, la PC **se detiene** (nunca lo intenta
  resolver), avisa aquí en rojo y por Telegram, y sigue cuando alguien lo resuelve en la PC y toca **«Ya lo resolví»**.
  También **Pausar / Reanudar** y **Desconectar**; si la PC no responde en 15 min sale «La PC no responde» (lo escrito
  queda en cola). **Chrome se abre solo:** la PC de Marketplace es la misma de Pagos ME, y su programa (el de la
  descarga de Pagos ME, 1.3.9 o más nuevo) cuida también Marketplace: si el asistente lleva 2 minutos sin dar señal, abre
  Chrome con el perfil que tiene el Asistente de Marketplace y lo deja abierto (el asistente abre solo su pestaña fija de
  Facebook). Como mucho una vez cada 10 minutos; después de 3 intentos sin que vuelva la señal deja de insistir hasta que
  vuelva, y lo anota en su registro. No lo abre si está pausada, si Facebook pidió sesión o verificación, o si la PC nunca
  se conectó.
  **Instagram y Messenger de la página (11-12-2026, en prueba solo SolucionesMC; desde el 14-12 también en el espacio
  «Redes», ver §6b):** en la misma bandeja, con una etiqueta
  por red (Marketplace · Instagram · Messenger) y un filtro «Todas las redes» cuando hay más de una. Se conectan con
  **«Conectar con Facebook»** (hace falta el permiso «Conectar cuentas»): Facebook pide elegir las páginas y sus Instagram
  y aceptar los permisos; con una sola página se conecta sola, con varias se toca **Conectar** en cada una que se quiera
  usar (se pueden conectar **varias**, p. ej. una por marca; cada chat dice por qué cuenta llegó, «Instagram · @cuenta», y
  la respuesta sale por esa misma cuenta). **Conectar otra página** y **Desconectar** son por página. El Instagram tiene que ser
  profesional, estar unido a la página y tener activado «Permitir acceso a los mensajes». Es la **vía oficial de Meta**:
  los mensajes llegan al momento (sin PC ni extensión) y la respuesta sale enseguida (✓ Enviado o en rojo **No salió**
  con el motivo de Meta y **Reintentar**). Lo que se responde desde la app de Instagram, Messenger o Meta Business Suite
  también aparece, sin repetirse. Meta deja responder hasta **24 horas** después del último mensaje del cliente: pasado
  eso, en vez del cuadro de respuesta sale el aviso de responder desde Instagram o Messenger. Aviso por Telegram igual que
  Marketplace (dice la cuenta). Desconectar una página deja de recibir sus mensajes; los chats que ya llegaron quedan. Se leen los mensajes que Facebook muestra al abrir el chat (los últimos); las fotos llegan como «Una
  imagen adjunta».
-->
- **Precio vs sistema** (Venezuela; por ahora solo SolucionesMC, módulo «Precio vs sistema» en Plataforma): el precio de
  lista de cada publicación vinculada en ML (en dólares, sin la promoción) contra el **precio del sistema** = el «Precio
  con exceso ML» del producto calculado hoy (costo × recargo × exceso), **sin descuento** (el descuento lo ponen las
  promociones). Grupos: **Más barato en ML**, **Más caro en ML**, **Bien** (diferencia de 1 % o menos) y **Sin comparar**
  (falta costo o categoría, otra moneda, o sus variantes son productos con precios distintos: en ML la publicación
  tiene un solo precio). Combo («trae N u.»): el precio del sistema es N × el del producto. Filtros por estado de la
  publicación (por defecto **Activas**; también Pausadas o Activas y pausadas: los números de arriba siguen ese filtro),
  cuenta, con/sin promo y búsqueda; orden por mayor diferencia (% o $) o nombre. Elige las publicaciones y **Poner precio del sistema**:
  muestra antes → después y va por la cola (60 por minuto, el avance abajo a la derecha; la lista se actualiza sola mientras
  dura y las que quedan bien salen de la lista); el servidor recalcula el precio
  al mandar. La casilla general (arriba de la tabla; en el celular «Elegir todas») y «Elegir las N de este filtro» no toman las que están en promo, los combos ni las «No sincronizar» (esas se
  eligen a mano). **En promo:** avisa que pierden TODAS sus promociones: primero se sacan de cada una, después se cambia
  el precio (si alguna no sale, el precio no se toca). Quedan en **Por restaurar**: arriba sale un aviso corto con la cantidad y «Ver cuáles» abre la lista con las promociones que
  tenían, hasta volver a esa campaña o tocar «Ya la revisé»; se eligen (o «Elegir todas») y **Abrir en Promociones (N)** las abre TODAS juntas allá para meterlas de nuevo
  (revisa el descuento: el precio cambió). **Volver a leer de ML** trae los precios de ML al momento. Tocar el **producto**
  abre su ficha en Productos (pestaña nueva) y tocar el **precio en ML** abre la publicación encima de la lista, sin salir.
- **Vincular** y **Pesos y envío gratis** (antes en «Preparar»): se abren desde los botones de Mis publicaciones o
  desde sus etiquetas; estando ahí, «← Mis publicaciones» vuelve. Quien no tiene Mis publicaciones los ve como pestañas.
- **Historial de tareas** (enlace a la derecha): lo que se mandó a MercadoLibre en segundo plano. Mientras algo se
  está enviando, el avance sale abajo a la derecha de cualquier pantalla (también lo de Stock vs inventario cuando
  son más de 10 publicaciones).
- **Promociones** (Venezuela, viene con el Inventario): campañas de ML y hasta dónde puede bajar el precio sin perder el envío gratis
  (desde el 18-11 revisa también a quien lleva varias: cada cantidad de 2 a 20 unidades, no solo 2 y 3). La
  columna **Rentabilidad** es lo que te queda al precio de la promo ÷ lo que te costó el producto (como en Productos);
  **Rentabilidad mínima** (20 % por defecto) marca en naranja las que quedan por debajo y las filtra con «Rentabilidad < X %».
  **Varias de una vez:** pega en el buscador varios números de publicación (con o sin MLV, separados por espacio, coma
  o línea; p. ej. los que copias de Reponer) y salen exactamente esas; elige todas y **Agregar a una campaña…**. Si
  alguno no aparece (otra cuenta, pausada o ya no existe), arriba dice cuántos y cuáles.
  Campañas propias: **Editar** cambia la fecha de fin (máx. 31 días desde que empezó; una vencida ya no se puede editar).
  **Pausar** les quita el descuento a todas sus publicaciones sin borrar la campaña y recuerda cuáles eran (va a la cola: se puede seguir trabajando o pausar otra; avance abajo a la derecha y en Publicaciones → Historial de tareas); **Reanudar**
  las vuelve a poner con el mismo %. **Renovar** (vencida o por vencer en 3 días) crea una campaña nueva desde hoy con
  el mismo nombre y % y propone las mismas publicaciones. **Borrar campaña** la quita para siempre (primero les quita el
  descuento). Por Telegram avisa 3 días antes de que venza una campaña propia.
  **Tus campañas vencidas** (22-11): cuando una campaña propia vence, ML deja de mostrarla, pero el sistema la guarda en
  una sección plegada con su nombre, %, fechas y cuántas publicaciones tenía. **↻ Volver a crear** es Renovar: campaña
  nueva desde hoy con el mismo nombre y % y después eliges cuáles de sus publicaciones entran (con las protecciones de
  siempre). **Quitar de la lista** la oculta (no toca ML). Las que **borras** a mano no aparecen ahí.
  **Filtros** (22-11, más simples): **Todas · En promoción · Sin promoción · ⚠ Para revisar**. «Para revisar» junta las
  que tienen algún problema y abre debajo solo los que tienen algo, del más urgente al menos: La promo quita el envío,
  Cobro a destino, La promo quita ZOOM, Rentabilidad < X %, Más del doble de lo habitual y Sin peso (cada uno explica
  para qué es al pasar el cursor). Ya no está «Pueden entrar» (casi todas pueden entrar a alguna campaña).

**Editar** sirve para cambiar tus publicaciones **sin entrar a ML**, con una pantalla parecida a la de ML.

- **Buscar:** por título, SKU o número (MLV…), por cuenta y activas/pausadas. Toca una para abrirla. Pega **varios
  números** (con o sin MLV, separados por espacio, coma o línea) y salen exactamente esas, para activarlas o pausarlas
  juntas; si alguno no aparece, arriba dice cuántos y cuáles.
- **↻ Actualizar** (arriba, junto a la campana): trae ya las publicaciones nuevas o recién reactivadas. Sin tocarlo,
  la lista se refresca sola cada hora, por eso una recién publicada puede tardar un poco en aparecer.
- La pantalla trae lo que hay **ahora mismo** en MercadoLibre:
  - **Título:** solo se puede cambiar si la publicación **no tiene ventas** (regla de MercadoLibre).
  - **Precio, stock y estado** (activa / pausada). Debajo del precio ves la comisión de ML estimada (la de Ajustes) y
    lo que te queda antes del envío y del costo.
  - **Variantes:** el nombre de cada variante (ej. color «Rojo»), su stock y **sus fotos**: cada variante tiene las
    suyas (subir, ordenar, quitar, o traer una de otra variante con «De otra variante»). Hasta 10 por variante y 12
    distintas entre todas (lo que permite ML); las de la publicación se arman solas. No se crean ni se borran
    variantes desde aquí. Con variantes, el precio es el mismo para todas.
  - **Fotos** (sin variantes): cambiar el orden (la primera es la portada), quitar y **agregar** (JPG, PNG o WEBP,
    hasta 12).
  - **Características principales** (las que pide ML, * = obligatoria) y **secundarias** («Ver todas» para completar
    las vacías). Si vacías una que tenía valor, queda como «No aplica».
  - **Descripción en 4 partes:** **encabezado** (arriba), **descripción del producto** (lo de esta publicación),
    **condiciones de compra** (envíos, montos mínimos, pagos, garantía, cambios…) y **pie** (abajo: ubicación,
    horario…). Encabezado, condiciones y pie son **textos guardados** que se eligen de una lista; al lado están
    **Editar texto** (lo abre en Textos guardados, en otra pestaña) y **Quitar** (lo saca de esta publicación); a ML
    va todo junto, en ese orden. **Vista previa** muestra cómo queda en ML. Si hay caracteres que ML no
    acepta (emojis, símbolos raros) avisa y **Quitarlos** los saca; se permiten letras, números y signos básicos
    (# * - + / . , : ;). También avisa si parece que hay un teléfono, correo o link. **Pasar el final a condiciones o pie…** (o el
    inicio a encabezado) convierte ese pedazo en un texto guardado para usarlo en otras publicaciones.
- **Revisar y guardar:** antes de mandar ves cada cambio **antes → después**. Solo se manda lo que cambiaste.
  Si MercadoLibre rechaza algo, te dice qué y por qué; lo demás queda guardado.
- **Cambios hechos desde el sistema:** cada cambio queda anotado (quién, cuándo, qué y si ML lo aceptó).

**Cambiar muchas a la vez:** en la lista marca las que quieras (o «Elegir esta página» y después «Elegir las N de
esta búsqueda», hasta 3.000; activas y pausadas). Abajo aparece la barra:
- **Encabezado, condiciones o pie:** elegir qué parte y qué texto guardado poner (o **quitarlo**) y tocar Aplicar. El
  sistema decide solo en cada publicación: si ya tiene esa parte (aunque sea una versión vieja escrita a mano y un poco
  distinta), la **reemplaza**; si no tiene, la **agrega**. Nunca queda repetida. Al terminar muestra el resultado:
  cuántas se actualizaron, cuántas ya lo tenían y cuáles no se pudieron (con el motivo en «Ver el detalle»).
- **Cambiar precios:** subir o bajar un %, sumar o restar un monto o poner un precio fijo, con redondeo (entero o
  terminado en ,90). Muestra la tabla **antes → después** de cada una y recién ahí se confirma.
- Se manda a ML **en segundo plano** (hasta unas 60 por minuto) aunque cierres la pantalla; abajo a la derecha sale el avance. Lo que salió bien, lo
  saltado y los errores se ven en la pestaña **Tareas** (Inventario → Publicaciones, al lado de Promociones); ahí también se puede cancelar lo
  que falta.

**Textos de descripción** (botón al lado de los filtros): los encabezados, condiciones de compra y pies guardados, cada uno **para una cuenta o
para todas**. La descripción en ML va en 4 partes y en este orden: 1 encabezado, 2 descripción del producto (la de cada
publicación), 3 condiciones de compra y 4 pie. **Ver ejemplo** abre una ventana con las 4 partes marcadas con su color
(«Aquí va el encabezado»…; si ya guardaste uno, muestra el tuyo) y **Usar este ejemplo** lo carga para editarlo. Una
sección vacía ofrece «Empezar con un ejemplo» y un texto nuevo vacío, «Cargar un ejemplo». Al **editar** uno que ya usan publicaciones, se puede marcar «Actualizarlo también en MercadoLibre» y
se cambia en todas las que lo usan (activas y pausadas). **Detectar textos repetidos:** «Leer descripciones» de una
cuenta (solo lee, tarda unos minutos) y «Buscar repetidos» muestra los finales (o inicios) que ya están iguales en
muchas publicaciones, para guardarlos con un clic. Al guardar un texto, las descripciones que ya lo tienen igual
quedan separadas solas. Borrar un texto no cambia nada en ML.

---

## 8. Pagos ME (Automatizaciones → Pagos ME) · Venezuela

*Cómo lo pregunta la gente:* MercadoEnvíos, Mercadoenvios, el portal, pagos de envío, comprobantes, el programa, el vigilante, la extensión, Asistente de envíos, código de conexión, traer pagos, verificar pagos, banco, estado de cuenta.

Trae **solos** los pagos de MercadoEnvíos (con su comprobante) y las **guías**, desde el portal de MercadoEnvíos,
para que verifiques los pagos de corrido y despaches.

**Registrar las ventas una tras otra (con inventario, Venezuela y Colombia; 01-01-2027).** En **Por confirmar** (o Pagos ME) toca
registrar la primera: la ventana dice por dónde vas («3 de 25»). Revisa la venta y toca **Procesar y siguiente**: queda registrada,
baja el stock y se carga la próxima **en la misma ventana**. Sale «✓ Registrada la venta…» con **Ver** para abrirla.
- **← →** pasan a la anterior o a la siguiente sin registrar: la que saltas queda en la lista.
- **Fíjate:** arriba avisa lo que pide atención: varias unidades, pack o kit, variante, nota o que el comprador escribió.
- Si compró algo que no está en la venta, avisa antes de procesar. Sin stock no deja procesar: ajústalo o salta.
- **Venezuela con verificación de pagos:** primero marca **✓ Pago correcto**; la cadena recorre las que tienen pago.
- **Colombia:** ya no hace falta pasar por el detalle: las Flex quedan Procesadas (esperan el Excel) y las demás, Descargadas.
- Al salir dice cuántas registraste y cuántas faltan, con **Seguir**. **Guardar borrador** la guarda sin procesar y pasa a la próxima.

**Dónde se verifica (21-11): una lista, dos puertas.** **Sin inventario**, en Pagos ME (pestaña Ventas). **Con
inventario**, la MISMA lista está en dos lugares: en **Pagos ME** (menú de Automatiza, como siempre) y en **Ventas → Por
confirmar**. Lo que hagas en uno aparece en el otro. En Pagos ME, **Registrar venta** abre ahí mismo el formulario de
Ventas (sin cambiar de espacio): la venta queda en Ventas y se descuenta del stock. La primera vez sale un aviso que lo
explica. (Solo la empresa que registra sus ventas en el sistema —módulo de Despachos desde Ventas— tiene la lista
únicamente en Ventas: la conexión se abre con **⚙ Conexión** en la línea de Pagos ME de Por confirmar y el historial con
**Historial de pagos ME**, justo debajo. El historial muestra los últimos 30 días; **al buscar** (3 letras o más:
cliente, nº de venta, referencia, monto o producto) busca en **todo lo guardado**, también lo más viejo — 09-12-2026.) Si apagas o prendes el inventario
no se pierde nada: los pagos y lo ya verificado son los mismos.

**Línea de estado (arriba, en Pagos ME y en Por confirmar):** una sola línea con la PC (● verde = en espera, naranja = el
despertador no corre pero Chrome sí, rojo = sin señal), sus cuentas, y **«✓ traído hh:mm · N nuevos»** si la última
traída salió bien. Debajo solo los avisos que piden algo (cuenta desconectada, Chrome sin conectar, cuenta del portal
equivocada). La caja grande sale solo mientras trae, si falla o si quedó incompleta. **⚙ Conexión** despliega: agregar
cuenta, descargar programa, extensión, conectar o desconectar PCs. La **ⓘ** junto al título resume cómo funciona.

**Aprobar desde el comprobante (29-12-2026):** en la lista, al tocar **Comprobante** de un pago sin verificar se abre la
imagen con los datos de la venta (comprador, producto, color o talla, cantidad, si pagó de menos o de más y lo que
escribió el comprador) y abajo **✓ Correcto** / **✗ Inválido** / **Cerrar**: los dos primeros hacen lo mismo que «✓ Pago correcto» y
«✗ Inválido» de la fila, sin cerrar la ventana primero. Solo aprueban el pago: con inventario todavía falta **Registrar venta**. Para solo mirar, toca **Cerrar**.
Si te equivocas, en la lista está **deshacer**.

**Cómo funciona:** un programa en tu PC (Windows) trae tus pagos y guías usando tu Google Chrome, con tu sesión de
MercadoEnvíos ya iniciada. **Tu contraseña nunca sale de tu PC.** Si se va la luz no se pierde nada: al prender
la PC trae lo que faltaba.

**Antes de empezar:** PC con Windows, Google Chrome, y en Chrome la sesión de MercadoEnvíos iniciada con tu cuenta
de MercadoLibre (**un perfil de Chrome por cada cuenta de ML**). Ser administrador de tu empresa en el sistema.

**Pasos de instalación:**
1. **Descarga el programa** en la PC donde imprimes las guías e instálalo (Siguiente → Instalar). Si Windows muestra
   «Windows protegió su PC», toca **Más información → Ejecutar de todas formas**.
2. Cuando el programa pida el código: en Pagos ME toca **Genera tu código** y pégalo. Deja marcadas las dos casillas
   y termina.
3. **Agrega el Asistente de envíos a Chrome:** al terminar la instalación se abre la tienda de Chrome → **Añadir a
   Chrome → Añadir extensión**. Hazlo en el perfil de Chrome donde tienes iniciada la sesión de MercadoEnvíos.
   (También en app.elcomerciantedigital.com/extension). No hace falta «Iniciar sesión en Chrome».
4. **Conecta el Asistente:** pieza de rompecabezas (arriba a la derecha de Chrome) → 📌 fija «Asistente de envíos» →
   ábrelo y **pega el mismo código**. Debe decir «Conectado al sistema».
5. ¿Otra cuenta de ML? Crea otro perfil de Chrome (tu foto arriba a la derecha → Agregar → Continuar sin cuenta),
   entra ahí a MercadoEnvíos con esa cuenta y repite los pasos 3 y 4. Si el código venció, genera otro: lo ya
   conectado sigue funcionando.

**Una traída a la vez:** mientras corre una traída de MercadoEnvíos (pedida desde Pagos ME, Por confirmar, una venta o
Promociones, por ti o por otra persona), los botones «Traer» quedan en «Buscando…» aunque recargues la página, y no se
pide otra. Abajo a la derecha, el aviso de tareas muestra cada cuenta (órdenes, y pesos ✓ o ⚠ si no se pudieron leer), o
«Esperando la PC» si el programa no está conectado. La central **↻ Actualizar** (arriba) usa esa misma traída: si ya hay una
corriendo, la sigue en vez de pedir otra.

**Uso diario:** toca **Traer pagos y guías** y espera el aviso verde. Chrome se abre solo, trabaja y se cierra: no
lo toques. Luego verifica cada pago (Pago correcto / inválido). **Despachos no imprime guías con el pago sin
verificar:** las marca **«Falta confirmar el pago»** con el enlace **Confirmar pago →**, que abre la lista ya filtrada
en esa venta (o **Despachar igual**, que deja anotado quién lo hizo). Con inventario y las ventas de ML, si la guía se
imprime sin haber registrado la venta, Despachos avisa **«Venta no registrada: no se descontó del stock»**.

**En cada venta de la lista** ves la foto del producto y dos botones: **💬 Conversación** se marca en celeste si el
comprador escribió algo después de comprar (al pasar el mouse ves sus últimos mensajes); en blanco, no escribió nada
y la venta es tal cual. **📝 Nota** se marca en amarillo si la venta tiene nota. Las notas escritas directo en
MercadoLibre se releen solas al abrir la lista (unos segundos después se marcan). En la ventanita de la nota puedes
**Borrar**, **Cancelar** o **Guardar en ML**; borrarla también la quita de MercadoLibre.

**Guía ya reportada sin pago en el sistema** (por ejemplo, subiste la guía a mano con el PDF): la venta ya está
terminada y sale sola de la lista (no queda como «No ha pagado» ni pasa a Vencidas). En Calificaciones cuenta como
concretada. No hace falta tocar «No se concretó».

**Historial de pagos (Pagados / Inválidos / Todos):** una línea por pago con la foto del producto, el nombre del
comprador (y su @apodo), el producto, el monto y el estado. Arriba hay un **buscador**: escribe el nombre, el
producto, el nº de venta, la referencia o el monto. **Toca un pago** para abrir su detalle en una ventanita (banco,
referencia, monto vs. orden, envío y guía, en qué va en el sistema y el comprobante) y desde ahí Verificar, marcar
Inválido o volver a sin verificar, sin salir de la sección.

**Montos:** la columna **Pagado** es lo que el comprador **declaró** en MercadoEnvíos; al lado, **vs. orden** lo compara
con el total de la orden, pero **solo avisa si hay diferencia**: «Pagó de menos según ME», «Pagó de más según ME»,
«Incluye embalaje según ME». Si coincide no muestra nada (casi siempre coincide, porque lo escribe el comprador): no es una
confirmación. El monto real que llegó solo lo confirma **Comprobar con el banco**. Si la **misma referencia de pago** aparece en otra
venta (últimos 90 días), debajo de la referencia sale **⚠️ También en …** con esas ventas: puede ser un pago de dos
compras juntas (revisa que el monto alcance para todas) o el mismo comprobante usado dos veces. Solo avisa, no bloquea.

**Comprobar con el banco:** sube los estados de cuenta de tu banco tal como los descarga el banco, en Excel (.xls o
.xlsx; también .csv, no PDF). Bancos que se leen: Bancamiga, Banesco, Mercantil, BBVA Provincial y Banco Plaza; el
Banco de Venezuela, pegando sus movimientos (ver abajo). El archivo se lee en tu navegador y no se sube a ningún lado;
queda recordado en ese navegador hasta el día siguiente. No usa IA. El sistema
cruza referencia, monto y fecha con los pagos: los que coinciden quedan como «Pago correcto». Muestra también los
créditos del banco que no son de ninguna venta. Solo lista los pagos de ventas que siguen abiertas en la lista de Ventas:
no salen las marcadas «Ya la despaché por fuera», «No se concretó» o «Sin inventario», las canceladas en ML, las
anteriores a prender el inventario (si no se registraron) ni los pedidos de «Otra agencia» (no traen monto ni banco).
Las cerradas igual se usan por dentro para que su depósito no se le asigne a otra venta con el mismo monto.
**Banco de Venezuela (BDV):** no deja descargar el estado de cuenta. En BDV en línea entra a «Consulta de
movimientos», pon 100 registros por página, selecciona con el mouse desde la primera fecha hasta el último saldo y
copia (Ctrl+C); en el comprobador haz clic en el recuadro «Banco de Venezuela» y pega (Ctrl+V). Se lee solo y dice
cuántos movimientos leyó; si algo quedó cortado al copiar, se ignora y avisa. Se pueden pegar varias páginas (no se
repiten). Ahí mismo, en «¿Cómo copio del BDV?», hay un ejemplo con imagen. El monto que cuenta es el que llegó al
banco, no el que escribió el comprador.

**Problemas comunes:**
- *«PC sin señal» / «ningún perfil de Chrome tiene el Asistente conectado»:* la PC está apagada, o falta el paso 4.
- *Desconectar PCs y volver a conectar (19-11-2026):* «Desconectar PCs» (en ⚙ Conexión) anula la conexión de todas las PCs: dejan de traer. Al desconectar, el panel muestra enseguida un código nuevo y los pasos para volver: en cada PC se **instala de nuevo el programa** («descarga el programa») y se escribe el código, y en **cada perfil de Chrome** se abre el Asistente de envíos y se escribe el mismo código → Conectar. El programa que ya estaba instalado no sirve hasta reinstalarlo con el código, porque quedó con la conexión anulada. Con el panel abierto y ninguna PC conectada se ven los mismos pasos. «Generar clave» (clave larga para instalar a mano) ya no aparece para los clientes: no hace falta, y generarla desconectaba todas las PCs.
- *Punto naranja «Chrome conectado · el despertador no corre»:* trae igual mientras Chrome esté abierto; lo que no corre es el despertador (el que abre Chrome solo al tocar Traer). Reinicia la PC o abre otra vez instalar-despertador.cmd. Rojo «PC sin señal» = no responde ni Chrome ni el despertador.
- *¿Quién trae, Chrome o el despertador?:* si Chrome está abierto con la extensión, la trae la extensión sola (una pestaña de fondo) y el despertador **no** abre otra ventana; el despertador es solo el respaldo: abre Chrome **solo cuando está cerrado** (desde el 19-11-2026 nunca abre otra ventana encima de un Chrome que está trabajando, porque eso cortaba la lectura). Si la extensión ya leyó bien todas tus cuentas, el despertador no abre nada. Si una cuenta leyó con error, no se reintenta sola: el error queda a la vista y se vuelve a traer con el botón. *Si una cuenta no termina* (desde el 19-11-2026): la traída se da por en curso hasta 10 minutos (abrir Chrome con el despertador y una conexión lenta pueden tardar); si una cuenta con su Chrome abierto lleva más de 4 minutos, el aviso dice **«tarda más de lo normal: si sigue así, cierra y abre el Chrome de esa cuenta en la PC»**, y si no termina, **«no respondió»** con el mismo consejo. Pasa cuando el portal de MercadoEnvíos deja de responder a mitad de una lectura y la extensión queda trabada: desde la **extensión 1.3.7** se suelta sola a los 4 minutos sin avance (cuenta como error), así que cerrar Chrome solo hace falta con versiones anteriores. La 1.3.7 también le quita a la dirección la marca **#vigilante** que pone el despertador apenas abre la pestaña (es solo para la extensión; nunca se envía a MercadoEnvíos). Además la 1.3.7 trae al sistema las **notas** que escribes en el portal en cada orden y avisa qué órdenes del portal **no se trajeron y por qué** (sin pago ni guía todavía, o sin número de venta): por ahora se guardan, y se verán en Pagos ME más adelante. Si al reingresar a MercadoEnvíos con tu cuenta de ML se abre otra pestaña, la cierra al terminar.
- *Traída más rápida y con avance (extensión 1.3.9, 19-11-2026):* la extensión ya no recorre siempre los 7 días. Desde la **1.4.0** lee solo las órdenes **creadas desde tu última traída buena** (casi siempre una página) y, aparte, **una por una por su número** las que en la traída anterior quedaron esperando pago o guía: así entra el pago de una venta de hace 6 días aunque el portal no le cambie la fecha (MercadoEnvíos no siempre lo hace). Lo que ya tenía pago y guía no se vuelve a bajar. Lee completo (7 días, que es lo que dura una orden en el portal) la primera vez o si pasaron 3 días sin una traída buena. La 1.3.9 lee siempre completo. Mientras trabaja, el aviso de abajo a la derecha muestra cómo va cada cuenta: **«leyendo órdenes 40 de ~120 · faltan ~1 min»**, después **«revisando las que esperaban pago 5 de 30»** y **«bajando guías y pagos 3 de 20»**. Con internet lento espera más (se ajusta solo a lo que viene tardando, hasta 2 minutos por página) y, si la lectura completa pasa de 8 minutos, sube lo ya leído, que son las órdenes más nuevas. Mientras una cuenta siga mostrando avance, el botón Traer sigue ocupado aunque pasen los 10 minutos. Pregunta al sistema cada 30 segundos (antes cada minuto), así que arranca antes, y borra la marca #vigilante al terminar de cargar la página. Las versiones anteriores siguen funcionando igual (leen los 7 días, sin avance).
- *Traída por avisos (extensión 1.4.1, 20-11-2026):* la extensión lee los **avisos de la campanita del portal** («Tienes un nuevo pago», «Tienes una nueva orden», cada uno con su número de orden) publicados desde tu última traída, y baja **solo esas órdenes por su número, 5 a la vez**. 50 avisos pesan unas 15 KB, cuando una página de 20 órdenes pesa unas 370 KB, así que la traída tarda segundos aunque el internet de la PC sea lento. Los avisos se leen por **fecha**, no por «leído»: si alguien los marca como leídos en MercadoEnvíos, la venta igual se trae, y la extensión nunca los marca. Las órdenes que esperan pago o guía quedan en una **lista de seguimiento** del sistema hasta que lleguen completas o venzan (7 días): una compra de ayer pagada hoy entra con su aviso de pago, y un pago con el formulario de envío a medias se vuelve a pedir en cada traída hasta que aparezca la guía. La primera vez (o si pasaron más de 7 días sin traer) lee los avisos de los 7 días. Probado con una cuenta real: en 5 días el portal publicó el aviso del 100 % de las órdenes y de los pagos, así que no hace falta recorrer la lista. Por las dudas hay un **vigía**: si MercadoLibre tiene ventas nuevas de la cuenta y el portal no publicó ningún aviso de ellas, la extensión vuelve sola a leer la lista por 24 horas (más lenta, sin perder nada) y se avisa al dueño de la plataforma por Telegram. Si los avisos no alcanzan hasta la traída anterior, también lee la lista completa. El aviso de abajo dice **«leyendo avisos de pago»**. Esta lista de seguimiento también arregla un error de la 1.4.0: una orden sin pago que quedaba en la última página leída se marcaba como vista y no se volvía a mirar, así que si pagaba después no entraba; ahora sigue anotada y se revisa. El programa de la PC (1.3.8, la descarga de Pagos ME desde el 20-11; 1.3.9) pregunta cada **30 segundos** (antes 60), y **nunca abre Chrome en una cuenta que ya está trabajando** (Chrome abierto y la extensión leyendo): así no quedan dos navegadores en la misma cuenta.
- *Cuando una cuenta no toma la traída (20-11-2026):* el aviso de abajo y la pantalla de Pagos ME ya no dicen «trabajando…» ni «la PC no respondió (¿apagada o sin luz?)» si en realidad nadie está leyendo. Si el Chrome de esa cuenta está prendido pero no toma la traída en 2 minutos (4 con extensiones anteriores a la 1.3.9), dice **«la extensión de esa cuenta quedó trabada: recarga la pestaña de MercadoEnvíos (F5) o cierra y abre ese Chrome»**. Pasa sobre todo si se usa la pestaña del portal mientras la extensión lee. Si el Chrome de la cuenta no da señal en 3 minutos, dice **«el Chrome de esa cuenta no da señal: ábrelo en la PC y revisa que el Asistente de envíos diga Conectado»**. Los errores técnicos de la extensión también salen explicados: por ejemplo, «la pestaña de MercadoEnvíos no estaba en el portal (¿pidió iniciar sesión?)» o «se cerró o cambió la pestaña de MercadoEnvíos mientras leía».
- *Cuadre diario (20-11-2026):* todas las noches, desde las 21 h de Venezuela, el sistema revisa que cada venta de MercadoLibre de entre 1 y 6 días de cada cuenta conectada a Pagos ME tenga su explicación: **traída**, **esperando pago o guía**, o **vista en el portal sin pago**. Si una no aparece en ninguna traída posterior a la venta, se anota para que la próxima traída la pida por su número. El aviso por Telegram al dueño de la plataforma sale recién si esa traída la pidió y tampoco apareció (desde el 21-11-2026; una sola vez por venta): lo más común es que se cobró fuera de MercadoEnvíos. Solo cuentas con extensión 1.3.9 o más nueva (la 1.3.6 relee los 7 días completos en cada traída). Las cuentas que no mandan todas sus ventas por MercadoEnvíos (más del 10 % de sus ventas nunca aparece en el portal) no generan aviso.
- *«No tiene la sesión de MercadoEnvíos iniciada»:* en la PC quedó abierta esa ventana; inicia sesión ahí y vuelve
  a traer. No cierres sesión de MercadoEnvíos en ningún perfil.
- *«Un Chrome tiene abierta una cuenta de MercadoEnvíos que no corresponde a ninguna cuenta conectada»:* en ese
  perfil entraste con otra cuenta; entra con la correcta.

**Video:** «Conéctate con Mercadoenvios».

---

## 9. Despachos (Automatizaciones → Despachos) · Venezuela

*Cómo lo pregunta la gente:* pasar lista, checklist de paquetes, qué salió, paquete duplicado, se me olvidó un paquete, etiquetas, imprimir guías, guías ZOOM, guías TEALCA, PDF de MercadoEnvíos, 4 por hoja, impresora térmica, etiqueta 10x15, 4x6, una por hoja, lote, jornada, manifiesto, apartar, en espera, cancelar envío.

Imprime las etiquetas de MercadoEnvíos (ZOOM / TEALCA) **4 por hoja A4** o **una por etiqueta en impresora térmica
(10 × 15 cm)**, con la cantidad y la nota de cada paquete,
y arma el **manifiesto** al final del día. Cuando un producto va **2 o más unidades**, la cantidad sale en un círculo
negro y escrita en palabra y negrita («❷ DOS - …», «❸ TRES - …») para no equivocarse al armar el paquete; con 1
unidad queda normal («1 - …»). La **ⓘ** junto al título resume cómo funciona.

**Cómo se usa:**
1. Las guías entran solas desde Pagos ME, o **arrastra los PDFs** de MercadoEnvíos (o pégalos con Ctrl+V, o haz
   clic para elegirlos). Forman un **lote**.
2. Revisa el lote: cada etiqueta muestra la venta, los productos y la nota. Puedes escribir o corregir la nota
   del paquete: se guarda **también en MercadoLibre** (la misma nota en Despachos, Pagos ME, Mensajes y ML; hasta
   300 caracteres). Si MercadoLibre no la acepta en ese momento, queda solo en la etiqueta (✎) y avisa. Dejarla
   vacía la quita solo de la etiqueta (en ML no se borra). También puedes elegir si en la etiqueta se imprime el título y/o la nota.
3. Elige el formato junto al botón **Generar PDF**: **Hoja A4 (4 por hoja)** para una impresora común, o **Térmica
   10×15 (1 por etiqueta)** para una impresora de etiquetas (rollo de 100 × 150 mm, también llamado 4 × 6"). La
   elección se recuerda **en ese equipo** (cada PC puede tener su impresora). En la térmica la guía sale más grande
   que en la hoja (≈ 91 % de su tamaño original, en la hoja ≈ 80 %) y los códigos se comprueban igual antes de
   entregar el PDF.
   Genera el PDF y **imprime a «Tamaño real» (100%)**, no «Ajustar a la página». En la térmica, además, elige en la
   ventana de impresión el papel 100 × 150 mm (4 × 6") y márgenes «Ninguno». Si sale cortada o chiquita, casi
   siempre es el tamaño de papel configurado en la impresora.
4. Al final del día: **Cerrar jornada → Manifiesto**. Se genera un manifiesto por transportista (ZOOM / TEALCA) con
   todos los envíos de la jornada. **No se baja nada solo:** los manifiestos quedan guardados y se bajan con el botón
   **Manifiestos** (en el aviso de la jornada recién cerrada y en el historial de cada jornada), que abre una ventana
   con los de ese día para bajar el que necesites. La jornada se abre sola con el primer lote. El número de envíos
   (el de «Manifiesto (N)» y el número de **Despachos** en el menú) no cuenta las **entregas personales ya pagadas** ni las canceladas o en espera: esas no van
   a ningún manifiesto (02-12).

**Retiro personal (01-12):** cuando el comprador de una venta de MercadoLibre pasa a buscarlo, en **Mensajes**, arriba de
la conversación (o en Por confirmar / Pagos ME), toca **Envío por fuera**, elige **Retiro personal** al lado de las agencias y abajo **¿Cuándo paga?**: **Paga al
retirar** (lo que sigue) o **Ya pagó** (ver «Entrega personal ya pagada» más abajo). Paga al retirar (sale si la
venta no tiene pedido de MercadoEnvíos u otra
agencia ni guía en Despachos). Desde ese momento:
- La mercancía queda **apartada**: la unidad cuenta como comprometida (no se vuelve a ofrecer en MercadoLibre) mientras
  espera, sin el tope de 8 días.
- No le llegan **recordatorios de pago** y en **Calificaciones** no se da por no concretada sola: si pasa el plazo sin
  cerrarla, queda en «revisar». Ojo: MercadoLibre la concreta sola a los 7 días de la compra; por eso la etiqueta dice
  «Apartado hasta» el día 6.
- En **Despachos → Retiros personales** aparece con su **etiqueta** (RETIRO PERSONAL, comprador, venta, cuenta, apartado
  hasta, productos, la **nota** de la venta y espacio para anotar la entrega). Los títulos largos siguen en la línea de abajo y
  la nota ocupa **hasta 2 líneas** (se achica un poco y, si aun así no cabe, se corta con «...»); respetan «sin título» /
  «sin nota» como en ZOOM y TEALCA.
  **Etiqueta** imprime una; **Imprimir N sin imprimir**, o las que marques (con **Todas** se marcan todas de una vez),
  imprime varias. **Formato** (se recuerda): **8 por hoja A4** o **Térmica 10 × 7,5 cm** (una por etiqueta, más chica que la guía ZOOM/TEALCA).
- Cuando viene: **Entregado** (en Despachos o arriba de la conversación). En Calificaciones queda **concretada**. Con
  inventario, regístrala en **Ventas → Por confirmar** como siempre: aparece arriba, con las que faltan registrar (no en «Sin pago todavía», porque pagó en mano), con «✓ Retiro entregado · regístrala»; ahí se descuenta
  del stock; hasta entonces la unidad sigue apartada. Sin inventario sale de pendientes como «Ya la despaché por fuera».
- Si no viene: **No retiró** → queda «No se concretó» (motivo «No retiró»): se libera la unidad apartada y en
  Calificaciones no se le califica mal. Si ya estaba registrada en Ventas, primero hay que reabrirla o anularla ahí.
- **Quitar** (arriba de la conversación o en Despachos → Retiros personales) la deja como una venta normal, por ejemplo si al final pidió envío. Si ya
  tiene guía o pedido de envío, en Retiros sale «Ojo: ya tiene guía o pedido de envío».
- No pasa por Pagos ME ni por el Reportador.

**Apartar una venta local (01-12, con Inventario):** el cliente de siempre (WhatsApp, tienda) avisa «mañana paso». En
**Ventas → Nueva venta**, marca **Venta LOCAL** y **Pasa a buscarlo después: apartar**, elige **Guardar hasta** (mañana,
2, 3, 5, 7 o 15 días), carga cliente, productos y precios y toca **Apartar**:
- La venta queda en **borrador** y la mercancía **apartada**: cuenta como comprometida en Stock en ML (no se vende por
  MercadoLibre) aunque todavía no se descontó del inventario. En el detalle de la venta dice «Apartada hasta el dd/mm».
- Sale en **Despachos → Retiros personales** con la marca **LOCAL** y su **etiqueta** («APARTADO · RETIRA», cliente,
  venta, fechas y productos), igual que los retiros de MercadoLibre.
- Cuando viene y paga: **Entregado** → la venta queda **Local** (entregada) y se **descuenta del inventario**, igual que
  verificar el pago de una venta local. Si no hay stock suficiente, lo avisa y queda apartada.
- Si no viene: **No retiró** → se **borra** la venta en borrador (nunca tocó el inventario) y la mercancía vuelve a estar
  disponible.
- Si pasa la fecha, **no se libera sola**: queda en rojo («venció el dd/mm: ¿viene o no?») para que decidas.
- Si después de **Entregado** la **reabres** en Ventas (para corregirla), queda en borrador **sin apartado**: no vuelve a
  Retiros personales, porque el cliente ya se la llevó (02-12).
- También se puede cerrar desde **Ventas** como cualquier venta local (verificar el pago o eliminar el borrador). No pasa
  por Calificaciones, Pagos ME ni el Reportador (no es de MercadoLibre).

**Entrega personal ya pagada (01-12):** el comprador **paga antes** y después pasa a buscarlo. Es como un Cobro Destino,
solo que no se envía. Se elige en **Envío por fuera → Retiro personal → Ya pagó** (la misma pantalla de las agencias).
Si la marcaste «paga al retirar» y al final pagó antes, toca **Ya pagó** arriba de la conversación.
- Misma ventana que una agencia, pero **nada es obligatorio**: **Observaciones** (opcional: lo que quieras que salga en
  la etiqueta; el nombre y el apodo del comprador de ML ya van solos) y el **comprobante** (opcional: del chat, subido o
  pegado) o «Pago ya confirmado». Sin comprobante entra a Pagos ME «por verificar · sin comprobante: verifícalo en el
  banco».
- El pago va a **Pagos ME / Por confirmar** para verificarlo, como cualquier pedido de agencia («Entrega personal · pagó
  antes»). Verificado, su etiqueta **ENTREGA PERSONAL** («PAGADO · RETIRA EN PERSONA», venta y datos del comprador) entra
  al **lote de Despachos** y se imprime **con todas las demás** al armar los paquetes (sin fecha de vencimiento; abajo
  lleva el producto y la nota del paquete, como las de agencia). Sin Pagos ME entra directo.
- **No** va a manifiestos, ni a **Guías Tealca y otras agencias**, ni al Reportador: nadie la transporta.
- Además queda en **Despachos → Retiros personales** con «Pagó antes» (estado del pago y de la etiqueta; su etiqueta no se
  imprime ahí). Cuando la retira: **Entregado** (concretada; con inventario se registra en Por confirmar como siempre).
  Si no viene: **No retiró** (no concretada; su etiqueta queda cancelada en Despachos; la devolución del pago, si la hay,
  va por fuera; un retiro ya cerrado no se vuelve a marcar: lo avisa como «ya se cerró como Entregado / No retiró»).
  **Deshacer** (02-12): si marcaste «No retiró» por error, en la cabecera de Mensajes («Retiro personal · no retiró») toca
  **Deshacer**: vuelve a «por retirar» (la unidad otra vez apartada), sale de «No se concretó» y, si era una entrega ya
  pagada, su etiqueta vuelve al lote de Despachos. No se puede si la venta ya se calificó en MercadoLibre.
  **Quitar** la deja como venta normal y quita el pedido de entrega.
- Si el comprador termina llenando MercadoEnvíos: **Cambió a MercadoEnvíos**, igual que con una agencia.

**Otra agencia (MRW, Domesa…):** cuando el comprador pide que se lo envíes por otra agencia fuera de MercadoEnvíos
(Cobro Destino, Pagado en Origen o Casillero), en **Mensajes**, arriba de la conversación, toca **Envío por fuera**. El
formulario se va abriendo según lo que elijas: primero **¿Por dónde sale?** — toca una agencia de los atajos (las que tu
empresa ya usó y las de Mi IA; si son menos de 4 se completa con MRW, DOMESA, ZOOM y TEALCA: siempre hay opciones) o escribe otra (por ejemplo
MRW: todo lo que se escribe es una agencia de envío y tiene su propio manifiesto; «mrw» y «MRW» son la misma).
Con un atajo marcado el campo de escribir se esconde (para no confundir); tócalo otra vez para desmarcarlo y vuelve el
campo. La **×** de un atajo lo quita para toda la empresa; vuelve solo si escribes esa agencia otra vez. Si escribes «retiro»,
«retiro personal» o «entrega», pasa solo a **Retiro personal** (no se crea una agencia). ZOOM o TEALCA también valen
cuando se agenda por ellas fuera de MercadoLibre (van en su propio manifiesto, aparte del de MercadoEnvíos). Elegida la
agencia aparece el **Envío**:
**Cobro Destino**, **Pagado en Origen** o **Casillero** (01-12), pega los **datos de envío** tal cual del chat (nombre, cédula, teléfono, oficina…) y
elige el **comprobante**: una imagen del chat, un archivo que subes (por ejemplo, el que te mandó por WhatsApp) o una
captura que pegas con **Ctrl+V**. Si ya viste el pago en el banco y no tienes imagen, marca **Pago ya confirmado**: pasa
a Pagos ME ya verificado y queda «Confirmado a mano por {quien lo marcó} · sin comprobante». Con Pagos ME hace falta el
comprobante o esa casilla.
- Si el comprador manda los datos por partes, puedes cerrar la ventana para mirar el chat: lo que escribiste queda como
  **borrador** de esa venta en ese navegador (7 días) y vuelve al abrir «Otra agencia» («Borrador recuperado · Empezar de
  nuevo»), también desde Por confirmar o Pagos ME. Se borra al guardar. Un archivo subido o pegado se mantiene mientras
  no recargues la página.
- Al guardar, la venta deja de recibir los recordatorios de pago y sale de «Pedir pago». Arriba de la conversación
  queda su estado: «MRW · Cobro Destino» (tócalo para corregir).
- También se crea desde **Ventas → Por confirmar** o **Pagos ME**: en una venta sin pedido de MercadoEnvíos ni guía toca
  **Envío por fuera** → Otra agencia o Retiro personal (misma ventana; el comprobante se sube o se pega con Ctrl+V), sin
  pasar por Mensajes.
- **Cambió a MercadoEnvíos** (01-12): si el comprador pidió otra agencia y después llenó el formulario de MercadoEnvíos,
  toca **Cambió a MercadoEnvíos** (al lado de «MRW · Cobro Destino», en Mensajes o en Por confirmar; o **Cambió a ME** en Reportador → Guías Tealca y otras agencias). Se quita el pedido de
  otra agencia y su etiqueta queda **cancelada** en Despachos (historial: no sale en manifiestos nuevos ni en Guías de
  otras agencias; si ya la imprimiste, ese paquete no se despacha por la agencia). Toca **Traer pagos y guías**: la venta
  queda anotada para que esa traída la busque por su número (aunque su aviso del portal ya se haya leído antes), entra el
  pedido de MercadoEnvíos y, al verificarlo, su guía pasa a Despachos como cualquier otra. La venta registrada en Ventas no
  cambia (es la misma venta y la misma unidad). No se puede si la guía de la agencia ya se cargó o se reportó.
- **Quitar** (01-12): al lado de «MRW · Cobro Destino» (en Mensajes o en Por confirmar / Pagos ME) quita el envío por
  fuera y la venta vuelve a ser **normal**, sin envío elegido: el pedido sale de Pagos ME / Por confirmar y su etiqueta
  queda **cancelada** en Despachos (no se imprime ni sale en manifiestos; si ya la imprimiste, no despaches ese paquete).
  La venta en Ventas no cambia y después puedes volver a elegir agencia o retiro en **Envío por fuera**. No se puede si
  la guía de la agencia ya se cargó o se reportó. Es lo que hay que usar para «deshacer» un envío por fuera: **Descartar**
  en Despachos solo tira el lote de etiquetas, el pedido sigue en la venta.
- **El pago nunca se pierde** (02-12): Quitar, Cambió a MercadoEnvíos, Quitar retiro y «No se enviará» ya no borran el
  pago: queda guardado en el historial con su comprobante y quién lo verificó. Si después vuelves a mandar esa venta por
  otra agencia o «Ya pagó», la ventana dice «Se usa el pago del pedido anterior…» y no pide el comprobante otra vez (si
  estaba verificado, sigue verificado; si subes uno nuevo, vuelve a «por verificar»).
- **Un solo lugar para deshacer** (02-12): en Despachos, una etiqueta de otra agencia o de entrega personal se aparta
  igual que una de ZOOM/TEALCA: «Todavía no sale», «Ya la envié» o **«No se enviará»**, que además quita el pedido (como
  Quitar: el pago pasa al historial, sale de Pagos ME / Por confirmar y la entrega deja de estar por retirar). Los botones
  de Mensajes y Por confirmar hacen lo mismo.
- Si después vuelves a elegir agencia o retiro «Ya pagó» en esa venta, se reutiliza la misma etiqueta (no se duplica) y
  vuelve **marcada** al lote pendiente de Despachos para imprimirse; si su lote ya se había generado, pasa al pendiente.
- Una etiqueta cancelada después de imprimirse **no cuenta como despachada** en ningún lado (Mensajes deja de decir
  «despachada», la IA no la da por enviada, Ventas no la trata como guía impresa) (02-12).
- Si su etiqueta **ya estaba impresa**, Quitar, Cambió a MercadoEnvíos y No retiró lo avisan primero («saca ese paquete,
  no lo despaches») y en el lote impreso de Despachos queda en rojo como cancelada. Después de quitarla puedes volver a
  elegir otra agencia aunque la etiqueta vieja se haya impreso.
- **Corregir con la etiqueta ya impresa** (02-12, como cuando ML emite otra guía): ya no queda fija. Al guardar avisa
  que el paquete impreso no sale así; la etiqueta impresa queda cancelada («Se corrigió el envío») y sale una **nueva**
  al lote pendiente de Despachos, con el mismo pago y comprobante. Al corregir también se puede pasar de agencia a
  **Retiro personal · Ya pagó** (y al revés). Solo queda fija cuando la guía de la agencia ya se cargó o se reportó.
- Con **Pagos ME**, aparece en Ventas → Por confirmar como un pedido más («Otra agencia: MRW · Cobro Destino»): verificas
  el pago igual que los demás y puedes tocar **Corregir** (también impresa: sale una etiqueta nueva). Sin Pagos ME pasa directo a Despachos.
- En **Despachos** entra al lote con su etiqueta propia (sale marcada con el nombre de la agencia): la agencia grande,
  COBRO DESTINO, PAGADO EN ORIGEN o CASILLERO, el número de venta (sin código de barras: la verificación de códigos no la exige), los datos de envío y, abajo, los
  productos y la nota, como las demás. Va en la hoja A4 o en la térmica. Una vez impresa queda fija.
- Al cerrar la jornada sale **un manifiesto por agencia** (además de Zoom y Tealca), en la misma ventana **Manifiestos**.
- La guía que te da la agencia en la oficina se escribe en **Guías Tealca y otras agencias** (en Reportador), igual que
  la de Tealca: letras, números o guiones, de 4 a 40. Con la jornada cerrada y la guía escrita, **Reportar por API** le
  escribe al comprador con el nombre de la agencia («…tu guía MRW es …»). El programa de escritorio no las toma.

**Guía ya impresa en otro lote:** si subes de nuevo un PDF que ya se imprimió (por ejemplo, lo bajaste otra vez de
MercadoEnvíos), entra al lote marcada en rojo **«Ya impresa»** y dice en qué lote salió: **no se imprime dos veces**. Al
subirla también sale un aviso. Puedes tocar **Quitar del lote** para sacarla de la lista, o **Reimprimir igual** si de
verdad la necesitas otra vez (se imprimió mal, se dañó la etiqueta). «Quitar del lote» aparece en todas las guías que
no se imprimen (ya impresa, repetida, con error).

**Apartar un envío:** si una guía no debe salir todavía (el cliente pidió para el lunes, pagó mal…), apártala.
En el panel sale la **lista de los envíos sin reportar** de los últimos 15 días (primero los que se reportan en la
próxima tanda) para elegirlos a dedo; arriba puedes filtrar por venta, guía, comprador o producto (palabras en
cualquier orden). Al elegir uno hay motivos de un toque («Pidió para otro día», «Falta el pago»…); para «Todavía no
sale» el motivo es opcional y para «No se enviará» es obligatorio:
- **En espera:** no sale en ningún manifiesto ni se le reporta la guía hasta que toques «Sale en el próximo
  manifiesto».
- **Cancelar envío** («No se enviará» al apartar, o «Ya no se envía» en un envío en espera): nunca sale ni se le manda
  la guía. No se puede deshacer. Antes de confirmar el sistema pregunta **¿La venta se concretó?**:
  - **No se concretó** (reembolso, anulada, desistió): en Calificaciones sale como no concretada (aunque tenga pago
    registrado) y la automática la califica así.
  - **Sí se concretó** (la retiró alguien, cambió el método de envío…): en Calificaciones sale como concretada.
  - Si usas Inventario y la venta **ya está registrada en Ventas**, pregunta además: **Anular la venta** (se borra de
    Ventas y los productos vuelven al inventario) o **Mantener la venta registrada** (queda igual, el stock no cambia).
    Con factura no se puede anular desde ahí.
- **Ya la envié:** el paquete ya salió por fuera de Despachos. Sale de la jornada y del manifiesto, y la venta **no**
  se cancela. No uses «Cancelar envío» para esto.
- Si la etiqueta ya estaba impresa, separa el paquete físico.
- **En el lote ya generado** (02-12) se ven por separado: en **rojo** «✕ N cancelada: no la despaches», con la venta y
  el comprador o la agencia de cada una (se canceló después de imprimir: por Quitar, Cambió a MercadoEnvíos, No retiró o
  Cancelar envío); en ámbar las **en espera** (no salen hasta liberarlas) y en gris las **ya enviadas por fuera**.

**Primer día en Despachos:** el sistema trae también las guías pagadas de días anteriores, y muchas ya las enviaste
por tu cuenta. Arriba sale el aviso «Es tu primer día en Despachos» → **¿Cuáles ya enviaste?**: marca esas (o
«Marcar las de días anteriores») y toca **Ya las envié**. Salen de la jornada y del manifiesto sin cancelar la venta.
Si ya imprimiste el PDF, esas etiquetas simplemente no se usan. Desde el segundo día solo llegan las nuevas.

**Si despachas algunas órdenes con otro programa:** no hace falta sacarlas del lote. Cuando MercadoEnvíos muestra la
orden como completada, el sistema la deja sin tildar con la nota «Despachada por otro lado» y no la imprime. Mejor no
descartar lotes para limpiar; si igual descartas uno, en **Pagos ME** el pago verificado cuya guía quedó fuera muestra
**Volver a Despachos →** (en su detalle): la guía entra al lote pendiente sin volver a verificar (02-12; ZOOM, TEALCA y
otra agencia).
**Descartar** tira el lote completo: no queda en ninguna pantalla y no se puede recuperar (al tocarlo, el sistema lo
avisa). Las ventas no cambian: su pago y su envío siguen igual. Para sacar una sola etiqueta usa **Quitar del lote**.

**Guías Tealca:** TEALCA cambia la guía en la oficina; escribe la guía final de cada envío en «Guías Tealca» para
que el Reportador se la mande al comprador. Los envíos por **otra agencia** (MRW, Domesa…) salen en la misma lista con
el nombre de su agencia: ahí va la guía que te dio la agencia (letras, números o guiones) y se avisan solo por API. Si ya le pasaste la guía al comprador por fuera (p. ej. la foto de la guía
real), toca **Ya avisé** en esa fila (o marca varias con las casillas y toca **Ya avisé (N)**): sale de la lista y no
se reporta. Queda en Reportador → Historial como «Avisada por fuera», con **Deshacer** por si fue un error.
**Guardar la guía no basta para reportarla:** la jornada de ese envío tiene que estar cerrada (Despachos). Mientras esté
abierta, la fila dice **«Falta cerrar la jornada»**, arriba sale cuántas guías están esperando y el Reportador no las cuenta.
El botón **Guardar guías** solo se habilita cuando hay algo escrito sin guardar: en 0 significa que ya está todo guardado.

**Estado ZOOM (16-12-2026):** botón **👁 ZOOM** (ojo + ZOOM) arriba en Despachos (el primero, antes de En espera). Ahí están las
guías ZOOM que imprimiste en los últimos 30 días con lo que dice ZOOM: **Sin procesar** (la guía existe pero ZOOM aún no
recibe el paquete en origen), **En tránsito**, **En oficina** (llegó a la oficina de destino), **Entregado**, **Novedad**
(retraso, retenido, dirección incorrecta…) o **Devuelto** (va de vuelta o volvió al remitente). **Cada vez que entras**, el sistema consulta en ZOOM al
momento todas las guías que todavía no se entregaron (arriba dice «Consultando ZOOM…» mientras tanto); las entregadas y
devueltas ya no se consultan. No se consulta solo en segundo plano ni manda avisos: no hay «trabados» ni avisos en
Despachos, en el Inicio de Automatizaciones ni en Telegram. Toca una guía para ver **todo su recorrido** (fecha, estado y
oficina de cada paso), **Actualizar** (vuelve a consultar esa guía) y **Ver en ZOOM ↗**. Filtros arriba con su número:
**Todos**, **Sin procesar**, **En tránsito**, **En oficina**, **Entregados**, **Devueltos** y **Con novedad**; el
buscador encuentra por guía, venta, destinatario u oficina. **Punto de color en el botón** (16-12): el botón 👁 ZOOM
de Despachos lleva un punto **rojo** si hay devoluciones y **naranja** si no hay devoluciones pero sí novedades (guías de
los últimos 30 días). Si ya las viste y no quieres el punto, en Estado ZOOM toca **Ignorar novedades y devoluciones** (pide
confirmar): el punto se quita y vuelve a salir solo si aparece una novedad o devolución nueva (una guía nueva, o una cuyo estado en ZOOM
cambió). Las ignoradas siguen viéndose en sus filtros. Si ZOOM no responde, se avisa cuántas guías no se pudieron consultar y se reintentan
al volver a entrar. Solo guías ZOOM (TEALCA aún no da acceso a su rastreo). Estado ZOOM está solo dentro de Despachos
(no en el Inicio de Automatizaciones).

**Pasar lista (18-12-2026):** botón con el **ícono de lista** (portapapeles con check) junto a **Cerrar jornada**, para
usarlo entre imprimir y cerrar.
Muestra los paquetes que **salen hoy** (las guías impresas de la jornada abierta, sin las que están en espera o canceladas
ni las reimpresiones) **en el orden de las ventas**, con comprador, venta, guía, productos (la cantidad de 2 o más en negro)
y la nota. Al armar cada paquete tocas el cuadro de la izquierda y queda **Empacado** con tu usuario y la hora de Venezuela (tocarlo otra
vez lo desmarca; un segundo toque seguido, en menos de 2 segundos, no desmarca: así un doble toque en el celular no la quita). Si hay algo que revisar (falta un producto, una inconsistencia en la venta), tocas el **botón naranja**
(debajo del verde): toda la fila queda naranja como **Con novedad**; la nota es opcional (**+ Nota**). Tocar otra vez el
botón activo lo desmarca. Las compras del **mismo
comprador** salen juntas en un recuadro amarillo («2 compras de …, revisa si van en un solo paquete») y cada una dice
**Compra 1 de 2**, **2 de 2**… (cada compra es una fila aparte, con su venta y su guía). Cada paquete dice de qué **lote**
salió y a qué hora se imprimió. Arriba: barra de
avance, filtros **Todos / Sin marcar / Con novedad / Empacados** y buscador (comprador, venta, guía o producto). Se actualiza
sola cada 30 segundos, así ves lo que marca otra persona del equipo. Al pasar el mouse sobre el botón dice cuántos van
(ej. 12 de 30 empacados); se pone verde cuando están todos y lleva un punto naranja si hay alguno con novedad. **No es obligatorio:** si nadie marca nada, todo funciona igual. Si la empezaste y
al **Cerrar jornada** quedan paquetes sin marcar o con novedad, avisa antes («Revisar la lista» o «Cerrar igual»).
La lista es **por jornada**. Se pueden ver y **marcar las 2 más recientes**: la **Actual** (abierta) y la **Anterior** (la
última cerrada), con pestañas arriba. Así puedes corroborar después de generar el manifiesto (el manifiesto no cambia).
Recién cerrada, el ícono de Despachos lleva a la anterior. Las marcas no se borran: en **Historial** el **ícono de lista**
(junto a Manifiestos) sale en esas 2 y en las más viejas **solo si alguien las marcó** (solo lectura: qué se marcó, quién,
a qué hora, qué quedó con novedad y cuántos se cerraron sin marcar). El Historial lo dice en una nota arriba.

**Video:** «Despachos».

---

## 9b. Despachos (Automatizaciones → Despachos) · Colombia

*Cómo lo pregunta la gente:* etiquetas Flex, bajar etiquetas de Flex con el producto, imprimir drop-off, 4 etiquetas por
hoja, reimprimir una etiqueta, qué producto lleva cada paquete.

En Colombia el envío lo maneja MercadoLibre: la etiqueta la da ML. Esta pantalla (solo para empresas de Colombia con
el módulo **Despachos ML**) junta las ventas **Flex** y **drop-off** de todas tus cuentas que ML tiene listas para
despachar. Las de **Full** no salen: esas las despacha ML desde su bodega. En Venezuela, Despachos es otra pantalla
(sección 9) y no cambia.

- **Por imprimir:** las que todavía no tienen etiqueta. Cada una muestra el tipo (Flex / Drop-off), la cuenta, el
  número de venta, el comprador, los productos con **tu nombre del producto** (si la publicación está vinculada; si no,
  el título de ML con **⚠ sin vincular**), la cantidad y la nota de la venta. **Sin registrar** = todavía no está en
  Ventas (no se descontó del inventario). **No coincide con Ventas** (en rojo) = registraste otra cantidad que la de
  ML: la etiqueta lleva la de ML; si Ventas está mal, corrígela con **Corregir pedido**. Vienen marcadas.
- **Bajar etiquetas (N):** pide a ML las etiquetas marcadas y arma un PDF con **4 por hoja (A4)**: la etiqueta de ML tal
  cual (el QR no se toca) y, en el blanco de la guía (una línea debajo del destinatario), los productos, la **cantidad**
  (con 2 o más va resaltada: ❷ DOS) y la nota. La cantidad es la de MercadoLibre. Cada
  bajada es una **tanda** y el PDF se descarga solo. Al bajarla, ML la marca como impresa, igual que desde su panel.
- **Ya impresas, por despachar:** lo impreso que todavía no salió. Para **reimprimir** una sola, márcala y vuelve a
  bajar. **Impresa en ML** = se imprimió desde el panel de MercadoLibre, no desde aquí.
- **Canceladas después de imprimir** (en rojo): la venta se canceló en ML cuando ya tenía etiqueta: no la envíes.
- **Tandas bajadas:** las últimas 20, con hora y quién; **Bajar PDF** vuelve a descargar la tanda completa.
- Filtros **Todas / Flex / Drop-off**. **Actualizar** relee de ML lo nuevo; si ML no respondió alguna consulta, sale un
  aviso en ámbar con la cuenta y la venta (se reintenta al actualizar).
- Al **registrar una venta** de MercadoLibre en Colombia, **Venta FLEX** se marca sola según lo que dice ML («Detectado
  en MercadoLibre: Flex / Full / Drop-off»); se puede cambiar a mano.
- Una venta **Flex** procesada queda en **Procesada** (por despachar) y el detalle trae **Nueva** para seguir cargando
  ventas sin cerrar la ficha.

---

## 10. Reportador (Automatizaciones → Reportador) · Venezuela

*Cómo lo pregunta la gente:* reporte de guías, reportar guías, mandar la guía al comprador, mensaje con la guía, número de guía, el Reportador, programa de escritorio.

Le escribe a cada comprador su **número de guía** por MercadoLibre, después de cerrar la jornada en Despachos. La **ⓘ** junto al título resume cómo funciona.

**Cómo se usa:**
1. **Antes del primer reporte, revisa el mensaje** que recibirá el comprador (Mensaje al comprador). Te dejamos uno
   listo: `{guia}` se cambia por la guía y `{transportista}` por ZOOM o TEALCA. Toca «Usar este mensaje» y se
   habilita el botón de reportar.
2. Cierra la jornada en Despachos. Las guías entran a la cola del Reportador (las de TEALCA, cuando escribes la guía
   final).
3. **Reportar por API:** el sistema le escribe a cada comprador solo. Puedes cerrar la pantalla o
   bloquear el teléfono. Antes de cada envío revisa la conversación para no repetirle la guía a nadie. Opción
   «Reportar solo al cerrar la jornada» (si la jornada solo tuvo canceladas, apartadas o entregas personales, no se
   arranca: no hay a quién avisar).
   Cada guía sale desde la cuenta de MercadoLibre de su venta. Si tienes **cuentas por remitente** escritas a mano
   (configuración vieja) y el remitente de una guía no coincide con ninguna —por ejemplo, una cuenta que conectaste
   después—, esa guía también sale desde la cuenta de su venta (antes daba «El remitente no coincide…», 09-12-2026).

**Mensajes:** puedes tener varias versiones (se elige una al azar por comprador) y un texto final que se agrega a
todas (ej. «¡Gracias por comprar en MI TIENDA!»). **MercadoLibre rechaza links de Facebook** (incluso acortados);
t.me y youtube.com sí pasan. **Adjuntar la guía en PDF:** solo para envíos ZOOM.

**¿Cómo incluyo una guía en el reporte?** No se escribe a mano en el Reportador: la guía tiene que pasar por
Despachos. Sube su PDF a Despachos (o deja que entre sola desde Pagos ME con el pago verificado), imprímela en un lote
y **cierra la jornada**: ahí entra a la cola del Reportador. Si es TEALCA u otra agencia, además escribe la guía final en «Guías
Tealca». Si la apartaste («En espera»), no se reporta hasta que toques «Sale en el próximo manifiesto».

**¿Y si la venta cambia de guía?** (por ejemplo, el comprador pidió otra agencia y después generó guía por
MercadoEnvíos) La guía nueva se imprime y **se reporta**, aunque la venta ya haya salido antes: el comprador necesita
el número nuevo para rastrear. Solo no se reporta una **reimpresión**: la misma guía impresa otra vez («Reimprimir
igual»), que ya se reportó con la original.

**Importante:** si imprimes las guías directo desde MercadoLibre (sin Despachos), el sistema no se entera y no las
reporta. También existe un **programa de escritorio** (respaldo) que se vincula con un código.

**Video:** «Reportador».

---

## 11. Calificaciones (Automatizaciones → Calificaciones)

*Cómo lo pregunta la gente:* calificar compradores, calificar ventas, concretada, no concretada, calificación automática, comisión.

Tus ventas de MercadoLibre **sin calificar**, cruzadas con el sistema para saber cuáles se concretaron.

- **Concretada:** su guía salió en Despachos y (si lleva guía) ya la reportaste con el Reportador; o está en el
  sistema (procesada).
- **No concretada:** cancelada en MercadoLibre, marcada «No se concretó» (en Por confirmar o al cancelar el envío en
  Despachos, aunque tenga pago), o nunca entró al sistema ni a Despachos.
- **Revisar:** el sistema no puede saberlo (ej. guía impresa pero no reportada en 10 días): decide tú. Con
  **Pagos ME**: si pasó el plazo sin pago pero **no tocaste «Traer pagos y guías»** después, no se sabe si pagó y queda
  en Revisar (nunca se califica sola); al traer los pagos se aclara sola. Busca los pagos antes de calificar.
- **Por definir:** todavía no se sabe. Cada venta dice qué falta: «Sin pago todavía», «Falta traer pagos», «Pagó ·
  falta la guía» o «Falta reportar la guía».
- **Próximas:** ya se sabe cómo calificarlas pero están en tus días de espera. Si el comprador ya lo recibió o lo
  retiró, toca **Calificar ya** (pregunta antes si ya lo tiene).

**Tres formas de calificar:** **Concretada** (se entregó o retiró), **No concretada** (no pagó o no se hizo) y **No
concretada · sin problema** (no se concretó pero el comprador no hizo nada malo: compra duplicada por error, se anuló
de acuerdo; por defecto positiva con «Compra duplicada por error, gracias por avisar. ¡Un placer!»). La tercera es
**solo a mano**: la calificación automática nunca la usa. **Compra duplicada:** si el mismo comprador compró lo mismo
el mismo día en la misma cuenta y una de las ventas se concretó, la otra sale sugerida «sin problema» con el aviso
«🤝 Posible compra duplicada»; decides tú. También se puede calificar una venta suelta desde **Mensajes** (botón
Calificar junto al comprador).

Sin Despachos y Reportador el sistema no sabe cuáles se concretaron: decides tú cada una (solo las canceladas en ML
salen como no concretadas). Puedes cambiar cada una antes de calificar. Motivos de no concretada: no pagó, se
arrepintió, no respondió, sin stock, no respetó las condiciones.

**Configuración** (administrador), en dos bloques: **Mensajes de calificación** (una línea por tipo con su
calificación, motivo y texto; **Editar** la abre ahí mismo) y **Cuándo y automático** (Concretadas: calificarlas solas a
la hora que elijas y cuántos días después de reportar la guía; No concretadas: a los cuántos días aparecen y la red de
seguridad del día 6). Cada cambio **se guarda solo** («✓ Guardado»); lo explicativo está en las ⓘ de cada fila.

**Calificación automática:** las concretadas se califican solas unos días después de reportar la guía, a la hora
que elijas. Las no concretadas aparecen en tu lista y no se califican solas. La automática decide igual que la
lista que ves en pantalla, tengas o no el Inventario Completo. **Las calificaciones son públicas y
salen a tu nombre; no se pueden deshacer desde aquí.**

**Ojo:** MercadoLibre da por **concretada sola** una venta a los 7 días de la compra y cobra la comisión. Si nadie
pagó, márcala no concretada antes (el sistema avisa: «ML la concreta sola hoy/mañana»).

**Corregir mi calificación:** cambia en ML la calificación que diste (concretada, tipo y comentario).

**Video:** «Calificaciones y Stock».

---

## 12. Reputación (Automatizaciones → Calificaciones → Reputación)

*Cómo lo pregunta la gente:* me calificaron negativo, neutral, cambiar calificación, pedir cambio, reputación, termómetro, contradictoria.

Las calificaciones que te dieron los compradores: tu termómetro y las **neutrales o negativas** de los últimos 30
días, para intentar que las cambien.

- **Pedir cambio:** abre en MercadoLibre la solicitud de cambio de calificación. ML deja pedirlo **una sola vez por
  venta** y hasta **30 días** después de recibirla. Tienes que estar dentro de ML con esa cuenta.
- Después el comprador tiene unos **5 días** para responder; si no responde, ML la quita.
- **Contradictoria:** el comprador dijo que la venta SÍ se concretó y tú marcaste que NO. Se arregla corrigiendo tu
  calificación. Si es al revés (tú dijiste SÍ y el comprador NO) no aparece: MercadoLibre Venezuela deja mejorar una
  calificación pero no empeorarla, la venta ya quedó concretada y cobrada.
- Abajo ves cómo terminaron los pedidos de cambio de los últimos 90 días.

---

## 13. Mis avisos (Telegram)

*Cómo lo pregunta la gente:* Telegram, notificaciones, alertas, avisos, bot, resumen del día, que me avise.

Avisos en tu Telegram de lo que MercadoLibre no te avisa. **Cada persona del equipo elige los suyos.** Están en
**Mi cuenta → Avisos en Telegram** (menú de arriba a la derecha, tu inicial; desde el 28-11 ya no es una opción aparte
del menú). La sección viene plegada y dice en una línea tu Telegram, cuántos avisos tienes activos y tu horario de
silencio; tócala para verlos y cambiarlos. Si todavía no vinculaste Telegram, se abre sola.

**Conectar:** toca **Conecta tu Telegram**, se abre Telegram, toca **Iniciar** en el bot y listo. El bot solo te
escribe a ti.

**Qué te puede avisar:**
- Cuenta de MercadoLibre desconectada.
- Pregunta sin responder (al instante, o si lleva X minutos sin respuesta).
- Mensaje de comprador sin responder.
- Calificación negativa recibida (y opcionalmente neutrales).
- Calificación contradictoria.
- Venta sin pago que ML va a concretar sola (dos días antes).
- Producto agotado (y opcionalmente por agotarse). Puede llegar hasta 1 hora después.
- **Tienes y no vendes** (con Inventario, apagado al empezar): un producto con unidades que ninguna publicación activa
  ofrece en ML (pausadas o en 0). Una vez cada vez que pasa.
- **Numerito de Publicaciones → Stock:** siempre cuenta lo que vende sin tener stock; en Mis avisos eliges si suma también
  «Tienes y no vendes» y «Por ajustar». Es por persona y se ve aunque no tengas Telegram conectado.
- Promociones de MercadoLibre: campaña nueva, campañas por cerrar y tus campañas propias que vencen en 3 días.
- **Resumen de la mañana** y **cierre del día** con lo que quedó pendiente.
- Los **lunes**, el resumen de la mañana trae además **Tu semana** (en prueba, solo algunas empresas): ventas,
  preguntas, tiempo de respuesta y calificaciones de los últimos 7 días contra los 7 anteriores, y el termómetro de
  cada cuenta.
- **Silencio:** horas en las que no te llega nada; lo pendiente llega al terminar.

Si no ves algunos avisos es porque tu usuario no tiene acceso a esa sección (Preguntas, Mensajes o Calificaciones).

---

## 14. Mi cuenta: mis datos, mi equipo y permisos

*Cómo lo pregunta la gente:* mi cuenta, mi perfil, mis datos, confirmar correo, no me llegó el correo, resumen semanal, resumen de ventas por correo, darme de baja, dejar de recibir correos, cambiar mi contraseña, nombre del negocio, empleados, agregar usuario, mi equipo, permisos, no ve una sección, cambiar contraseña de un empleado, administrador.

Todo está en **Mi cuenta** (menú de arriba a la derecha, tu inicial), en **una sola página** con secciones que se
pliegan: **Mis datos**, **Contraseña**, **Mi equipo** (solo administrador) y **Avisos en Telegram**. Cada una dice su
estado en una línea (por ejemplo «4 personas · Wilmer entró hoy» o «9 de 13 avisos activos»); tócala para abrirla y
vuelve a tocarla para plegarla. Se abre sola la que tiene algo pendiente: Mis datos si te falta el correo, Avisos si no
vinculaste Telegram. Arriba, el administrador ve el nombre del negocio con **Cambiar nombre**. Antes se llamaba
«Usuarios» y tenía pestañas.

- **Mis datos** (todos): tu nombre, tu **correo** (con él recuperas tu clave), tu **WhatsApp** y tu **Telegram**
  (Vincular abre la sección Avisos en Telegram, en la misma página). Con esos datos soporte puede ayudarte. El usuario para entrar no se cambia.
- **Correos** (en Mis datos, debajo del correo; desde el 10-12): dice si tu correo está **confirmado ✓** o **sin
  confirmar**. Al registrarte te llega un correo de bienvenida con el botón **Confirmar mi correo**; si no lo encuentras
  (mira también spam o promociones), toca **Enviarme el enlace para confirmarlo**. Si cambias el correo, hay que
  confirmar el nuevo. Por correo te llegan los **avisos de tu cuenta**: tu prueba o tu plan vence en 3 días (si ese día es sábado o domingo, el correo sale el viernes), venció,
  pago aprobado o rechazado, te queda el 10 % o menos de los créditos de IA y se acabaron (los mismos que por Telegram), y además las **novedades** del sistema. Si eres el
  administrador, los **sábados en la mañana** te llega el **resumen de tu negocio** en MercadoLibre (de sábado a
  viernes, contra la semana anterior): ventas, lo más vendido, preguntas y en cuánto se respondieron, mensajes,
  calificaciones y lo que quedó para revisar (preguntas sin responder, negativas, si tu prueba o plan está por vencer).
  Llega en todos los planes; si no hubo ventas ni preguntas, no se manda. Llega **uno por empresa** (suma todas sus
  cuentas de MercadoLibre), desde las **9 a. m.** (hora de Caracas). En **Resumen de tu negocio** eliges
  **Semanal**, **Mensual** (el primer sábado del mes, con el mes anterior completo) o **No quiero**; el enlace del pie del
  correo ofrece lo mismo. Una vez al mes (el primer sábado) puede traer **una sugerencia** para atender mejor (completar
  Mi IA, encender la IA en Preguntas o en Mensajes, responder más rápido); si no te interesa, después de 2 veces deja de
  aparecer por unos meses. Las novedades se
  apagan con la casilla **Recibir novedades por correo** o con **Darme de baja** al pie de cada una; los avisos de
  la cuenta llegan siempre. Los correos salen de no-responder@elcomerciantedigital.com: no respondas ahí, para
  ayuda usa Soporte.
- **Contraseña** (todos): escribe la actual y la nueva dos veces. Al cambiarla se cierran tus sesiones en todos los
  equipos y vuelves a entrar con la nueva. ¿No recuerdas la actual? «¿Olvidaste tu contraseña?» en la pantalla de entrar.
- **Nombre del negocio** (solo administrador, arriba de todo → **Cambiar nombre**): el que se ve arriba en el menú.
  No cambia tus cuentas de MercadoLibre.
- **Mi equipo** (solo administrador): en la misma página, sin cambiar de pantalla. Una fila por persona (nombre, rol,
  usuario y cuándo entró por última vez); **tócala** y se despliega ahí mismo con su nombre y correo (se editan en la
  fila y **Guardar**), su rol, lo que ve y puede hacer (**Permisos**), **Cambiar contraseña**, **Ver como** y
  **Desactivar**. Se abre una persona a la vez. Ahí decides quién puede entrar a tu empresa y qué ve cada uno:

- **+ Agregar persona** (en Mi equipo): nombre, usuario (para entrar), correo (opcional) y contraseña inicial. Pásale su contraseña a
  la persona. **Con correo puede recuperar su clave sola**; sin correo, se la tienes que cambiar tú. Quien no
  tiene correo lleva la marca «sin correo» en su fila; ábrela, escríbelo y **Guardar**.
- **Roles:** *Administrador* = todo, incluidos Usuarios y Ajustes. *Usuario* = lo que le marques en **Permisos**.
- **Permisos:** secciones que ve (Preguntas, Mensajes, Despachos…) y acciones (ver costos, editar compras, configurar
  automatizaciones…). «Volver a lo predeterminado» lo deja como al inicio.
  Con el módulo de Bonos, **Ver el bono del mes** decide quién ve la barra de bonos en su Inicio (viene marcado; se
  quita a quien no deba verla). El administrador la ve siempre.
  **Configurar costos ML** deja a un empleado cambiar la comisión, el envío sin peso y los colores de la ganancia
  (Productos → Costos ML) sin darle Ajustes.
  Con el **Inventario Básico** salen tres más: «Inventario Básico: Inicio», «…: Reportes» y «…: Promociones, Catálogo PDF y Presupuestos» (ver [15a](#15a-inventario-básico-viene-con-automatizaciones)).
- **Ver como:** te muestra el sistema exactamente como lo ve esa persona, sin poder guardar nada.
- **Cambiar contraseña / Desactivar:** cierra las sesiones abiertas de esa persona. Al desactivar, su historial se
  conserva.

---

## 15. Inventario (solo con el módulo Inventario)

*Cómo lo pregunta la gente:* productos, catálogo, inventario, ventas, compras, entró mercancía, vincular publicaciones, combos, packs, kits, promociones, reportes, tasa, ajustes.

**La ⓘ junto al título** (Ventas, Compras, Inventario, Facturas, Productos, Publicaciones, Reportes, Finanzas, y también
en Automatizaciones) resume en pocas líneas cómo funciona esa sección: tócala para abrirla o cerrarla. Lo que dice cada
una está en [Notas ⓘ de cada pantalla](#20-notas--de-cada-pantalla).

> Este espacio se prende por empresa (plan Completo). Si no lo ves, tu empresa trabaja «todo desde MercadoLibre».

### 15a. Inventario Básico (viene con Automatizaciones)

*Cómo lo pregunta la gente:* inventario básico, inventario sencillo, inventario completo, modo completo, probar inventario, por qué no veo Ventas ni Compras, qué trae el inventario.

- **Qué es el Inventario Básico:** el mismo espacio Inventario, pero **se llena solo con lo que ya está en tu MercadoLibre**: no
  cargas productos, no registras ventas ni llevas stock. Arriba, en el selector de espacios, sale **Inventario** como
  siempre (con un **punto verde** hasta que entras la primera vez). Viene con
  Automatizaciones. Al entrar al sistema llegas a **Automatiza** (con el Modo Completo, al Inicio del Inventario); si abres una pantalla que es solo del Completo (Ventas, Productos, Compras…), también te lleva a Automatiza. En el
  celular, la barra de abajo del Básico tiene **Inicio, Publicaciones, Reportes y ✦** (Modo Completo, solo el símbolo) (lo demás en **Más**).

Trae:

- **Inicio:** **Vendiste en MercadoLibre** (monto en dólares; las ventas en bolívares se pasan con el BCV del día de la
  venta), **Ventas en ML**, unidades y ticket promedio contra el período anterior, el gráfico acumulado de ventas, tus
  **más vendidos** (por publicación, con su foto; «Ver todas las ventas» abre Reportes → Ventas en ML con esas fechas), ventas por cuenta, Atención en MercadoLibre y calificaciones. No trae ganancia, «Para hoy» ni bonos
  (piden costos y ventas registradas).
- **Publicaciones:** Mis publicaciones (editar en ML), **Promociones** (Venezuela) y **Catálogo PDF** (sale de tus
  publicaciones: título, foto, precio y disponible) y **Presupuestos** (cotizaciones con tu logo armadas con tus
  publicaciones —precio en dólares, lo publicado en bolívares pasa con el BCV— más ítems libres; como no hay Ventas,
  «Aceptado» solo marca el estado). Sin Vincular: eso es del Modo Completo.
- **Reportes → Ventas en ML:** Reportes tiene cuatro pestañas: Ventas en ML, Tendencias, Agotadas que se vendían y, en
  Venezuela, Cobros de envíos ME. **Ventas en ML** (todas tus ventas de MercadoLibre sin las canceladas: «Este mes», «Mes pasado», 7 o 30
  días o «Elegir fechas»; ventas, unidades y monto contra el período anterior —en Venezuela en $ con el BCV del día y
  en Bs—, una tarjeta por cuenta que filtra al tocarla, y la lista de a 50 por página con «Anterior / Siguiente», con la foto de la publicación vendida en cada venta).
  Arriba de la lista, el **Top de productos** en esas mismas fechas: **más vendidos en unidades** y **más vendidos en monto**
  (en la computadora lado a lado; en el celular, «Por unidades» / «Por monto»), con foto, variante y el % contra el período
  anterior. **Top 10** por defecto; se cambia a 20, 50 o 100 y se recuerda en ese navegador. En una venta con varios
  productos el monto se reparte por unidades. En Venezuela, si una venta no tiene tasa BCV guardada para su día, no suma
  en $ y se avisa (las tasas se guardan desde el 03-11-2026).
- **Reportes → Tendencias:** para decidir qué comprar: eliges el **mes** (por defecto el último completo; el mes en curso se compara al mismo
  ritmo, llevando lo de antes a los días que van) y **contra qué** compararlo: **promedio de los 3 meses anteriores** (por
  defecto), **mes anterior** o **mismo mes del año pasado**; y la cuenta si tienes varias. Cuatro listas con cuántos hay en
  cada una: **Subiendo**, **Bajando**, **Nuevas que venden** y **Dejaron de venderse**. Cada producto: foto, unidades
  antes → ahora, % y el **stock de hoy en ML** (publicaciones activas o pausadas); **Reponer** = va en aumento y el stock no
  le alcanza para un mes a ese ritmo; **Sin stock** en rojo. Solo entran productos con al menos 3 unidades en alguno de los
  dos lados. Cada producto es una **publicación** (su número MLV/MCO) con su variante: aunque cambies el título (o ML lo
  sugiera) sigue siendo el mismo, y se muestra con el título de hoy y la cuenta. La misma mercancía en dos cuentas
  sale como dos publicaciones.
- **Reportes → Agotadas que se vendían:** publicaciones sin stock en ML que vendieron en los últimos 30 días y cuántas
  ventas dejaste de hacer, estimado: lo primero que conviene reponer.
- **Reportes → Cobros de envíos ME (Venezuela):** lo que MercadoEnvíos debía cobrarte por las
  guías de cada mes, según el peso de cada publicación que trae Pagos ME, contra lo que te facturó; si una guía no tiene
  peso se estima con el promedio, y si ML todavía no factura el mes dice «Aún no lo factura». Arriba eliges **Año** y
  **Mes** (04-12-2026): solo salen los meses con guías en Despachos o en Pagos ME, arranca en el último mes cerrado y consulta sola al
  cambiar. El año solo aparece si hay más de uno. El mes en curso muestra lo que llevas («Lleva para cobrar»): ML lo factura
  en los primeros días del mes siguiente. Si no hay tasa BCV de ese mes, lo facturado sale solo en bolívares. Si faltan
  pesos, un aviso dice por qué y qué hacer: sin la extensión de Pagos ME conectada (hay que instalarla y traer los pagos),
  con los pesos viejos (llegan solos con la primera traída del día: trae tus pagos) o con publicaciones sin peso en el
  portal de MercadoEnvíos. **De dónde sale el peso de cada guía** (04-12-2026): venta registrada → el peso del producto;
  si no, el de la publicación en el portal de MercadoEnvíos y, si el portal no lo tiene, el del producto vinculado a esa
  publicación (Inventario). Las publicaciones pausadas o terminadas **conservan su último peso**: sus guías de meses pasados no
  quedan «sin peso». Desde la extensión 1.4.2 de Pagos ME (04-12-2026) se traen también las **pausadas con su peso**, solas,
  aunque nunca hayan estado activas mientras se leía el portal; con una versión anterior solo llegan las activas. Si se
  cambia un peso en el portal, entra con la siguiente traída de pesos (la primera del día de Pagos ME o «Actualizar
  pesos»); para el peso de los productos mandan las publicaciones activas, y una pausada solo llena un producto que todavía
  no tiene peso (nunca cambia uno puesto a mano o traído antes). Si las publicaciones de un producto pesan **distinto**, no se elige un peso solo (ni
  promedio ni el mayor): casi siempre es un kit o pack vinculado como 1 unidad; se corrige el vínculo (ver «Pesos distintos en ML»). Abajo, la nota **«Cómo cobra MercadoLibre los envíos»** (05-12: acortada a 3 puntos + «Aquí se calcula igual»). En Ver detalle (05-12): «Debías pagar» lleva en la misma línea las guías estimadas con el promedio y su «Ver cuáles»; sin los cargos del portal de un mes cerrado, antes del día 6 del mes siguiente dice cuándo llegan y después «ya debieron publicarse» con **⟳ Traer ahora** (sin mencionar versiones de la extensión). Texto anterior de la nota: cobra cada guía (por peso y por cuántos
  envíos del mes; cobro a destino no), suma el mes en dólares (como el portal de MercadoEnvíos), cierra el mes el último día
  (por la fecha de cada venta) y cobra el total como «Cargo especial» hacia el día 6 o 7 del mes siguiente, **en bolívares a
  la tasa BCV del día en que factura** (una sola tasa, no la de cada venta; los cargos especiales vienen en otra línea).
  Comprobado el 04-12-2026 con los cargos del portal: factura = Cargos por envíos × BCV del día de la factura. **Aquí se
  calcula igual**: cada guía en dólares con la tabla; con la factura ya emitida, «Debía cobrar» en Bs usa esa misma tasa y
  la factura se pasa a dólares con ella («Factura … = $X a la tasa BCV del día en que facturó · ✓ coincide con los Cargos por
  envíos de MercadoEnvíos» o «no coincide», con la diferencia). Mientras ML no factura (mes en curso), los bolívares son un
  estimado con la tasa de cada día; si una guía no tiene tasa guardada de su día, se usa la de fin de mes y la tarjeta lo dice. Si la factura no se pudo leer (MercadoLibre permite pocas consultas por minuto y a veces pide esperar), la tarjeta dice **«No se pudo leer la factura»** (no «Aún no factura») con **Reintentar**: si ML pidió esperar, cuenta 60 s y reintenta solo; las facturas ya leídas quedan guardadas y solo se vuelve a pedir la que falló (08-12-2026).
  Con los cargos del portal, debajo de la comparación sale **«De dónde sale la diferencia»**: guías tuyas que ML no cobró
  (si son de días en que Pagos ME todavía no traía los pagos, casi siempre son con cobro a destino, que paga el comprador),
  cargos especiales, cobradas que no están aquí y lo que mueven los pesos o montos distintos en las que sí cobró. Cuentan las guías de Despachos y las de Pagos ME, y hacen falta todas las ventas
  del mes (del 1 al último día).
  **Validación por cuenta** (04-12-2026): se comparan las guías de Despachos con las de «Envío Gratis» que trae Pagos ME
  (por la fecha de la orden; cobro a destino y retiro no cuentan). Tres casos: (1) la cuenta **no trae pagos** con Pagos ME
  ese mes → sin cifras, con lo que hace falta (Pagos ME + Despachos, todas las ventas del mes calendario); (2) a Pagos ME
  le **faltan días** del mes (guarda las ventas de los últimos 7 días: un día queda cubierto si hubo una traída en esa
  semana; un día sin Pagos ME igual cuenta si ese día se subieron guías a Despachos, p. ej. antes de empezar a usar Pagos
  ME) → sin cifras, dice qué días faltan y que trayendo los pagos al menos una vez por semana el mes siguiente sale
  completo (05-12: si la cuenta **empezó a traer pagos dentro de ese mes** y faltan los primeros días, dice en cambio que esas ventas ya no se pueden traer —el portal guarda 7 días— y que ese mes no se compara completo, el siguiente sí); con «Ver lo que hay igual» muestra las cifras con el aviso de los días que faltan. **Guías sin peso** (05-12): el aviso da los pasos en orden — verificar que la extensión sea la 1.4.3, traer los pagos con el botón **⟳ Traer ahora** del mismo aviso (pide la traída con relectura de pesos, también de las pausadas, la sigue y al terminar recalcula el reporte; si la PC no responde o una cuenta falla, lo dice) y, si siguen, cargar el peso en el portal de MercadoEnvíos — «Ver cuáles» lista ahí mismo esas guías (día, cuenta, producto, venta, guía); (3) **mes completo** → «✓
  Están todas tus ventas» y la comparación; si hay guías que trajo Pagos ME y no se subieron a Despachos, dice cuántas
  («N guías no pasaron por Despachos»): se cuentan igual. Desde el 04-12-2026 es la **única** pantalla de este cálculo:
  «Costos ML» salió de Finanzas y se mudó aquí (también para las empresas con Finanzas). En cada cuenta, además,
  **Mi página** (el cargo aparte) y **«Ver las N guías»**: día, guía, transportista y venta, productos, peso y costo
  (con «~» las estimadas por falta de peso; marcadas «Pagos ME · no está en Despachos» las que no se subieron) y un filtro
  «Solo las que conviene revisar». El peso de una venta registrada es el de su producto y, si el producto no tiene, el de
  la publicación de esa venta en MercadoEnvíos. Quien tiene el permiso **Configurar costos ML** ve **«Editar la tabla»**
  dentro de «Ver la tabla con la que se calcula» (solo si MercadoLibre publica una nueva: recalcula todos los meses).
  Si con el mes completo la diferencia es de hasta ±2 %, la tarjeta sale en verde con «✓ Diferencia normal (X %):
  lo que queda suele venir de algún peso distinto, de las guías estimadas o de guías con cobro a destino que Pagos ME no
  conoció (MercadoLibre no las cobra)». Solo sale en las cuentas que caen en ese margen.
  En cada cuenta (04-12-2026): **«Otros cargos especiales»** del mes, con fecha, Bs y ≈ $ (los «Cargo especial» que no
  son el cobro de envíos; la API de ML no dice qué son ni de qué guía, suelen ser excesos de peso; no entran en la
  diferencia y el detalle está en MercadoEnvíos), y **«Ver la tabla con la que se calcula»** (cerrada): los rangos de peso
  con los 3 precios (3–50, 51–150 y más de 150 envíos), con resaltada la columna que le toca a la cuenta ese mes.
  **Cargos de MercadoEnvíos guía por guía** (04-12-2026, extensión de Pagos ME 1.4.2 o más nueva): la extensión lee
  sola, en la primera traída del día, la pantalla **Cargos Especiales** del portal de MercadoEnvíos del mes anterior y el de
  antes (ML publica el mes cerrado hacia el día 6). Con eso la tarjeta compara contra **«MercadoEnvíos cobra»** (el total
  por pagar del portal, en dólares, con los envíos confirmados, los cargos por envíos y los especiales) en vez de la
  factura, que queda como dato debajo. Una línea dice cuántas guías coinciden, cuántas tienen otro peso o monto, cuántas
  cobró ML y no están en Despachos ni en Pagos ME, y cuántas tuyas no cobró ML. **«Ver los cargos de MercadoEnvíos»**
  abre las mismas listas del portal: **Cargos por envíos** (fecha, orden, producto, tracking, empresa, peso real y monto,
  con lo de aquí al lado y una marca: Igual, Otro peso, Otro monto, Sin peso aquí, No está aquí; filtro «Solo las que no
  coinciden»), **Cargos especiales** (sobrepeso: peso de la orden, peso final y monto) y **Que ML no cobró** (tus guías
  que no están en los cargos: suelen ser cobro a destino de días que Pagos ME no leyó, otra cuenta o anuladas), con
  dos botones de descarga en Excel, por separado: **Reporte de MercadoEnvíos** (resumen, Cargos por envíos y Cargos
  especiales, con las columnas del portal) y **Nuestro reporte** (las guías de Despachos y Pagos ME con peso, rango,
  costo según la tabla, de dónde salió y si la cobró MercadoEnvíos; está aunque la cuenta no tenga los cargos del portal).
  Con los cargos del portal no se ocultan las cifras aunque falten días en Pagos ME.
  Sin la extensión al día sigue el cálculo de antes con la factura, y un aviso dice que con la 1.4.2 se ven los cargos.
  **Cobro a destino de ventas viejas** (04-12-2026, extensión 1.4.3): la etiqueta no dice si una guía es de cobro a
  destino; lo dice el portal («Método de envío») y Pagos ME lo guarda, pero solo lee los últimos 7 días. Para las ventas
  con guía en Despachos de los últimos 90 días que Pagos ME nunca leyó (de antes de empezar a usarlo), la extensión le
  pregunta al portal solo su método de envío: hasta 50 por traída, al final (nunca la frena), de a 5, y si el portal está
  lento o da error para y sigue en la próxima; cada venta se pregunta una sola vez. Las de «Cobro a destino» salen de
  Cobros de envíos (ML no las cobra), igual que las que trae Pagos ME. Solo lee. Primero pregunta por las guías que ML no
  cobró en un mes del que ya están los cargos del portal (las sospechosas de cobro a destino) y después por las demás.
  **Tarjeta simple** (05-12-2026): cada cuenta muestra tres números grandes (**Debías pagar**, **Te cobraron** —envíos
  más cargos especiales, con la fecha de la factura— y **Diferencia** con el % y «normal» o «revisar»), un estado
  arriba (Todo en orden, Revisar, A tu favor, Aún no factura), **«Por qué»** en pocas líneas que suman exacto la
  diferencia (sobrepeso, guías que no te cobró, cobradas que no están en tus ventas, pesos o montos distintos; cada una
  abre sus guías) y una frase: «No vale la pena revisar» (hasta 2 % o menos de $1) o «Revisa: ML te cobró $X de más en
  N guías · Ver cuáles». Abajo, discretos: **Ver detalle** (todo lo de abajo), **Descargar** (los Excel) y **Cerrar
  mes**.
  **Conciliación** (05-12-2026, con los cargos del portal, dentro de Ver detalle): la cuarta tarjeta es **«Sin explicar»** y debajo una línea
  dice **«✓ Cuadra al centavo»** (o «No cuadra: $X sin explicar», en rojo) y la factura: «Factura ML Bs X = portal $Y ×
  BCV Z ✓ al bolívar». La tasa es la **BCV con sus decimales** del día en que factura (se guarda aparte; los precios y
  los Bs del resto del sistema siguen con la redondeada). Si ML usó una tasa con otros decimales, lo dice: «✓ (ML usó W:
  ±Bs N por la tasa)». La tarjeta del portal muestra solo los **Cargos por envíos**; los especiales van aparte (son otra
  línea de la factura). **«Ver conciliación»** abre las líneas: Debía cobrar (tus guías) − guías que ML no cobró ±
  guías con otro peso o monto (lo de ML − lo tuyo) + cobradas que no están − guías que ML puso solo en Cargos
  especiales = Cargos por envíos del portal guía por guía (± el redondeo del portal contra su total), y **Sin
  explicar** (lo que no cierra; tiene que dar $0,00). Cada línea calculada por su lado, con **«ver guías»**: las no
  cobradas con la fecha de la venta y el método del portal (una «Envío Gratis» con venta del mes anterior probablemente
  la cobró ML en ese mes), las de otro peso o monto guía por guía, y las cobradas que no están. Si el total del portal
  no es la suma de su detalle, lo avisa. **Conciliación (Excel)**: hojas Conciliación, Factura, No cobradas, Otro peso
  o monto y Cobradas que no están, para el contador. **Cerrar el mes** (permiso Configurar costos ML, cuando ML ya
  facturó): congela los números («Cerrado», fecha y quién); una traída posterior no los cambia, y si lo de ahora se
  mueve sale «Cambió después del cierre: …». **Reabrir el mes** no borra el cierre: queda en el historial.
- Ventas, Inventario, Compras, Productos, Finanzas y Ajustes no están: si entras a esas direcciones vuelves al Inicio.
  Llegan con el **Modo Completo**, que es opcional.
- **✦** (desde el 05-12 solo la estrella azul, sin la palabra «Modo»; en el menú y en la barra del celular): la pantalla **Modo Completo ✦** («Cámbiate al
  Modo Completo») explica qué ganas con el Modo Completo (el inventario completo)
  (05-12: la MISMA lista corta que el plan Completo de /precios y Mi plan, el inicio y Cómo funciona — `lib/modoCompleto.ts`: stock real sincronizado con MercadoLibre, ventas de MercadoLibre con un clic y ventas por fuera, ganancia y rentabilidad real, análisis de reposición para que no te quedes sin stock, compras, kits, combos y presupuestos, reportes con Excel, «Para hoy» y análisis de tu negocio — 05-12: el plan Completo muestra solo esta lista, sin «Promociones en lote», que ya vienen con el Básico; en Venezuela con Pagos ME además «Pagos ME dentro de Ventas») y qué tienes que cargar y usar (una vez: productos, costos y vínculos; cada día: confirmar y registrar ventas; al llegar mercancía: la compra). **Probar 15 días gratis** (solo el admin; un empleado ve «Pídeselo
  al administrador de tu cuenta») abre una ventana con hasta cuándo va y esos pasos del día a día; hay que marcar
  «Entiendo…» y tocar **Activar 15 días gratis**. Se activa al instante (una sola prueba por cuenta) y lleva a traer los
  productos desde MercadoLibre. Si la prueba ya se usó (desde el 05-12-2026), arriba dice «Pásate al Modo Completo» y el botón es **Contratar el Modo Completo**: abre **Mi plan** con el Completo ya elegido (con plan pagado, **Mejorar mi plan → Completo**, pagas solo la diferencia; en la prueba de la cuenta, el plan Completo); debajo, **¿Dudas? Escríbenos** (Telegram). Los empleados ven «Lo activa el administrador de la cuenta».
- **Empleados:** el admin decide quién lo ve en **Mi cuenta → Mi equipo → Permisos**: «Inventario Básico: Inicio»,
  «Inventario Básico: Reportes» e «Inventario Básico: Promociones, Catálogo PDF y Presupuestos» (los tres muestran montos). Sin
  ninguno, el empleado no ve el espacio Inventario.
- **Pasar al Modo Completo** (con la prueba de 15 días o el plan Completo): no hay que cambiar nada. Aparecen
  Ventas, Inventario, Compras y Productos; lo del Básico sigue (Publicaciones, Promociones, Catálogo, Presupuestos) y en
  **Reportes** siguen **Ventas en ML**, **Tendencias**, **Agotadas que se vendían** y **Cobros de envíos ME** (grupo «Desde MercadoLibre»). Los
  presupuestos hechos en el Básico quedan. Los permisos «Inventario Básico: …» de los empleados **no** dan acceso a
  costos en el Completo: ahí el admin marca los del Completo. Si el Completo se termina (fin de la prueba o cambio de
  plan), vuelves solo al Básico con todo como estaba.

### 15b. Modo Completo (el inventario completo)

**En el celular** (20-11-2026): Inventario, Productos, Compras, Importaciones, Márgenes, MercadoEnvíos (con el peso
editable en la tarjeta) y Promociones (con su casilla para marcar) muestran cada producto, publicación u orden como una
**tarjeta** (en vez de la tabla ancha), con lo importante a la vista: en Inventario el stock grande, el estado, el precio y
los botones **🏷 Etiqueta** / **Ajustar**, con una fila **Ordenar:** (Nombre, Stock, Código, Estado…); en Compras e
Importaciones la orden, el proveedor, el estado, lo recibido y el total. En Productos cada tarjeta trae su casilla para
marcar y aplicar el **recargo en lote** también desde el celular. Los paneles de detalle se desplazan completos, la
ventana **Recibir mercancía** deja siempre a la vista **Cancelar** y **Confirmar** aunque la orden tenga muchos productos,
y al cargar una compra o importación cada producto va en dos líneas (nombre arriba; cantidad, costo y total abajo). Las
barras de abajo (Stock en ML, cambios sin guardar de una publicación) quedan encima del menú inferior. En Inicio, Automatizaciones (Preguntas, Mensajes, Stock, Calificaciones), Mi cuenta, Mi IA, Mi plan y Pagos ME ninguna tarjeta se corre de costado con un nombre largo, y el historial de tasas de Ajustes muestra cada cifra en una sola línea. También en el celular: Finanzas (montos uno debajo del otro), Bonos de Ajustes, Despachos, Configuración de Calificaciones y los enlaces largos en Preguntas y Mensajes ya no se salen de la pantalla. Mi cuenta → Mi equipo muestra una fila por persona que se despliega con todo lo suyo.

- **Inicio:** cómo va tu negocio (rehecho el 19-11-2026; gráfico acumulado el 20-11-2026). Sin título. Arriba, **lo de hoy** (desde el 20-11-2026, **igual para el
  admin y el empleado**: sale lo que tu usuario puede hacer según los módulos de la empresa y sus permisos, no según el
  rol), en la tarjeta **Para hoy**, con una columna por área de trabajo. El **título** de cada columna (Ventas ›,
  Compras ›, Inventario ›) lleva a esa sección; el botón **+** crea algo nuevo (al pasar el mouse dice «Nueva venta» /
  «Nueva compra»). Debajo salen **solo las tareas que tienen algo** (las que están en 0 no se muestran); cada una lleva a
  su lista:
  - **Ventas:** Por confirmar · Por despachar (con Despachos = envíos de la jornada abierta + las etiquetas del lote
    pendiente + los que están En espera; al pasar el mouse dice cuánto es cada uno; lleva a Despachos; sin Despachos, «Procesadas» o «Por descargar») ·
    Borradores.
  - **Compras** (con permiso de Compras): con **compras por etapas**, Por finalizar · Compras en camino · Importaciones
    en camino con sus cajas (punto gris = dato, no tarea). Con **compras básicas** la compra nace finalizada, así que no
    hay pendientes: la columna dice **Al día** y el **+** es **Entró mercancía**. El **+** sale con permiso de crear
    compras; con importaciones abre el menú Compra local (o Entró mercancía) / Importación.
  - **Inventario:** Sin stock · Por reponer (sin Reponer: Stock bajo), con punto gris porque es el estado del stock. En
    Venezuela (04-12-2026), **Pesos distintos en ML** con punto naranja (tarea): productos cuyas publicaciones pesan
    distinto en MercadoEnvíos, casi siempre un kit o pack vinculado como 1 unidad; lleva a Productos → MercadoEnvíos con
    ese filtro, y se corrige en Vincular («Es un kit…» o «trae N u.») o eligiendo el peso con un clic. El sistema no
    elige el peso solo.
    En caída y Remate están en Inventario → Reponer.
  - Si una columna no tiene nada: **✓ Al día**.
  - En el encabezado de la tarjeta (VE), la tasa en **una píldora**: **Bs/$ 919 · 1.066 · 16%** (BCV · paralelo · diferencial). Al pasar el
    mouse o tocarla abre el detalle: oficial, paralelo, diferencial (cuánto más cara está la paralela), exceso y Descuento
    ML (con permiso de costos), la fecha, ↻ actualizar (solo el dueño de la plataforma) y **Ver historial →** (quien
    entra a Ajustes). Después el bono
  (si lo tienes: «Bono del mes · Vendido $X · Bono $Y», lo que le corresponde al equipo este mes: el bono de la última meta alcanzada, no la suma de las fases; y la barra por fases) y el panel **Cómo va tu negocio**, con los botones **Hoy / Mes / Trim. / Año / Fechas…** (Fechas… abre
  desde/hasta y **Aplicar**; elegidas, el botón muestra el rango, p. ej. «1–20 nov»), que **mandan
  sobre todo lo de abajo** (no sobre los pendientes), siempre contra el período anterior (Hoy = ayer a esta hora; Mes =
  el mes pasado hasta el mismo día; Año = el año pasado hasta el mismo día; fechas = los mismos días justo antes): la
  dos cifras grandes, **Vendiste** (punto azul) y **Te quedó** (ganancia, punto verde), cada una con su ▲▼; debajo,
  «Te quedó = vendiste − costos» —mercancía + comisión ML— y la **rentabilidad** sobre el costo de la mercancía (07-12),
  y al lado **Ventas registradas** (las procesadas en Ventas de este sistema; las de
  MercadoLibre, registradas o no, están abajo por cuenta), **Unidades vendidas** y **Ticket promedio**, cada una con su
  ▲▼ contra el período anterior; si antes había poco (menos de 5, o el cambio pasa del 100 %) dice **«▲ antes 1»** en vez
  de un % engañoso. El gráfico es **acumulado**: cuánto llevas desde el inicio del período, día a día (los días sin ventas
  la línea queda plana), con dos pestañas, **Ventas** (línea azul) y **Ganancia** (línea verde), y la **línea gris** =
  cuánto llevabas el período anterior a la misma altura (Mes = mes pasado a la fecha; Hoy = ayer, por hora; Año = año
  pasado, por mes). Con Hoy / Mes / Año el eje llega al **fin del período** (23 h, último día del mes, diciembre): tu
  línea termina en hoy y la gris sigue hasta el final con su monto en gris (en cuánto terminó el período anterior: tu meta;
  en la leyenda, «cerró $X»). Si el período anterior no tuvo ventas (empresa nueva), no hay línea gris ni «antes»:
  no hay con qué comparar.
  Si la de color va por encima de la gris, vas mejor que antes. Arriba, la leyenda con el total de cada
  línea; al final de la línea, el valor de hoy. Al pasar el dedo o el mouse: lo que llevabas ese día, lo del período
  anterior, la diferencia (▲▼) y lo de ese día solo. Al cambiar el período, el gráfico anterior queda a media luz hasta
  que llega el nuevo. Abajo, en dos columnas: a la izquierda **Más vendidos** (top 5 y cuánto subió o bajó —«▲ antes
  2», «antes 0» si antes no vendió—; la barra sale solo si no vendieron todos lo mismo; «Ver todos los productos» abre
  Reportes → Ventas → Por producto con esas fechas); a la derecha **Por cuenta de MercadoLibre** (ventas, «antes N» y el
  monto en **$**; en VE, los Bs pasados a $ con la tasa oficial de cada día y al lado los Bs), **Atención en MercadoLibre** (desde 03-12 en todas las cuentas con Automatizaciones; preguntas, tiempo de respuesta, cuántas respondió la
  IA, ventas por pregunta) y **Calificaciones** (con 1 o 3 cuentas va como tarjeta al lado de la última cuenta; con 2 o 4, en
  una línea abajo; las negativas y contradictorias se marcan solo si hay. **Cada número lleva a su lista** en
  Calificaciones → Me calificaron: neutrales, negativas o contradictorias, filtradas, con «Ver todas»; positivas y el
  título, a la página completa con el termómetro. Contradictorias cuenta solo las que se pueden corregir: el comprador
  dijo SÍ y tú NO; al revés MercadoLibre ya la dio por concretada y no se puede cambiar). Ganancia y costos solo con el permiso de costos.
  **Inicio sin el permiso de costos** (empleado): el mismo bloque de arriba (Ventas, Compras, Inventario y tasa, con
  lo que su usuario puede hacer); el bono (si lo ve); **Ventas
  del mes** (cuántas van sumadas día a día, en azul, con el ▲▼ contra el mes pasado a la fecha y en gris cómo iban los
  meses anteriores ese mismo día); y con Reportes, abajo y del mes, los más vendidos (en unidades), atención,
  calificaciones y «Se están cayendo». La palabra «Spread» ahora es **Diferencial** en todo el sistema.
- **Primeros pasos con tu inventario** (arriba en el Inicio, para quien ve Productos, mientras falten pasos): una lista
  con tu avance que **se marca sola** a medida que lo haces, con un botón para ir a cada pantalla y **¿Cómo?** con la
  explicación corta. Los pasos:
  1. **Conecta tu cuenta de MercadoLibre** (si tu plan trae las cuentas de ML): botón Conectar, entras con tu cuenta
     de ML y aceptas. Así tus productos salen de tus publicaciones y las ventas de ML llegan solas.
  2. **Crea tus productos:** en Productos → «Importar desde ML» marcas tus publicaciones (o cada color/modelo) y pones
     su costo; cada una queda como producto ya vinculado. También se crean a mano con **+ Producto** (nombre, costo y
     recargo sobre costo con el medidor; el precio se calcula solo).
  - **Pon el peso de tus productos** (Venezuela; dice cuántos faltan): en Productos →
     MercadoEnvíos, el peso sale del portal (con Pagos ME se pide solo al importar o vincular, o de una vez con
     **↻ Actualizar** (arriba, junto a la campana)); los que el portal no tenga se escriben a mano. Solo cuentan los productos vinculados a una
     publicación **activa** de ML (los que no vendes en ML o ya no traes no cuentan; si reactivas una publicación sin peso,
     vuelve a contar). Se marca hecho cuando todos esos tienen peso. En MercadoEnvíos, el filtro **Sin peso · en ML** muestra
     justo esos; **Sin peso (todos)** incluye los demás.
  3. **Pon el stock que tienes hoy:** en Inventario, en cada producto **Ajustar** y escribes cuántas unidades tienes.
     Después el stock baja con las ventas y sube con las compras.
  4. **Registra tu primera venta:** en Ventas → **Por confirmar** confirmas las ventas de MercadoLibre (quedan
     registradas con sus productos); las de fuera de ML, con **Nueva venta**.
  5. **Carga tu primera compra:** en Compras → **+ Compra**: proveedor, productos, cantidades y costo; al recibirla el
     stock sube solo.
  6. **Mira cuánto ganas:** cuando una venta queda procesada, el Inicio muestra ventas, costos, ganancia y rentabilidad, los más
     vendidos y qué reponer; el detalle con Excel está en Reportes.
  Ocupa poco: muestra **un paso a la vez** («Paso 2 de 6», con puntos de avance), su explicación y el botón para ir;
  al hacerlo pasa sola al siguiente. **Ver todos** despliega la lista completa con lo hecho marcado. Al final hay una
  **recomendación** que no hace falta para terminar: conocer **Publicaciones** y **Reportes** en el Manual de
  Inventario (Aprendizaje → Manuales). **Ocultar** pregunta antes y la esconde para toda la empresa; se vuelve a abrir
  cuando quieras desde **Aprendizaje → Manuales → Manual de Inventario → «Ver la guía de Primeros pasos»**. Al
  completar todo sale «Listo» con la recomendación y **Cerrar guía**. Los productos creados a mano también cuentan
  para el paso 2 (no hace falta importarlos desde ML).
- **Fotos de los productos:** cada producto muestra su foto en Productos, Inventario (lista y panel del producto),
  Compras e Importaciones (lista de órdenes, detalle y al cargar la orden), Ventas (lista y al cargar la venta),
  Reportes (Inventario, En tránsito, Stock), Completar costos, Márgenes y MercadoEnvíos (al tocarla se ve grande).
  Si la carga de fotos falla, se reintenta sola a los pocos segundos. Sale sola de la publicación de ML vinculada (si es una variante, la foto de ese color o
  modelo; si está en varias publicaciones, la activa con más stock). En la ficha del producto: **Cambiar foto** (o
  **Subir foto**) pone una tuya, y **Usar la de MercadoLibre** vuelve a la de ML. Sin foto: cuadro gris «Sin foto».
  Las hojas impresas (recepción y conteo) no llevan fotos.
- **Pesos (Publicaciones → Mis publicaciones → Pesos y envío gratis, Venezuela):** el peso de cada producto sale **solo** del portal de
  MercadoEnvíos (el que usa ML para el envío gratis), por medio de sus vínculos: Pagos ME lo trae en la primera traída
  del día. En la ficha y en MercadoEnvíos se ve con la marca **ME** y no se edita a mano. El peso es **solo** el del portal (nunca el que declara la
  publicación). Pasa al producto al crear, importar o vincular, y si a alguna publicación vinculada le falta, el sistema
  **pide solo** una traída de pesos a Pagos ME (llegan en 1 a 3 minutos con la PC prendida; no se repite si ya se pidió
  en la última media hora). También de una vez con **↻ Actualizar** (arriba, junto a la campana), línea Pagos, guías y pesos (con Pagos ME).
  MercadoEnvíos está para toda empresa de Venezuela con Inventario; el descuento máximo y el aplicado se ven solo con
  el módulo Descuento ML. A mano solo los productos que el portal no da. **Pesos distintos
  en ML** = sus publicaciones pesan distinto en el portal: casi siempre un pack sin marcar «trae N u.» o un vínculo mal
  hecho; se revisa en Vincular o Stock, o se **elige con un clic** uno de los pesos que trae ML (en MercadoEnvíos o en la
  ficha del producto). Precios, rentabilidad, Promociones y Costos ML usan ese mismo peso.
- **Publicaciones de MercadoLibre en la ficha del producto:** se ven los códigos MLV vinculados (cuenta, variante,
  «trae N u.») **solo de lectura**. Para vincular o corregir: botón **Vincular publicaciones →** / **Ver o vincular publicaciones →** (abre Vincular con ese producto: las que ya tiene y las que el sistema cree que son suyas)
  (abre Publicaciones → Mis publicaciones → Vincular con ese producto). Los vínculos se hacen en un solo lugar.
- **Stock en ML: cómo está ordenada (17-11).** Arriba, **3 tarjetas** con lo que hay que hacer; cada producto cae en UN
  solo grupo (por prioridad), así los números suman lo que falta sin repetir:
  🔴 **Vende de más** (ML ofrece lo que no tienes: riesgo de reclamo) · 🔵 **Tienes y no vendes** (hay unidades y ninguna
  publicación activa las ofrece: pausadas o en 0, a propósito o sin querer) · 🟡 **Por ajustar** (cantidades distintas a lo
  sugerido o pausadas por falta de stock para reactivar). Al entrar se abre la más urgente que tenga algo.
  **Arreglar N productos** (en cada tarjeta, quien puede cambiar el stock): primero muestra la lista de lo que cambia en ML
  («PIKEKE · Talla M: 0 → 24 · se reactiva») con casillas para desmarcar, y recién ahí **Aplicar N cambios en ML**. Con el
  inventario NO marcado al día, en lote solo se arregla «Vende de más» (bajar es seguro); lo demás, uno por uno.
  **Para decidir** (pestaña gris): lo que el sistema no resuelve solo, con la etiqueta del motivo: «Quedan pocas: elige a
  mano», «Al reactivar queda sin envío gratis», «¿Pack o combo?». **Todos**: todos los productos, con el buscador.
  **Filtros** (botón): estado en ML (activas/pausadas) y cuenta. **⚙ Ajustes** (arriba): «Mi inventario está al día»,
  reserva de seguridad y cómo se calcula el disponible. Las **pausadas a mano** no se reactivan solas: se activan en la
  fila si fue sin querer. Lo marcado «No sincronizar» no cuenta.
  **Una etiqueta por fila** (del color de su tarjeta, junto al nombre): 🔴 «Urgente: tienes 0, ML ofrece 2» ·
  🟠 «ML ofrece 10, tienes 1» · 🔵 «Tienes 161 · ninguna activa» · 🟡 «ML 5 → quedará 2». En cada tarjeta lo más urgente
  va arriba (Vende de más: primero los de 0; Tienes y no vendes: los de más unidades; Por ajustar: la mayor diferencia).
  **Envío gratis por cantidad (Venezuela, 18-11):** al comprar varias, ML suma el peso del paquete y pide el mínimo de
  ese peso. El sistema revisa **cada cantidad** que el comprador puede llevar (hasta lo que mostrará ML, máx. 20) con el
  precio de hoy (con la promo si tiene). Si alguna queda sin envío gratis, la publicación dice **«⚠ Desde N u. pierde
  envío gratis»** (al pasar el cursor, cuáles y por qué) con el botón **Crear pack**; si todas siguen gratis no dice nada (desde el 20-11 solo se muestra lo que avisa). No cambia lo
  sugerido. **Crear pack** copia la publicación como «… Pack XN» (fotos, categoría, características y descripción), con
  un precio que llega al mínimo de envío gratis de ese peso (sugerido = N sueltas, subido hasta el mínimo si no llega);
  queda **pausada** para revisarla y ya **vinculada «trae N u.»** al mismo producto. Falta registrar su peso (N × peso)
  en el portal de MercadoEnvíos y activarla. Con variantes, se crea desde la variante vinculada.
  La tarjeta Vende de más dice cuántos son urgentes (lo mismo que el numerito del menú). «ML ofrece» cuenta solo las
  publicaciones **activas**: las pausadas no venden, así que no hacen sonar Vende de más.
  **Más de 10 publicaciones** (Arreglar o Pausar/Activar en lote) van por la **cola de MercadoLibre** (60 por minuto):
  arriba se ve el avance y sigue aunque cierres la pantalla. Cada publicación toma lo que calcula el sistema en el momento
  en que le toca (si entra una venta mientras tanto, ya la cuenta).
- **Kit (varios productos distintos en una publicación):** p. ej. «Kit 4 tintas» = 1 negra + 1 cian + 1 magenta + 1
  amarilla. En Vincular con ML (solo el dueño), en la publicación toca **Es un kit…**: agrega cada producto y cuántas trae
  de cada uno («trae N u.») y **Guardar kit** (mínimo 2 productos distintos; 4 del mismo es un combo: «trae 4 u.» en
  Stock). Sale **📦 Kit** con sus productos; **Editar kit** / **Ya no es kit** (queda como compartida). Con kit: ML
  muestra los kits que alcanzan con **todos** (el mínimo: con 10 negras y 3 cian, 3 kits) y lo que cada producto guardó de
  más vuelve a sus otras publicaciones; al registrar la venta entran **todos** sus productos (lo comprado × lo que trae
  de cada uno) y se descuenta cada uno; el envío se calcula con el peso del kit completo. Si algún producto del kit está
  desactivado o en «Quedan pocas», no se toca sola.
- **Vínculo viejo (publicación entera + variantes):** si una publicación con variantes sigue vinculada ENTERA a un
  producto y además cada variante tiene el suyo, en Vincular con ML sale una franja ámbar **«Vínculo viejo»** con
  **Quitar vínculo viejo** (también en la pestaña «Por publicación entera»). Mientras tanto ese vínculo no cuenta para
  la publicación completa (Preguntas, IA, Stock en ML, pesos, fotos, No reponer): manda lo de las variantes. Al vincular
  la última variante, el sistema pregunta si quitas el vínculo entero. Quitarlo no cambia ventas ya registradas.
- **Cómo cargar productos:** si ya vendes en ML → Productos → **Importar desde ML** (crea el producto vinculado, con
  peso y foto). **Cada producto necesita un costo (en USD, mayor que 0)**: sin costo la ganancia de sus ventas saldría
  mal. Las marcadas sin costo se resaltan en ámbar y quedan esperando; se crean solo las que lo tienen.
  **¿Son muchos (50, 100…)?** En la barra de abajo está **Costo estimado: N % del precio → Poner en N**: llena el costo de
  las que no tienen, como ese % del precio de ML (en CO se pasa a USD con la TRM), y quedan marcadas **est.** Las que no
  tienen precio en USD (VE en Bs, CO en dólares) no se pueden estimar: ese costo se escribe a mano. Las ventas de un
  producto con costo estimado guardan ese costo marcado; cuando pones el **costo real** (en **Productos → Completar
  costos**, en la ficha del producto o al recibir una compra) **esas ventas se corrigen solas**. Las ventas con costo
  real no cambian nunca.
- **Completar costos** (Productos → filtro **Costo estimado** → **Completar en lote →**, o
  `/productos/costos`; requiere el permiso de costos): lista los productos con costo estimado, **los más vendidos en 30
  días primero** (con pocos costos reales se cubre casi toda la ganancia). Por fila: el costo (prellenado con el
  estimado), qué % del precio es, cuántas ventas se van a corregir. **Guardar** pone el real y corrige sus ventas; si el
  estimado ya es correcto, **Está bien así** solo quita la marca. Con varios cambiados sale **Guardar N** abajo.
  En **Inicio**, mientras haya ventas con costo estimado en el período sale: «El X % de lo vendido en este período usa
  costo estimado: la ganancia es aproximada · Completar costos». Si no está en ML → Productos → **+ Producto** solo con lo tuyo (costo, recargo, stock); cuando lo publiques,
  lo vinculas y el peso y la foto llegan solos.
- **Traer de ML** (Publicaciones, Importar desde ML, Stock): con **↻ Actualizar** (arriba, junto a la campana); si se leyó hace menos de
  10 minutos no se vuelve a leer (ya está al día).
- **Productos:** catálogo, precios y rentabilidad de cada producto. **Importar desde ML** (botón arriba en Productos; con el catálogo vacío sale grande en el centro) crea productos a partir de
  tus publicaciones (cada una, o cada color/modelo, queda vinculada). En cada publicación nueva, **Es uno que ya tengo**
  abre un buscador: escribes el código o el nombre de tu producto, lo eliges y la publicación queda vinculada a él (no
  se crea otro). Si ninguno coincide lo dice, y se crea como nueva. Clic en una fila abre la ficha; Editar en el pie.
  En Venezuela, la columna **Peso ME** muestra el peso de cada producto y de dónde sale: solo el número = del portal de
  MercadoEnvíos (al pasar el mouse, la fecha en que se leyó), **a mano**, **⚠ distintos** (sus publicaciones pesan
  distinto en el portal: revisar en Publicaciones → Mis publicaciones → Pesos y envío gratis) o **Sin peso**. Se puede ordenar por peso.
- **Filtros de Productos (18-11):** debajo del buscador, solo los que tienen algo y con su número: **Costo estimado**
  (importados con un % del precio; trae **Completar en lote →**), **Sin costo**, **Rentabilidad baja** (por debajo de
  «sana», los cortes de Costos ML) y **Menos de $3** (Venezuela; trae **Revisar márgenes →**, antes un botón aparte).
- **Stock bajo (18-11, una sola regla):** el mínimo de cada producto sale de las reglas de Inventario → Reponer: venta
  por mes × lo que tarda en llegar la mercancía (si vende al menos el mínimo por mes). El máximo, × lo que compras al
  pedir. Si le escribiste un mínimo a mano a un producto, manda ese. «Bajo» = con stock y por debajo de ese mínimo; lo
  usan Inventario (estado y filtro), el Excel, Reportes → Inventario y el «Stock bajo» del Inicio. Ya no está el botón
  «Usar recomendados»: los recomendados se usan solos y se mueven con las ventas.
- **Recargo y rentabilidad (cómo se lee la ganancia; desde el 14-11, en todo el sistema):** son tres palabras.
  - **Recargo sobre costo:** lo que **le sumas** a lo que te costó para sacar el precio (lo decides tú, en el medidor).
    Precio = costo × (1 + recargo). Ej.: costo $2,40 con recargo 80 % → precio $4,32.
  - **Ganancia ($) / Te queda:** los dólares (o pesos) que de verdad te quedan después de MercadoLibre: comisión, envío
    y, en Venezuela, la **pérdida por cambio** (tus bolívares valen menos al pasarlos a dólar paralelo); en Colombia, la
    retención. Ya está restado el costo del producto.
  - **Rentabilidad sobre costo:** ganancia ÷ costo del producto. 44,7 % = **ganas $44,70 por cada $100 que pusiste en
    mercancía**. Se mide sobre el costo igual que el recargo, así se comparan directo: «le sumaste 80 %, te queda
    44,7 %: los otros 35 puntos se los llevan MercadoLibre y el cambio». Es la **misma cuenta** en la ficha, el
    catálogo, Promociones, el Inicio y los Reportes (en Inicio y Reportes con las ventas ya hechas: ganancia ÷ costo
    de la mercancía vendida). Ya no se usa el «margen neto» ni el «% sobre la venta».
  - Cómo explicarlo en una frase: *«El recargo es lo que le sumas al costo; la rentabilidad es lo que de verdad te
    queda. Los dos se miden sobre lo que te costó el producto.»*
- **Recargo sobre costo** (desde el 14-11 reemplaza a las «categorías de ganancia»; antes se llamaba «% de ganancia»): en la ficha (Editar o + Producto) hay
  un **medidor** de 0 a 200 %: se mueve con la barra o se escribe el número, y los dos van juntos (precio = costo ×
  (1 + recargo)). Al moverlo cambian en vivo el precio y **«Lo que te queda»**, y el medidor se pinta del color de la
  rentabilidad que deja: **verde sana**, **naranja ajustada**, **rojo pérdida**.
  - **Lo que te queda** (en la ficha y en los simuladores de Ajustes): «Resultado de tu venta» = precio final en ML −
    pérdida por cambio (VE) − comisión MercadoLibre − envío MercadoLibre − costo del producto (en CO: − retención, y
    el costo × TRM). Abajo, grande, **TE QUEDA $X**, la **rentabilidad sobre costo** con su color y la frase «Ganas $Y
    por cada $100 que pusiste en mercancía. Le sumaste X % y te queda Y %: los otros N puntos se los llevan
    MercadoLibre y el cambio». El ⓘ explica la diferencia entre recargo y rentabilidad.
  - Si tu empresa calcula los precios (precio por recargo), el recargo **define** el precio. Los productos que tenían
    categoría quedaron con su mismo % (ULTRA → 120 %, ALTO → 80 %…) y ahora se cambia producto por producto.
  - Si el precio es el que publicas en ML, el medidor arranca en el recargo **real** que lleva tu precio de hoy y, al
    moverlo, dice a qué precio publicar para ese recargo: **Usar este precio** lo pone en la ficha.
  - **Guardar y publicar en ML** (si puedes editar publicaciones y el producto está vinculado): guarda y manda el
    precio a sus publicaciones de 1 unidad en MercadoLibre (por la cola: se ve abajo a la derecha y en Publicaciones → Historial de tareas). Pide
    confirmación; los packs no se tocan. Si la publicación tiene variantes de otros productos, cambia el precio de
    toda la publicación.
  - La lista de Productos tiene las columnas **Recargo** (el % que le sumaste) y **Rentabilidad** (lo que te queda
    sobre el costo, con su color; antes «Ganancia» y «Margen neto»). Con varios seleccionados: **Recargo** + Aplicar
    se lo pone a todos (y recalcula sus precios). La tarjeta de arriba cuenta los **Sin recargo**.
  - Reportes (Por producto, Stock) muestran «Recargo 60%» en vez del nombre de la categoría.
  - **Revisión de rentabilidad** (Productos, Venezuela; antes «Revisión de márgenes»): productos de menos de $3 (precio final; antes $5), su
    ganancia por unidad y rentabilidad con la regla de envío anterior contra la tabla de MercadoEnvíos vigente, y el
    recargo sugerido para recuperar los dólares por unidad.
- **Costos ML** (botón en Productos; admin o quien tenga el permiso **Configurar costos ML**): la **comisión de
  MercadoLibre** (12 % en Venezuela), el envío de los productos **sin peso** y desde qué precio es gratis, la **tabla
  de MercadoEnvíos** (envío gratis por peso, solo lectura: es la misma para todos los vendedores de ML Venezuela y la
  mantiene al día El Comerciante Digital cuando ML la cambia) y los **colores de la rentabilidad**: «Sana desde» (25 %
  por defecto) y «Ajustada desde» (0 %); por debajo es pérdida. Se miden sobre la **rentabilidad sobre costo** (lo
  que te queda después de MercadoLibre ÷ lo que te costó). Si tu empresa ya había cambiado los colores cuando se
  medían sobre la venta, se convirtieron solos a la nueva base (ningún producto cambió de color). Se usan en la
  ficha, la columna Rentabilidad, los simuladores y Promociones.
  - El **«Envío»** del costo de la ficha es lo que te costó traer el producto (flete o importación) y se suma al costo;
    es opcional y Compras no lo pide. El envío que cobra ML va aparte, en «Lo que te queda».
- **Catálogo PDF** (Productos → botón Catálogo PDF; viene con el Inventario): elige productos (buscar,
  «Solo con stock», «Solo con foto»), sube tu **logo**, pon el nombre, una línea debajo y un texto al final
  (contacto, condiciones), **con o sin precio** y cuántos por fila. **Guardar PDF** abre la impresión: elige «Guardar
  como PDF» y lo mandas por WhatsApp. La foto sale de la publicación de ML vinculada al producto. «Recordar estos
  datos» los deja para la próxima vez.
  **El logo se guarda solo** apenas lo subes (o lo quitas), sin tocar «Recordar» (04-12-2026), y es **uno solo para
  tu negocio**: el mismo sale en el Catálogo PDF y en tus Presupuestos; si lo cambias en uno, cambia en el otro.
- **Publicaciones** (menú propio, con pestañas Mis publicaciones · Promociones (Venezuela) · Stock vs inventario · Precio vs sistema<!-- y Marketplace (solo SolucionesMC) -->, y a la derecha el reloj de Historial de tareas (con texto en pantallas anchas); Vincular y Pesos se abren desde Mis publicaciones; ver [Publicaciones](#7b-publicaciones-inventario--publicaciones)):
- **Vincular** (Publicaciones → Mis publicaciones → Vincular): une cada publicación (o cada variante) con su producto, para que las ventas de ML descuenten el
  producto correcto. Todo es manual: el sistema sugiere y tú confirmas con un clic.
  **Desde Nueva venta** (Venezuela y Colombia): en «Compró en MercadoLibre», una publicación sin producto muestra
  **Vincular →**: abre un buscador ahí mismo (sin escribir nada, sugiere los productos parecidos al título). Al elegir,
  el producto entra a la venta con la cantidad comprada y la publicación queda vinculada: la próxima venta ya llega
  con «+ COD-…». Así una cuenta recién conectada se va vinculando sola con cada venta que registras.
  **Publicaciones nuevas:** al abrir Vincular, el sistema busca solo las publicaciones que creaste en ML (como mucho
  cada 5 minutos por cuenta). Las de los últimos 15 días sin producto salen en un aviso azul **«N publicaciones nuevas
  sin producto»** (también en Productos) y en el filtro **Nuevas**: elige **Es este producto** o **Crear producto nuevo**.
  **Revisar con fotos** (filtro de Vincular): cada producto con las fotos de todas sus publicaciones vinculadas; si una
  no corresponde, **Corregir** abre esa publicación para cambiar el vínculo. La foto del producto en todo el sistema
  sale de estos vínculos: al corregir aquí se arregla sola en todos lados (no hay que actualizar nada).
- **Stock en ML** (Publicaciones → Stock vs inventario): cada producto con todas sus publicaciones; pone en ML lo que hay y reactiva las pausadas en todas tus
  cuentas de una vez. Cada producto con algo por cambiar tiene su botón **Aplicar en ML** (manda lo que dice «Quedará»,
  sin marcar nada). Para varios: márcalos y **Poner en ML lo que hay** (abajo); si alguno vende de más, avisa cuáles antes.
  **A mano** (sin aceptar la sugerencia): toca el número de **Quedará** (✎) y el producto pasa a «A mano»: cada publicación
  muestra una casilla con la sugerencia para cambiarla, y arriba «Usas X de Y». Si te comes la reserva o le pones stock a
  una pausada a mano, avisa; **pasarte de lo que tienes no se puede** (si en bodega hay más, primero **Corregir stock**).
  **Guardar en ML** manda solo lo que cambia; **Volver a la sugerencia** deshace. Lo puesto a mano dura hasta que alguien
  toque «Aplicar en ML» en ese producto (para que no se toque nunca: «No sincronizar»).
  Si MercadoLibre no deja poner en 0 una publicación **pausada**, se deja como está y dice «ML no dejó ponerla en 0»
  (pausada no se vende; antes de activarla, revisa cuántas tienes).
  **Mi inventario está al día** (en **⚙ Ajustes**, la cambia quien configura el inventario): prendida, al
  poner stock en ML (aquí, en Automatizaciones → Stock y en la ventana de cambiar stock) avisa si pones más de lo que
  tienes y pide «Actualizar igual» (no bloquea). Apagada, el inventario se ve solo como dato y aquí sale una nota para
  revisar las sugerencias antes de aplicar. Arranca prendida si hubo entradas o ajustes de inventario en los últimos 60 días.
  Prendida, **Automatizaciones → Stock** usa el mismo reparto: «Tienes N · [Poner X]» (al tocarlo) pone lo que sugiere Stock en ML (no
  todo el inventario; al pasar el cursor lo explica) y la que está en 0 porque lo que hay está en otra publicación dice
  «Tienes N · en otra publicación» (al pasar el cursor dice en cuál); sin nada en el inventario, «Sin inventario». Si comprando varias pierde el envío gratis, debajo dice «⚠ desde N u. sin envío
  gratis · pack» (el enlace abre Stock vs inventario con esa publicación, para Crear pack). Si el producto está en varias
  publicaciones y no hay reparto, dice «Tienes N · [Repartir →]» sin sugerir: abre un **panel a la derecha** (sin salir de Stock) con una línea por publicación (cuenta, MLV, variante, «Hoy en ML: N» y una casilla), el contador «Repartiste X de N» (en ámbar si pasas lo que tienes), «Repartir parejo entre las N» y Guardar en MercadoLibre (reactiva las pausadas si se deja marcado). Arriba de la lista, un aviso sugiere marcar el inventario «al día» para que esas filas pasen a «Poner X». La variante de una publicación **vinculada entera** dice «[Vincular por color →]» (no se sabe qué producto es: sin inventario ni sugerido): abre el **panel Vincular por color** a la derecha, sin salir de Stock (ver Stock vs inventario). Cada variante sale con su propia foto. Apagada (o sin inventario), Automatizaciones → Stock queda como siempre. Pack/combo («trae N u.») y «No sincronizar» están en **⋯ Más opciones** de cada publicación
  (en «Para decidir» salen abiertas). Tocar el **código MLV** abre la publicación ahí mismo (fotos, precio,
  variantes, descripción) sin ir a MercadoLibre.
  **Compartida con COD-…**: la misma publicación vinculada a varios productos (modelos que elige el comprador, p. ej. un
  convertidor con varias versiones). ML muestra la **suma** de lo que aporta cada producto («aporta N»). Si alguno está en
  «Quedan pocas» o no se sincroniza, esa publicación no se toca sola.
  **📦 Kit con COD-…**: la publicación trae TODOS esos productos (se marca en Vincular con ML → Es un kit…). ML muestra los
  kits que se arman con lo que hay de cada uno (el mínimo); en ámbar «incompleto» si algún producto está desactivado.
  **Vinculada entera con variantes** (vínculos viejos: el inventario va por variante): el sistema no sabe qué variante es
  cada producto, así que **solo baja**: si todos sus productos están en 0, «Quedará: 0 en todas las variantes» (cuenta en
  Vende de más y se arregla con Aplicar en ML); si alguno tiene stock, no se toca sola. El botón **«Vincular por color →»** (en la
  columna Quedará, con permiso de vincular; antes «Dividir por variantes») abre un **panel a la derecha** en dos pasos:
  1) cada color con su foto y «Hoy en ML», el producto sugerido por el nombre (✓), los productos vinculados como botones y
  «otro producto…» para buscar → **Vincular** (se vincula cada color y se quita el vínculo entero). Un color que no tiene
  producto en tu inventario (por ahora) → **«sin vínculo»**: queda sin producto (no se borra ni se esconde; sigue en
  Vincular con ML → Por vincular y, si tiene unidades en ML, en el numerito «Sin vincular») y puedes seguir con los demás;
  2) con permiso de
  cambiar stock, cada color con «Tienes N · poner N» y una casilla → **Guardar en MercadoLibre** o **Listo, después**.
  El mismo panel se abre desde Automatizaciones → Stock.
  **Quedan pocas** (el disponible es igual o menor a la reserva): el sistema no reparte solo. Si ML ofrece más de lo que
  hay, sale «Hay 2 y MercadoLibre ofrece 3. Con «Aplicar en ML» queda así: PIKEKE 1 → 1 · SOLUCIONES_MC 2 → 1» (baja
  primero las pausadas y después la que más muestra). **Cambiar a mano** deja poner cuántas muestra cada cuenta y se guarda
  con **Guardar en ML**. Una publicación **pausada a mano** no entra al reparto ni cuenta como que vende: no se le deja
  stock que no se vendería. Con pocas unidades, primero van las publicaciones activas.
  **Bodega** (con el permiso «Cambiar el stock en MercadoLibre»; no hace falta tocar el inventario):
  **Pausar** (en el **⋯** de cada publicación, con motivo opcional: dañado, sin foto…) deja de venderla; «Poner en ML lo que hay» no la reactiva
  hasta que alguien toque **Activar** (necesita stock en ML); en la fila dice «pausada a mano». **Se acabó** (en el menú **⋯** del producto,
  cuando no está en bodega aunque el sistema diga que hay): todas sus publicaciones a 0 en ML y quedan en 0 hasta que
  entre mercancía o se ajuste el inventario (o **Ya hay**); al admin le llega por Telegram para que ajuste el inventario.
  **Estado** (en **Filtros**): Activas en ML / Pausadas en ML, se combina con las tarjetas, la cuenta y el
  buscador; las publicaciones en otro estado se ven atenuadas. Al marcar productos, abajo sale **Pausar N publicaciones**
  (sus activas, motivo opcional) aunque no elijas Estado; con Pausadas, **Activar N publicaciones** (solo las que tienen
  stock en ML).
  **Desactivados que siguen publicados** (aviso ámbar arriba, solo si hay): productos desactivados con publicaciones activas
  en ML (el sistema ya no les controla el stock). **Revisar** muestra el producto junto al título de cada publicación: si el
  título no es de ese producto, la vinculación está equivocada → **Desvincular** (y vincularla al correcto en Vincular con
  ML); si coincide → **Pausar** (o **Pausar las N**); si fue un error → **Reactivar producto**. Si reutilizas esa
  publicación para un producto nuevo (Vincular con ML), el vínculo con el producto desactivado se quita solo.
  **Historial** (arriba) y **Ver cambios** (en el **⋯** de cada producto): quién cambió qué en ML (stock, pausas, reactivaciones,
  desde cualquier pantalla). El admin ve los de todos y filtra por persona; los demás ven los suyos.
  **Cada producto** (desde el 19-11-2026): debajo del nombre, botones iguales: **🔗 N vínculos** (o «Sin vincular» en
  ámbar) abre **Vincular con ML de ese producto en un panel a la derecha** (en el celular, pantalla completa): vinculas,
  desvinculas o cambias «trae N u.» sin salir, y al tocar **Listo** el producto se recalcula con los vínculos nuevos sin
  perder el filtro ni dónde estabas (solo con el permiso de vincular); **Corregir stock**; y **⋯** con **Ver cambios** y
  **Se acabó**. A la derecha, **Disponible** en grande y debajo «stock N − M sin registrar» (y «publicable» si hay
  reserva); el peso solo aparece si falta («⚠ sin peso»). **Cada publicación** (20-11): cuenta, MLV, En ML, Quedará y
  **⋯** (Pausar, «trae N u.», No sincronizar); **Activar** sigue a la vista si está pausada. La etiqueta de envío sale
  solo si avisa algo (Solo Tealca, Cobro a destino). Sin recuadros de explicación bajo las tarjetas (está en cada
  tarjeta y en ⓘ) y un solo aviso de resultado. **En el celular** (20-11) cada producto sale **resumido**: nombre,
  la etiqueta del problema, Disponible, **Aplicar en ML** y una línea «N publicaciones · ML X → Y» con **Ver ▾**, que
  abre sus publicaciones y botones (se abre solo si algo falló).
  En **Automatizaciones → Stock** sale una franja roja si hay productos en 0 a la venta (con inventario).
  **Vende de más** (tarjeta roja, se abre sola cuando hay): productos que MercadoLibre ofrece y no tienes — en **0** con
  alguna publicación activa con stock (rojo: si alguien compra no puedes cumplir) o con menos de lo que suman tus
  publicaciones activas (amarillo). Las pausadas no cuentan.
  **Aplicar en ML** en cada uno (o márcalos y **Poner en ML lo que hay**): los que están en 0 quedan en 0 en ML. El sistema lo revisa solo cada 10 minutos:
  el número rojo en **Publicaciones** y en la pestaña **Stock** son los que están en 0, y por Telegram llega
  «Vende sin tener stock» (Mis avisos) cada vez que uno entra. Cada fila muestra la foto del producto.
- **Ventas:** órdenes de MercadoLibre y ventas locales. Al registrar una venta se descuenta el inventario.
  **Estados de una venta (VE):** **Borrador** (falta registrarla) · **Por despachar** (registrada, el inventario ya se
  descontó, falta imprimir la guía) · **Despachada** (la guía salió en Despachos; pasa sola al generar el lote, o directo
  si es retiro en tienda o la guía ya estaba impresa; también con inventario sin «Despachos de ventas»: la venta
  registrada pasa a Despachada cuando se imprime la etiqueta de esa venta de ML) · **Local** (venta LOCAL entregada). «Verificado» casi nunca se
  ve: «Registrar venta» verifica y procesa de una vez; solo aparece si alguna quedó ahí con «Verificar pago».
  **Verificar el pago de un toque:** toca el chip azul «Pago por verificar · Bs …» → «✓ Sí, verificado» (o «✗ Inválido»):
  queda verificado como cuando cuadra con el banco y el botón pasa a «Registrar venta»; «deshacer» lo vuelve atrás.
  Con Inventario, los pagos de Pagos ME se verifican aquí **o en Pagos ME** (es la misma lista): arriba sale la línea de
  estado de la PC y **⚙ Conexión** se despliega aquí mismo. Se toca **Registrar venta** (no está «Ya la despaché por
  fuera», porque no descontaría el stock).
  **Ir a Despachos →** (arriba, junto a «Comprobar con el banco»; en Venezuela con Despachos): salta directo a imprimir
  las guías sin pasar por el menú.
  Abajo de la lista: **Vencidas** = ventas de más de N días (el plazo de «no concretada» de Calificaciones) sin pago y
  **todavía sin calificar**: Calificaciones las sugiere como no concretadas; se ven hasta los 8 días de la compra y las
  ya calificadas salen solas. **Calificadas como concretadas sin venta registrada** (aviso amarillo, con Inventario):
  en ML quedaron concretadas pero aquí no hay venta ni pago; si se vendió, regístrala para descontar el inventario.
  Si ya la registraron como venta **LOCAL** (cobro destino), toca **«La registré como venta local»** y elige cuál: queda
  enlazada y sale del aviso. Arriba hay un **buscador** (cliente, producto, código o nº LOCAL; las palabras en cualquier
  orden y sin acentos, busca en los últimos 6 meses); sin buscar muestra las de 20 días alrededor de la venta. Mejor: registra esas ventas desde Por confirmar, con
  el número de MercadoLibre, no como LOCAL (la LOCAL no cuenta la comisión de ML).
  **No se concretaron** = las marcadas a mano «No se concretó» (se ven 30 días para ver quién y deshacer).
  **Traer pagos y ventas** (un solo botón, como en Pagos ME): trae al instante las ventas nuevas de MercadoLibre y
  pide los pagos y guías de MercadoEnvíos (1 a 3 min; al llegar vuelve a traer las ventas). Sin Pagos ME se llama
  **Traer ventas**. Igual se traen solas cada hora.
  **Sin inventario** (botón junto al buscador, con Inventario): abre todas las ventas pendientes de registrar agrupadas por
  producto, con casillas y «Marcar todas» (las **concretadas en ML** sin venta salen aparte arriba, «revisa antes», y
  «Marcar todas» no las toma: ya se entregaron, si el producto tiene inventario hay que registrarlas); **Quitar N de pendientes** saca las que no vas a registrar (por ejemplo,
  vendidas antes de llevar inventario o de productos que no cargaste). Las quitadas no piden registro, **no restan**
  en Stock en ML y en Calificaciones siguen como cualquier venta (no cuentan como «despachada por fuera»). No esconde
  productos a futuro: las ventas nuevas siguen llegando a pendientes; lo correcto es cargar su inventario. Abajo,
  **Quitadas por sin inventario** muestra quién y cuándo, con **Devolver** (una o todas) a pendientes.
- **Presupuestos** (Ventas → ícono de hoja junto a las fechas; viene con el Inventario desde el 03-12-2026, con la marca «Nuevo» hasta el 03-01): cotizaciones para un cliente.
  **+ Nuevo presupuesto:** cliente (cédula/RIF y teléfono opcionales), productos del inventario (con su foto al buscarlos y en cada renglón, como referencia: en la hoja del cliente no
  sale; el precio se carga solo y se puede cambiar) o **ítems libres** (servicio, envío), moneda (US$, Bs o pesos), descuento % y cuántos días
  vale. **Guardar y ver** muestra la hoja con tu logo; **Guardar PDF** abre la impresión (elige «Guardar como PDF»)
  para mandarlo por WhatsApp. **Datos del negocio:** logo, nombre, RIF/dirección/teléfono y condiciones (pago,
  envíos, garantía), salen en todos. El logo es el mismo del Catálogo PDF (uno por negocio). Se marca **Enviado** o **Rechazado**; si el cliente acepta, **Aceptado → pasar a
  venta** crea una venta LOCAL en Borrador con esos productos (los ítems libres van en la nota) y sigue como cualquier
  venta. Uno pasado a venta ya no se edita ni se borra.- **Prender o apagar el Inventario:** no se pierde nada (pagos, guías, despachos y calificaciones siguen igual). Al
  prenderlo, Por confirmar solo pide registrar las ventas **desde ese momento**; las anteriores quedan como estaban en
  Pagos ME. Excepción: las compradas antes pero **todavía en curso** (pago traído sin verificar o guía esperando en
  Despachos) siguen en la lista con la etiqueta **«Comprada antes de activar el inventario»**, para confirmar su pago
  (y registrarla si quieres que se descuente del stock). Si se apagó y se volvió a prender, en Inventario sale un aviso: lo vendido mientras estuvo apagado no se
  descontó, conviene hacer un conteo (hoja de conteo) y cargar las diferencias como ajuste.
- **Inventario:** stock actual de cada producto y sus movimientos. Ajuste de stock: si contaste y está mal, se guarda
  como ajuste.
- **Compras:** **+ Compra** (en un paso: carga el inventario), o por etapas si la empresa lo usa.
- **Promociones:** campañas de MercadoLibre, qué publicaciones pueden entrar y hasta dónde bajar el precio sin
  perder el envío gratis. Precios y campañas se traen con **↻ Actualizar** (arriba, junto a la campana), línea **Promociones** (y los pesos
  en la línea Pagos, guías y pesos, con la PC de Pagos ME prendida, 1 a 3 minutos); al terminar la página se actualiza
  sola, no hace falta recargar.
  **Aviso de «más del doble» (para no equivocarse de %):** el sistema toma tu **descuento habitual** en cada cuenta
  (el % que más se repite entre tus promos vigentes, ej. 10%; no el más bajo, porque unas pocas promos de ML en 1-2%
  lo distorsionaban). Toda publicación con **más del doble** (más de 20% en ese ejemplo; si lo habitual es 5%, más de
  10%) sale con el descuento en rojo y «⚠ 30% es +200% sobre tu descuento habitual (10%)». El filtro rápido
  **«Más del doble de lo habitual»** (dentro de «⚠ Para revisar», aparece cuando hay alguna) las junta para revisarlas. Al **agregar** a una
  campaña o cambiar el %, si alguna quedaría con más del doble de lo habitual o de otra promoción de esa misma
  publicación, sale un recuadro rojo «Ojo: más del doble de descuento» con el ejemplo, la fila marcada en rojo y una
  confirmación antes de mandarla.
  **Ver sus promos (N):** en cada publicación en promoción, abre una ventana con **todas** las promociones en las que
  está (nombre, si es de ML o propia, precio, %, cuál cobra hoy y cuáles quedan en espera, y las programadas), con
  **Quitar de esta** en cada una. Cada publicación muestra su **foto miniatura** de MercadoLibre.
  En una campaña que **todavía no empezó** (ej. Black Friday del 16/11) puedes agregar publicaciones desde ya: quedan
  **programadas** y el precio se activa solo el día que empieza.
  **Agregar a una campaña ya no necesita la ventana abierta:** al tocar «Agregar N a la campaña» quedan en la cola y
  el sistema las manda solo a MercadoLibre (unas 60 por minuto, repartidas entre las cuentas que estén enviando cosas a
  la vez). Puedes cerrar la ventana y seguir trabajando.
  **Aviso de tareas (abajo a la derecha, en todas las pantallas):** mientras el sistema manda cosas a MercadoLibre sale
  una pastilla chica «Procesando tareas (N)». Al tocarla se abre con el avance de cada una («45 de 120»); al tocarla
  otra vez se achica. Cuando termina cambia a «✓ Tareas terminadas» (o «con errores»): abierta muestra cuántas quedaron
  y **Ver cómo quedaron** lleva a **Publicaciones → pestaña Tareas** (cada publicación con su resultado y el
  motivo si falló; ahí también se cancela lo que falta). La ✕ quita el aviso.
  Algunas campañas **de MercadoLibre** (hoy Black Friday) traen un precio **sugerido por ML distinto para cada
  producto** (su «Nueva propuesta»): la tarjeta lo marca con «Precio sugerido por ML». Al agregar, cada publicación entra
  con su precio sugerido (la columna «Nuevo» dice «−18% · sugerido ML»). Si con el sugerido una pierde el envío
  gratis, sale como «Pierde envío gratis» y no se manda. Para usar un % igual para todas toca «Usar mi propio %»
  (10% por defecto, lo subes tú). Las demás campañas de ML no traen sugerido (ML solo da el precio mínimo que acepta):
  ahí se usa tu %. Si pones menos de lo que pide ML, salen marcadas «ML pide al menos X%» y no se mandan.
- **Reportes:** el detalle con Excel. Dos grupos de pestañas: **por fechas** (Ventas, Compras) y **cómo estás hoy**
  (Inventario, En tránsito; **Conteos se eliminó el 05-12**: fue algo eventual y ya no se usa — la hoja de inventario y el ajuste de stock siguen). **Stock se mudó a Inventario → Reponer** (18-11: termina en una compra, no es
  un reporte; los enlaces viejos llevan ahí). El resumen del negocio ya no está aquí: está en el **Inicio**. Ya no
  existen las pestañas Resumen, Top productos ni Atención ML (un enlace viejo lleva al Inicio o a Por producto).
- **Reportes → Ventas** tiene dos vistas: **Por venta** (cada venta con total, costo, comisión y ganancia; arriba la ganancia total con su rentabilidad) y **Por
  producto** (el top completo de las fechas elegidas): podio con los 3 primeros, el resto con barra, ordenar por
  **Unidades, Venta o Ganancia**, cuánto subió o bajó cada uno contra los mismos días justo antes («nuevo» si antes
  no vendía), qué % se llevan los 10 primeros, buscar, totales y **Excel**. Ganancia (con su rentabilidad debajo) solo con el permiso de costos.
- **Inventario → Reponer** (antes Reportes → Stock; toda empresa con Inventario, con permiso de ver Inventario y
  Reportes): pestaña junto a **Stock** dentro de Inventario. Arriba 4 tarjetas que son los filtros: **Reponer** (cuántos y
  cuántos urgentes), **Se están cayendo**, **Parados** (con la plata que tienes sin moverse) y **Recién llegados**.
  Debajo, una frase explica la regla con tus números y cuántos productos «van bien».
  **Reponer** va agrupado en Urgente / Pedir / Ya viene en camino, con: Tienes (y lo que viene en camino), Vendes al
  mes (con * si estuvo agotado: se calcula con los días que tuvo stock), **Te alcanza** (rojo = urgente, ámbar = pedir)
  y **Comprar** (lo sugerido; al marcarlo lo puedes cambiar). Marca productos y en la barra de abajo toca **Crear
  compra** (abre + Compra con los productos, cantidades y último costo; eliges el proveedor) o baja **Excel**/**TXT**.
  **Filtros de Reponer** (se recuerdan): chips **Urgente / Pedir / Ya viene en camino** (prende o apaga cada grupo),
  **Solo agotados** y **Vende al menos N al mes**; muestra «173 → 48» y **Limpiar filtros**.
  **No volver a pedir** (en la barra de abajo, con el permiso de Productos): para lo que ya no vas a comprar. Confirma
  separando: los que tienen stock 0, nada en camino y ninguna venta de ML sin registrar **se desactivan ya** (salen de
  todo el sistema); los demás salen de Reponer y **se desactivan solos** al terminar de venderse. Muestra los títulos de
  sus publicaciones activas en ML (para ver una mala vinculación); las que queden publicadas las avisa Stock en ML.
  Salen de la lista al instante (sin recargar) y abajo aparece el aviso con **Deshacer**. Los números de los chips cuentan
  con los demás filtros puestos.
  Si vuelves a hacer una compra o importación de alguno, vuelve solo a Reponer. Abajo, **No vuelves a pedir** muestra
  quién y cuándo, con **Devolver** (vuelve a Reponer y se reactiva); reactivarlo en Productos también lo devuelve.
  **Se están cayendo**: venden la mitad o menos que antes teniendo stock. **Parados**: vendieron menos de lo que
  dicen tus reglas teniendo stock (candidatos a remate). En ambos, **Desactivar** si el stock está en 0.
  **Ofertas en ML** (barra en Se están cayendo, Parados y Recién llegados): junta las publicaciones **activas** de esos
  productos por cuenta. **Abrir ↗** abre la Central de promociones de MercadoLibre mostrando solo esas publicaciones
  (con la cuenta que tengas abierta en ML): ahí eliges la oferta (por ejemplo una Oferta relámpago) y le das
  **Participar**. El icono de al lado **copia los códigos** (solo el número, separados por espacio, como los acepta el
  buscador de ML). El buscador de ML corta en 120 caracteres, por eso van en grupos de unas 11 publicaciones (Abrir 1–11,
  Abrir 12–19…). Con las casillas eliges solo algunos; sin marcar, va toda la lista (respeta la búsqueda). Las **Ofertas
  relámpago de «Mi página»** no se ven en Productos → Promociones: MercadoLibre no las da por su API, se crean y se
  llenan en su Central de promociones.
  **⚙ Reglas** (cambiarlas pide el permiso «Configurar inventario»): cuánto tarda en llegarte la mercancía, desde cuándo
  es urgente, para cuántos meses comprar, cuántos meses de ventas mirar, venta mínima al mes para reponer, qué es
  «parado» (unidades y meses), cuánto dura «recién llegado» y cuántos meses comparar para «se está cayendo». Botones
  para partir de **Compras locales** (llega en ~1 mes) o **Importación** (~4 meses). Cada empresa tiene las suyas.
- **Ajustes:** tasa del dólar, costos de MercadoLibre (comisión, envío) y otras configuraciones del administrador. La
  **Tabla MercadoEnvíos** se ve ahí pero no se edita: es global y la mantiene El Comerciante Digital.

<!-- VERIFICAR con el dueño: el detalle de Inventario simple de los clientes se completará cuando se graben sus videos -->


---

## 16. Central de aprendizaje, avisos y Novedades

*Cómo lo pregunta la gente:* videos, tutoriales, cómo se usa, qué hay de nuevo.

- **Aprendizaje** (desde el 05-12-2026 está dentro del **botón de Ayuda**, arriba: pestaña **Aprendizaje** → botón con el
  libro **Aprendizaje**; antes era un ícono propio en la barra): son los **Manuales**. Los videos cortos ya no van en una lista aparte: cada uno está
  dentro de su capítulo del manual (guarda por dónde vas y marca ✓). Los videos nuevos o con versión nueva muestran «Nuevo» durante 14 días.
- **Manuales** (arriba en Aprendizaje): el **Manual de Inventario** (para empresas con Inventario) explica cada pantalla
  —Para empezar, Inicio, Productos, Publicaciones, Ventas, Inventario, Compras, Reportes y Ajustes— con capturas (se
  abren grandes al tocarlas), índice y buscador. Dice lo mismo que el asistente de Ayuda (salen del mismo texto) y
  trae el botón **Ver la guía de Primeros pasos** para volver a mostrar la guía en el Inicio si la ocultaste.
  El **Manual de Automatizaciones** (con cualquiera de sus módulos) explica Cuentas de MercadoLibre, Preguntas, Mensajes,
  Calificaciones y reputación, Stock, Pagos ME, Despachos, Reportador y Mis avisos; cada cuenta ve solo los capítulos
  de sus módulos. El manual es lo que está al día con las pantallas; cada capítulo trae su **video de apoyo** (la
  demostración grabada, con ✓ si ya lo viste), que es opcional y se reproduce ahí mismo dentro del capítulo, sin salir
  del manual; **Ampliar** lo agranda a pantalla (Esc o Achicar para volver) y el avance cuenta igual que en Videos.
  Puede mostrar algún botón distinto.
  **Cuando un video explica lo que preguntan, recomiéndalo** (además de responder), con su título:

  | Video | Qué enseña | Secciones |
  |---|---|---|
  | 1 · Así trabajas desde hoy | Cómo se organiza el Sistema y el orden para empezar (primero aprende, después conecta) | 1, 2 |
  | 2 · Conectar tu cuenta de MercadoLibre | Conectar y reconectar cuentas de ML (se hace una vez y hace funcionar todo) | 4 |
  | 3 · Preguntas con IA | Responder preguntas con IA, respuestas rápidas, políticas y datos del producto | 5 |
  | 4 · Mensajes | La bandeja de mensajes de todas las cuentas, adjuntos, notas y respuestas rápidas | 6 |
  | 5 · Despachos | Imprimir etiquetas 4 por hoja con el producto escrito, jornada y manifiesto | 9 |
  | 6 · Reportador | Mandarle la guía a cada comprador con un clic | 10 |
  | 7 · Calificaciones y Stock | Calificar en lote y mantener el stock al día | 7, 11, 12 |
  | 8 · Conéctate con Mercadoenvios (serie MercadoEnvíos) | Instalar y conectar el programa y la extensión para traer guías y pagos | 8 |

  <!-- INTERNO: la lista viva de videos está en la base (aprendizaje_videos); el asistente la recibe al día y enlaza
  al video. Si se agrega o cambia un video, actualizar también esta tabla. -->
- **Novedades:** lo nuevo del sistema, en orden de fecha, en la **campana** de arriba (en el celular, Más → Avisos y novedades).

---

## 17. Lo que el Sistema NO hace (límites de MercadoLibre)

*Cómo lo pregunta la gente:* bloquear comprador, no se puede, límite, Facebook, mensaje cortado.

- **No bloquea compradores:** MercadoLibre no lo permite desde otros sistemas; se hace desde la web de ML.
- **No saca solo las guías de MercadoEnvíos** en Venezuela: para eso está **Pagos ME** (el programa en tu PC).
- **No publica ni cambia precios solo.** Solo cambia stock o reactiva cuando tú lo pides, y en **Publicaciones**
  (si tu empresa lo tiene) edita lo que tú cambies y confirmes. No crea publicaciones nuevas.
- **No cambia el título de una publicación con ventas:** MercadoLibre no lo permite.
- **No ve tus guías si las imprimes directo en MercadoLibre** (sin pasar por Despachos).
- **Links de Facebook** en mensajes: MercadoLibre los rechaza.
- **Mensajes de más de 350 caracteres** (mensaje al comprador nuevo): ML los corta sin avisar.

---

## 18. Soporte

*Cómo lo pregunta la gente:* hablar con alguien, ayuda, soporte, contacto, horario, Telegram del soporte, la burbuja, el botón de ayuda, mis casos.

**Botón de Ayuda**: un globo de mensaje en la **barra de arriba**, junto a la campana (también en el
celular), siempre a la vista para todos. Tiene tres pestañas: **Soporte** (abre ahí), **Preguntar** y **Aprendizaje**. Un
**punto** en el botón avisa: **rojo** = Soporte te respondió; **verde** = tienes un caso esperando respuesta o hay un video
nuevo en Aprendizaje:
- **Aprendizaje** (05-12-2026): **Para esta pantalla**, el capítulo del manual de donde estás (lo abre completo), cuántos
  primeros pasos llevas, si hay video nuevo, y el botón **Aprendizaje** (con el libro), que abre la sección completa.
- **Preguntar:** preguntas frecuentes de la pantalla donde estás (con su respuesta, al instante) y una caja para
  preguntar lo que quieras: responde un asistente con este manual y, si hay un video que lo explica, te deja el
  enlace. **No gasta tus créditos de IA.** Puede equivocarse: con 👍 / 👎 nos dices si te sirvió. Hay un máximo de
  preguntas por persona al día. Las preguntas frecuentes siguen debajo de la conversación, y **«↺ Empezar de nuevo»**
  (arriba) borra la conversación y vuelve al inicio.
- **Soporte:** escribe qué pasó y adjunta hasta **3 capturas** (imágenes PNG/JPG o PDF de hasta 5 MB; también se
  pegan con **Ctrl+V**). Nos llega con la pantalla donde estabas. La respuesta aparece ahí mismo (un punto rojo en
  el botón avisa que te respondimos) y, si conectaste tu Telegram en **Mis avisos**, también te llega por Telegram.
- **Durante la prueba gratis**, el aviso de arriba (los días que quedan, «ya empezó» y el de vencimiento) trae
  **«¿Dudas?»** con tres íconos: el **globo verde** («Escríbenos aquí») abre este mismo Soporte con el mensaje listo
  para escribir, y el logo de **Telegram** por si prefieres escribirnos por ahí (al pasar el mouse sale el nombre de
  cada uno). El aviso de que **tu plan está por vencer** y el de **créditos de IA** traen lo mismo.
  Puedes seguir escribiendo en el mismo caso (la caja para responder queda fija abajo, también en el celular);
  cuando se arregle, toca **✓ Ya se resolvió** (arriba del caso, al lado de «← Mis casos»).
- **Casos abiertos siempre a la vista:** mientras tengas un caso sin resolver, abajo a la derecha sale una cajita con su
  estado («Caso #12 · esperando respuesta», «● Soporte te respondió»). Tocándola se abre el caso, listo para responder,
  adjuntar o darlo por resuelto. La **✕** la oculta (el punto del botón de arriba sigue): si ya te respondimos te pregunta **«¿Quedó resuelto?»** (**Sí, cerrar el ticket** o **No,
  solo ocultar**); si todavía esperas respuesta, solo lo oculta y vuelve a salir cuando te respondamos. Vuelve a
  aparecer cada vez que el caso tiene algo nuevo.
- **Cuándo se cierra un caso:** cuando tocas **Ya se resolvió** (o «Sí, cerrar el ticket»), cuando Soporte lo marca
  resuelto, o solo: si ya te respondimos y no escribes nada en **3 días**. Un caso que espera nuestra respuesta nunca se
  cierra solo. Si escribes de nuevo en un caso cerrado, se reabre.
- Todos los usuarios de la empresa pueden escribir a soporte, no solo el administrador.

**Horario:** lunes a sábado, 8:00 am a 6:00 pm (hora de Venezuela). Fuera de ese horario lo dejas escrito y te
respondemos al volver. También por Telegram: t.me/elcomerciantedigital.

Para ayudarte rápido: di qué pantalla, qué hiciste y qué esperabas; una captura de pantalla ayuda mucho.

---

## 19. Privacidad y tus datos

*Cómo lo pregunta la gente:* privacidad, mis datos, quién ve mis ventas, el administrador ve lo que hago, ustedes ven
mi información, es seguro, comparten mis datos, mi contraseña la ven.

- **Tus datos son de tu empresa:** ninguna otra empresa puede verlos.
- **Dentro de tu empresa**, el administrador decide qué ve y qué puede hacer cada persona (**Mi cuenta → Mi equipo → Permisos**).
- **Tu contraseña no la puede ver nadie.** Solo se puede poner una nueva (ver «Olvidé mi contraseña» en la sección 2).
- **MercadoLibre:** el sistema usa la conexión que tú autorizaste para leer y responder en tu cuenta. La puedes
  desconectar cuando quieras en **Cuentas de MercadoLibre**.
- Cualquier otra duda sobre tus datos o la privacidad: escríbenos a **Soporte** y te respondemos personalmente.

---

## 20. Notas ⓘ de cada pantalla

*Cómo lo pregunta la gente:* qué es la i, el circulito de información, la ayuda de arriba, qué significa la ⓘ.

Junto al título de cada sección hay una **ⓘ**: al tocarla se abre (o se cierra) un resumen corto de cómo funciona esa
pantalla. Algunas líneas salen solo si tu empresa tiene ese módulo o tu usuario ese permiso. Lo que dice cada una:

- **Inicio:** arriba, la tarjeta **Para hoy**: columnas **Ventas ›**, **Compras ›** e **Inventario ›** (el título lleva a la sección) con solo las tareas que tienen algo y el botón **+** para crear; la tasa = **Bs/$ BCV · paralelo · diferencial** (tócala para el detalle). Es igual para todos: sale lo que tu usuario puede hacer. El período (Hoy/Mes/Trim./Año/fechas) cambia
  todo lo de abajo, contra el período anterior (**Fechas…** abre desde/hasta). Arriba, en grande, **Vendiste** y **Te quedó** (= ganancia); gráfico
  **acumulado** con pestañas Ventas | Ganancia: color = lo que llevas, gris = lo que llevabas el período anterior a la
  misma fecha; el monto al final de la gris = en cuánto terminó el período anterior. **Pendientes** = tareas del día
  (Ventas: Por confirmar, Por despachar, Borradores; Compras: Por finalizar, en camino; Inventario: sin stock, por reponer). **Ventas registradas** = las procesadas en Ventas (las de ML van abajo por cuenta). «antes N» = cuánto
  era antes, cuando la base es chica (si el período anterior no tuvo ventas, no hay gris ni «antes»). **Diferencial** = cuánto más cara está la tasa paralela que la oficial.
- **Ventas:** **Por confirmar** = ventas de MercadoLibre que faltan registrar (verificas el pago y «Registrar venta»
  descuenta del inventario). En **Colombia** MercadoLibre cobra la venta: la que ML ya cobró sale con «✓ Pagada en ML»,
  no vence ni Calificaciones la toma como no concretada; solo falta registrarla. **Traer pagos y ventas** trae al instante las nuevas (con Pagos ME también pagos y guías,
  1 a 3 min); además llegan solas cada hora. **Comprobar con el banco** (con Pagos ME) cruza con el estado de cuenta
  (solo las ventas que siguen abiertas en la lista: no las despachadas por fuera, no concretadas ni de «Otra agencia»);
  **Ir a Despachos** salta a imprimir las guías. Estados: Borrador · Por despachar · Despachada · Local. **Nueva venta**:
  para una venta local o una de ML que no llegó sola.
- **Compras:** **+ Compra** = lo que le compraste a un proveedor, con su costo; el stock entra al recibirla. Por
  etapas: Pendiente → Pagada → En camino → Recibida → Finalizada (a medias = Parcial). Importaciones: pagos 50/100 %,
  fotos, datos de envío y costos. La lista va por último movimiento.
- **Inventario:** **Bajo** = lo que tienes alcanza para menos de lo que tarda en llegar la mercancía (reglas de
  Reponer); un mínimo escrito a mano manda. Mín y máx en gris = recomendados que se mueven con las ventas. Cada venta
  resta y cada compra recibida suma. **Ajuste de stock** guarda el número real contado. **Reponer** = qué comprar
  (en Parados y Se están cayendo, **Ofertas en ML** lleva esas publicaciones a la Central de promociones para ponerlas en
  oferta); **Stock en ML** = tu stock contra tus publicaciones.
- **Facturas:** las facturas fiscales de las ventas; **Retención pendiente** espera el comprobante del cliente; **Hoja
  de prueba** cuadra el papel; Configuración: número siguiente y corrimiento.
- **Productos:** costo, precio y rentabilidad de cada producto (tócalo para la ficha). **Importar desde ML** crea
  productos desde tus publicaciones. Recargo sobre costo vs Rentabilidad (lo que te queda después de ML, sobre el
  costo). **Costos ML**: comisión y envío del cálculo. Filtros: Costo estimado, Sin costo, Rentabilidad baja y
  **Menos de $3** (Venezuela), cada uno con su arreglo en lote.
- **Mis publicaciones** (Publicaciones): cada fila con su estado (**Activa · Pausar** / **Pausada · Activar**; también
  en lote) y etiquetas solo si algo pide atención (**Stock distinto** dice la diferencia y abre Stock vs inventario,
  **Sin vincular**, **Sin peso**, **En promo** con sus campañas, **Muchas visitas, pocas ventas**) y filtros con esas;
  debajo del título, **N visitas/mes** (últimos 30 días, se traen una vez al día). **«N disp. ✎»** / **«N variantes»**
  abren Cambiar stock (un cuadro por variante, directo a ML). Tocar una abre el editor; lo
  guardado va directo a ML y los cambios en lote van por la cola.
- **Promociones:** campañas de ML, qué publicaciones entran y hasta dónde bajar; antes de entrar, la rentabilidad al
  precio de la promo y si mantiene el envío gratis. **+ Campaña propia**. Filtros: Todas · En promoción · Sin promoción ·
  ⚠ Para revisar (adentro, los problemas que tienen algo). **Tus campañas vencidas** (plegada): Volver a crear o Quitar de la lista.
- **Stock vs inventario** (Publicaciones): cada producto con todas sus publicaciones; arriba Vende de más (urgente),
  Tienes y no vendes y Por ajustar. **Poner en ML** cambia la publicación; **Corregir stock** cambia el inventario.
  **🔗 N vínculos** abre Vincular de ese producto en un panel, sin salir. Más de 10 a la vez van por la cola. Por publicación, también en Mis publicaciones. «⚠ Desde N u. pierde envío gratis»
  revisa cada cantidad hasta 20 (con la promo) y ofrece **Crear pack**. Ver cambios y Se acabó en el ⋯ del producto;
  Pausar en el ⋯ de cada publicación. En el celular cada producto sale resumido: **Ver ▾** lo abre.
<!-- INTERNO (no sale en el manual ni en la Ayuda; solo SolucionesMC):
- **Marketplace** (Publicaciones, solo SolucionesMC): Facebook no deja publicar desde otros sistemas; el Asistente de
  Marketplace (extensión de Chrome) llena título, precio, descripción y fotos, y la persona elige categoría y estado y toca
  Publicar (nunca publica solo). Precio de ML como punto de partida (en Marketplace no hay comisión), entero; la moneda la
  pone la cuenta de Facebook. Las publicadas que se agotan en ML salen en rojo para quitarlas.
  **Mensajes**: la PC de Marketplace (Chrome con Facebook + Asistente 0.2.6, «Conectar este Chrome») lee la bandeja cada
  ~4 min y envía lo que se responde en el sistema (uno por vez, con pausas; ✓ Enviado / No salió con motivo). Nunca
  responde sola. Verificación o sesión cerrada = se detiene y avisa (pantalla + Telegram) hasta «Ya lo resolví».
  Instagram y Messenger de la página (mig. 224): misma bandeja, vía oficial de Meta (webhook), «Conectar con Facebook»,
  responder hasta 24 h después del último mensaje del cliente.
-->
- **Precio vs sistema** (Publicaciones, solo SolucionesMC): precio de lista en ML (USD, sin la promo) contra el «Precio con
  exceso ML» calculado hoy, sin descuento. Bien = 1 % o menos; combo = N × precio. Por defecto solo activas (filtro de estado). **Poner precio del sistema** muestra
  antes → después y va por la cola (la lista se actualiza sola al avanzar). «Elegir las de este filtro» no toma promo, combos ni «No sincronizar». Las que están
  en promo pierden TODAS sus promociones (se sacan antes del precio) y quedan en «Por restaurar» para volver a meterlas
  desde Promociones. El producto abre su ficha (pestaña nueva) y el precio en ML la publicación encima, sin salir.
- **Vincular:** une cada publicación (o color/modelo) con su producto, para que cada venta descuente el correcto y Stock
  vs inventario pueda comparar. Lo que falta sale en el botón Vincular de Mis publicaciones y en cada fila. «Es un kit…»:
  varios productos distintos juntos (cada venta descuenta todos; ML muestra los kits que alcanzan con todos).
- **Reportes:** el detalle con Excel: por fechas (Ventas, Compras) y cómo estás hoy (Inventario, En tránsito).
- **Reportes (Inventario Básico):** Ventas en ML (fechas, top de productos por unidades y por monto, páginas de 50), Tendencias (sube, baja, nuevas, dejaron de venderse, con stock y «Reponer»), Agotadas que se vendían y, en Venezuela, Cobros de envíos ME; se llena solo desde MercadoLibre. Ventas fuera de ML, compras y stock llegan con el Modo Completo.
- **Reportes (Inventario Completo), grupo «Desde MercadoLibre»:** Ventas en ML y Tendencias (iguales que en el Básico: todas las ventas de ML aunque no estén registradas), Agotadas que se vendían y, en Venezuela, Cobros de envíos ME (también con Finanzas: Costos ML se mudó aquí el 04-12-2026).
  Ventas → Por producto = el top y cuánto subió o bajó. La ganancia, solo con permiso de costos. El resumen está en el
  Inicio; qué comprar, en Inventario → Reponer.
- **Finanzas:** de toda la organización (Venezuela y Colombia, en dólares): Movimientos, Cierre mensual, Capital /
  Liquidez (aparte las reservas) y Cuentas. Los envíos de ML contra lo facturado están en Reportes → Cobros de envíos
  ME (antes «Costos ML» de Finanzas; quien la tenía abierta ve un aviso con el enlace).
- **Preguntas:** abre una para ver la publicación y lo que ese comprador preguntó antes; responde escribiendo, con
  respuesta rápida o **Proponer con IA** (no sale sin que lo revises; con confianza baja te dice qué revisar).
  Historial = lo respondido; Configuración (administrador): Mi IA, datos de productos, respuestas rápidas.
- **Mensajes:** leer aquí no lo marca leído en ML (se marca al responder o tocar el sobre). **Por atender**: Responder,
  Pedir pago y Escribirle (más de 12 h sin mensajes). **Atendidas** con buscador. Recordatorios y Pedir calificación.
  En cada conversación, el botón **Calificar** (junto al comprador) califica esa venta ahí mismo.
  **Configuración**: Al recibir compra (hasta 2 mensajes), Mi IA, Respuestas rápidas y Datos de productos (los mismos de Preguntas).
- **Stock** (Automatizaciones): lo vendido en los últimos 30 días que se agotó o está por agotarse; el aviso cuenta 7
  días; se revisa sola cada hora y con ↻ Actualizar (arriba) como mucho cada 10 min. Con inventario, enlace a Stock vs inventario.
  «⚠ desde N u. sin envío gratis · pack»: comprando varias pierde el envío gratis (el pack se arma en Stock vs inventario).
  «Repartir»: el producto está en varias publicaciones; abre un panel a la derecha con cada una y lo que repartiste de tu inventario.
  «Vincular por color»: publicación vinculada entera con colores; abre un panel a la derecha para elegir el producto de cada color (o «sin vínculo» si no lo tienes) y luego su stock.
- **Pagos ME:** **Traer pagos y guías** (la PC trae de MercadoEnvíos pagos, guías y ventas nuevas, 1 a 3 min; también
  sola durante el día). Sin inventario se verifica cada pago aquí (uno a uno o con Comprobar con el banco); con
  inventario se verifica en Ventas → Por confirmar y aquí queda la conexión y el historial. Las guías pagadas pasan
  solas a Despachos. La línea de arriba dice si la PC está lista; ⚙ Conexión: cuentas, programa, extensión y PC.
  Si una cuenta no toma la traída, el aviso dice qué hacer (extensión trabada: F5 o cerrar y abrir ese Chrome; Chrome
  sin señal: abrirlo y revisar que el Asistente diga Conectado).
- **Despachos:** arrastra los PDFs de MercadoEnvíos (o entran solos desde Pagos ME) y forman un lote; revisa cada
  etiqueta y **Generar PDF** (4 por hoja A4, o 1 por página en «Térmica 10×15», se recuerda en el equipo; imprimir a «Tamaño real»). Una guía impresa no sale dos veces («Ya impresa»);
  **En espera** la aparta. Al final del día, **Cerrar jornada** → Manifiesto por transportista (y cola del Reportador); no baja nada solo: cada jornada cerrada tiene su botón **Manifiestos** para bajarlos. **Otra agencia** (MRW, Domesa…) se
  crea desde Mensajes y entra con su etiqueta y su manifiesto propio. **Estado ZOOM** (16-12): el estado en ZOOM de cada
  guía impresa (se consulta al entrar), filtros por estado y el recorrido de cada guía. **Pasar lista** (18-12): junto a
  Cerrar jornada, marca cada paquete Empacado (verde) o Con novedad (naranja) antes de cerrar.
- **Estado ZOOM:** guías ZOOM de los últimos 30 días con su estado en ZOOM, consultado al momento cada vez que se entra
  (solo las que no se entregaron, por tandas con avance). Sin procesar = ZOOM aún no recibe el paquete; Con novedad =
  retraso o retenido; Devueltos aparte. Punto rojo (devoluciones) / naranja (novedades) en el botón de Despachos, con
  «Ignorar novedades y devoluciones» hasta que aparezcan nuevas. Tocar una guía muestra su recorrido, Actualizar y Ver en ZOOM.
  Para contestarle al comprador: #guia o Rastreo en Mensajes.
- **Pasar lista:** paquetes de la jornada abierta en orden de venta; botón verde Empacado o naranja Con novedad (fila naranja,
  nota opcional), con usuario y hora;
  mismo comprador agrupado («Compra 1 de N»); lote y hora de impresión; filtros y buscador; se actualiza cada 30 s; al
  cerrar jornada avisa si quedó a medias (no bloquea). Por jornada: se marcan la Actual y la Anterior (última
  cerrada, pestañas); las más viejas, en Historial con el ícono solo si se marcaron (solo lectura). El botón es solo el ícono (sin texto).
- **Despachos (Colombia):** ventas Flex y drop-off de todas las cuentas listas para despachar (Full no sale, la despacha
  ML). **Bajar etiquetas** arma un PDF 4 por hoja con la etiqueta de ML y en su blanco tu producto, la cantidad y la nota; cada
  bajada es una tanda (se baja varias veces al día y se reimprime). Al bajarla, ML la marca impresa. Rojo = cancelada
  después de imprimir (no la envíes) o «No coincide con Ventas» (otra cantidad registrada: Corregir pedido).
- **Reportador:** reporta las guías impresas en Despachos al cerrar la jornada (las de TEALCA, al escribir la guía
  final); lo impreso directo en ML no se entera. Trabaja en el servidor (se puede cerrar la pantalla) y revisa la
  conversación para no repetir. **Vista previa** no manda nada. ML corta mensajes largos y rechaza links de Facebook.
- **Calificaciones:** Concretada / No concretada / Revisar (decides tú), Próximas (en tu espera, con **Calificar ya**)
  y Automática si la tienes prendida; el tercer tipo **No concretada · sin problema** (compra duplicada) es solo a mano;
  los textos cambian según si usas Despachos, Reportador y Pagos ME.

- **Inventario Básico y planes (05-12-2026):** el Básico viene con **Automatizaciones y Completo**, y Esencial **no** lo recibe. Se prende solo al darse de alta (la prueba gratis es nivel Automatizaciones), al aprobar un plan Automatizaciones o Completo y con «Prender a todos» de Plataforma (solo cuentas con Pagos ME). Al pasar a Esencial se apaga. En la oferta: el plan Automatizaciones de /precios y Mi plan suma «Inventario Básico: tus ventas de MercadoLibre, publicaciones, promociones y reportes al día, sin cargar nada»; la pregunta de la prueba en /precios lo nombra; en el inicio y en Cómo funciona la etiqueta de Inventario dice «Básico con Automatizaciones · Completo», y Cómo funciona aclara qué trae el Básico.
