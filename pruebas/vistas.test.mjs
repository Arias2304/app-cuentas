import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generar } from "../herramientas/version.mjs";
import * as b from "../js/datos.js";
import * as dom from "../js/dominio.js";
import { corto } from "../js/formato.js";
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
  const pantallas = [...PARTES.map((x) => v.inicio(d, HOY, 2026, 12, { parte: x })), v.inicio(d, HOY, 2026, 12, { cara: "dias" }), v.inicio(d, HOY, 2027, 1, { cara: "dias" }), v.calendario(d, HOY), v.calendario(d, HOY, { cara: "grafica" }), v.tarjeta(d, HOY), v.tarjeta(d, HOY, { paso: 1 }), v.detalleCompra(d, HOY, b.compra(d, c)), v.formCompra(d, HOY, b.compra(d, c)),
    v.planes(d, HOY), v.detalleAhorro(d, HOY, b.ahorro(d, a)), v.formAhorro(b.ahorro(d, a)), v.planes(d, HOY, { deudas: true, paso: 0 }), v.detalleDeuda(d, HOY, b.deuda(d, x)), v.formDeuda(HOY, b.deuda(d, x)), v.formDeuda(HOY), v.proyeccion(d, HOY), v.ajustes(d, HOY, AJUSTES)].map(String);
  for (const html of pantallas) {
    assert.ok(!html.includes("<img src=x") && !html.includes('onerror="'));
    assert.ok(!/undefined|NaN|\[object|>(true|false)</.test(html), html.match(/.{60}(undefined|NaN|\[object|>(true|false)<).{30}/s)?.[0]);
  }
  for (const i of [0, 1, 2, 3, 4]) assert.ok(pantallas[i].includes("&#60;img"), PARTES[i]);
});

test("sin tarjeta no se muestra nada de la tarjeta", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "15", "mes-mensual-0": "12", "anio-mensual-0": "2026" }, HOY);
  const html = [v.menu(d, "inicio"), v.calendario(d, HOY), v.inicio(d, HOY, 2026, 12, { cara: "dias" }), ...PARTES.map((x) => v.inicio(d, HOY, 2026, 12, { parte: x })), v.proyeccion(d, HOY, { valor: 500000 })].join("");
  assert.ok(!/tarjeta</i.test(html) && !html.includes("#/tarjeta"));
});

test("el calendario pasa de un mes a otro", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "15", "mes-mensual-0": "12", "anio-mensual-0": "2026" }, HOY);
  for (const visto of [0, 1, 12]) {
    const html = String(v.calendario(d, HOY, { visto }));
    assert.ok(!/undefined|NaN|Infinity|\[object|>(true|false)</.test(html));
    assert.equal(html.includes("Volver a hoy"), visto > 0);
    assert.equal(/Mes siguiente" disabled/.test(html), visto === 12);
    assert.ok(/Mes anterior" disabled/.test(html) === (visto === 0));
  }
  assert.ok(String(v.calendario(d, HOY, { visto: 1 })).includes("<strong>enero 2027</strong>"));
});

test("el calendario pone el valor en cada día, la franja hasta el pago y la semana del día elegido", () => {
  assert.deepEqual([0, 900, 80000, 95400, 999499, 999500, 2400000, 12000000].map(corto), ["0", "900", "80k", "95k", "999k", "1\u202fM", "2,4\u202fM", "12\u202fM"]);
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026" }, HOY);
  Object.assign(d.conf, { cupo: 1000000, cuotaManejo: 0, diaCorte: 15, diaPago: 30 });
  b.anotar(d, null, { tipo: "gasto", valor: "100.000", cat: "mercado", nota: "", fecha: "2026-12-02" });
  b.guardarCompra(d, null, { nombre: "Nevera", valor: "900.000", cuotas: "12", fecha: "2026-12-04", sinInteres: "on", notas: "" });
  b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "300.000", inicio: "2026-12-03", meses: "2" });
  const ver = (x) => String(v.calendario(d, HOY, x)).replaceAll("\u00a0", " "), html = ver(), dia = (n) => html.match(new RegExp(`<button[^>]*data-n="${n}" aria-pressed.*?</button>`, "s"))[0];
  assert.match(dia(2), /<small class="">100k<\/small>.*raya s-dia/);
  assert.match(dia(3), /<small class="tarde">150k<\/small>.*raya s-ahorros/);
  assert.ok(!dia(4).includes("<small") && dia(4).includes("raya s-tarjeta") && dia(4).includes("Nevera, ")); // la compra no mueve plata
  assert.ok(!dia(5).includes("<i"));
  assert.match(dia(30), /class="entra">\+1\u202fM<.*class="falta">75k</);
  assert.deepEqual([5, 6, 7, 30, 31].map((n) => /class="dia-cal(.*?)"/.exec(dia(n))[1]), ["", " hoy tramo empieza termina", " tramo empieza", " tramo termina", ""]);
  assert.ok(html.includes("Semana del 1 al 6") && html.includes("Sale $ 250.000") && /Tienes sin marcar<.*\$ 150\.000.*Nada más antes de que te paguen, el miércoles 30/s.test(html));
  assert.ok(ver({ dia: 9 }).includes("Semana del 7 al 13") && ver({ dia: 9 }).includes("Esta semana no se mueve plata"));
  const enero = ver({ visto: 1 });
  assert.ok(enero.includes("Entra</small>") && !enero.includes("dia-cal tramo") && !enero.includes("Te falta pagar"));
});

test("sw.js está al día (si falla: npm run version)", () => {
  assert.equal(readFileSync(new URL("../sw.js", import.meta.url), "utf8").replaceAll("\r\n", "\n"), generar());
});

test("el círculo de Inicio reparte lo que entró y muestra la parte elegida", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  const [anio, m] = Object.keys(d.meses).sort()[0].split("-").map(Number), fecha = `${anio}-${String(m).padStart(2, "0")}-10`;
  b.guardarCategoria(d, null, { nombre: "Casa", valor: "250.000", tipo: "gasto_fijo" });
  d.meses[`${anio}-${String(m).padStart(2, "0")}`].mov[d.categorias.find((x) => x.nombre === "Casa").id] = 250000;
  b.anotar(d, null, { tipo: "gasto", valor: "50.000", cat: "comida", nota: "", fecha });
  b.guardarDeuda(d, null, { nombre: "Prima", valor: "100.000", meses: "1", inicio: fecha });
  const ver = (parte) => String(v.inicio(d, fecha, anio, m, { parte })), arcos = (html) => [...html.matchAll(/<circle class="(s-[a-z]+)([^"]*)"[^>]*stroke-dasharray="([\d.]+) ([\d.]+)"/g)];
  const p = b.panel(d, anio, m, fecha), html = ver();
  const suma = arcos(html).reduce((s, x) => s + Number(x[3]) + 3, 0), vuelta = Number(arcos(html)[0][4]);
  assert.ok(Math.abs(suma - vuelta) < 0.1, `${suma} de ${vuelta}`); // con los espacios entre partes, da la vuelta completa
  assert.deepEqual(arcos(html).map((x) => x[1]), ["s-dia", "s-fijos", "s-deudas", "s-libre"]); // las partes en cero no se dibujan
  assert.equal(p.resumen.libre, p.resumen.ingresos - 400000);
  assert.ok(html.includes('id="parte-libre"') && html.includes("Te quedan libres") && html.includes("Lo que sigue") && html.includes("1 por marcar"));
  assert.match(ver("deudas"), /id="parte-deudas"[\s\S]*Prima/);
  assert.match(ver("deudas"), /s-deudas elegida/);
  b.anotar(d, null, { tipo: "gasto", valor: "9.000.000", cat: "otro", nota: "", fecha });
  assert.ok(ver().includes("Te faltan") && !arcos(ver()).some((x) => x[1] === "s-libre"));
  const [a2, m2] = [anio + 3, m]; // un mes sin crear no se cae
  for (const x of PARTES) assert.ok(!/undefined|NaN/.test(v.inicio(d, fecha, a2, m2, { parte: x })));
});

test("el reloj del inicio: un pedazo por día y el centro según el día elegido", () => {
  const punto = (dia, n) => { const g = (dia - 0.5) / n * 2 * Math.PI; return [Math.sin(g) * 100, -Math.cos(g) * 100]; };
  for (const n of [28, 29, 30, 31]) for (let k = 1; k <= n; k++) assert.equal(v.diaEnReloj(...punto(k, n), n), k);
  assert.equal(v.diaEnReloj(0, -100, 31), 1); // justo arriba empieza el mes
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  b.anotar(d, null, { tipo: "gasto", valor: "20.000", cat: "comida", nota: "Almuerzo", fecha: "2026-12-04" });
  for (const x of ["10.000", "15.000"]) b.anotar(d, null, { tipo: "gasto", valor: x, cat: "otro", nota: `Cosa ${x}`, fecha: "2026-12-05" });
  const ver = (diaReloj) => String(v.inicio(d, HOY, 2026, 12, { cara: "dias", diaReloj })).split('id="detalle-mes"')[0];
  assert.equal(ver(null).match(/<path class="(pasado|hoy|falta)/g).length, 31);
  assert.equal(ver(null).match(/<path class="pasado/g).length, 5);
  assert.ok(/Te (quedan libres|faltan)/.test(ver(null)) && !ver(null).includes("Volver a hoy"));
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

test("los frascos juntan ahorros y deudas y dejan probar otro valor al mes", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  const ver = (x) => String(v.planes(d, HOY, x)).replaceAll("\u00a0", " ");
  assert.ok(ver().includes("Aún no tienes planes"));
  const a = b.guardarAhorro(d, null, { objetivo: "Viaje", valor: "600.000", inicio: "2026-12-15", meses: "6" });
  const idea = b.guardarAhorro(d, null, { objetivo: "Bicicleta", valor: "900.000", inicio: "", meses: "" });
  const x = b.guardarDeuda(d, null, { nombre: "Préstamo", valor: "300.000", meses: "3", inicio: "2026-12-18", tasa: "2" });
  const visto = (t) => t.match(/plan-visto"><header><h2>([^<]*)/)[1];
  assert.deepEqual([visto(ver()), visto(ver({ deudas: true })), visto(ver({ elegido: `a${idea}` })), visto(ver({ elegido: "a999" }))], ["Viaje", "Préstamo", "Bicicleta", "Viaje"]);
  assert.ok(ver().includes("Aportar $ 100.000") && ver().includes("may 2027"));
  assert.ok(ver({ elegido: `a${idea}` }).includes("Ponerle fecha"));
  // lo que toca termina en la fecha del plan y poner el doble, en la mitad
  assert.deepEqual(dom.terminarCon(600000, 0, 100000, 2026, 12), { meses: 6, anio: 2027, mes: 5, total: 600000 });
  assert.equal(dom.terminarCon(600000, 0, 200000, 2026, 12).meses, 3);
  const cuota = dom.proximoPago(b.deuda(d, x), HOY).planeado, plan = dom.terminarCon(300000, 0.02, cuota, 2026, 12);
  assert.deepEqual([plan.meses, Math.round(plan.total)], [3, Math.round(dom.faltaDeuda(b.deuda(d, x), HOY))]);
  assert.ok(dom.terminarCon(300000, 0.02, cuota * 2, 2026, 12).total < plan.total);
  assert.equal(dom.terminarCon(300000, 0.02, 6000, 2026, 12), null); // solo cubre los intereses
  for (const [p, tope] of [[100000, 600000], [33333.33, 100000], [100000, 100000], [1, 1], [7, 7]]) {
    const vs = dom.valoresAlMes(p, tope);
    assert.ok(vs.includes(Math.round(p)) && vs.at(-1) <= tope && vs.length <= 35 && new Set(vs).size === vs.length);
  }
  for (let i = 0; i < 40; i++) for (const e of [`a${a}`, `d${x}`]) assert.ok(!/undefined|NaN/.test(ver({ elegido: e, paso: i })));
  // después de aportar, el botón dice «más» y el mes siguiente es el que toca
  b.aportar(d, a, { valor: "100000", fecha: HOY });
  assert.ok(ver().includes("ya aportaste $ 100.000. En enero toca $ 100.000") && ver().includes("Aportar $ 100.000 más"));
  b.aportar(d, a, { valor: "500000", fecha: HOY });
  assert.ok(ver().includes("Meta cumplida") && visto(ver()) === "Préstamo");
  assert.ok(String(v.planes(d, "2027-08-01")).includes("El plazo terminó")); // vencida: no se cae
});

test("las montañas dejan probar una compra sin guardarla", () => {
  const nueva = (tarjeta) => {
    const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "11", "anio-mensual-0": "2026", tema: "neon" }, HOY);
    if (tarjeta) Object.assign(d.conf, { conTarjeta: true, cupo: 3000000, cuotaManejo: 0, tasa: 0.02, diaCorte: 15, diaPago: 30 });
    return d;
  };
  const d = nueva(true), igual = JSON.stringify(d), ver = (x, y = d) => String(v.proyeccion(y, HOY, x));
  const r = b.probarCompra(d, HOY, { valor: 600000, cuotas: 3, sinInteres: true });
  const bajan = r.despues.meses.map((x, i) => Math.round(r.antes.meses[i].libre - x.libre));
  assert.deepEqual([bajan.filter(Boolean), r.afectados.length, r.cuota, r.intereses], [[200000, 200000, 200000], 3, 200000, 0]);
  assert.ok(b.probarCompra(d, HOY, { valor: 600000, cuotas: 3, sinInteres: false }).intereses > 0);
  assert.ok(ver({ valor: 600000, cuotas: 3 }).includes("Te alcanza"));
  assert.ok(ver({ valor: 2500000, cuotas: 1 }).includes("No te alcanza") && !ver({ valor: 2500000, cuotas: 1 }).includes("No cabe"));
  assert.ok(ver({ valor: 5000000, cuotas: 36 }).includes("No cabe en tu cupo"));
  assert.equal(JSON.stringify(d), igual); // probar no cambia las cuentas
  const sin = nueva(false), x = b.probarCompra(sin, HOY, { valor: 300000, cuotas: 6 });
  assert.deepEqual([x.afectados, x.antes.meses[0].libre - x.despues.meses[0].libre, x.antes.meses[1].libre], [[0], 300000, x.despues.meses[1].libre]);
  assert.ok(!ver({ valor: 300000 }, sin).includes("cuotas-prueba"));
  assert.deepEqual([0, 0.05, 0.5, 1, 2].map(v.mesEnMonte), [0, 0, 6, 11, 11]);
  assert.ok(v.PRECIOS.every((p, i) => !i || p > v.PRECIOS[i - 1]));
  for (let i = 0; i < 12; i++) for (const y of [d, sin]) assert.ok(!/undefined|NaN/.test(ver({ elegido: i, valor: i * 700000 }, y)));
});

test("Inicio une la plata y los días, también en otros meses", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "11", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  b.guardarDeuda(d, null, { nombre: "Prima", valor: "200.000", meses: "2", inicio: "2026-12-28" });
  const ver = (a, m, x) => String(v.inicio(d, HOY, a, m, x)), detalle = (html) => html.split('id="detalle-mes"')[1];
  assert.ok(detalle(ver(2026, 12)).includes("Lo que sigue") && detalle(ver(2026, 12)).includes("Prima"));
  assert.ok(!detalle(ver(2026, 12, { parte: "ingresos" })).includes("Lo que sigue")); // una sola lista a la vez
  const enero = ver(2027, 1, { cara: "dias" });
  assert.equal(enero.match(/<path class="falta/g).length, 31);
  assert.ok(enero.includes("Día por día") && /Libre en el mes|Te faltan/.test(enero) && !enero.includes("Te quedan libres") && !enero.includes("anotar-rapido"));
  assert.equal(ver(2026, 11, { cara: "dias" }).match(/<path class="pasado/g).length, 30);
  assert.ok(ver(2027, 1, { cara: "dias", diaReloj: 28 }).includes("Ver todo el mes"));
  for (const [a, m] of [[2000, 1], [2026, 11], [2027, 2], [2100, 12]]) for (const x of [{}, { cara: "dias" }, { cara: "dias", diaReloj: 31 }]) assert.ok(!/undefined|NaN|Infinity|>(true|false)</.test(ver(a, m, x)));
  const menu = String(v.menu(d, "calendario"));
  assert.ok(menu.includes("#/calendario") && !menu.includes("#/mes"));
});

test("la gráfica: arriba lo que entra, abajo lo que sale, y avisa lo que no tiene día", () => {
  assert.deepEqual([v.diaEnBarras(0, 31), v.diaEnBarras(0.5, 31), v.diaEnBarras(1, 31), v.diaEnBarras(-1, 28), v.diaEnBarras(2, 28)], [1, 16, 31, 1, 28]);
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "900.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026" }, HOY);
  b.anotar(d, null, { tipo: "gasto", valor: "300.000", cat: "mercado", nota: "", fecha: "2026-12-02" });
  b.agregarExtra(d, 2026, 12, { tipo: "gasto", nombre: "Viejo", valor: "50.000" });
  const ver = (dia, visto = 0) => String(v.calendario(d, HOY, { dia, visto, cara: "grafica" })).replaceAll("\u00a0", " "), html = ver(2);
  assert.equal(html.match(/class="barra-dia/g).length, 31);
  assert.ok(html.includes('style="height:9.00rem"></i>') && html.includes('style="height:3.00rem"></i>')); // la misma escala arriba y abajo
  assert.ok(html.includes("2 de diciembre: sale <strong>$ 300.000") && html.includes("No salen $ 50.000 que no tienen día") && !html.includes('class="dia-cal'));
  assert.ok(ver(3).includes("no se mueve plata") && !String(v.calendario(d, HOY)).includes("cara-grafica"));
  assert.ok(!/undefined|NaN|Infinity|>(true|false)</.test(html + ver(null, 2)));
});

test("lo atrasado y lo pagado a medias se ven en el mes, la compra y Futuro", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "2.000.000", "dia-mensual-0": "30", "mes-mensual-0": "1", "anio-mensual-0": "2027", tema: "dulce",
    conTarjeta: "on", tasa: "2", cuotaManejo: "0", cupo: "3.000.000", diaCorte: "15", diaPago: "30" }, HOY);
  const n = b.guardarCompra(d, null, { nombre: "Silla", valor: "600.000", cuotas: "2", fecha: "2026-12-01", sinInteres: "on" }), hoy = "2027-03-10"; // dos atrasadas
  const mes = () => String(v.inicio(d, hoy, 2027, 3, { parte: "tarjeta" }));
  assert.match(mes(), /Atrasado[\s\S]*era del 30\/12\/2026[\s\S]*Total atrasado/);
  const ids = [...mes().matchAll(/ id="([^"]+)"/g)].map((x) => x[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(String(v.proyeccion(d, hoy)), /Solo falta lo atrasado/);
  b.pagarVencidas(d, hoy);
  b.valorPagado(d, n, 1, "100.000");
  const compra = String(v.detalleCompra(d, hoy, b.compra(d, n)));
  assert.match(compra, /faltan \$ 200\.000[\s\S]*perdonar-falta/);
  assert.match(compra, /1 de 2 cuotas pagadas/);
  assert.match(String(v.formCompra(d, hoy, b.compra(d, n))), /name="tasa" value="2"/);
  assert.doesNotMatch(String(v.formCompra(d, hoy)), /name="tasa"/);
});

test("lo que quedó del mes anterior se ve en los dos meses y se puede corregir", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "2.000.000", "dia-mensual-0": "30", "mes-mensual-0": "1", "anio-mensual-0": "2027", tema: "dulce" }, HOY), hoy = "2027-01-02";
  assert.match(String(v.inicio(d, hoy, 2027, 1)), /Al crearlo se suman \$ 2\.000\.000 que te quedaron de diciembre/);
  b.crearMes(d, 2027, 1);
  const ver = (a, m, parte) => String(v.inicio(d, hoy, a, m, { parte }));
  assert.match(ver(2027, 1, "ingresos"), /Te quedó de diciembre[\s\S]*value="2\.000\.000" data-cambio="sobrante"/);
  assert.match(ver(2027, 1, "libre"), /de \$ 4\.000\.000 con lo de diciembre/);
  assert.match(ver(2026, 12, "libre"), /Pasó a enero 2027/);
  assert.match(ver(2026, 12, "libre"), /de \$ 2\.000\.000 que entraron/);
  b.crearMes(d, 2027, 2);
  assert.match(ver(2027, 2, "ingresos"), /Lo que te quede libre en enero se sumará aquí/);
  b.corregirSobrante(d, 2027, 1, "0", hoy);
  assert.match(ver(2027, 1, "ingresos"), /usar ese valor/);
  assert.match(ver(2027, 1, "libre"), /que entraron/);
});

test("los gastos diarios se corrigen desde la lista, por días y el calendario", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "2.000.000", "dia-mensual-0": "30", "mes-mensual-0": "1", "anio-mensual-0": "2027", tema: "dulce",
    conTarjeta: "on", tasa: "2", cuotaManejo: "0", cupo: "3.000.000", diaCorte: "15", diaPago: "30" }, HOY);
  b.anotar(d, null, { tipo: "gasto", valor: "20.000", cat: "comida", nota: "Almuerzo", fecha: HOY });
  const n = d.meses["2026-12"].extras[0].id, c = b.anotarConTarjeta(d, null, { valor: "50.000", cat: "salidas", nota: "Cine", fecha: "2026-12-05" });
  const pantallas = [v.inicio(d, HOY, 2026, 12, { parte: "dia" }), v.calendario(d, HOY)].map(String);
  for (const p of pantallas) { assert.ok(p.includes(`data-clic="editar-anotado" data-id="${n}"`)); assert.ok(p.includes(`href="#/tarjeta/${c}/editar"`)); }
  assert.ok(String(v.inicio(d, HOY, 2026, 12, { cara: "dias" })).includes(`data-clic="editar-anotado" data-id="${n}"`)); // aunque sea el único del día
  b.anotar(d, n, { tipo: "gasto", valor: "25.000", cat: "salidas", nota: "Cena", fecha: "2026-12-04" });
  assert.deepEqual(d.meses["2026-12"].extras, [{ id: n, tipo: "gasto", nombre: "Cena", valor: 25000, fecha: "2026-12-04", cat: "salidas" }]);
  assert.equal(b.panel(d, 2026, 12, HOY).resumen.libre, 1975000);
});

test("Inicio abre en el pago de la quincena de hoy y deja ver el otro y todo el mes", () => {
  const d = b.empezar({ tema: "dulce", frecuencia: "quincenal", "valor-quincenal-0": "1.000.000", "valor-quincenal-1": "1.000.000", "dia-quincenal-0": "15", "dia-quincenal-1": "30",
    "mes-quincenal-0": "1", "anio-quincenal-0": "2027", "mes-quincenal-1": "2", "anio-quincenal-1": "2027", "g-casa": "900.000" }, "2027-01-02");
  const ver = (x = {}, m = 1) => String(v.inicio(d, "2027-01-02", 2027, m, x)), marcado = (t) => /data-n="([^"]+)" aria-pressed="true"/.exec(t)?.[1];
  assert.match(ver(), /Te quedan libres<\/small><strong class="">\$ 100\.000<\/strong><small>hasta el 14 de enero/);
  assert.match(ver(), /Un gasto fijo no tiene día/);
  assert.match(ver({ pago: 1 }), /Tendrás libres[\s\S]*todavía no cuentes con esa plata[\s\S]*Te sobra del pago del 30/);
  assert.match(ver({ pago: "mes" }), /\$ 1\.100\.000[\s\S]*Lo que sigue/);
  assert.deepEqual([marcado(ver()), marcado(ver({ pago: 1 })), marcado(ver({ pago: "mes" }))], ["0", "1", "mes"]);
  b.crearMes(d, 2027, 2);
  assert.equal(marcado(ver({}, 2)), "mes");
  for (const parte of PARTES) for (const pago of [0, 1, "mes"]) {
    const t = ver({ parte, pago }), ids = [...t.matchAll(/ id="([^"]+)"/g)].map((x) => x[1]);
    assert.doesNotMatch(t, /undefined|NaN|\[object|Primera quincena/);
    assert.equal(new Set(ids).size, ids.length);
  }
  const mensual = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "2.000.000", "dia-mensual-0": "30", "mes-mensual-0": "1", "anio-mensual-0": "2027", tema: "dulce" }, HOY);
  assert.doesNotMatch(String(v.inicio(mensual, HOY, 2026, 12)), /ver-pago/);
});

test("el frasco de una deuda empieza vacío y se llena con lo pagado", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "30", "mes-mensual-0": "12", "anio-mensual-0": "2026", tema: "neon" }, HOY);
  const x = b.guardarDeuda(d, null, { nombre: "Préstamo", valor: "300.000", meses: "3", inicio: "2026-12-18", tasa: "" });
  const nivel = () => Number(/scaleY\(([\d.]+)\)/.exec(String(v.planes(d, HOY)))?.[1]);
  assert.equal(nivel(), 0);
  b.pagarDeuda(d, x, { valor: "75.000", fecha: HOY });
  assert.equal(nivel(), 0.25);
  assert.ok(String(v.planes(d, HOY)).includes("llevas pagado el 25"));
});
