// Cambios sobre las cuentas de una persona. `d` es el objeto que se guarda en el dispositivo.
// Las funciones lo modifican directamente y lanzan Aviso si lo que se pide no se puede hacer.
import * as dom from "./dominio.js";
import { Aviso, fecha, leerFecha, leerPesos, nombreMes, redondear } from "./formato.js";

export const VERSION = 9; // 2: conf.pagos en lugar de diaSalario y usoSalario; fechas en cada mes; pago en cada categoría. 3: fecha y categoría en los extras. 4: fecha null si no se sabe el día. 5: con el día de pago antes que el de corte, se paga al mes siguiente del corte. 6: medios en cada categoría. 7: deudas. 8: dia en cada categoría. 9: tasa en cada compra y falta en los pagos a medias; sobro en los meses
export const TIPOS = { ingreso: "Ingreso", gasto_fijo: "Gasto fijo" };
export const TEMAS = { "mascotas-todos": "La manada", "mascotas-gatos": "Gatos", "mascotas-perro": "Pincher", dulce: "Dulce", "dulce-noche": "Dulce noche", neon: "Costa Neón" };
const CONF = { tasa: 0.02, cuotaManejo: 0, cupo: 0, diaCorte: 15, diaPago: 30, conTarjeta: false };
export const PAGOS = { mensual: [{ dia: 30, adelanto: 1 }], quincenal: [{ dia: 15, adelanto: 0 }, { dia: 30, adelanto: 1 }] }; // lo que se propone
export const NOMBRES_PAGO = { mensual: ["Salario"], quincenal: ["Primera quincena", "Segunda quincena"] };
/** Las quincenas se nombran por su día («Pago del 15»), salvo que la persona les haya puesto otro nombre. */
export const nombrePago = (nombre, dia) => (NOMBRES_PAGO.quincenal.includes(nombre) ? `Pago del ${dia}` : nombre);
const nombreDe = (d, c) => (c.pago !== null && d.conf.pagos[c.pago] ? nombrePago(c.nombre, d.conf.pagos[c.pago].dia) : c.nombre);
export const frecuencia = (conf) => (conf.pagos.length === 2 ? "quincenal" : "mensual");

export const nuevo = (hoy) => ({
  version: VERSION, tema: "mascotas-todos", conf: { ...CONF, pagos: structuredClone(PAGOS.mensual) }, pagosHasta: hoy, ultimaCopia: null, creado: hoy, sig: 1,
  categorias: [], cambios: [], meses: {}, compras: [], ahorros: [], deudas: [],
});
const id = (d) => d.sig++;
const exigir = (x) => { if (!x) throw new Aviso("Eso ya no existe. Vuelve a abrir la pantalla."); return x; };
const buscar = (lista, n) => exigir(lista.find((x) => x.id === Number(n)));
const quitar = (lista, x) => lista.splice(lista.indexOf(exigir(x)), 1);
const texto = (t, vacio, max = 100) => {
  const limpio = String(t ?? "").trim().slice(0, max);
  if (!limpio) throw new Aviso(vacio);
  return limpio;
};
const entero = (t, min, max, aviso) => {
  const n = /^\d{1,4}$/.test(String(t).trim()) ? Number(t) : NaN;
  if (!(n >= min && n <= max)) throw new Aviso(aviso);
  return n;
};
const pesosDe = (t, vacio) => { const n = leerPesos(t); if (!n) throw new Aviso(vacio); return n; };
const fechaDe = (t, aviso) => { const f = leerFecha(t); if (!f) throw new Aviso(aviso); return f; };

// --- Consultas ---------------------------------------------------------------
export const compra = (d, n) => buscar(d.compras, n);
export const ahorro = (d, n) => buscar(d.ahorros, n);
export const deuda = (d, n) => buscar(d.deudas, n);
export const usaTarjeta = (d) => d.conf.conTarjeta || d.compras.length > 0;
export const ingresosFijos = (d) => d.categorias.filter((c) => c.tipo === "ingreso" && c.activa);
const cambiosDe = (d, cat) => d.cambios.filter((x) => x.cat === cat);

// --- Gastos fijos con la tarjeta ---
// `medios` de cada categoría: con qué se paga desde cada mes. `dia` es el día en que lo cobran a la tarjeta, o null si sale del dinero libre.
const medioEn = (c, k) => c.medios.filter((x) => x.desde <= k).at(-1)?.dia ?? null;
/** Cuánto de los gastos fijos de ese mes se paga con la tarjeta. `mov` es el valor de cada categoría. */
const fijosConTarjeta = (d, anio, mes, mov) => d.categorias.reduce((s, c) => s + (medioEn(c, dom.clave(anio, mes)) ? mov[c.id] ?? 0 : 0), 0);
/** Los gastos fijos que se pagan con la tarjeta, como compras a 1 cuota: una por mes, hasta el mes `hasta` (AAAA-MM).
 *  No se guardan: salen del valor de cada mes, así que siempre coinciden con él. Se dan por pagadas el día de pago. */
function cargosFijos(d, hoy, hasta) {
  return d.categorias.flatMap((c) => {
    const cargos = [];
    if (!c.medios.length) return cargos;
    for (let x = c.medios[0].desde.split("-").map(Number); dom.clave(...x) <= hasta; x = dom.sumarMeses(...x, 1)) {
      const k = dom.clave(...x), dia = medioEn(c, k);
      if (!dia) continue;
      const valor = d.meses[k] ? d.meses[k].mov[c.id] ?? 0 : c.activa ? valoresEn(d, ...x)[c.id] : 0;
      if (!valor) continue;
      const cargo = { id: `fijo-${c.id}-${k}`, fijo: true, nombre: c.nombre, valor, cuotas: 1, fecha: dom.conDia(...x, dia), sinInteres: true, notas: "", pagos: [] };
      if (dom.fechaCuota(cargo, 1, d.conf) <= hoy) cargo.pagos.push(dom.pagoDeCuota(cargo, 1, d.conf));
      cargos.push(cargo);
    }
    return cargos;
  });
}
/** Todo lo que ya está cargado a la tarjeta: las compras y los gastos fijos que ya cobraron. */
export const cargadas = (d, hoy) => [...d.compras, ...cargosFijos(d, hoy, hoy.slice(0, 7)).filter((c) => c.fecha <= hoy)];
/** También los gastos fijos que faltan por cobrar hasta ese mes. */
const previstas = (d, hoy, anio, mes) => [...d.compras, ...cargosFijos(d, hoy, dom.clave(anio, mes))];

function movimientosDe(d, fila) {
  const tipo = Object.fromEntries(d.categorias.map((c) => [c.id, c.tipo]));
  const r = { ingresos: 0, gastos: 0, ingresosExtra: 0, gastosExtra: 0, detalle: {}, detalleGastos: {} };
  for (const [cat, valor] of Object.entries(fila.mov)) {
    if (tipo[cat] === "ingreso") { r.ingresos += valor; r.detalle[cat] = valor; } else { r.gastos += valor; r.detalleGastos[cat] = valor; }
  }
  for (const x of fila.extras) r[x.tipo === "ingreso" ? "ingresosExtra" : "gastosExtra"] += x.valor;
  return r;
}

/** La plata libre que pasa del mes anterior, cuando ya terminó. No se guarda: si se corrige ese mes, cambia sola. Solo cuentan los meses desde que
 *  se empezó a usar la app, y un mes en el que faltó plata no resta. `sobro` en el mes es lo que la persona dice que le quedó de verdad.
 *  null si el mes anterior no existe o no ha terminado. */
export function sobrante(d, anio, mes, hoy) {
  const de = dom.sumarMeses(anio, mes, -1), k = dom.clave(...de);
  if (!d.meses[k] || k < d.creado.slice(0, 7) || k >= hoy.slice(0, 7)) return null;
  const p = panel(d, ...de, hoy), corregido = d.meses[dom.clave(anio, mes)]?.sobro ?? null;
  // lo que no se pagó de la tarjeta sigue en el bolsillo: se descuenta como atrasado en el mes de hoy
  const sinPagar = p.cuotas.reduce((s, c) => s + (c.pagada ? 0 : c.falta || c.valor), 0), calculado = Math.max(0, redondear(p.resumen.libre + sinPagar));
  return { de, calculado, corregido: corregido !== null, valor: corregido ?? calculado };
}
/** Lo que de verdad quedó del mes anterior; si es lo calculado, vuelve a cambiar solo. */
export function corregirSobrante(d, anio, mes, valor, hoy) {
  const x = exigir(sobrante(d, anio, mes, hoy)), fila = elMes(d, anio, mes), v = leerPesos(valor);
  if (v === x.calculado) delete fila.sobro; else fila.sobro = v;
}

export function panel(d, anio, mes, hoy) {
  const fila = d.meses[dom.clave(anio, mes)], p = d.conf, cobro = dom.mesDeCobro(anio, mes, p);
  const compras = previstas(d, hoy, anio, mes), aTarjeta = fila ? fijosConTarjeta(d, anio, mes, fila.mov) : 0;
  const t = fila ? movimientosDe(d, fila) : { ingresos: 0, gastos: 0, ingresosExtra: 0, gastosExtra: 0 }, sobra = fila ? sobrante(d, anio, mes, hoy) : null;
  const lista = (tipo) => !fila ? [] : d.categorias.filter((c) => c.tipo === tipo && (c.id in fila.mov || (c.activa && c.pago === null))) // el salario, solo si llegó ese mes
    .map((c) => ({ id: c.id, nombre: nombreDe(d, c), pago: c.pago, valor: fila.mov[c.id] ?? 0, dia: medioEn(c, dom.clave(anio, mes)), diaMes: c.dia }));
  const cuotas = compras.flatMap((c) => {
    const n = dom.numeroCuotaEn(c, ...cobro, p);
    if (!n) return [];
    const pago = c.pagos.find((x) => x.n === n), falta = pago?.falta ?? 0;
    return [{ id: c.id, fijo: !!c.fijo, nombre: c.nombre, n, de: c.cuotas, fecha: dom.fechaCuota(c, n, p), valor: pago ? pago.valor + falta : dom.cuotaMensual(c, p), falta, pagada: !!pago && !falta }];
  });
  // en el mes de hoy, lo que se quedó debiendo de pagos anteriores
  const atrasadas = dom.clave(anio, mes) !== hoy.slice(0, 7) ? [] : dom.atrasadas(compras, p, ...cobro)
    .map(({ c, n, valor }) => ({ id: c.id, fijo: !!c.fijo, nombre: c.nombre, n, de: c.cuotas, fecha: dom.fechaCuota(c, n, p), valor, pagada: false, atrasada: true }));
  const aportes = d.ahorros.flatMap((a) => {
    const x = dom.planDelMes(a, anio, mes, hoy);
    return x ? [{ id: a.id, objetivo: a.objetivo, conMeta: a.valor > 0, ...x }] : [];
  });
  const deudas = d.deudas.flatMap((a) => {
    const x = dom.deudaEnMes(a, anio, mes, hoy);
    return x && (x.pagado || x.planeado >= 0.5) ? [{ id: a.id, nombre: a.nombre, ...x, lista: x.vencida ? x.planeado - x.pagado < 0.5 : !!x.pagado }] : [];
  });
  return {
    sobrante: sobra, atrasadas, deudas, anio, mes, existe: !!fila, fechas: fila?.fechas ?? [], cuotas, aportes,
    resumen: dom.resumenMes(anio, mes, t.ingresos + t.ingresosExtra + (sobra?.valor ?? 0), t.gastos + t.gastosExtra - aTarjeta, d.ahorros, compras, p, hoy, d.deudas),
    tarjeta: dom.resumenTarjeta(...cobro, compras, p), ciclo: dom.cicloDePago(...cobro, p), cupo: dom.cupoEnMes(cargadas(d, hoy), p, anio, mes, hoy),
    proyectado: dom.iso(anio, mes, 1) > hoy, ingresos: lista("ingreso"), gastos: lista("gasto_fijo"),
    ingresosExtra: (fila?.extras ?? []).filter((x) => x.tipo === "ingreso"), gastosExtra: (fila?.extras ?? []).filter((x) => x.tipo === "gasto"),
  };
}

/** Con pago quincenal, el mes de `panel` partido en sus dos pagos: cada uno con la misma forma y solo lo que entra y sale de él, así que
 *  entre los dos suman el mes. Cada cosa va en el último pago que llegó hasta su fecha. Lo que no tiene día sale del primero, para no mostrar
 *  plata de más, y lo atrasado, del de hoy. Lo que sobra (o falta) del primero pasa al segundo: `quincena.viene`.
 *  null si el pago es mensual, el mes no existe o los dos pagos llegan antes de que empiece. */
export function quincenas(d, p, hoy) {
  const { anio, mes } = p, k = dom.clave(anio, mes), inicio = dom.iso(anio, mes, 1), fin = dom.finDeMes(anio, mes);
  if (!p.existe || d.conf.pagos.length !== 2 || p.fechas.length !== 2) return null;
  const pagos = p.fechas.map((f, pago) => ({ pago, dia: d.conf.pagos[pago].dia, fecha: f || dom.fechaSalario(anio, mes, d.conf.pagos[pago]) })).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const corte = pagos[1].fecha, actual = hoy.startsWith(k);
  if (corte <= inicio || corte > fin) return null;
  const cual = (f, sinDia = 0) => (f ? Number(f >= corte) : sinDia), enDia = (n) => (n ? dom.conDia(anio, mes, n) : null), deHoy = actual ? cual(hoy) : 1;
  const suma = (lista, f = (x) => x.valor) => lista.reduce((s, x) => s + f(x), 0);
  // ahorros y deudas: lo registrado, en su fecha; lo que falta, el día de su inicio
  const plan = (x, hechos, pagado, inicia) => {
    const r = [0, 0];
    for (const y of hechos) if (y.fecha.startsWith(k)) r[cual(y.fecha)] += y.valor;
    r[x.vencida ? deHoy : cual(enDia(dom.partes(inicia)[2]))] += Math.max(0, x.valor - pagado);
    return { ...x, partes: r, dia: dom.partes(inicia)[2] };
  };
  const aportes = p.aportes.map((x) => { const a = ahorro(d, x.id); return plan(x, a.aportes, x.aportado, a.inicio); });
  const deudas = p.deudas.map((x) => { const a = deuda(d, x.id); return plan(x, a.pagos, x.pagado, a.inicio); });
  let viene = 0;
  return pagos.map((pago, i) => {
    const mio = (f, sinDia) => cual(f, sinDia) === i, conTarjeta = mio(p.ciclo.pago), suyos = (lista) => lista.filter((x) => x.partes[i] > 0 || (!x.valor && mio(enDia(x.dia)))).map((x) => ({ ...x, enEste: x.partes[i] }));
    const ingresos = p.ingresos.filter((x) => (x.pago === null ? mio(enDia(x.diaMes), 1) : x.pago === pago.pago)), ingresosExtra = p.ingresosExtra.filter((x) => mio(x.fecha, 1));
    const gastos = p.gastos.filter((x) => mio(enDia(x.dia ?? x.diaMes))), gastosExtra = p.gastosExtra.filter((x) => mio(x.fecha));
    const atrasadas = i === deHoy ? p.atrasadas : [], atrasado = suma(atrasadas), sobra = i ? null : p.sobrante;
    const r = { ingresos: suma(ingresos) + suma(ingresosExtra) + (sobra?.valor ?? 0) + Math.max(0, viene), gastos: suma(gastos.filter((x) => !x.dia)) + suma(gastosExtra),
      ahorros: suma(aportes, (x) => x.partes[i]), tarjeta: (conTarjeta ? p.tarjeta.aPagar : 0) + atrasado, atrasado, deudas: suma(deudas, (x) => x.partes[i]) };
    r.libre = r.ingresos + Math.min(0, viene) - r.gastos - r.ahorros - r.tarjeta - r.deudas;
    const desde = i ? corte : inicio, hasta = i ? fin : dom.iso(anio, mes, dom.partes(corte)[2] - 1);
    const q = { ...p, resumen: r, ingresos, ingresosExtra, gastos, gastosExtra, cuotas: conTarjeta ? p.cuotas : [], atrasadas, sobrante: sobra, aportes: suyos(aportes), deudas: suyos(deudas),
      quincena: { i, ...pago, desde, hasta, actual: actual && i === deHoy, llego: pago.fecha <= hoy, paso: hasta < hoy, viene, otro: pagos[1 - i], conTarjeta, sinDia: i ? 0 : gastos.filter((x) => !x.dia && !x.diaMes && x.valor > 0).length } };
    viene = r.libre;
    return q;
  });
}

/** Lo que pasa en el camino de los próximos meses: `i` es el mes. */
function hitos(d, meses, hoy) {
  const en = ([a, m]) => meses.findIndex((x) => x.anio === a && x.mes === m), ultima = meses.findLastIndex((x) => x.tarjeta > 0);
  return [
    ...d.cambios.filter((x) => d.categorias.some((c) => c.id === x.cat && c.activa) && dom.clave(x.anio, x.mes) > hoy.slice(0, 7))
      .map((x) => ({ i: en([x.anio, x.mes]), tipo: "cambio", nombre: buscar(d.categorias, x.cat).nombre, valor: x.valor })),
    { i: ultima < meses.length - 1 ? ultima : -1, tipo: "tarjeta" }, // si el último mes también tiene cuotas, no se sabe cuál es la última
    ...d.deudas.filter((x) => !dom.saldada(x, hoy)).map((x) => ({ i: en(dom.finDeuda(x)), tipo: "deuda", nombre: x.nombre })),
    ...d.ahorros.filter((a) => !dom.esIdea(a) && dom.faltaAhorrar(a) > 0).map((a) => ({ i: en(dom.partes(dom.finAhorro(a)).slice(0, 2)), tipo: "ahorro", nombre: a.objetivo })),
  ].filter((x) => x.i >= 0).sort((x, y) => x.i - y.i);
}

export function proyeccion(d, hoy) {
  const conocidos = Object.fromEntries(Object.entries(d.meses).map(([k, x]) => [k, movimientosDe(d, x)]));
  const activas = d.categorias.filter((c) => c.activa);
  const defecto = movimientosDe(d, { mov: Object.fromEntries(activas.map((c) => [c.id, c.valor])), extras: [] });
  const cambios = {};
  for (const x of d.cambios) if (activas.some((c) => c.id === x.cat)) (cambios[x.cat] ??= []).push(x);
  const tipos = Object.fromEntries(activas.map((c) => [c.id, c.tipo]));
  const inicio = dom.partes(hoy).slice(0, 2), compras = previstas(d, hoy, ...dom.sumarMeses(...inicio, 11)), yaCargadas = cargadas(d, hoy);
  const meses = dom.proyectar(...inicio, 12, conocidos, defecto, d.ahorros, compras, d.conf, hoy, cambios, tipos, (a, m, gastos) => fijosConTarjeta(d, a, m, gastos), d.deudas);
  // solo pasa lo de un mes que ya terminó: lo de los que vienen depende de lo que se gaste
  const sobra = sobrante(d, ...inicio, hoy)?.valor ?? 0;
  meses[0].ingresos += sobra;
  meses[0].libre += sobra;
  return { meses, hitos: hitos(d, meses, hoy), fin: dom.finDeTarjeta(yaCargadas, d.conf), deuda: dom.deudaTotal(yaCargadas, d.conf),
    // un peso o menos es solo el redondeo de los pagos
    ajustado: meses.reduce((a, b) => (b.libre < a.libre - 1 ? b : a)) };
}
/** Cómo quedarían los próximos meses con una compra que todavía no se hace. No guarda nada.
 *  Con la tarjeta se paga por cuotas; si la persona no la usa, sale del dinero libre de este mes. */
export function probarCompra(d, hoy, { valor, cuotas, sinInteres }) {
  const antes = proyeccion(d, hoy);
  if (!(valor > 0)) return { antes, despues: antes };
  if (!usaTarjeta(d)) {
    const meses = antes.meses.map((x, i) => (i ? x : { ...x, gastos: x.gastos + valor, libre: x.libre - valor }));
    return { antes, despues: { ...antes, meses }, afectados: [0] };
  }
  const compra = { id: 0, nombre: "", valor, cuotas, fecha: hoy, sinInteres, tasa: d.conf.tasa, pagos: [], notas: "" }, despues = proyeccion({ ...d, compras: [...d.compras, compra] }, hoy);
  return { antes, despues, afectados: despues.meses.map((_, i) => i).filter((i) => Math.abs(despues.meses[i].libre - antes.meses[i].libre) > 1),
    cuota: dom.cuotaMensual(compra, d.conf), intereses: dom.costoIntereses(compra, d.conf), primera: dom.fechaCuota(compra, 1, d.conf), ultima: dom.fechaCuota(compra, cuotas, d.conf),
    cupo: dom.cupo(cargadas(d, hoy), d.conf, hoy).disponible };
}

// --- Calendario de un mes ----------------------------------------------------
/** Todo lo que entra y sale en un mes (si no se dice cuál, el de hoy), por la fecha en que pasa (no por el mes en que se gasta: el salario que llega
 *  el 30 para el mes siguiente sale el 30, con `para`). Cada uno: `clase`, `nombre`, `valor`, `fecha` y `hecho`.
 *  `anotado` y `compra` son el id de lo que se puede corregir. `info` son las compras con la tarjeta: no suman, porque la plata sale cuando se paga la tarjeta. `sinDia`, lo que no tiene fecha. */
export function calendario(d, hoy, [anio, mes] = dom.partes(hoy)) {
  const k = dom.clave(anio, mes), p = d.conf, dias = [], sinDia = [];
  const enMes = (f) => f?.startsWith(k);
  const poner = (x) => {
    if (redondear(x.valor) <= 0) return;
    const y = { ...x, hecho: x.hecho ?? (x.fecha !== null && x.fecha <= hoy) };
    if (x.fecha === null) sinDia.push(y); else if (enMes(x.fecha)) dias.push(y);
  };
  // el salario que llega en este mes: el suyo, el de los que siguen o el del anterior si llegó tarde.
  // Los demás ingresos llegan su día o, si no lo tienen, con el último pago (como en `pagoDe`)
  const conPago = (c) => c.tipo === "ingreso" && !(c.pago === null && c.dia);
  for (let i = -1; i < 12; i++) {
    const a = dom.sumarMeses(anio, mes, i), fila = d.meses[dom.clave(...a)], valores = fila ? fila.mov : valoresEn(d, ...a);
    for (const c of d.categorias.filter((x) => conPago(x) && (fila || x.activa))) {
      const fecha = fila ? (c.pago === null ? fila.fechas.at(-1) : fila.fechas[c.pago]) || null : dom.fechaSalario(...a, pagoDe(d, c));
      if (fecha || !i) poner({ clase: "ingreso", nombre: nombreDe(d, c), valor: valores[c.id] ?? 0, fecha, para: i ? a : null, salario: c.pago !== null });
    }
  }
  const fila = d.meses[k], valores = fila ? fila.mov : valoresEn(d, anio, mes);
  for (const c of d.categorias.filter((x) => !conPago(x) && (fila || x.activa) && !medioEn(x, k)))
    poner({ clase: c.tipo === "ingreso" ? "ingreso" : "gasto", nombre: c.nombre, valor: valores[c.id] ?? 0, fecha: c.dia ? dom.conDia(anio, mes, c.dia) : null, fijo: true });
  for (const x of fila?.extras ?? []) poner({ clase: x.tipo, nombre: nombreAnotado(x), valor: x.valor, fecha: x.fecha, anotado: x.id });
  // la tarjeta: lo que se compra este mes (solo informa) y lo que se paga
  const compras = previstas(d, hoy, anio, mes), suyas = compras.map((c) => [c, dom.numeroCuotaEn(c, anio, mes, p)]).filter(([, n]) => n);
  for (const c of compras) poner({ clase: "tarjeta", nombre: c.nombre, valor: c.valor, fecha: c.fecha, info: true, compra: c.fijo ? null : c.id });
  let para = 0;
  while (para < 12 && dom.clave(...dom.mesDeCobro(...dom.sumarMeses(anio, mes, para), p)) !== k) para++;
  // si solo se pagó una parte, lo pagado y lo que falta van separados
  const pago = (nombre, valor, cuales, hecho) => poner({ clase: "tarjeta", nombre, valor, fecha: dom.cicloDePago(anio, mes, p).pago,
    para: para % 12 ? dom.sumarMeses(anio, mes, para) : null, cuotas: cuales.map(([c, n]) => ({ nombre: c.nombre, n, de: c.cuotas })), hecho });
  const total = dom.resumenTarjeta(anio, mes, compras, p).aPagar, conPagos = suyas.filter(([c, n]) => c.pagos.some((x) => x.n === n)), debe = suyas.filter(([c, n]) => dom.loQueFalta(c, n, p) > 0);
  if (conPagos.length && debe.length) {
    const falta = debe.reduce((s, [c, n]) => s + dom.loQueFalta(c, n, p), 0);
    pago("Pago de la tarjeta", total - falta, conPagos, true);
    pago("Lo que falta de la tarjeta", falta, debe, false);
  } else pago("Pago de la tarjeta", total, suyas, !debe.length);
  // ahorros y deudas: lo que se registró, en su fecha; si no hay nada, lo que toca el mismo día del primero
  const plan = (clase, nombre, inicio, hechos, toca) => {
    const suyos = hechos.filter((x) => enMes(x.fecha));
    for (const x of suyos) poner({ clase, nombre, valor: x.valor, fecha: x.fecha, hecho: true });
    const falta = !toca ? 0 : toca.vencida ? toca.planeado - toca.pagado : suyos.length ? 0 : toca.planeado;
    if (falta) poner({ clase, nombre, valor: falta, fecha: dom.conDia(anio, mes, dom.partes(inicio)[2]), hecho: false });
  };
  for (const a of d.ahorros) plan("ahorro", a.objetivo, a.inicio, a.aportes, dom.planDelMes(a, anio, mes, hoy));
  for (const x of d.deudas) plan("deuda", x.nombre, x.inicio, x.pagos, dom.deudaEnMes(x, anio, mes, hoy));
  const orden = ["ingreso", "gasto", "tarjeta", "deuda", "ahorro"];
  dias.sort((x, y) => x.fecha.localeCompare(y.fecha) || !!x.info - !!y.info || orden.indexOf(x.clase) - orden.indexOf(y.clase));
  return { anio, mes, cantidad: dom.diasDelMes(anio, mes), dias, sinDia, estimado: !fila };
}

/** Para el inicio: los próximos pagos (y los de este mes que pasaron sin marcarse) y cuándo llega plata. */
export function loQueSigue(d, hoy, cuantos = 3) {
  const actual = dom.partes(hoy).slice(0, 2);
  const dias = [0, 1, 2].flatMap((i) => calendario(d, hoy, dom.sumarMeses(...actual, i)).dias);
  // un gasto fijo se da por pagado al llegar su día, pero ese día todavía sirve verlo
  const porPagar = dias.filter((x) => x.clase !== "ingreso" && !x.info && (!x.hecho || (x.fijo && x.fecha === hoy)));
  return { pagos: porPagar.slice(0, cuantos), ingreso: dias.find((x) => x.clase === "ingreso" && x.fecha >= hoy) ?? null };
}

/** Lo que falta pagar antes de que llegue el próximo salario (o, si no hay, el próximo ingreso). Lo que se paga ese mismo día no cuenta.
 *  `atrasado` es lo que ya pasó sin marcarse, de este mes y de los pagos anteriores de la tarjeta: va aparte. Si no se sabe cuándo llega plata, `pago` es null. */
export function hastaElPago(d, hoy) {
  const actual = dom.partes(hoy).slice(0, 2), dias = [0, 1, 2].flatMap((i) => calendario(d, hoy, dom.sumarMeses(...actual, i)).dias);
  const llegan = dias.filter((x) => x.clase === "ingreso" && x.fecha > hoy), pago = llegan.find((x) => x.salario) ?? llegan[0] ?? null;
  const suma = (lista) => lista.reduce((s, x) => s + x.valor, 0), salen = dias.filter((x) => x.clase !== "ingreso" && !x.info);
  return { pago, falta: pago ? suma(salen.filter((x) => x.fecha >= hoy && x.fecha < pago.fecha && (!x.hecho || (x.fijo && x.fecha === hoy)))) : 0,
    atrasado: suma(salen.filter((x) => x.fecha < hoy && !x.hecho)) + dom.atrasadoTarjeta(cargadas(d, hoy), d.conf, ...actual) };
}

// --- Mes ---------------------------------------------------------------------
const elMes = (d, a, m) => exigir(d.meses[dom.clave(a, m)]);

const fechasDe = (d, anio, mes) => d.conf.pagos.map((x) => dom.fechaSalario(anio, mes, x));

/** Usa el valor vigente si hay cambios de valor; si no, copia el mes anterior o el valor por defecto. */
export function crearMes(d, anio, mes) {
  const k = dom.clave(anio, mes);
  if (d.meses[k]) return;
  const previos = d.meses[dom.clave(...dom.sumarMeses(anio, mes, -1))]?.mov ?? {};
  const mov = {};
  for (const c of d.categorias.filter((x) => x.activa))
    mov[c.id] = dom.valorVigente(cambiosDe(d, c.id), anio, mes) ?? previos[c.id] ?? c.valor;
  d.meses[k] = { fechas: fechasDe(d, anio, mes), mov, extras: [] };
}
export function guardarMovimiento(d, anio, mes, cat, valor) {
  elMes(d, anio, mes).mov[buscar(d.categorias, cat).id] = leerPesos(valor);
}
export function agregarExtra(d, anio, mes, { tipo, nombre, valor }) {
  elMes(d, anio, mes).extras.push({ id: id(d), tipo: tipo === "ingreso" ? "ingreso" : "gasto",
    nombre: texto(nombre, "Escribe un nombre", 50), valor: pesosDe(valor, "Escribe el valor"), fecha: null, cat: "otro" });
}

// --- Día a día: lo que se gasta o llega una sola vez, con su fecha y categoría ---
export const CATEGORIAS_DIA = {
  gasto: { comida: "Comida", transporte: "Transporte", mercado: "Mercado", mascotas: "Mascotas", salidas: "Salidas", salud: "Salud", otro: "Otro" },
  ingreso: { trabajo: "Trabajo extra", regalo: "Regalo", venta: "Venta", otro: "Otro" },
};
export const nombreAnotado = (x) => x.nombre || (CATEGORIAS_DIA[x.tipo][x.cat] ?? "Otro");
function buscarAnotado(d, cual) {
  for (const fila of Object.values(d.meses)) { const x = fila.extras.find((y) => y.id === Number(cual)); if (x) return [fila, x]; }
  return exigir(null);
}
/** Anota (o corrige) un gasto o ingreso del día a día. Va en el mes de su fecha, que se crea si no existe. */
export function anotar(d, cual, { tipo, valor, cat, nota, fecha, sinDia }) {
  tipo = tipo === "ingreso" ? "ingreso" : "gasto";
  const f = fechaDe(fecha, "Escribe una fecha válida"), [anio, mes] = dom.partes(f);
  // uno sin día que se corrige sin tocar la fecha (la hoja muestra el día 1 de su mes) sigue sin día
  const queda = cual && sinDia && f === `${sinDia}-01` ? null : f;
  const datos = { tipo, nombre: String(nota ?? "").trim().slice(0, 50), valor: pesosDe(valor, "Escribe el valor"), fecha: queda,
    cat: Object.hasOwn(CATEGORIAS_DIA[tipo], cat) ? cat : "otro" };
  let x = { id: 0 };
  if (cual) { const [fila, viejo] = buscarAnotado(d, cual); quitar(fila.extras, viejo); x = viejo; } else x.id = id(d);
  crearMes(d, anio, mes);
  elMes(d, anio, mes).extras.push(Object.assign(x, datos));
  return dom.clave(anio, mes);
}
/** Un gasto del día a día pagado con la tarjeta es una compra: baja el cupo y afecta el dinero libre cuando la cobran.
 *  Si se está corrigiendo uno que salió del dinero libre, pasa a la tarjeta. Devuelve la compra. */
export function anotarConTarjeta(d, cual, { valor, cat, nota, fecha, cuotas }) {
  const categoria = CATEGORIAS_DIA.gasto[Object.hasOwn(CATEGORIAS_DIA.gasto, cat) ? cat : "otro"], nombre = String(nota ?? "").trim().slice(0, 50) || categoria;
  const n = String(cuotas ?? "").trim() || "1";
  const compra = guardarCompra(d, null, { nombre, valor, cuotas: n, fecha, sinInteres: dom.sugerirSinInteres(nombre, Number(n)), notas: nombre === categoria ? "" : categoria });
  if (cual) eliminarAnotado(d, cual);
  return compra;
}
export function eliminarAnotado(d, cual) { const [fila, x] = buscarAnotado(d, cual); quitar(fila.extras, x); }
export function cambiarExtra(d, anio, mes, extra, valor) { buscar(elMes(d, anio, mes).extras, extra).valor = leerPesos(valor); }
export function eliminarExtra(d, anio, mes, extra) {
  const { extras } = elMes(d, anio, mes);
  quitar(extras, buscar(extras, extra));
}
export function guardarFechaSalario(d, anio, mes, n, f) { elMes(d, anio, mes).fechas[n] = f ? fechaDe(f, "Escribe una fecha válida") : ""; }

/** Deja `valor` como total aportado ese mes (0 lo quita). */
export function ponerAporte(d, cual, anio, mes, valor, hoy) {
  const a = ahorro(d, cual), x = exigir(dom.planDelMes(a, anio, mes, hoy));
  if (x.aportado !== valor) a.aportes = totalDelMes(d, a.aportes, anio, mes, valor, hoy);
}
/** Los aportes o pagos con `valor` como único registro de ese mes (0 lo quita). */
function totalDelMes(d, lista, anio, mes, valor, hoy) {
  const k = dom.clave(anio, mes), hechos = lista.filter((y) => y.fecha.startsWith(k));
  // hoy, sin salirse del mes que se está viendo; si ya había un aporte se respeta su fecha
  const [inicio, fin] = [dom.iso(anio, mes, 1), dom.finDeMes(anio, mes)];
  const f = hechos.map((y) => y.fecha).sort().at(-1) ?? (hoy < inicio ? inicio : hoy > fin ? fin : hoy);
  return [...lista.filter((y) => !hechos.includes(y)), ...(valor ? [{ id: id(d), fecha: f, valor }] : [])];
}
export function marcarAporte(d, cual, anio, mes, marcado, hoy) {
  const x = exigir(dom.planDelMes(ahorro(d, cual), anio, mes, hoy));
  if (!marcado) ponerAporte(d, cual, anio, mes, 0, hoy);
  else if (!x.aportado) ponerAporte(d, cual, anio, mes, redondear(x.planeado), hoy);
}

// --- Tarjeta -----------------------------------------------------------------
export function leerCompra(f) {
  return {
    nombre: texto(f.nombre, "Escribe el nombre de la compra"), valor: pesosDe(f.valor, "Escribe el valor de la compra"),
    cuotas: entero(f.cuotas, 1, dom.MAX_CUOTAS, `Las cuotas deben ir de 1 a ${dom.MAX_CUOTAS}`),
    fecha: fechaDe(f.fecha, "Escribe una fecha de compra válida"), sinInteres: !!f.sinInteres, notas: String(f.notas ?? "").trim().slice(0, 500),
    ...(f.tasa === undefined ? {} : { tasa: leerTasa(f.tasa) }), // solo se pregunta al editar
  };
}
export function guardarCompra(d, cual, f) {
  const datos = leerCompra(f);
  if (!cual) { const c = { id: id(d), tasa: d.conf.tasa, ...datos, pagos: [] }; d.compras.push(c); return c.id; }
  const c = compra(d, cual), ultima = Math.max(0, ...c.pagos.map((x) => x.n));
  if (datos.cuotas < ultima) throw new Aviso(`Ya está pagada la cuota ${ultima}: no puedes dejar menos de ${ultima} cuotas`);
  return Object.assign(c, datos).id;
}
export const borrarCompra = (d, cual) => quitar(d.compras, compra(d, cual));
/** Marcar una cuota pagada a medias la completa. */
export function marcarCuota(d, cual, n, pagada) {
  const c = compra(d, cual), pago = c.pagos.find((x) => x.n === n);
  exigir(n >= 1 && n <= c.cuotas);
  if (pagada && !pago) c.pagos.push(dom.pagoDeCuota(c, n, d.conf));
  else if (pagada && pago.falta) { pago.valor += pago.falta; delete pago.falta; }
  else if (!pagada && pago) quitar(c.pagos, pago);
}
/** Si se pagó menos de la cuota, lo que falta se sigue debiendo (`falta`). 0 quita el pago. */
export function valorPagado(d, cual, n, valor) {
  const c = compra(d, cual), pago = exigir(c.pagos.find((x) => x.n === n)), v = leerPesos(valor);
  if (!v) return void quitar(c.pagos, pago);
  const falta = redondear(dom.cuotaMensual(c, d.conf)) - v;
  pago.valor = v;
  if (falta > 0) pago.falta = falta; else delete pago.falta;
}
/** El banco cobró menos: esa cuota queda pagada con el valor que tiene. */
export function perdonarFalta(d, cual, n) { delete exigir(compra(d, cual).pagos.find((x) => x.n === n)).falta; }
export const vencidas = (d, hoy) => d.compras.reduce((s, c) => s + dom.pagosVencidos(c, d.conf, hoy).length, 0);
export function pagarVencidas(d, hoy, despuesDe = "") {
  for (const c of d.compras) c.pagos.push(...dom.pagosVencidos(c, d.conf, hoy, despuesDe));
}
/** Al llegar el día de pago registra solas las cuotas. Cada fecha se procesa una única vez,
 *  así que si la persona quita un pago no se vuelve a poner. Devuelve si hubo algo que hacer. */
export function pagarAutomatico(d, hoy) {
  if (d.pagosHasta && d.pagosHasta >= hoy) return false;
  const desde = d.pagosHasta ?? "";
  d.pagosHasta = hoy;
  pagarVencidas(d, hoy, desde);
  return true;
}

// --- Ahorros -----------------------------------------------------------------
export function guardarAhorro(d, cual, f) {
  const datos = { objetivo: texto(f.objetivo, "Escribe el objetivo"), valor: pesosDe(f.valor, "Escribe el valor objetivo"),
    inicio: f.inicio ? fechaDe(f.inicio, "Escribe una fecha válida para el primer aporte") : null,
    meses: f.meses ? entero(f.meses, 1, 600, "Los meses deben ir de 1 a 600") : null };
  if (cual) return Object.assign(ahorro(d, cual), datos).id;
  const a = { id: id(d), ...datos, aportes: [] };
  d.ahorros.push(a);
  return a.id;
}
export const borrarAhorro = (d, cual) => quitar(d.ahorros, ahorro(d, cual));
export function aportar(d, cual, { valor, fecha }) {
  ahorro(d, cual).aportes.push({ id: id(d), valor: pesosDe(valor, "Escribe el valor del aporte"), fecha: fechaDe(fecha, "Escribe una fecha válida") });
}
export function cambiarAporte(d, cual, aporte, valor) {
  buscar(ahorro(d, cual).aportes, aporte).valor = pesosDe(valor, "El aporte debe ser mayor que 0; para borrarlo usa Quitar");
}
export function quitarAporte(d, cual, aporte) { const a = ahorro(d, cual); quitar(a.aportes, buscar(a.aportes, aporte)); }

// --- Deudas ------------------------------------------------------------------
export function leerDeuda(f) {
  return { nombre: texto(f.nombre, "Escribe a quién o qué le debes"), valor: pesosDe(f.valor, "Escribe cuánto debes"),
    meses: entero(f.meses, 1, 600, "Los meses deben ir de 1 a 600"), inicio: fechaDe(f.inicio, "Escribe la fecha del primer pago"),
    tasa: String(f.tasa ?? "").trim() ? leerTasa(f.tasa) : 0 };
}
export function guardarDeuda(d, cual, f) {
  const datos = leerDeuda(f);
  if (cual) return Object.assign(deuda(d, cual), datos).id;
  const x = { id: id(d), ...datos, pagos: [] };
  d.deudas.push(x);
  return x.id;
}
export const borrarDeuda = (d, cual) => quitar(d.deudas, deuda(d, cual));
/** Deja `valor` como total pagado ese mes (0 lo quita). */
export function ponerPagoDeuda(d, cual, anio, mes, valor, hoy) {
  const x = deuda(d, cual);
  if (exigir(dom.deudaEnMes(x, anio, mes, hoy)).pagado !== valor) x.pagos = totalDelMes(d, x.pagos, anio, mes, valor, hoy);
}
export function marcarPagoDeuda(d, cual, anio, mes, marcado, hoy) {
  const x = exigir(dom.deudaEnMes(deuda(d, cual), anio, mes, hoy));
  if (!marcado) ponerPagoDeuda(d, cual, anio, mes, 0, hoy);
  else if (!x.pagado || x.vencida) ponerPagoDeuda(d, cual, anio, mes, redondear(x.planeado), hoy);
}
export function pagarDeuda(d, cual, { valor, fecha }) {
  deuda(d, cual).pagos.push({ id: id(d), valor: pesosDe(valor, "Escribe el valor del pago"), fecha: fechaDe(fecha, "Escribe una fecha válida") });
}
export function cambiarPagoDeuda(d, cual, pago, valor) {
  buscar(deuda(d, cual).pagos, pago).valor = pesosDe(valor, "El pago debe ser mayor que 0; para borrarlo usa Quitar");
}
export function quitarPagoDeuda(d, cual, pago) { const x = deuda(d, cual); quitar(x.pagos, buscar(x.pagos, pago)); }

// --- Ajustes -----------------------------------------------------------------
function leerTasa(t) {
  if (!/^\d{1,2}([.,]\d{1,4})?$/.test(String(t).trim())) throw new Aviso("El interés debe ser un porcentaje, por ejemplo 2,12");
  return Number((Number(t.trim().replace(",", ".")) / 100).toFixed(8));
}
export function leerTarjeta(f) {
  return { conTarjeta: true, tasa: leerTasa(f.tasa), cuotaManejo: leerPesos(f.cuotaManejo),
    cupo: pesosDe(f.cupo, "El cupo debe ser mayor que 0"),
    diaCorte: entero(f.diaCorte, 1, 31, "Los días deben ir de 1 a 31"), diaPago: entero(f.diaPago, 1, 31, "Los días deben ir de 1 a 31") };
}
export function guardarTarjeta(d, f, hoy) {
  if (f.conTarjeta) Object.assign(d.conf, leerTarjeta(f));
  else if (d.compras.length) throw new Aviso("Tienes compras registradas: bórralas antes de quitar la tarjeta");
  else if (d.categorias.some((c) => c.activa && c.medios.at(-1)?.dia)) throw new Aviso("Tienes gastos fijos que se pagan con la tarjeta: pásalos a dinero libre antes de quitarla");
  else if (cargadas(d, hoy).some(dom.pendientes)) throw new Aviso("Todavía debes gastos fijos que se cobraron a la tarjeta: podrás quitarla después del próximo pago");
  else d.conf.conTarjeta = false;
}
/** Reglas de pago según el formulario. Para el próximo pago se elige mes y año; los demás siguen la misma distancia.
 *  Un mes anterior al próximo pago es un pago que ya llegó: se gasta en su mismo mes. `pasado` es el primero de esos meses. */
function leerPagos(f, hoy) {
  let pasado = null;
  const pagos = NOMBRES_PAGO[f.frecuencia].map((_, i) => {
    const dia = entero(f[`dia-${f.frecuencia}-${i}`], 1, 31, "El día del pago debe ir de 1 a 31");
    const mes = entero(f[`mes-${f.frecuencia}-${i}`], 1, 12, "Elige para qué mes usas el pago"), anio = entero(f[`anio-${f.frecuencia}-${i}`], 2000, 2101, "Elige el año");
    const adelanto = dom.adelantoHasta(anio, mes, dia, hoy);
    if (adelanto < 0) {
      if (!pasado || dom.clave(anio, mes) < dom.clave(...pasado)) pasado = [anio, mes];
      return { dia, adelanto: 0 };
    }
    if (adelanto > 11) throw new Aviso(`${nombreMes(anio, mes)} está a más de un año del pago del ${fecha(dom.proximoSalario(dia, hoy))}. Revisa el año.`);
    return { dia, adelanto };
  });
  if (pagos.length === 2 && pagos[0].dia >= pagos[1].dia) throw new Aviso("El día de la primera quincena debe ser antes que el de la segunda");
  return { pagos, pasado };
}
/** Cambia los días de pago. Si pasa de mensual a quincenal (o al revés), reemplaza el salario
 *  desde el primer mes que reciba todos los pagos nuevos, o desde el mes pasado que se haya elegido.
 *  Los anteriores no cambian. Devuelve ese mes. */
export function guardarSalario(d, f, hoy) {
  if (!(f.frecuencia in NOMBRES_PAGO)) throw new Aviso("Elige cada cuánto te pagan");
  const { pagos, pasado } = leerPagos(f, hoy), viejas = d.categorias.filter((c) => c.activa && c.pago !== null), nuevos = pagos.length !== d.conf.pagos.length || !d.categorias.length;
  d.conf.pagos = pagos;
  const desde = pasado ?? pagos.map((x) => dom.mesQuePaga(dom.proximoSalario(x.dia, hoy), x)).sort((x, y) => x[0] - y[0] || x[1] - y[1]).at(-1);
  if (nuevos) {
    for (const c of viejas) eliminarCategoria(d, c.id, ...desde);
    const creadas = NOMBRES_PAGO[f.frecuencia].map((nombre, i) => {
      const valor = pesosDe(f[`valor-${f.frecuencia}-${i}`], pagos.length === 2 ? "Escribe cuánto recibes en cada quincena" : "Escribe cuánto recibes al mes");
      return Object.assign(guardarCategoria(d, null, { nombre, valor: String(valor), tipo: "ingreso" }), { pago: i });
    });
    if (viejas.length) {
      crearMes(d, ...desde);
      for (const [k, x] of Object.entries(d.meses)) if (k >= dom.clave(...desde)) for (const c of creadas) x.mov[c.id] = c.valor;
    }
  }
  for (const [k, x] of Object.entries(d.meses)) if (k >= dom.clave(...desde)) x.fechas = fechasDe(d, ...k.split("-").map(Number));
  return desde;
}
export function guardarCategoria(d, cual, f) {
  const nombre = texto(f.nombre, "Escribe el nombre", 50), valor = leerPesos(f.valor);
  let c = cual ? buscar(d.categorias, cual) : null;
  const igual = d.categorias.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase() && c.id !== Number(cual));
  if (igual && !c && !igual.activa && igual.tipo === f.tipo) c = igual; // se había eliminado
  else if (igual) throw new Aviso(`Ya existe «${nombre}»`);
  if (!c) d.categorias.push((c = { id: id(d), tipo: f.tipo === "ingreso" ? "ingreso" : "gasto_fijo", pago: null, medios: [], dia: null }));
  return Object.assign(c, { nombre, valor, activa: true });
}
/** La quita desde ese mes en adelante. Si tiene valores en meses anteriores se conserva
 *  inactiva para no alterar sus totales. */
export function eliminarCategoria(d, cual, anio, mes) {
  const c = buscar(d.categorias, cual), desde = dom.clave(anio, mes);
  const historia = Object.entries(d.meses).some(([k, x]) => k < desde && x.mov[c.id]);
  for (const [k, x] of Object.entries(d.meses)) if (!historia || k >= desde) delete x.mov[c.id];
  d.cambios = d.cambios.filter((x) => x.cat !== c.id);
  if (historia) c.activa = false; else quitar(d.categorias, c);
}
/** Los meses ya creados desde ese cambio hasta el siguiente. */
function mesesQueRige(d, cambio) {
  const k = (x) => dom.clave(x.anio, x.mes);
  const siguiente = cambiosDe(d, cambio.cat).map(k).filter((x) => x > k(cambio)).sort()[0] ?? "9999-01";
  return Object.entries(d.meses).filter(([x]) => x >= k(cambio) && x < siguiente).map(([, x]) => x);
}
/** Con qué pago llega un ingreso; los que no son el salario llegan su día o, si no lo tienen, siguen el último del mes. */
export const pagoDe = (d, c) => d.conf.pagos[c.pago] ?? (c.dia ? { dia: c.dia, adelanto: 0 } : d.conf.pagos.at(-1));
/** Cuánto vale cada categoría ese mes; si no está creado, lo que tendría al crearlo. */
export function valoresEn(d, anio, mes) {
  const k = dom.clave(anio, mes), previo = Object.keys(d.meses).filter((x) => x <= k).sort().at(-1);
  const mov = previo ? d.meses[previo].mov : {}, creado = previo === k;
  return Object.fromEntries(d.categorias.map((c) => {
    const vigente = creado ? null : dom.valorVigente(cambiosDe(d, c.id), anio, mes);
    return [c.id, vigente ?? mov[c.id] ?? (creado ? 0 : c.valor)];
  }));
}
/** El valor rige desde ese mes: se pone en los meses ya creados hasta el siguiente cambio y en los que se creen.
 *  Si ya había un cambio para ese mes, lo reemplaza. */
export function registrarCambio(d, cat, anio, mes, valor) {
  const c = buscar(d.categorias.filter((x) => x.activa), cat);
  let x = d.cambios.find((y) => y.cat === c.id && y.anio === anio && y.mes === mes);
  if (!x) d.cambios.push((x = { id: id(d), cat: c.id, anio, mes, valor: 0 }));
  x.valor = valor;
  for (const m of mesesQueRige(d, x)) m.mov[c.id] = valor;
}
/** Registra el cambio solo si el valor es distinto del que ya tiene ese mes: cambiar el nombre
 *  no debe pisar lo que se haya corregido a mano en los meses siguientes. */
export function cambiarValor(d, cat, anio, mes, valor) {
  if (valoresEn(d, anio, mes)[Number(cat)] !== valor) registrarCambio(d, cat, anio, mes, valor);
}
const mesDe = (t) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(t ?? ""))) throw new Aviso("Elige desde qué mes rige el valor");
  return t.split("-").map(Number);
};
/** Desde ese mes el gasto se paga con la tarjeta (`dia` en que lo cobran) o con el dinero libre (null), hasta el siguiente cambio. */
function cambiarMedio(c, desde, dia) {
  if (medioEn(c, desde) === dia) return;
  const medios = [...c.medios.filter((x) => x.desde !== desde), { desde, dia }].sort((x, y) => (x.desde < y.desde ? -1 : 1));
  c.medios = medios.filter((x, i) => x.dia !== (medios[i - 1]?.dia ?? null)); // sin los que no cambian nada
}
/** Crea un ingreso o gasto fijo, o le cambia el nombre, el valor y con qué se paga, desde el mes elegido (`desde`, AAAA-MM).
 *  `diaMes` es el día en que llega o se paga con el dinero libre: solo ubica en el calendario, así que rige para todos los meses. */
export function guardarFijo(d, cual, f) {
  if (!String(f.valor ?? "").trim()) throw new Aviso("Escribe el valor");
  const valor = leerPesos(f.valor), [anio, mes] = mesDe(f.desde);
  if (anio < 2000 || anio > 2100) throw new Aviso("Elige desde qué mes rige el valor");
  const dia = f.medio === "tarjeta" ? entero(f.dia, 1, 31, "El día en que lo cobran debe ir de 1 a 31") : null;
  const pideDia = f.diaMes !== undefined && !dia, diaMes = String(f.diaMes ?? "").trim() ? pideDia && entero(f.diaMes, 1, 31, "El día del mes debe ir de 1 a 31") : null;
  const antes = cual ? buscar(d.categorias.filter((c) => c.activa), cual) : null;
  // una nueva vale 0 antes del mes elegido
  const c = guardarCategoria(d, cual, { nombre: f.nombre, tipo: f.tipo, valor: String(antes ? antes.valor : 0) });
  cambiarValor(d, c.id, anio, mes, valor);
  if (pideDia && c.pago === null) c.dia = diaMes;
  if (f.medio && c.tipo === "gasto_fijo") cambiarMedio(c, f.desde, dia); // sin tarjeta el formulario no lo pregunta
  return c.id;
}
/** Desde el primer mes creado hasta un año después de hoy, o hasta el último creado. */
export function mesesParaElegir(d, hoy) {
  const [a, m] = dom.partes(hoy), claves = [dom.clave(a, m), ...Object.keys(d.meses)].sort();
  const fin = [dom.clave(...dom.sumarMeses(a, m, 12)), claves.at(-1)].sort().at(-1);
  const meses = [];
  for (let x = claves[0].split("-").map(Number); dom.clave(...x) <= fin; x = dom.sumarMeses(...x, 1)) meses.push(x);
  return meses;
}
/** Los ingresos o gastos fijos con su valor del mes de hoy, sus cambios y el próximo. */
export function fijos(d, tipo, hoy) {
  const [a, m] = dom.partes(hoy), valores = valoresEn(d, a, m), ahora = dom.clave(a, m);
  const filas = d.categorias.filter((c) => c.activa && c.tipo === tipo).map((c) => {
    const cambios = cambiosDe(d, c.id).sort((x, y) => dom.clave(x.anio, x.mes).localeCompare(dom.clave(y.anio, y.mes)));
    return { id: c.id, nombre: c.nombre, valor: valores[c.id], cambios, proximo: cambios.find((x) => dom.clave(x.anio, x.mes) > ahora) ?? null, pago: pagoDe(d, c), salario: c.pago !== null, diaMes: c.dia,
      dia: medioEn(c, ahora), proximoMedio: c.medios.find((x) => x.desde > ahora) ?? null };
  });
  const suma = (lista) => lista.reduce((s, x) => s + x.valor, 0);
  return { filas, total: suma(filas), conTarjeta: suma(filas.filter((x) => x.dia)) };
}
/** Los que ya no se usan, con el último valor que tuvieron. */
export const eliminados = (d) => d.categorias.filter((c) => !c.activa).map((c) => {
  const k = Object.keys(d.meses).filter((x) => d.meses[x].mov[c.id]).sort().at(-1);
  return { ...c, ultimo: k ? d.meses[k].mov[c.id] : 0 };
});
/** Devuelve los meses al valor anterior, salvo los que se hayan corregido a mano. */
export function eliminarCambio(d, cual) {
  const x = buscar(d.cambios, cual), c = buscar(d.categorias, x.cat), desde = dom.clave(x.anio, x.mes);
  const vigente = dom.valorVigente(cambiosDe(d, x.cat).filter((y) => dom.clave(y.anio, y.mes) < desde), x.anio, x.mes);
  const previo = Object.keys(d.meses).filter((k) => k < desde).sort().at(-1);
  const antes = vigente ?? (previo ? d.meses[previo].mov[c.id] ?? 0 : c.valor);
  for (const m of mesesQueRige(d, x)) if (m.mov[c.id] === x.valor) m.mov[c.id] = antes;
  quitar(d.cambios, x);
}

/** Cuentas nuevas a partir de las respuestas de la bienvenida. */
export function empezar(f, hoy) {
  const d = nuevo(hoy);
  d.tema = f.tema in TEMAS ? f.tema : "mascotas-todos";
  const actual = dom.partes(hoy).slice(0, 2), desde = guardarSalario(d, f, hoy);
  for (const [nombre, campo] of GASTOS_INICIALES) if (leerPesos(f[campo] ?? "")) guardarCategoria(d, null, { nombre, valor: f[campo], tipo: "gasto_fijo" });
  if (f.conTarjeta) guardarTarjeta(d, f);
  if (dom.clave(...desde) < dom.clave(...actual)) crearMes(d, ...desde);
  crearMes(d, ...actual);
  return d;
}
export const GASTOS_INICIALES = [["Arriendo o casa", "g-casa"], ["Servicios", "g-servicios"], ["Transporte", "g-transporte"],
  ["Internet y celular", "g-internet"], ["Mercado", "g-mercado"]];

// --- Copias ------------------------------------------------------------------
function deVersion1(x, mal) {
  if (![x.categorias, x.compras].every(Array.isArray)) mal();
  const adelanto = { mismo: 0, siguiente: 1 }[x.conf.usoSalario], ingresos = x.categorias.filter((c) => c?.tipo === "ingreso" && c.activa);
  const salario = ingresos.find((c) => /salario|sueldo/i.test(c.nombre)) ?? ingresos[0];
  return { ...x, conf: { ...x.conf, pagos: [{ dia: x.conf.diaSalario, adelanto }] },
    categorias: x.categorias.map((c) => ({ ...c, pago: c === salario ? 0 : null })),
    meses: Object.fromEntries(Object.entries(x.meses).map(([k, y]) => [k, { ...y, fechas: [y?.fechaSalario ?? ""] }])) };
}
/** Hasta la versión 4, con el pago antes que el corte (corte 25, pago 17) las cuotas caían un mes antes de lo real.
 *  Los pagos registrados pasan a su fecha correcta; los que la app dio por hechos y aún no se han cobrado se quitan. */
function corregirPagos(d) {
  const { conf: p, pagosHasta } = d;
  if (p.diaPago > p.diaCorte) return;
  for (const c of d.compras) c.pagos = c.pagos.flatMap((x) => {
    const nueva = dom.fechaCuota(c, x.n, p), [a, m] = dom.partes(nueva), vieja = dom.conDia(...dom.sumarMeses(a, m, -1), p.diaPago);
    if (x.fecha !== vieja) return [x];
    return pagosHasta && vieja <= pagosHasta && nueva > pagosHasta ? [] : [{ ...x, fecha: nueva }];
  });
}
/** Revisa una copia y la reconstruye campo por campo: un archivo dañado o ajeno no entra a medias. */
export function leerCopia(contenido) {
  const mal = () => { throw new Aviso("Ese archivo no es una copia de Cuentas o está dañado. No se cambió nada."); };
  let x;
  try { x = JSON.parse(contenido); } catch { mal(); }
  if (x?.version > VERSION) throw new Aviso("Esa copia es de una versión más nueva de la app. Actualízala e inténtalo de nuevo.");
  const lista = (v, f) => (Array.isArray(v) && v.length <= 20000 ? v.map((y) => (y && typeof y === "object" ? f(y) : mal())) : mal());
  const t = (v, max = 500) => (typeof v === "string" && v.length <= max ? v : mal());
  const n = (v, min = 0, max = 1e12) => (Number.isInteger(v) && v >= min && v <= max ? v : mal());
  const f = (v) => leerFecha(v) ?? mal();
  const fo = (v) => (v ? f(v) : null);
  const b = (v) => (typeof v === "boolean" ? v : mal());
  const de = (v, opciones) => (opciones.includes(v) ? v : mal());
  if (![1, 2, 3, 4, 5, 6, 7, 8, VERSION].includes(x?.version) || !x.conf || !x.meses || typeof x.meses !== "object") mal();
  if (x.version === 1) x = deVersion1(x, mal);
  const c = x.conf;
  if (!(typeof c.tasa === "number" && c.tasa >= 0 && c.tasa < 1)) mal();
  const tasa = (v) => (typeof v === "number" && v >= 0 && v < 1 ? v : mal());
  const d = {
    version: VERSION, tema: x.tema in TEMAS ? x.tema : "mascotas-todos", creado: f(x.creado), pagosHasta: fo(x.pagosHasta), ultimaCopia: fo(x.ultimaCopia), sig: 1,
    conf: { tasa: c.tasa, cuotaManejo: n(c.cuotaManejo), cupo: n(c.cupo), diaCorte: n(c.diaCorte, 1, 31), diaPago: n(c.diaPago, 1, 31),
      pagos: lista(c.pagos, (y) => ({ dia: n(y.dia, 1, 31), adelanto: n(y.adelanto, 0, 11) })), conTarjeta: b(c.conTarjeta) },
    categorias: lista(x.categorias, (y) => ({ id: n(y.id, 1), nombre: t(y.nombre), tipo: de(y.tipo, Object.keys(TIPOS)), pago: de(y.pago, [null, 0, 1]), valor: n(y.valor), activa: b(y.activa),
      dia: x.version < 8 || y.dia === null ? null : n(y.dia, 1, 31),
      medios: x.version < 6 ? [] : lista(y.medios, (z) => ({ desde: /^\d{4}-(0[1-9]|1[0-2])$/.test(z.desde) && z.desde >= "2000" ? z.desde : mal(), dia: z.dia === null ? null : n(z.dia, 1, 31) })) })),
    cambios: lista(x.cambios, (y) => ({ id: n(y.id, 1), cat: n(y.cat, 1), anio: n(y.anio, 2000, 2101), mes: n(y.mes, 1, 12), valor: n(y.valor) })),
    meses: Object.fromEntries(Object.entries(x.meses).map(([k, y]) => [/^\d{4}-(0[1-9]|1[0-2])$/.test(k) && y ? k : mal(), {
      fechas: Array.isArray(y.fechas) ? y.fechas.map((z) => fo(z) ?? "") : mal(), mov: Object.fromEntries(Object.entries(y.mov ?? mal()).map(([cat, v]) => [n(Number(cat), 1), n(v)])),
      ...(y.sobro === undefined ? {} : { sobro: n(y.sobro) }),
      extras: lista(y.extras, (z) => {
        const tipo = de(z.tipo, ["ingreso", "gasto"]), cat = de(z.cat ?? "otro", Object.keys(CATEGORIAS_DIA[tipo]));
        // antes de la versión 3 no tenían fecha; en la 3 se les puso el día 1 de su mes (con «otro»): no se sabe el día
        const sinDia = z.fecha == null || (x.version === 3 && cat === "otro" && z.fecha === `${k}-01`);
        return { id: n(z.id, 1), tipo, nombre: t(z.nombre), valor: n(z.valor), fecha: sinDia ? null : f(z.fecha), cat };
      }) }])),
    compras: lista(x.compras, (y) => ({ id: n(y.id, 1), nombre: t(y.nombre), valor: n(y.valor), cuotas: n(y.cuotas, 1, dom.MAX_CUOTAS), fecha: f(y.fecha), sinInteres: b(y.sinInteres), notas: t(y.notas, 5000),
      tasa: x.version < 9 ? c.tasa : tasa(y.tasa), // antes todas usaban la de Ajustes
      pagos: lista(y.pagos, (z) => ({ n: n(z.n, 1, y.cuotas), fecha: f(z.fecha), valor: n(z.valor), ...(z.falta ? { falta: n(z.falta, 1) } : {}) })) })),
    ahorros: lista(x.ahorros, (y) => ({ id: n(y.id, 1), objetivo: t(y.objetivo), valor: n(y.valor), inicio: fo(y.inicio), meses: y.meses ? n(y.meses, 1, 600) : null,
      aportes: lista(y.aportes, (z) => ({ id: n(z.id, 1), fecha: f(z.fecha), valor: n(z.valor) })) })),
    deudas: x.version < 7 ? [] : lista(x.deudas, (y) => ({ id: n(y.id, 1), nombre: t(y.nombre), valor: n(y.valor), meses: n(y.meses, 1, 600), inicio: f(y.inicio),
      tasa: tasa(y.tasa), pagos: lista(y.pagos, (z) => ({ id: n(z.id, 1), fecha: f(z.fecha), valor: n(z.valor) })) })),
  };
  if (![1, 2].includes(d.conf.pagos.length)) mal();
  if (x.version < 5) corregirPagos(d);
  // nada puede quedar repetido ni apuntar a algo que no existe
  const cats = new Set(d.categorias.map((y) => y.id)), sinRepetir = (v) => new Set(v).size === v.length || mal();
  for (const g of [d.categorias, d.cambios, d.compras, d.ahorros, d.deudas]) sinRepetir(g.map((y) => y.id));
  for (const y of d.compras) sinRepetir(y.pagos.map((z) => z.n));
  for (const y of d.categorias) { sinRepetir(y.medios.map((z) => z.desde)); y.medios.sort((p, q) => (p.desde < q.desde ? -1 : 1)); }
  if (d.cambios.some((y) => !cats.has(y.cat)) || Object.values(d.meses).some((y) => Object.keys(y.mov).some((k) => !cats.has(Number(k))))) mal();
  const ids = [d.categorias, d.cambios, d.compras, d.ahorros, d.deudas, ...d.deudas.map((y) => y.pagos), ...Object.values(d.meses).map((y) => y.extras), ...d.ahorros.map((y) => y.aportes)].flat().map((y) => y.id);
  d.sig = ids.reduce((a, y) => Math.max(a, y), 0) + 1;
  return d;
}
