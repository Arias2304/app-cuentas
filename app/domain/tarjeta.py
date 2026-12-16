"""Reglas 1 a 13: tarjeta de crédito.

Los valores intermedios son Decimal exactos; se redondea al peso al mostrar o guardar.
"""
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from enum import StrEnum

from app.domain.dinero import redondear_pesos
from app.domain.fechas import fecha_con_dia, sumar_meses

CERO = Decimal(0)
MAX_CUOTAS = 12


class Estado(StrEnum):
    PENDIENTE = "PENDIENTE"
    EN_PROCESO = "EN PROCESO"
    PAGADO = "PAGADO"


class CompraFinalizada(ValueError):
    """Ya se registraron todas las cuotas de la compra."""


@dataclass(frozen=True)
class Parametros:
    tasa_interes_mensual: Decimal = Decimal("0.0212")
    cuota_manejo_mensual: int = 17250
    cupo_total: int = 2000000
    dia_corte: int = 15
    dia_pago: int = 30


@dataclass(frozen=True)
class Pago:
    numero_cuota: int
    fecha_pago: date
    valor_pagado: int


@dataclass(frozen=True)
class Compra:
    nombre: str
    valor_total: int
    cuotas: int
    fecha_compra: date
    sin_interes: bool | None = None  # None: decidir con la regla automática
    pagos: tuple[Pago, ...] = ()

    def __post_init__(self):
        if self.cuotas < 1:
            raise ValueError("La compra debe tener al menos 1 cuota")


# --- Reglas 1 y 2: interés y cuota -------------------------------------------

def sugerir_sin_interes(nombre: str, cuotas: int) -> bool:
    """Valor inicial de `sin_interes` al crear una compra; el usuario puede cambiarlo."""
    n = nombre.lower()
    return cuotas < 2 or "mercadolibre" in n or "mercado libre" in n


def tasa_compra(compra: Compra, p: Parametros) -> Decimal:
    sin_interes = compra.sin_interes
    if sin_interes is None:
        sin_interes = sugerir_sin_interes(compra.nombre, compra.cuotas)
    return CERO if sin_interes or compra.cuotas < 2 else p.tasa_interes_mensual


def cuota_mensual(compra: Compra, p: Parametros) -> Decimal:
    tasa = tasa_compra(compra, p)
    if tasa == 0:
        return Decimal(compra.valor_total) / compra.cuotas
    return compra.valor_total * tasa / (1 - (1 + tasa) ** -compra.cuotas)


def costo_intereses(compra: Compra, p: Parametros) -> Decimal:
    if tasa_compra(compra, p) == 0:
        return CERO
    return cuota_mensual(compra, p) * compra.cuotas - compra.valor_total


# --- Reglas 3 y 4: fechas ----------------------------------------------------

def fecha_cuota(compra: Compra, numero: int, p: Parametros) -> date:
    f = compra.fecha_compra
    salto = (1 if f.day > p.dia_corte else 0) + numero - 1
    return fecha_con_dia(*sumar_meses(f.year, f.month, salto), p.dia_pago)


def primer_pago(compra: Compra, p: Parametros) -> date:
    return fecha_cuota(compra, 1, p)


def ultimo_pago(compra: Compra, p: Parametros) -> date:
    return fecha_cuota(compra, compra.cuotas, p)


def numero_cuota_en(compra: Compra, anio: int, mes: int, p: Parametros) -> int | None:
    """Qué cuota de la compra vence ese mes, o None si no vence ninguna."""
    primero = primer_pago(compra, p)
    n = (anio - primero.year) * 12 + mes - primero.month + 1
    return n if 1 <= n <= compra.cuotas else None


# --- Reglas 5 a 9: avance ----------------------------------------------------

def cuotas_pagadas(compra: Compra) -> int:
    return len(compra.pagos)


def cuotas_pendientes(compra: Compra) -> int:
    return max(0, compra.cuotas - cuotas_pagadas(compra))


def deuda_pendiente(compra: Compra, p: Parametros) -> Decimal:
    return cuotas_pendientes(compra) * cuota_mensual(compra, p)


def deuda_total(compras: Iterable[Compra], p: Parametros) -> Decimal:
    return sum((deuda_pendiente(c, p) for c in compras), CERO)


def saldo_capital(compra: Compra, p: Parametros) -> Decimal:
    tasa, n = tasa_compra(compra, p), cuotas_pendientes(compra)
    if tasa == 0:
        return Decimal(compra.valor_total) * n / compra.cuotas
    return cuota_mensual(compra, p) * (1 - (1 + tasa) ** -n) / tasa


def estado(compra: Compra) -> Estado:
    if cuotas_pendientes(compra) == 0:
        return Estado.PAGADO
    return Estado.EN_PROCESO if cuotas_pagadas(compra) else Estado.PENDIENTE


# --- Regla 10: cupo ----------------------------------------------------------

@dataclass(frozen=True)
class Cupo:
    total: int
    utilizado: Decimal

    @property
    def disponible(self) -> Decimal:
        return self.total - self.utilizado

    @property
    def porcentaje(self) -> Decimal:
        return self.utilizado / self.total if self.total else CERO

    @property
    def alerta(self) -> str | None:
        if self.porcentaje > Decimal("0.9"):
            return "alta"
        return "media" if self.porcentaje > Decimal("0.7") else None


def cupo(compras: Iterable[Compra], p: Parametros) -> Cupo:
    utilizado = sum((Decimal(c.valor_total) * cuotas_pendientes(c) / c.cuotas
                     for c in compras), CERO)
    return Cupo(p.cupo_total, utilizado)


def cupo_en_mes(compras: Iterable[Compra], p: Parametros, anio: int, mes: int, hoy: date) -> Cupo:
    """El cupo de hoy o, si el mes no ha empezado, el que habrá al empezar:
    supone pagadas las cuotas que se cobran entre hoy y ese mes, sin compras nuevas."""
    inicio = date(anio, mes, 1)
    compras = list(compras)
    actual = cupo(compras, p)
    liberado = sum((Decimal(c.valor_total) / c.cuotas for c in compras for n in _numeros_sin_pagar(c)
                    if hoy < fecha_cuota(c, n, p) < inicio), CERO)
    return Cupo(actual.total, actual.utilizado - liberado)


# --- Reglas 5, 11 y 12: pagos ------------------------------------------------

def pago_de_cuota(compra: Compra, numero: int, p: Parametros) -> Pago:
    if not 1 <= numero <= compra.cuotas:
        raise ValueError(f"«{compra.nombre}» no tiene cuota {numero}")
    return Pago(numero, fecha_cuota(compra, numero, p), redondear_pesos(cuota_mensual(compra, p)))


def _numeros_sin_pagar(compra: Compra) -> list[int]:
    pagados = {x.numero_cuota for x in compra.pagos}
    return [n for n in range(1, compra.cuotas + 1) if n not in pagados]


def siguiente_pago(compra: Compra, p: Parametros) -> Pago:
    """Pago propuesto para la siguiente cuota (el usuario puede editar el valor)."""
    libres = _numeros_sin_pagar(compra)
    if not libres:
        raise CompraFinalizada(f"«{compra.nombre}» ya tiene todas sus cuotas pagadas")
    return pago_de_cuota(compra, libres[0], p)


def pagos_vencidos(compra: Compra, p: Parametros, hoy: date, despues_de: date = date.min) -> list[Pago]:
    """Cuotas sin pagar cuya fecha ya llegó; con `despues_de`, solo las posteriores a ese día."""
    return [pago_de_cuota(compra, n, p) for n in _numeros_sin_pagar(compra)
            if despues_de < fecha_cuota(compra, n, p) <= hoy]


# --- Regla 13: resumen mensual -----------------------------------------------

@dataclass(frozen=True)
class ResumenTarjeta:
    total_cuotas: Decimal
    cuota_manejo: int
    total_pagado: int

    @property
    def total_a_pagar(self) -> Decimal:
        return self.total_cuotas + self.cuota_manejo

    @property
    def pendiente(self) -> Decimal:
        return self.total_a_pagar - self.total_pagado


def resumen_tarjeta(anio: int, mes: int, compras: Iterable[Compra], p: Parametros) -> ResumenTarjeta:
    compras = list(compras)
    total = sum((cuota_mensual(c, p) for c in compras
                 if numero_cuota_en(c, anio, mes, p)), CERO)
    pagado = sum(x.valor_pagado for c in compras for x in c.pagos
                 if (x.fecha_pago.year, x.fecha_pago.month) == (anio, mes))
    return ResumenTarjeta(total, p.cuota_manejo_mensual if total > 0 else 0, pagado)


def proximo_cobro(compras: Iterable[Compra], p: Parametros, hoy: date) -> tuple[date, ResumenTarjeta]:
    """El siguiente día de pago después de hoy y lo que se cobra ese día."""
    anio, mes = hoy.year, hoy.month
    if fecha_con_dia(anio, mes, p.dia_pago) <= hoy:
        anio, mes = sumar_meses(anio, mes, 1)
    return fecha_con_dia(anio, mes, p.dia_pago), resumen_tarjeta(anio, mes, compras, p)
