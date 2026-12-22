import { errorAuto } from '@/lib/errores'
import { anotarAuto } from '@/lib/uso'
import { ventasDesdeML } from '@/lib/modulos'
import { DIAS_INACTIVA, MINUTOS_INACTIVA, SQL_CUENTA_HABILITADA, SQL_CUENTA_SINCRONIZA } from '@/lib/cuenta'
import { after, NextRequest, NextResponse } from 'next/server'
import { conEmpresa, dbGlobal } from '@/lib/db'
import { probarNotasSoloCrear } from '@/lib/notasML'
import { revisarStockPendiente } from '@/lib/alertasStock'
import { limpiarDespachos } from '@/lib/limpiezaDespachos'
import { sincronizarEmpresa } from '@/lib/preguntas'
import { calificarAutomatico, noConcretadasAutomaticas } from '@/lib/calificacionesAuto'
import { recordarPagos } from '@/lib/recordatoriosPago'
import { mensajeAlComprar } from '@/lib/mensajeAlComprar'
import { responderAlInstante } from '@/lib/automaticasAhora'
import { procesarMensajesIA } from '@/lib/mensajesIAPrueba'
import { vencerPlanes } from '@/lib/planesCuenta'
import { alertaGastoIA } from '@/lib/alertaGastoIA'
import { vencerPruebasInventario } from '@/lib/pruebaInventario'
import { cerrarPruebasAutomatizaciones } from '@/lib/pruebaAutomatizaciones'
import { actualizarCatalogo, importarHistorial } from '@/lib/catalogoML'
import { generarFichasPendientes } from '@/lib/fichasIA'
import { iaConfigurada } from '@/lib/ia'
import { mlConfigurado } from '@/lib/ml'
import { esDemoEmpresa } from '@/lib/demo'
import { rellenarInventarioDemo } from '@/lib/demoInventario'
import { enviarAvisosTelegram } from '@/lib/avisosTelegram'
import { alertarErroresGraves } from '@/lib/alertasErrores'
import { revisarSiToca } from '@/lib/vendeDeMas'
import { desactivarNoReponer } from '@/lib/noReponer'
import { corteFundadores } from '@/lib/fundadoresCorte'
import { vigilarCampanas } from '@/lib/promocionesML'
import { procesarColaML } from '@/lib/colaML'
import { cuadrePagosME } from '@/lib/cuadrePagosME'
import { procesarCorreos } from '@/lib/correo'
import { avisarCreditos, avisarVencimientos } from '@/lib/correosSistema'
import { resumenSemanal } from '@/lib/resumenSemanal'
import type { Country } from '@/lib/types'

// Cron de preguntas (crontab del VPS, cada minuto, con CRON_SECRET):
//   curl -fsS "https://<dominio>/api/cron/preguntas?key=EL_SECRETO"
// Recorre las empresas con el módulo `preguntas` y trae lo nuevo de sus cuentas ML.
// Solo LEE de MercadoLibre (no publica nada). Cada empresa en su propia conexión (RLS).
function autorizado(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const url = new URL(req.url)
  return url.searchParams.get('key') === secret || req.headers.get('authorization') === `Bearer ${secret}`
}

export async function GET(req: NextRequest) {
  if (!autorizado(req)) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (!mlConfigurado()) return NextResponse.json({ omitido: 'ML sin configurar' })

  const { rows: todas } = await dbGlobal().query(
    // Solo cuentas al día o vencidas hace poco (lib/cuenta.ts): de quien no volvió no se trae nada.
    // Inactiva: ningún usuario suyo usó el sistema en DIAS_INACTIVA días (la plataforma nunca).
    `SELECT e.id, e.country, e.modulos, ${SQL_CUENTA_HABILITADA} AS habilitada, 'alertas_stock' = ANY(e.modulos) AS stock, 'inventario' = ANY(e.modulos) AS inventario, 'pagos_me' = ANY(e.modulos) AS pagos_me,
            ('promociones' = ANY(e.modulos) OR 'inventario' = ANY(e.modulos) OR 'negocio_ml' = ANY(e.modulos)) AS promociones, 'ia_automatica' = ANY(e.modulos) AS ia_auto, 'mensajes_ia' = ANY(e.modulos) AS msg_ia, o.estado = 'propietario' AS propietaria, 'publicaciones' = ANY(e.modulos) AS publicaciones,
            o.estado <> 'propietario' AND COALESCE((
              SELECT MAX(GREATEST(u.ultima_actividad, u.last_login)) FROM usuario_empresas ue JOIN users u ON u.id = ue.user_id
              WHERE ue.empresa_id = e.id) < NOW() - INTERVAL '${DIAS_INACTIVA} days', TRUE) AS inactiva
     FROM empresas e JOIN organizaciones o ON o.id = e.organizacion_id
     WHERE e.is_active AND 'preguntas' = ANY(e.modulos) AND ${SQL_CUENTA_SINCRONIZA} ORDER BY e.id`)
  const resultado: Record<number, unknown> = {}
  const sincronizadas: typeof todas = []
  // 21-12 (el dueño): una cuenta VENCIDA (solo se sigue leyendo por el margen de pago) y sin uso hace más de DIAS_INACTIVA días
  // no gasta las lecturas pesadas de ML (stock, promociones, catálogo): si alguien vuelve a entrar o paga, se retoman solas.
  const conLecturasPesadas = (x: { habilitada?: boolean; inactiva?: boolean }) => !!x.habilitada || !x.inactiva
  // Cada empresa con conEmpresa (se devuelve la conexión al terminar con ESA empresa), NUNCA dbEmpresa:
  // dbEmpresa la retiene hasta el final del request y con más empresas que conexiones del pool (10)
  // el cron se quedaba esperando una que nunca llegaba y bloqueaba la app entera (13-10, 18 empresas).
  for (const e of todas) {
    try {
      // Inactiva: solo si su última sincronización tiene más de MINUTOS_INACTIVA minutos.
      if (e.inactiva) {
        const { rows: [u] } = await conEmpresa(e.id, e.country as Country, db => db.query(
          `SELECT MAX(ultima_sync) > NOW() - INTERVAL '${MINUTOS_INACTIVA} minutes' AS reciente FROM ml_conexiones WHERE estado = 'activa'`))
        if (u?.reciente) { resultado[e.id] = { omitida: 'inactiva' }; continue }
      }
      // Demostración: datos sembrados, nada que traer ni revisar (lib/demo.ts).
      // Lo único que se mueve: las ventas de su inventario siguen entrando solas (lib/demoInventario.ts), siempre «de hoy».
      if (await esDemoEmpresa(e.id, e.country as Country)) {
        resultado[e.id] = { omitida: 'demo', ventas: e.inventario ? await conEmpresa(e.id, e.country as Country, db => rellenarInventarioDemo(db)) : 0 }
        continue
      }
      sincronizadas.push(e)
      resultado[e.id] = await conEmpresa(e.id, e.country as Country, db => sincronizarEmpresa(db))
    } catch (err) {
      resultado[e.id] = { error: err instanceof Error ? err.message : String(err) }
    }
  }
  // 03-12 (el dueño): la cuenta vencida (prueba o plan) sigue SINCRONIZANDO 30 días (solo leer, para que al pagar esté
  // todo al día), pero lo que actúa solo se detiene el día que vence: `activas` = las que pueden entrar.
  const activas = sincronizadas.filter(x => x.habilitada)
  // Cola de tareas para MercadoLibre (lib/colaML.ts, mig 155): descripciones, precios, lecturas y promociones.
  // Corre DESPUÉS de responder (tarda hasta ~50 s) y con candado: nunca dos pasadas a la vez.
  after(async () => {
    try {
      const r = await procesarColaML()
      if (r) {
        console.log('[cola ml]', r)
        if ('hechas' in r && (r.hechas || r.errores)) anotarAuto('cola_ml', 0, { items: r.hechas, fallos: r.errores })
      }
    } catch (err) {
      console.error('[cola ml]', err instanceof Error ? err.message : err)
      errorAuto('cola_ml', err, null)
    }
  })
  // Correos (mig. 219, lib/correo.ts): avisos de vencimiento (desde las 9 a. m.) y la cola (avisos primero, después
  // boletines), con el tope diario de Resend.
  after(async () => {
    try {
      const v = await avisarVencimientos()
      if (v) console.log('[correos vencimiento]', v)
      const cr = await avisarCreditos()   // créditos de IA al 10 % y agotados (22-12)
      if (cr) console.log('[correos créditos]', cr)
      const s = await resumenSemanal()   // solo los sábados desde las 9 a. m. (mig. 220)
      if (s) console.log('[correos resumen semanal]', s)
      const r = await procesarCorreos()
      if (r) {
        console.log('[correos]', r)
        if ('enviados' in r && (r.enviados || r.errores)) anotarAuto('correos', 0, { items: r.enviados, fallos: r.errores })
      }
    } catch (err) {
      console.error('[CORREO] cron', err instanceof Error ? err.message : err)
      errorAuto('correos', err, null)
    }
  })
  // Alertas de stock: una cuenta por empresa y por pasada, si pasó la hora (lib/alertasStock.ts).
  // En segundo plano (después de responder) para no atrasar preguntas y mensajes.
  after(async () => {
    // Avisos por Telegram (lib/avisosTelegram.ts): lo primero, con lo recién sincronizado y sin esperar
    // al resto (stock, calificaciones, contexto de la IA).
    try {
      const r = await enviarAvisosTelegram()
      if (r) console.log('[avisos telegram]', r)
    } catch (err) {
      console.error('[avisos telegram]', err instanceof Error ? err.message : err)
      errorAuto('avisos_telegram', err, null)
    }
    // Alerta al dueño de errores graves nuevos (lib/alertasErrores.ts): una vez cada 10 min como máximo.
    try { await alertarErroresGraves() } catch (err) { errorAuto('alertas_errores', err, null) }
    // Corte de Fundadores sin MercadoLibre conectado (lib/fundadoresCorte.ts): una sola vez, el lunes 19/10 a las 23:00.
    try {
      const r = await corteFundadores()
      if (r) console.log('[corte fundadores]', r)
    } catch (err) {
      console.error('[corte fundadores]', err instanceof Error ? err.message : err)
      errorAuto('sistema', err, null)
    }
    // Planes pagados (lib/planesCuenta.ts): el día después de plan_hasta la cuenta queda pausada (motivo 'plan').
    try {
      const r = await vencerPlanes()
      if (r) console.log('[planes vencidos]', r)
    } catch (err) {
      console.error('[planes vencidos]', err instanceof Error ? err.message : err)
      errorAuto('sistema', err, null)
    }
    // Gasto de IA de los clientes (22-12, lib/alertaGastoIA.ts): aviso al dueño si pasa del 20 % de lo que queda en el mes.
    try {
      const r = await alertaGastoIA()
      if (r) console.log('[alerta gasto IA]', r)
    } catch (err) {
      console.error('[alerta gasto IA]', err instanceof Error ? err.message : err)
      errorAuto('sistema', err, null)
    }
    // Prueba de Inventario (mig. 193): el día después del fin, sin plan Completo, se apaga el módulo (datos guardados).
    try {
      const r = await vencerPruebasInventario()
      if (r) console.log('[prueba inventario vencida]', r)
    } catch (err) {
      console.error('[prueba inventario vencida]', err instanceof Error ? err.message : err)
      errorAuto('sistema', err, null)
    }
    // Prueba de Automatizaciones (mig. 213): el día después del fin, sin contratar, vuelve a Esencial y se quitan los créditos que sobraron.
    try {
      const r = await cerrarPruebasAutomatizaciones()
      if (r) console.log('[prueba automatizaciones cerrada]', r)
    } catch (err) {
      console.error('[prueba automatizaciones cerrada]', err instanceof Error ? err.message : err)
      errorAuto('sistema', err, null)
    }
    for (const e of sincronizadas.filter(x => x.stock && conLecturasPesadas(x))) {
      try {
        await conEmpresa(e.id, e.country as Country, db => revisarStockPendiente(db))
      } catch (err) {
        console.error('[alertas stock]', e.id, err instanceof Error ? err.message : err)
        errorAuto('stock', err, e.id)
      }
    }
    // Vende de más (lib/vendeDeMas.ts, 16-11): cada 10 min por empresa con inventario, relee de ML lo que parece vender sin
    // stock y guarda el estado (numerito de Publicaciones + aviso de Telegram en la próxima pasada).
    for (const e of sincronizadas.filter(x => x.inventario)) {
      try {
        await conEmpresa(e.id, e.country as Country, db => revisarSiToca(db, e.country))
      } catch (err) {
        console.error('[vende de más]', e.id, err instanceof Error ? err.message : err)
        errorAuto('stock', err, e.id)
      }
      // «No volver a pedir» (17-11, lib/noReponer.ts): los marcados que se terminaron de vender se desactivan solos.
      if (e.habilitada) try {
        const n = await conEmpresa(e.id, e.country as Country, db => desactivarNoReponer(db))
        if (n.length) console.log('[no reponer]', e.id, n)
      } catch (err) {
        console.error('[no reponer]', e.id, err instanceof Error ? err.message : err)
        errorAuto('stock', err, e.id)
      }
    }
    // Respuestas automáticas (lib/automaticasPreguntas.ts): solo las respuestas rápidas que el
    // vendedor activó como automáticas; lo primero, para responder en menos de un minuto.
    // + la IA automática (lib/iaAutomatica.ts) en las empresas que la prendieron. Desde el 07-11 lo normal es que ya lo
    // haya hecho el aviso de ML al llegar la pregunta (lib/automaticasAhora.ts, con candado por empresa); esto es el respaldo.
    for (const e of activas) {
      try {
        const r = await conEmpresa(e.id, e.country as Country, db => responderAlInstante(db, e.id, e.country, !!e.ia_auto))
        if (r && (r.rapidas || r.ia)) console.log('[respuestas automaticas]', e.id, r)
      } catch (err) {
        console.error('[respuestas automaticas]', e.id, err instanceof Error ? err.message : err)
        errorAuto('preguntas_rapidas', err, e.id)
      }
    }
    // Mensajes con IA (lib/mensajesIAPrueba.ts, mig 145): la propietaria, borrador de cada mensaje nuevo (prueba interna);
    // los clientes (09-11), solo con el automático encendido y con créditos.
    // 12-11: de momento solo la propietaria. 27-11 (el dueño): abierto a todos los que tienen el módulo (los clientes,
    // solo Modo Seguro, con el automático encendido y créditos: procesarMensajesIA lo revisa).
    for (const e of activas.filter(x => x.msg_ia)) {
      try {
        const r = await conEmpresa(e.id, e.country as Country, db => procesarMensajesIA(db, e.country, !ventasDesdeML(e), !e.propietaria, e.id))
        if (r) { console.log('[mensajes ia]', e.id, r); anotarAuto('mensajes_ia', e.id, { items: r.enviadas, fallos: r.errores }) }
      } catch (err) {
        console.error('[mensajes ia]', e.id, err instanceof Error ? err.message : err)
        errorAuto('mensajes_ia', err, e.id)
      }
    }
    // Calificación automática de las concretadas (lib/calificacionesAuto.ts): solo empresas que la
    // prendieron, una vez al día desde las 10:00 de su país. Antes del contexto de la IA (que tarda).
    for (const e of activas) {
      try {
        const r = await conEmpresa(e.id, e.country as Country, db => calificarAutomatico(db, ventasDesdeML(e)))
        if (r) { console.log('[calificacion automatica]', e.id, r); anotarAuto('calificaciones_auto', e.id, { items: r.calificadas, fallos: r.errores }) }
        // No concretadas (23-10, solo si la empresa lo prendió): red de seguridad el día 6, antes de que ML las concrete.
        const nc = await conEmpresa(e.id, e.country as Country, db => noConcretadasAutomaticas(db, ventasDesdeML(e)))
        if (nc) { console.log('[no concretadas automaticas]', e.id, nc); anotarAuto('no_concretadas_auto', e.id, { items: nc.calificadas, fallos: nc.errores }) }
      } catch (err) {
        console.error('[calificacion automatica]', e.id, err instanceof Error ? err.message : err)
        errorAuto('calificaciones_auto', err, e.id)
      }
    }
    // Promociones (migración 097): campañas nuevas de ML cada 6 h, empresas de VE con Promociones (prendido a mano, o
    // incluido con el Inventario o el Inventario Básico: 03-12, antes solo con los dos marcados = solo SolucionesMC).
    // De ahí sale el aviso por Telegram de campaña nueva o por cerrar.
    for (const e of sincronizadas.filter(x => x.promociones && x.country === 'VE' && conLecturasPesadas(x))) {
      try {
        const r = await conEmpresa(e.id, e.country as Country, db => vigilarCampanas(db))
        if (r?.nuevas) console.log('[promociones]', e.id, r)
      } catch (err) {
        console.error('[promociones]', e.id, err instanceof Error ? err.message : err)
        errorAuto('promociones', err, e.id)
      }
    }
    // Recordatorios de pago (lib/recordatoriosPago.ts): solo empresas con Pagos ME que los prendieron;
    // 06-11: ya no pide nada a la PC; espera que el vendedor toque «Traer pagos y guías» y recién ahí manda.
    for (const e of activas.filter(x => x.pagos_me && x.country === 'VE')) {
      try {
        const r = await conEmpresa(e.id, e.country as Country, db => recordarPagos(db))
        if (r) console.log('[recordatorios pago]', e.id, r)
      } catch (err) {
        console.error('[recordatorios pago]', e.id, err instanceof Error ? err.message : err)
        errorAuto('sistema', err, e.id)
      }
    }
    // Mensaje al comprar (lib/mensajeAlComprar.ts, mig 118): solo las empresas que lo prendieron; una vez por venta.
    for (const e of activas) {
      try {
        const r = await conEmpresa(e.id, e.country as Country, db => mensajeAlComprar(db))
        if (r) console.log('[mensaje al comprar]', e.id, r)
      } catch (err) {
        console.error('[mensaje al comprar]', e.id, err instanceof Error ? err.message : err)
        errorAuto('sistema', err, e.id)
      }
    }
    // Contexto de la IA (lib/catalogoML.ts, lib/fichasIA.ts): catálogo cada 6 h por cuenta, el
    // historial completo de a pocas publicaciones y las fichas de conocimiento de a 2 por pasada.
    for (const e of sincronizadas) {
      try {
        await conEmpresa(e.id, e.country as Country, async db => {
          const { rows: cuentas } = await db.query(`SELECT id FROM ml_conexiones WHERE estado = 'activa' ORDER BY id`)
          if (conLecturasPesadas(e)) {
            for (const c of cuentas) await actualizarCatalogo(db, c.id)
            await importarHistorial(db)
          }
          if (iaConfigurada() && e.habilitada) await generarFichasPendientes(db)   // gasta IA: solo al día
          // 20-12 (mig 230): cuentas donde ML solo deja crear notas → una vez al día, ¿ya volvió a dejar editar?
          await probarNotasSoloCrear(db).catch(err => { console.error('[notas ML] prueba diaria', e.id, err instanceof Error ? err.message : err); errorAuto('sistema', err, e.id) })
        })
      } catch (err) {
        console.error('[contexto IA]', e.id, err instanceof Error ? err.message : err)
        errorAuto('preguntas_ia', err, e.id)
      }
    }
    // Limpieza de PDF viejos de Despachos: una vez al día (la primera pasada que lo logra marcar).
    const { rowCount } = await dbGlobal().query(
      `INSERT INTO plataforma_ajustes (key, value) VALUES ('limpieza_despachos_at', NOW()::text)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
       WHERE plataforma_ajustes.value::timestamptz < NOW() - INTERVAL '1 day'`)
    if (rowCount) {
      const { rows: conDespachos } = await dbGlobal().query(
        `SELECT id, country FROM empresas WHERE 'despachos' = ANY(modulos) ORDER BY id`)
      for (const e of conDespachos) {
        try {
          const r = await conEmpresa(e.id, e.country as Country, db => limpiarDespachos(db))
          if (r.archivos) console.log('[limpieza despachos]', e.id, r)
        } catch (err) {
          console.error('[limpieza despachos]', e.id, err instanceof Error ? err.message : err)
          errorAuto('sistema', err, e.id)
        }
      }
    }
    // Cuadre de Pagos ME (20-11, lib/cuadrePagosME.ts): una vez al día desde las 21 h de Venezuela (ya pasaron las traídas).
    const horaVE = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Caracas', hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
    if (horaVE >= 21 && process.env.APP_ENV !== 'staging') {
      const { rowCount: toca } = await dbGlobal().query(
        `INSERT INTO plataforma_ajustes (key, value) VALUES ('cuadre_pagos_me_at', NOW()::text)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
         WHERE plataforma_ajustes.value::timestamptz < NOW() - INTERVAL '20 hours'`)
      if (toca) await cuadrePagosME().catch(err => { console.error('[cuadre pagos me]', err instanceof Error ? err.message : err); errorAuto('cuadre_pagos_me', err, null) })
    }
  })
  return NextResponse.json({ ok: true, resultado })
}
