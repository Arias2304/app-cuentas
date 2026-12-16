from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import modelos as m

NUEVA = {"nombre": "Bicicleta", "valor_total": "800.000", "cuotas": "3", "fecha_compra": "2026-11-16"}


def todos(motor, tabla):
    with Session(motor) as s:
        return list(s.scalars(select(tabla)))


def test_lista_y_filtros(cliente):
    html = cliente.get("/tarjeta").text
    assert "Tele" in html and "$ 300.000" in html and "(15 %)" in html and "PENDIENTE" in html
    assert "No hay compras" in cliente.get("/tarjeta?estado=pagado").text
    assert "Tele" in cliente.get("/tarjeta?estado=inventado").text
    for n in (1, 2, 3):
        cliente.post(f"/tarjeta/1/cuota/{n}", data={"marcado": "true"})
    assert "No hay compras" in cliente.get("/tarjeta").text
    assert "PAGADO" in cliente.get("/tarjeta?estado=pagado").text


def test_alerta_de_cupo(cliente):
    assert "70 %" not in cliente.get("/tarjeta").text
    cliente.post("/tarjeta/nueva", data=NUEVA | {"valor_total": "1.200.000"})
    assert "70 %" in cliente.get("/tarjeta").text
    cliente.post("/tarjeta/nueva", data=NUEVA | {"valor_total": "400.000"})
    assert "90 %" in cliente.get("/tarjeta").text


def test_crear(cliente, motor):
    r = cliente.post("/tarjeta/nueva", data=NUEVA)
    assert r.url.path == "/tarjeta/2"
    for texto in ("$ 278.052", "2,12 %", "30/12/2026", "28/02/2027"):
        assert texto in r.text
    assert todos(motor, m.CompraTarjeta)[1].sin_interes is False


@pytest.mark.parametrize("extra,esperado", [
    ({"nombre": "Teclado MercadoLibre"}, True),
    ({"nombre": "Teclado MercadoLibre", "interes_manual": "true"}, False),
    ({"interes_manual": "true", "sin_interes": "true"}, True),
    ({"sin_interes": "true"}, False),  # sin cambio manual manda la sugerencia
])
def test_sin_interes_automatico_o_manual(cliente, motor, extra, esperado):
    cliente.post("/tarjeta/nueva", data=NUEVA | extra)
    assert todos(motor, m.CompraTarjeta)[1].sin_interes is esperado


@pytest.mark.parametrize("malo", [
    {"nombre": " "}, {"valor_total": "0"}, {"valor_total": "12,5"}, {"cuotas": "0"}, {"cuotas": "13"},
    {"cuotas": "²"}, {"cuotas": "9" * 5000}, {"fecha_compra": ""}, {"fecha_compra": "9999-12-31"}])
def test_datos_invalidos(cliente, motor, malo):
    r = cliente.post("/tarjeta/nueva", data=NUEVA | malo)
    assert r.status_code == 422 and 'class="errores"' in r.text
    assert len(todos(motor, m.CompraTarjeta)) == 1


def test_simular(cliente):
    r = cliente.post("/tarjeta/simular", data=NUEVA | {"nombre": ""}).text
    for texto in ("$ 278.052", "$ 34.157", "30/12/2026", "28/02/2027"):
        assert texto in r
    assert "Escribe el valor" in cliente.post("/tarjeta/simular", data={"valor_total": "x"}).text
    assert " checked" in cliente.post("/tarjeta/simular", data=NUEVA | {"cuotas": "1"}).text


def test_editar(cliente, motor):
    assert "Tele" in cliente.get("/tarjeta/1/editar").text
    cliente.post("/tarjeta/1/cuota/2", data={"marcado": "true"})
    r = cliente.post("/tarjeta/1/editar", data=NUEVA | {"cuotas": "1"})
    assert r.status_code == 422 and "cuota 2" in r.text
    cliente.post("/tarjeta/1/editar", data=NUEVA | {"cuotas": "2", "notas": "ok"})
    c = todos(motor, m.CompraTarjeta)[0]
    assert (c.nombre, c.valor_total, c.cuotas, c.notas) == ("Bicicleta", 800000, 2, "ok")


def test_pago_y_valor_editable(cliente, motor):
    assert cliente.post("/tarjeta/1/cuota/1/valor", data={"valor": "5"}).status_code == 404
    cliente.post("/tarjeta/1/cuota/1", data={"marcado": "true"})
    cliente.post("/tarjeta/1/cuota/1/valor", data={"valor": "99.000"})
    assert "No se guardó" in cliente.post("/tarjeta/1/cuota/1/valor", data={"valor": "x"}).text
    pago, = todos(motor, m.PagoTarjeta)
    assert (pago.valor_pagado, pago.fecha_pago) == (99000, date(2026, 12, 30))
    assert "EN PROCESO" in cliente.get("/tarjeta/1").text
    cliente.post("/tarjeta/1/cuota/1")
    assert todos(motor, m.PagoTarjeta) == []


def test_no_hay_mas_pagos_que_cuotas(cliente):
    for n in (0, 4):
        assert cliente.post(f"/tarjeta/1/cuota/{n}", data={"marcado": "true"}).status_code == 404


def test_borrar_con_pagos(cliente, motor):
    cliente.post("/tarjeta/1/cuota/1", data={"marcado": "true"})
    assert cliente.post("/tarjeta/1/borrar").url.path == "/tarjeta"
    assert todos(motor, m.CompraTarjeta) == [] and todos(motor, m.PagoTarjeta) == []


def test_vencidas(cliente, motor):
    assert "Marcar vencidas" not in cliente.get("/tarjeta").text
    cliente.post("/tarjeta/nueva", data=NUEVA | {"fecha_compra": "2026-10-01"})
    assert "pagadas (2)" in cliente.get("/tarjeta").text and "vencida" in cliente.get("/tarjeta/2").text
    for _ in range(2):
        cliente.post("/tarjeta/vencidas")
    assert len(todos(motor, m.PagoTarjeta)) == 2


def test_compra_inexistente(cliente):
    assert cliente.get("/tarjeta/99").status_code == 404
    assert cliente.get("/tarjeta/99/editar").status_code == 404
    assert cliente.post("/tarjeta/99/editar", data=NUEVA).status_code == 404
    assert cliente.post("/tarjeta/99/borrar").status_code == 404


def test_pago_automatico_el_dia_30(cliente, motor):
    from app.main import app
    from app.routes.comun import hoy

    def ver(dia):
        app.dependency_overrides[hoy] = lambda: dia
        return cliente.get("/tarjeta").text

    def pagadas():
        return sorted(x.numero_cuota for x in todos(motor, m.PagoTarjeta))

    assert "$ 300.000" in ver(date(2026, 12, 29)) and pagadas() == []
    html = ver(date(2026, 12, 30))
    assert pagadas() == [1] and "Cupo utilizado: $ 200.000" in html
    # si el usuario dice que no la pagó, no se vuelve a marcar
    cliente.post("/tarjeta/1/cuota/1")
    ver(date(2026, 12, 30)), ver(date(2027, 1, 5))
    assert pagadas() == []
    # sin abrir la app en meses, se pone al día con lo nuevo
    ver(date(2027, 3, 2))
    assert pagadas() == [2, 3]


def test_base_antigua_se_actualiza(motor):
    from sqlalchemy import inspect, text

    from app.db.sesion import crear_esquema
    with motor.begin() as c:
        c.execute(text("ALTER TABLE configuracion DROP COLUMN pagos_automaticos_hasta"))
    crear_esquema(motor)
    assert "pagos_automaticos_hasta" in {c["name"] for c in inspect(motor).get_columns("configuracion")}


@pytest.mark.parametrize("compra,cobro", [("2026-12-06", "30/12/2026"), ("2026-12-15", "30/12/2026"),
                                          ("2026-12-16", "30/01/2027")])
def test_corte_15_pago_30(cliente, compra, cobro):
    assert cobro in cliente.post("/tarjeta/nueva", data=NUEVA | {"cuotas": "1", "fecha_compra": compra}).text
