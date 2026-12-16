"""Reglas 14 a 18: ahorros programados."""
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from app.domain.fechas import fin_de_mes, sumar_meses


@dataclass(frozen=True)
class Aporte:
    fecha: date
    valor: int


@dataclass(frozen=True)
class Ahorro:
    objetivo: str
    valor_objetivo: int
    fecha_inicio: date | None = None
    cantidad_meses: int | None = None
    aportes: tuple[Aporte, ...] = ()


def es_idea(a: Ahorro) -> bool:
    return a.fecha_inicio is None or not a.cantidad_meses or a.cantidad_meses < 0


def ahorro_mensual(a: Ahorro) -> Decimal:
    return Decimal(0) if es_idea(a) else Decimal(a.valor_objetivo) / a.cantidad_meses


def fecha_finalizacion(a: Ahorro) -> date | None:
    if es_idea(a):
        return None
    f = a.fecha_inicio
    return fin_de_mes(*sumar_meses(f.year, f.month, a.cantidad_meses - 1))


def activo_en(a: Ahorro, anio: int, mes: int) -> bool:
    return (not es_idea(a) and a.fecha_inicio <= fin_de_mes(anio, mes)
            and fecha_finalizacion(a) >= date(anio, mes, 1))


@dataclass(frozen=True)
class MesPlan:
    anio: int
    mes: int
    planeado: Decimal  # lo que toca aportar, según lo que falta y los meses que quedan
    aportado: int
    cerrado: bool  # el mes ya pasó

    @property
    def valor(self) -> Decimal:
        """Lo que cuenta como gasto del mes: lo aportado o, si aún no se aporta, lo planeado."""
        return Decimal(self.aportado) if self.aportado or self.cerrado else self.planeado


def plan(a: Ahorro, hoy: date) -> list[MesPlan]:
    """Plan mes a mes. Si un mes se aporta menos (o más), los que quedan se reajustan."""
    if es_idea(a):
        return []
    inicio = (a.fecha_inicio.year, a.fecha_inicio.month)
    ahorrado = Decimal(sum(x.valor for x in a.aportes if (x.fecha.year, x.fecha.month) < inicio))
    filas = []
    for i in range(a.cantidad_meses):
        clave = sumar_meses(*inicio, i)
        planeado = max(Decimal(0), a.valor_objetivo - ahorrado) / (a.cantidad_meses - i)
        aportado = sum(x.valor for x in a.aportes if (x.fecha.year, x.fecha.month) == clave)
        fila = MesPlan(*clave, planeado, aportado, clave < (hoy.year, hoy.month))
        filas.append(fila)
        ahorrado += fila.valor
    return filas


def plan_del_mes(a: Ahorro, anio: int, mes: int, hoy: date) -> MesPlan | None:
    return next((x for x in plan(a, hoy) if (x.anio, x.mes) == (anio, mes)), None)


def proximo_mes(a: Ahorro, hoy: date) -> MesPlan | None:
    """El próximo mes en que hay que aportar, o None si ya no queda ninguno."""
    return next((x for x in plan(a, hoy) if not x.cerrado and not x.aportado and x.planeado > 0), None)


def ahorros_del_mes(ahorros: Iterable[Ahorro], anio: int, mes: int, hoy: date) -> Decimal:
    filas = (plan_del_mes(a, anio, mes, hoy) for a in ahorros)
    return sum((x.valor for x in filas if x), Decimal(0))


def dinero_ahorrado(a: Ahorro) -> int:
    return sum(x.valor for x in a.aportes)


def dinero_pendiente(a: Ahorro) -> int:
    return max(0, a.valor_objetivo - dinero_ahorrado(a))


def avance(a: Ahorro) -> Decimal:
    """Entre 0 y 1. Un objetivo en 0 no tiene avance (igual que en el Excel)."""
    if a.valor_objetivo <= 0:
        return Decimal(0)
    return min(Decimal(1), Decimal(dinero_ahorrado(a)) / a.valor_objetivo)
