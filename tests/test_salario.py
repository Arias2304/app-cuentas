from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.domain import proyeccion as dp
from app.domain import salario as ds
from app.domain import tarjeta as dt

P = dt.Parametros()


def registrar(cliente, fecha, valor, categoria=1):
    return cliente.post("/configuracion/salario", data={"categoria_id": categoria, "fecha": fecha, "valor": valor})


def salarios(motor):
    with Session(motor) as s:
        return {(x.mes.anio, x.mes.mes): x.valor
                for x in s.scalars(select(m.MovimientoMes).filter_by(categoria_id=1))}


def test_pago_de_enero_rige_en_febrero():
    assert ds.mes_que_paga(date(2027, 1, 30)) == (2027, 2)
    assert ds.mes_que_paga(date(2026, 12, 30)) == (2027, 1)


def test_valor_vigente():
    cambios = [ds.Cambio(2028, 1, 300), ds.Cambio(2027, 2, 200)]
    assert [ds.valor_vigente(cambios, *x) for x in ((2027, 1), (2027, 2), (2027, 12), (2028, 1))] == [
        None, 200, 200, 300]


def test_proyeccion_con_cambio():
    conocidos = {(2026, 12): dp.Movimientos(150, 10, 7, detalle_ingresos={1: 100, 2: 50})}
    filas = dp.proyectar(2026, 12, 5, conocidos, dp.Movimientos(0, 0), [], [], P, date(2026, 12, 6),
                         {1: [ds.Cambio(2027, 2, 120), ds.Cambio(2027, 4, 130)]})
    assert [f.resumen.ingresos for f in filas] == [157, 150, 170, 170, 180]


def test_aumento_cambia_solo_desde_ese_mes(cliente, motor):
    for mes in (1, 2, 3):
        cliente.post(f"/mes/2027/{mes}/crear")
    r = registrar(cliente, "2027-01-30", "2.500.000")
    assert "Cambio de salario guardado" in r.text and "cuentas de febrero 2027" in r.text
    cliente.post("/mes/2027/4/crear")
    assert salarios(motor) == {(2026, 12): 2000000, (2027, 1): 2000000, (2027, 2): 2500000,
                               (2027, 3): 2500000, (2027, 4): 2500000}
    # un cambio anterior no pisa el siguiente, y un mes sin crear también lo respeta
    registrar(cliente, "2026-12-30", "2.200.000")
    assert salarios(motor)[2027, 1] == 2200000 and salarios(motor)[2027, 2] == 2500000


def test_corregir_y_eliminar_cambio(cliente, motor):
    for mes in (1, 2, 3):
        cliente.post(f"/mes/2027/{mes}/crear")
    registrar(cliente, "2027-01-30", "2.500.000")
    registrar(cliente, "2027-01-30", "2.600.000")  # mismo pago: se reemplaza
    cliente.post("/mes/2027/3/movimiento/1", data={"valor": "9"})
    assert "eliminado" in cliente.post("/configuracion/salario/1/eliminar").text
    assert salarios(motor) == {(2026, 12): 2000000, (2027, 1): 2000000, (2027, 2): 2000000, (2027, 3): 9}
    assert cliente.post("/configuracion/salario/1/eliminar").status_code == 404


def test_rellena_meses_que_no_tenian_ese_ingreso(cliente, motor):
    cliente.post("/configuracion/categorias", data={"nombre": "Salario", "valor": "5", "tipo": "ingreso"})
    registrar(cliente, "2026-11-30", "700", categoria=3)
    assert "$ 2.000.700" in cliente.get("/mes/2026/12").text
    cliente.post("/configuracion/salario/1/eliminar")
    assert "$ 2.000.700" not in cliente.get("/mes/2026/12").text


@pytest.mark.parametrize("fecha,valor", [("", "1"), ("x", "1"), ("2027-01-30", ""), ("2027-01-30", "1,5"),
                                         ("9999-12-30", "1")])
def test_cambio_invalido(cliente, motor, fecha, valor):
    assert registrar(cliente, fecha, valor).status_code == 422
    assert salarios(motor) == {(2026, 12): 2000000}


def test_solo_ingresos_y_se_borra_con_la_categoria(cliente, motor):
    assert registrar(cliente, "2027-01-30", "1", categoria=2).status_code == 404
    registrar(cliente, "2027-01-30", "1")
    cliente.post("/configuracion/categorias/1/eliminar")
    with Session(motor) as s:
        assert not list(s.scalars(select(m.CambioValor)))


def test_cupo_en_mes():
    hoy = date(2026, 12, 6)
    tele = dt.Compra("Tele", 300000, 3, date(2026, 12, 1), sin_interes=True)
    vieja = dt.Compra("Vieja sin pagar", 50000, 1, date(2026, 10, 1), sin_interes=True)
    disponible = [dt.cupo_en_mes([tele, vieja], P, a, me, hoy).disponible
                  for a, me in ((2026, 11), (2026, 12), (2027, 1), (2027, 2), (2027, 3), (2027, 4))]
    assert disponible == [1650000, 1650000, 1750000, 1850000, 1950000, 1950000]


def test_panel_muestra_cupo(cliente):
    html = cliente.get("/mes/2026/12").text
    assert "Puedes gastar con la tarjeta" in html and "$ 1.700.000" in html
    html = cliente.get("/mes/2027/1").text
    assert "Podrás gastar con la tarjeta" in html and "$ 1.800.000" in html
