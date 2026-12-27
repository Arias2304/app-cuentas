import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { generar } from "../herramientas/version.mjs";
import * as b from "../js/datos.js";
import * as v from "../js/vistas.js";

const HOY = "2026-12-06", MALO = `<img src=x onerror="alert('1')">`;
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
  const pantallas = [v.inicio(d, HOY, {}), v.mes(d, HOY, 2026, 12), v.tarjeta(d, HOY, "todas"), v.detalleCompra(d, HOY, b.compra(d, c)), v.formCompra(d, HOY, b.compra(d, c)),
    v.ahorros(d, HOY), v.detalleAhorro(d, HOY, b.ahorro(d, a)), v.formAhorro(b.ahorro(d, a)), v.deudas(d, HOY), v.detalleDeuda(d, HOY, b.deuda(d, x)), v.formDeuda(HOY, b.deuda(d, x)), v.formDeuda(HOY), v.proyeccion(d, b.proyeccion(d, HOY)), v.ajustes(d, HOY, AJUSTES)].map(String);
  for (const html of pantallas) {
    assert.ok(!html.includes("<img src=x") && !html.includes('onerror="'));
    assert.ok(!/undefined|NaN|\[object|>(true|false)</.test(html), html.match(/.{60}(undefined|NaN|\[object|>(true|false)<).{30}/s)?.[0]);
  }
  assert.ok(pantallas[1].includes("&#60;img"));
});

test("sin tarjeta no se muestra nada de la tarjeta", () => {
  const d = b.empezar({ frecuencia: "mensual", "valor-mensual-0": "1.000.000", "dia-mensual-0": "15", "mes-mensual-0": "12", "anio-mensual-0": "2026" }, HOY);
  const html = [v.menu(d, "mes"), v.inicio(d, HOY, {}), v.mes(d, HOY, 2026, 12), v.proyeccion(d, b.proyeccion(d, HOY))].join("");
  assert.ok(!/tarjeta</i.test(html) && !html.includes("#/tarjeta"));
});

test("sw.js está al día (si falla: npm run version)", () => {
  assert.equal(readFileSync(new URL("../sw.js", import.meta.url), "utf8").replaceAll("\r\n", "\n"), generar());
});
