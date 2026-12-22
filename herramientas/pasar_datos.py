"""Crea una copia para la PWA con las cuentas de la app de Python (rama main).

Uso, desde la carpeta de la app de Python:  .venv\\Scripts\\python.exe pwa\\herramientas\\pasar_datos.py
Deja el archivo en data/cuentas-para-celular.json (esa carpeta nunca se sube) y no modifica la base.
"""
import json
import sqlite3
import sys
from datetime import date
from pathlib import Path

DATOS = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parents[2] / "data"


def main() -> None:
    con = sqlite3.connect((DATOS / "cuentas.db").resolve().as_uri() + "?mode=ro", uri=True)
    con.row_factory = sqlite3.Row

    def filas(tabla, orden="id"):
        return [dict(x) for x in con.execute(f"SELECT * FROM {tabla} ORDER BY {orden}")]

    conf, movimientos, extras = filas("configuracion")[0], filas("movimientos_mes"), filas("extras_mes")
    pagos, aportes = filas("pagos_tarjeta"), filas("aportes_ahorro")
    hoy = date.today().isoformat()
    copia = {
        "version": 1, "tema": "mascotas-todos", "creado": hoy, "ultimaCopia": None, "pagosHasta": conf["pagos_automaticos_hasta"],
        "conf": {"tasa": float(conf["tasa_interes_mensual"]), "cuotaManejo": conf["cuota_manejo_mensual"],
                 "cupo": conf["cupo_total_tarjeta"], "diaCorte": conf["dia_corte_compras"], "diaPago": conf["dia_pago_tarjeta"],
                 "diaSalario": 30, "usoSalario": "siguiente", "conTarjeta": True},
        "categorias": [{"id": c["id"], "nombre": c["nombre"], "tipo": c["tipo"], "valor": c["valor_por_defecto"],
                        "activa": bool(c["activa"])} for c in filas("categorias")],
        "cambios": [{"id": c["id"], "cat": c["categoria_id"], "anio": c["anio"], "mes": c["mes"], "valor": c["valor"]}
                    for c in filas("cambios_valor")],
        "meses": {f"{x['anio']}-{x['mes']:02}": {
            "fechaSalario": x["fecha_pago_salario"] or "",
            "mov": {str(y["categoria_id"]): y["valor"] for y in movimientos if y["mes_id"] == x["id"]},
            "extras": [{"id": y["id"], "tipo": y["tipo"], "nombre": y["nombre"], "valor": y["valor"]}
                       for y in extras if y["mes_id"] == x["id"]]} for x in filas("meses", "anio, mes")},
        "compras": [{"id": c["id"], "nombre": c["nombre"], "valor": c["valor_total"], "cuotas": c["cuotas"],
                     "fecha": c["fecha_compra"], "sinInteres": bool(c["sin_interes"]), "notas": c["notas"],
                     "pagos": [{"n": y["numero_cuota"], "fecha": y["fecha_pago"], "valor": y["valor_pagado"]}
                               for y in pagos if y["compra_id"] == c["id"]]} for c in filas("compras_tarjeta")],
        "ahorros": [{"id": a["id"], "objetivo": a["objetivo"], "valor": a["valor_objetivo"], "inicio": a["fecha_inicio"],
                     "meses": a["cantidad_meses"],
                     "aportes": [{"id": y["id"], "fecha": y["fecha"], "valor": y["valor"]}
                                 for y in aportes if y["ahorro_id"] == a["id"]]} for a in filas("ahorros")],
    }
    destino = DATOS / "cuentas-para-celular.json"
    destino.write_text(json.dumps(copia, ensure_ascii=False), encoding="utf-8")
    print(f"Listo: {destino}")


if __name__ == "__main__":
    main()
