"""
[CO] Etiquetas de MercadoLibre Colombia (Flex / drop-off) con el producto, la cantidad y la nota — 21-12-2026.

ML entrega cada etiqueta (GET /shipment_labels?response_type=pdf) en una hoja A4 apaisada con el recuadro de la
etiqueta arriba a la izquierda. Aquí se recorta ese recuadro (pegado vectorial, NO rasteriza: el QR y los códigos
quedan igual de nítidos), se ponen 4 por hoja A4 y, DEBAJO de cada etiqueta (nunca encima de los códigos de ML), una
franja con los productos y la nota.

Venezuela NO pasa por aquí: despacho_core.py (ZOOM / TEALCA / Otra agencia) no se toca. De despacho_core solo se usan
la grilla 2x2 y el ajuste de texto (funciones puras, sin cambios) y cantidad.py para resaltar la cantidad.
"""
import fitz  # PyMuPDF

import cantidad
from despacho_core import (CELL_GAP_PT, PAGE_MARGIN_PT, TEXT_FONT, TEXT_SIZE, ajustar_lineas, clip_text,
                           compute_grid, envolver_lineas)

SCALE_CAP = 0.85          # la etiqueta de ML (~9 x 15 cm) entra al ~80 % en la celda; nunca se agranda
FRANJA_PT = 64            # alto reservado debajo de cada etiqueta para productos y nota
LINEA_PT = 11
MAX_LINEAS = 4            # productos; si hay más: "... y N producto(s) más (ver sistema)"
MARGEN_TEXTO_PT = 4


def recuadro_etiqueta(page):
    """El recuadro de la etiqueta: el rectángulo trazado más grande; si no hay, todo lo que tiene contenido."""
    cand = [d["rect"] for d in page.get_drawings() if d.get("rect") is not None and d["rect"].width > 50 and d["rect"].height > 50]
    if cand:
        r = max(cand, key=lambda r: r.get_area())
        return fitz.Rect(r.x0 - 1, r.y0 - 1, r.x1 + 1, r.y1 + 1) & page.rect
    caja = fitz.Rect()
    for b in page.get_text("blocks"):
        caja |= fitz.Rect(b[:4])
    for img in page.get_image_info():
        caja |= fitz.Rect(img["bbox"])
    return (caja if not caja.is_empty else page.rect) & page.rect


def _colocar(src_w, src_h, celda):
    escala = min(celda.width / src_w, celda.height / src_h, SCALE_CAP)
    w, h = src_w * escala, src_h * escala
    x0 = celda.x0 + (celda.width - w) / 2.0
    return fitz.Rect(x0, celda.y0, x0 + w, celda.y0 + h)


def armar(etiquetas, datos):
    """etiquetas: [pdf_bytes] (una por envío, en orden). datos: [{"productos": [{"nombre", "cantidad"}], "nota": str,
    "venta": str}] en el mismo orden. Devuelve (pdf_bytes, paginas)."""
    out = fitz.open()
    pagina = fitz.paper_rect("a4")
    grilla = compute_grid(pagina, PAGE_MARGIN_PT, CELL_GAP_PT)
    fuentes = []
    i = 0
    while i < len(etiquetas):
        hoja = out.new_page(width=pagina.width, height=pagina.height)
        for celda in grilla:
            if i >= len(etiquetas):
                break
            src = fitz.open(stream=etiquetas[i], filetype="pdf")
            fuentes.append(src)
            d = datos[i] if i < len(datos) else {}
            i += 1
            sp = src[0]
            clip = recuadro_etiqueta(sp)
            arriba = fitz.Rect(celda.x0, celda.y0, celda.x1, celda.y1 - FRANJA_PT)
            dest = _colocar(clip.width, clip.height, arriba)
            hoja.show_pdf_page(dest, src, 0, clip=clip)

            # Franja de abajo: productos (cantidad resaltada con 2 o más) y nota.
            ancho = dest.width - 2 * MARGEN_TEXTO_PT
            x = dest.x0 + MARGEN_TEXTO_PT
            y = dest.y1 + LINEA_PT + 1
            lineas = [cantidad.linea_producto(int(p.get("cantidad") or 1), clip_text(str(p.get("nombre") or "").strip()))
                      for p in (d.get("productos") or [])] or ["(sin productos: ver la venta " + str(d.get("venta") or "") + ")"]
            if len(lineas) > MAX_LINEAS:
                ocultos = len(lineas) - (MAX_LINEAS - 1)
                lineas = lineas[:MAX_LINEAS - 1] + [f"... y {ocultos} producto(s) mas (ver sistema)"]
            nota = (d.get("nota") or "").strip()
            cabe = MAX_LINEAS - (1 if nota else 0)
            lineas, fs = ajustar_lineas(envolver_lineas(lineas, ancho, max_lineas=cabe), ancho)
            for k, linea in enumerate(lineas[:cabe]):
                cantidad.dibujar_linea(hoja, (x, y + k * LINEA_PT), linea, fs)
            if nota:
                [nota_aj], fs_nota = ajustar_lineas(["Nota: " + " ".join(nota.split())], ancho, TEXT_SIZE - 1)
                hoja.insert_text((x, y + min(len(lineas), cabe) * LINEA_PT), nota_aj, fontsize=max(4, fs_nota), fontname=TEXT_FONT)
    data = out.tobytes(garbage=3, deflate=True)
    paginas = out.page_count
    out.close()
    for s in fuentes:
        s.close()
    return data, paginas
