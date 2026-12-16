"""Consultas y cambios del Panel del mes."""
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.db import repositorio as repo
from app.db.salario import cambios_por_categoria
from app.db.tarjeta import marcar_numero
from app.domain import ahorros as da
from app.domain import mes as dm
from app.domain import tarjeta as dt
from app.domain.dinero import redondear_pesos
from app.domain.fechas import fin_de_mes, sumar_meses
from app.domain.salario import valor_vigente


@dataclass(frozen=True)
class FilaMovimiento:
    categoria_id: int
    nombre: str
    valor: int


@dataclass(frozen=True)
class FilaExtra:
    id: int
    nombre: str
    valor: int


@dataclass(frozen=True)
class FilaCuota:
    compra_id: int
    nombre: str
    numero: int
    cuotas: int
    fecha: date
    valor: int | Decimal
    pagada: bool


@dataclass(frozen=True)
class FilaAporte:
    ahorro_id: int
    objetivo: str
    planeado: Decimal
    aportado: int
    tiene_meta: bool


@dataclass(frozen=True)
class Panel:
    existe: bool
    fecha_salario: date | None
    resumen: dm.ResumenMes
    tarjeta: dt.ResumenTarjeta
    cupo: dt.Cupo
    cupo_proyectado: bool  # el mes no ha empezado: supone pagadas las cuotas anteriores
    ingresos: list[FilaMovimiento]
    gastos: list[FilaMovimiento]
    ingresos_extra: list[FilaExtra]
    gastos_extra: list[FilaExtra]
    cuotas: list[FilaCuota]
    aportes: list[FilaAporte]


def _mes(s: Session, anio: int, mes: int) -> m.Mes | None:
    return s.scalar(select(m.Mes).filter_by(anio=anio, mes=mes))


def _aportes_del_mes(ahorro: m.Ahorro, anio: int, mes: int) -> list[m.AporteAhorro]:
    return [x for x in ahorro.aportes if (x.fecha.year, x.fecha.month) == (anio, mes)]


def cargar_panel(s: Session, anio: int, mes: int, hoy: date) -> Panel:
    fila_mes = _mes(s, anio, mes)
    p = repo.cargar_parametros(s)
    cobro = dm.mes_de_cobro(anio, mes, p)
    compras = repo.cargar_compras(s)

    movimientos = {"ingreso": [], "gasto_fijo": []}
    if fila_mes:
        valores = {x.categoria_id: x.valor for x in fila_mes.movimientos}
        for c in s.scalars(select(m.Categoria).order_by(m.Categoria.id)):
            if c.activa or c.id in valores:
                movimientos[c.tipo].append(FilaMovimiento(c.id, c.nombre, valores.get(c.id, 0)))

    cuotas = []
    for c in s.scalars(select(m.CompraTarjeta).order_by(m.CompraTarjeta.id)):
        compra = repo.compra_a_dominio(c)
        n = dt.numero_cuota_en(compra, *cobro, p)
        if n is None:
            continue
        pago = next((x for x in compra.pagos if x.numero_cuota == n), None)
        cuotas.append(FilaCuota(c.id, c.nombre, n, c.cuotas, dt.fecha_cuota(compra, n, p),
                                pago.valor_pagado if pago else dt.cuota_mensual(compra, p),
                                pago is not None))

    aportes = []
    for a in s.scalars(select(m.Ahorro).order_by(m.Ahorro.id)):
        x = da.plan_del_mes(repo.ahorro_a_dominio(a), anio, mes, hoy)
        if x:
            aportes.append(FilaAporte(a.id, a.objetivo, x.planeado, x.aportado, a.valor_objetivo > 0))

    def extras(tipo):
        return [FilaExtra(x.id, x.nombre, x.valor) for x in (fila_mes.extras if fila_mes else [])
                if x.tipo == tipo]

    return Panel(
        existe=fila_mes is not None,
        fecha_salario=fila_mes.fecha_pago_salario if fila_mes else None,
        resumen=repo.resumen_del_mes(s, anio, mes, hoy),
        tarjeta=dt.resumen_tarjeta(*cobro, compras, p),
        cupo=dt.cupo_en_mes(compras, p, anio, mes, hoy),
        cupo_proyectado=date(anio, mes, 1) > hoy,
        ingresos=movimientos["ingreso"], gastos=movimientos["gasto_fijo"],
        ingresos_extra=extras("ingreso"), gastos_extra=extras("gasto"),
        cuotas=cuotas, aportes=aportes)


def crear_mes(s: Session, anio: int, mes: int) -> None:
    """Usa el valor vigente si hay cambios de salario; si no, copia el mes anterior o el valor por defecto."""
    if _mes(s, anio, mes):
        return
    anterior = _mes(s, *sumar_meses(anio, mes, -1))
    previos = {x.categoria_id: x.valor for x in anterior.movimientos} if anterior else {}
    cambios = cambios_por_categoria(s)

    def valor(c):
        vigente = valor_vigente(cambios.get(c.id, []), anio, mes)
        return previos.get(c.id, c.valor_por_defecto) if vigente is None else vigente

    s.add(m.Mes(anio=anio, mes=mes, fecha_pago_salario=dm.fecha_salario(anio, mes), movimientos=[
        m.MovimientoMes(categoria=c, valor=valor(c))
        for c in s.scalars(select(m.Categoria).filter_by(activa=True))]))
    s.commit()


# Los cambios siguientes lanzan LookupError si el mes, la categoría, etc. no existen.

def _exigir(objeto):
    if objeto is None:
        raise LookupError
    return objeto


def guardar_movimiento(s: Session, anio: int, mes: int, categoria_id: int, valor: int) -> None:
    fila = _exigir(_mes(s, anio, mes))
    _exigir(s.get(m.Categoria, categoria_id))
    mov = next((x for x in fila.movimientos if x.categoria_id == categoria_id), None)
    if mov:
        mov.valor = valor
    else:
        fila.movimientos.append(m.MovimientoMes(categoria_id=categoria_id, valor=valor))
    s.commit()


def agregar_extra(s: Session, anio: int, mes: int, tipo: str, nombre: str, valor: int) -> None:
    fila = _exigir(_mes(s, anio, mes))
    fila.extras.append(m.ExtraMes(tipo=tipo, nombre=nombre, valor=valor))
    s.commit()


def _extra(s: Session, anio: int, mes: int, extra_id: int) -> m.ExtraMes:
    x = _exigir(s.get(m.ExtraMes, extra_id))
    if (x.mes.anio, x.mes.mes) != (anio, mes):
        raise LookupError
    return x


def cambiar_extra(s: Session, anio: int, mes: int, extra_id: int, valor: int) -> None:
    x = _extra(s, anio, mes, extra_id)
    x.valor = valor
    s.commit()


def eliminar_extra(s: Session, anio: int, mes: int, extra_id: int) -> None:
    s.delete(_extra(s, anio, mes, extra_id))
    s.commit()


def guardar_fecha_salario(s: Session, anio: int, mes: int, fecha: date | None) -> None:
    _exigir(_mes(s, anio, mes)).fecha_pago_salario = fecha
    s.commit()


def marcar_cuota(s: Session, compra_id: int, anio: int, mes: int, pagada: bool) -> None:
    """Registra o quita el pago de la cuota que se paga con la plata de ese mes."""
    fila = _exigir(s.get(m.CompraTarjeta, compra_id))
    p = repo.cargar_parametros(s)
    numero = _exigir(dt.numero_cuota_en(repo.compra_a_dominio(fila), *dm.mes_de_cobro(anio, mes, p), p))
    marcar_numero(s, compra_id, numero, pagada)


def marcar_aporte(s: Session, ahorro_id: int, anio: int, mes: int, aportado: bool, hoy: date) -> None:
    """Registra el aporte que toca ese mes o quita los que haya."""
    fila = _exigir(s.get(m.Ahorro, ahorro_id))
    x = _exigir(da.plan_del_mes(repo.ahorro_a_dominio(fila), anio, mes, hoy))
    if not aportado:
        poner_aporte(s, ahorro_id, anio, mes, 0, hoy)
    elif not x.aportado:
        poner_aporte(s, ahorro_id, anio, mes, redondear_pesos(x.planeado), hoy)


def poner_aporte(s: Session, ahorro_id: int, anio: int, mes: int, valor: int, hoy: date) -> None:
    """Deja `valor` como total aportado ese mes (0 lo quita)."""
    fila = _exigir(s.get(m.Ahorro, ahorro_id))
    _exigir(da.plan_del_mes(repo.ahorro_a_dominio(fila), anio, mes, hoy))
    hechos = _aportes_del_mes(fila, anio, mes)
    if sum(x.valor for x in hechos) == valor:
        return
    # hoy, sin salirse del mes que se está viendo; si ya había un aporte se respeta su fecha
    fecha = max((x.fecha for x in hechos),
                default=min(max(hoy, date(anio, mes, 1)), fin_de_mes(anio, mes)))
    for x in hechos:
        fila.aportes.remove(x)
    if valor:
        fila.aportes.append(m.AporteAhorro(fecha=fecha, valor=valor))
    s.commit()
