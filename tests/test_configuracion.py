from datetime import datetime, timedelta
from decimal import Decimal
from io import BytesIO

import pytest
from openpyxl import load_workbook
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import copias
from app.db import modelos as m

VALIDA = {"tasa": "2,5", "cuota_manejo": "20.000", "cupo": "3.000.000", "dia_corte": "20", "dia_pago": "28"}


def todos(motor, tabla):
    with Session(motor) as s:
        return list(s.scalars(select(tabla)))


def subir(cliente, contenido):
    return cliente.post("/configuracion/importar", files={"archivo": ("x.xlsx", contenido)})


def test_guardar_configuracion(cliente, motor):
    html = cliente.get("/configuracion").text
    assert 'value="2,12"' in html and 'value="2.000.000"' in html
    assert "Cambios guardados" in cliente.post("/configuracion", data=VALIDA).text
    c, = todos(motor, m.Configuracion)
    assert (c.tasa_interes_mensual, c.cuota_manejo_mensual, c.cupo_total_tarjeta, c.dia_corte_compras,
            c.dia_pago_tarjeta) == (Decimal("0.025"), 20000, 3000000, 20, 28)
    assert "28/12/2026" in cliente.get("/tarjeta/1").text  # recalcula


@pytest.mark.parametrize("malo", [
    {"tasa": "x"}, {"tasa": "-1"}, {"tasa": "NaN"}, {"cupo": "0"}, {"cupo": "x"}, {"cuota_manejo": "1,5"},
    {"dia_corte": "0"}, {"dia_pago": "32"}, {"dia_pago": "²"}])
def test_configuracion_invalida(cliente, motor, malo):
    r = cliente.post("/configuracion", data=VALIDA | malo)
    assert r.status_code == 422 and 'class="errores"' in r.text
    assert todos(motor, m.Configuracion)[0].cupo_total_tarjeta == 2000000


def test_categorias(cliente, motor):
    cliente.post("/configuracion/categorias", data={"nombre": "Internet", "valor": "80.000", "tipo": "gasto_fijo"})
    assert "Internet" in cliente.get("/mes/2026/12").text
    cliente.post("/configuracion/categorias/3", data={"nombre": "Fibra", "valor": "90.000"})
    c = todos(motor, m.Categoria)[2]
    assert (c.nombre, c.valor_por_defecto, c.activa) == ("Fibra", 90000, False)
    assert "Fibra" not in cliente.get("/mes/2026/12").text
    # desactivar no pierde lo que ya tenía un mes
    cliente.post("/configuracion/categorias/2", data={"nombre": "Casa", "valor": "1"})
    assert "Casa" in cliente.get("/mes/2026/12").text


@pytest.mark.parametrize("url,datos", [
    ("", {"nombre": " ", "tipo": "ingreso"}), ("", {"nombre": "casa", "tipo": "ingreso"}),
    ("", {"nombre": "x", "tipo": "otro"}), ("", {"nombre": "x", "tipo": "ingreso", "valor": "x"}),
    ("/1", {"nombre": "CASA"})])
def test_categoria_invalida(cliente, motor, url, datos):
    assert cliente.post(f"/configuracion/categorias{url}", data=datos).status_code == 422
    assert [c.nombre for c in todos(motor, m.Categoria)] == ["Ingreso 1", "Casa"]


def test_categoria_inexistente(cliente):
    assert cliente.post("/configuracion/categorias/99", data={"nombre": "x"}).status_code == 404


def test_exportar(cliente):
    cliente.post("/tarjeta/1/cuota/1", data={"marcado": "true"})
    cliente.post("/ahorros/1/aportes", data={"valor": "5", "fecha": "2026-12-06"})
    cliente.post("/tarjeta/nueva", data={"nombre": "=1+1", "valor_total": "9", "cuotas": "1",
                                         "fecha_compra": "2026-12-01"})
    r = cliente.get("/configuracion/exportar")
    assert "cuentas-2026-12-06.xlsx" in r.headers["content-disposition"]
    wb = load_workbook(BytesIO(r.content))
    assert wb.sheetnames == ["Meses", "Extras del mes", "Cambios de salario", "Tarjeta de crédito", "Pagos", "Ahorros", "Aportes"]
    mes = dict(zip(*[[c.value for c in f] for f in wb["Meses"]["1:2"]]))
    assert (mes["Mes"], mes["Ingreso 1"], mes["Casa"], mes["Dinero libre"]) == (
        "2026-12", 2000000, 450000, 2000000 - 450000 - 5)
    assert [c.data_type for c in wb["Tarjeta de crédito"]["A"]] == ["s"] * 3
    assert wb["Pagos"]["D2"].value == 100000 and wb["Aportes"]["C2"].value == 5


def test_importar_exige_confirmar_reemplazo(cliente, motor, excel):
    r = subir(cliente, excel.read_bytes())
    assert "Reemplazar mis datos" in r.text and "Teclado mercadolibre" in r.text
    assert len(todos(motor, m.CompraTarjeta)) == 1  # la vista previa no guarda
    assert cliente.post("/configuracion/importar/confirmar").status_code == 422
    assert len(todos(motor, m.CompraTarjeta)) == 1
    cliente.post("/tarjeta/1/cuota/1", data={"marcado": "true"})
    for x in copias.listar(motor):
        x.unlink()
    r = cliente.post("/configuracion/importar/confirmar", data={"reemplazar": "true"})
    assert "Excel importado" in r.text
    assert [c.nombre for c in todos(motor, m.CompraTarjeta)] == ["Yogur", "yogur", "Teclado mercadolibre"]
    assert len(copias.listar(motor)) == 1
    assert cliente.post("/configuracion/importar/confirmar", data={"reemplazar": "true"}).status_code == 422


@pytest.mark.parametrize("contenido", [b"", b"no soy un excel", b"PK\x03\x04roto"])
def test_importar_archivo_malo(cliente, motor, contenido):
    r = subir(cliente, contenido)
    assert r.status_code == 422 and "válido" in r.text


def test_copia_al_abrir_y_descarga(cliente, motor):
    copia, = copias.listar(motor)  # la creó el arranque
    r = cliente.get(f"/configuracion/copias/{copia.name}")
    assert r.content.startswith(b"SQLite format 3")
    assert cliente.get("/configuracion/copias/x.db").status_code == 404
    assert "Copia de seguridad creada" in cliente.post("/configuracion/copias").text


def test_conserva_las_ultimas_10(motor):
    ajena = copias.carpeta(motor) / "cuentas-antes-fase3.db"
    ajena.parent.mkdir()
    ajena.write_text("x")
    inicio = datetime(2026, 12, 6, 10)
    for i in range(12):
        copias.crear(motor, inicio + timedelta(minutes=i))
    nombres = [x.name for x in copias.listar(motor)]
    assert len(nombres) == 10
    assert (nombres[0], nombres[-1]) == ("cuentas-20261206-101100.db", "cuentas-20261206-100200.db")
    assert ajena.exists()


def test_eliminar_desde_un_mes_conserva_los_anteriores(cliente, motor):
    cliente.post("/mes/2027/1/crear")
    cliente.post("/mes/2027/2/crear")
    r = cliente.post("/mes/2027/1/categoria/2/eliminar")
    assert "Casa" not in r.text
    assert "Casa" not in cliente.get("/mes/2027/2").text
    assert 'value="450.000"' in cliente.get("/mes/2026/12").text
    cliente.post("/mes/2027/3/crear")
    assert "Casa" not in cliente.get("/mes/2027/3").text
    assert "Eliminados que siguen" in cliente.get("/configuracion").text
    # agregarla otra vez la recupera
    cliente.post("/configuracion/categorias", data={"nombre": "casa", "valor": "5", "tipo": "gasto_fijo"})
    assert [(c.id, c.activa) for c in todos(motor, m.Categoria)] == [(1, True), (2, True)]


def test_eliminar_sin_historia_borra_del_todo(cliente, motor):
    r = cliente.post("/configuracion/categorias/2/eliminar")
    assert "Categoría eliminada" in r.text
    assert [c.nombre for c in todos(motor, m.Categoria)] == ["Ingreso 1"]
    assert [x.valor for x in todos(motor, m.MovimientoMes)] == [2000000]
    assert "$ 1.650.000" in cliente.get("/mes/2026/12").text
    assert cliente.post("/configuracion/categorias/2/eliminar").status_code == 404
    assert cliente.post("/mes/2026/12/categoria/2/eliminar").status_code == 404


def test_meses_anteriores_en_cero_no_cuentan_como_historia(cliente, motor):
    cliente.post("/mes/2026/12/movimiento/2", data={"valor": "0"})
    cliente.post("/mes/2027/1/crear")
    cliente.post("/mes/2027/1/categoria/2/eliminar")
    assert len(todos(motor, m.Categoria)) == 1
