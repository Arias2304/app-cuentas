import assert from "node:assert/strict";
import test from "node:test";
import * as b from "../js/datos.js";
import { deuda } from "../js/dominio.js";

const HOY = "2026-12-06";
const RESPUESTAS = { tema: "claro", salario: "2.000.000", diaSalario: "30", usoSalario: "siguiente", "g-casa": "450.000", "g-mercado": "",
  conTarjeta: "on", tasa: "2,12", cuotaManejo: "10.000", cupo: "3.000.000", diaCorte: "15", diaPago: "30" };
const COMPRA = { nombre: "Teclado", valor: "900.000", cuotas: "3", fecha: "2026-11-01", sinInteres: true };
const listo = () => b.empezar(RESPUESTAS, HOY);

test("bienvenida crea el mes con lo respondido", () => {
  const d = listo(), p = b.panel(d, 2026, 12, HOY);
  assert.deepEqual([p.ingresos.length, p.gastos.length, p.resumen.libre, d.conf.tasa, p.fechaSalario], [1, 1, 1550000, 0.0212, "2026-11-30"]);
  assert.throws(() => b.empezar({ ...RESPUESTAS, salario: "" }, HOY), /recibes/);
  const sin = b.empezar({ ...RESPUESTAS, conTarjeta: undefined }, HOY);
  assert.equal(b.usaTarjeta(sin), false);
});

test("compras, cuotas y pagos automáticos", () => {
  const d = listo(), n = b.guardarCompra(d, null, COMPRA);
  let p = b.panel(d, 2026, 12, HOY); // lo del 30 de noviembre se paga con la plata de diciembre
  assert.deepEqual([p.cuotas[0].n, p.resumen.tarjeta, p.resumen.libre, p.cupo.disponible], [1, 310000, 1240000, 2100000]);
  assert.equal(b.vencidas(d, HOY), 1);
  b.marcarCuota(d, n, 1, true);
  b.marcarCuota(d, n, 1, true);
  assert.equal(d.compras[0].pagos.length, 1);
  assert.equal(b.pagarAutomatico(d, "2026-12-30"), true);
  assert.equal(d.compras[0].pagos.length, 2);
  b.marcarCuota(d, n, 2, false);
  assert.equal(b.pagarAutomatico(d, "2026-12-30"), false);
  b.pagarAutomatico(d, "2026-12-31");
  assert.equal(deuda(d.compras[0], d.conf), 600000); // el pago quitado no vuelve
  b.marcarCuota(d, n, 3, true);
  assert.throws(() => b.guardarCompra(d, n, { ...COMPRA, cuotas: "2" }), /cuota 3/);
  assert.throws(() => b.guardarCompra(d, null, { ...COMPRA, cuotas: "37" }), /cuotas/);
  assert.throws(() => b.guardarTarjeta(d, {}), /compras/);
  b.borrarCompra(d, n);
  assert.equal(d.compras.length, 0);
});

test("extras de un solo mes no pasan al siguiente", () => {
  const d = listo();
  b.agregarExtra(d, 2026, 12, { tipo: "ingreso", nombre: " Prima ", valor: "500.000" });
  assert.equal(b.panel(d, 2026, 12, HOY).resumen.ingresos, 2500000);
  b.crearMes(d, 2027, 1);
  assert.equal(b.panel(d, 2027, 1, HOY).resumen.ingresos, 2000000);
  assert.deepEqual(b.proyeccion(d, HOY).meses.slice(0, 3).map((x) => x.ingresos), [2500000, 2000000, 2000000]);
});

test("cambio de salario rige desde su mes y se puede deshacer", () => {
  const d = listo();
  [1, 2, 3].forEach((m) => b.crearMes(d, 2027, m));
  b.registrarCambio(d, { cat: 1, fecha: "2027-01-30", valor: "2.500.000" });
  const salarios = () => [1, 2, 3].map((m) => d.meses[`2027-0${m}`].mov[1]);
  assert.deepEqual(salarios(), [2000000, 2500000, 2500000]);
  b.guardarMovimiento(d, 2027, 3, 1, "1.000.000");
  b.eliminarCambio(d, d.cambios[0].id);
  assert.deepEqual(salarios(), [2000000, 2000000, 1000000]);
});

test("ahorros: marcar, reajustar y quitar", () => {
  const d = listo(), n = b.guardarAhorro(d, null, { objetivo: "Curso", valor: "700.000", inicio: "2026-12-01", meses: "2" });
  b.marcarAporte(d, n, 2026, 12, true, HOY);
  assert.deepEqual(d.ahorros[0].aportes.map((x) => [x.valor, x.fecha]), [[350000, HOY]]);
  b.ponerAporte(d, n, 2026, 12, 200000, HOY);
  assert.equal(b.panel(d, 2027, 1, HOY).resumen.ahorros, 500000);
  b.marcarAporte(d, n, 2026, 12, false, HOY);
  assert.equal(d.ahorros[0].aportes.length, 0);
});

test("eliminar un gasto conserva la historia", () => {
  const d = listo();
  b.crearMes(d, 2027, 1);
  b.eliminarCategoria(d, 2, 2027, 1);
  assert.equal(b.panel(d, 2026, 12, HOY).resumen.gastos, 450000);
  assert.equal(b.panel(d, 2027, 1, HOY).gastos.length, 0);
  b.guardarCategoria(d, null, { nombre: "arriendo o casa", valor: "1", tipo: "gasto_fijo" });
  assert.equal(d.categorias.length, 2);
  assert.throws(() => b.guardarCategoria(d, null, { nombre: "SALARIO", valor: "1", tipo: "ingreso" }), /Ya existe/);
});

test("la copia se restaura igual y rechaza archivos dañados", () => {
  const d = listo(), n = b.guardarCompra(d, null, COMPRA);
  b.marcarCuota(d, n, 1, true);
  b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "100" });
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  const malas = [(x) => { x.compras[0].valor = "<b>"; }, (x) => { x.compras[0].pagos.push(x.compras[0].pagos[0]); }, (x) => { x.meses["2026-13"] = {}; },
    (x) => { x.meses["2026-12"].mov[99] = 1; }, (x) => { x.categorias = null; }, (x) => { delete x.conf; }, (x) => { x.ahorros = [null]; }, (x) => { x.version = 2; }];
  for (const romper of malas) { const x = structuredClone(d); romper(x); assert.throws(() => b.leerCopia(JSON.stringify(x)), (e) => e.constructor.name === "Aviso"); }
  for (const t of ["", "null", "[]", "{}"]) assert.throws(() => b.leerCopia(t));
});
