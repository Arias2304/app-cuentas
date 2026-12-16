from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m

URL = "/mes/2026/12"


def todos(motor, tabla):
    with Session(motor) as s:
        return list(s.scalars(select(tabla)))


def test_mes_va_al_mes_actual(cliente):
    r = cliente.get("/mes")
    assert r.url.path == URL and "Diciembre 2026" in r.text


def test_panel(cliente):
    assert "No hay cuotas" in cliente.get(URL).text  # lo del 30/12 va en enero
    cliente.post("/mes/2027/1/crear")
    html = cliente.get("/mes/2027/1").text
    # 2.000.000 - 450.000 - 350.000 - 100.000 - 17.250
    for texto in ("$ 1.082.750", "positivo", "$ 117.250", "/mes/2026/12", "/mes/2027/2",
                  "cuota 1 de 3 · se cobra el 30/12/2026", "&lt;b&gt;Tele", "sin valor objetivo"):
        assert texto in html
    assert "<b>Tele" not in html


def test_editar_movimiento(cliente, motor):
    r = cliente.post(f"{URL}/movimiento/2", data={"valor": "$ 2.450.000"})
    assert "-$ 800.000" in r.text and "negativo" in r.text
    r = cliente.post(f"{URL}/movimiento/2", data={"valor": "12,5"})
    assert "No se guardó" in r.text
    assert [x.valor for x in todos(motor, m.MovimientoMes)] == [2000000, 2450000]
    assert cliente.post(f"{URL}/movimiento/99", data={"valor": "1"}).status_code == 404
    assert cliente.post("/mes/2030/1/movimiento/1", data={"valor": "1"}).status_code == 404


def test_marcar_y_quitar_cuota(cliente, motor):
    for _ in range(2):  # repetir no duplica
        assert "checked" in cliente.post("/mes/2027/1/cuota/1", data={"marcado": "true"}).text
    pago, = todos(motor, m.PagoTarjeta)
    assert (pago.numero_cuota, pago.fecha_pago, pago.valor_pagado) == (1, date(2026, 12, 30), 100000)
    cliente.post("/mes/2027/3/cuota/1", data={"marcado": "true"})
    assert [x.numero_cuota for x in todos(motor, m.PagoTarjeta)] == [1, 3]
    cliente.post("/mes/2027/1/cuota/1")
    assert [x.numero_cuota for x in todos(motor, m.PagoTarjeta)] == [3]
    for mes in ("2026/12", "2027/4"):
        assert cliente.post(f"/mes/{mes}/cuota/1", data={"marcado": "true"}).status_code == 404


@pytest.mark.parametrize("url,fecha", [(URL, date(2026, 12, 6)), ("/mes/2027/1", date(2027, 1, 1))])
def test_marcar_y_quitar_aporte(cliente, motor, url, fecha):
    for _ in range(2):
        cliente.post(f"{url}/aporte/1", data={"marcado": "true"})
    aporte, = todos(motor, m.AporteAhorro)
    assert (aporte.valor, aporte.fecha) == (350000, fecha)
    cliente.post(f"{url}/aporte/1")
    assert todos(motor, m.AporteAhorro) == []
    cliente.post(f"{url}/aporte/2", data={"marcado": "true"})  # no hay nada que aportar
    assert todos(motor, m.AporteAhorro) == []
    assert cliente.post(f"{url}/aporte/99", data={"marcado": "true"}).status_code == 404


def test_crear_mes(cliente, motor):
    assert "Crear mes" in cliente.get("/mes/2027/1").text
    assert len(todos(motor, m.Mes)) == 1  # mirar no crea
    for _ in range(2):
        cliente.post("/mes/2027/1/crear")
    cliente.post("/mes/2028/1/crear")  # sin mes anterior: valores por defecto
    meses = todos(motor, m.Mes)
    assert [x.fecha_pago_salario for x in meses[1:]] == [date(2026, 12, 30), date(2027, 12, 30)]
    assert [x.valor for x in todos(motor, m.MovimientoMes)][2:] == [2000000, 450000, 1000, 300]


def test_fecha_salario(cliente, motor):
    cliente.post(f"{URL}/salario", data={"fecha": "2026-11-28"})
    assert "no es válida" in cliente.post(f"{URL}/salario", data={"fecha": "x"}).text
    assert todos(motor, m.Mes)[0].fecha_pago_salario == date(2026, 11, 28)


def test_rechaza_mes_u_host_invalidos(cliente):
    assert cliente.get("/mes/2026/13").status_code == 422
    assert cliente.get(URL, headers={"host": "malo.com"}).status_code == 400


def test_extras_de_un_solo_mes(cliente, motor):
    r = cliente.post(f"{URL}/extra", data={"tipo": "ingreso", "nombre": " Prima ", "valor": "500.000"})
    assert "Prima" in r.text and "$ 2.500.000" in r.text and "$ 1.700.000" in r.text
    r = cliente.post(f"{URL}/extra", data={"tipo": "gasto", "nombre": "Arreglo", "valor": "100.000"})
    assert "$ 550.000" in r.text and "$ 1.600.000" in r.text
    # no pasan al mes siguiente ni a la proyección
    html = cliente.get("/proyeccion").text
    assert "$ 2.500.000" in html and html.count("$ 550.000") == 1
    cliente.post("/mes/2027/1/crear")
    assert "Prima" not in cliente.get("/mes/2027/1").text
    # editar y eliminar
    assert "$ 2.600.000" in cliente.post(f"{URL}/extra/1", data={"valor": "600.000"}).text
    assert "No se guardó" in cliente.post(f"{URL}/extra/1", data={"valor": "x"}).text
    assert cliente.post("/mes/2027/1/extra/1", data={"valor": "1"}).status_code == 404  # es de otro mes
    assert cliente.post("/mes/2027/1/extra/1/eliminar").status_code == 404
    assert "Prima" not in cliente.post(f"{URL}/extra/1/eliminar").text
    assert [x.nombre for x in todos(motor, m.ExtraMes)] == ["Arreglo"]


@pytest.mark.parametrize("malo", [{"nombre": " "}, {"valor": "0"}, {"valor": "1,5"}])
def test_extra_invalido(cliente, motor, malo):
    r = cliente.post(f"{URL}/extra", data={"tipo": "ingreso", "nombre": "x", "valor": "5"} | malo)
    assert "No se agregó" in r.text and r.headers["HX-Retarget"] == "#resumen"
    assert todos(motor, m.ExtraMes) == []


def test_extra_en_mes_o_tipo_inexistente(cliente):
    datos = {"tipo": "ingreso", "nombre": "x", "valor": "5"}
    assert cliente.post("/mes/2030/1/extra", data=datos).status_code == 404
    assert cliente.post(f"{URL}/extra", data=datos | {"tipo": "otro"}).status_code == 422
