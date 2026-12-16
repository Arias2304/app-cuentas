"""Panel del mes (pantalla principal)."""
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Form, Path, Request
from fastapi.responses import HTMLResponse

from app.db import configuracion
from app.db import panel as bd
from app.domain.fechas import sumar_meses
from app.routes.comun import Hoy, Sesion, intentar, ir, plantillas
from app.utils import formato

router = APIRouter()
Anio = Annotated[int, Path(ge=2000, le=2100)]
NumMes = Annotated[int, Path(ge=1, le=12)]


def _mostrar(request, s, anio, mes, hoy, plantilla="mes/_panel.html", aviso=""):
    return plantillas.TemplateResponse(request, plantilla, {
        "panel": bd.cargar_panel(s, anio, mes, hoy), "aviso": aviso, "seccion": "mes",
        "titulo": formato.mes(anio, mes).capitalize(), "url": f"/mes/{anio}/{mes}",
        "anterior": sumar_meses(anio, mes, -1), "siguiente": sumar_meses(anio, mes, 1),
        "es_actual": (anio, mes) == (hoy.year, hoy.month)})


@router.get("/mes")
def mes_actual(hoy: Hoy):
    return ir(f"/mes/{hoy.year}/{hoy.month}")


@router.get("/mes/{anio}/{mes}", response_class=HTMLResponse)
def ver(request: Request, anio: Anio, mes: NumMes, s: Sesion, hoy: Hoy):
    return _mostrar(request, s, anio, mes, hoy, "mes/index.html")


@router.post("/mes/{anio}/{mes}/crear", response_class=HTMLResponse)
def crear(request: Request, anio: Anio, mes: NumMes, s: Sesion, hoy: Hoy):
    bd.crear_mes(s, anio, mes)
    return _mostrar(request, s, anio, mes, hoy)


@router.post("/mes/{anio}/{mes}/movimiento/{categoria_id}", response_class=HTMLResponse)
def movimiento(request: Request, anio: Anio, mes: NumMes, categoria_id: int, s: Sesion, hoy: Hoy,
               valor: Annotated[str, Form()] = ""):
    aviso = ""
    try:
        pesos = formato.leer_pesos(valor)
    except ValueError as e:
        aviso = f"No se guardó: {e}"
    else:
        intentar(bd.guardar_movimiento, s, anio, mes, categoria_id, pesos)
    # solo se refrescan los totales, para no interrumpir lo que se esté escribiendo
    return _mostrar(request, s, anio, mes, hoy, "mes/_totales.html", aviso)


@router.post("/mes/{anio}/{mes}/extra", response_class=HTMLResponse)
def agregar_extra(request: Request, anio: Anio, mes: NumMes, s: Sesion, hoy: Hoy,
                  tipo: Annotated[Literal["ingreso", "gasto"], Form()],
                  nombre: Annotated[str, Form()] = "", valor: Annotated[str, Form()] = ""):
    """Ingreso o gasto de este mes solamente."""
    try:
        pesos = formato.leer_pesos(valor)
        if not nombre.strip():
            raise ValueError("escribe un nombre")
        if pesos == 0:
            raise ValueError("escribe un valor mayor que 0")
    except ValueError as e:
        # solo se muestra el aviso, para no perder lo escrito en el formulario
        r = _mostrar(request, s, anio, mes, hoy, "mes/_totales.html", f"No se agregó: {e}")
        r.headers.update({"HX-Retarget": "#resumen", "HX-Reswap": "outerHTML"})
        return r
    intentar(bd.agregar_extra, s, anio, mes, tipo, nombre.strip(), pesos)
    return _mostrar(request, s, anio, mes, hoy)


@router.post("/mes/{anio}/{mes}/extra/{extra_id}", response_class=HTMLResponse)
def cambiar_extra(request: Request, anio: Anio, mes: NumMes, extra_id: int, s: Sesion, hoy: Hoy,
                  valor: Annotated[str, Form()] = ""):
    aviso = ""
    try:
        pesos = formato.leer_pesos(valor)
    except ValueError as e:
        aviso = f"No se guardó: {e}"
    else:
        intentar(bd.cambiar_extra, s, anio, mes, extra_id, pesos)
    return _mostrar(request, s, anio, mes, hoy, "mes/_totales.html", aviso)


@router.post("/mes/{anio}/{mes}/extra/{extra_id}/eliminar", response_class=HTMLResponse)
def eliminar_extra(request: Request, anio: Anio, mes: NumMes, extra_id: int, s: Sesion, hoy: Hoy):
    intentar(bd.eliminar_extra, s, anio, mes, extra_id)
    return _mostrar(request, s, anio, mes, hoy)


@router.post("/mes/{anio}/{mes}/categoria/{categoria_id}/eliminar", response_class=HTMLResponse)
def eliminar_categoria(request: Request, anio: Anio, mes: NumMes, categoria_id: int, s: Sesion, hoy: Hoy):
    intentar(configuracion.eliminar_categoria, s, categoria_id, anio, mes)
    return _mostrar(request, s, anio, mes, hoy)


@router.post("/mes/{anio}/{mes}/salario", response_class=HTMLResponse)
def salario(request: Request, anio: Anio, mes: NumMes, s: Sesion, hoy: Hoy,
            fecha: Annotated[str, Form()] = ""):
    aviso = ""
    try:
        nueva = date.fromisoformat(fecha) if fecha else None
    except ValueError:
        aviso = "No se guardó: la fecha no es válida"
    else:
        intentar(bd.guardar_fecha_salario, s, anio, mes, nueva)
    return _mostrar(request, s, anio, mes, hoy, "mes/_totales.html", aviso)


@router.post("/mes/{anio}/{mes}/cuota/{compra_id}", response_class=HTMLResponse)
def cuota(request: Request, anio: Anio, mes: NumMes, compra_id: int, s: Sesion, hoy: Hoy,
          marcado: Annotated[bool, Form()] = False):
    intentar(bd.marcar_cuota, s, compra_id, anio, mes, marcado)
    return _mostrar(request, s, anio, mes, hoy)


@router.post("/mes/{anio}/{mes}/aporte/{ahorro_id}", response_class=HTMLResponse)
def aporte(request: Request, anio: Anio, mes: NumMes, ahorro_id: int, s: Sesion, hoy: Hoy,
           marcado: Annotated[bool, Form()] = False):
    intentar(bd.marcar_aporte, s, ahorro_id, anio, mes, marcado, hoy)
    return _mostrar(request, s, anio, mes, hoy)


@router.post("/mes/{anio}/{mes}/aporte/{ahorro_id}/valor", response_class=HTMLResponse)
def valor_aporte(request: Request, anio: Anio, mes: NumMes, ahorro_id: int, s: Sesion, hoy: Hoy,
                 valor: Annotated[str, Form()] = ""):
    aviso = ""
    try:
        pesos = formato.leer_pesos(valor)
    except ValueError as e:
        aviso = f"No se guardó: {e}"
    else:
        intentar(bd.poner_aporte, s, ahorro_id, anio, mes, pesos, hoy)
    return _mostrar(request, s, anio, mes, hoy, aviso=aviso)
