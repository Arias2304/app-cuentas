from datetime import date, datetime

import pytest
from fastapi.testclient import TestClient
from openpyxl import Workbook
from sqlalchemy.orm import Session

from app import main
from app.db import modelos as m
from app.db.sesion import crear_esquema, crear_motor, obtener_sesion
from app.importers import excel_importer as ei
from app.routes.comun import hoy

@pytest.fixture
def motor(tmp_path):
    motor = crear_motor(f"sqlite:///{(tmp_path / 'x.db').as_posix()}")
    crear_esquema(motor)
    with Session(motor) as s:
        ing = m.Categoria(id=1, nombre="Ingreso 1", tipo="ingreso", valor_por_defecto=1000)
        casa = m.Categoria(id=2, nombre="Casa", tipo="gasto_fijo", valor_por_defecto=300)
        s.add_all([ing, casa, m.Mes(anio=2026, mes=12, movimientos=[
            m.MovimientoMes(categoria=ing, valor=2000000), m.MovimientoMes(categoria=casa, valor=450000)]),
            m.CompraTarjeta(id=1, nombre="<b>Tele</b>", valor_total=300000, cuotas=3,
                            fecha_compra=date(2026, 12, 1), sin_interes=True),
            m.Ahorro(id=1, objetivo="CURSO", valor_objetivo=700000, fecha_inicio=date(2026, 12, 1), cantidad_meses=2),
            m.Ahorro(id=2, objetivo="FIESTA", valor_objetivo=0, fecha_inicio=date(2026, 12, 1), cantidad_meses=2)])
        s.commit()
    yield motor
    motor.dispose()


@pytest.fixture
def cliente(motor, monkeypatch):
    def sesion():
        with Session(motor) as s:
            yield s
    monkeypatch.setattr(main, "motor_por_defecto", lambda: motor)
    main.app.dependency_overrides = {obtener_sesion: sesion, hoy: lambda: date(2026, 12, 6)}
    with TestClient(main.app, base_url="http://127.0.0.1:8000") as c:
        yield c
    main.app.dependency_overrides = {}


@pytest.fixture
def excel(tmp_path):
    wb = Workbook()
    h = wb.active
    h.title = ei.HOJA_MESES
    for fila in (2, 3, 4):
        h[f"A{fila}"] = "=DATE(2026,11,1)"
    h["C2"], h["E2"], h["L2"] = 1000.0, 400.0, 99.0
    h["C3"] = 1000.0
    h["C20"] = "=2000000"
    h = wb.create_sheet(ei.HOJA_TARJETA)
    h["W3"], h["W5"] = 0.0212, 17250.0
    for fila, (n, v, c, f) in enumerate([
            ("Yogur", 100, 1, datetime(2026, 11, 20)), ("yogur", 200, 1, datetime(2026, 11, 20)),
            (None, 5, 1, datetime(2026, 11, 1)), ("Teclado mercadolibre", 900, 9, datetime(2026, 10, 1)),
            ("Sin cuotas", 50, None, datetime(2026, 12, 18))], start=4):
        h[f"A{fila}"], h[f"B{fila}"], h[f"C{fila}"], h[f"F{fila}"] = n, v, c, f
    h = wb.create_sheet(ei.HOJA_AHORROS)
    h.append(["Objetivo"])
    h.append(["CURSO", 700, datetime(2026, 12, 1), 2, None, None, 100])
    h.append(["BICICLETA", 3000])
    h = wb.create_sheet(ei.HOJA_PAGOS)
    for fila, n in enumerate(["YOGUR", "Yogur", "Yogur", "No existe"], start=2):
        h[f"B{fila}"] = n
    ruta = tmp_path / "x.xlsx"
    wb.save(ruta)
    return ruta
