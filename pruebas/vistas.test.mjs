import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generar } from "../herramientas/version.mjs";
import * as b from "../js/datos.js";
import * as dom from "../js/dominio.js";
import * as v from "../js/vistas.js";

const HOY = "2026-12-06", MALO = `<img src=x onerror="alert('1')">`;
const PARTES = ["dia", "fijos", "tarjeta", "deudas", "ahorros", "libre", "ingresos"];
const AJUSTES = { instalar: false, instalada: false, guia: "" };

test("lo que escribe la persona nunca se vuelve HTML", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "1", "anio-mensual-0": "2027", tema: "dulce" }, HOY);
  b.guardarCategoria(d, null, { nombre: MALO, valor: "5", tipo: "gasto_fijo" });
  b.agregarExtra(d, 2026, 12, { tipo: "gasto", nombre: MALO, valor: "5" });
  const c = b.guardarCompra(d, null, { nombre: MALO, notas: MALO, valor: "5", cuotas: "2", fecha: "2026-11-01" });
  const a = b.guardarAhorro(d, null, { objetivo: MALO, valor: "5", inicio: "2026-12-01", meses: "2" });
  b.aportar(d, a, { valor: "1", fecha: HOY });
  const x = b.guardarDeuda(d, null, { nombre: MALO, valor: "5", meses: "2", inicio: "2026-12-10", tasa: "2" });
  b.pagarDeuda(d, x, { valor: "1", fecha: HOY });
  Object.assign(d.categorias.find((x) => x.nombre === MALO), { medios: [{ desde: "2026-11", dia: 5 }] }); // también como cobro de la tarjeta
  const pantallas = [...PARTES.map((x) => v.mes(d, HOY, 2026, 12, x)), v.inicio(d, HOY, {}), v.tarjeta(d, HOY), v.tarjeta(d, HOY, { paso: 1 }), v.detalleCompra(d, HOY, b.compra(d, c)), v.formCompra(d, HOY, b.compra(d, c)),
    v.ahorros(d, HOY), v.detalleAhorro(d, HOY, b.ahorro(d, a)), v.formAhorro(b.ahorro(d, a)), v.deudas(d, HOY), v.detalleDeuda(d, HOY, b.deuda(d, x)), v.formDeuda(HOY, b.deuda(d, x)), v.formDeuda(HOY), v.proyeccion(d, b.proyeccion(d, HOY)), v.ajustes(d, HOY, AJUSTES)].map(String);
  for (const html of pantallas) {
    assert.ok(!html.includes("<img src=x") && !html.includes('onerror="'));
    assert.ok(!/undefined|NaN|\[object|>(true|false)</.test(html), html.match(/.{60}(undefined|NaN|\[object|>(true|false)<).{30}/s)?.[0]);
  }
  for (const i of [0, 1, 2, 3, 4]) assert.ok(pantallas[i].includes("&#60;img"), PARTES[i]);
});

test("sin tarjeta no se muestra nada de la tarjeta", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "15", "mes-mensual-0": "12", "anio-mensual-0": "2026" }, HOY);
  const html = [v.menu(d, "mes"), v.inicio(d, HOY, {}), ...PARTES.map((x) => v.mes(d, HOY, 2026, 12, x)), v.proyeccion(d, b.proyeccion(d, HOY))].join("");
  assert.ok(!/tarjeta</i.test(html) && !html.includes("#/tarjeta"));
});

test("el calendario del inicio pasa de un mes a otro", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "15", "mes-mensual-0": "12", "anio-mensual-0": "2026" }, HOY);
  for (const n of [7, 15, 31]) for (const visto of [0, 1, 12]) {
    const html = String(v.inicio(d, HOY, { dias: { dia: null, n, desde: null, visto } }));
    assert.ok(!/undefined|NaN|Infinity|\[object|>(true|false)</.test(html));
    assert.equal(html.includes("Volver a hoy"), visto > 0);
    assert.equal(/Mes siguiente" disabled/.test(html), visto === 12);
    assert.ok(/Mes anterior" disabled/.test(html) === (visto === 0));
  }
  assert.ok(String(v.inicio(d, HOY, { dias: { visto: 1 } })).includes("<strong>enero 2027</strong>"));
});

test("la gráfica muestra los días que rodean a hoy sin salirse del mes", () => {
  const r = (...x) => { const { primero, ultimo } = v.ventana(...x); return [primero, ultimo]; };
  assert.deepEqual([r(31, 7, 27), r(31, 7, 1), r(31, 7, 31), r(28, 31, 10), r(31, 7, 27, 17), r(31, 7, 27, -4), r(31, 15, 6)], [[24, 30], [1, 7], [25, 31], [1, 28], [17, 23], [1, 7], [1, 15]]);
});

test("sw.js está al día (si falla: npm run version)", () => {
  assert.equal(readFileSync(new URL("../sw.js", import.meta.url), "utf8").replaceAll("\r\n", "\n"), generar());
});

test("el círculo de Mes reparte lo que entró y muestra la parte elegida", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  const [anio, m] = Object.keys(d.meses).sort()[0].split("-").map(Number), fecha = `${anio}-${String(m).padStart(2, "0")}-10`;
  b.guardarCategoria(d, null, { nombre: "Casa", valor: "250.000", tipo: "gasto_fijo" });
  d.meses[`${anio}-${String(m).padStart(2, "0")}`].mov[d.categorias.find((x) => x.nombre === "Casa").id] = 250000;
  b.anotar(d, null, { tipo: "gasto", valor: "50.000", cat: "comida", nota: "", fecha });
  b.guardarDeuda(d, null, { nombre: "Prima", valor: "100.000", meses: "1", inicio: fecha });
  const ver = (parte) => String(v.mes(d, fecha, anio, m, parte)), arcos = (html) => [...html.matchAll(/<circle class="(s-[a-z]+)([^"]*)"[^>]*stroke-dasharray="([\d.]+) ([\d.]+)"/g)];
  const p = b.panel(d, anio, m, fecha), html = ver();
  const suma = arcos(html).reduce((s, x) => s + Number(x[3]) + 3, 0), vuelta = Number(arcos(html)[0][4]);
  assert.ok(Math.abs(suma - vuelta) < 0.1, `${suma} de ${vuelta}`); // con los espacios entre partes, da la vuelta completa
  assert.deepEqual(arcos(html).map((x) => x[1]), ["s-dia", "s-fijos", "s-deudas", "s-libre"]); // las partes en cero no se dibujan
  assert.equal(p.resumen.libre, p.resumen.ingresos - 400000);
  assert.ok(html.includes('id="parte-libre"') && html.includes("Te quedan libres") && html.includes("1 por marcar"));
  assert.match(ver("deudas"), /id="parte-deudas"[\s\S]*Prima/);
  assert.match(ver("deudas"), /s-deudas elegida/);
  b.anotar(d, null, { tipo: "gasto", valor: "9.000.000", cat: "otro", nota: "", fecha });
  assert.ok(ver().includes("Te faltan") && !arcos(ver()).some((x) => x[1] === "s-libre"));
  const [a2, m2] = [anio + 3, m]; // un mes sin crear no se cae
  for (const x of PARTES) assert.ok(!/undefined|NaN/.test(v.mes(d, fecha, a2, m2, x)));
});

test("el reloj del inicio: un pedazo por día y el centro según el día elegido", () => {
  const punto = (dia, n) => { const g = (dia - 0.5) / n * 2 * Math.PI; return [Math.sin(g) * 100, -Math.cos(g) * 100]; };
  for (const n of [28, 29, 30, 31]) for (let k = 1; k <= n; k++) assert.equal(v.diaEnReloj(...punto(k, n), n), k);
  assert.equal(v.diaEnReloj(0, -100, 31), 1); // justo arriba empieza el mes
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  b.anotar(d, null, { tipo: "gasto", valor: "20.000", cat: "comida", nota: "Almuerzo", fecha: "2026-12-04" });
  for (const x of ["10.000", "15.000"]) b.anotar(d, null, { tipo: "gasto", valor: x, cat: "otro", nota: `Cosa ${x}`, fecha: "2026-12-05" });
  const ver = (diaReloj) => String(v.inicio(d, HOY, { diaReloj })).split('class="lo-que-sigue"')[0];
  assert.equal(ver(null).match(/<path class="(pasado|hoy|falta)/g).length, 31);
  assert.equal(ver(null).match(/<path class="pasado/g).length, 5);
  assert.ok(/Hoy (puedes gastar|gastaste|te pasaste)/.test(ver(null)) && !ver(null).includes("Volver a hoy"));
  assert.ok(ver(4).includes("viernes 4") && ver(4).includes("Almuerzo") && ver(4).includes("Volver a hoy"));
  assert.ok(ver(5).includes("2 movimientos") && ver(5).includes("Cosa 10.000") && ver(5).includes("Cosa 15.000"));
  assert.ok(ver(20).includes("Nada este día"));
  assert.ok(!/undefined|NaN/.test(ver(31)));
});

test("la tarjeta se vacía al mover el control y muestra la compra elegida", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  Object.assign(d.conf, { cupo: 1000000, cuotaManejo: 0, diaCorte: 15, diaPago: 30 });
  assert.ok(String(v.tarjeta(d, HOY)).includes("Aún no tienes compras")); // sin compras no se cae
  const una = b.guardarCompra(d, null, { nombre: "Nevera", valor: "600.000", cuotas: "3", fecha: "2026-12-01", sinInteres: "on", notas: "" });
  const dos = b.guardarCompra(d, null, { nombre: "Tenis", valor: "200.000", cuotas: "2", fecha: "2026-12-03", sinInteres: "on", notas: "" });
  const larga = b.guardarCompra(d, null, { nombre: "Viaje", valor: "24.000", cuotas: "24", fecha: "2026-12-04", sinInteres: "on", notas: "" });
  const pasos = dom.pasosTarjeta(d.compras, d.conf, HOY);
  assert.deepEqual(pasos.slice(0, 4).map((x) => Math.round(x.cupo.utilizado)), [824000, 523000, 222000, 21000]);
  assert.deepEqual([pasos.length, Math.round(pasos.at(-1).cupo.utilizado)], [25, 0]);
  assert.deepEqual([pasos[2].terminan, pasos[3].terminan, pasos.at(-1).terminan], [["Tenis"], ["Nevera"], ["Viaje"]]);
  assert.deepEqual(d.compras.map((c) => c.pagos.length), [0, 0, 0]); // mirar no registra pagos
  const ver = (x) => String(v.tarjeta(d, HOY, x));
  assert.ok(ver().includes("Puedes gastar") && ver().includes("$ 176.000") && ver().includes("Ojo: pasaste del 70 %"));
  assert.ok(ver({ paso: 2 }).includes("Terminas de pagar Tenis") && ver({ paso: 2 }).includes("$ 778.000"));
  assert.ok(ver({ paso: 99 }).includes("No debes nada")); // si hay menos meses, se queda en el último
  assert.match(ver({ elegida: una }), new RegExp(`compra-vista" href="#/tarjeta/${una}"`));
  assert.match(ver({ elegida: dos }), new RegExp(`compra-vista" href="#/tarjeta/${dos}"`));
  assert.ok(!/undefined|NaN/.test(ver({ paso: 5, elegida: larga })));
});
