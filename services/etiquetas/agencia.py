"""
Etiqueta «Otra agencia» (29-11, el dueño): ventas de MercadoLibre que salen por MRW, Domesa u otra
agencia (cobro a destino o pagado en origen). No hay guía de MercadoEnvíos: el sistema arma una
hoja del tamaño de la etiqueta térmica (100 x 150 mm) con

  - la AGENCIA grande y COBRO A DESTINO / PAGADO EN ORIGEN en una franja negra;
  - el número de venta en texto (29-11 tarde, el dueño: sin código de barras, no lo usaba nadie; la
    verificación de códigos del armado no exige códigos en esta etiqueta);
  - el remitente y los datos de envío tal cual se pegaron (14 pt; se achica si es largo);
  - abajo, una franja libre donde el armado escribe productos y nota, como en ZOOM.

Se reconoce por los metadatos del PDF (subject = MARCA), no por el texto: el nombre de la agencia
es libre. No toca ZOOM ni TEALCA.

01-12 (mig 205, pedido de SHOPIT_VE): cobro 'entrega' = ENTREGA PERSONAL ya pagada (el comprador pasa a
buscarlo): franja «PAGADO · RETIRA EN PERSONA», «DATOS DEL COMPRADOR» y sin remitente. Se imprime en el lote
con las demás para armar todos los paquetes juntos.
"""
import io
import json

import fitz  # PyMuPDF
from reportlab.lib.pagesizes import mm
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

import cantidad

MARCA = "despacho-otra-agencia"

ANCHO = 100 * mm
ALTO = 150 * mm
MARGEN = 12
FRANJA_TEXTO = 112          # pt libres abajo para productos y nota (los escribe el armado)

FS_AGENCIA, FS_AGENCIA_MIN = 30, 14
FS_DATOS, FS_DATOS_MIN = 14, 8
PASO_PROD = 11
MAX_LINEAS_PROD = 5


def _latin1(s):
    """Helvetica estándar solo dibuja Latin-1 (ñ, acentos sí; emojis no): lo demás se cambia por '?'."""
    return (s or "").encode("latin-1", "replace").decode("latin-1")


def _envolver(texto, fuente, fs, ancho):
    """Parte el texto en líneas que entran en `ancho` (respeta los saltos de línea que pegó el usuario)."""
    lineas = []
    for parrafo in texto.splitlines() or [""]:
        palabras = parrafo.split()
        if not palabras:
            lineas.append("")
            continue
        actual = ""
        for p in palabras:
            prueba = f"{actual} {p}".strip()
            if stringWidth(prueba, fuente, fs) <= ancho:
                actual = prueba
                continue
            if actual:
                lineas.append(actual)
            # Una palabra más larga que el ancho (un correo, una dirección sin espacios) se corta.
            while stringWidth(p, fuente, fs) > ancho and len(p) > 1:
                k = len(p)
                while k > 1 and stringWidth(p[:k], fuente, fs) > ancho:
                    k -= 1
                lineas.append(p[:k])
                p = p[k:]
            actual = p
        lineas.append(actual)
    while lineas and not lineas[-1]:
        lineas.pop()
    return lineas


def generar(venta, agencia, cobro, datos, remitente=""):
    """PDF de una página (100 x 150 mm). `cobro`: 'destino', 'origen', 'casillero' o 'entrega' (01-12)."""
    venta = str(venta).strip()
    agencia = _latin1(agencia.strip().upper())
    datos = _latin1(datos.strip())
    remitente = _latin1((remitente or "").strip())
    franja = {"destino": "COBRO DESTINO", "origen": "PAGADO EN ORIGEN", "casillero": "CASILLERO",
              "entrega": "PAGADO · RETIRA EN PERSONA"}.get(cobro, "COBRO DESTINO")
    entrega = cobro == "entrega"
    if entrega:
        remitente = ""

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(ANCHO, ALTO))
    c.setTitle(f"Otra agencia {agencia} - venta {venta}")
    c.setSubject(MARCA)
    # Destinatario para el manifiesto: la primera línea de los datos (casi siempre el nombre).
    destinatario = next((l.strip() for l in datos.splitlines() if l.strip()), "")[:60]
    c.setKeywords(json.dumps({"venta": venta, "agencia": agencia, "cobro": cobro, "destinatario": destinatario}))
    ancho = ANCHO - 2 * MARGEN

    # Borde de la etiqueta (ayuda a recortarla y pegarla en el paquete).
    c.setLineWidth(1)
    c.rect(MARGEN / 2, MARGEN / 2, ANCHO - MARGEN, ALTO - MARGEN)

    y = ALTO - MARGEN - 4
    # Agencia grande
    fs = FS_AGENCIA
    while fs > FS_AGENCIA_MIN and stringWidth(agencia, "Helvetica-Bold", fs) > ancho:
        fs -= 1
    y -= fs
    c.setFont("Helvetica-Bold", fs)
    c.drawString(MARGEN, y, agencia)

    # Franja negra: cobro a destino / pagado en origen
    y -= 8
    alto_franja = 22
    c.setFillGray(0)
    c.rect(MARGEN, y - alto_franja, ancho, alto_franja, stroke=0, fill=1)
    c.setFillGray(1)
    fs_franja = 15
    while fs_franja > 10 and stringWidth(franja, "Helvetica-Bold", fs_franja) > ancho - 8:
        fs_franja -= 0.5
    c.setFont("Helvetica-Bold", fs_franja)
    c.drawCentredString(ANCHO / 2, y - alto_franja + 6, franja)
    c.setFillGray(0)
    y -= alto_franja + 14

    # Venta (sin código de barras desde el 29-11)
    c.setFont("Helvetica-Bold", 12)
    c.drawString(MARGEN, y, f"Venta N° {venta}")
    y -= 18

    if remitente:
        c.setFont("Helvetica", 9)
        c.drawString(MARGEN, y, f"Remite: {remitente}"[:80])
        y -= 13

    c.setFont("Helvetica-Bold", 9)
    c.drawString(MARGEN, y, "DATOS DEL COMPRADOR" if entrega else "DATOS DE ENVÍO")
    y -= 4

    # Datos tal cual: 14 pt, se achica hasta que entren en el espacio que queda arriba de la franja de texto.
    piso = FRANJA_TEXTO + 6
    fs = FS_DATOS
    while True:
        lineas = _envolver(datos, "Helvetica", fs, ancho)
        paso = fs * 1.18
        if len(lineas) * paso <= y - piso or fs <= FS_DATOS_MIN:
            break
        fs -= 0.5
    entran = max(1, int((y - piso) // paso))
    if len(lineas) > entran:
        lineas = lineas[:entran]
        lineas[-1] = (lineas[-1][:-3] if len(lineas[-1]) > 3 else lineas[-1]) + "..."
    c.setFont("Helvetica", fs)
    for linea in lineas:
        y -= paso
        c.drawString(MARGEN, y, linea)

    # Línea de la franja de productos y nota
    c.setDash(3, 3)
    c.setLineWidth(0.5)
    c.line(MARGEN, FRANJA_TEXTO, ANCHO - MARGEN, FRANJA_TEXTO)
    c.showPage()
    c.save()
    return buf.getvalue()


def datos_de(src):
    """Si el PDF es una etiqueta «Otra agencia», sus datos ({venta, agencia, cobro}); si no, None."""
    meta = src.metadata or {}
    if meta.get("subject") != MARCA:
        return None
    try:
        d = json.loads(meta.get("keywords") or "{}")
    except ValueError:
        return None
    return d if d.get("venta") and d.get("agencia") else None


def leer(src, d):
    """Mismos campos que ZOOM/TEALCA. La «guía» es una referencia interna (AG-venta): la guía real de la
    agencia se escribe después, como la guía final de Tealca."""
    return {
        "carrier": "AGENCIA",
        "agencia": d["agencia"],
        "cobro": d.get("cobro"),
        "paginas": src.page_count,
        "venta": d["venta"],
        "guia": f"AG-{d['venta']}",
        "remitente": None,
        "destinatario": d.get("destinatario") or d["agencia"],
    }


def celda(out_page, cell, pdf_bytes, lineas_producto, nota, fuentes, cap):
    """Pega la etiqueta (vectorial) en la celda y escribe productos y nota en la franja libre de abajo.
    29-11 tarde: igual que ZOOM, se recorta por su borde y se centra en la celda (antes iba pegada arriba a la
    izquierda y se veía corrida respecto de las otras de la hoja)."""
    # Import tardío: despacho_core importa este módulo.
    from despacho_core import ajustar_lineas, envolver_lineas, place_rect
    src = fitz.open(stream=pdf_bytes, filetype="pdf")
    fuentes.append(src)
    r = src[0].rect
    borde = MARGEN / 2
    clip = fitz.Rect(r.x0 + borde, r.y0 + borde, r.x1 - borde, r.y1 - borde)
    dest = place_rect(clip.width, clip.height, cell, cap)
    s = dest.width / clip.width
    out_page.show_pdf_page(dest, src, 0, clip=clip)

    lineas = list(lineas_producto)
    if len(lineas) > MAX_LINEAS_PROD:
        ocultos = len(lineas) - (MAX_LINEAS_PROD - 1)
        lineas = lineas[:MAX_LINEAS_PROD - 1]
        lineas.append(f"... y {ocultos} producto(s) mas (ver sistema)")
    x = dest.x0 + (MARGEN - borde) * s
    ancho = dest.width - 2 * (MARGEN - borde) * s
    # La franja libre empieza FRANJA_TEXTO pt arriba del borde inferior de la hoja (el recorte quita `borde`).
    y = dest.y1 - (FRANJA_TEXTO - borde) * s + 14
    # Mismo ajuste que ZOOM (hasta 2 líneas por producto y achica si no entra).
    lineas, fs = ajustar_lineas(envolver_lineas(lineas, ancho), ancho)
    for linea in lineas:
        cantidad.dibujar_linea(out_page, (x, y), linea, fs)
        y += PASO_PROD
    if nota:
        # 01-12 (el dueño): la nota igual que en ZOOM/TEALCA (la gente ya está acostumbrada): una línea de 8 pt que se
        # achica hasta 6,5 pt y, si aun así no cabe, se corta con "...". Antes bajaba hasta 5,5 pt.
        from despacho_core import NOTE_TEXT_SIZE_DELTA, TEXT_FONT, TEXT_SIZE
        [texto], f = ajustar_lineas([nota], ancho, TEXT_SIZE - NOTE_TEXT_SIZE_DELTA)
        out_page.insert_text((x, y + 1), texto, fontsize=max(4, f), fontname=TEXT_FONT)
