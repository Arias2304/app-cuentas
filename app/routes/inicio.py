"""Pantalla de inicio: lo principal y a dónde ir."""
from fastapi import APIRouter, Request
from fastapi.responses import HTMLResponse

from app.db import inicio as bd
from app.routes.comun import Hoy, Sesion, plantillas
from app.utils import formato

router = APIRouter()


@router.get("/", response_class=HTMLResponse)
def ver(request: Request, s: Sesion, hoy: Hoy):
    return plantillas.TemplateResponse(request, "inicio/index.html", {
        "x": bd.cargar(s, hoy), "mes": formato.mes(hoy.year, hoy.month), "seccion": "inicio"})
