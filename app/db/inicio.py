"""Lo más importante de cada pantalla, para la pantalla de inicio."""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy.orm import Session

from app.db import ahorros, panel, proyeccion
from app.db import repositorio as repo
from app.domain import tarjeta as dt


@dataclass(frozen=True)
class Inicio:
    mes_creado: bool
    dinero_libre: Decimal
    cupo: dt.Cupo
    cobro: date
    a_pagar: Decimal
    ahorrado: int
    objetivos: int
    fin_tarjeta: date | None


def cargar(s: Session, hoy: date) -> Inicio:
    p = panel.cargar_panel(s, hoy.year, hoy.month, hoy)
    cobro, resumen = dt.proximo_cobro(repo.cargar_compras(s), repo.cargar_parametros(s), hoy)
    metas = ahorros.listar(s, hoy)
    return Inicio(p.existe, p.resumen.dinero_libre, p.cupo, cobro, resumen.total_a_pagar,
                  sum(a.ahorrado for a in metas), sum(not a.es_idea for a in metas),
                  proyeccion.cargar(s, hoy).fin_tarjeta)
