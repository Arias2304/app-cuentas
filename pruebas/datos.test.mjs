import assert from "node:assert/strict";
import test from "node:test";
import * as b from "../js/datos.js";
import * as dom from "../js/dominio.js";

const HOY = "2026-12-06";
const RESPUESTAS = { tema: "dulce", frecuencia: "mensual", "valor-mensual-0": "2.000.000", "dia-mensual-0": "30", "mes-mensual-0": "1", "anio-mensual-0": "2027", "g-casa": "450.000", "g-mercado": "",
  conTarjeta: "on", tasa: "2,12", cuotaManejo: "10.000", cupo: "3.000.000", diaCorte: "15", diaPago: "30" };
const COMPRA = { nombre: "Teclado", valor: "900.000", cuotas: "3", fecha: "2026-11-01", sinInteres: true };
const listo = () => b.empezar(RESPUESTAS, HOY);

test("bienvenida crea el mes con lo respondido", () => {
  const d = listo(), p = b.panel(d, 2026, 12, HOY);
  assert.deepEqual([p.ingresos.length, p.gastos.length, p.resumen.libre, d.conf.tasa, p.fechas], [1, 1, 1550000, 0.0212, ["2026-11-30"]]);
  assert.throws(() => b.empezar({ ...RESPUESTAS, "valor-mensual-0": "" }, HOY), /recibes/);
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
  assert.equal(dom.deuda(d.compras[0], d.conf), 600000); // el pago quitado no vuelve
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
  b.guardarFijo(d, 1, { nombre: "Salario", valor: "2.500.000", desde: "2027-02" });
  const salarios = () => [1, 2, 3].map((m) => d.meses[`2027-0${m}`].mov[1]);
  assert.deepEqual(salarios(), [2000000, 2500000, 2500000]);
  b.guardarMovimiento(d, 2027, 3, 1, "1.000.000");
  b.eliminarCambio(d, d.cambios[0].id);
  assert.deepEqual(salarios(), [2000000, 2000000, 1000000]);
});

test("un gasto cambia desde el mes elegido, también en la proyección", () => {
  const d = listo(), casa = () => [1, 2, 3].map((m) => d.meses[`2027-0${m}`]?.mov[2]);
  [1, 2].forEach((m) => b.crearMes(d, 2027, m));
  b.guardarFijo(d, 2, { nombre: "Arriendo o casa", valor: "500.000", desde: "2027-02" });
  assert.deepEqual(casa(), [450000, 500000, undefined]);
  b.guardarFijo(d, 2, { nombre: "Arriendo o casa", valor: "600.000", desde: "2027-04" });
  assert.deepEqual(b.proyeccion(d, HOY).meses.slice(0, 5).map((x) => x.gastos), [450000, 450000, 500000, 500000, 600000]);
  b.crearMes(d, 2027, 3);
  assert.equal(casa()[2], 500000);
});

test("cambiar solo el nombre no toca los valores", () => {
  const d = listo();
  b.crearMes(d, 2027, 1);
  b.guardarMovimiento(d, 2027, 1, 2, "9");
  b.guardarFijo(d, 2, { nombre: "Arriendo", valor: "450.000", desde: "2026-12" });
  assert.deepEqual([d.categorias[1].nombre, d.meses["2027-01"].mov[2], d.cambios.length], ["Arriendo", 9, 0]);
});

test("agregar un gasto lo pone desde el mes elegido", () => {
  const d = listo();
  [1, 2].forEach((m) => b.crearMes(d, 2027, m));
  const n = b.guardarFijo(d, null, { tipo: "gasto_fijo", nombre: "Internet", valor: "80.000", desde: "2027-01" });
  assert.deepEqual(["2026-12", "2027-01", "2027-02"].map((k) => d.meses[k].mov[n]), [undefined, 80000, 80000]);
  assert.deepEqual(b.fijos(d, "gasto_fijo", HOY).filas.map((x) => [x.nombre, x.valor, x.proximo?.valor]), [["Arriendo o casa", 450000, undefined], ["Internet", 0, 80000]]);
  for (const malo of [{ desde: "" }, { desde: "2027-13" }, { valor: "" }, { valor: "1,5" }, { nombre: " " }])
    assert.throws(() => b.guardarFijo(d, n, { nombre: "Internet", valor: "1", desde: "2027-01", ...malo }));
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

test("el mes y el año elegidos definen cuántos meses después se gasta el pago", () => {
  const con = (dia, mes, anio) => b.empezar({ ...RESPUESTAS, "dia-mensual-0": dia, "mes-mensual-0": mes, "anio-mensual-0": anio }, HOY).conf.pagos[0].adelanto; // HOY es 6 de diciembre
  assert.deepEqual([con("30", "12", "2026"), con("30", "1", "2027"), con("30", "2", "2027"), con("5", "1", "2027"), con("5", "2", "2027")], [0, 1, 2, 0, 1]);
  assert.equal(con("30", "1", "2026"), 0); // ya pasó: se gasta en su mismo mes
  assert.throws(() => con("30", "12", "2027"), /más de un año/);
  assert.throws(() => con("30", "13", "2027"), /mes/);
});

const QUINCENAS = { frecuencia: "quincenal", "valor-quincenal-0": "900.000", "valor-quincenal-1": "1.100.000", "dia-quincenal-0": "15", "mes-quincenal-0": "12", "anio-quincenal-0": "2026", "dia-quincenal-1": "30", "mes-quincenal-1": "1", "anio-quincenal-1": "2027" };

test("quincenas: cada una con su valor, su día y su mes", () => {
  const d = b.empezar({ ...RESPUESTAS, ...QUINCENAS }, HOY), p = b.panel(d, 2026, 12, HOY);
  assert.deepEqual(p.ingresos.map((x) => [x.nombre, x.valor]), [["Pago del 15", 900000], ["Pago del 30", 1100000]]);
  assert.deepEqual([p.resumen.ingresos, p.fechas], [2000000, ["2026-12-15", "2026-11-30"]]);
  for (const m of [1, 2, 3]) b.crearMes(d, 2027, m);
  b.registrarCambio(d, p.ingresos[0].id, 2027, 1, 1000000);
  b.registrarCambio(d, p.ingresos[1].id, 2027, 2, 1200000);
  assert.deepEqual([1, 2, 3].map((m) => b.panel(d, 2027, m, HOY).resumen.ingresos), [2100000, 2200000, 2200000]);
  assert.throws(() => b.empezar({ ...RESPUESTAS, ...QUINCENAS, "dia-quincenal-0": "31" }, HOY), /primera quincena/);
  assert.throws(() => b.empezar({ ...RESPUESTAS, ...QUINCENAS, "valor-quincenal-1": "" }, HOY), /cada quincena/);
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
});

test("pasar de mensual a quincenal y volver no cambia los meses anteriores", () => {
  const d = listo(), ingresos = () => b.proyeccion(d, HOY).meses.slice(0, 3).map((x) => x.ingresos);
  b.crearMes(d, 2027, 1);
  b.guardarSalario(d, { ...QUINCENAS, "valor-quincenal-0": "1.500.000" }, HOY);
  assert.deepEqual(ingresos(), [2000000, 2600000, 2600000]);
  assert.deepEqual(b.panel(d, 2027, 1, HOY).fechas, ["2027-01-15", "2026-12-30"]);
  assert.deepEqual(b.panel(d, 2026, 12, HOY).ingresos.map((x) => x.nombre), ["Salario"]);
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  b.guardarSalario(d, { ...RESPUESTAS, "valor-mensual-0": "2.500.000" }, HOY);
  assert.deepEqual(ingresos(), [2000000, 2500000, 2500000]);
  assert.deepEqual(b.ingresosFijos(d).map((x) => x.nombre), ["Salario"]);
  b.guardarSalario(d, { ...RESPUESTAS, "dia-mensual-0": "28" }, HOY); // sin cambiar la frecuencia no se toca el valor
  assert.deepEqual([ingresos(), d.meses["2027-01"].fechas], [[2000000, 2500000, 2500000], ["2026-12-28"]]);
});

test("se puede poner un pago que ya llegó para llevar las cuentas de este mes", () => {
  const hoy = "2026-12-18", f = { ...QUINCENAS, "valor-quincenal-0": "1.400.000", "valor-quincenal-1": "1.500.000" }; // el 15 ya pasó
  const d = b.empezar(RESPUESTAS, hoy);
  b.crearMes(d, 2026, 11);
  b.guardarSalario(d, f, hoy);
  const p = b.panel(d, 2026, 12, hoy);
  assert.deepEqual([p.ingresos.map((x) => x.valor), p.fechas], [[1400000, 1500000], ["2026-12-15", "2026-11-30"]]);
  assert.equal(b.panel(d, 2026, 11, hoy).resumen.ingresos, 2000000); // los anteriores no cambian
  assert.deepEqual(b.proyeccion(d, hoy).meses.slice(0, 3).map((x) => x.ingresos), [2900000, 2900000, 2900000]);
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  const viejo = b.empezar({ ...RESPUESTAS, ...f, "mes-quincenal-0": "10" }, hoy); // desde la bienvenida
  assert.deepEqual(Object.keys(viejo.meses), ["2026-10", "2026-12"]);
  assert.equal(b.panel(viejo, 2026, 10, hoy).resumen.libre, 2900000 - 450000);
});

test("día a día: va en el mes de su fecha, se corrige y se borra", () => {
  const d = listo();
  const k = b.anotar(d, null, { tipo: "gasto", valor: "25.000", cat: "comida", nota: " Almuerzo ", fecha: "2026-12-05" });
  assert.equal(k, "2026-12");
  let p = b.panel(d, 2026, 12, HOY);
  assert.deepEqual([p.resumen.libre, p.gastosExtra[0].nombre, p.gastosExtra[0].cat], [1525000, "Almuerzo", "comida"]);
  b.anotar(d, null, { tipo: "ingreso", valor: "100.000", cat: "joyas", fecha: "2026-12-06" }); // categoría que no existe → otro
  p = b.panel(d, 2026, 12, HOY);
  assert.deepEqual([p.resumen.libre, p.ingresosExtra[0].cat, b.nombreAnotado(p.ingresosExtra[0])], [1625000, "otro", "Otro"]);
  const n = p.gastosExtra[0].id;
  b.anotar(d, n, { tipo: "gasto", valor: "30.000", cat: "salidas", nota: "", fecha: "2027-01-02" }); // pasa a enero, que se crea solo
  assert.equal(b.panel(d, 2026, 12, HOY).gastosExtra.length, 0);
  p = b.panel(d, 2027, 1, HOY);
  assert.deepEqual([p.existe, p.gastosExtra[0].id, p.gastosExtra[0].valor, b.nombreAnotado(p.gastosExtra[0])], [true, n, 30000, "Salidas"]);
  assert.throws(() => b.anotar(d, null, { tipo: "gasto", valor: "", fecha: "2026-12-05" }), /valor/);
  b.eliminarAnotado(d, n);
  assert.equal(b.panel(d, 2027, 1, HOY).gastosExtra.length, 0);
});

test("un gasto con la tarjeta es una compra: baja el cupo y no el dinero libre de este mes", () => {
  const d = listo(), antes = b.panel(d, 2026, 12, HOY);
  const n = b.anotarConTarjeta(d, "", { valor: "80.000", cat: "mercado", nota: "", fecha: HOY, cuotas: "" });
  let p = b.panel(d, 2026, 12, HOY);
  assert.deepEqual([p.resumen.libre, p.cupo.disponible, p.gastosExtra.length], [antes.resumen.libre, antes.cupo.disponible - 80000, 0]);
  assert.deepEqual([b.compra(d, n).nombre, b.compra(d, n).cuotas, b.compra(d, n).sinInteres], ["Mercado", 1, true]);
  assert.equal(b.panel(d, 2027, 1, HOY).resumen.tarjeta, 90000); // la cobran el 30 de diciembre, con la cuota de manejo
  // corregir uno del dinero libre lo pasa a la tarjeta, sin contarlo dos veces
  b.anotar(d, null, { tipo: "gasto", valor: "50.000", cat: "salidas", nota: "Cine", fecha: HOY });
  const m = b.anotarConTarjeta(d, b.panel(d, 2026, 12, HOY).gastosExtra[0].id, { valor: "50.000", cat: "salidas", nota: "Cine", fecha: HOY, cuotas: "3" });
  p = b.panel(d, 2026, 12, HOY);
  assert.deepEqual([p.resumen.libre, p.gastosExtra.length, b.compra(d, m).notas, b.compra(d, m).sinInteres], [antes.resumen.libre, 0, "Salidas", false]);
  assert.throws(() => b.anotarConTarjeta(d, null, { valor: "", cat: "otro", fecha: HOY }), /valor/);
  assert.throws(() => b.anotarConTarjeta(d, null, { valor: "5", cat: "otro", fecha: HOY, cuotas: "40" }), /cuotas/);
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
});

test("un gasto fijo con la tarjeta se descuenta cuando se paga la tarjeta", () => {
  const d = listo(), casa = { nombre: "Arriendo o casa", valor: "450.000", medio: "tarjeta", dia: "5" };
  const libres = (hoy = HOY) => b.proyeccion(d, hoy).meses.slice(0, 4).map((x) => x.libre);
  assert.deepEqual(libres(), [1550000, 1550000, 1550000, 1550000]);
  b.guardarFijo(d, 2, { ...casa, desde: "2027-01" });
  // enero queda sin el gasto; lo del 5 de enero se paga el 30, con la plata de febrero y la cuota de manejo
  assert.deepEqual(libres(), [1550000, 2000000, 1540000, 1540000]);
  [1, 2].forEach((m) => b.crearMes(d, 2027, m));
  assert.deepEqual(libres(), [1550000, 2000000, 1540000, 1540000]);
  for (const [i, m] of [[0, [2026, 12]], [1, [2027, 1]], [2, [2027, 2]]]) assert.equal(b.panel(d, ...m, HOY).resumen.libre, libres()[i]);
  // el cupo baja el día del cobro y se libera el día de pago
  assert.deepEqual(["2027-01-04", "2027-01-05", "2027-01-29", "2027-01-30"].map((hoy) => b.panel(d, 2027, 1, hoy).cupo.disponible), [3000000, 2550000, 2550000, 3000000]);
  assert.deepEqual(b.panel(d, 2027, 2, "2027-01-30").cuotas.map((x) => [x.nombre, x.valor, x.pagada, x.fijo]), [["Arriendo o casa", 450000, true, true]]);
  b.guardarMovimiento(d, 2027, 1, 2, "500.000"); // corregir el mes corrige el cobro
  assert.equal(b.panel(d, 2027, 2, HOY).resumen.tarjeta, 510000);
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  // cambiar solo el nombre no cambia con qué se paga; volver a dinero libre no toca lo anterior
  b.guardarFijo(d, 2, { nombre: "Casa", valor: "450.000", desde: "2026-12", medio: "libre" });
  assert.deepEqual(d.categorias[1].medios, [{ desde: "2027-01", dia: 5 }]);
  assert.throws(() => b.guardarTarjeta(d, {}, HOY), /gastos fijos/);
  b.guardarFijo(d, 2, { nombre: "Casa", valor: "450.000", desde: "2027-02", medio: "libre" });
  assert.deepEqual(libres(), [1550000, 2000000, 1040000, 1550000]);
  assert.throws(() => b.guardarTarjeta(d, {}, "2027-01-10"), /Todavía debes/);
  b.guardarFijo(d, 2, { nombre: "Casa", valor: "450.000", desde: "2027-01", medio: "libre" });
  assert.deepEqual(d.categorias[1].medios, []);
  assert.throws(() => b.guardarFijo(d, 2, { ...casa, desde: "2027-01", dia: "32" }), /1 a 31/);
});

test("deudas: la cuota se resta de cada mes y se reajusta con lo que se paga", () => {
  const d = listo(), n = b.guardarDeuda(d, null, { nombre: "Tía", valor: "600.000", meses: "3", inicio: "2027-01-10", tasa: "" });
  const libres = (hoy = HOY) => b.proyeccion(d, hoy).meses.slice(0, 5).map((x) => x.libre);
  assert.deepEqual(libres(), [1550000, 1350000, 1350000, 1350000, 1550000]);
  b.marcarPagoDeuda(d, n, 2027, 1, true, "2027-01-10");
  assert.deepEqual(b.deuda(d, n).pagos.map((x) => [x.valor, x.fecha]), [[200000, "2027-01-10"]]);
  b.ponerPagoDeuda(d, n, 2027, 1, 100000, "2027-01-12"); // pagó menos: sube en los dos que quedan
  assert.deepEqual([b.panel(d, 2027, 1, "2027-01-12").deudas[0].pagado, b.panel(d, 2027, 2, "2027-01-12").resumen.deudas], [100000, 250000]);
  assert.deepEqual([dom.saldoDeuda(b.deuda(d, n), "2027-01-12"), dom.faltaDeuda(b.deuda(d, n), "2027-01-12")], [500000, 500000]);
  assert.equal(dom.faltaDeuda(b.deuda(d, n), "2027-05-01"), 500000); // se acabó el plazo
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  b.pagarDeuda(d, n, { valor: "500.000", fecha: "2027-05-02" });
  assert.equal(dom.saldada(b.deuda(d, n), "2027-05-02"), true);
  b.quitarPagoDeuda(d, n, b.deuda(d, n).pagos[1].id);
  b.marcarPagoDeuda(d, n, 2027, 1, false, "2027-01-12");
  assert.equal(b.deuda(d, n).pagos.length, 0);
  for (const malo of [{ meses: "0" }, { valor: "" }, { inicio: "" }, { nombre: " " }, { tasa: "mucho" }])
    assert.throws(() => b.guardarDeuda(d, n, { nombre: "Tía", valor: "1", meses: "1", inicio: "2027-01-10", ...malo }));
  b.borrarDeuda(d, n);
  assert.deepEqual(libres(), [1550000, 1550000, 1550000, 1550000, 1550000]);
});

test("deudas con interés: cuota fija, y pagando todas las cuotas queda en cero", () => {
  const d = listo(), n = b.guardarDeuda(d, null, { nombre: "Banco", valor: "1.000.000", meses: "12", inicio: "2027-01-31", tasa: "2" }), x = b.deuda(d, n);
  const cuota = 1000000 * 0.02 / (1 - 1.02 ** -12);
  for (const m of dom.planDeuda(x, HOY)) assert.ok(Math.abs(m.planeado - cuota) < 0.01);
  assert.equal(dom.saldoDeuda(x, HOY), 1000000); // saldarla hoy no paga los intereses que vienen
  for (let m = 1; m <= 12; m++) b.marcarPagoDeuda(d, n, 2027, m, true, `2027-${String(m).padStart(2, "0")}-28`);
  assert.equal(dom.saldada(x, "2027-12-28"), true);
  assert.equal(dom.faltaDeuda(x, "2027-12-28"), 0);
});

test("las copias de la versión 6 quedan sin deudas", () => {
  const d = listo(), vieja = structuredClone(d);
  vieja.version = 6;
  delete vieja.deudas;
  assert.deepEqual(b.leerCopia(JSON.stringify(vieja)), d);
});

test("las copias de la versión 5 quedan con los gastos fijos en dinero libre", () => {
  const d = listo(), vieja = structuredClone(d);
  vieja.version = 5;
  for (const c of vieja.categorias) delete c.medios;
  assert.deepEqual(b.leerCopia(JSON.stringify(vieja)), d);
});

test("las copias de la versión 2 y 3 dejan sin día los extras que no lo tenían", () => {
  const d = listo();
  b.agregarExtra(d, 2026, 12, { tipo: "gasto", nombre: "Regalo", valor: "50.000" });
  const vieja = structuredClone(d);
  vieja.version = 2;
  for (const x of vieja.meses["2026-12"].extras) { delete x.fecha; delete x.cat; }
  assert.deepEqual(b.leerCopia(JSON.stringify(vieja)), d);
  assert.deepEqual(d.meses["2026-12"].extras[0], { id: d.meses["2026-12"].extras[0].id, tipo: "gasto", nombre: "Regalo", valor: 50000, fecha: null, cat: "otro" });
  // en la versión 3 se les había puesto el día 1; los anotados con su día y categoría se conservan
  b.anotar(d, null, { tipo: "gasto", valor: "9.000", cat: "comida", fecha: "2026-12-01" });
  const v3 = structuredClone(d);
  v3.version = 3;
  v3.meses["2026-12"].extras[0].fecha = "2026-12-01";
  assert.deepEqual(b.leerCopia(JSON.stringify(v3)), d);
  // corregir uno sin día sin tocar la fecha lo deja sin día; cambiarla le pone su día
  const n = d.meses["2026-12"].extras[0].id;
  b.anotar(d, n, { tipo: "gasto", valor: "60.000", cat: "otro", nota: "Regalo", fecha: "2026-12-01", sinDia: "2026-12" });
  assert.equal(d.meses["2026-12"].extras.find((x) => x.id === n).fecha, null);
  b.anotar(d, n, { tipo: "gasto", valor: "60.000", cat: "otro", nota: "Regalo", fecha: "2026-12-03", sinDia: "2026-12" });
  assert.equal(d.meses["2026-12"].extras.find((x) => x.id === n).fecha, "2026-12-03");
});

test("las copias de la versión 1 se convierten", () => {
  for (const [usoSalario, adelanto] of [["mismo", 0], ["siguiente", 1]]) {
    const d = listo(), vieja = structuredClone(d);
    vieja.version = 1;
    Object.assign(vieja.conf, { usoSalario, diaSalario: 30, pagos: undefined });
    for (const c of vieja.categorias) delete c.pago;
    for (const x of Object.values(vieja.meses)) { [x.fechaSalario] = x.fechas; delete x.fechas; }
    d.conf.pagos[0].adelanto = adelanto;
    assert.deepEqual(b.leerCopia(JSON.stringify(vieja)), d);
  }
});

test("las copias hasta la versión 4 corrigen los pagos si se paga antes del corte", () => {
  const d = listo();
  Object.assign(d.conf, { diaCorte: 25, diaPago: 17 });
  const n = b.guardarCompra(d, null, { ...COMPRA, fecha: "2026-11-20" });
  d.pagosHasta = "2026-12-25"; d.version = 4;
  d.compras[0].pagos = [{ n: 1, fecha: "2026-11-17", valor: 300000 }, { n: 2, fecha: "2026-12-17", valor: 300000 }];
  const nueva = b.leerCopia(JSON.stringify(d));
  assert.deepEqual(b.compra(nueva, n).pagos, [{ n: 1, fecha: "2026-12-17", valor: 300000 }]); // la 2 es del 17 de enero
  assert.deepEqual(b.leerCopia(JSON.stringify(nueva)), nueva);
  b.pagarAutomatico(nueva, "2027-01-17");
  assert.deepEqual(b.compra(nueva, n).pagos.map((x) => x.fecha), ["2026-12-17", "2027-01-17"]);
  d.conf.diaPago = 30; // con el pago después del corte no cambia nada
  assert.equal(b.compra(b.leerCopia(JSON.stringify(d)), n).pagos.length, 2);
});

test("la copia se restaura igual y rechaza archivos dañados", () => {
  const d = listo(), n = b.guardarCompra(d, null, COMPRA);
  b.marcarCuota(d, n, 1, true);
  b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "100" });
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  const malas = [(x) => { x.compras[0].valor = "<b>"; }, (x) => { x.compras[0].pagos.push(x.compras[0].pagos[0]); }, (x) => { x.meses["2026-13"] = {}; },
    (x) => { x.meses["2026-12"].mov[99] = 1; }, (x) => { x.categorias = null; }, (x) => { delete x.conf; }, (x) => { x.ahorros = [null]; }, (x) => { x.version = b.VERSION + 1; }, (x) => { x.meses["2026-12"].extras = [{ id: 50, tipo: "gasto", nombre: "", valor: 1, fecha: "2026-12-01", cat: "joyas" }]; }];
  for (const romper of malas) { const x = structuredClone(d); romper(x); assert.throws(() => b.leerCopia(JSON.stringify(x)), (e) => e.constructor.name === "Aviso"); }
  for (const t of ["", "null", "[]", "{}"]) assert.throws(() => b.leerCopia(t));
});

// --- Calendario ---
const dia = (c, nombre) => c.dias.filter((x) => x.nombre === nombre).map((x) => [x.fecha, x.valor, x.hecho]);
const FIJO = { desde: "2026-12", tipo: "gasto_fijo", medio: "libre" };

test("calendario: el salario sale el día que llega, aunque sea para el mes siguiente", () => {
  const d = listo(), s = b.calendario(d, HOY).dias.filter((x) => x.clase === "ingreso");
  assert.deepEqual(s.map((x) => [x.fecha, x.valor, x.hecho, x.para]), [["2026-12-30", 2000000, false, [2027, 1]]]); // enero no está creado
  b.crearMes(d, 2027, 1);
  b.guardarFechaSalario(d, 2027, 1, 0, "2026-12-29"); // llegó antes
  assert.deepEqual(dia(b.calendario(d, "2026-12-29"), "Salario"), [["2026-12-29", 2000000, true]]);
  b.guardarFechaSalario(d, 2027, 1, 0, "2027-01-02"); // llegó en enero
  assert.deepEqual(dia(b.calendario(d, HOY), "Salario"), []);
});

test("lo que falta pagar antes del próximo pago", () => {
  const d = listo(), casa = d.categorias.find((c) => c.tipo === "gasto_fijo").id, falta = (hoy) => { const x = b.hastaElPago(d, hoy); return [x.pago?.fecha, x.falta, x.atrasado]; };
  const poner = (dia) => b.guardarFijo(d, casa, { ...FIJO, nombre: "Casa", valor: "450.000", diaMes: dia });
  poner("20");
  assert.deepEqual([falta(HOY), falta("2026-12-20"), falta("2026-12-21")], [["2026-12-30", 450000, 0], ["2026-12-30", 450000, 0], ["2026-12-30", 0, 0]]);
  assert.deepEqual(falta("2026-12-30"), ["2027-01-30", 450000, 0]); // el día que llega ya se mira el siguiente
  poner("30");
  assert.deepEqual(falta(HOY), ["2026-12-30", 0, 0]); // lo de ese mismo día se paga con lo que llega
  b.guardarFijo(d, null, { desde: "2026-12", tipo: "ingreso", nombre: "Arriendo que recibo", valor: "300.000", diaMes: "10" });
  assert.equal(b.hastaElPago(d, HOY).pago.nombre, "Salario"); // un ingreso pequeño no corta la cuenta
  b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "300.000", inicio: "2026-12-03", meses: "2" });
  assert.deepEqual(falta(HOY), ["2026-12-30", 0, 150000]);
  assert.deepEqual(b.hastaElPago(b.nuevo(HOY), HOY), { pago: null, falta: 0, atrasado: 0 });
});

test("calendario: quincenas y febrero", () => {
  const d = b.empezar({ frecuencia: "quincenal", "valor-quincenal-0": "900.000", "dia-quincenal-0": "15", "mes-quincenal-0": "2", "anio-quincenal-0": "2027",
    "valor-quincenal-1": "1.000.000", "dia-quincenal-1": "30", "mes-quincenal-1": "3", "anio-quincenal-1": "2027" }, "2027-02-10");
  assert.deepEqual(b.calendario(d, "2027-02-20").dias.map((x) => [x.fecha, x.valor, x.hecho, x.para]),
    [["2027-02-15", 900000, true, null], ["2027-02-28", 1000000, false, [2027, 3]]]);
  assert.equal(b.calendario(d, "2027-02-20").cantidad, 28);
});

test("calendario: gastos e ingresos fijos en su día, o sin día si no lo tienen", () => {
  const d = listo(), casa = d.categorias.find((c) => c.tipo === "gasto_fijo").id, libre = b.panel(d, 2026, 12, HOY).resumen.libre;
  assert.deepEqual(b.calendario(d, HOY).sinDia.map((x) => [x.valor, x.fecha, x.hecho]), [[450000, null, false]]);
  b.guardarFijo(d, casa, { ...FIJO, nombre: "Casa", valor: "450.000", diaMes: "5" });
  assert.deepEqual([dia(b.calendario(d, HOY), "Casa"), b.calendario(d, HOY).sinDia], [[["2026-12-05", 450000, true]], []]);
  assert.equal(b.panel(d, 2026, 12, HOY).resumen.libre, libre); // el día no cambia las cuentas
  assert.deepEqual(d.cambios, []);
  b.guardarFijo(d, casa, { desde: "2026-12", nombre: "Casa", valor: "450.000" }); // un formulario que no lo pregunta no lo quita
  assert.equal(d.categorias.find((c) => c.id === casa).dia, 5);
  for (const malo of ["0", "32", "x"]) assert.throws(() => b.guardarFijo(d, casa, { ...FIJO, nombre: "Casa", valor: "1", diaMes: malo }), /1 a 31/);
  b.guardarFijo(d, casa, { ...FIJO, nombre: "Casa", valor: "450.000", diaMes: "31" });
  assert.deepEqual(dia(b.calendario(d, "2027-02-10"), "Casa"), [["2027-02-28", 450000, false]]);
  b.guardarFijo(d, casa, { ...FIJO, nombre: "Casa", valor: "450.000", diaMes: "" });
  assert.equal(b.calendario(d, HOY).sinDia.length, 1);
  b.guardarFijo(d, null, { desde: "2026-12", tipo: "ingreso", nombre: "Arriendo que recibo", valor: "300.000", diaMes: "10" });
  assert.deepEqual(dia(b.calendario(d, HOY), "Arriendo que recibo"), [["2026-12-10", 300000, false]]);
  assert.throws(() => b.guardarFijo(d, null, { ...FIJO, nombre: "Nuevo", valor: "1", diaMes: "40" }), /1 a 31/);
  assert.ok(!d.categorias.some((c) => c.nombre === "Nuevo"));
});

test("calendario: las compras informan y lo que sale es el pago de la tarjeta", () => {
  const d = listo(), n = b.guardarCompra(d, null, { ...COMPRA, fecha: "2026-12-02" });
  b.guardarFijo(d, null, { ...FIJO, nombre: "Internet", valor: "90.000", medio: "tarjeta", dia: "8", diaMes: "zz" });
  const c = b.calendario(d, HOY), pago = c.dias.find((x) => x.nombre === "Pago de la tarjeta");
  assert.deepEqual(c.dias.filter((x) => x.info).map((x) => [x.nombre, x.fecha, x.valor, x.hecho]), [["Teclado", "2026-12-02", 900000, true], ["Internet", "2026-12-08", 90000, false]]);
  assert.deepEqual([pago.fecha, pago.valor, pago.hecho, pago.para], ["2026-12-30", 400000, false, [2027, 1]]); // 300.000 + 90.000 + manejo
  assert.equal(c.dias.filter((x) => x.nombre === "Internet").length, 1);
  b.pagarAutomatico(d, "2026-12-30");
  assert.equal(b.calendario(d, "2026-12-30").dias.find((x) => x.nombre === "Pago de la tarjeta").hecho, true);
  b.marcarCuota(d, n, 1, false);
  // solo una parte sin marcar: lo pagado y lo que falta van separados
  assert.deepEqual(b.calendario(d, "2026-12-31").dias.filter((x) => x.fecha === "2026-12-30" && x.clase === "tarjeta").map((x) => [x.nombre, x.valor, x.hecho]),
    [["Pago de la tarjeta", 100000, true], ["Lo que falta de la tarjeta", 300000, false]]);
});

test("calendario: un ingreso sin día llega con el último pago, y el salario atrasado sale cuando llegó", () => {
  const d = listo();
  b.guardarFijo(d, null, { desde: "2026-12", tipo: "ingreso", nombre: "Otro trabajo", valor: "300.000", diaMes: "" });
  const c = b.calendario(d, HOY), x = c.dias.find((y) => y.nombre === "Otro trabajo");
  assert.deepEqual([x.fecha, x.valor, x.para, c.sinDia.some((y) => y.clase === "ingreso")], ["2026-12-30", 300000, [2027, 1], false]);
  b.guardarFechaSalario(d, 2026, 12, 0, "2027-01-02");
  assert.deepEqual(b.calendario(d, HOY, [2027, 1]).dias.filter((y) => y.nombre === "Salario").map((y) => [y.fecha, y.para]), [["2027-01-02", [2026, 12]], ["2027-01-30", [2027, 2]]]);
});

test("calendario: los meses siguientes, sin crearlos", () => {
  const d = listo(), casa = d.categorias.find((c) => c.tipo === "gasto_fijo").id;
  b.guardarFijo(d, casa, { ...FIJO, nombre: "Casa", valor: "450.000", diaMes: "31" });
  b.registrarCambio(d, casa, 2027, 2, 500000);
  b.guardarCompra(d, null, { ...COMPRA, fecha: "2026-12-02" });
  b.guardarDeuda(d, null, { nombre: "Prima", valor: "200.000", meses: "2", inicio: "2026-12-04" });
  b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "300.000", inicio: "2027-02-15", meses: "3" });
  const antes = structuredClone(d), enero = b.calendario(d, HOY, [2027, 1]), febrero = b.calendario(d, HOY, [2027, 2]);
  assert.deepEqual(d, antes);
  assert.deepEqual([dia(enero, "Casa"), dia(enero, "Prima"), dia(enero, "Viaje"), enero.estimado], [[["2027-01-31", 450000, false]], [["2027-01-04", 100000, false]], [], true]);
  assert.deepEqual([dia(febrero, "Casa"), dia(febrero, "Prima"), dia(febrero, "Viaje"), dia(febrero, "Salario")], [[["2027-02-28", 500000, false]], [], [["2027-02-15", 100000, false]], [["2027-02-28", 2000000, false]]]);
  const pago = febrero.dias.find((x) => x.nombre === "Pago de la tarjeta");
  assert.deepEqual([pago.fecha, pago.valor, pago.cuotas, pago.para], ["2027-02-28", 310000, [{ nombre: "Teclado", n: 3, de: 3 }], [2027, 3]]);
  assert.equal(b.calendario(d, HOY, [2027, 3]).dias.some((x) => x.clase === "tarjeta"), false);
});

test("calendario: ahorros, deudas y día a día", () => {
  const d = listo(), a = b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "300.000", inicio: "2026-11-15", meses: "3" });
  b.guardarAhorro(d, null, { objetivo: "Idea", valor: "1.000" });
  const x = b.guardarDeuda(d, null, { nombre: "Prima", valor: "200.000", meses: "2", inicio: "2026-12-04" });
  assert.deepEqual([dia(b.calendario(d, HOY), "Viaje"), dia(b.calendario(d, HOY), "Prima"), dia(b.calendario(d, HOY), "Idea")], [[["2026-12-15", 150000, false]], [["2026-12-04", 100000, false]], []]);
  b.aportar(d, a, { valor: "50.000", fecha: "2026-12-03" });
  b.marcarPagoDeuda(d, x, 2026, 12, true, HOY);
  assert.deepEqual([dia(b.calendario(d, HOY), "Viaje"), dia(b.calendario(d, HOY), "Prima")], [[["2026-12-03", 50000, true]], [["2026-12-06", 100000, true]]]);
  b.anotar(d, null, { tipo: "gasto", valor: "18.000", cat: "comida", nota: "", fecha: "2026-12-06" });
  b.agregarExtra(d, 2026, 12, { tipo: "gasto", nombre: "Viejo", valor: "5.000" });
  const c = b.calendario(d, HOY);
  assert.deepEqual([dia(c, "Comida"), c.sinDia.some((y) => y.nombre === "Viejo" && !y.fijo)], [[["2026-12-06", 18000, true]], true]);
  assert.deepEqual(c.dias.map((y) => y.fecha), c.dias.map((y) => y.fecha).sort());
});

test("las copias de la versión 7 quedan sin día en los fijos, y la 8 lo conserva", () => {
  const d = listo();
  d.categorias[1].dia = 5;
  assert.equal(b.leerCopia(JSON.stringify(d)).categorias[1].dia, 5);
  const vieja = structuredClone(d);
  vieja.version = 7;
  for (const c of vieja.categorias) delete c.dia;
  assert.deepEqual(b.leerCopia(JSON.stringify(vieja)).categorias.map((c) => c.dia), [null, null]);
  assert.throws(() => b.leerCopia(JSON.stringify({ ...d, categorias: d.categorias.map((c) => ({ ...c, dia: 40 })) })), /dañado/);
});

test("los días entre dos fechas, aunque cambie el año", () => {
  assert.equal(dom.diasEntre("2026-12-30", "2027-01-02"), 3);
});

test("lo que sigue: próximos pagos y plata que llega, aunque cambie el mes", () => {
  const d = listo(), casa = d.categorias.find((c) => c.tipo === "gasto_fijo").id;
  b.guardarFijo(d, casa, { ...FIJO, nombre: "Casa", valor: "450.000", diaMes: "5" });
  b.guardarDeuda(d, null, { nombre: "Prima", valor: "200.000", meses: "2", inicio: "2026-12-04" });
  b.guardarCompra(d, null, { ...COMPRA, fecha: "2026-12-02" });
  const nombres = (hoy) => b.loQueSigue(d, hoy).pagos.map((x) => `${x.nombre} ${x.fecha}`);
  assert.deepEqual(nombres(HOY), ["Prima 2026-12-04", "Pago de la tarjeta 2026-12-30", "Prima 2027-01-04"]); // la primera quedó sin marcar
  assert.deepEqual(nombres("2026-12-05")[1], "Casa 2026-12-05"); // el mismo día todavía se ve
  assert.equal(b.loQueSigue(d, HOY).ingreso.fecha, "2026-12-30");
  assert.equal(b.loQueSigue(d, "2026-12-31").ingreso.fecha, "2027-01-30");
});

test("el camino marca lo que pasa en los próximos meses", () => {
  const d = listo(), salario = d.categorias.find((c) => c.tipo === "ingreso").id;
  b.guardarCompra(d, null, { ...COMPRA, fecha: "2026-12-02" }); // se paga del 30 de diciembre al 28 de febrero: cuentas de enero a marzo
  b.guardarDeuda(d, null, { nombre: "Prima", valor: "200.000", meses: "2", inicio: "2026-12-04" });
  b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "300.000", inicio: "2026-12-15", meses: "5" });
  b.guardarAhorro(d, null, { objetivo: "Idea", valor: "1.000" });
  b.guardarAhorro(d, null, { objetivo: "Lejos", valor: "1.000.000", inicio: "2026-12-15", meses: "40" });
  b.registrarCambio(d, salario, 2027, 6, 2500000);
  assert.deepEqual(b.proyeccion(d, HOY).hitos.map((x) => [x.i, x.tipo, x.nombre]), [[1, "deuda", "Prima"], [3, "tarjeta", undefined], [4, "ahorro", "Viaje"], [6, "cambio", "Salario"]]);
  assert.deepEqual(b.proyeccion(listo(), HOY).hitos, []);
});

// --- Tasa por compra, atrasos y pagos a medias ---
const SILLA = { nombre: "Silla", valor: "900.000", cuotas: "3", fecha: "2026-12-01", sinInteres: false };
const TARJETA = { conTarjeta: "on", tasa: "2,12", cuotaManejo: "0", cupo: "3.000.000", diaCorte: "15", diaPago: "30" };
const cerca = (a, x) => assert.ok(Math.abs(a - x) < 1.01, `${a} no es ${x}`);

test("cambiar la tasa de Ajustes no mueve las compras hechas", () => {
  const d = listo(), n = b.guardarCompra(d, null, SILLA), c = b.compra(d, n), antes = dom.cuotaMensual(c, d.conf);
  b.guardarTarjeta(d, { ...TARJETA, tasa: "3" });
  const nueva = b.compra(d, b.guardarCompra(d, null, SILLA));
  assert.deepEqual([c.tasa, dom.cuotaMensual(c, d.conf), nueva.tasa], [0.0212, antes, 0.03]);
  b.guardarCompra(d, n, { ...SILLA, nombre: "Silla azul" });
  assert.equal(c.tasa, 0.0212); // editar otra cosa no la cambia
  b.guardarCompra(d, n, { ...SILLA, tasa: "2,5" });
  assert.equal(c.tasa, 0.025);
  assert.throws(() => b.guardarCompra(d, n, { ...SILLA, tasa: "x" }), /porcentaje/);
});

test("las copias viejas ponen en cada compra la tasa que tenían", () => {
  const d = listo(), n = b.guardarCompra(d, null, SILLA), vieja = structuredClone(d);
  vieja.version = 8;
  for (const c of vieja.compras) delete c.tasa;
  assert.deepEqual(b.leerCopia(JSON.stringify(vieja)), d);
  b.marcarCuota(d, n, 1, true);
  b.valorPagado(d, n, 1, "100.000");
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  assert.throws(() => b.leerCopia(JSON.stringify({ ...d, compras: d.compras.map(({ tasa, ...c }) => c) })), /dañado/);
});

test("pagar una parte de la cuota deja lo demás como deuda", () => {
  const d = listo(), n = b.guardarCompra(d, null, { ...SILLA, sinInteres: true }), c = b.compra(d, n), disponible = () => Math.round(dom.cupo(d.compras, d.conf, "2026-12-31").disponible);
  b.marcarCuota(d, n, 1, true);
  assert.deepEqual([disponible(), dom.deuda(c, d.conf), dom.pendientes(c)], [2400000, 600000, 2]);
  b.valorPagado(d, n, 1, "1");
  assert.deepEqual([disponible(), dom.deuda(c, d.conf), dom.saldoCapital(c, d.conf), dom.pendientes(c)], [2100001, 899999, 899999, 3]);
  b.valorPagado(d, n, 1, "200.000");
  assert.deepEqual([disponible(), dom.deuda(c, d.conf), c.pagos[0].falta], [2300000, 700000, 100000]);
  b.marcarCuota(d, n, 1, true); // pagó lo que faltaba
  assert.deepEqual(c.pagos, [{ n: 1, fecha: "2026-12-30", valor: 300000 }]);
  b.valorPagado(d, n, 1, "299.000");
  b.perdonarFalta(d, n, 1); // el banco cobró menos
  assert.deepEqual([dom.deuda(c, d.conf), dom.pendientes(c), c.pagos[0].valor], [600000, 2, 299000]);
  b.valorPagado(d, n, 1, "0");
  assert.equal(c.pagos.length, 0);
});

test("una última cuota a medias no deja la compra como pagada", () => {
  const d = listo(), n = b.guardarCompra(d, null, { ...SILLA, cuotas: "1", sinInteres: true }), c = b.compra(d, n);
  b.marcarCuota(d, n, 1, true);
  assert.equal(dom.estado(c), "PAGADO");
  b.valorPagado(d, n, 1, "800.000");
  assert.deepEqual([dom.estado(c), dom.finDeTarjeta(d.compras, d.conf)], ["EN PROCESO", "2026-12-30"]);
  const pasos = dom.pasosTarjeta(d.compras, d.conf, HOY); // pagada antes de tiempo: el próximo pago solo lleva lo que falta
  assert.deepEqual([pasos[1].mes.total - d.conf.cuotaManejo, pasos[1].pagadas[n], Math.round(pasos[1].cupo.utilizado)], [100000, 1, 0]);
  assert.deepEqual(b.calendario(d, "2026-12-31").dias.filter((x) => x.clase === "tarjeta" && !x.info).map((x) => [x.nombre, x.valor, x.hecho]),
    [["Pago de la tarjeta", 810000, true], ["Lo que falta de la tarjeta", 100000, false]]);
});

test("las cuotas atrasadas se descuentan una sola vez, en el mes de hoy", () => {
  const d = listo(), n = b.guardarCompra(d, null, { ...SILLA, sinInteres: true }), HOY2 = "2027-02-10"; // diciembre y enero sin marcar
  b.guardarTarjeta(d, TARJETA);
  const tarjeta = () => b.proyeccion(d, HOY2).meses.slice(0, 4).map((x) => x.tarjeta), deuda = () => dom.deuda(b.compra(d, n), d.conf);
  // la del 30 de enero ya es de febrero; la del 30 de diciembre se suma como atrasada
  assert.deepEqual([tarjeta(), deuda()], [[600000, 300000, 0, 0], 900000]);
  const p = b.panel(d, 2027, 2, HOY2);
  assert.deepEqual([p.resumen.tarjeta, p.resumen.atrasado, p.atrasadas.map((x) => x.n), b.panel(d, 2027, 3, HOY2).atrasadas], [600000, 300000, [1], []]);
  assert.equal(b.hastaElPago(d, HOY2).atrasado, 600000);
  b.marcarCuota(d, n, 1, true);
  b.valorPagado(d, n, 1, "250.000");
  assert.deepEqual([tarjeta(), deuda()], [[350000, 300000, 0, 0], 650000]);
  b.marcarCuota(d, n, 1, true);
  assert.deepEqual([tarjeta(), b.panel(d, 2027, 2, HOY2).atrasadas], [[300000, 300000, 0, 0], []]);
});

test("una deuda con el plazo terminado se descuenta del mes de hoy hasta pagarla", () => {
  const d = listo(), n = b.guardarDeuda(d, null, { nombre: "Préstamo", valor: "600.000", meses: "2", inicio: "2026-12-10", tasa: "" }), HOY2 = "2027-02-15";
  const deudas = (hoy) => b.proyeccion(d, hoy).meses.slice(0, 2).map((x) => x.deudas), fila = () => b.panel(d, 2027, 2, HOY2).deudas.map((x) => [x.planeado, x.pagado, x.lista]);
  assert.deepEqual([deudas("2027-01-15"), deudas(HOY2), deudas("2027-03-01")], [[600000, 0], [600000, 0], [600000, 0]]);
  assert.deepEqual([fila(), b.hastaElPago(d, HOY2).atrasado], [[[600000, 0, false]], 600000]);
  b.pagarDeuda(d, n, { valor: "200.000", fecha: "2027-02-12" });
  assert.deepEqual([fila(), deudas(HOY2), b.hastaElPago(d, HOY2).atrasado], [[[600000, 200000, false]], [600000, 0], 400000]);
  assert.deepEqual([deudas("2027-03-01"), b.panel(d, 2027, 2, "2027-03-01").resumen.deudas], [[400000, 0], 200000]); // cada mes, lo suyo
  b.marcarPagoDeuda(d, n, 2027, 2, true, HOY2);
  assert.deepEqual([fila(), dom.saldada(b.deuda(d, n), HOY2), deudas("2027-03-01")], [[[600000, 600000, true]], true, [0, 0]]);
});

test("todo lo que se debe a la tarjeta aparece en la proyección", () => {
  const d = listo(), n = b.guardarCompra(d, null, { ...SILLA, cuotas: "5" });
  b.guardarTarjeta(d, TARJETA);
  b.marcarCuota(d, n, 1, true);
  b.valorPagado(d, n, 1, "1.000");
  for (const hoy of ["2027-02-10", "2027-03-20", "2028-01-05"]) cerca(b.proyeccion(d, hoy).meses.reduce((s, x) => s + x.tarjeta, 0), dom.deuda(b.compra(d, n), d.conf));
});

test("lo libre de un mes terminado pasa al siguiente sin cambiar el anterior", () => {
  const d = listo(), ENERO = "2027-01-02", libre = (a, m, hoy) => b.panel(d, a, m, hoy).resumen.libre; // diciembre: 1.550.000 libres
  b.crearMes(d, 2027, 1);
  assert.deepEqual([b.sobrante(d, 2027, 1, "2026-12-31"), libre(2027, 1, "2026-12-31")], [null, 1550000]); // diciembre no ha terminado
  const diciembre = structuredClone(d.meses["2026-12"]);
  assert.deepEqual(b.sobrante(d, 2027, 1, ENERO), { de: [2026, 12], calculado: 1550000, corregido: false, valor: 1550000 });
  assert.deepEqual([libre(2026, 12, ENERO), libre(2027, 1, ENERO), d.meses["2026-12"]], [1550000, 3100000, diciembre]);
  assert.deepEqual(b.proyeccion(d, ENERO).meses.slice(0, 2).map((x) => x.libre), [3100000, 1550000]); // los que vienen no acumulan
  b.agregarExtra(d, 2026, 12, { tipo: "gasto", nombre: "Regalos", valor: "550.000" }); // un gasto olvidado de diciembre
  assert.equal(libre(2027, 1, ENERO), 2550000);
  b.corregirSobrante(d, 2027, 1, "300.000", ENERO);
  assert.deepEqual([libre(2027, 1, ENERO), libre(2026, 12, ENERO), b.sobrante(d, 2027, 1, ENERO).calculado], [1850000, 1000000, 1000000]);
  assert.deepEqual(b.leerCopia(JSON.stringify(d)), d);
  b.crearMes(d, 2027, 2);
  assert.equal(libre(2027, 2, "2027-02-01"), 3400000); // en cadena
  b.corregirSobrante(d, 2027, 1, "1.000.000", ENERO);
  assert.equal("sobro" in d.meses["2027-01"], false);
  b.agregarExtra(d, 2026, 12, { tipo: "gasto", nombre: "Viaje", valor: "5.000.000" });
  assert.equal(b.sobrante(d, 2027, 1, ENERO).valor, 0); // si faltó plata, no resta
  assert.equal(b.sobrante({ ...d, creado: ENERO }, 2027, 1, ENERO), null); // lo de antes de usar la app no pasa
});

test("una cuota sin pagar no se descuenta dos veces al pasar de mes", () => {
  const d = listo(), n = b.guardarCompra(d, null, { ...SILLA, fecha: "2026-11-01", cuotas: "1", sinInteres: true }), ENERO = "2027-01-02"; // se cobra el 30 de noviembre, con la plata de diciembre
  b.guardarTarjeta(d, TARJETA);
  b.crearMes(d, 2027, 1);
  const enero = () => b.panel(d, 2027, 1, ENERO).resumen;
  assert.deepEqual([enero().atrasado, enero().libre], [900000, 1550000 + 1550000 - 900000]);
  b.marcarCuota(d, n, 1, true);
  assert.deepEqual([enero().atrasado, enero().libre], [0, 1550000 + 1550000 - 900000]); // pagarla no cambia lo que queda
});

// --- Inicio por quincena ---
const QUINCENAL = { tema: "dulce", frecuencia: "quincenal", "valor-quincenal-0": "1.000.000", "valor-quincenal-1": "1.000.000", "dia-quincenal-0": "15", "dia-quincenal-1": "30",
  "mes-quincenal-0": "1", "anio-quincenal-0": "2027", "mes-quincenal-1": "2", "anio-quincenal-1": "2027", "g-casa": "900.000", "g-servicios": "200.000", ...TARJETA };
function quincenal() {
  const d = b.empezar(QUINCENAL, "2027-01-02"), [casa, servicios] = d.categorias.filter((c) => c.tipo === "gasto_fijo");
  casa.dia = 5; servicios.dia = 20;
  b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "600.000", inicio: "2027-01-10", meses: "6" });
  return d;
}
const pagosDe = (d, hoy, mes = 1) => b.quincenas(d, b.panel(d, 2027, mes, hoy), hoy);

test("quincenas: cada gasto sale de su pago y lo que sobra pasa al siguiente", () => {
  const d = quincenal(), HOY3 = "2027-01-02", ver = (hoy) => pagosDe(d, hoy).map((x) => [x.quincena.dia, x.quincena.llego, x.quincena.actual, x.resumen.gastos, x.resumen.ahorros, x.resumen.libre]);
  assert.deepEqual(ver(HOY3), [[30, true, true, 900000, 100000, 0], [15, false, false, 200000, 0, 800000]]);
  assert.deepEqual(ver("2027-01-15").map((x) => x.slice(1, 3)), [[true, false], [true, true]]);
  assert.deepEqual(pagosDe(d, HOY3).map((x) => [x.quincena.desde, x.quincena.hasta]), [["2027-01-01", "2027-01-14"], ["2027-01-15", "2027-01-31"]]);
  b.anotar(d, null, { tipo: "gasto", valor: "50.000", cat: "comida", fecha: "2027-01-03" }); // no alcanza: lo cubre el siguiente
  let [uno, dos] = pagosDe(d, HOY3);
  assert.deepEqual([uno.resumen.libre, dos.quincena.viene, dos.resumen.libre], [-50000, -50000, 750000]);
  d.categorias.find((c) => c.valor === 900000).dia = 18;
  [uno, dos] = pagosDe(d, HOY3);
  assert.deepEqual([uno.resumen.libre, dos.resumen.ingresos, dos.resumen.libre], [850000, 1850000, 750000]);
  d.categorias.find((c) => c.valor === 200000).dia = null; // sin día sale del primero
  [uno] = pagosDe(d, HOY3);
  assert.deepEqual([uno.resumen.libre, uno.quincena.sinDia], [650000, 1]);
});

test("quincenas: entre los dos pagos suman el mes", () => {
  const d = quincenal(), compra = b.guardarCompra(d, null, { ...SILLA, fecha: "2026-11-01", cuotas: "4" });
  const prestamo = b.guardarDeuda(d, null, { nombre: "Préstamo", valor: "300.000", meses: "1", inicio: "2026-12-20", tasa: "" });
  b.pagarDeuda(d, prestamo, { valor: "40.000", fecha: "2027-01-04" });
  b.aportar(d, d.ahorros[0].id, { valor: "30.000", fecha: "2027-01-03" });
  b.aportar(d, d.ahorros[0].id, { valor: "20.000", fecha: "2027-01-16" });
  b.anotar(d, null, { tipo: "gasto", valor: "70.000", cat: "salidas", fecha: "2027-01-31" });
  b.anotar(d, null, { tipo: "ingreso", valor: "90.000", cat: "venta", fecha: "2027-01-08" });
  b.guardarFijo(d, null, { ...FIJO, nombre: "Internet", valor: "80.000", medio: "tarjeta", dia: "8", diaMes: "", desde: "2027-01" });
  b.crearMes(d, 2027, 2);
  for (const pagada of [false, true]) {
    if (pagada) b.marcarCuota(d, compra, 1, true);
    for (const [hoy, mes] of [["2027-01-02", 1], ["2027-01-20", 1], ["2027-01-31", 1], ["2027-01-20", 2], ["2027-02-03", 1], ["2027-02-03", 2]]) {
      const p = b.panel(d, 2027, mes, hoy), q = b.quincenas(d, p, hoy), nota = `${hoy} ${mes} ${pagada}`;
      for (const k of ["gastos", "ahorros", "tarjeta", "atrasado", "deudas"]) assert.ok(Math.abs(q[0].resumen[k] + q[1].resumen[k] - p.resumen[k]) < 0.01, `${nota} ${k}`);
      assert.ok(Math.abs(q[0].resumen.ingresos + q[1].resumen.ingresos - Math.max(0, q[1].quincena.viene) - p.resumen.ingresos) < 0.01, `${nota} ingresos`);
      assert.ok(Math.abs(q[1].resumen.libre - p.resumen.libre) < 0.01, `${nota} libre`);
      assert.equal(q.filter((x) => x.quincena.actual).length, Number(Number(hoy.slice(5, 7)) === mes), nota);
    }
  }
});

test("quincenas: con pago mensual o si los dos llegan antes del mes no hay", () => {
  const d = listo();
  assert.equal(b.quincenas(d, b.panel(d, 2026, 12, HOY), HOY), null);
  const q = quincenal();
  assert.equal(b.quincenas(q, b.panel(q, 2027, 5, HOY), HOY), null); // mes sin crear
  q.meses["2027-01"].fechas = ["2026-12-15", "2026-12-30"];
  assert.equal(pagosDe(q, "2027-01-02"), null);
});
