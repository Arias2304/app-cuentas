import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as d from "../js/dominio.js";
import { leerFecha, leerPesos, pesos, puntuar, redondear as r } from "../js/formato.js";

const casos = JSON.parse(readFileSync(new URL("casos.json", import.meta.url)));
const DEFECTO = { ingresos: 900000, gastos: 300000, ingresosExtra: 0, gastosExtra: 0, detalle: { 1: 900000 } };

test("da lo mismo que la app de Python en 250 casos al azar", () => {
  casos.forEach(({ hoy, p, compras, ahorros, conocidos, cambios, anio, mes, esperado }, i) => {
    const t = d.proximoCobro(compras, p, hoy);
    const obtenido = {
      compras: compras.map((c) => [r(d.cuotaMensual(c, p)), r(d.costoIntereses(c, p)), d.fechaCuota(c, 1, p), d.fechaCuota(c, c.cuotas, p),
        r(d.deuda(c, p)), r(d.saldoCapital(c, p)), d.estado(c), d.pagosVencidos(c, p, hoy).length]),
      cupo: r(d.cupoEnMes(compras, p, anio, mes, hoy).disponible), alerta: d.cupo(compras, p, hoy).alerta,
      cobro: [t.fecha, r(t.aPagar), r(t.pendiente)], fin: d.finDeTarjeta(compras, p),
      ahorros: ahorros.map((a) => [d.finAhorro(a), d.ahorrado(a), d.faltaAhorrar(a),
        d.planAhorro(a, hoy).map((x) => [x.anio, x.mes, r(x.planeado), x.aportado, x.cerrado])]),
      proyeccion: d.proyectar(...d.partes(hoy).slice(0, 2), 12, conocidos, DEFECTO, ahorros, compras, p, hoy, cambios)
        .map((x) => [x.anio, x.mes, r(x.ingresos), r(x.gastos), r(x.ahorros), r(x.tarjeta), r(x.libre), x.estimado, x.sinGastos]),
    };
    assert.deepEqual(obtenido, esperado, `caso ${i}`);
  });
});

test("salario que se gasta el mismo mes", () => {
  const p = { pagos: [{ dia: 15, adelanto: 0 }], diaPago: 30 };
  assert.equal(d.fechaSalario(2027, 2, p.pagos[0]), "2027-02-15");
  assert.deepEqual(d.mesQuePaga("2027-01-15", p.pagos[0]), [2027, 1]);
  assert.deepEqual(d.mesDeCobro(2027, 1, p), [2027, 1]);
});

test("salario que se gasta dos meses después", () => {
  const p = { pagos: [{ dia: 30, adelanto: 2 }], diaPago: 30 };
  assert.equal(d.fechaSalario(2027, 2, p.pagos[0]), "2026-12-30");
  assert.deepEqual(d.mesQuePaga("2026-12-30", p.pagos[0]), [2027, 2]);
  assert.deepEqual(d.mesDeCobro(2027, 2, p), [2026, 12]);
  assert.deepEqual(d.mesDeCobro(2027, 2, { ...p, diaPago: 5 }), [2027, 1]); // el cobro siguiente al salario
  assert.equal(d.proximoSalario(31, "2027-02-10"), "2027-02-28");
});

test("con quincenas la tarjeta se paga con la última que llegó", () => {
  const p = (diaPago) => ({ pagos: [{ dia: 15, adelanto: 0 }, { dia: 30, adelanto: 1 }], diaPago });
  assert.deepEqual(d.mesDeCobro(2027, 2, p(30)), [2027, 1]); // con la del 30 de enero, que es de febrero
  assert.deepEqual(d.mesDeCobro(2027, 2, p(20)), [2027, 2]); // con la del 15 de febrero
  assert.deepEqual(d.mesDeCobro(2027, 2, p(5)), [2027, 2]); // con la del 30 de enero
});

test("dinero y fechas", () => {
  assert.equal(pesos(-1234567.5), "-$ 1.234.568");
  assert.equal(leerPesos("$ 1.234.567"), 1234567);
  assert.equal(leerPesos(""), 0);
  assert.deepEqual(["", "1", "1400", "1.4000", "1.400.0000", "1.40", "$ 1.400.000,00", "007", "0", "x"].map(puntuar), ["", "1", "1.400", "14.000", "14.000.000", "140", "1.400.000", "7", "0", ""]);
  for (const malo of ["12,5", "1.23", "-5", "x"]) assert.throws(() => leerPesos(malo));
  assert.equal(leerFecha("2027-02-28"), "2027-02-28");
  for (const mala of ["2027-02-29", "", "1999-01-01", "x"]) assert.equal(leerFecha(mala), null);
  assert.ok(d.sugerirSinInteres("Teclado MercadoLibre", 9) && d.sugerirSinInteres("x", 1) && !d.sugerirSinInteres("x", 2));
});
