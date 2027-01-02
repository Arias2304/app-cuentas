import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as d from "../js/dominio.js";
import { leerFecha, leerPesos, pesos, puntuar, redondear as r } from "../js/formato.js";

const casos = JSON.parse(readFileSync(new URL("casos.json", import.meta.url)));
const DEFECTO = { ingresos: 900000, gastos: 300000, ingresosExtra: 0, gastosExtra: 0, detalle: { 1: 900000 } };

// La app de Python no suma lo atrasado al mes de hoy: se compara sin eso.
// La app de Python no contempla el pago antes que el corte: esos casos se prueban aparte
test("da lo mismo que la app de Python en casos al azar", () => {
  casos.filter((x) => x.p.diaPago > x.p.diaCorte).forEach(({ hoy, p, compras, ahorros, conocidos, cambios, anio, mes, esperado }, i) => {
    const t = d.proximoCobro(compras, p, hoy);
    const obtenido = {
      compras: compras.map((c) => [r(d.cuotaMensual(c, p)), r(d.costoIntereses(c, p)), d.fechaCuota(c, 1, p), d.fechaCuota(c, c.cuotas, p),
        r(d.deuda(c, p)), r(d.saldoCapital(c, p)), d.estado(c), d.pagosVencidos(c, p, hoy).length]),
      cupo: r(d.cupoEnMes(compras, p, anio, mes, hoy).disponible), alerta: d.cupo(compras, p, hoy).alerta,
      cobro: [t.fecha, r(t.aPagar), r(t.pendiente)], fin: d.finDeTarjeta(compras, p),
      ahorros: ahorros.map((a) => [d.finAhorro(a), d.ahorrado(a), d.faltaAhorrar(a),
        d.planAhorro(a, hoy).map((x) => [x.anio, x.mes, r(x.planeado), x.aportado, x.cerrado])]),
      proyeccion: d.proyectar(...d.partes(hoy).slice(0, 2), 12, conocidos, DEFECTO, ahorros, compras, p, hoy, cambios)
        .map((x) => [x.anio, x.mes, r(x.ingresos), r(x.gastos), r(x.ahorros), r(x.tarjeta - x.atrasado), r(x.libre + x.atrasado), x.estimado, x.sinGastos]),
    };
    assert.deepEqual(obtenido, esperado, `caso ${i}`);
  });
});

test("corte 25 y pago 17: se paga el mes siguiente al corte", () => {
  const p = { tasa: 0.02, cuotaManejo: 10000, cupo: 1e6, diaCorte: 25, diaPago: 17, pagos: [{ dia: 15, adelanto: 0 }, { dia: 30, adelanto: 1 }] };
  const primera = (fecha) => d.fechaCuota({ fecha }, 1, p);
  assert.deepEqual(["2026-12-25", "2026-12-26", "2026-11-26", "2026-12-10"].map(primera), ["2027-01-17", "2027-02-17", "2027-01-17", "2027-01-17"]);
  assert.deepEqual(d.cicloDePago(2027, 1, p), { desde: "2026-11-26", hasta: "2026-12-25", pago: "2027-01-17" });
  assert.deepEqual(d.cicloDePago(2027, 3, { diaCorte: 30, diaPago: 16 }), { desde: "2027-01-31", hasta: "2027-02-28", pago: "2027-03-16" });
  assert.deepEqual(d.cicloDePago(2027, 3, { diaCorte: 15, diaPago: 30 }), { desde: "2027-02-16", hasta: "2027-03-15", pago: "2027-03-30" });
  assert.deepEqual([d.salarioDeTarjeta(p).dia, d.mesDeCobro(2027, 1, p)], [15, [2027, 1]]);
  const compra = (id, valor, cuotas, fecha, pagos = []) => ({ id, nombre: `c${id}`, valor, cuotas, fecha, sinInteres: true, pagos });
  const compras = [compra(1, 300000, 3, "2026-12-10"), compra(2, 50000, 1, "2026-12-26"), compra(3, 200000, 2, "2026-11-20", [{ n: 1, fecha: "2026-12-17", valor: 100000 }])];
  assert.deepEqual(d.pagosPorMes(compras, p, "2026-12-26").map((x) => [x.fecha, x.total, x.cuotas.map((c) => c.id)]),
    [["2027-01-17", 210000, [1, 3]], ["2027-02-17", 160000, [1, 2]], ["2027-03-17", 110000, [1]]]);
  assert.equal(d.proximoCobro(compras, p, "2026-12-26").aPagar, 210000);
});

test("ningún pago cae antes de la compra ni fuera de su ciclo", () => {
  for (let diaCorte = 1; diaCorte <= 31; diaCorte++) for (let diaPago = 1; diaPago <= 31; diaPago++) for (let i = 0; i < 366; i += 5) {
    const p = { diaCorte, diaPago }, fecha = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), f = d.fechaCuota({ fecha }, 1, p);
    const c = d.cicloDePago(...d.partes(f).slice(0, 2), p);
    assert.ok(f >= fecha && c.pago === f && c.desde <= fecha && fecha <= c.hasta, `${diaCorte}/${diaPago} ${fecha} ${f} ${JSON.stringify(c)}`);
  }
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
