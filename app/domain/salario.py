"""Cambios de un ingreso fijo que rigen desde una fecha: aumentos o un trabajo nuevo."""
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date

from app.domain.fechas import sumar_meses


@dataclass(frozen=True)
class Cambio:
    anio: int  # primer mes que se vive con el valor nuevo
    mes: int
    valor: int


def mes_que_paga(fecha: date) -> tuple[int, int]:
    """El salario que llega el 30 de enero es el de las cuentas de febrero."""
    return sumar_meses(fecha.year, fecha.month, 1)


def valor_vigente(cambios: Iterable[Cambio], anio: int, mes: int) -> int | None:
    """Valor del último cambio que ya rige ese mes, o None si ninguno ha empezado."""
    previos = [c for c in cambios if (c.anio, c.mes) <= (anio, mes)]
    return max(previos, key=lambda c: (c.anio, c.mes)).valor if previos else None
