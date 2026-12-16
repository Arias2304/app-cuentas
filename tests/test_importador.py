import json
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.db import repositorio
from app.db.sesion import crear_esquema, crear_motor
from app.domain import tarjeta as dt
from app.importers import excel_importer as ei
from app.importers.comparar_excel import comparar

HOY = date(2026, 12, 6)
REAL = Path(__file__).parents[1] / "Cuentas_2.xlsx"
ESPERADOS = REAL.parent / "data" / "valores_excel.json"  # cifras reales: no van en git


def test_lee_y_advierte(excel):
    plan = ei.leer_excel(excel, HOY)
    assert plan.parametros == dt.Parametros()
    assert [(x.anio, x.mes) for x in plan.meses] == [(2026, 11), (2026, 12)]
    assert plan.meses[0].valores == {"Ingreso 1": 1000, "Transporte": 400}
    assert [(c.nombre, len(c.pagos)) for c in plan.compras] == [
        ("Yogur", 1), ("yogur", 1), ("Teclado mercadolibre", 2)]
    texto = "\n".join(plan.advertencias)
    for parte in ("escrita a mano", "FINALIZADO", "no existe", "Sin cuotas", "sin valores"):
        assert parte in texto
    assert "CURSO" in ei.vista_previa(plan)


def test_opciones(excel):
    plan = ei.leer_excel(excel, HOY, sin_cuotas="1", marcar_vencidas=False)
    assert plan.compras[-1].nombre == "Sin cuotas" and plan.compras[-1].cuotas == 1
    assert plan.compras[2].pagos == ()


def test_guarda_una_sola_vez(excel):
    motor = crear_motor("sqlite://")
    plan = ei.leer_excel(excel, HOY)
    ei.guardar(plan, motor)
    with pytest.raises(ei.ErrorImportacion):
        ei.guardar(plan, motor)
    with Session(motor) as s:
        assert s.scalar(select(func.count()).select_from(m.CompraTarjeta)) == 3
        assert s.scalar(select(func.sum(m.AporteAhorro.valor))) == 100
        assert repositorio.resumen_del_mes(s, 2026, 11, HOY).gastos_fijos == 400


def test_dry_run_no_guarda(excel, monkeypatch, capsys):
    monkeypatch.setattr(ei, "guardar", lambda *_: pytest.fail("no debía guardar"))
    monkeypatch.setattr(ei.sys.stdout, "reconfigure", lambda **_: None, raising=False)
    assert ei.main([str(excel), "--dry-run"]) == 0
    assert "no se guardó nada" in capsys.readouterr().out


def test_esquema_con_configuracion_inicial():
    motor = crear_motor("sqlite://")
    crear_esquema(motor)
    crear_esquema(motor)  # repetible
    with Session(motor) as s:
        assert repositorio.cargar_parametros(s) == dt.Parametros()
        assert isinstance(s.get(m.Configuracion, 1).tasa_interes_mensual, Decimal)


@pytest.mark.skipif(not (REAL.exists() and ESPERADOS.exists()), reason="no está el Excel original")
def test_contra_el_excel_original():
    filas = {c: (e, a) for c, e, a in comparar(REAL, HOY)}
    for igual in ("diciembre 2026 · ahorros", "enero 2027 · ahorros", "cupo utilizado"):
        assert filas[igual][0] == filas[igual][1], igual
    # el Excel pone la tarjeta en el mes en que se cobra; la app, en el siguiente
    for concepto, valores in json.loads(ESPERADOS.read_text(encoding="utf-8")).items():
        assert filas[concepto] == tuple(valores), concepto
