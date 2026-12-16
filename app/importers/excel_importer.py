"""Importa el Excel original. Nunca lo modifica.

    python -m app.importers.excel_importer Cuentas_2.xlsx --dry-run   # solo mostrar
    python -m app.importers.excel_importer Cuentas_2.xlsx             # guardar
"""
import argparse
import sys
from collections import Counter
from dataclasses import dataclass, field, replace
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path

from openpyxl import load_workbook
from sqlalchemy import Engine, select
from sqlalchemy.orm import Session

from app.db import modelos as m
from app.db.sesion import crear_esquema, motor_por_defecto
from app.domain import tarjeta as dt
from app.domain.dinero import redondear_pesos
from app.domain.fechas import sumar_meses
from app.domain.mes import fecha_salario
from app.utils import formato

HOJA_MESES = "Ingresos mensuales"
HOJA_TARJETA = "Tarjeta de credito"
HOJA_AHORROS = "Ahorros programados"
HOJA_PAGOS = "Historial de pagos"
HOJAS = (HOJA_MESES, HOJA_TARJETA, HOJA_AHORROS, HOJA_PAGOS)

PRIMER_MES = (2026, 11)  # fila 2 de "Ingresos mensuales"
COLUMNAS_MES = {
    "C": ("Ingreso 1", "ingreso"), "D": ("Ingreso 2", "ingreso"),
    "E": ("Transporte", "gasto_fijo"), "F": ("YouTube", "gasto_fijo"),
    "G": ("WOM", "gasto_fijo"), "H": ("Casa", "gasto_fijo"),
    "I": ("Agua", "gasto_fijo"), "J": ("Otros gastos", "gasto_fijo"),
}


class ErrorImportacion(Exception):
    pass


@dataclass
class MesImportado:
    anio: int
    mes: int
    valores: dict[str, int]  # nombre de categoría -> valor


@dataclass
class AhorroImportado:
    objetivo: str
    valor_objetivo: int
    fecha_inicio: date | None
    cantidad_meses: int | None
    aporte_inicial: int


@dataclass
class Plan:
    """Todo lo que se va a crear; todavía no hay nada guardado."""
    parametros: dt.Parametros
    hoy: date
    meses: list[MesImportado] = field(default_factory=list)
    compras: list[dt.Compra] = field(default_factory=list)
    ahorros: list[AhorroImportado] = field(default_factory=list)
    advertencias: list[str] = field(default_factory=list)


def _numero(valor) -> Decimal | None:
    if valor is None or valor == "" or isinstance(valor, bool):
        return None
    try:
        # str() evita arrastrar el error binario del float de Excel
        return Decimal(str(valor).removeprefix("="))
    except InvalidOperation:
        return None


def _fecha(valor) -> date | None:
    if isinstance(valor, datetime):
        return valor.date()
    return valor if isinstance(valor, date) else None


def _texto(valor) -> str:
    return "" if valor is None else str(valor).strip()


def leer_excel(ruta: Path, hoy: date, sin_cuotas: str = "omitir", marcar_vencidas: bool = True) -> Plan:
    """`sin_cuotas`: qué hacer con las compras sin número de cuotas ("omitir" o "1")."""
    try:
        valores = load_workbook(ruta, data_only=True)
        formulas = load_workbook(ruta, data_only=False)
    except FileNotFoundError:
        raise ErrorImportacion(f"No existe el archivo {ruta}") from None
    except Exception:  # openpyxl falla de muchas formas con archivos dañados o de otro tipo
        raise ErrorImportacion("El archivo no es un Excel (.xlsx) válido") from None
    faltan = [h for h in HOJAS if h not in valores.sheetnames]
    if faltan:
        raise ErrorImportacion(f"Al Excel le faltan hojas: {', '.join(faltan)}")

    def numero(hoja, celda):
        # si la fórmula no tiene valor calculado (p. ej. "=17250") se usa el literal
        n = _numero(valores[hoja][celda].value)
        return n if n is not None else _numero(formulas[hoja][celda].value)

    adv: list[str] = []
    base = dt.Parametros()

    def parametro(hoja, celda, nombre, defecto):
        n = numero(hoja, celda)
        if n is None:
            adv.append(f"{hoja} {celda}: sin {nombre}; se usa {defecto}")
            return defecto
        return n

    parametros = dt.Parametros(
        tasa_interes_mensual=parametro(HOJA_TARJETA, "W3", "tasa", base.tasa_interes_mensual),
        cuota_manejo_mensual=redondear_pesos(
            parametro(HOJA_TARJETA, "W5", "cuota de manejo", base.cuota_manejo_mensual)),
        cupo_total=redondear_pesos(parametro(HOJA_MESES, "C20", "cupo total", base.cupo_total)))

    plan = Plan(parametros, hoy, advertencias=adv)
    _leer_meses(formulas[HOJA_MESES], numero, plan)
    _leer_compras(valores[HOJA_TARJETA], numero, plan, sin_cuotas)
    _leer_historial(valores[HOJA_PAGOS], plan)
    if marcar_vencidas:
        _marcar_vencidas(plan)
    _leer_ahorros(valores[HOJA_AHORROS], numero, plan)
    return plan


def _leer_meses(hoja, numero, plan: Plan) -> None:
    sin_gastos = []
    fila = 2
    while hoja[f"A{fila}"].value is not None:
        anio, mes = sumar_meses(*PRIMER_MES, fila - 2)
        nombre_mes = formato.mes(anio, mes)
        datos = {}
        for col, (nombre, _) in COLUMNAS_MES.items():
            celda = f"{col}{fila}"
            n = numero(HOJA_MESES, celda)
            if n is not None:
                datos[nombre] = redondear_pesos(n)
            elif hoja[celda].value not in (None, ""):
                plan.advertencias.append(f"{HOJA_MESES} {celda}: valor no numérico, se ignora")
        if not datos:
            plan.advertencias.append(f"{HOJA_MESES} fila {fila} ({nombre_mes}): sin valores, se salta")
        else:
            plan.meses.append(MesImportado(anio, mes, datos))
            if not any(v for c, v in datos.items()
                       if (c, "gasto_fijo") in COLUMNAS_MES.values()):
                sin_gastos.append(nombre_mes)
        # L2 está escrito a mano: la app lo reemplaza por el cálculo
        manual = _numero(hoja[f"L{fila}"].value)
        if manual is not None:
            plan.advertencias.append(
                f"{HOJA_MESES} L{fila} ({nombre_mes}): tarjeta escrita a mano "
                f"({formato.pesos(manual)}); la app usará el valor calculado")
        fila += 1
    if sin_gastos:
        plan.advertencias.append(f"Meses sin gastos fijos en el Excel (su dinero libre "
                                 f"saldrá inflado): {', '.join(sin_gastos)}")


def _leer_compras(hoja, numero, plan: Plan, sin_cuotas: str) -> None:
    for fila in range(4, hoja.max_row + 1):
        nombre = _texto(hoja[f"A{fila}"].value)
        if not nombre:
            continue
        valor, cuotas = numero(HOJA_TARJETA, f"B{fila}"), numero(HOJA_TARJETA, f"C{fila}")
        fecha = _fecha(hoja[f"F{fila}"].value)
        donde = f"{HOJA_TARJETA} fila {fila} («{nombre}»)"
        if valor is None or valor <= 0 or fecha is None:
            plan.advertencias.append(f"{donde}: sin valor o sin fecha de compra, se salta")
            continue
        if cuotas is None:
            if sin_cuotas == "omitir":
                plan.advertencias.append(
                    f"{donde}: {formato.pesos(valor)} sin número de cuotas, no se importa")
                continue
            plan.advertencias.append(f"{donde}: sin número de cuotas, se asume 1")
            cuotas = Decimal(1)
        if cuotas < 1 or cuotas != int(cuotas):
            plan.advertencias.append(f"{donde}: cuotas inválidas ({cuotas}), se salta")
            continue
        if fecha > plan.hoy:
            plan.advertencias.append(f"{donde}: fecha de compra futura ({formato.fecha(fecha)})")
        n = int(cuotas)
        plan.compras.append(dt.Compra(nombre, redondear_pesos(valor), n, fecha,
                                      dt.sugerir_sin_interes(nombre, n)))


def _con_pagos(compra: dt.Compra, *pagos: dt.Pago) -> dt.Compra:
    return replace(compra, pagos=compra.pagos + pagos)


def _leer_historial(hoja, plan: Plan) -> None:
    for fila in range(2, hoja.max_row + 1):
        nombre = _texto(hoja[f"B{fila}"].value)
        if not nombre:
            continue
        donde = f"{HOJA_PAGOS} fila {fila} («{nombre}»)"
        # el Excel busca por nombre sin distinguir mayúsculas
        indices = [i for i, c in enumerate(plan.compras) if c.nombre.lower() == nombre.lower()]
        if not indices:
            plan.advertencias.append(f"{donde}: la compra no existe, se salta")
            continue
        libres = [i for i in indices if dt.cuotas_pendientes(plan.compras[i])]
        if not libres:
            plan.advertencias.append(f"{donde}: FINALIZADO, la compra ya tiene todas sus cuotas")
            continue
        if len(indices) > 1:
            plan.advertencias.append(f"{donde}: hay {len(indices)} compras con ese nombre; "
                                     "se asigna a la primera con cuotas pendientes")
        c = plan.compras[libres[0]]
        plan.compras[libres[0]] = _con_pagos(c, dt.siguiente_pago(c, plan.parametros))


def _marcar_vencidas(plan: Plan) -> None:
    for i, c in enumerate(plan.compras):
        nuevos = dt.pagos_vencidos(c, plan.parametros, plan.hoy)
        if nuevos:
            plan.compras[i] = _con_pagos(c, *nuevos)
            plan.advertencias.append(f"«{c.nombre}»: {len(nuevos)} cuota(s) vencida(s) que no están "
                                     "en el historial se registran como pagadas")


def _leer_ahorros(hoja, numero, plan: Plan) -> None:
    for fila in range(2, hoja.max_row + 1):
        objetivo = _texto(hoja[f"A{fila}"].value)
        if not objetivo:
            continue
        donde = f"{HOJA_AHORROS} fila {fila} («{objetivo}»)"
        valor = numero(HOJA_AHORROS, f"B{fila}")
        if valor is None:
            plan.advertencias.append(f"{donde}: sin valor objetivo, se salta")
            continue
        if valor == 0:
            plan.advertencias.append(f"{donde}: valor objetivo en $ 0")
        meses = numero(HOJA_AHORROS, f"D{fila}")
        aporte = numero(HOJA_AHORROS, f"G{fila}") or Decimal(0)
        plan.ahorros.append(AhorroImportado(
            objetivo, redondear_pesos(valor), _fecha(hoja[f"C{fila}"].value),
            int(meses) if meses and meses > 0 else None, max(0, redondear_pesos(aporte))))


# --- Vista previa --------------------------------------------------------------

def vista_previa(plan: Plan) -> str:
    p, f = plan.parametros, formato
    lineas = ["CONFIGURACIÓN",
              f"  Tasa {p.tasa_interes_mensual * 100:.2f} % · cuota de manejo "
              f"{f.pesos(p.cuota_manejo_mensual)} · cupo {f.pesos(p.cupo_total)}",
              "", f"MESES ({len(plan.meses)})"]
    for x in plan.meses:
        detalle = ", ".join(f"{k} {f.pesos(v)}" for k, v in x.valores.items())
        lineas.append(f"  {f.mes(x.anio, x.mes):<16} {detalle}")
    lineas += ["", f"COMPRAS ({len(plan.compras)}) Y PAGOS ({sum(len(c.pagos) for c in plan.compras)})"]
    for c in plan.compras:
        lineas.append(
            f"  {c.nombre:<24} {f.pesos(c.valor_total):>12}  {c.cuotas:>2} cuota(s) de "
            f"{f.pesos(dt.cuota_mensual(c, p)):>10}  {f.fecha(dt.primer_pago(c, p))} a "
            f"{f.fecha(dt.ultimo_pago(c, p))}  pagadas {dt.cuotas_pagadas(c)}  {dt.estado(c)}")
    lineas += ["", f"AHORROS ({len(plan.ahorros)})"]
    for a in plan.ahorros:
        plazo = (f"{a.cantidad_meses} meses desde {f.fecha(a.fecha_inicio)}"
                 if a.fecha_inicio and a.cantidad_meses else "idea (sin fecha)")
        lineas.append(f"  {a.objetivo:<24} {f.pesos(a.valor_objetivo):>14}  {plazo}"
                      f"  ahorrado {f.pesos(a.aporte_inicial)}")
    lineas += ["", f"ADVERTENCIAS ({len(plan.advertencias)})"]
    lineas += [f"  ! {a}" for a in plan.advertencias]
    return "\n".join(lineas)


# --- Guardar -------------------------------------------------------------------

def _valor_por_defecto(plan: Plan, categoria: str) -> int:
    """El valor más repetido; si ninguno se repite fue algo puntual y queda en 0."""
    conteo = Counter(x.valores[categoria] for x in plan.meses if categoria in x.valores)
    if not conteo:
        return 0
    valor, veces = conteo.most_common(1)[0]
    return valor if veces > 1 else 0


def hay_datos(s: Session) -> bool:
    return any(s.scalar(select(tabla).limit(1)) is not None
               for tabla in (m.Mes, m.Categoria, m.CompraTarjeta, m.Ahorro))


def guardar(plan: Plan, motor: Engine, reemplazar: bool = False) -> None:
    """Guarda todo o nada. Si ya hay datos se niega, salvo que se pida reemplazarlos."""
    crear_esquema(motor)
    with Session(motor) as s, s.begin():
        if reemplazar:
            for tabla in reversed(m.Base.metadata.sorted_tables):
                if tabla is not m.Configuracion.__table__:
                    s.execute(tabla.delete())
        elif hay_datos(s):
            raise ErrorImportacion("La base de datos ya tiene datos; no se importó nada")
        conf = s.get_one(m.Configuracion, 1)
        conf.tasa_interes_mensual = plan.parametros.tasa_interes_mensual
        conf.cuota_manejo_mensual = plan.parametros.cuota_manejo_mensual
        conf.cupo_total_tarjeta = plan.parametros.cupo_total

        categorias = {
            nombre: m.Categoria(nombre=nombre, tipo=tipo,
                                valor_por_defecto=_valor_por_defecto(plan, nombre))
            for nombre, tipo in COLUMNAS_MES.values()}
        s.add_all(categorias.values())
        for x in plan.meses:
            s.add(m.Mes(anio=x.anio, mes=x.mes, fecha_pago_salario=fecha_salario(x.anio, x.mes), movimientos=[
                m.MovimientoMes(categoria=categorias[k], valor=v) for k, v in x.valores.items()]))
        for c in plan.compras:
            s.add(m.CompraTarjeta(
                nombre=c.nombre, valor_total=c.valor_total, cuotas=c.cuotas,
                fecha_compra=c.fecha_compra, sin_interes=bool(c.sin_interes),
                pagos=[m.PagoTarjeta(numero_cuota=x.numero_cuota, fecha_pago=x.fecha_pago,
                                     valor_pagado=x.valor_pagado) for x in c.pagos]))
        for a in plan.ahorros:
            aportes = []
            if a.aporte_inicial:
                aportes = [m.AporteAhorro(fecha=a.fecha_inicio or plan.hoy, valor=a.aporte_inicial)]
            s.add(m.Ahorro(objetivo=a.objetivo, valor_objetivo=a.valor_objetivo,
                           fecha_inicio=a.fecha_inicio, cantidad_meses=a.cantidad_meses,
                           aportes=aportes))


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Importa el Excel de cuentas")
    ap.add_argument("archivo", type=Path)
    ap.add_argument("--dry-run", action="store_true", help="mostrar sin guardar")
    ap.add_argument("--sin-cuotas", choices=["omitir", "1"], default="omitir",
                    help="qué hacer con las compras sin número de cuotas")
    ap.add_argument("--solo-historial", action="store_true",
                    help="no marcar como pagadas las cuotas vencidas")
    ap.add_argument("--hoy", type=date.fromisoformat, default=date.today(), help="AAAA-MM-DD")
    op = ap.parse_args(argv)
    try:
        plan = leer_excel(op.archivo, op.hoy, op.sin_cuotas, not op.solo_historial)
        print(vista_previa(plan))
        if op.dry_run:
            print("\nSimulación: no se guardó nada.")
        else:
            guardar(plan, motor_por_defecto())
            print("\nImportación guardada.")
    except ErrorImportacion as e:
        print(f"\nError: {e}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
