"""Aumentos y cambios de salario: un valor nuevo que rige desde un mes en adelante."""
from dataclasses import dataclass
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.domain import salario as ds
from app.domain.mes import fecha_salario


@dataclass(frozen=True)
class FilaCambio:
    id: int
    nombre: str
    fecha: date
    anio: int
    mes: int
    valor: int


def ingresos(s: Session) -> list[m.Categoria]:
    return list(s.scalars(select(m.Categoria).filter_by(tipo="ingreso", activa=True).order_by(m.Categoria.id)))


def listar(s: Session) -> list[FilaCambio]:
    filas = s.scalars(select(m.CambioValor).order_by(m.CambioValor.anio, m.CambioValor.mes, m.CambioValor.id))
    return [FilaCambio(x.id, x.categoria.nombre, fecha_salario(x.anio, x.mes), x.anio, x.mes, x.valor)
            for x in filas]


def cambios_por_categoria(s: Session) -> dict[int, list[ds.Cambio]]:
    cambios: dict[int, list[ds.Cambio]] = {}
    for x in s.scalars(select(m.CambioValor)):
        if x.categoria.activa:
            cambios.setdefault(x.categoria_id, []).append(ds.Cambio(x.anio, x.mes, x.valor))
    return cambios


def _meses_que_rige(s: Session, cambio: m.CambioValor) -> list[m.Mes]:
    """Los meses ya creados desde ese cambio hasta el siguiente."""
    desde = (cambio.anio, cambio.mes)
    siguiente = min(((x.anio, x.mes) for x in s.scalars(
        select(m.CambioValor).filter_by(categoria_id=cambio.categoria_id)) if (x.anio, x.mes) > desde),
        default=(9999, 1))
    return [x for x in s.scalars(select(m.Mes)) if desde <= (x.anio, x.mes) < siguiente]


def _movimiento(fila: m.Mes, categoria_id: int) -> m.MovimientoMes | None:
    return next((x for x in fila.movimientos if x.categoria_id == categoria_id), None)


def registrar(s: Session, categoria_id: int, fecha: date, valor: int) -> None:
    """Pone el valor nuevo en los meses ya creados y lo deja listo para los que falten.
    Si ya había un cambio para ese mes, lo reemplaza."""
    c = s.get(m.Categoria, categoria_id)
    if c is None or c.tipo != "ingreso" or not c.activa:
        raise LookupError
    anio, mes = ds.mes_que_paga(fecha)
    cambio = s.scalar(select(m.CambioValor).filter_by(categoria_id=categoria_id, anio=anio, mes=mes))
    if cambio is None:
        cambio = m.CambioValor(categoria_id=categoria_id, anio=anio, mes=mes)
        s.add(cambio)
    cambio.valor = valor
    s.flush()
    for fila in _meses_que_rige(s, cambio):
        mov = _movimiento(fila, categoria_id)
        if mov:
            mov.valor = valor
        else:
            fila.movimientos.append(m.MovimientoMes(categoria_id=categoria_id, valor=valor))
    s.commit()


def _valor_antes(s: Session, cambio: m.CambioValor, c: m.Categoria) -> int:
    """Con qué se quedan los meses si se quita el cambio: lo que había justo antes."""
    desde = (cambio.anio, cambio.mes)
    anteriores = [x for x in cambios_por_categoria(s).get(c.id, []) if (x.anio, x.mes) < desde]
    vigente = ds.valor_vigente(anteriores, *desde)
    if vigente is not None:
        return vigente
    meses = [x for x in s.scalars(select(m.Mes)) if (x.anio, x.mes) < desde]
    if not meses:
        return c.valor_por_defecto
    mov = _movimiento(max(meses, key=lambda x: (x.anio, x.mes)), c.id)
    return mov.valor if mov else 0


def eliminar(s: Session, cambio_id: int) -> None:
    """Devuelve los meses al valor anterior, salvo los que se hayan corregido a mano."""
    cambio = s.get(m.CambioValor, cambio_id)
    if cambio is None:
        raise LookupError
    antes = _valor_antes(s, cambio, cambio.categoria)
    for fila in _meses_que_rige(s, cambio):
        mov = _movimiento(fila, cambio.categoria_id)
        if mov and mov.valor == cambio.valor:
            mov.valor = antes
    s.delete(cambio)
    s.commit()
