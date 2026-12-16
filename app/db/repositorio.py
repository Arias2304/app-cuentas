"""Traduce las tablas a los objetos puros de domain/."""
from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.domain import ahorros as da
from app.domain import mes as dm
from app.domain import proyeccion as dp
from app.domain import tarjeta as dt


def compra_a_dominio(c: m.CompraTarjeta) -> dt.Compra:
    return dt.Compra(
        nombre=c.nombre, valor_total=c.valor_total, cuotas=c.cuotas,
        fecha_compra=c.fecha_compra, sin_interes=c.sin_interes,
        pagos=tuple(dt.Pago(p.numero_cuota, p.fecha_pago, p.valor_pagado) for p in c.pagos))


def ahorro_a_dominio(a: m.Ahorro) -> da.Ahorro:
    return da.Ahorro(a.objetivo, a.valor_objetivo, a.fecha_inicio, a.cantidad_meses,
                     tuple(da.Aporte(x.fecha, x.valor) for x in a.aportes))


def cargar_parametros(s: Session) -> dt.Parametros:
    c = s.get_one(m.Configuracion, 1)
    return dt.Parametros(c.tasa_interes_mensual, c.cuota_manejo_mensual, c.cupo_total_tarjeta,
                         c.dia_corte_compras, c.dia_pago_tarjeta)


def cargar_compras(s: Session) -> list[dt.Compra]:
    return [compra_a_dominio(c) for c in s.scalars(select(m.CompraTarjeta))]


def cargar_ahorros(s: Session) -> list[da.Ahorro]:
    return [ahorro_a_dominio(a) for a in s.scalars(select(m.Ahorro))]


def movimientos_de(fila: m.Mes) -> dp.Movimientos:
    def fijos(tipo):
        return sum(x.valor for x in fila.movimientos if x.categoria.tipo == tipo)

    def extras(tipo):
        return sum(x.valor for x in fila.extras if x.tipo == tipo)

    return dp.Movimientos(fijos("ingreso"), fijos("gasto_fijo"), extras("ingreso"), extras("gasto"),
                          {x.categoria_id: x.valor for x in fila.movimientos if x.categoria.tipo == "ingreso"})


def resumen_del_mes(s: Session, anio: int, mes: int, hoy: date) -> dm.ResumenMes:
    fila = s.scalar(select(m.Mes).filter_by(anio=anio, mes=mes))
    x = movimientos_de(fila) if fila else dp.Movimientos(0, 0)
    return dm.resumen_mes(anio, mes, [x.ingresos, x.ingresos_extra], [x.gastos_fijos, x.gastos_extra],
                          cargar_ahorros(s), cargar_compras(s), cargar_parametros(s), hoy)
