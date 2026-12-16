import os
from collections.abc import Iterator
from functools import lru_cache
from pathlib import Path

from sqlalchemy import Engine, create_engine, event, inspect, text
from sqlalchemy.orm import Session

from app.db.modelos import Base, Configuracion

# CUENTAS_BD permite probar la app con una copia de la base
RUTA_BD = Path(os.environ.get("CUENTAS_BD") or Path(__file__).resolve().parents[2] / "data" / "cuentas.db")


def crear_motor(url: str) -> Engine:
    motor = create_engine(url)

    @event.listens_for(motor, "connect")
    def _activar_llaves_foraneas(conexion, _):
        conexion.execute("PRAGMA foreign_keys = ON")

    return motor


@lru_cache
def motor_por_defecto() -> Engine:
    RUTA_BD.parent.mkdir(parents=True, exist_ok=True)
    return crear_motor(f"sqlite:///{RUTA_BD.as_posix()}")


def crear_esquema(motor: Engine) -> None:
    """Crea las tablas que falten y la fila de configuración inicial."""
    Base.metadata.create_all(motor)
    # bases creadas antes de que existiera esta columna
    if "pagos_automaticos_hasta" not in {c["name"] for c in inspect(motor).get_columns("configuracion")}:
        with motor.begin() as c:
            c.execute(text("ALTER TABLE configuracion ADD COLUMN pagos_automaticos_hasta DATE"))
    with Session(motor) as s:
        if s.get(Configuracion, 1) is None:
            s.add(Configuracion(id=1))
            s.commit()


def obtener_sesion() -> Iterator[Session]:
    """Dependencia de FastAPI: una sesión por petición."""
    with Session(motor_por_defecto()) as s:
        yield s
