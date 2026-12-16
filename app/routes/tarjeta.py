"""Pantalla de la tarjeta de crédito."""
from dataclasses import dataclass
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import HTMLResponse

from app.db import repositorio
from app.db import tarjeta as bd
from app.domain import tarjeta as dt
from app.routes.comun import Hoy, Sesion, intentar, ir, plantillas
from app.utils import formato

router = APIRouter(prefix="/tarjeta", default_response_class=HTMLResponse)


@dataclass
class Formulario:
    """Lo que escribió el usuario, sin validar."""
    nombre: str
    valor_total: str
    cuotas: str
    fecha_compra: str
    sin_interes: bool
    interes_manual: bool  # el usuario cambió la casilla: no volver a sugerir
    notas: str


def leer_formulario(
        nombre: Annotated[str, Form()] = "", valor_total: Annotated[str, Form()] = "",
        cuotas: Annotated[str, Form()] = "", fecha_compra: Annotated[str, Form()] = "",
        sin_interes: Annotated[bool, Form()] = False, interes_manual: Annotated[bool, Form()] = False,
        notas: Annotated[str, Form()] = "") -> Formulario:
    f = Formulario(nombre.strip(), valor_total, cuotas.strip(), fecha_compra, sin_interes,
                   interes_manual, notas.strip())
    if not interes_manual and f.cuotas.isdecimal():
        f.sin_interes = dt.sugerir_sin_interes(f.nombre, int(f.cuotas[:4]))
    return f


FormularioCompra = Annotated[Formulario, Depends(leer_formulario)]


def validar(f: Formulario) -> tuple[bd.DatosCompra | None, list[str]]:
    errores, valor, fecha = [], 0, None
    if not f.nombre:
        errores.append("Escribe el nombre de la compra")
    try:
        valor = formato.leer_pesos(f.valor_total)
        if valor == 0:
            errores.append("Escribe el valor de la compra")
    except ValueError as e:
        errores.append(str(e))
    cuotas = int(f.cuotas) if f.cuotas.isdecimal() and len(f.cuotas) <= 4 else 0
    if not 1 <= cuotas <= dt.MAX_CUOTAS:
        errores.append(f"Las cuotas deben ir de 1 a {dt.MAX_CUOTAS}")
    try:
        fecha = date.fromisoformat(f.fecha_compra)
        if not 2000 <= fecha.year <= 2100:
            raise ValueError
    except ValueError:
        errores.append("Escribe una fecha de compra válida")
    if errores:
        return None, errores
    return bd.DatosCompra(f.nombre, valor, cuotas, fecha, f.sin_interes, f.notas), []


def _ver_formulario(request, f: Formulario, compra_id=None, errores=()):
    return plantillas.TemplateResponse(
        request, "tarjeta/formulario.html",
        {"f": f, "compra_id": compra_id, "errores": errores, "seccion": "tarjeta",
         "max_cuotas": dt.MAX_CUOTAS},
        status_code=422 if errores else 200)


def _ver_detalle(request, s, compra_id, hoy, plantilla="tarjeta/_detalle.html", aviso=""):
    return plantillas.TemplateResponse(request, plantilla, {
        "d": intentar(bd.detalle, s, compra_id, hoy), "aviso": aviso, "seccion": "tarjeta"})


@router.get("")
def lista(request: Request, s: Sesion, hoy: Hoy, estado: str = "activas"):
    if estado not in bd.FILTROS:
        estado = "activas"
    return plantillas.TemplateResponse(request, "tarjeta/index.html", {
        "l": bd.listar(s, estado, hoy), "filtros": bd.FILTROS, "filtro": estado, "seccion": "tarjeta"})


@router.get("/nueva")
def nueva(request: Request, hoy: Hoy):
    return _ver_formulario(request, Formulario("", "", "1", hoy.isoformat(), True, False, ""))


@router.post("/nueva")
def crear(request: Request, s: Sesion, f: FormularioCompra):
    datos, errores = validar(f)
    if errores:
        return _ver_formulario(request, f, errores=errores)
    return ir(f"/tarjeta/{bd.crear(s, datos)}")


@router.post("/simular")
def simular(request: Request, s: Sesion, f: FormularioCompra):
    """Vista en vivo de la cuota mientras se llena el formulario."""
    sim = None
    datos, errores = validar(f)
    if not f.nombre and len(errores) == 1:  # el nombre no hace falta para simular
        f.nombre = "Compra"
        datos, _ = validar(f)
    if datos:
        p = repositorio.cargar_parametros(s)
        c = dt.Compra(datos.nombre, datos.valor_total, datos.cuotas, datos.fecha_compra, datos.sin_interes)
        sim = {"cuota": dt.cuota_mensual(c, p), "tasa": dt.tasa_compra(c, p),
               "intereses": dt.costo_intereses(c, p), "total": dt.deuda_pendiente(c, p),
               "primero": dt.primer_pago(c, p), "ultimo": dt.ultimo_pago(c, p)}
    return plantillas.TemplateResponse(request, "tarjeta/_simulacion.html", {"sim": sim, "f": f})


@router.post("/vencidas")
def vencidas(s: Sesion, hoy: Hoy):
    bd.pagar_vencidas(s, hoy)
    return ir("/tarjeta")


@router.get("/{compra_id}")
def ver(request: Request, compra_id: int, s: Sesion, hoy: Hoy):
    return _ver_detalle(request, s, compra_id, hoy, "tarjeta/detalle.html")


@router.get("/{compra_id}/editar")
def editar(request: Request, compra_id: int, s: Sesion):
    d = intentar(bd.datos, s, compra_id)
    manual = d.sin_interes != dt.sugerir_sin_interes(d.nombre, d.cuotas)
    return _ver_formulario(request, Formulario(
        d.nombre, formato.miles(d.valor_total), str(d.cuotas), d.fecha_compra.isoformat(),
        d.sin_interes, manual, d.notas), compra_id)


@router.post("/{compra_id}/editar")
def guardar(request: Request, compra_id: int, s: Sesion, f: FormularioCompra):
    datos, errores = validar(f)
    if not errores:
        try:
            intentar(bd.editar, s, compra_id, datos)
        except ValueError as e:
            errores = [str(e)]
    if errores:
        return _ver_formulario(request, f, compra_id, errores)
    return ir(f"/tarjeta/{compra_id}")


@router.post("/{compra_id}/borrar")
def borrar(compra_id: int, s: Sesion):
    intentar(bd.borrar, s, compra_id)
    return ir("/tarjeta")


@router.post("/{compra_id}/cuota/{numero}")
def cuota(request: Request, compra_id: int, numero: int, s: Sesion, hoy: Hoy,
          marcado: Annotated[bool, Form()] = False):
    intentar(bd.marcar_numero, s, compra_id, numero, marcado)
    return _ver_detalle(request, s, compra_id, hoy)


@router.post("/{compra_id}/cuota/{numero}/valor")
def valor_pagado(request: Request, compra_id: int, numero: int, s: Sesion, hoy: Hoy,
                 valor: Annotated[str, Form()] = ""):
    aviso = ""
    try:
        pesos = formato.leer_pesos(valor)
    except ValueError as e:
        aviso = f"No se guardó: {e}"
    else:
        intentar(bd.cambiar_valor_pagado, s, compra_id, numero, pesos)
    return _ver_detalle(request, s, compra_id, hoy, aviso=aviso)
