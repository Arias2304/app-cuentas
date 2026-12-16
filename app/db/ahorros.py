"""Consultas y cambios de los ahorros programados.

Los cambios lanzan LookupError si el ahorro o el aporte no existen.
"""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.db import repositorio as repo
from app.domain import ahorros as da


@dataclass(frozen=True)
class FilaAporte:
    id: int
    fecha: date
    valor: int


@dataclass(frozen=True)
class FilaAhorro:
    id: int
    objetivo: str
    valor_objetivo: int
    fecha_inicio: date | None
    cantidad_meses: int | None
    es_idea: bool
    mensual: Decimal
    fin: date | None
    ahorrado: int
    pendiente: int
    avance: Decimal
    aportes: list[FilaAporte]
    proximo: da.MesPlan | None
    plan: list[da.MesPlan]
    plazo_vencido: bool


@dataclass(frozen=True)
class DatosAhorro:
    objetivo: str
    valor_objetivo: int
    fecha_inicio: date | None
    cantidad_meses: int | None


def _ahorro(s: Session, ahorro_id: int) -> m.Ahorro:
    fila = s.get(m.Ahorro, ahorro_id)
    if fila is None:
        raise LookupError
    return fila


def _fila(a: m.Ahorro, hoy: date) -> FilaAhorro:
    x = repo.ahorro_a_dominio(a)
    fin = da.fecha_finalizacion(x)
    aportes = sorted(a.aportes, key=lambda y: (y.fecha, y.id), reverse=True)
    return FilaAhorro(
        a.id, a.objetivo, a.valor_objetivo, a.fecha_inicio, a.cantidad_meses, da.es_idea(x),
        da.ahorro_mensual(x), fin, da.dinero_ahorrado(x),
        da.dinero_pendiente(x), da.avance(x), [FilaAporte(y.id, y.fecha, y.valor) for y in aportes],
        da.proximo_mes(x, hoy), da.plan(x, hoy), fin is not None and fin < hoy and da.dinero_pendiente(x) > 0)


def listar(s: Session, hoy: date) -> list[FilaAhorro]:
    return [_fila(a, hoy) for a in s.scalars(select(m.Ahorro).order_by(m.Ahorro.id))]


def detalle(s: Session, ahorro_id: int, hoy: date) -> FilaAhorro:
    return _fila(_ahorro(s, ahorro_id), hoy)


def crear(s: Session, d: DatosAhorro) -> int:
    a = m.Ahorro(**vars(d))
    s.add(a)
    s.commit()
    return a.id


def editar(s: Session, ahorro_id: int, d: DatosAhorro) -> None:
    a = _ahorro(s, ahorro_id)
    for campo, valor in vars(d).items():
        setattr(a, campo, valor)
    s.commit()


def borrar(s: Session, ahorro_id: int) -> None:
    s.delete(_ahorro(s, ahorro_id))
    s.commit()


def aportar(s: Session, ahorro_id: int, fecha: date, valor: int) -> None:
    a = _ahorro(s, ahorro_id)
    a.aportes.append(m.AporteAhorro(fecha=fecha, valor=valor))
    s.commit()


def cambiar_aporte(s: Session, ahorro_id: int, aporte_id: int, valor: int) -> None:
    aporte = s.get(m.AporteAhorro, aporte_id)
    if aporte is None or aporte.ahorro_id != ahorro_id:
        raise LookupError
    aporte.valor = valor
    s.commit()


def quitar_aporte(s: Session, ahorro_id: int, aporte_id: int) -> None:
    a = _ahorro(s, ahorro_id)
    aporte = next((x for x in a.aportes if x.id == aporte_id), None)
    if aporte is None:
        raise LookupError
    a.aportes.remove(aporte)
    s.commit()
