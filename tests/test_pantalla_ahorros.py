from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m

NUEVO = {"objetivo": "Viaje", "valor_objetivo": "1.200.000", "fecha_inicio": "2027-01-10", "cantidad_meses": "4"}


def todos(motor, tabla):
    with Session(motor) as s:
        return list(s.scalars(select(tabla)))


def test_lista(cliente):
    html = cliente.get("/ahorros").text
    for texto in ("CURSO", "En diciembre 2026 toca $ 350.000", "31/01/2027", "(0 %)"):
        assert texto in html
    assert "Ideas" not in html


def test_crear_y_afecta_el_mes(cliente):
    r = cliente.post("/ahorros/nuevo", data=NUEVO)
    assert r.url.path == "/ahorros/3" and "$ 300.000" in r.text and "30/04/2027" in r.text
    assert "Viaje" in cliente.get("/mes/2027/4").text and "Viaje" not in cliente.get("/mes/2027/5").text


@pytest.mark.parametrize("vacio", ["fecha_inicio", "cantidad_meses"])
def test_idea(cliente, vacio):
    r = cliente.post("/ahorros/nuevo", data=NUEVO | {vacio: ""})
    assert "Sin definir" in r.text
    assert "Ideas" in cliente.get("/ahorros").text
    assert "Viaje" not in cliente.get("/mes/2027/1").text
    assert cliente.get("/ahorros/3/editar").status_code == 200


@pytest.mark.parametrize("malo", [
    {"objetivo": " "}, {"valor_objetivo": "x"}, {"fecha_inicio": "x"}, {"fecha_inicio": "9999-12-01"},
    {"cantidad_meses": "0"}, {"cantidad_meses": "121"}, {"cantidad_meses": "²"}])
def test_datos_invalidos(cliente, motor, malo):
    for url in ("/ahorros/nuevo", "/ahorros/1/editar"):
        r = cliente.post(url, data=NUEVO | malo)
        assert r.status_code == 422 and 'class="errores"' in r.text
    assert [a.objetivo for a in todos(motor, m.Ahorro)] == ["CURSO", "FIESTA"]


def test_editar(cliente, motor):
    assert 'value="700.000"' in cliente.get("/ahorros/1/editar").text
    cliente.post("/ahorros/1/editar", data=NUEVO)
    a = todos(motor, m.Ahorro)[0]
    assert (a.objetivo, a.valor_objetivo, a.fecha_inicio, a.cantidad_meses) == (
        "Viaje", 1200000, date(2027, 1, 10), 4)


def test_aportes(cliente, motor):
    r = cliente.post("/ahorros/1/aportes", data={"valor": "350.000", "fecha": "2026-12-06"})
    assert "(50 %)" in r.text and "06/12/2026" in r.text
    assert "checked" in cliente.get("/mes/2026/12").text  # el panel lo ve como aportado
    r = cliente.post("/ahorros/1/aportes", data={"valor": "400.000", "fecha": "2027-01-06"})
    assert "CUMPLIDO" in r.text and "(100 %)" in r.text
    r = cliente.post("/ahorros/1/aportes/1/quitar")
    assert "(57 %)" in r.text and [x.valor for x in todos(motor, m.AporteAhorro)] == [400000]


def test_aporte_hecho_en_el_panel_aparece_aqui(cliente):
    cliente.post("/mes/2026/12/aporte/1", data={"marcado": "true"})
    assert "06/12/2026" in cliente.get("/ahorros/1").text


@pytest.mark.parametrize("malo", [{"valor": "0"}, {"valor": "-5"}, {"fecha": ""}, {"fecha": "x"}])
def test_aporte_invalido(cliente, motor, malo):
    r = cliente.post("/ahorros/1/aportes", data={"valor": "5", "fecha": "2026-12-06"} | malo)
    assert r.status_code == 422 and todos(motor, m.AporteAhorro) == []


def test_borrar_con_aportes(cliente, motor):
    cliente.post("/ahorros/1/aportes", data={"valor": "5", "fecha": "2026-12-06"})
    assert cliente.post("/ahorros/2/aportes/1/quitar").status_code == 404  # es de otro ahorro
    assert cliente.post("/ahorros/1/borrar").url.path == "/ahorros"
    assert len(todos(motor, m.Ahorro)) == 1 and todos(motor, m.AporteAhorro) == []


def test_inexistente(cliente):
    assert cliente.get("/ahorros/99").status_code == 404
    assert cliente.get("/ahorros/99/editar").status_code == 404
    for url, datos in (("editar", NUEVO), ("borrar", {}), ("aportes", {"valor": "5", "fecha": "2026-12-06"})):
        assert cliente.post(f"/ahorros/99/{url}", data=datos).status_code == 404


def test_aportar_menos_en_el_panel_ajusta_el_mes_siguiente(cliente, motor):
    cliente.post("/mes/2027/1/crear")
    r = cliente.post("/mes/2026/12/aporte/1/valor", data={"valor": "200.000"})
    assert 'value="200.000"' in r.text and "$ 1.350.000" in r.text  # 2.000.000 - 450.000 - 200.000
    assert "toca aportar $ 500.000" in cliente.get("/mes/2027/1").text
    # corregirlo no duplica el aporte
    cliente.post("/mes/2026/12/aporte/1/valor", data={"valor": "300.000"})
    assert [x.valor for x in todos(motor, m.AporteAhorro)] == [300000]
    assert "No se guardó" in cliente.post("/mes/2026/12/aporte/1/valor", data={"valor": "x"}).text
    # la casilla de enero registra lo que falta
    cliente.post("/mes/2027/1/aporte/1", data={"marcado": "true"})
    assert [x.valor for x in todos(motor, m.AporteAhorro)] == [300000, 400000]
    cliente.post("/mes/2026/12/aporte/1/valor", data={"valor": "0"})
    assert [x.valor for x in todos(motor, m.AporteAhorro)] == [400000]
    assert cliente.post("/mes/2027/2/aporte/1/valor", data={"valor": "5"}).status_code == 404


def test_meta_cumplida(cliente):
    cliente.post("/ahorros/1/aportes", data={"valor": "700.000", "fecha": "2026-12-06"})
    assert "meta cumplida" in cliente.get("/mes/2027/1").text


def test_cambiar_aporte(cliente, motor):
    cliente.post("/ahorros/1/aportes", data={"valor": "350.000", "fecha": "2026-12-06"})
    assert "(29 %)" in cliente.post("/ahorros/1/aportes/1", data={"valor": "200.000"}).text
    for malo in ("0", "x"):
        assert cliente.post("/ahorros/1/aportes/1", data={"valor": malo}).status_code == 422
    assert cliente.post("/ahorros/2/aportes/1", data={"valor": "5"}).status_code == 404
    assert todos(motor, m.AporteAhorro)[0].valor == 200000


def test_plazo_vencido(cliente):
    cliente.post("/ahorros/nuevo", data=NUEVO | {"fecha_inicio": "2026-01-01"})
    assert "dale más meses" in cliente.get("/ahorros").text
