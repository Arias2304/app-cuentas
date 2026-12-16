from dataclasses import replace
from datetime import date

from app.domain import proyeccion as dp
from app.domain import tarjeta as dt
from app.domain.ahorros import Ahorro

P = dt.Parametros()
HOY = date(2026, 12, 6)
TELE = dt.Compra("Tele", 900, 3, date(2026, 12, 1), sin_interes=True)
DEFECTO = dp.Movimientos(50, 5)


def test_proyecta_con_tarjeta_y_ahorros():
    ahorro = Ahorro("CURSO", 700, date(2026, 12, 1), 2)
    filas = dp.proyectar(2026, 12, 12, {(2026, 12): dp.Movimientos(100000, 1000)}, DEFECTO,
                         [ahorro], [TELE], P, HOY)
    assert [(f.anio, f.mes) for f in filas[:2]] == [(2026, 12), (2027, 1)] and len(filas) == 12
    assert filas[-1].mes == 11
    assert [f.resumen.dinero_libre for f in filas[:4]] == [
        99000 - 350, 99000 - 350 - 300 - 17250, 99000 - 300 - 17250, 99000 - 300 - 17250]


def test_meses_sin_crear_repiten_el_ultimo():
    conocidos = {(2026, 10): dp.Movimientos(1, 1), (2026, 11): dp.Movimientos(10, 2),
                 (2027, 1): dp.Movimientos(20, 0)}
    filas = dp.proyectar(2026, 12, 3, conocidos, DEFECTO, [], [], P, HOY)
    assert [(f.resumen.ingresos, f.estimado, f.sin_gastos) for f in filas] == [
        (10, True, False), (20, False, True), (20, True, True)]


def test_sin_meses_usa_valores_por_defecto():
    f, = dp.proyectar(2026, 12, 1, {(2030, 1): dp.Movimientos(9, 9)}, DEFECTO, [], [], P, HOY)
    assert f.resumen.dinero_libre == 45 and f.estimado


def test_fin_de_tarjeta():
    assert dp.fin_de_tarjeta([], P) is None
    assert dp.fin_de_tarjeta([TELE], P) == date(2027, 2, 28)
    sin_ultima = replace(TELE, pagos=(dt.pago_de_cuota(TELE, 3, P),))
    assert dp.fin_de_tarjeta([sin_ultima], P) == date(2027, 1, 30)
    pagada = replace(TELE, pagos=tuple(dt.pago_de_cuota(TELE, n, P) for n in (1, 2, 3)))
    assert dp.fin_de_tarjeta([pagada], P) is None


def test_pantalla(cliente):
    html = cliente.get("/proyeccion").text
    for texto in ("28/02/2027", "$ 1.082.750", "noviembre 2027", "dic 26", "estimado"):
        assert texto in html
    for n in (1, 2, 3):
        cliente.post(f"/tarjeta/1/cuota/{n}", data={"marcado": "true"})
    assert "No debes nada" in cliente.get("/proyeccion").text
