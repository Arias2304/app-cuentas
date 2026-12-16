"""Balance de un mes: ingresos, gastos y dinero libre."""
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from app.domain.ahorros import Ahorro, ahorros_del_mes
from app.domain.fechas import fecha_con_dia, sumar_meses
from app.domain.tarjeta import Compra, Parametros, resumen_tarjeta


DIA_SALARIO = 30


def fecha_salario(anio: int, mes: int) -> date:
    """El salario con el que se vive un mes llega el 30 del mes anterior."""
    return fecha_con_dia(*sumar_meses(anio, mes, -1), DIA_SALARIO)


def mes_de_cobro(anio: int, mes: int, p: Parametros) -> tuple[int, int]:
    """En qué mes cobra el banco la tarjeta que se paga con la plata de este mes.

    El cobro del 30 de diciembre se paga con el salario que llega ese día, que es el de enero.
    Si el cobro fuera antes de que llegue el salario, sería el mismo mes.
    """
    return sumar_meses(anio, mes, -1) if p.dia_pago >= DIA_SALARIO else (anio, mes)


@dataclass(frozen=True)
class ResumenMes:
    ingresos: int
    gastos_fijos: int
    ahorros: Decimal
    tarjeta: Decimal
    cuota_manejo: int

    @property
    def total_tarjeta(self) -> Decimal:
        return self.tarjeta + self.cuota_manejo

    @property
    def total_gastos(self) -> Decimal:
        return self.gastos_fijos + self.ahorros + self.tarjeta + self.cuota_manejo

    @property
    def dinero_libre(self) -> Decimal:
        return self.ingresos - self.total_gastos


def resumen_mes(anio: int, mes: int, ingresos: Iterable[int], gastos_fijos: Iterable[int],
                ahorros: Iterable[Ahorro], compras: Iterable[Compra], p: Parametros,
                hoy: date) -> ResumenMes:
    t = resumen_tarjeta(*mes_de_cobro(anio, mes, p), compras, p)
    return ResumenMes(sum(ingresos), sum(gastos_fijos), ahorros_del_mes(ahorros, anio, mes, hoy),
                      t.total_cuotas, t.cuota_manejo)
