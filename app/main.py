import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path

from fastapi import Depends, FastAPI
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.staticfiles import StaticFiles

from app.db import copias
from app.db.sesion import crear_esquema, motor_por_defecto
from app.routes import ahorros, configuracion, inicio, mes, proyeccion, tarjeta
from app.routes.comun import pagos_al_dia


@asynccontextmanager
async def ciclo_de_vida(app: FastAPI):
    motor = motor_por_defecto()
    try:
        copias.crear(motor, datetime.now())
    except (OSError, sqlite3.Error) as e:
        print(f"No se pudo crear la copia de seguridad: {e}")
    crear_esquema(motor)
    yield


app = FastAPI(title="Cuentas", lifespan=ciclo_de_vida)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
app.mount("/static", StaticFiles(directory=Path(__file__).parent / "static"), name="static")
for pantalla in (inicio, mes, tarjeta, ahorros, proyeccion, configuracion):
    app.include_router(pantalla.router, dependencies=[Depends(pagos_al_dia)])
