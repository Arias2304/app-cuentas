from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.db import repositorio as repo
from app.db.salario import cambios_por_categoria
from app.domain import proyeccion as dp
from app.domain import tarjeta as dt


@dataclass(frozen=True)
class Proyeccion:
    meses: list[dp.MesProyectado]
    fin_tarjeta: date | None
    deuda: Decimal
    mas_ajustado: dp.MesProyectado


def cargar(s: Session, hoy: date, cantidad: int = 12) -> Proyeccion:
    conocidos = {(x.anio, x.mes): repo.movimientos_de(x) for x in s.scalars(select(m.Mes))}
    activas = list(s.scalars(select(m.Categoria).filter_by(activa=True)))
    por_defecto = dp.Movimientos(*(sum(c.valor_por_defecto for c in activas if c.tipo == tipo)
                                   for tipo in ("ingreso", "gasto_fijo")),
                                 detalle_ingresos={c.id: c.valor_por_defecto for c in activas if c.tipo == "ingreso"})
    compras, p = repo.cargar_compras(s), repo.cargar_parametros(s)
    meses = dp.proyectar(hoy.year, hoy.month, cantidad, conocidos, por_defecto,
                         repo.cargar_ahorros(s), compras, p, hoy, cambios_por_categoria(s))
    return Proyeccion(meses, dp.fin_de_tarjeta(compras, p), dt.deuda_total(compras, p),
                      min(meses, key=lambda x: x.resumen.dinero_libre))
