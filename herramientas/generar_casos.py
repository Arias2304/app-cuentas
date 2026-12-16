"""Crea pruebas/casos.json con cálculos de la app de Python (rama main) sobre datos inventados al azar.

Uso, desde la carpeta de la app de Python:  python pwa/herramientas/generar_casos.py
"""
import json
import random
import sys
from datetime import date, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from app.domain import ahorros as da, mes as dm, proyeccion as dp, salario as ds, tarjeta as dt  # noqa: E402
from app.domain.dinero import redondear_pesos as r  # noqa: E402
from decimal import Decimal  # noqa: E402

R = random.Random(2026)
f = lambda d: d.isoformat() if d else None
casos = []
for _ in range(250):
    hoy = date(2026, 1, 1) + timedelta(days=R.randrange(900))
    p = dt.Parametros(Decimal(R.choice(["0.0212", "0.018", "0.025", "0"])), R.choice([0, 12345, 20000]),
                      R.choice([1000000, 5000000]), R.randint(1, 31), R.choice([5, 15, 28, 29, 30, 31]))
    compras = []
    for i in range(R.randint(0, 5)):
        c = dt.Compra(f"c{i}", R.randint(1000, 3000000), R.randint(1, 36), hoy - timedelta(days=R.randint(-40, 500)), R.random() < .3)
        pagadas = sorted(R.sample(range(1, c.cuotas + 1), R.randint(0, c.cuotas)))
        compras.append(dt.Compra(c.nombre, c.valor_total, c.cuotas, c.fecha_compra, c.sin_interes,
                                 tuple(dt.pago_de_cuota(c, n, p) for n in pagadas)))
    ahorros = []
    for i in range(R.randint(0, 3)):
        ini = hoy - timedelta(days=R.randint(-60, 300))
        ahorros.append(da.Ahorro(f"a{i}", R.randint(0, 5000000), R.choice([ini, ini, ini, None]), R.choice([None, 1, 3, 7, 12]),
                                 tuple(da.Aporte(ini + timedelta(days=R.randint(-40, 200)), R.randint(1, 400000)) for _ in range(R.randint(0, 4)))))
    conocidos = {}
    for k in range(-2, 5):
        if R.random() < .5:
            d = {1: R.randint(0, 3000000), 2: R.randint(0, 500000)}
            x = dm.sumar_meses(hoy.year, hoy.month, k)
            conocidos[x] = dp.Movimientos(sum(d.values()), R.randint(0, 2000000), R.choice([0, 100000]), R.choice([0, 70000]), d)
    cambios = {1: [ds.Cambio(*dm.sumar_meses(hoy.year, hoy.month, n), R.randint(1000000, 4000000)) for n in R.sample(range(-3, 10), R.randint(0, 3))]}
    defecto = dp.Movimientos(900000, 300000, detalle_ingresos={1: 900000})
    proy = dp.proyectar(hoy.year, hoy.month, 12, conocidos, defecto, ahorros, compras, p, hoy, cambios)
    cobro, t = dt.proximo_cobro(compras, p, hoy)
    anio, mes = dm.sumar_meses(hoy.year, hoy.month, R.randint(-3, 8))
    casos.append({
        "hoy": f(hoy), "anio": anio, "mes": mes,
        "p": {"tasa": float(p.tasa_interes_mensual), "cuotaManejo": p.cuota_manejo_mensual, "cupo": p.cupo_total,
              "diaCorte": p.dia_corte, "diaPago": p.dia_pago, "diaSalario": 30, "usoSalario": "siguiente"},
        "compras": [{"nombre": c.nombre, "valor": c.valor_total, "cuotas": c.cuotas, "fecha": f(c.fecha_compra), "sinInteres": c.sin_interes,
                     "pagos": [{"n": x.numero_cuota, "fecha": f(x.fecha_pago), "valor": x.valor_pagado} for x in c.pagos]} for c in compras],
        "ahorros": [{"objetivo": a.objetivo, "valor": a.valor_objetivo, "inicio": f(a.fecha_inicio), "meses": a.cantidad_meses,
                     "aportes": [{"fecha": f(x.fecha), "valor": x.valor} for x in a.aportes]} for a in ahorros],
        "conocidos": {f"{a}-{m:02}": {"ingresos": x.ingresos, "gastos": x.gastos_fijos, "ingresosExtra": x.ingresos_extra,
                                      "gastosExtra": x.gastos_extra, "detalle": x.detalle_ingresos} for (a, m), x in conocidos.items()},
        "cambios": {k: [{"anio": c.anio, "mes": c.mes, "valor": c.valor} for c in v] for k, v in cambios.items()},
        "esperado": {
            "compras": [[r(dt.cuota_mensual(c, p)), r(dt.costo_intereses(c, p)), f(dt.primer_pago(c, p)), f(dt.ultimo_pago(c, p)),
                         r(dt.deuda_pendiente(c, p)), r(dt.saldo_capital(c, p)), dt.estado(c).value, len(dt.pagos_vencidos(c, p, hoy))] for c in compras],
            "cupo": r(dt.cupo_en_mes(compras, p, anio, mes, hoy).disponible), "alerta": dt.cupo(compras, p).alerta or "",
            "cobro": [f(cobro), r(t.total_a_pagar), r(t.pendiente)], "fin": f(dp.fin_de_tarjeta(compras, p)),
            "ahorros": [[f(da.fecha_finalizacion(a)), da.dinero_ahorrado(a), da.dinero_pendiente(a),
                         [[x.anio, x.mes, r(x.planeado), x.aportado, x.cerrado] for x in da.plan(a, hoy)]] for a in ahorros],
            "proyeccion": [[x.anio, x.mes, r(x.resumen.ingresos), r(x.resumen.gastos_fijos), r(x.resumen.ahorros),
                            r(x.resumen.total_tarjeta), r(x.resumen.dinero_libre), x.estimado, x.sin_gastos] for x in proy]}})
destino = Path(__file__).resolve().parents[1] / "pruebas" / "casos.json"
destino.write_text(json.dumps(casos, separators=(",", ":")), encoding="utf-8")
print(len(casos), "casos,", destino.stat().st_size // 1024, "KB")
