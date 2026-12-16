from datetime import date

from app.domain import tarjeta as dt

P = dt.Parametros()


def test_proximo_cobro():
    tele = dt.Compra("Tele", 300, 3, date(2026, 12, 1), sin_interes=True)
    fecha, r = dt.proximo_cobro([tele], P, date(2026, 12, 29))
    assert (fecha, r.total_a_pagar) == (date(2026, 12, 30), 100 + 17250)
    assert dt.proximo_cobro([tele], P, date(2026, 12, 30))[0] == date(2027, 1, 30)
    assert dt.proximo_cobro([tele], P, date(2027, 1, 31))[0] == date(2027, 2, 28)


def test_inicio_lleva_a_todas_las_pantallas(cliente):
    html = cliente.get("/").text
    for texto in ("diciembre 2026", "$ 1.200.000", "30/12/2026", "$ 117.250", "$ 1.700.000", "28/02/2027"):
        assert texto in html
    for url in ("/mes", "/tarjeta", "/ahorros", "/proyeccion", "/configuracion"):
        assert f'class="puerta" href="{url}"' in html
        assert cliente.get(url).status_code == 200
    for img in ("portada", "panel", "tarjeta", "ahorros", "proyeccion", "configuracion"):
        assert cliente.get(f"/static/img/{img}.svg").status_code == 200


def test_inicio_sin_el_mes_creado(cliente, motor):
    from sqlalchemy.orm import Session
    from app.db import modelos as m
    with Session(motor) as s:
        s.delete(s.query(m.Mes).one())
        s.commit()
    assert "todavía no está creado" in cliente.get("/").text
