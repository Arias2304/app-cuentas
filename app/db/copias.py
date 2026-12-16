"""Copias de seguridad de la base de datos."""
import re
import sqlite3
from contextlib import closing
from datetime import datetime
from pathlib import Path

from sqlalchemy import Engine

CONSERVAR = 10
PATRON = re.compile(r"cuentas-\d{8}-\d{6}\.db")


def carpeta(motor: Engine) -> Path:
    return Path(motor.url.database).parent / "backups"


def listar(motor: Engine) -> list[Path]:
    """Las copias automáticas, de la más nueva a la más vieja."""
    c = carpeta(motor)
    return sorted((x for x in c.glob("*.db") if PATRON.fullmatch(x.name)), reverse=True) if c.exists() else []


def crear(motor: Engine, ahora: datetime) -> Path | None:
    """Copia la base y borra las copias viejas. No hace nada si la base aún no existe."""
    origen = Path(motor.url.database)
    if not origen.is_file() or origen.stat().st_size == 0:
        return None
    carpeta(motor).mkdir(parents=True, exist_ok=True)
    destino = carpeta(motor) / f"cuentas-{ahora:%Y%m%d-%H%M%S}.db"
    with closing(sqlite3.connect(origen)) as a, closing(sqlite3.connect(destino)) as b:
        a.backup(b)  # copia consistente aunque la app esté escribiendo
    for vieja in listar(motor)[CONSERVAR:]:
        vieja.unlink()
    return destino
