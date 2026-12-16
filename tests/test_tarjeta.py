from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from app.domain import tarjeta as t
from app.domain.dinero import redondear_pesos

P = t.Parametros()


def compra(nombre="Monitor", valor=800000, cuotas=3, fecha=date(2026, 11, 16), **kw):
    return t.Compra(nombre, valor, cuotas, fecha, **kw)


def pagar(c, n):
    for _ in range(n):
        c = replace(c, pagos=c.pagos + (t.siguiente_pago(c, P),))
    return c


def test_cuota_con_interes_segun_pmt():
    assert round(t.cuota_mensual(compra(), P), 2) == Decimal("278052.39")  # valor del Excel


def test_mercadolibre_sin_interes():
    c = compra("Teclado mercadolibre", 180000, 9)
    assert t.tasa_compra(c, P) == 0
    assert t.cuota_mensual(c, P) == Decimal(180000) / 9


@pytest.mark.parametrize("nombre,cuotas,esperado", [
    ("Lámpara MERCADO LIBRE", 2, True), ("MercadoLibre", 2, True),
    ("Monitor", 1, True), ("Monitor", 2, False)])
def test_sugerir_sin_interes(nombre, cuotas, esperado):
    assert t.sugerir_sin_interes(nombre, cuotas) is esperado


def test_el_usuario_manda_sobre_la_sugerencia():
    assert t.tasa_compra(compra(sin_interes=True), P) == 0
    assert t.tasa_compra(compra("mercadolibre", sin_interes=False), P) == P.tasa_interes_mensual
    assert t.tasa_compra(compra(cuotas=1, sin_interes=False), P) == 0


@pytest.mark.parametrize("compra_el,primero", [
    (date(2026, 11, 15), date(2026, 11, 30)),
    (date(2026, 11, 16), date(2026, 12, 30)),
    (date(2026, 12, 16), date(2027, 1, 30)),
    (date(2027, 1, 16), date(2027, 2, 28)),
    (date(2028, 2, 1), date(2028, 2, 29))])
def test_primer_pago(compra_el, primero):
    assert t.primer_pago(compra(fecha=compra_el), P) == primero


def test_dia_de_corte_configurable():
    assert t.primer_pago(compra(fecha=date(2026, 11, 16)), t.Parametros(dia_corte=20)) == date(2026, 11, 30)


def test_ultimo_pago_en_febrero_y_despues():
    assert t.ultimo_pago(compra(), P) == date(2027, 2, 28)
    assert t.ultimo_pago(compra(cuotas=4), P) == date(2027, 3, 30)  # no se queda en 28


def test_avance_y_estado():
    c = compra()
    assert (t.estado(c), t.cuotas_pendientes(c)) == (t.Estado.PENDIENTE, 3)
    assert redondear_pesos(t.saldo_capital(c, P)) == 800000
    c = pagar(c, 1)
    assert (t.estado(c), t.cuotas_pendientes(c)) == (t.Estado.EN_PROCESO, 2)
    assert t.deuda_pendiente(c, P) == 2 * t.cuota_mensual(c, P)
    # capital tras una cuota = capital + interés del mes - cuota
    assert abs(t.saldo_capital(c, P) - (800000 * Decimal("1.0212") - t.cuota_mensual(c, P))) < Decimal("0.01")
    c = pagar(c, 2)
    assert (t.estado(c), t.deuda_pendiente(c, P), t.saldo_capital(c, P)) == (t.Estado.PAGADO, 0, 0)


def test_saldo_capital_sin_interes():
    assert t.saldo_capital(pagar(compra(valor=900, sin_interes=True), 1), P) == 600


def test_siguiente_pago_y_tope():
    c = pagar(compra(), 1)
    assert t.siguiente_pago(c, P) == t.Pago(2, date(2027, 1, 30), 278052)
    with pytest.raises(t.CompraFinalizada):
        t.siguiente_pago(pagar(c, 2), P)


def test_pagos_vencidos():
    c = compra("Teclado mercadolibre", 180000, 9, date(2026, 7, 1))
    assert len(t.pagos_vencidos(c, P, date(2026, 12, 6))) == 5
    assert [x.numero_cuota for x in t.pagos_vencidos(pagar(c, 4), P, date(2026, 12, 6))] == [5]
    assert len(t.pagos_vencidos(c, P, date(2026, 12, 30))) == 6  # el mismo día cuenta


@pytest.mark.parametrize("cupo_total,alerta", [(1000, None), (700, "media"), (500, "alta")])
def test_cupo(cupo_total, alerta):
    c = t.cupo([pagar(compra(valor=750, sin_interes=True), 1)], t.Parametros(cupo_total=cupo_total))
    assert (c.utilizado, c.disponible, c.alerta) == (500, cupo_total - 500, alerta)


def test_resumen_mensual():
    c = pagar(compra(valor=900, sin_interes=True), 1)
    r = t.resumen_tarjeta(2026, 12, [c], P)
    assert (r.total_cuotas, r.cuota_manejo, r.total_a_pagar, r.total_pagado, r.pendiente) == (
        300, 17250, 17550, 300, 17250)
    assert t.resumen_tarjeta(2027, 2, [c], P).total_cuotas == 300
    for fuera in ((2026, 11), (2027, 3)):
        assert t.resumen_tarjeta(*fuera, [c], P).total_a_pagar == 0


def test_cuotas_invalidas():
    with pytest.raises(ValueError):
        compra(cuotas=0)
