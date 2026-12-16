"""Compara los totales de la app con los del Excel, sin tocar la base real.

    python -m app.importers.comparar_excel Cuentas_2.xlsx
"""
import sys
from datetime import date
from pathlib import Path

from openpyxl import load_workbook
from sqlalchemy.orm import Session

from app.db import repositorio
from app.db.sesion import crear_motor
from app.domain import tarjeta as dt
from app.domain.dinero import redondear_pesos
from app.domain.fechas import sumar_meses
from app.importers.excel_importer import HOJA_MESES, PRIMER_MES, _numero, guardar, leer_excel
from app.utils import formato


def comparar(ruta: Path, hoy: date, meses: int = 4) -> list[tuple[str, int, int]]:
    """Filas (concepto, excel, app), en pesos."""
    motor = crear_motor("sqlite://")  # en memoria
    guardar(leer_excel(ruta, hoy), motor)
    hoja = load_workbook(ruta, data_only=True)[HOJA_MESES]

    def excel(celda):
        return redondear_pesos(_numero(hoja[celda].value) or 0)

    filas = []
    with Session(motor) as s:
        for i in range(meses):
            anio, mes = sumar_meses(*PRIMER_MES, i)
            r, fila, nombre = repositorio.resumen_del_mes(s, anio, mes, hoy), i + 2, formato.mes(anio, mes)
            for concepto, celda, valor in (
                    ("ahorros", "K", r.ahorros), ("tarjeta", "L", r.tarjeta),
                    ("cuota de manejo", "M", r.cuota_manejo),
                    ("total gastos", "N", r.total_gastos), ("dinero libre", "O", r.dinero_libre)):
                filas.append((f"{nombre} · {concepto}", excel(f"{celda}{fila}"), redondear_pesos(valor)))
        cupo = dt.cupo(repositorio.cargar_compras(s), repositorio.cargar_parametros(s))
        filas.append(("cupo utilizado", excel("C21"), redondear_pesos(cupo.utilizado)))
        filas.append(("cupo disponible", excel("C22"), redondear_pesos(cupo.disponible)))
    return filas


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    print(f"{'Concepto':<36}{'Excel':>14}{'App':>14}{'Diferencia':>14}")
    for concepto, e, a in comparar(Path(sys.argv[1]), date.today()):
        print(f"{concepto:<36}{formato.pesos(e):>14}{formato.pesos(a):>14}"
              f"{formato.pesos(a - e) if a != e else '=':>14}")
