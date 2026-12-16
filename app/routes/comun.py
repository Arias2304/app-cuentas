from datetime import date
from pathlib import Path
from typing import Annotated

from fastapi import Depends, HTTPException
from fastapi.responses import RedirectResponse
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session

from app.db.sesion import obtener_sesion
from app.db.tarjeta import pagar_automatico
from app.utils import formato

plantillas = Jinja2Templates(directory=Path(__file__).parent.parent / "templates")
plantillas.env.filters.update(pesos=formato.pesos, miles=formato.miles, fecha=formato.fecha,
                             porcentaje=formato.porcentaje)


def hoy() -> date:
    return date.today()


Sesion = Annotated[Session, Depends(obtener_sesion)]
Hoy = Annotated[date, Depends(hoy)]


def intentar(accion, *args):
    """Ejecuta un cambio y responde 404 si lo que se busca no existe."""
    try:
        return accion(*args)
    except LookupError:
        raise HTTPException(404, "No se encontró lo que buscas") from None


def ir(url: str) -> RedirectResponse:
    return RedirectResponse(url, status_code=303)


def pagos_al_dia(s: Sesion, hoy: Hoy) -> None:
    """Dependencia de todas las pantallas: registra los pagos de la tarjeta que ya llegaron."""
    pagar_automatico(s, hoy)
