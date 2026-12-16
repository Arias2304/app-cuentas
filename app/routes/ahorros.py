"""Pantalla de ahorros programados."""
from dataclasses import dataclass
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, Form, Request
from fastapi.responses import HTMLResponse

from app.db import ahorros as bd
from app.routes.comun import Hoy, Sesion, intentar, ir, plantillas
from app.utils import formato

router = APIRouter(prefix="/ahorros", default_response_class=HTMLResponse)
MAX_MESES = 120


@dataclass
class Formulario:
    """Lo que escribió el usuario, sin validar."""
    objetivo: str
    valor_objetivo: str
    fecha_inicio: str
    cantidad_meses: str


def leer_formulario(objetivo: Annotated[str, Form()] = "", valor_objetivo: Annotated[str, Form()] = "",
                    fecha_inicio: Annotated[str, Form()] = "",
                    cantidad_meses: Annotated[str, Form()] = "") -> Formulario:
    return Formulario(objetivo.strip(), valor_objetivo, fecha_inicio, cantidad_meses.strip())


FormularioAhorro = Annotated[Formulario, Depends(leer_formulario)]


def _fecha(texto: str) -> date:
    fecha = date.fromisoformat(texto)
    if not 2000 <= fecha.year <= 2100:
        raise ValueError
    return fecha


def validar(f: Formulario) -> tuple[bd.DatosAhorro | None, list[str]]:
    """La fecha y los meses pueden ir vacíos: entonces es una idea."""
    errores, valor, inicio, meses = [], 0, None, None
    if not f.objetivo:
        errores.append("Escribe el objetivo")
    try:
        valor = formato.leer_pesos(f.valor_objetivo)
    except ValueError as e:
        errores.append(str(e))
    if f.fecha_inicio:
        try:
            inicio = _fecha(f.fecha_inicio)
        except ValueError:
            errores.append("La fecha de inicio no es válida")
    if f.cantidad_meses:
        n = f.cantidad_meses
        meses = int(n) if n.isdecimal() and len(n) <= 4 else 0
        if not 1 <= meses <= MAX_MESES:
            errores.append(f"Los meses deben ir de 1 a {MAX_MESES}")
    if errores:
        return None, errores
    return bd.DatosAhorro(f.objetivo, valor, inicio, meses), []


def _ver_formulario(request, f: Formulario, ahorro_id=None, errores=()):
    return plantillas.TemplateResponse(
        request, "ahorros/formulario.html",
        {"f": f, "ahorro_id": ahorro_id, "errores": errores, "seccion": "ahorros", "max_meses": MAX_MESES},
        status_code=422 if errores else 200)


def _ver_detalle(request, s, ahorro_id, hoy, errores=(), fecha=None, valor=""):
    return plantillas.TemplateResponse(
        request, "ahorros/detalle.html",
        {"a": intentar(bd.detalle, s, ahorro_id, hoy), "nombre_mes": formato.mes, "errores": errores, "seccion": "ahorros",
         "fecha": hoy.isoformat() if fecha is None else fecha, "valor": valor},
        status_code=422 if errores else 200)


@router.get("")
def lista(request: Request, s: Sesion, hoy: Hoy):
    filas = bd.listar(s, hoy)
    return plantillas.TemplateResponse(request, "ahorros/index.html", {
        "programados": [a for a in filas if not a.es_idea], "ideas": [a for a in filas if a.es_idea],
        "seccion": "ahorros", "nombre_mes": formato.mes})


@router.get("/nuevo")
def nuevo(request: Request):
    return _ver_formulario(request, Formulario("", "", "", ""))


@router.post("/nuevo")
def crear(request: Request, s: Sesion, f: FormularioAhorro):
    datos, errores = validar(f)
    if errores:
        return _ver_formulario(request, f, errores=errores)
    return ir(f"/ahorros/{bd.crear(s, datos)}")


@router.get("/{ahorro_id}")
def ver(request: Request, ahorro_id: int, s: Sesion, hoy: Hoy):
    return _ver_detalle(request, s, ahorro_id, hoy)


@router.get("/{ahorro_id}/editar")
def editar(request: Request, ahorro_id: int, s: Sesion, hoy: Hoy):
    a = intentar(bd.detalle, s, ahorro_id, hoy)
    return _ver_formulario(request, Formulario(
        a.objetivo, formato.miles(a.valor_objetivo), a.fecha_inicio.isoformat() if a.fecha_inicio else "",
        str(a.cantidad_meses or "")), ahorro_id)


@router.post("/{ahorro_id}/editar")
def guardar(request: Request, ahorro_id: int, s: Sesion, f: FormularioAhorro):
    datos, errores = validar(f)
    if errores:
        return _ver_formulario(request, f, ahorro_id, errores)
    intentar(bd.editar, s, ahorro_id, datos)
    return ir(f"/ahorros/{ahorro_id}")


@router.post("/{ahorro_id}/borrar")
def borrar(ahorro_id: int, s: Sesion):
    intentar(bd.borrar, s, ahorro_id)
    return ir("/ahorros")


@router.post("/{ahorro_id}/aportes")
def aportar(request: Request, ahorro_id: int, s: Sesion, hoy: Hoy,
            fecha: Annotated[str, Form()] = "", valor: Annotated[str, Form()] = ""):
    errores, dia, pesos = [], None, 0
    try:
        pesos = formato.leer_pesos(valor)
        if pesos == 0:
            errores.append("Escribe el valor del aporte")
    except ValueError as e:
        errores.append(str(e))
    try:
        dia = _fecha(fecha)
    except ValueError:
        errores.append("Escribe una fecha válida")
    if errores:
        return _ver_detalle(request, s, ahorro_id, hoy, errores, fecha, valor)
    intentar(bd.aportar, s, ahorro_id, dia, pesos)
    return ir(f"/ahorros/{ahorro_id}")


@router.post("/{ahorro_id}/aportes/{aporte_id}/quitar")
def quitar(ahorro_id: int, aporte_id: int, s: Sesion):
    intentar(bd.quitar_aporte, s, ahorro_id, aporte_id)
    return ir(f"/ahorros/{ahorro_id}")


@router.post("/{ahorro_id}/aportes/{aporte_id}")
def cambiar(request: Request, ahorro_id: int, aporte_id: int, s: Sesion, hoy: Hoy,
            valor: Annotated[str, Form()] = ""):
    try:
        pesos = formato.leer_pesos(valor)
        if pesos == 0:
            raise ValueError("El aporte debe ser mayor que 0; para borrarlo usa Quitar")
    except ValueError as e:
        return _ver_detalle(request, s, ahorro_id, hoy, [str(e)])
    intentar(bd.cambiar_aporte, s, ahorro_id, aporte_id, pesos)
    return ir(f"/ahorros/{ahorro_id}")
