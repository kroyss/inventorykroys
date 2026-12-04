# Genera scripts/demo-capturas.sql: datos extra de la cuenta DEMO (empresa 10) para tomar pantallas (04-12-2026, pedido del
# dueño). Todo ficticio, sin datos de clientes reales y sin tocar MercadoLibre (las cuentas TECNOVA_* son simuladas).
# Uso:  python scripts/demo-capturas.py  →  ssh root@VPS "docker exec -i inventory_db psql -U postgres -d inventory" < scripts/demo-capturas.sql
# Es repetible: borra lo que sembró antes (ventas del rango 2000099998…, publicaciones Outlet 121–127, presupuesto N° 1) y lo vuelve
# a sembrar con las fechas de hoy. «Restaurar» en /demo puede borrar parte (catálogo, preguntas, stock): correrlo de nuevo.
import base64, json, os, random
from datetime import date, datetime, timedelta

AQUI = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(AQUI, '..', 'lib', 'demo', 'datos.json'), encoding='utf-8'))
CAT = {p['id']: p for p in D['catalogo']}
COMPRADORES = D['compradores']
HOY = date.today()
rnd = random.Random(20261204)
q = lambda s: "'" + str(s).replace("'", "''") + "'"
jq = lambda o: q(json.dumps(o, ensure_ascii=False)) + '::jsonb'
STORE, OUTLET = 12, 13

# ── Publicaciones Outlet (TECNOVA_OUTLET): 3 que dejaron de venderse y 4 nuevas ─────────────────────────────────────────
OUTLET_PUBS = [
    # id, título, precio, foto de, estado, disponible, tipo
    ('MLV900100121', 'Audífonos Bluetooth TWS Outlet Caja Abierta con Garantía 30 Días', 11.99, 'MLV900100101', 'paused', 0, 'dejaron'),
    ('MLV900100122', 'Mouse Inalámbrico Silencioso Outlet Empaque Dañado', 6.99, 'MLV900100106', 'paused', 0, 'dejaron'),
    ('MLV900100123', 'Memoria USB 32GB 3.0 Metálica Llavero', 5.50, 'MLV900100111', 'paused', 0, 'dejaron'),
    ('MLV900100124', 'Combo Cargador 20W + Cable USB-C a Lightning 1m Carga Rápida', 13.90, 'MLV900100102', 'active', 18, 'nuevas'),
    ('MLV900100125', 'Soporte Magnético de Celular para Carro Pack x2', 11.50, 'MLV900100105', 'active', 12, 'nuevas'),
    ('MLV900100126', 'Lámpara LED de Escritorio Plegable con Puerto USB', 15.90, 'MLV900100109', 'active', 9, 'nuevas'),
    ('MLV900100127', 'Corneta Bluetooth Mini 5W con Correa Resistente al Agua', 12.50, 'MLV900100112', 'active', 14, 'nuevas'),
]
PESO = {'MLV900100101': .2, 'MLV900100102': .15, 'MLV900100103': .08, 'MLV900100104': .3, 'MLV900100105': .12, 'MLV900100106': .15,
        'MLV900100107': .5, 'MLV900100108': .25, 'MLV900100109': .6, 'MLV900100110': .15, 'MLV900100111': .05, 'MLV900100112': .6,
        'MLV900100113': .05, 'MLV900100114': 1.5, 'MLV900100121': .2, 'MLV900100122': .15, 'MLV900100123': .05, 'MLV900100124': .25,
        'MLV900100125': .24, 'MLV900100126': .7, 'MLV900100127': .35}
CUENTA_DE = {p['id']: (OUTLET if p['id'] in ('MLV900100103', 'MLV900100106', 'MLV900100109', 'MLV900100112') else STORE) for p in D['catalogo']}

sql = ["-- GENERADO por scripts/demo-capturas.py (no editar a mano). Datos de pantallas de la cuenta DEMO.",
       "\\set ON_ERROR_STOP on", "BEGIN;", "SET LOCAL ROLE inventory_app;", "SELECT set_config('app.empresa_id', '10', true);",
       "SET LOCAL TimeZone = 'America/Caracas';",
       "DO $$ BEGIN IF (SELECT value FROM app_settings WHERE key = 'modo_demo') IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'No es la empresa demo'; END IF; END $$;"]

# 1) Publicaciones Outlet
ids = ','.join(q(p[0]) for p in OUTLET_PUBS)
sql.append(f"DELETE FROM ml_catalogo WHERE item_id IN ({ids});")
for pid, tit, precio, foto, est, disp, _ in OUTLET_PUBS:
    ficha = CAT[foto].get('ficha') or CAT[foto].get('descripcion', '')[:300]
    sql.append(f"""INSERT INTO ml_catalogo (item_id, conexion_id, titulo, precio, moneda, disponible, estado, ficha, thumbnail, actualizado_at, historial_at, visto_at)
  VALUES ({q(pid)}, {OUTLET}, {q(tit)}, {precio}, 'USD', {disp}, {q(est)}, {q(ficha)}, '/demo-productos/{foto}.jpg', NOW(), NOW(), NOW());""")

# 2) Ventas para Tendencias (rango 2000099998…): dejaron = ago–oct sin noviembre; nuevas = solo noviembre
sql.append("DELETE FROM ml_ordenes WHERE id BETWEEN 2000099998000001 AND 2000099998999999;")
n = 0
def venta(pid, tit, precio, dia, cant, cuenta):
    global n
    n += 1
    hora = datetime(dia.year, dia.month, dia.day, rnd.randint(8, 21), rnd.randint(0, 59))
    comp = rnd.choice(COMPRADORES)
    det = [{'titulo': tit, 'cantidad': cant, 'variante': None}]
    f = hora.strftime('%Y-%m-%d %H:%M:00-04')
    return (f"({2000099998000000 + n}, {cuenta}, {q(f)}, {q(comp)}, {q(f'{cant} × {tit}')}, {round(precio * cant, 2)}, 'USD', 'paid', "
            f"ARRAY[{q(pid)}], {jq(det)}, 'positive', TRUE, 'positive', {q(f)}::timestamptz + INTERVAL '2 days', TRUE, "
            f"{q(f)}::timestamptz + INTERVAL '2 days', {q(f)}::timestamptz + INTERVAL '2 days', {q(f)}::timestamptz + INTERVAL '2 days')")
filas = []
def dias(desde, hasta, k):
    total = (hasta - desde).days
    return sorted(desde + timedelta(days=rnd.randint(0, total)) for _ in range(k))
for pid, tit, precio, _, _, _, tipo in OUTLET_PUBS:
    if tipo == 'dejaron':
        for mes, k in ((8, 5), (9, 6), (10, 5)):
            for d in dias(date(2026, mes, 1), date(2026, mes, 28), k):
                filas.append(venta(pid, tit, precio, d, rnd.choice([1, 1, 1, 2]), OUTLET))
    else:
        k = {'MLV900100124': 11, 'MLV900100125': 8, 'MLV900100126': 6, 'MLV900100127': 5}[pid]
        for d in dias(date(2026, 11, 3), date(2026, 11, 25), k):
            filas.append(venta(pid, tit, precio, d, rnd.choice([1, 1, 1, 2]), OUTLET))
sql.append("""INSERT INTO ml_ordenes (id, conexion_id, fecha, comprador, productos, total, moneda, estado, items, detalle, cal_vendedor, cal_concretada,
  cal_recibida, cal_recibida_at, cal_recibida_concretada, cal_recibida_detectada_at, cal_recibida_revisada_at, cal_recibida_vista_at) VALUES
""" + ',\n'.join(filas) + ';')

# 3) Agotadas que se vendían: el stock de la demo no se relee de ML; se marca como recién leído (vale ~60 días)
sql.append("UPDATE ml_stock_alertas SET actualizado_at = NOW() + INTERVAL '60 days';")

# 4) Pesos del portal de MercadoEnvíos (me_productos) y la facturación de noviembre (caché de la facturación de ML)
sql.append("DELETE FROM me_productos;")
for pid, kg in PESO.items():
    tit = CAT[pid]['titulo'] if pid in CAT else next(p[1] for p in OUTLET_PUBS if p[0] == pid)
    cta = 'TECNOVA_OUTLET' if (CUENTA_DE.get(pid, OUTLET) == OUTLET) else 'TECNOVA_STORE'
    sql.append(f"INSERT INTO me_productos (publicacion, cuenta, titulo, peso_kg, estado, agencias, actualizado_at) VALUES ({q(pid)}, {q(cta)}, {q(tit)}, {kg}, 'active', ARRAY['ZOOM','TEALCA'], NOW());")
FACT = {f'{STORE}:2026-12-01': 55740.0, f'{OUTLET}:2026-12-01': 31586.0}   # Bs (BCV 929 → $60,00 y $34,00)
cache = {k: {'at': datetime.now().astimezone().isoformat(), 'cargos': [
    {'fecha': '2026-12-03', 'tipo': 'envios', 'detalle': 'Cargo especial - Costo de envíos de noviembre', 'bs': v}]} for k, v in FACT.items()}
sql.append(f"""INSERT INTO app_settings (key, value) VALUES ('ml_facturacion_cache', {q(json.dumps(cache, ensure_ascii=False))})
  ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();""")

# 5) Promociones: foto de las campañas de ML por cuenta (habitual 10 %; el Smartwatch con 25 % = «más del doble»)
ini = (HOY.replace(day=1)).isoformat() + 'T00:00:00-04:00'
fin = date(HOY.year, 12, 31).isoformat() + 'T23:59:00-04:00'
lim = (HOY + timedelta(days=10)).isoformat() + 'T23:59:00-04:00'
def r2(x): return round(x + 1e-9, 2)
def pub(pid, promos, titulo=None, precio=None):
    p = CAT.get(pid)
    return {'id': pid, 'titulo': titulo or p['titulo'], 'precio': precio or p['precio'], 'estado': 'active', 'promos': promos}
def adentro(c, precio, pct): return {'campana': c, 'estado': 'started', 'precio': r2(precio * (1 - pct / 100)), 'minimo': None}
def puede(c, precio): return {'campana': c, 'estado': 'candidate', 'precio': None, 'minimo': r2(precio * .80), 'maximo': r2(precio * .90), 'top': r2(precio * .85)}
P = lambda pid: CAT[pid]['precio']
foto_store = {
    'campanas': [
        {'id': 'P-MLV-DEMO-DIC', 'tipo': 'DEAL', 'estado': 'started', 'nombre': 'Ofertas de Diciembre', 'inicio': ini, 'fin': fin, 'limite': lim},
        {'id': 'P-MLV-DEMO-NAV', 'tipo': 'DEAL', 'estado': 'started', 'nombre': 'Navidad Tecnológica', 'inicio': ini, 'fin': fin, 'limite': lim},
        {'id': 'C-MLV-DEMO-TEC10', 'tipo': 'SELLER_CAMPAIGN', 'estado': 'started', 'nombre': 'Descuento Tecnova 10%', 'inicio': ini, 'fin': fin, 'limite': None},
    ],
    'items': [
        pub('MLV900100101', [adentro('P-MLV-DEMO-DIC', P('MLV900100101'), 10)]),
        pub('MLV900100102', [adentro('P-MLV-DEMO-DIC', P('MLV900100102'), 10)]),
        pub('MLV900100104', [puede('P-MLV-DEMO-NAV', P('MLV900100104'))]),
        pub('MLV900100105', [adentro('C-MLV-DEMO-TEC10', P('MLV900100105'), 10)]),
        pub('MLV900100107', [puede('P-MLV-DEMO-NAV', P('MLV900100107')), puede('P-MLV-DEMO-DIC', P('MLV900100107'))]),
        pub('MLV900100108', [adentro('P-MLV-DEMO-DIC', P('MLV900100108'), 25)]),
        pub('MLV900100110', [puede('P-MLV-DEMO-NAV', P('MLV900100110'))]),
        pub('MLV900100111', [adentro('C-MLV-DEMO-TEC10', P('MLV900100111'), 10)]),
        pub('MLV900100113', [adentro('P-MLV-DEMO-DIC', P('MLV900100113'), 10)]),
        pub('MLV900100114', [puede('P-MLV-DEMO-NAV', P('MLV900100114')), puede('P-MLV-DEMO-DIC', P('MLV900100114'))]),
    ]}
foto_outlet = {
    'campanas': [
        {'id': 'P-MLV-DEMO-OUT', 'tipo': 'DEAL', 'estado': 'started', 'nombre': 'Liquidación de fin de año', 'inicio': ini, 'fin': fin, 'limite': lim},
    ],
    'items': [
        pub('MLV900100103', [puede('P-MLV-DEMO-OUT', P('MLV900100103'))]),
        pub('MLV900100106', [adentro('P-MLV-DEMO-OUT', P('MLV900100106'), 10)]),
        pub('MLV900100109', [adentro('P-MLV-DEMO-OUT', P('MLV900100109'), 10)]),
        pub('MLV900100112', [puede('P-MLV-DEMO-OUT', P('MLV900100112'))]),
        pub('MLV900100124', [adentro('P-MLV-DEMO-OUT', 13.90, 10)], OUTLET_PUBS[3][1], 13.90),
        pub('MLV900100125', [puede('P-MLV-DEMO-OUT', 11.50)], OUTLET_PUBS[4][1], 11.50),
        pub('MLV900100126', [puede('P-MLV-DEMO-OUT', 15.90)], OUTLET_PUBS[5][1], 15.90),
        pub('MLV900100127', [adentro('P-MLV-DEMO-OUT', 12.50, 10)], OUTLET_PUBS[6][1], 12.50),
    ]}
for con, foto in ((STORE, foto_store), (OUTLET, foto_outlet)):
    sql.append(f"""INSERT INTO ml_promociones_cache (conexion_id, datos, error, actualizado_at) VALUES ({con}, {jq(foto)}, NULL, NOW())
  ON CONFLICT (empresa_id, conexion_id) DO UPDATE SET datos = EXCLUDED.datos, error = NULL, actualizado_at = NOW();""")

# 6) Logo «Tu Tienda» (uno por empresa, lib/logoNegocio.ts) + Catálogo PDF + Presupuestos
logo = open(os.path.join(AQUI, 'demo-capturas-logo.png'), 'rb').read()
logo = 'data:image/png;base64,' + base64.b64encode(logo).decode()
cat_aj = {'logo': logo, 'nombre': 'Tu Tienda', 'subtitulo': 'Catálogo de diciembre 2026', 'pie': 'Precios en dólares · Envíos a toda Venezuela por ZOOM y TEALCA',
          'precio': 'final', 'columnas': 3, 'codigo': False}
pres_aj = {'logo': logo, 'nombre': 'Tu Tienda', 'datos': 'RIF J-00000000-0\nSan Cristóbal, Táchira\nAtención de lunes a viernes, 8 am a 5 pm',
           'condiciones': 'Precios en dólares, válidos por 7 días. Pago por Pago Móvil o transferencia a la tasa BCV del día.\nEnvíos por ZOOM o TEALCA (cobro a destino).\nGarantía de 30 días por defectos de fábrica.'}
for k, v in (('logo_negocio', logo), ('catalogo', json.dumps(cat_aj, ensure_ascii=False)), ('presupuesto', json.dumps(pres_aj, ensure_ascii=False))):
    sql.append(f"INSERT INTO app_settings (key, value) VALUES ({q(k)}, {q(v)}) ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();")
items = [
    {'product_id': None, 'descripcion': CAT['MLV900100101']['titulo'], 'cantidad': 5, 'precio': CAT['MLV900100101']['precio']},
    {'product_id': None, 'descripcion': CAT['MLV900100106']['titulo'], 'cantidad': 5, 'precio': CAT['MLV900100106']['precio']},
    {'product_id': None, 'descripcion': CAT['MLV900100111']['titulo'], 'cantidad': 10, 'precio': CAT['MLV900100111']['precio']},
    {'product_id': None, 'descripcion': 'Grabado láser del logo de la empresa en las memorias', 'cantidad': 10, 'precio': 1.5},
]
bruto = sum(i['cantidad'] * i['precio'] for i in items)
total = round(bruto * (1 - 5 / 100), 2)
sql.append("DELETE FROM presupuestos WHERE numero = 1;")
sql.append(f"""INSERT INTO presupuestos (numero, cliente, cliente_doc, cliente_contacto, items, descuento, total, moneda, validez_dias, notas, estado, creado_por, creado_at, actualizado_at)
  VALUES (1, 'Inversiones Ejemplo 2020, C.A.', 'J-00000000-1', 'Compras: Carolina (ficticio)', {jq(items)}, 5, {total}, 'USD', 7,
          'Entrega en 2 días hábiles después del pago.', 'enviado', 12, NOW() - INTERVAL '1 day', NOW() - INTERVAL '1 day');""")

# 7) Mi IA completo (14 temas + los 3 de Mensajes); la respuesta automática queda APAGADA (para mostrar «Encender…»)
mi_ia = {
    'version': 1, 'actualizado': datetime.now().astimezone().isoformat(),
    'tono': {'saludo': '¡Hola!', 'despedida': 'Saludos, Tecnova Store.', 'trato': 'tu', 'persona': 'nosotros'},
    'oferta': {'texto': 'Despachamos el mismo día si el pago entra antes de las 2 pm.', 'cuando': 'primera'},
    'pago': {'tasa': 'BCV del día', 'medios': ['Pago Móvil', 'Transferencia', 'Efectivo en dólares'], 'divisas': None},
    'envio': {'agencias': [{'nombre': 'ZOOM', 'gratis': False}, {'nombre': 'TEALCA', 'gratis': False}], 'minimo': None},
    'despacho': {'dias': 'lunes a viernes', 'corte': '2 pm', 'sabados': False, 'plazo': 1},
    'ubicacion': {'zona': 'San Cristóbal, Táchira', 'decir': True, 'retiro': 'no'},
    'factura': {'tipo': 'fiscal', 'garantiaDias': 30, 'garantiaNoCubre': 'golpes, humedad o mal uso'},
    'cambios': {'acepta': 'falla', 'motivos': [], 'dias': 30, 'envio': 'depende'},
    'negocio': {'mayor': 'escribir', 'mayorDesde': 6, 'regateo': 'fijo', 'apartar': 'no'},
    'atencion': {'horario': 'Lunes a viernes de 8 am a 5 pm'},
    'desconocido': ['verificar', 'preguntar', 'persona'],
    'persona': ['Reclamos o productos con falla', 'Pedidos al mayor (6 o más unidades)'],
    'extras': [{'titulo': 'Cables para iPhone', 'texto': 'El cable USB-C a Lightning sirve hasta el iPhone 14. Del iPhone 15 en adelante usan USB-C: ofrecer el cargador de 20 W.', 'palabras': 'iphone, lightning, cable'}],
    'postventa': {'pasos': ['Agradecer la compra', 'Pedir nombre, cédula, teléfono y agencia de destino', 'Avisar cuando salga con el número de guía'],
                  'datosPago': 'Pago Móvil: Banco Ejemplo · 0414-000-0000 · RIF J-00000000-0 (datos ficticios de demostración)', 'mandaDatos': True,
                  'embalaje': {'cobra': False}},
    'catalogo': True,
}
sql.append(f"INSERT INTO app_settings (key, value) VALUES ('mi_ia', {q(json.dumps(mi_ia, ensure_ascii=False))}) ON CONFLICT (empresa_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();")
sql.append("DELETE FROM app_settings WHERE key IN ('preguntas_ia_auto');")

# 8) Preguntas: las contestadas se reparten en los últimos 25 días (la prueba con 10 reales toma las del último mes) y las
#    sin responder quedan de hoy (la respuesta automática solo toma las de menos de 24 h).
sql.append("""UPDATE ml_preguntas p SET fecha = NOW() - (x.k * INTERVAL '18 hours') - INTERVAL '2 hours',
       respuesta_fecha = NOW() - (x.k * INTERVAL '18 hours') - INTERVAL '90 minutes', item_estado = 'active'
  FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY fecha DESC) AS k FROM ml_preguntas WHERE estado = 'ANSWERED') x WHERE x.id = p.id;""")
sql.append("""UPDATE ml_preguntas p SET fecha = NOW() - (x.k * INTERVAL '6 minutes'), ia_auto = NULL, borrador = NULL
  FROM (SELECT id, ROW_NUMBER() OVER (ORDER BY id) AS k FROM ml_preguntas WHERE estado = 'UNANSWERED') x WHERE x.id = p.id;""")

sql.append("COMMIT;")
open(os.path.join(AQUI, 'demo-capturas.sql'), 'w', encoding='utf-8', newline='\n').write('\n'.join(sql) + '\n')
print(f'{n} ventas, {len(sql)} sentencias')
