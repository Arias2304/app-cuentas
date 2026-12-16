from datetime import date
from decimal import Decimal

import pytest

from app.domain import ahorros as a
from app.domain.mes import fecha_salario, resumen_mes
from app.domain.tarjeta import Compra, Parametros
from app.utils import formato

CURSO = a.Ahorro("CURSO", 700000, date(2026, 12, 1), 2)


HOY = date(2026, 12, 6)


def aporte(mes, valor, anio=2027):
    return a.Aporte(date(anio, mes, 10), valor)


@pytest.mark.parametrize("mes,esperado", [
    ((2026, 11), 0), ((2026, 12), 350000), ((2027, 1), 350000), ((2027, 2), 0)])
def test_ahorro_por_mes(mes, esperado):
    assert a.ahorros_del_mes([CURSO], *mes, HOY) == esperado


def test_finalizacion_aunque_empiece_a_mitad_de_mes():
    x = a.Ahorro("x", 100, date(2026, 12, 20), 3)
    assert a.fecha_finalizacion(x) == date(2027, 2, 28)
    assert a.activo_en(x, 2026, 12)


def test_ideas_no_afectan():
    for idea in (a.Ahorro("BICICLETA", 3000000), a.Ahorro("x", 10, date(2026, 12, 1)),
                 a.Ahorro("x", 10, None, 3)):
        assert a.es_idea(idea) and a.ahorros_del_mes([idea], 2026, 12, HOY) == 0
        assert a.fecha_finalizacion(idea) is None


def test_avance():
    x = a.Ahorro("x", 1000, aportes=(aporte(1, 200), aporte(2, 300)))
    assert (a.dinero_ahorrado(x), a.dinero_pendiente(x), a.avance(x)) == (500, 500, Decimal("0.5"))
    x = a.Ahorro("x", 1000, aportes=(aporte(1, 1500),))
    assert (a.dinero_pendiente(x), a.avance(x)) == (0, 1)
    assert a.avance(a.Ahorro("FIESTA", 0)) == 0


def test_dinero_libre():
    c = Compra("x", 900, 3, date(2026, 11, 1), sin_interes=True)  # se cobra desde el 30/11
    r = resumen_mes(2026, 12, [1000000, 500000], [40000, 60000], [CURSO], [c], Parametros(), HOY)
    assert r.total_gastos == 100000 + 350000 + 300 + 17250
    assert r.dinero_libre == 1500000 - r.total_gastos


@pytest.mark.parametrize("dia_pago,meses", [(30, [0, 900, 0]), (31, [0, 900, 0]), (5, [900, 0, 0])])
def test_lo_que_se_cobra_el_30_se_paga_con_la_plata_del_mes_siguiente(dia_pago, meses):
    p = Parametros(dia_pago=dia_pago)
    c = Compra("x", 900, 1, date(2026, 12, 1))
    assert [resumen_mes(*m, [], [], [], [c], p, HOY).tarjeta
            for m in ((2026, 12), (2027, 1), (2027, 2))] == meses


def test_sin_tarjeta_no_hay_cuota_de_manejo():
    assert resumen_mes(2026, 12, [100], [], [], [], Parametros(), HOY).dinero_libre == 100


def test_formato():
    assert formato.pesos(1234567) == "$ 1.234.567"
    assert formato.pesos(-500) == "-$ 500"
    assert formato.fecha(date(2026, 12, 27)) == "27/12/2026"
    assert formato.mes(2026, 12) == "diciembre 2026"


@pytest.mark.parametrize("mes,esperada", [
    ((2026, 12), date(2026, 11, 30)), ((2027, 1), date(2026, 12, 30)), ((2027, 3), date(2027, 2, 28))])
def test_fecha_salario(mes, esperada):
    assert fecha_salario(*mes) == esperada


@pytest.mark.parametrize("texto,valor", [("", 0), ("$ 1.234.567", 1234567), ("450000", 450000), ("0", 0)])
def test_leer_pesos(texto, valor):
    assert formato.leer_pesos(texto) == valor


@pytest.mark.parametrize("texto", ["abc", "-5", "1.5", "12,5", "1.00", "9" * 13])
def test_leer_pesos_invalido(texto):
    with pytest.raises(ValueError):
        formato.leer_pesos(texto)


def toca(hoy, *aportes):
    x = a.Ahorro("x", 1200, date(2027, 1, 1), 4, aportes)
    return [int(f.planeado) for f in a.plan(x, hoy)], [int(f.valor) for f in a.plan(x, hoy)]


def test_plan_sin_aportes_aun():
    assert toca(date(2027, 1, 5)) == ([300] * 4, [300] * 4)


def test_aportar_menos_sube_los_meses_siguientes():
    planeado, gasto = toca(date(2027, 1, 20), aporte(1, 150))
    assert planeado == [300, 350, 350, 350]
    assert gasto == [150, 350, 350, 350] and sum(gasto) == 1200


def test_aportar_mas_los_baja():
    assert toca(date(2027, 1, 20), aporte(1, 600))[0] == [300, 200, 200, 200]
    assert toca(date(2027, 1, 20), aporte(1, 1500))[0] == [300, 0, 0, 0]


def test_mes_pasado_sin_aporte_se_reparte():
    assert toca(date(2027, 2, 1)) == ([300, 400, 400, 400], [0, 400, 400, 400])


def test_ultimo_mes_cubre_todo_lo_que_falta():
    assert toca(date(2027, 4, 1), aporte(1, 300), aporte(2, 100), aporte(3, 50))[0][-1] == 750


def test_aporte_anterior_al_inicio_cuenta():
    assert toca(date(2027, 1, 1), aporte(12, 400, 2026))[0] == [200] * 4


def test_proximo_mes():
    x = a.Ahorro("x", 1200, date(2027, 1, 1), 4)
    assert a.proximo_mes(x, date(2026, 11, 1)).mes == 1 and a.proximo_mes(x, date(2027, 3, 9)).mes == 3
    assert a.proximo_mes(x, date(2027, 5, 1)) is None
    x = a.Ahorro("x", 1200, date(2027, 1, 1), 4, (aporte(1, 100),))
    assert a.proximo_mes(x, date(2027, 1, 20)).mes == 2  # enero ya tiene aporte
