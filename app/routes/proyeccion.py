"""Pantalla de proyección anual."""
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse

from app.db import proyeccion as bd
from app.domain.dinero import redondear_pesos
from app.routes.comun import Hoy, Sesion, plantillas
from app.utils import formato

router = APIRouter(prefix="/proyeccion", default_response_class=HTMLResponse)


@router.get("")
def ver(request: Request, s: Sesion, hoy: Hoy):
    p = bd.cargar(s, hoy)

    def serie(campo):
        return [redondear_pesos(getattr(x.resumen, campo)) for x in p.meses]

    return plantillas.TemplateResponse(request, "proyeccion/index.html", {
        "p": p, "seccion": "proyeccion", "nombre_mes": formato.mes,
        "grafica": {
            "meses": [f"{formato.MESES[x.mes - 1][:3]} {x.anio % 100:02}" for x in p.meses],
            "ingresos": serie("ingresos"), "gastos": serie("gastos_fijos"),
            "tarjeta": serie("total_tarjeta"), "ahorros": serie("ahorros"),
            "libre": serie("dinero_libre")}})
