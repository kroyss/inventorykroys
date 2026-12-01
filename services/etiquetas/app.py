"""
Servicio de etiquetas del módulo Despachos (uso interno: solo lo llama
inventory_next dentro de la red de Docker; no publica puertos).

  POST /leer        PDFs de Mercado Envíos (ZOOM o TEALCA) -> carrier, venta, guía, remitente, destinatario
  POST /armar       PDFs + productos/nota por venta -> PDF 4xA4 (o 1 por página 10x15, formato="termica") + verificación
  POST /manifiesto  envíos de la jornada -> PDF del manifiesto
  POST /etiqueta-agencia  datos de «Otra agencia» -> PDF de la etiqueta (100 x 150 mm)
  GET  /salud
"""
import base64

import fitz
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

import agencia
from despacho_core import armar_pdf, armar_sales_map, clean_text, leer_etiqueta
from manifiesto import armar_manifiesto
from verificar import verificar

app = FastAPI(title="Etiquetas Despachos")


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def _bytes(b64: str) -> bytes:
    return base64.b64decode(b64)


class LeerIn(BaseModel):
    pdfs: list[str]  # base64
    nombres: list[str] = []  # nombre de cada archivo (Tealca trae la venta solo ahí)


@app.post("/leer")
def leer(body: LeerIn):
    out = []
    for n, b64 in enumerate(body.pdfs):
        try:
            d = leer_etiqueta(_bytes(b64), body.nombres[n] if n < len(body.nombres) else None)
            d["remitente_limpio"] = clean_text(d["remitente"])
            d["destinatario_limpio"] = clean_text(d["destinatario"])
            d["error"] = None
        except Exception as e:  # PDF corrupto / no es PDF
            d = {"error": f"No se pudo abrir el PDF: {e}"}
        out.append(d)
    return {"etiquetas": out}


class Fila(BaseModel):
    venta: str
    producto: str
    cantidad: int
    nota: str = ""


class ArmarIn(BaseModel):
    pdfs: list[str]  # base64, en orden de impresión
    filas: list[Fila]
    ventas: list[str] = []  # venta de cada etiqueta, en el mismo orden (las Tealca no la traen)
    formato: str = "a4"  # "a4" = 4 por hoja A4 · "termica" = 1 por página de 100 x 150 mm


@app.post("/armar")
def armar(body: ArmarIn):
    etiquetas = [_bytes(b) for b in body.pdfs]
    sales_map = armar_sales_map([f.model_dump() for f in body.filas])
    try:
        termica = body.formato == "termica"
        pdf = armar_pdf(etiquetas, sales_map, body.ventas, "termica" if termica else "a4")
    except (KeyError, IndexError) as e:
        raise HTTPException(400, f"Venta sin productos: {e}")
    with fitz.open(stream=pdf, filetype="pdf") as d:
        paginas = d.page_count
    return {
        "pdf": _b64(pdf),
        "paginas": paginas,
        "verificacion": verificar(etiquetas, pdf, 1, 203) if termica else verificar(etiquetas, pdf),
    }


class EnvioManifiesto(BaseModel):
    fecha: str
    remitente: str
    venta: str
    guia: str
    destinatario: str


class ManifiestoIn(BaseModel):
    remitente: str
    fecha_hoy: str
    envios: list[EnvioManifiesto]
    transportista: str = ""


@app.post("/manifiesto")
def manifiesto(body: ManifiestoIn):
    if not body.envios:
        raise HTTPException(400, "Sin envíos")
    pdf = armar_manifiesto([e.model_dump() for e in body.envios], body.remitente, body.fecha_hoy,
                           body.transportista or None)
    return {"pdf": _b64(pdf)}


class AgenciaIn(BaseModel):
    venta: str
    agencia: str
    cobro: str  # "destino" | "origen" | "casillero" | "entrega" (01-12: entrega personal ya pagada)
    datos: str
    remitente: str = ""


@app.post("/etiqueta-agencia")
def etiqueta_agencia(body: AgenciaIn):
    if not body.venta.strip().isdigit() or not body.agencia.strip() or not body.datos.strip():
        raise HTTPException(400, "Faltan la venta, la agencia o los datos de envío")
    if body.cobro not in ("destino", "origen", "casillero", "entrega"):
        raise HTTPException(400, "Cobro inválido")
    pdf = agencia.generar(body.venta, body.agencia, body.cobro, body.datos, body.remitente)
    return {"pdf": _b64(pdf)}


@app.get("/salud")
def salud():
    return {"ok": True, "pymupdf": fitz.VersionBind}
