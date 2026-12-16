"""Proyección de los próximos meses."""
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date

from app.domain.ahorros import Ahorro
from app.domain.fechas import sumar_meses
from app.domain.mes import ResumenMes, resumen_mes
from app.domain.salario import Cambio, valor_vigente
from app.domain.tarjeta import Compra, Parametros, fecha_cuota


@dataclass(frozen=True)
class Movimientos:
    ingresos: int
    gastos_fijos: int
    ingresos_extra: int = 0  # de un solo mes: no se repiten
    gastos_extra: int = 0
    detalle_ingresos: Mapping[int, int] = field(default_factory=dict)  # valor de cada categoría


@dataclass(frozen=True)
class MesProyectado:
    anio: int
    mes: int
    resumen: ResumenMes
    estimado: bool  # el mes no está creado: repite el último conocido

    @property
    def sin_gastos(self) -> bool:
        """Tiene ingresos pero no gastos fijos: su dinero libre sale inflado."""
        return self.resumen.ingresos > 0 and self.resumen.gastos_fijos == 0


def _repetir(x: Movimientos, cambios: Mapping[int, Iterable[Cambio]], anio: int, mes: int) -> Movimientos:
    """El mismo mes sin lo que fue de una sola vez y con los cambios de salario que ya rijan."""
    detalle = dict(x.detalle_ingresos)
    ingresos = x.ingresos
    for categoria, lista in cambios.items():
        valor = valor_vigente(lista, anio, mes)
        if valor is not None:
            ingresos += valor - detalle.get(categoria, 0)
            detalle[categoria] = valor
    return Movimientos(ingresos, x.gastos_fijos, detalle_ingresos=detalle)


def proyectar(anio: int, mes: int, cantidad: int, conocidos: dict[tuple[int, int], Movimientos],
              por_defecto: Movimientos, ahorros: Iterable[Ahorro], compras: Iterable[Compra],
              p: Parametros, hoy: date,
              cambios: Mapping[int, Iterable[Cambio]] | None = None) -> list[MesProyectado]:
    ahorros, compras = list(ahorros), list(compras)
    previos = [clave for clave in conocidos if clave < (anio, mes)]
    ultimo = conocidos[max(previos)] if previos else por_defecto
    filas = []
    for i in range(cantidad):
        clave = sumar_meses(anio, mes, i)
        x = conocidos.get(clave) or _repetir(ultimo, cambios or {}, *clave)
        r = resumen_mes(*clave, [x.ingresos, x.ingresos_extra], [x.gastos_fijos, x.gastos_extra],
                        ahorros, compras, p, hoy)
        ultimo = x
        filas.append(MesProyectado(*clave, r, clave not in conocidos))
    return filas


def fin_de_tarjeta(compras: Iterable[Compra], p: Parametros) -> date | None:
    """Fecha de la última cuota sin pagar, o None si no se debe nada."""
    fechas = []
    for c in compras:
        pagadas = {x.numero_cuota for x in c.pagos}
        fechas += [fecha_cuota(c, n, p) for n in range(1, c.cuotas + 1) if n not in pagadas]
    return max(fechas, default=None)
