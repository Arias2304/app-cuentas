// Reglas de negocio puras: no tocan la pantalla ni los datos guardados.
// `p` son los parámetros: tasa, cuotaManejo, cupo, diaCorte, diaPago, pagos.
import { redondear } from "./formato.js";

export const MAX_CUOTAS = 36;

// --- Fechas ------------------------------------------------------------------
const dos = (n) => String(n).padStart(2, "0");
export const iso = (a, m, d) => `${a}-${dos(m)}-${dos(d)}`;
export const partes = (f) => f.split("-").map(Number);
export const clave = (a, m) => `${a}-${dos(m)}`;
export const diasDelMes = (a, m) => new Date(Date.UTC(a, m, 0)).getUTCDate();
export const finDeMes = (a, m) => iso(a, m, diasDelMes(a, m));
export const conDia = (a, m, d) => iso(a, m, Math.min(d, diasDelMes(a, m)));
export function sumarMeses(a, m, n) {
  const t = a * 12 + (m - 1) + n;
  return [Math.floor(t / 12), (t % 12) + 1];
}
/** Días desde `a` hasta `b`; negativo si `b` va antes. */
export const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const suma = (lista, f = (x) => x) => lista.reduce((s, x) => s + f(x), 0);

// --- Tarjeta -----------------------------------------------------------------
export const sugerirSinInteres = (nombre, cuotas) => cuotas < 2 || /mercado ?libre/i.test(nombre);
/** La tasa con la que se hizo la compra; cambiar la de Ajustes no la mueve. */
export const tasaCompra = (c, p) => (c.sinInteres || c.cuotas < 2 ? 0 : c.tasa ?? p.tasa);
export function cuotaMensual(c, p) {
  const t = tasaCompra(c, p);
  return t === 0 ? c.valor / c.cuotas : (c.valor * t) / (1 - (1 + t) ** -c.cuotas);
}
export const costoIntereses = (c, p) => (tasaCompra(c, p) === 0 ? 0 : cuotaMensual(c, p) * c.cuotas - c.valor);
/** Cuántos meses después del corte se paga: si el día de pago va antes que el de corte (corte 25, pago 17), al mes siguiente. */
const mesesTrasCorte = (p) => (p.diaPago <= p.diaCorte ? 1 : 0);
export function fechaCuota(c, n, p) {
  const [a, m, d] = partes(c.fecha);
  return conDia(...sumarMeses(a, m, (d > p.diaCorte ? 1 : 0) + mesesTrasCorte(p) + n - 1), p.diaPago);
}
/** El pago de ese mes: su fecha y desde y hasta qué día (el corte) van las compras que entran. */
export function cicloDePago(anio, mes, p) {
  const [a, m] = sumarMeses(anio, mes, -mesesTrasCorte(p)), antes = sumarMeses(a, m, -1);
  const desde = p.diaCorte >= diasDelMes(...antes) ? iso(a, m, 1) : iso(...antes, p.diaCorte + 1);
  return { desde, hasta: conDia(a, m, p.diaCorte), pago: conDia(anio, mes, p.diaPago) };
}
export function numeroCuotaEn(c, anio, mes, p) {
  const [a, m] = partes(fechaCuota(c, 1, p));
  const n = (anio - a) * 12 + mes - m + 1;
  return n >= 1 && n <= c.cuotas ? n : null;
}
// Una cuota pagada a medias guarda en `falta` lo que se quedó debiendo: no está pagada hasta que llega a 0.
const pagoN = (c, n) => c.pagos.find((x) => x.n === n);
/** Cuotas pagadas por completo. */
export const completas = (c) => c.pagos.filter((x) => !x.falta).length;
export const pendientes = (c) => Math.max(0, c.cuotas - completas(c));
const sinPagar = (c) => {
  const pagadas = new Set(c.pagos.map((x) => x.n));
  return Array.from({ length: c.cuotas }, (_, i) => i + 1).filter((n) => !pagadas.has(n));
};
/** Cuotas sin pagar o pagadas a medias. */
const debidas = (c) => Array.from({ length: c.cuotas }, (_, i) => i + 1).filter((n) => { const x = pagoN(c, n); return !x || x.falta > 0; });
/** Lo que se debe de una cuota, en pesos y como parte de la cuota (1 = toda). */
export const loQueFalta = (c, n, p) => { const x = pagoN(c, n); return x ? x.falta ?? 0 : cuotaMensual(c, p); };
const parteQueFalta = (c, n) => { const x = pagoN(c, n); return !x ? 1 : x.falta ? x.falta / (x.valor + x.falta) : 0; };
const cuotasQueFaltan = (c) => suma(debidas(c), (n) => parteQueFalta(c, n));
const faltaDePagos = (c) => suma(c.pagos, (x) => x.falta ?? 0);
export const deuda = (c, p) => sinPagar(c).length * cuotaMensual(c, p) + faltaDePagos(c);
export const deudaTotal = (compras, p) => suma(compras, (c) => deuda(c, p));
export function saldoCapital(c, p) {
  const t = tasaCompra(c, p), n = sinPagar(c).length;
  return faltaDePagos(c) + (t === 0 ? (c.valor * n) / c.cuotas : (cuotaMensual(c, p) * (1 - (1 + t) ** -n)) / t);
}
export const estado = (c) => (pendientes(c) === 0 ? "PAGADO" : c.pagos.length ? "EN PROCESO" : "PENDIENTE");

function datosCupo(total, utilizado) {
  const porcentaje = total ? utilizado / total : 0;
  return { total, utilizado, disponible: total - utilizado, porcentaje,
    alerta: porcentaje > 0.9 ? "alta" : porcentaje > 0.7 ? "media" : "" };
}
/** El cupo de hoy o, si el mes no ha empezado, el que habrá al empezar si se pagan las cuotas anteriores. */
export function cupoEnMes(compras, p, anio, mes, hoy) {
  const inicio = iso(anio, mes, 1);
  const utilizado = suma(compras, (c) => (c.valor * cuotasQueFaltan(c)) / c.cuotas);
  const liberado = suma(compras, (c) =>
    (c.valor / c.cuotas) * suma(debidas(c).filter((n) => hoy < fechaCuota(c, n, p) && fechaCuota(c, n, p) < inicio), (n) => parteQueFalta(c, n)));
  return datosCupo(p.cupo, utilizado - liberado);
}
export const cupo = (compras, p, hoy) => cupoEnMes(compras, p, ...partes(hoy).slice(0, 2), hoy);

export const pagoDeCuota = (c, n, p) => ({ n, fecha: fechaCuota(c, n, p), valor: redondear(cuotaMensual(c, p)) });
/** Cuotas sin ningún pago cuya fecha ya llegó; con `despuesDe`, solo las posteriores a ese día. */
export const pagosVencidos = (c, p, hoy, despuesDe = "") =>
  sinPagar(c).map((n) => pagoDeCuota(c, n, p)).filter((x) => despuesDe < x.fecha && x.fecha <= hoy);

export function resumenTarjeta(anio, mes, compras, p) {
  const total = suma(compras.filter((c) => numeroCuotaEn(c, anio, mes, p)), (c) => cuotaMensual(c, p));
  // por número de cuota y no por fecha: así cuadra aunque después se cambien los días de corte y pago
  const pagado = suma(compras, (c) => c.pagos.find((x) => x.n === numeroCuotaEn(c, anio, mes, p))?.valor ?? 0);
  const manejo = total > 0 ? p.cuotaManejo : 0;
  return { cuotas: total, manejo, pagado, aPagar: total + manejo, pendiente: total + manejo - pagado };
}
/** Lo que se quedó debiendo de los pagos de antes de ese mes: cuotas sin pagar o pagadas a medias. */
export const atrasadas = (compras, p, anio, mes) => compras.flatMap((c) => debidas(c).filter((n) => fechaCuota(c, n, p) < iso(anio, mes, 1)).map((n) => ({ c, n, valor: loQueFalta(c, n, p) })));
export const atrasadoTarjeta = (compras, p, anio, mes) => suma(atrasadas(compras, p, anio, mes), (x) => x.valor);
export function proximoCobro(compras, p, hoy) {
  let [a, m] = partes(hoy);
  if (conDia(a, m, p.diaPago) <= hoy) [a, m] = sumarMeses(a, m, 1);
  return { fecha: conDia(a, m, p.diaPago), ...resumenTarjeta(a, m, compras, p) };
}
/** Lo que falta pagar, mes a mes, desde el próximo pago: cada uno con sus cuotas y la cuota de manejo. */
export function pagosPorMes(compras, p, hoy) {
  const desde = proximoCobro(compras, p, hoy).fecha, meses = {};
  for (const c of compras) for (const n of debidas(c)) {
    const fecha = fechaCuota(c, n, p);
    if (fecha >= desde) (meses[fecha] ??= []).push({ id: c.id, nombre: c.nombre, n, de: c.cuotas, valor: loQueFalta(c, n, p), parte: parteQueFalta(c, n) });
  }
  return Object.keys(meses).sort().map((fecha) => {
    const [anio, mes] = partes(fecha), cuotas = meses[fecha].sort((x, y) => y.valor - x.valor);
    return { anio, mes, fecha, cuotas, manejo: p.cuotaManejo, total: suma(cuotas, (x) => x.valor) + p.cuotaManejo };
  });
}
/** Cómo se vacía la tarjeta si no se compra nada más: hoy y después de cada pago, con el cupo y las cuotas pagadas de cada compra.
 *  Las cuotas vencidas sin marcar siguen ocupando cupo. */
export function pasosTarjeta(compras, p, hoy) {
  const pagadas = Object.fromEntries(compras.map((c) => [c.id, completas(c)])), faltan = Object.fromEntries(compras.map((c) => [c.id, cuotasQueFaltan(c)]));
  const paso = (mes, terminan = []) => ({ mes, terminan, pagadas: { ...pagadas }, cupo: datosCupo(p.cupo, suma(compras, (c) => (c.valor * faltan[c.id]) / c.cuotas)) });
  return [paso(null), ...pagosPorMes(compras, p, hoy).map((mes) => {
    for (const x of mes.cuotas) { pagadas[x.id]++; faltan[x.id] = Math.max(0, faltan[x.id] - x.parte); }
    return paso(mes, mes.cuotas.filter((x) => pagadas[x.id] >= x.de).map((x) => x.nombre));
  })];
}
export const finDeTarjeta = (compras, p) =>
  compras.flatMap((c) => debidas(c).map((n) => fechaCuota(c, n, p))).sort().at(-1) ?? null;

// --- Salario y cambios de valor -----------------------------------------------------------------
// `p.pagos` tiene un pago si el salario es mensual y dos si es quincenal. Cada uno es { dia, adelanto }:
// `adelanto` es cuántos meses después se gasta. Con 1, el que llega el 30 es el de las cuentas del mes siguiente.
/** Primer día de pago desde hoy. */
export function proximoSalario(dia, hoy) {
  const [a, m] = partes(hoy), f = conDia(a, m, dia);
  return f >= hoy ? f : conDia(...sumarMeses(a, m, 1), dia);
}
/** Cuántos meses después del próximo pago cae ese mes. Negativo si es anterior. */
export function adelantoHasta(anio, mes, dia, hoy) {
  const [a, m] = partes(proximoSalario(dia, hoy));
  return (anio - a) * 12 + mes - m;
}
export const fechaSalario = (a, m, pago) => conDia(...sumarMeses(a, m, -pago.adelanto), pago.dia);
export const mesQuePaga = (f, pago) => sumarMeses(...partes(f).slice(0, 2), pago.adelanto);
/** Con cuál de los pagos del salario se paga la tarjeta: el último que llegó hasta ese día. */
export function salarioDeTarjeta(p) {
  const antes = p.pagos.filter((x) => x.dia <= p.diaPago);
  return (antes.length ? antes : p.pagos).reduce((x, y) => (y.dia > x.dia ? y : x));
}
/** En qué mes cobra el banco la tarjeta que se paga con la plata de este mes. */
export function mesDeCobro(a, m, p) {
  const s = salarioDeTarjeta(p);
  return sumarMeses(a, m, -(s.dia <= p.diaPago ? s.adelanto : Math.max(0, s.adelanto - 1)));
}
/** Valor del último cambio que ya rige ese mes, o null si ninguno ha empezado. */
export function valorVigente(cambios, a, m) {
  const k = (c) => clave(c.anio, c.mes);
  return cambios.filter((c) => k(c) <= clave(a, m)).sort((x, y) => (k(x) < k(y) ? -1 : 1)).at(-1)?.valor ?? null;
}

// --- Ahorros -----------------------------------------------------------------
export const esIdea = (a) => !a.inicio || !(a.meses > 0);
export function finAhorro(a) {
  if (esIdea(a)) return null;
  const [an, m] = partes(a.inicio);
  return finDeMes(...sumarMeses(an, m, a.meses - 1));
}
/** Plan mes a mes. Si un mes se aporta menos (o más), los que quedan se reajustan. */
export function planAhorro(a, hoy) {
  if (esIdea(a)) return [];
  const inicio = partes(a.inicio).slice(0, 2);
  let ahorrado = suma(a.aportes.filter((x) => x.fecha.slice(0, 7) < clave(...inicio)), (x) => x.valor);
  return Array.from({ length: a.meses }, (_, i) => {
    const [anio, mes] = sumarMeses(...inicio, i), k = clave(anio, mes);
    const planeado = Math.max(0, a.valor - ahorrado) / (a.meses - i);
    const aportado = suma(a.aportes.filter((x) => x.fecha.startsWith(k)), (x) => x.valor);
    const cerrado = k < hoy.slice(0, 7);
    const valor = aportado || cerrado ? aportado : planeado;
    ahorrado += valor;
    return { anio, mes, planeado, aportado, cerrado, valor };
  });
}
export const planDelMes = (a, anio, mes, hoy) => planAhorro(a, hoy).find((x) => x.anio === anio && x.mes === mes) ?? null;
export const proximoAporte = (a, hoy) => planAhorro(a, hoy).find((x) => !x.cerrado && !x.aportado && x.planeado > 0) ?? null;
export const ahorrosDelMes = (ahorros, anio, mes, hoy) => suma(ahorros, (a) => planDelMes(a, anio, mes, hoy)?.valor ?? 0);
export const ahorrado = (a) => suma(a.aportes, (x) => x.valor);
export const faltaAhorrar = (a) => Math.max(0, a.valor - ahorrado(a));
export const avance = (a) => (a.valor <= 0 ? 0 : Math.min(1, ahorrado(a) / a.valor));

// --- Deudas: plata prestada que se paga por meses ---------------------------
export const finDeuda = (x) => { const [a, m] = partes(x.inicio); return sumarMeses(a, m, x.meses - 1); };
export const pagadoDeuda = (x) => suma(x.pagos, (y) => y.valor);
/** Plan mes a mes desde el del primer pago. Cada mes se suma el interés a lo que se debe y toca una cuota igual en los meses
 *  que quedan: si se paga menos (o más), las siguientes se reajustan. `saldo` es lo que se debe hoy, sin intereses futuros. */
function recorrerDeuda(x, hoy) {
  const inicio = partes(x.inicio).slice(0, 2), actual = hoy.slice(0, 7), t = x.tasa, fin = clave(...finDeuda(x));
  const pagosEn = (f) => suma(x.pagos.filter((y) => f(y.fecha.slice(0, 7))), (y) => y.valor);
  let debe = Math.max(0, x.valor - pagosEn((k) => k < clave(...inicio))), saldo = debe; // `debe` supone que se pagan las cuotas que vienen
  const meses = Array.from({ length: x.meses }, (_, i) => {
    const [anio, mes] = sumarMeses(...inicio, i), k = clave(anio, mes), quedan = x.meses - i;
    const planeado = t ? (debe * t) / (1 - (1 + t) ** -quedan) : debe / quedan;
    const pagado = pagosEn((y) => y === k), cerrado = k < actual, valor = pagado || cerrado ? pagado : planeado;
    debe = Math.max(0, debe * (1 + t) - valor);
    if (pagado || cerrado) saldo = Math.max(0, saldo * (1 + t) - pagado);
    return { anio, mes, planeado, pagado, cerrado, valor };
  });
  return { meses, saldo: Math.max(0, saldo - pagosEn((k) => k > fin)) };
}
export const planDeuda = (x, hoy) => recorrerDeuda(x, hoy).meses;
export const saldoDeuda = (x, hoy) => recorrerDeuda(x, hoy).saldo;
export const saldada = (x, hoy) => redondear(saldoDeuda(x, hoy)) === 0;
/** Lo que falta por pagar con los intereses que vienen. Si se acabó el plazo, lo que se quedó debiendo. */
export function faltaDeuda(x, hoy) {
  const faltan = planDeuda(x, hoy).filter((y) => !y.cerrado && !y.pagado);
  return saldada(x, hoy) ? 0 : faltan.length ? suma(faltan, (y) => y.planeado) : saldoDeuda(x, hoy);
}
/** Lo de ese mes. Con el plazo terminado (`vencida`), todo lo que se debe toca en el mes de hoy; los demás solo tienen lo que se pagó. */
export function deudaEnMes(x, anio, mes, hoy) {
  const k = clave(anio, mes);
  if (k <= clave(...finDeuda(x))) return planDeuda(x, hoy).find((y) => y.anio === anio && y.mes === mes) ?? null;
  const pagado = suma(x.pagos.filter((y) => y.fecha.startsWith(k)), (y) => y.valor), debe = k === hoy.slice(0, 7) && !saldada(x, hoy) ? saldoDeuda(x, hoy) : 0;
  return pagado + debe > 0 ? { anio, mes, planeado: pagado + debe, pagado, cerrado: k < hoy.slice(0, 7), valor: pagado + debe, vencida: true } : null;
}
export const proximoPago = (x, hoy) => (saldada(x, hoy) ? null : planDeuda(x, hoy).find((y) => !y.cerrado && !y.pagado && y.planeado > 0) ?? null);
export const deudasDelMes = (deudas, anio, mes, hoy) => suma(deudas, (x) => deudaEnMes(x, anio, mes, hoy)?.valor ?? 0);

// --- Probar otro valor al mes en un ahorro o una deuda ----------------------
/** Cuándo se termina poniendo `alMes` desde ese mes, y cuánto se paga en total. `null` si nunca se termina porque no cubre los intereses. */
export function terminarCon(debe, tasa, alMes, anio, mes) {
  let n = 0, total = 0;
  for (; debe > 0.5; n++) {
    if (alMes <= debe * tasa || n === 1200) return null;
    const con = debe * (1 + tasa), valor = Math.min(con, alMes);
    total += valor;
    debe = con - valor;
  }
  const [a, m] = sumarMeses(anio, mes, Math.max(0, n - 1));
  return { meses: n, anio: a, mes: m, total };
}
/** Valores redondos para el control, de la mitad al triple de lo que toca y sin pasar de `tope`. Siempre incluye lo que toca. */
export function valoresAlMes(planeado, tope) {
  const min = planeado / 2, max = Math.min(tope, planeado * 3), bruto = Math.max(1, (max - min) / 30), diez = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 5, 10].map((x) => x * diez).find((x) => x >= bruto), valores = new Set([redondear(planeado)]);
  if (max === tope) valores.add(Math.floor(max));
  for (let v = Math.ceil(min / paso) * paso; v < max; v += paso) valores.add(v);
  return [...valores].filter((v) => v > 0).sort((a, b) => a - b);
}

// --- Mes y proyección --------------------------------------------------------
/** La tarjeta del mes de hoy lleva también lo atrasado de los pagos anteriores (`atrasado`). */
export function resumenMes(anio, mes, ingresos, gastos, ahorros, compras, p, hoy, deudas = []) {
  const cobro = mesDeCobro(anio, mes, p), t = resumenTarjeta(...cobro, compras, p);
  const atrasado = clave(anio, mes) === hoy.slice(0, 7) ? atrasadoTarjeta(compras, p, ...cobro) : 0;
  const r = { ingresos, gastos, ahorros: ahorrosDelMes(ahorros, anio, mes, hoy), tarjeta: t.aPagar + atrasado, atrasado, deudas: deudasDelMes(deudas, anio, mes, hoy) };
  return { ...r, libre: r.ingresos - r.gastos - r.ahorros - r.tarjeta - r.deudas };
}

/** El mismo mes sin lo que fue de una sola vez y con los cambios de valor que ya rijan.
 *  `tipos` dice qué categorías son gastos; las demás son ingresos. */
function repetir(x, cambios, anio, mes, tipos) {
  const r = { ingresos: x.ingresos, gastos: x.gastos, ingresosExtra: 0, gastosExtra: 0, detalle: { ...x.detalle }, detalleGastos: { ...x.detalleGastos } };
  for (const [cat, lista] of Object.entries(cambios)) {
    const v = valorVigente(lista, anio, mes);
    if (v === null) continue;
    const [total, detalle] = tipos[cat] === "gasto_fijo" ? ["gastos", "detalleGastos"] : ["ingresos", "detalle"];
    r[total] += v - (r[detalle][cat] ?? 0);
    r[detalle][cat] = v;
  }
  return r;
}
/** `conTarjeta(anio, mes, detalleGastos)` dice cuánto de los gastos de ese mes va a la tarjeta: ya está en sus cuotas. */
export function proyectar(anio, mes, cantidad, conocidos, porDefecto, ahorros, compras, p, hoy, cambios = {}, tipos = {}, conTarjeta = () => 0, deudas = []) {
  const previo = Object.keys(conocidos).filter((k) => k < clave(anio, mes)).sort().at(-1);
  let ultimo = previo ? conocidos[previo] : porDefecto;
  return Array.from({ length: cantidad }, (_, i) => {
    const [a, m] = sumarMeses(anio, mes, i), conocido = conocidos[clave(a, m)];
    ultimo = conocido ?? repetir(ultimo, cambios, a, m, tipos);
    const r = resumenMes(a, m, ultimo.ingresos + ultimo.ingresosExtra, ultimo.gastos + ultimo.gastosExtra - conTarjeta(a, m, ultimo.detalleGastos), ahorros, compras, p, hoy, deudas);
    return { anio: a, mes: m, ...r, estimado: !conocido, sinGastos: r.ingresos > 0 && r.gastos === 0 };
  });
}
