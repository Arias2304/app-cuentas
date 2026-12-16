"""Exporta todos los datos a un Excel."""
from datetime import date
from io import BytesIO

from openpyxl import Workbook
from openpyxl.styles import Font
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import ahorros as bd_ahorros
from app.db import modelos as m
from app.db import repositorio as repo
from app.db import salario as bd_salario
from app.domain import tarjeta as dt
from app.domain.dinero import redondear_pesos

PESOS = '"$" #,##0'
FECHA = "dd/mm/yyyy"


def _hoja(wb: Workbook, nombre: str, columnas: list[tuple[str, str | None]], filas: list[list]) -> None:
    """`columnas`: título y formato de cada una."""
    h = wb.create_sheet(nombre)
    h.append([titulo for titulo, _ in columnas])
    for celda in h[1]:
        celda.font = Font(bold=True)
    for n, fila in enumerate(filas, start=2):
        for col, ((_, formato), valor) in enumerate(zip(columnas, fila), start=1):
            celda = h.cell(n, col, valor)
            if isinstance(valor, str):
                celda.data_type = "s"  # un nombre que empiece por "=" no es una fórmula
            elif formato:
                celda.number_format = formato
    for letra in (c.column_letter for c in h[1]):
        h.column_dimensions[letra].width = 20
    h.freeze_panes = "A2"


def exportar(s: Session, hoy: date) -> bytes:
    p = repo.cargar_parametros(s)
    wb = Workbook()
    wb.remove(wb.active)

    categorias = list(s.scalars(select(m.Categoria).order_by(m.Categoria.tipo.desc(), m.Categoria.id)))
    filas = []
    for x in s.scalars(select(m.Mes).order_by(m.Mes.anio, m.Mes.mes)):
        valores = {y.categoria_id: y.valor for y in x.movimientos}
        r = repo.resumen_del_mes(s, x.anio, x.mes, hoy)
        filas.append([f"{x.anio}-{x.mes:02}", x.fecha_pago_salario] + [valores.get(c.id) for c in categorias] + [
            redondear_pesos(v) for v in (r.ahorros, r.tarjeta, r.cuota_manejo, r.total_gastos, r.dinero_libre)])
    _hoja(wb, "Meses", [("Mes", None), ("Fecha de salario", FECHA)] + [(c.nombre, PESOS) for c in categorias] + [
        (t, PESOS) for t in ("Ahorros", "Tarjeta", "Cuota de manejo", "Total gastos", "Dinero libre")], filas)

    _hoja(wb, "Extras del mes", [("Mes", None), ("Tipo", None), ("Nombre", None), ("Valor", PESOS)], [
        [f"{x.anio}-{x.mes:02}", e.tipo, e.nombre, e.valor]
        for x in s.scalars(select(m.Mes).order_by(m.Mes.anio, m.Mes.mes)) for e in x.extras])

    _hoja(wb, "Cambios de salario", [("Desde el pago del", FECHA), ("Ingreso", None), ("Valor", PESOS)],
          [[x.fecha, x.nombre, x.valor] for x in bd_salario.listar(s)])

    compras = list(s.scalars(select(m.CompraTarjeta).order_by(m.CompraTarjeta.fecha_compra, m.CompraTarjeta.id)))
    filas = []
    for c in compras:
        d = repo.compra_a_dominio(c)
        filas.append([
            c.nombre, c.valor_total, c.cuotas, c.fecha_compra, float(dt.tasa_compra(d, p)),
            redondear_pesos(dt.cuota_mensual(d, p)), dt.primer_pago(d, p), dt.ultimo_pago(d, p),
            dt.cuotas_pagadas(d), dt.cuotas_pendientes(d), redondear_pesos(dt.deuda_pendiente(d, p)),
            dt.estado(d).value, c.notas])
    _hoja(wb, "Tarjeta de crédito", [
        ("Compra", None), ("Valor total", PESOS), ("Cuotas", None), ("Fecha de compra", FECHA),
        ("Tasa mensual", "0.00%"), ("Cuota mensual", PESOS), ("Primer pago", FECHA), ("Último pago", FECHA),
        ("Pagadas", None), ("Pendientes", None), ("Deuda", PESOS), ("Estado", None), ("Notas", None)], filas)

    _hoja(wb, "Pagos", [("Fecha", FECHA), ("Compra", None), ("Cuota", None), ("Valor pagado", PESOS)], [
        [x.fecha_pago, c.nombre, x.numero_cuota, x.valor_pagado]
        for c in compras for x in sorted(c.pagos, key=lambda y: y.numero_cuota)])

    ahorros = bd_ahorros.listar(s, hoy)
    _hoja(wb, "Ahorros", [
        ("Objetivo", None), ("Valor objetivo", PESOS), ("Inicio", FECHA), ("Meses", None),
        ("Ahorro mensual", PESOS), ("Termina", FECHA), ("Ahorrado", PESOS), ("Falta", PESOS), ("Avance", "0%")], [
        [a.objetivo, a.valor_objetivo, a.fecha_inicio, a.cantidad_meses, redondear_pesos(a.mensual), a.fin,
         a.ahorrado, a.pendiente, float(a.avance)] for a in ahorros])
    _hoja(wb, "Aportes", [("Fecha", FECHA), ("Objetivo", None), ("Valor", PESOS)],
          [[x.fecha, a.objetivo, x.valor] for a in ahorros for x in reversed(a.aportes)])

    salida = BytesIO()
    wb.save(salida)
    return salida.getvalue()
