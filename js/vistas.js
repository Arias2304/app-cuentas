// Pantallas como texto HTML. `h` escapa todo lo que se interpola; aquí no se cambia ningún dato.
import * as bd from "./datos.js";
import * as dom from "./dominio.js";
import { MESES, corto, fecha, miles, nombreMes, pesos, porcentaje, redondear } from "./formato.js";
import { LADOS } from "./imagen.js";

class Html { constructor(t) { this.t = t; } toString() { return this.t; } }
const escapar = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pieza = (v) => (v instanceof Html ? v.t : Array.isArray(v) ? v.map(pieza).join("") : v === null || v === undefined || v === false ? "" : escapar(v));
export const h = (textos, ...valores) => new Html(textos.reduce((s, t, i) => s + pieza(valores[i - 1]) + t));

const si = (x, a, b = "") => (x ? a : b);
const marcado = (x) => si(x, h` checked`);
const elegido = (x) => si(x, h` selected`);
const deMes = (a, m) => `#/mes/${a}/${m}`;
const emblema = (n) => h`<img src="img/i-${n}.svg" alt="">`;
const medalla = (n) => h`<img class="medalla" src="img/${n}.svg" alt="">`;
const LAPIZ = h`<svg class="lapiz" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/></svg>`;
const AVISO = h`<p id="aviso" class="aviso" role="alert"></p>`;

// --- Menú --------------------------------------------------------------------
const ICONOS = {
  inicio: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", calendario: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", tarjeta: "M3 6h18v12H3zM3 10h18M7 15h4",
  ahorros: "M12 3l2.6 5.9 6.4.6-4.8 4.2 1.4 6.3L12 16.7 6.4 20l1.4-6.3L3 9.5l6.4-.6z", proyeccion: "M4 4v16h16M8 15l4-5 3 3 5-7",
  ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6",
};
export function menu(d, seccion) {
  const enlaces = [["inicio", "Inicio", "#/"], ["calendario", "Calendario", "#/calendario"], bd.usaTarjeta(d) && ["tarjeta", "Tarjeta", "#/tarjeta"],
    ["ahorros", "Planes", "#/ahorros"], ["proyeccion", "Futuro", "#/proyeccion"], ["ajustes", "Ajustes", "#/ajustes"]].filter(Boolean);
  return h`<a class="marca" href="#/">Cuentas</a>${enlaces.map(([k, t, u]) => h`<a class="enlace" href="${u}"${si(k === seccion, h` aria-current="page"`)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONOS[k]}"/></svg><span>${t}</span></a>`)}`;
}

// --- Piezas de formulario ----------------------------------------------------
const OBLIGATORIO = h`required`;
const campoPesos = (nombre, texto, valor = "", extra = "") => h`<label>${texto} <input class="dinero-form" name="${nombre}" value="${valor}" inputmode="numeric" autocomplete="off" placeholder="0" ${extra}></label>`;
// el dibujo de la portada de cada diseño (La manada usa los de nombre base)
const PORTADAS = { "mascotas-todos": "portada", "mascotas-gatos": "mascotas-gatos-portada", "mascotas-perro": "mascotas-perro-portada", dulce: "dulce-portada", "dulce-noche": "dulce-portada", neon: "neon-portada" };
const opcionesTema = (actual) => h`<div class="temas">${Object.entries(bd.TEMAS).map(([k, t]) => h`
  <label class="tema" data-tema="${k}"><input type="radio" name="tema" value="${k}"${marcado(k === actual)} data-cambio="tema"><span class="muestra"><img src="img/${PORTADAS[k] ?? "portada"}.svg" alt="" loading="lazy"></span>${t}</label>`)}</div>`;
/** Mes para el que es el próximo pago, con una nota si ya pasó y un aviso si no puede ser. */
export function mesDelPago(dia, adelanto, hoy) {
  const f = dom.proximoSalario(dia, hoy), [anio, mes] = dom.sumarMeses(...dom.partes(f).slice(0, 2), adelanto), es = nombreMes(anio, mes);
  const aviso = adelanto < 0 ? `Es un pago que ya llegó (${fecha(dom.conDia(anio, mes, dia))}): se usa en ${es} y desde ahí en adelante.` : adelanto > 11 ? `Ojo: ${es} está a más de un año. Revisa el año.` : "";
  return { mes, anio, aviso, pasado: adelanto < 0 };
}
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);
function campoPago(tipo, i, pago, hoy, valor) {
  const p = mesDelPago(pago.dia, pago.adelanto, hoy), n = `${tipo}-${i}`, actual = dom.partes(hoy)[0], doble = tipo === "quincenal";
  return h`<div class="pago" data-pago="${n}" data-adelanto="${pago.adelanto}">${doble && h`<h3 class="sub">${i ? "Segundo" : "Primer"} pago del mes</h3>`}
  ${valor !== null && campoPesos(`valor-${n}`, doble ? "¿Cuánto te llega?" : "¿Cuánto te llega al mes?", valor, OBLIGATORIO)}
  <div class="grid"><label>Día en que te pagan <input type="number" inputmode="numeric" name="dia-${n}" value="${pago.dia}" min="1" max="31" required></label>
  <div><label for="mes-${n}">¿Para qué mes es este pago?</label><div class="mes-anio">
    <select id="mes-${n}" name="mes-${n}">${MESES.map((t, j) => h`<option value="${j + 1}"${elegido(j + 1 === p.mes)}>${mayuscula(t)}</option>`)}</select>
    <select name="anio-${n}" aria-label="Año">${[-2, -1, 0, 1, 2].map((j) => h`<option value="${actual + j}"${elegido(actual + j === p.anio)}>${actual + j}</option>`)}</select></div></div></div>
  <p class="aviso-pago${si(p.pasado, " pasado")}">${p.aviso}</p></div>`;
}
/** `valores(tipo, i)` da el valor que se propone, o null para no preguntarlo. */
function camposSalario(conf, hoy, valores) {
  const actual = bd.frecuencia(conf), grupo = (tipo) => h`<fieldset data-frecuencia="${tipo}"${tipo !== actual && h` hidden disabled`}>
    ${(tipo === actual ? conf.pagos : bd.PAGOS[tipo]).map((x, i) => campoPago(tipo, i, x, hoy, valores(tipo, i)))}
    ${tipo === "quincenal" && h`<p><small>Las dos quincenas pueden ser distintas por los descuentos: escribe lo que de verdad te llega en cada una.</small></p>`}</fieldset>`;
  const opcion = (tipo, t, sub) => h`<label><input type="radio" name="frecuencia" value="${tipo}"${marcado(tipo === actual)} data-cambio="frecuencia"><span>${t}<small>${sub}</small></span></label>`;
  return h`<div class="opciones" role="radiogroup" aria-label="¿Cada cuánto te pagan?">${opcion("mensual", "Mensual", "un pago al mes")}${opcion("quincenal", "Quincenal", "dos pagos al mes")}</div>${grupo("mensual")}${grupo("quincenal")}`;
}
const tasaTexto = (t) => String(Number((t * 100).toFixed(4))).replace(".", ",");
/** Qué compras entran en qué pago, con el ciclo en el que está hoy. */
export function explicarCorte(p, hoy) {
  const c = dom.cicloDePago(...dom.partes(dom.fechaCuota({ fecha: hoy }, 1, p)).slice(0, 2), p);
  return h`Lo que compres del ${fecha(c.desde)} al ${fecha(c.hasta)} lo pagas el <strong>${fecha(c.pago)}</strong>.`;
}
const camposTarjeta = (c, hoy) => h`
  ${campoPesos("cupo", "Cupo total", c.cupo ? miles(c.cupo) : "", OBLIGATORIO)}
  <div class="grid"><label>Interés mensual (%) <input name="tasa" value="${tasaTexto(c.tasa)}" inputmode="decimal" autocomplete="off" required></label>
  ${campoPesos("cuotaManejo", "Cuota de manejo al mes", miles(c.cuotaManejo))}</div>
  <div class="grid"><label>Día de corte <input type="number" inputmode="numeric" name="diaCorte" value="${c.diaCorte}" min="1" max="31" required></label>
  <label>Último día de pago <input type="number" inputmode="numeric" name="diaPago" value="${c.diaPago}" min="1" max="31" required></label></div>
  <p><small>Los encuentras en el extracto de tu tarjeta. <span class="explica-corte" aria-live="polite">${explicarCorte(c, hoy)}</span></small></p>`;
const casillaTarjeta = (activa) => h`<label><input type="checkbox" role="switch" name="conTarjeta"${marcado(activa)} data-cambio="conTarjeta"> Uso tarjeta de crédito</label>`;

// --- Bienvenida --------------------------------------------------------------
export function bienvenida(conf, tema, hoy) {
  return h`<header class="portada corta"><h1>Tus cuentas, claras</h1>
  <p class="lema">Sabrás cuánto te queda libre cada mes.</p><p class="cobro">Todo se guarda solo en este dispositivo. No hay que crear cuenta.</p></header>
<form data-enviar="empezar" autocomplete="off" class="bienvenida">
  <article><h2>1. Tu salario</h2><p>¿Cada cuánto te pagan?</p>${camposSalario(conf, hoy, () => "")}
    <p><small>Después puedes agregar otros ingresos.</small></p></article>
  <article><h2>2. Lo que pagas cada mes</h2><p><small>Llena lo que tengas; lo demás déjalo vacío. Luego puedes cambiarlo.</small></p>
    <div class="dos">${bd.GASTOS_INICIALES.map(([t, n]) => campoPesos(n, t))}</div></article>
  <article><h2>3. Tarjeta de crédito</h2>${casillaTarjeta(false)}<fieldset id="datos-tarjeta" hidden disabled>${camposTarjeta(conf, hoy)}</fieldset></article>
  <article><h2>4. Tu diseño</h2>${opcionesTema(tema)}</article>
  ${AVISO}<button>Empezar</button>
</form>
<p class="centro"><label class="archivo enlace-archivo">Ya tengo una copia: recuperarla<input type="file" data-cambio="restaurar" accept=".json,.txt,application/json,text/plain"></label></p>`;
}

// --- Inicio: lo de hoy --------------------------------------------------------
/** Las categorías de gasto que más se usan (sin «otro»), para anotar con un toque. */
function masUsadas(d) {
  const veces = {};
  for (const fila of Object.values(d.meses)) for (const x of fila.extras) if (x.tipo === "gasto" && x.cat !== "otro") veces[x.cat] = (veces[x.cat] ?? 0) + 1;
  const orden = Object.keys(veces).sort((a, b) => veces[b] - veces[a]);
  return [...new Set([...orden, "comida", "transporte", "mercado"])].slice(0, 3);
}

// --- Calendario ---------------------------------------------------------------
const CLASES = { ingreso: "Ingresos", gasto: "Gastos", tarjeta: "Tarjeta", deuda: "Deudas", ahorro: "Ahorros" };
const punto = (x) => h`<i class="punto c-${x.clase}${si(x.hecho, " hecho")}" aria-hidden="true"></i>`;
const diaDe = (x) => Number(x.fecha.slice(8));
// En Calendario cada clase lleva el color de su parte en el círculo de Inicio
const raya = (x) => h`<i class="raya s-${x.clase === "ingreso" ? "libre" : x.clase === "gasto" && !x.fijo ? "dia" : PARTE_DE[x.clase]}" aria-hidden="true"></i>`;
const atrasado = (x, hoy) => !x.hecho && !x.info && x.fecha !== null && x.fecha < hoy;
/** El nombre de un movimiento; si es algo anotado o una compra, se toca para corregirlo. */
const nombreMov = (x) => x.anotado ? h`<button type="button" class="como-enlace" data-clic="editar-anotado" data-id="${x.anotado}" aria-label="Corregir ${x.nombre}, ${pesos(x.valor)}">${x.nombre}${LAPIZ}</button>`
  : x.compra ? h`<a href="#/tarjeta/${x.compra}/editar" aria-label="Corregir ${x.nombre}, ${pesos(x.valor)}">${x.nombre}${LAPIZ}</a>` : x.nombre;
function filaDia(x, hoy, elegido, { dia = diaDe(x), marca = punto } = {}) { // sin `elegido` no se pone el día: ya está en el título
  const notas = [x.info && "compra: se paga con la tarjeta", x.para && `para ${nombreMes(...x.para)}`, x.cuotas?.length > 0 && `incluye ${x.cuotas.map((c) => (c.de > 1 ? `${c.nombre} (${c.n} de ${c.de})` : c.nombre)).join(", ")}`].filter(Boolean).join(" · ");
  return h`<tr class="${si(x.info, "info")}${si(diaDe(x) === elegido, " elegido")}">${elegido && h`<td class="num">${dia}</td>`}<td>${marca(x)}${nombreMov(x)}${notas && h`<small>${notas}</small>`}${atrasado(x, hoy) && h`<small class="tarde">sin marcar</small>`}</td><td class="dinero">${x.clase === "ingreso" ? `+ ${pesos(x.valor)}` : pesos(x.valor)}</td></tr>`;
}
/** Una barra por día: hacia arriba lo que entra y hacia abajo lo que sale, con la misma escala. `hoyEs` es Infinity si el mes no es el de hoy. */
function barras(c, hoyEs, elegido) {
  const mes = MESES[c.mes - 1], movs = c.dias.filter((x) => !x.info), suma = (lista) => lista.reduce((s, x) => s + x.valor, 0), entra = (x) => x.clase === "ingreso";
  const dias = Array.from({ length: c.cantidad }, (_, i) => {
    const suyos = movs.filter((x) => diaDe(x) === i + 1), lado = (lista) => ({ valor: suma(lista), falta: lista.every((x) => !x.hecho) });
    return { k: i + 1, entra: lado(suyos.filter(entra)), sale: lado(suyos.filter((x) => !entra(x))) };
  });
  const [arriba, abajo] = ["entra", "sale"].map((q) => Math.max(0, ...dias.map((x) => x[q].valor))), rem = (n) => `${(n / (arriba + abajo || 1) * 12).toFixed(2)}rem`, alto = (n) => `height:${rem(n)}`;
  const barra = (x, q) => x[q].valor > 0 && h`<i class="${si(x[q].falta, "falta")}" style="${alto(x[q].valor)}"></i>`;
  const cual = (k) => (k === hoyEs ? "Hoy" : k % 5 === 1 && Math.abs(k - hoyEs) > 2 ? k : ""), del = dias[elegido - 1], sinDia = suma(c.sinDia.filter((x) => !entra(x)));
  return h`<ul class="totales"><li class="entra"><i></i>Entra <strong>${pesos(suma(movs.filter(entra)))}</strong></li><li class="sale"><i></i>Sale <strong>${pesos(suma(movs.filter((x) => !entra(x))))}</strong></li></ul>
  <div class="barras" id="barras" data-cantidad="${c.cantidad}" style="grid-template-columns:repeat(${c.cantidad},minmax(0,1fr));--cero:${rem(arriba)}">${dias.map((x) => h`<button type="button" class="barra-dia${si(x.k === hoyEs, " hoy")}" data-clic="ver-dia" data-n="${x.k}" aria-pressed="${String(x.k === elegido)}" aria-label="${x.k} de ${mes}: entra ${pesos(x.entra.valor)}, sale ${pesos(x.sale.valor)}"><span class="entra" style="${alto(arriba)}">${barra(x, "entra")}</span><span class="sale" style="${alto(abajo)}">${barra(x, "sale")}</span><small>${cual(x.k)}</small></button>`)}</div>
  <p class="del-dia">${elegido} de ${mes}: ${del.entra.valor > 0 && h`entra <strong>${pesos(del.entra.valor)}</strong>`}${del.entra.valor > 0 && del.sale.valor > 0 && " y "}${del.sale.valor > 0 && h`sale <strong>${pesos(del.sale.valor)}</strong>`}${!del.entra.valor && !del.sale.valor && "no se mueve plata"}</p>
  <p class="ayuda"><small>Más clara: falta.${sinDia > 0 && ` No salen ${pesos(sinDia)} que no tienen día.`}</small></p>`;
}
/** Qué día de la gráfica queda en ese punto; `parte` va de 0 (izquierda) a 1. */
export const diaEnBarras = (parte, cantidad) => Math.max(1, Math.min(cantidad, Math.floor(parte * cantidad) + 1));
/** Arriba del calendario: en el mes de hoy, lo que falta pagar antes del próximo pago; en los demás, lo que entra y lo que sale. */
function resumenCalendario(d, hoy, c, visto) {
  const suma = (lista) => lista.reduce((s, x) => s + x.valor, 0), { pago, falta, atrasado: tarde } = bd.hastaElPago(d, hoy);
  if (!visto && pago) {
    const cuando = `${DIAS[new Date(`${pago.fecha}T00:00:00Z`).getUTCDay()]} ${pago.fecha.startsWith(hoy.slice(0, 7)) ? diaDe(pago) : diaYMes(pago.fecha)}`;
    const antes = pago.salario ? `antes de que te paguen, el ${cuando}` : `antes de tu próximo ingreso, el ${cuando}`;
    return h`<div class="resumen-cal">${falta > 0 ? h`<small>Te falta pagar</small><strong>${pesos(falta)}</strong><small>${antes}</small>${tarde > 0 && h`<small class="tarde">Además, ${pesos(tarde)} sin marcar de días que ya pasaron</small>`}`
      : tarde > 0 ? h`<small>Tienes sin marcar</small><strong class="tarde">${pesos(tarde)}</strong><small>de días que ya pasaron. Nada más ${antes}</small>`
      : h`<strong class="texto">No te falta nada por pagar</strong><small>${antes}</small>`}</div>`;
  }
  const movs = [...c.dias, ...c.sinDia].filter((x) => !x.info), entra = suma(movs.filter((x) => x.clase === "ingreso")), sale = suma(movs.filter((x) => x.clase !== "ingreso")), paso = visto < 0;
  return h`<div class="resumen-cal dos"><p><small>${paso ? "Entró" : "Entra"}</small><strong class="positivo">${pesos(entra)}</strong></p><p><small>${paso ? "Salió" : "Sale"}</small><strong>${pesos(sale)}</strong></p></div>`;
}
/** Un mes con dos caras: el calendario, con lo que sale o entra cada día y la semana del día elegido, y la gráfica.
 *  La franja une hoy con el próximo pago y sigue en el mes siguiente si llega hasta allá. */
export function calendario(d, hoy, { dia = null, visto = 0, cara = "calendario" } = {}) {
  const actual = dom.partes(hoy).slice(0, 2), c = bd.calendario(d, hoy, dom.sumarMeses(...actual, visto)), mes = MESES[c.mes - 1], clave = dom.clave(c.anio, c.mes);
  const hoyEs = visto ? Infinity : Number(hoy.slice(8)), elegido = Math.min(dia ?? (visto ? diaDe(c.dias.find((x) => !x.info) ?? { fecha: hoy.slice(0, 8) + "01" }) : hoyEs), c.cantidad); // otro mes no tiene hoy
  const todos = Array.from({ length: c.cantidad }, (_, i) => i + 1), del = (k) => c.dias.filter((x) => diaDe(x) === k), suma = (lista) => lista.reduce((s, x) => s + x.valor, 0);
  const vacios = (new Date(Date.UTC(c.anio, c.mes - 1, 1)).getUTCDay() + 6) % 7, columna = (k) => (vacios + k - 1) % 7; // la semana empieza el lunes
  const hasta = bd.hastaElPago(d, hoy).pago?.fecha, fechaDe = (k) => dom.iso(c.anio, c.mes, k), enTramo = (k) => k >= 1 && k <= c.cantidad && hasta && fechaDe(k) >= hoy && fechaDe(k) <= hasta;
  const casilla = (k) => {
    // las compras con la tarjeta no mueven plata ese día: solo llevan su raya
    const suyos = del(k), movs = suyos.filter((x) => !x.info), entra = suma(movs.filter((x) => x.clase === "ingreso")), salen = movs.filter((x) => x.clase !== "ingreso"), sale = suma(salen);
    const como = salen.some((x) => atrasado(x, hoy)) ? "tarde" : k === hoyEs || salen.some((x) => !x.hecho) ? "falta" : "";
    const tramo = enTramo(k) ? ` tramo${si(!enTramo(k - 1) || !columna(k), " empieza")}${si(!enTramo(k + 1) || columna(k) === 6, " termina")}` : "";
    return h`<button type="button" class="dia-cal${si(k === hoyEs, " hoy")}${tramo}" data-clic="ver-dia" data-n="${k}" aria-pressed="${String(k === elegido)}" aria-label="${k} de ${mes}${si(k === hoyEs, ", hoy")}${suyos.length > 0 && `: ${suyos.map((x) => `${x.nombre}, ${pesos(x.valor)}${si(atrasado(x, hoy), ", sin marcar")}`).join("; ")}`}"><b>${k}</b>${entra > 0 && h`<small class="entra">+${corto(entra)}</small>`}${sale > 0 && h`<small class="${como}">${corto(sale)}</small>`}${suyos.length > 0 && h`<span>${suyos.slice(0, 4).map(raya)}</span>`}</button>`;
  };
  const suyos = del(elegido), fijos = c.sinDia.filter((x) => x.fijo), cuantos = (x) => (x.length === 1 ? "1 movimiento" : x.length ? `${x.length} movimientos` : "sin movimientos");
  const lunes = Math.max(1, elegido - columna(elegido)), domingo = Math.min(c.cantidad, elegido - columna(elegido) + 6), semana = c.dias.filter((x) => diaDe(x) >= lunes && diaDe(x) <= domingo), saleSemana = suma(semana.filter((x) => !x.info && x.clase !== "ingreso"));
  const mover = (lado, a, texto, activo) => h`<button type="button" class="outline secondary flecha" data-clic="mover-mes" data-n="${a}" aria-label="${texto}"${si(!activo, h` disabled`)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CHEVRON[lado]}"/></svg></button>`;
  const meses = bd.mesesParaElegir(d, hoy), [primerMes, ultimoMes] = [meses[0], meses.at(-1)].map((x) => dom.clave(...x));
  const cualCara = (id, texto) => h`<button type="button" data-clic="cara-calendario" data-cara="${id}" aria-pressed="${String(id === cara)}">${texto}</button>`;
  return h`<header class="titulo"><h1>Calendario</h1></header>${AVISO}<section class="por-dias balance-mes"><div class="cual-cara">${cualCara("calendario", "Calendario")}${cualCara("grafica", "Gráfica")}</div>
  <div class="rango cual-mes">${mover("atras", visto - 1, "Mes anterior", clave > primerMes)}<span><strong>${nombreMes(c.anio, c.mes)}</strong>${visto !== 0 && h`<button type="button" class="volver" data-clic="mover-mes" data-n="0">Volver a hoy</button>`}${visto > 0 && c.estimado && h`<small>estimado con tus valores de ahora</small>`}</span>${mover("adelante", visto + 1, "Mes siguiente", clave < ultimoMes)}</div>
  ${cara === "grafica" ? h`<div id="cara-grafica">${barras(c, hoyEs, elegido)}<details class="plegable" id="dia-calendario"><summary>Ver los movimientos<small>${cuantos(suyos)}</small></summary>
    ${suyos.length ? h`<table class="por-dia"><tbody>${suyos.map((x) => filaDia(x, hoy))}</tbody></table>` : h`<p><small>No hay nada este día.</small></p>`}</details></div>`
  : h`<div id="cara-calendario">${resumenCalendario(d, hoy, c, visto)}<div class="calendario">${[..."LMMJVSD"].map((x) => h`<span>${x}</span>`)}${Array.from({ length: vacios }, () => h`<b></b>`)}${todos.map(casilla)}</div>
  <div id="semana"><header aria-live="polite"><h2>${lunes === domingo ? `El ${lunes} de ${mes}` : `Semana del ${lunes} al ${domingo}`}</h2>${saleSemana > 0 && h`<small>Sale ${pesos(saleSemana)}</small>`}</header>
    ${semana.length ? h`<table class="por-dia"><tbody>${semana.map((x) => filaDia(x, hoy, elegido, { dia: `${DIAS[(columna(diaDe(x)) + 1) % 7].slice(0, 3)} ${diaDe(x)}`, marca: raya }))}</tbody></table>` : h`<p><small>Esta semana no se mueve plata.</small></p>`}</div>
  ${c.sinDia.length > 0 && h`<details class="plegable" id="sin-fecha"><summary>Sin día este mes<small>${pesos(suma(c.sinDia.filter((x) => x.clase !== "ingreso")))}</small></summary>
    <ul>${c.sinDia.map((x) => h`<li><span>${raya(x)}${nombreMov(x)}</span><strong>${pesos(x.valor)}</strong></li>`)}</ul>
    ${fijos.length > 0 && h`<p><a href="#/ajustes/${si(fijos.some((x) => x.clase === "gasto"), "gastos", "ingresos")}">Ponerles el día en Ajustes</a></p>`}</details>`}</div>`}</section>`;
}

/** «hoy», «mañana», «en 3 días»… */
const cuando = (f, hoy) => { const n = dom.diasEntre(hoy, f); return n === 0 ? "hoy" : n === 1 ? "mañana" : n > 1 ? `en ${n} días` : n === -1 ? "ayer, sin marcar" : `hace ${-n} días, sin marcar`; };
const diaYMes = (f) => { const [, m, x] = dom.partes(f); return `${x} de ${MESES[m - 1]}`; };
const CENTRO = 145, RADIO = 104; // del dibujo del reloj, que mide 290
const enReloj = (radio, giro) => `${(CENTRO + radio * Math.sin(giro)).toFixed(2)} ${(CENTRO - radio * Math.cos(giro)).toFixed(2)}`;
/** Qué día del reloj queda en ese punto, medido desde el centro: el 1 empieza arriba y siguen como las manecillas. */
export function diaEnReloj(x, y, cantidad) {
  const vuelta = 2 * Math.PI;
  return Math.min(cantidad, Math.floor((Math.atan2(x, -y) + vuelta) % vuelta / vuelta * cantidad) + 1);
}
/** De cuánta plata sale lo libre: lo que entró y, si quedó algo, lo del mes anterior. */
const deCuanto = ({ resumen: r, sobrante: s }) => (!r.ingresos ? "este mes no tiene ingresos" : s?.valor ? `de ${pesos(r.ingresos)} con lo de ${MESES[s.de[1] - 1]}` : `de ${pesos(r.ingresos)} que entraron`);
/** El mes como un reloj: un pedazo por día y, afuera, un punto por cada clase de movimiento. `centro` es lo de hoy; con otro día elegido se ve el suyo.
 *  Un mes que no es el actual no tiene hoy: sin día elegido, `centro` habla de todo el mes. */
function reloj(c, hoy, dia, centro) {
  const k = dom.clave(c.anio, c.mes), actual = hoy.startsWith(k), hoyEs = actual ? Number(hoy.slice(8)) : k < hoy ? Infinity : 0, base = actual ? hoyEs : 0;
  const elegido = Math.min(dia ?? base, c.cantidad), paso = 2 * Math.PI / c.cantidad;
  const todos = Array.from({ length: c.cantidad }, (_, i) => i + 1), del = (k) => c.dias.filter((x) => diaDe(x) === k), suyos = del(elegido);
  const pedazo = (k) => h`<path class="${si(k < hoyEs, "pasado", si(k === hoyEs, "hoy", "falta"))}${si(k === elegido, " elegido")}" d="M${enReloj(RADIO, (k - 1) * paso + 0.02)}A${RADIO} ${RADIO} 0 0 1 ${enReloj(RADIO, k * paso - 0.02)}"/>`;
  const puntos = (k) => Object.keys(CLASES).map((q) => del(k).filter((x) => x.clase === q)).filter((x) => x.length).slice(0, 3).map((x, i) => {
    const [cx, cy] = enReloj(123 + i * 9, (k - 0.5) * paso).split(" ");
    return h`<circle class="c-${x[0].clase}${si(x.every((y) => y.hecho), " hecho")}" cx="${cx}" cy="${cy}" r="3.2"/>`;
  });
  const uno = suyos.length === 1 && suyos[0], nombre = `${DIAS[new Date(Date.UTC(c.anio, c.mes - 1, elegido)).getUTCDay()]} ${elegido}`;
  const otro = (k, lado, texto) => h`<button type="button" class="outline secondary flecha" data-clic="dia-reloj" data-n="${k}" aria-label="${texto}"${si(k < 1 || k > c.cantidad, h` disabled`)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CHEVRON[lado]}"/></svg></button>`;
  return h`<div class="reloj" id="reloj" data-cantidad="${c.cantidad}"><svg viewBox="0 0 290 290" aria-hidden="true">${todos.map(pedazo)}${todos.map(puntos)}<circle class="zona" cx="${CENTRO}" cy="${CENTRO}" r="112"/></svg>
    <div class="centro-reloj" aria-live="polite">${elegido === base ? centro : h`<small>${nombre}</small>${uno ? h`<strong>${uno.clase === "ingreso" ? `+ ${pesos(uno.valor)}` : pesos(uno.valor)}</strong><small>${uno.nombre}</small>${!uno.hecho && uno.fecha < hoy && h`<small class="tarde">sin marcar</small>`}${uno.info && h`<small>compra con la tarjeta</small>`}`
    : h`<strong class="texto">${suyos.length ? `${suyos.length} movimientos` : "Nada este día"}</strong>`}`}</div></div>
  <div class="rango del-reloj">${otro(elegido - 1, "atras", "Día anterior")}<span>${elegido === base ? h`<small>Toca un día o arrastra el dedo</small>` : h`<button type="button" class="volver" data-clic="dia-reloj" data-n="${base}">${si(actual, "Volver a hoy", "Ver todo el mes")}</button>`}</span>${otro(elegido + 1, "adelante", "Día siguiente")}</div>
  ${(elegido !== base || actual) && (suyos.length > 1 || uno?.anotado || uno?.compra) && h`<table class="por-dia"><tbody>${suyos.map((x) => filaDia(x, hoy))}</tbody></table>`}`;
}

const PARTE_DE = { ingreso: "ingresos", gasto: "fijos", tarjeta: "tarjeta", deuda: "deudas", ahorro: "ahorros" };
/** Los próximos pagos y la próxima plata que llega. Tocar uno abre su lista en el mes al que pertenece. */
function loQueSigue(d, hoy) {
  const { pagos, ingreso } = bd.loQueSigue(d, hoy), siguen = [...pagos, ingreso].filter(Boolean).sort((a, b) => a.fecha.localeCompare(b.fecha));
  return siguen.length ? h`<ul class="proximos">${siguen.map((x) => h`<li><button type="button" data-clic="ir-parte" data-parte="${si(x.clase === "gasto" && !x.fijo, "dia", PARTE_DE[x.clase])}" data-ruta="${deMes(...(x.para ?? dom.partes(x.fecha).slice(0, 2)))}">${punto({ ...x, hecho: false })}<span>${x.nombre}<small class="${si(x.fecha < hoy, "tarde")}">${cuando(x.fecha, hoy)}${x.fecha > hoy && `, ${diaYMes(x.fecha)}`}</small></span><strong>${si(x.clase === "ingreso", "+ ")}${pesos(x.valor)}</strong></button></li>`)}</ul>`
    : h`<p class="sin-datos">No tienes pagos con fecha en los próximos meses.</p>`;
}
/** Un mes con dos caras: en qué se va la plata (`circulo`) y qué pasa cada día (`reloj`). `parte` es la del círculo que se está viendo;
 *  si ese mes no la tiene, se ve lo que queda libre. */
export function inicio(d, hoy, anio, m, { cara = "plata", parte = "libre", diaReloj = null, pago = null, recordar = false, instalar = false } = {}) {
  const todo = bd.panel(d, anio, m, hoy), pagos = bd.quincenas(d, todo, hoy), delDia = pagos?.find((x) => x.quincena.actual);
  const p = (cara === "dias" ? delDia : pago === null ? delDia : pagos?.[pago]) ?? todo, q = p.quincena, titulo = nombreMes(anio, m), conTarjeta = bd.usaTarjeta(d), actual = hoy.slice(0, 7) === dom.clave(anio, m), porDia = cara === "dias";
  const partes = partesDelMes(p, conTarjeta), vista = partes.find((x) => x.id === parte) ?? partes.find((x) => x.id === "libre"), quedan = dom.diasDelMes(anio, m) - dom.partes(hoy)[2] + 1;
  const deHoy = Object.values(d.meses).flatMap((x) => x.extras).filter((x) => x.fecha === hoy), sumar = (tipo) => deHoy.filter((x) => x.tipo === tipo).reduce((s, x) => s + x.valor, 0);
  const gastoHoy = sumar("gasto"), entroHoy = sumar("ingreso"), conLaTarjeta = d.compras.filter((x) => x.fecha === hoy).reduce((s, x) => s + x.valor, 0);
  const tambien = actual && [conLaTarjeta > 0 && `pagaste ${pesos(conLaTarjeta)} con la tarjeta`, entroHoy > 0 && `entraron ${pesos(entroHoy)}`].filter(Boolean).join(" y ");
  const c = porDia && bd.calendario(d, hoy, [anio, m]), falta = redondear(p.resumen.libre) < 0;
  // el centro de los dos círculos: lo libre del mes, con el dibujo si es el actual
  const nota = !actual ? "" : gastoHoy > 0 ? `hoy gastaste ${pesos(gastoHoy)}` : deCuanto(p);
  const delPago = q && h`${q.actual && h`<img src="img/panel.svg" alt="">`}<small>${!q.llego ? si(falta, "Te faltarán", "Tendrás libres") : q.paso ? si(falta, "Te faltaron", "Te quedaron libres") : si(falta, "Te faltan", "Te quedan libres")}</small><strong class="${si(falta, "pasado")}">${pesos(Math.abs(p.resumen.libre))}</strong><small>${si(q.llego, "hasta el", `del ${diaDe({ fecha: q.desde })} al`)} ${diaYMes(q.hasta)}</small>`;
  const delMes = delPago || h`${actual && h`<img src="img/panel.svg" alt="">`}<small>${falta ? "Te faltan" : actual ? "Te quedan libres" : "Libre en el mes"}</small><strong class="${si(falta, "pasado")}">${pesos(Math.abs(p.resumen.libre))}</strong>${nota && h`<small>${nota}</small>`}`;
  const cualCara = (id, texto) => h`<button type="button" data-clic="cara-inicio" data-cara="${id}" aria-pressed="${String((id === "dias") === porDia)}">${texto}</button>`;
  const botonPago = (n, a, visto) => h`<button type="button" data-clic="ver-pago" data-n="${n}" aria-pressed="${String(visto)}">${a}</button>`;
  const notaPago = q && [gastoHoy > 0 && q.actual && `Hoy gastaste ${pesos(gastoHoy)}.`, !q.llego ? `Este pago llega el ${diaYMes(q.fecha)}: todavía no cuentes con esa plata.`
    : q.actual && !q.i && !pagos[1].quincena.llego && `En todo el mes: ${pesos(todo.resumen.libre)}, contando el pago del ${q.otro.dia}.`].filter(Boolean).join(" ").replaceAll("$ ", "$\u00a0");
  const sigue = porDia || vista.id === "libre"; // con una parte elegida, su lista ocupa el lugar de «Lo que sigue»
  const espera = p.existe ? 0 : bd.sobrante(d, anio, m, hoy)?.valor;
  const lista = () => {
    if (!porDia) return DETALLE[vista.id](p, { d, hoy, anio, m, titulo, partes, conTarjeta, actual });
    if (actual) return loQueSigue(d, hoy);
    return c.dias.length ? h`<table class="por-dia"><tbody>${c.dias.map((x) => filaDia(x, hoy, diaReloj ?? 99))}</tbody></table>` : h`<p class="sin-datos">Este mes no tiene nada con fecha.</p>`;
  };
  return h`<header class="selector">${flecha("atras", deMes(...dom.sumarMeses(anio, m, -1)), "Mes anterior")}<div><h1>${titulo}</h1>${actual ? h`<small>${quedan === 1 ? "Es el último día del mes" : `Quedan ${quedan} días del mes`}</small>` : h`<a href="#/">Volver al mes actual</a>`}</div>${flecha("adelante", deMes(...dom.sumarMeses(anio, m, 1)), "Mes siguiente")}</header>
${AVISO}
${!p.existe && h`<article class="vacio"><p>Este mes todavía no tiene ingresos ni gastos.${espera > 0 && ` Al crearlo se suman ${pesos(espera)} que te quedaron de ${MESES[(m + 10) % 12]}.`}</p><button data-clic="crear-mes">Crear mes copiando el anterior</button></article>`}
${instalar && h`<div class="nota"><p>Instala la app para abrirla desde tu pantalla de inicio y usarla sin internet.</p><a role="button" class="outline" href="#/ajustes/instalar">Instalar</a></div>`}
${recordar && h`<div class="nota"><p>${d.ultimaCopia ? `Tu última copia es del ${fecha(d.ultimaCopia)}.` : "Aún no tienes una copia de tus cuentas."} Si pierdes este dispositivo, se pierden con él.</p><button class="outline" data-clic="copia">Guardar copia</button></div>`}
<div class="columnas del-mes"><section id="resumen" class="balance-mes"><div class="cual-cara">${cualCara("plata", "En qué se va")}${cualCara("dias", "Por días")}</div>
  ${pagos && !porDia && h`<div class="cual-cara de-pagos">${pagos.map((x, i) => botonPago(i, `Pago del ${x.quincena.dia}`, p === x))}${botonPago("mes", "Mes", p === todo)}</div>`}
  <div id="cara-${si(porDia, "dias", "plata")}">${porDia ? reloj(c, hoy, diaReloj, delMes) : circulo(partes, vista, p, actual || q ? delMes : null)}</div>
  ${notaPago && h`<p class="tambien"><small>${notaPago}</small></p>`}
  ${actual && h`<div class="cats anotar-rapido">${masUsadas(d).map((x) => h`<button type="button" data-clic="anotar" data-cat="${x}">+ ${bd.CATEGORIAS_DIA.gasto[x]}</button>`)}</div>`}
  ${tambien && h`<p class="tambien"><small>Hoy también ${tambien}.</small></p>`}</section>
<section id="detalle-mes" class="balance-mes" aria-live="polite"><header>${sigue ? h`<h2>${q && !porDia ? si(q.llego, "De este pago sale", "De este pago saldrá") : actual ? "Lo que sigue" : porDia ? "Día por día" : "Tu mes"}</h2>` : h`${emblema(vista.icono)}<h2>${vista.nombre}</h2>${vista.detalle && h`<small>${vista.detalle}</small>`}`}</header>
<div id="parte-${porDia ? "dias" : vista.id}">${lista()}</div></section></div>
<button class="fab" data-clic="anotar" data-fecha="${fechaParaAnotar(hoy, anio, m)}" aria-label="Anotar un gasto o ingreso en ${titulo}">+</button>`;
}

const cabeza = (icono, nombre, detalle, total = null) => h`<summary>${emblema(icono)}<h2>${nombre}</h2><small>${detalle}</small>${total !== null && h`<strong>${pesos(total)}</strong>`}</summary>`;
/** Barra de lo que entra: cada gasto ocupa su parte y lo que queda vacío es el dinero libre. */
function reparto(r, conTarjeta) {
  const partes = [["r-gastos", r.gastos], conTarjeta && ["r-tarjeta", r.tarjeta], ["r-deudas", r.deudas], ["r-ahorros", r.ahorros]].filter(Boolean);
  const base = Math.max(r.ingresos, partes.reduce((s, [, v]) => s + v, 0)) || 1;
  return h`<div class="reparto${si(r.libre < 0, " pasado")}" aria-hidden="true">${partes.filter(([, v]) => v > 0).map(([c, v]) => h`<span class="${c}" style="width:${(v / base * 100).toFixed(2)}%"></span>`)}</div>`;
}
const CHEVRON = { atras: "M15 5l-7 7 7 7", adelante: "M9 5l7 7-7 7" };
const flecha = (lado, url, texto) => h`<a role="button" class="outline secondary flecha" href="${url}" aria-label="${texto}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CHEVRON[lado]}"/></svg></a>`;
const campoFila = (ident, nombre, valor, cambio, n) => h`<input id="${ident}" class="pesos" aria-label="${nombre}" inputmode="numeric" autocomplete="off" value="${miles(valor)}" data-cambio="${cambio}" data-id="${n}">`;
const equis = (clic, n, nombre, pregunta) => h`<button type="button" class="outline secondary quitar" data-clic="${clic}" data-id="${n}" data-confirmar="${pregunta}" aria-label="Eliminar ${nombre}">✕</button>`;

function tablaMes(filas, titulo) {
  return h`<table><tbody>
  ${filas.map((f) => h`<tr id="fm-${f.id}"><td>${f.nombre}${f.dia ? h`<small>con la tarjeta, el ${f.dia}</small>` : f.diaMes && h`<small>el ${f.diaMes}</small>`}</td><td class="dinero">${campoFila(`mov-${f.id}`, f.nombre, f.valor, "movimiento", f.id)} ${equis("eliminar-categoria", f.id, f.nombre, `¿Eliminar «${f.nombre}» desde ${titulo} en adelante? Los meses anteriores no cambian.`)}</td></tr>`)}
  </tbody></table>`;
}

// --- Día a día ---------------------------------------------------------------
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
function nombreDia(f, hoy) {
  if (!f) return "Sin día";
  const dia = (x) => Date.UTC(...dom.partes(x).map((n, i) => (i === 1 ? n - 1 : n)));
  const atras = Math.round((dia(hoy) - dia(f)) / 864e5);
  if (atras === 0) return "Hoy";
  if (atras === 1) return "Ayer";
  return `${DIAS[new Date(dia(f)).getUTCDay()]} ${Number(f.slice(8))}`;
}
/** La fecha con la que abre la hoja: hoy, o el día 1 si se está viendo otro mes. */
export const fechaParaAnotar = (hoy, anio, mes) => (hoy.slice(0, 7) === dom.clave(anio, mes) ? hoy : `${dom.clave(anio, mes)}-01`);

const masReciente = (a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "") || b.id - a.id; // los que no tienen día van al final
/** Una fila de lo anotado: se toca para corregirla; la ✕ la elimina. */
const filaAnotado = (x, detalle = x.nombre && bd.CATEGORIAS_DIA[x.tipo][x.cat]) => h`<li><button type="button" class="anotado" data-clic="editar-anotado" data-id="${x.id}"><span>${bd.nombreAnotado(x)}${LAPIZ}${detalle && h`<small>${detalle}</small>`}</span>
    <strong class="${si(x.tipo === "ingreso", "positivo")}">${x.tipo === "ingreso" ? `+ ${pesos(x.valor)}` : pesos(x.valor)}</strong></button>${equis("eliminar-extra", x.id, bd.nombreAnotado(x), `¿Eliminar «${bd.nombreAnotado(x)}» de ${pesos(x.valor)}?`)}</li>`;

/** Los gastos del día a día del mes: total por categoría y lista por día. Los ingresos de una vez van en «Ingresos». */
function diaADia(p, hoy, anio, m, d) {
  const conTarjeta = d.compras.filter((c) => c.fecha.startsWith(dom.clave(anio, m))).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
  const todos = [...p.gastosExtra].sort(masReciente);
  const porCat = Object.entries(todos.reduce((r, x) => ({ ...r, [x.cat]: (r[x.cat] ?? 0) + x.valor }), {})).sort((a, b) => b[1] - a[1]);
  const mayor = porCat[0]?.[1] ?? 1;
  const dias = [...new Set(todos.map((x) => x.fecha))];
  return h`  ${porCat.length > 1 && h`<ul class="por-categoria">${porCat.map(([c, v]) => h`<li><span>${bd.CATEGORIAS_DIA.gasto[c]}</span><i><b style="width:${Math.max(4, Math.round((v / mayor) * 100))}%"></b></i><strong>${pesos(v)}</strong></li>`)}</ul>`}
  ${todos.length + conTarjeta.length > 0 && h`<p><small>Toca un gasto para corregirlo.</small></p>`}
  ${dias.length ? dias.map((f) => h`<h3 class="dia">${nombreDia(f, hoy)}</h3><ul class="anotados">${todos.filter((x) => x.fecha === f).map((x) => filaAnotado(x))}</ul>`)
    : h`<p class="sin-datos">Aquí aparece lo que gastas en el mes: el almuerzo, un taxi, el mercado… Usa el botón + para anotar.</p>`}
  ${conTarjeta.length > 0 && h`<h3 class="dia">Con la tarjeta</h3><p><small>No se suman aquí: se descuentan cuando pagas la tarjeta.</small></p><ul class="anotados">${conTarjeta.map((c) => h`<li><a class="anotado" href="#/tarjeta/${c.id}/editar"><span>${c.nombre}${LAPIZ}<small>${nombreDia(c.fecha, hoy)}${c.cuotas > 1 && ` · ${c.cuotas} cuotas`}</small></span><strong>${pesos(c.valor)}</strong></a></li>`)}</ul>`}`;
}

/** La hoja para anotar (o corregir) un gasto o ingreso. `conTarjeta` deja elegir si el gasto salió del dinero libre o de la tarjeta. */
export function hojaAnotar(fecha, conTarjeta, x = null, elegida = null) {
  const tipo = x?.tipo ?? "gasto", [a, m] = dom.partes(x?.fecha ?? fecha), cat = x?.cat ?? (bd.CATEGORIAS_DIA.gasto[elegida] ? elegida : "otro");
  const chips = (t) => h`<div class="cats cats-${t}" role="radiogroup" aria-label="Categoría">${Object.entries(bd.CATEGORIAS_DIA[t]).map(([k, nombre]) => h`<label><input type="radio" name="cat-${t}" value="${k}"${marcado(k === (t === tipo ? cat : "otro"))}>${nombre}</label>`)}</div>`;
  return h`<article class="hoja"><form id="form-anotar" data-enviar="anotar" data-id="${x?.id ?? ""}" autocomplete="off">
  <header><h2>${x ? "Corregir" : "Anotar"}</h2><button type="button" class="cerrar" data-clic="cerrar-hoja" aria-label="Cerrar">✕</button></header>
  <div class="tipo-anotar"><label><input type="radio" name="tipo" value="gasto"${marcado(tipo === "gasto")}> Gasto</label><label><input type="radio" name="tipo" value="ingreso"${marcado(tipo === "ingreso")}> Ingreso</label></div>
  <label class="valor-grande">Valor <input class="dinero-form" name="valor" inputmode="numeric" required placeholder="0" value="${x ? miles(x.valor) : ""}" autofocus></label>
  ${conTarjeta && h`<div class="origen"><p class="elige">¿De dónde sale?</p>
  <div class="tipo-anotar" role="radiogroup" aria-label="¿De dónde sale?"><label><input type="radio" name="origen" value="libre" checked> Dinero libre</label><label><input type="radio" name="origen" value="tarjeta"> Tarjeta</label></div>
  <label class="cuotas-anotar">Cuotas <input name="cuotas" inputmode="numeric" maxlength="2" value="1"></label></div>`}
  <p class="elige">Categoría</p>${chips("gasto")}${chips("ingreso")}
  <div class="grid-anotar"><label>Nota <input name="nota" maxlength="50" placeholder="Opcional" value="${x?.nombre ?? ""}"></label>
  <label>Fecha <input type="date" name="fecha" value="${x?.fecha ?? fecha}" required></label></div>
  ${x && !x.fecha && h`<input type="hidden" name="sinDia" value="${fecha.slice(0, 7)}"><p class="va-en"><small>No se sabe qué día fue: déjalo así o pon el día.</small></p>`}
  <p class="va-en va-libre"><small>Va en las cuentas de <span>${nombreMes(a, m)}</span></small></p>
  ${conTarjeta && h`<p class="va-en va-tarjeta"><small>Baja tu cupo y queda en tus compras. Se descuenta de tu dinero libre cuando el banco la cobre.</small></p>`}
  ${AVISO}
  ${x && h`<button type="button" class="outline peligro" data-clic="eliminar-anotado" data-id="${x.id}" data-confirmar="¿Eliminar «${bd.nombreAnotado(x)}» de ${pesos(x.valor)}?">Eliminar</button>`}
  <div class="pie-hoja"><button>${si(x, "Guardar cambios", "Cargar")}</button></div>
</form></article>`;
}

/** Con quincenas, de cuál sale el pago de la tarjeta. */
const quincena = (conf) => conf.pagos.length === 2 && ` con tu pago del ${dom.salarioDeTarjeta(conf).dia}`;
function filaCuota(c) {
  if (c.fijo) return h`<tr id="fc-${c.id}" class="${si(c.pagada, "hecho")}"><td><span class="nombre">${c.nombre}</span> <small>gasto fijo</small></td><td class="dinero">${pesos(c.valor)}</td></tr>`;
  const clave = `${c.id}${si(c.atrasada, `-${c.n}`)}`; // una compra puede tener varias atrasadas
  return h`<tr id="fc-${clave}" class="${si(c.pagada, "hecho")}"><td><label><input type="checkbox" id="cuota-${clave}" autocomplete="off"${marcado(c.pagada)} data-cambio="cuota" data-id="${c.id}" data-n="${c.n}" data-desmarcar="¿Quitar el pago de la cuota ${c.n} de «${c.nombre}»?"><span class="nombre">${c.nombre}</span></label>
    <small class="${si(c.atrasada, "tarde")}">cuota ${c.n} de ${c.de}${c.atrasada && ` · era del ${fecha(c.fecha)}`}${c.falta > 0 && ` · faltan ${pesos(c.falta)}`}</small></td><td class="dinero">${pesos(c.valor)}</td></tr>`;
}
/** Cuando lo de un mes se repartió entre los dos pagos de la quincena, cuánto salió de este. */
const enEstePago = (x, todo) => x.enEste !== undefined && Math.abs(x.enEste - todo) >= 1 && ` · de este pago, ${pesos(x.enEste)}`;
function filaAporte(a) {
  if (!a.aportado && !(a.planeado > 0))
    return h`<tr id="fa-${a.id}"><td>${a.objetivo} ${a.conMeta ? h`<small class="meta">meta cumplida</small>` : h`<small>sin valor objetivo</small>`}</td><td class="dinero">${pesos(0)}</td></tr>`;
  return h`<tr id="fa-${a.id}" class="${si(a.aportado, "hecho")}"><td><label><input type="checkbox" id="aporte-${a.id}" autocomplete="off"${marcado(a.aportado)} data-cambio="aporte" data-id="${a.id}" data-desmarcar="¿Quitar el aporte de ${pesos(a.aportado)} a «${a.objetivo}»?"><span class="nombre">${a.objetivo}</span></label>
    <small>toca aportar ${pesos(a.planeado)}${enEstePago(a, a.aportado || a.planeado)}</small></td><td class="dinero"><input class="pesos" id="valor-aporte-${a.id}" inputmode="numeric" autocomplete="off" value="${a.aportado ? miles(a.aportado) : ""}" placeholder="¿Cuánto?" aria-label="Lo que aportaste a ${a.objetivo}" data-cambio="valor-aporte" data-id="${a.id}"></td></tr>`;
}

function filaDeuda(x) {
  return h`<tr id="fd-${x.id}" class="${si(x.lista, "hecho")}"><td><label><input type="checkbox" id="deuda-${x.id}" autocomplete="off"${marcado(x.lista)} data-cambio="pago-deuda" data-id="${x.id}" data-desmarcar="¿Quitar el pago de ${pesos(x.pagado)} a «${x.nombre}»?"><span class="nombre">${x.nombre}</span></label>
    <small class="${si(x.vencida && !x.lista, "tarde")}">${x.vencida && !x.lista ? `el plazo terminó: faltan ${pesos(x.planeado - x.pagado)}` : `toca pagar ${pesos(x.planeado)}`}${enEstePago(x, x.valor)}</small></td><td class="dinero"><input class="pesos" id="valor-deuda-${x.id}" inputmode="numeric" autocomplete="off" value="${x.pagado ? miles(x.pagado) : ""}" placeholder="¿Cuánto?" aria-label="Lo que pagaste a ${x.nombre}" data-cambio="valor-pago-deuda" data-id="${x.id}"></td></tr>`;
}

/** Las partes del círculo del mes, en el orden en que se dibujan: con él, dos vecinas nunca tienen colores parecidos, aunque falte alguna. */
function partesDelMes(p, conTarjeta) {
  const r = p.resumen, diario = p.gastosExtra.reduce((s, x) => s + x.valor, 0), cuantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
  const falta = (n) => (p.proyectado ? 0 : n); // en un mes que no ha llegado todavía no hay nada atrasado que marcar
  return [
    p.existe && { id: "dia", icono: "estrella", nombre: "Día a día", valor: diario, detalle: cuantos(p.gastosExtra.length, "gasto anotado", "gastos anotados") },
    p.existe && { id: "fijos", icono: "mariquita", nombre: "Gastos fijos", valor: r.gastos - diario, detalle: `${p.gastos.length} en total` },
    conTarjeta && { id: "tarjeta", icono: "flecha", nombre: "Tarjeta", valor: r.tarjeta, detalle: p.cuotas.length > 0 && `${p.cuotas.filter((c) => c.pagada).length} de ${p.cuotas.length} pagadas`, falta: falta(p.cuotas.filter((c) => !c.pagada && !c.fijo).length + p.atrasadas.length) },
    p.deudas.length > 0 && { id: "deudas", icono: "flecha", nombre: "Deudas", valor: r.deudas, detalle: `${p.deudas.filter((x) => x.lista).length} de ${p.deudas.length} pagadas`, falta: falta(p.deudas.filter((x) => !x.lista).length) },
    { id: "ahorros", icono: "estrella-azul", nombre: "Ahorros", valor: r.ahorros, detalle: p.aportes.length > 0 && `${p.aportes.filter((a) => a.aportado).length} de ${p.aportes.length} con aporte`, falta: falta(p.aportes.filter((a) => !a.aportado && a.planeado > 0).length) },
    { id: "libre", icono: "estrella", nombre: "Libre", valor: r.libre, detalle: "lo que te queda" },
    p.existe && { id: "ingresos", icono: "destello", nombre: "Ingresos", valor: r.ingresos, detalle: `${p.ingresos.length + p.ingresosExtra.length} en total` },
  ].filter(Boolean);
}
/** El mes como un círculo: todo es lo que entró y cada color, a dónde se fue. Tocar una parte la muestra en el centro y su lista al lado.
 *  `deHoy` va en el centro cuando no hay una parte elegida. */
function circulo(partes, vista, p, deHoy = null) {
  const r = p.resumen, sobra = p.sobrante?.valor;
  const radio = 85, largo = 2 * Math.PI * radio, con = partes.filter((x) => x.id !== "ingresos" && x.valor >= 1), total = con.reduce((s, x) => s + x.valor, 0) || 1;
  const corte = con.length > 1 ? 3 : 0, entera = ["libre", "ingresos"].includes(vista.id), falta = vista.id === "libre" && redondear(r.libre) < 0;
  let desde = 0;
  const arcos = con.map((x) => {
    const n = x.valor / total * largo, arco = h`<circle class="s-${x.id}${si(entera || x === vista, "", " apagada")}${si(!entera && x === vista, " elegida")}" data-clic="parte-mes" data-parte="${x.id}" cx="100" cy="100" r="${radio}" stroke-dasharray="${Math.max(3, n - corte).toFixed(2)} ${largo.toFixed(2)}" stroke-dashoffset="${(-desde).toFixed(2)}"/>`;
    desde += n;
    return arco;
  });
  const abajo = vista.id === "ingresos" ? (sobra ? `con ${pesos(sobra)} de ${MESES[p.sobrante.de[1] - 1]}` : p.quincena?.viene > 0 ? `con ${pesos(p.quincena.viene)} del pago anterior` : p.quincena ? (p.quincena.llego ? "de este pago" : "cuando llegue este pago") : "entraron este mes") : vista.id === "libre" ? deCuanto(p) : r.ingresos ? `${porcentaje(vista.valor / r.ingresos)} de lo que ${sobra ? "tenías" : "entró"}` : "";
  return h`<div class="circulo"><svg viewBox="0 0 200 200" aria-hidden="true"><circle class="fondo" cx="100" cy="100" r="${radio}"/>${arcos}</svg>
    <button type="button" class="centro-circulo${si(falta, " negativo")}${si(vista.id === "libre" && !falta, " positivo")}" data-clic="parte-mes" data-parte="libre">${vista.id === "libre" && deHoy ? deHoy : h`<small>${falta ? "Te faltan" : vista.id === "libre" ? "Te quedan libres" : vista.nombre}</small><strong>${pesos(Math.abs(vista.valor))}</strong><small>${abajo}</small>`}</button></div>
  <div class="fichas-mes">${partes.map((x) => h`<button type="button" class="s-${x.id}" data-clic="parte-mes" data-parte="${x.id}" aria-pressed="${String(x === vista)}" aria-controls="detalle-mes" aria-label="${x.nombre}, ${pesos(x.valor)}${x.falta > 0 && `, ${x.falta} por marcar`}"><i></i>${x.nombre}${x.falta > 0 && h`<b>${x.falta}</b>`}</button>`)}</div>`;
}
/** Lo que pasó del mes anterior; se puede corregir si no coincide con la plata que de verdad quedó. */
function filaSobrante({ de, calculado, corregido, valor }) {
  const mes = MESES[de[1] - 1];
  const nota = corregido ? h`según tus cuentas eran ${pesos(calculado)} <button type="button" class="como-enlace" data-clic="sobrante-calculado" data-valor="${calculado}">usar ese valor</button>`
    : calculado ? "pasó solo; corrígelo si te quedó otra cantidad" : `en ${mes} no quedó plata libre`;
  return h`<table><tbody><tr id="fm-sobrante"><td>Te quedó de ${mes}<small>${nota}</small></td><td class="dinero"><input id="sobrante" class="pesos" aria-label="Lo que te quedó de ${mes}" inputmode="numeric" autocomplete="off" value="${miles(valor)}" data-cambio="sobrante"></td></tr></tbody></table>`;
}
/** De qué se compone un pago de la quincena: lo que llega, lo que sobró del anterior y a dónde va. Tocar una línea abre su lista. */
function saleDelPago(p) {
  const q = p.quincena, r = p.resumen, cuando = (n) => n && `el ${n}`;
  const fila = (id, nombre, detalle, valor, entra = false) => h`<li><button type="button" data-clic="parte-mes" data-parte="${id}"><i class="${si(entra, "punto c-ingreso", `raya s-${id}`)}" aria-hidden="true"></i><span>${nombre}${detalle && h`<small>${detalle}</small>`}</span><strong class="${si(entra, "positivo")}">${si(entra, "+ ")}${pesos(valor)}</strong></button></li>`;
  const deLista = (id, lista, valor, nombre, detalle) => lista.filter((x) => redondear(valor(x)) > 0).map((x) => fila(id, nombre(x), detalle(x), valor(x)));
  const diario = p.gastosExtra.reduce((s, x) => s + x.valor, 0);
  return h`<ul class="proximos del-pago">
    ${p.ingresos.map((x) => x.valor > 0 && fila("ingresos", x.nombre, x.pago === null ? cuando(x.diaMes) : `${si(q.llego, "llegó", "llega")} el ${diaYMes(q.fecha)}`, x.valor, true))}
    ${p.ingresosExtra.map((x) => fila("ingresos", bd.nombreAnotado(x), x.fecha && cuando(diaDe(x)), x.valor, true))}
    ${p.sobrante?.valor > 0 && fila("ingresos", `Te quedó de ${MESES[p.sobrante.de[1] - 1]}`, "", p.sobrante.valor, true)}
    ${q.viene > 0 && fila("ingresos", `Te ${si(q.llego, "sobró", "sobra")} del pago del ${q.otro.dia}`, si(q.llego, "", "si no gastas más antes"), q.viene, true)}
    ${deLista("fijos", p.gastos.filter((x) => !x.dia), (x) => x.valor, (x) => x.nombre, (x) => cuando(x.diaMes) || "sin día")}
    ${redondear(r.tarjeta) > 0 && fila("tarjeta", "Tarjeta", r.atrasado > 0 ? `con ${pesos(r.atrasado)} de atraso` : q.conTarjeta && `se paga el ${diaYMes(p.ciclo.pago)}`, r.tarjeta)}
    ${deLista("deudas", p.deudas, (x) => x.enEste, (x) => x.nombre, (x) => (x.pagado ? "pagado" : cuando(x.dia)))}
    ${deLista("ahorros", p.aportes, (x) => x.enEste, (x) => x.objetivo, (x) => (x.aportado ? "aportado" : cuando(x.dia)))}
    ${diario > 0 && fila("dia", "Día a día", p.gastosExtra.length === 1 ? "1 gasto anotado" : `${p.gastosExtra.length} gastos anotados`, diario)}</ul>
    ${q.viene < -0.5 && h`<p class="linea-mes"><span>Faltó en el pago del ${q.otro.dia}</span><strong class="negativo">− ${pesos(-q.viene)}</strong></p>`}
    ${q.sinDia > 0 && h`<p><small>${q.sinDia === 1 ? "Un gasto fijo no tiene" : `${q.sinDia} gastos fijos no tienen`} día y por eso ${si(q.sinDia === 1, "sale", "salen")} de este pago. <a href="#/ajustes/gastos">Ponerles el día</a></small></p>`}`;
}
/** La lista de la parte elegida: aquí se corrige, se marca y se elimina. */
const DETALLE = {
  dia: (p, { d, hoy, anio, m }) => diaADia(p, hoy, anio, m, d),
  ingresos: (p, { d, hoy, titulo, anio, m }) => h`${p.sobrante && filaSobrante(p.sobrante)}${p.quincena?.viene > 0 && h`<p class="linea-mes"><span>Te ${si(p.quincena.llego, "sobró", "sobra")} del pago del ${p.quincena.otro.dia}</span><strong>+ ${pesos(p.quincena.viene)}</strong></p>`}${tablaMes(p.ingresos, titulo)}
    ${dom.clave(...dom.sumarMeses(anio, m, -1)) === hoy.slice(0, 7) && h`<p><small>Lo que te quede libre en ${MESES[(m + 10) % 12]} se sumará${si(p.quincena?.i === 1, " al primer pago", " aquí")} cuando termine el mes.</small></p>`}
    ${p.ingresosExtra.length > 0 && h`<h3 class="dia">Solo este mes</h3><ul class="anotados">${[...p.ingresosExtra].sort(masReciente).map((x) => filaAnotado(x, x.fecha ? nombreDia(x.fecha, hoy) : x.nombre && bd.CATEGORIAS_DIA.ingreso[x.cat]))}</ul>`}
    ${p.fechas.map((f, i) => (!p.quincena || p.quincena.pago === i) && h`<label class="salario">${p.fechas.length === 2 ? `Pago del ${d.conf.pagos[i]?.dia ?? i + 1} recibido` : "Salario recibido"} el <input type="date" id="fecha-salario-${i}" value="${f}" data-cambio="fecha-salario" data-n="${i}"></label>`)}
    <p class="agregar"><a href="#/ajustes/ingresos">Me aumentaron o cambié de trabajo</a></p>`,
  fijos: (p, { titulo }) => h`${tablaMes(p.gastos, titulo)}${p.gastos.some((x) => x.dia) && h`<p><small>Los de la tarjeta no se suman aquí: se descuentan cuando pagas la tarjeta.</small></p>`}<p class="agregar"><a href="#/ajustes/gastos">Cambiar los que se repiten cada mes</a></p>`,
  tarjeta: (p, { d }) => h`${p.atrasadas.length > 0 && h`<h3 class="dia">Atrasado</h3><p><small>Sigue sin pagar y por eso se descuenta de este mes. Márcalo si ya lo pagaste.</small></p>
      <table><tbody>${p.atrasadas.map(filaCuota)}</tbody><tfoot><tr><th>Total atrasado</th><th class="dinero">${pesos(p.resumen.atrasado)}</th></tr></tfoot></table>${p.cuotas.length > 0 && h`<h3 class="dia">Este mes</h3>`}`}
    ${p.cuotas.length ? h`<p><small>Se paga el <strong>${fecha(p.ciclo.pago)}</strong>${quincena(d.conf)}. Entran las compras hasta el corte del ${fecha(p.ciclo.hasta)}.</small></p>
      <table><tbody>${p.cuotas.map(filaCuota)}</tbody>
      <tfoot><tr><td>Cuota de manejo</td><td class="dinero">${pesos(p.tarjeta.manejo)}</td></tr><tr><th>Total a pagar</th><th class="dinero">${pesos(p.tarjeta.aPagar)}</th></tr>
      <tr><td>Pagado</td><td class="dinero">${pesos(p.tarjeta.pagado)}</td></tr><tr><th>Pendiente</th><th class="dinero">${pesos(p.tarjeta.pendiente)}</th></tr></tfoot></table>`
    : !p.atrasadas.length && h`<p class="sin-datos">No hay cuotas ${si(p.quincena, "en este pago", "este mes")}.</p>`}`,
  deudas: (p) => h`<table><tbody>${p.deudas.map(filaDeuda)}</tbody></table><p class="agregar"><a href="#/deudas">Ver mis deudas</a></p>`,
  ahorros: (p) => p.aportes.length ? h`<table><tbody>${p.aportes.map(filaAporte)}</tbody></table>` : h`<p class="sin-datos">No hay ahorros programados ${si(p.quincena, "en este pago", "este mes")}.</p>`,
  libre: (p, { d, hoy, anio, m, partes, conTarjeta, actual }) => {
    const cupo = conTarjeta && h`<p class="cupo-mes ${p.cupo.alerta}">${si(p.proyectado, "Podrás gastar con la tarjeta", "Puedes gastar con la tarjeta")} <strong>${pesos(p.cupo.disponible)}</strong> <small>${si(p.proyectado, "al empezar el mes, si no compras más", `hoy, de un cupo de ${pesos(p.cupo.total).replace(" ", "\u00a0")}`)}</small></p>`;
    if (p.quincena) return h`${saleDelPago(p)}${p.quincena.actual && cupo}`;
    const sigue = dom.sumarMeses(anio, m, 1), paso = d.meses[dom.clave(...sigue)] && bd.sobrante(d, ...sigue, hoy);
    const r = p.resumen, fila = (id, nombre, detalle, valor, clase = "") => h`<li><button type="button" class="anotado${clase}" data-clic="parte-mes" data-parte="${id}"><span>${nombre}<small>${detalle}</small></span><strong>${valor}</strong></button></li>`;
    // en el mes actual, lo que falta por marcar ya se ve en los botones del círculo
    return h`${actual ? loQueSigue(d, hoy) : h`<ul class="anotados">${partes.filter((x) => x.falta > 0).map((x) => fila(x.id, x.nombre, `${x.falta} por marcar`, pesos(x.valor), " por-marcar"))}
      ${p.existe && fila("ingresos", p.sobrante?.valor ? "Tuviste este mes" : "Entró este mes", "Toca para ver tus ingresos", pesos(r.ingresos))}</ul>`}
      <p class="linea-mes"><span>Ya tiene destino</span><strong>− ${pesos(r.ingresos - r.libre)}</strong></p>
      ${paso && paso.valor > 0 && h`<p class="linea-mes"><span>Pasó a ${nombreMes(...sigue)}</span><strong>${pesos(paso.valor)}</strong></p>`}
      ${cupo}`;
  },
};

// --- Tarjeta -----------------------------------------------------------------
const mesCorto = (f) => { const [a, m] = dom.partes(f); return `${MESES[m - 1].slice(0, 3)} ${a}`; };
/** Una casilla por cuota; llenas las pagadas. */
const barraCuotas = (c) => h`<span class="barra-cuotas${si(c.cuotas > 12, " muchas")}" aria-hidden="true">${Array.from({ length: c.cuotas }, (_, i) => h`<i class="${si(i < dom.completas(c), "hecha")}"></i>`)}</span>`;
const sinInteresDe = (c, p) => c.cuotas > 1 && !dom.tasaCompra(c, p);

/** Un gasto fijo que se cobra a la tarjeta no es una compra guardada: se cambia en Ajustes. */
const enlaceCompra = (id) => (String(id).startsWith("fijo-") ? "#/ajustes/gastos" : `#/tarjeta/${id}`);
/** Las cuotas de una compra en un círculo: un pedazo por cuota o, si son muchas, un solo arco. */
function aroCuotas(c, pagadas) {
  const largo = 2 * Math.PI * 25, uno = largo / c.cuotas;
  const arcos = c.cuotas <= 12 ? Array.from({ length: c.cuotas }, (_, i) => h`<circle class="${si(i < pagadas, "hecha")}" cx="30" cy="30" r="25" stroke-dasharray="${(uno - 2.5).toFixed(2)} ${largo.toFixed(2)}" stroke-dashoffset="${(-i * uno).toFixed(2)}"/>`)
    : h`<circle cx="30" cy="30" r="25"/><circle class="hecha" cx="30" cy="30" r="25" stroke-dasharray="${(pagadas * uno).toFixed(2)} ${largo.toFixed(2)}"/>`;
  return h`<span class="aro"><svg viewBox="0 0 60 60" aria-hidden="true">${arcos}</svg><span>${pagadas}/${c.cuotas}</span></span>`;
}
const enumerar = (x) => (x.length > 1 ? `${x.slice(0, -1).join(", ")} y ${x.at(-1)}` : x[0]);

/** `paso` es cuántos pagos se adelantó la persona con el control (0 = hoy) y `elegida`, la compra que está viendo. */
export function tarjeta(d, hoy, { paso = 0, elegida = null } = {}) {
  const p = d.conf, compras = bd.cargadas(d, hoy), n = bd.vencidas(d, hoy), pasos = dom.pasosTarjeta(compras, p, hoy), i = Math.min(paso, pasos.length - 1);
  const { mes, terminan, pagadas, cupo } = pasos[i], { fecha: cobro } = dom.proximoCobro(compras, p, hoy), primero = pasos[1]?.mes, aPagar = primero?.fecha === cobro ? primero.total : 0;
  const { hasta } = dom.cicloDePago(...dom.partes(cobro).slice(0, 2), p);
  // Pago total: lo que falta de capital, sin los intereses de las cuotas que aún no llegan
  const capital = Math.round(compras.reduce((s, c) => s + dom.saldoCapital(c, p), 0)), deudaTotal = Math.round(dom.deudaTotal(compras, p)), ahorro = deudaTotal - capital;
  const recientes = [...compras].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id), pendiente = (c) => dom.pendientes(c) > 0;
  const aCuotas = recientes.filter((c) => c.cuotas > 1 && pendiente(c)), vista = aCuotas.find((c) => c.id === elegida) ?? aCuotas[0];
  const sumar = (cs) => pesos(cs.reduce((s, c) => s + c.valor, 0)), cuantas = (cs) => (cs.length === 1 ? "1 compra" : `${cs.length} compras`);
  const compra = (c) => h`<li><a href="${enlaceCompra(c.id)}"><span class="nombre-compra"><strong>${c.nombre}</strong>${sinInteresDe(c, p) && h`<span class="etiqueta">sin interés</span>`}</span><strong>${pesos(dom.cuotaMensual(c, p))}</strong>
    <span class="avance">${barraCuotas(c)}<small>${pendiente(c) ? `${dom.completas(c)} de ${c.cuotas} · termina ${mesCorto(dom.fechaCuota(c, c.cuotas, p))}` : "★ Pagada"}</small></span></a></li>`;
  const una = recientes.filter((c) => c.cuotas === 1 && !c.fijo && pendiente(c)), fijos = recientes.filter((c) => c.fijo && pendiente(c)), listas = recientes.filter((c) => !c.fijo && !pendiente(c));
  const grupos = [["una", "De una cuota", "destello", una, sumar(una)], ["fijos", "Gastos fijos", "mariquita", fijos, sumar(fijos)], ["pagadas", "Pagadas", "estrella", listas, ""]];
  const faltan = vista && vista.cuotas - pagadas[vista.id];
  return h`<header class="titulo"><h1>Tarjeta de crédito</h1><a role="button" class="outline" href="#/tarjeta/nueva">+ Nueva</a></header>${AVISO}
${n > 0 && h`<div class="nota"><p>${n === 1 ? "Tienes 1 cuota vencida sin marcar como pagada." : `Tienes ${n} cuotas vencidas sin marcar como pagadas.`}</p><button class="outline" data-clic="vencidas" data-confirmar="¿Registrar como pagadas ${n} cuota(s) vencida(s)?">Marcar como pagadas</button></div>`}
<div class="columnas de-tarjeta"><div>
<section class="plastico ${cupo.alerta}"><i class="usado" style="width:${Math.max(0, Math.min(100, cupo.porcentaje * 100)).toFixed(2)}%" aria-hidden="true"></i><img src="img/tarjeta.svg" alt="">
  ${cupo.alerta && h`<span class="alerta-cupo">${mes ? `Seguirías con más del ${si(cupo.alerta === "alta", "90", "70")} % del cupo usado` : si(cupo.alerta === "alta", "Cuidado: pasaste del 90 % del cupo", "Ojo: pasaste del 70 % del cupo")}</span>`}
  <small>${mes ? "Podrás gastar" : "Puedes gastar"}</small><p><strong>${pesos(cupo.disponible)}</strong></p>
  <small>${cupo.utilizado >= 1 ? `Usado ${pesos(cupo.utilizado)} de ${pesos(cupo.total)} (${porcentaje(cupo.porcentaje)})` : `No debes nada. Tu cupo es de ${pesos(cupo.total)}`}</small></section>
<article class="con-control">
  ${pasos.length > 1 ? h`<label><span>${mes ? `El ${fecha(mes.fecha)} pagas` : aPagar ? `El ${fecha(cobro)} pagas` : `Nada que pagar el ${fecha(cobro)}`}</span>${(mes || aPagar > 0) && h`<strong>${pesos(mes ? mes.total : aPagar)}</strong>`}
    <input type="range" id="paso-tarjeta" min="0" max="${pasos.length - 1}" value="${i}" data-mover="tarjeta" aria-valuetext="${mes ? `Después del pago del ${fecha(mes.fecha)}` : "Hoy"}"></label>
  <p class="orillas" aria-hidden="true"><small>Hoy</small><small>${mesCorto(pasos.at(-1).mes.fecha)}</small></p>
  <p class="que-pasa" aria-live="polite"><small>${!mes ? "Mueve el control para ver cómo se vacía." : terminan.length ? `★ Terminas de pagar ${enumerar(terminan)}` : "Así queda después de ese pago, si no compras nada más."}</small></p>
  ${mes && h`<details class="mas-datos" id="que-incluye"><summary>Qué incluye ese pago</summary><table><tbody>${mes.cuotas.map((c) => h`<tr><td><a href="${enlaceCompra(c.id)}">${c.nombre}</a><small>${c.n === c.de ? (c.de === 1 ? "cuota única" : `última cuota, la ${c.n} de ${c.de}`) : `cuota ${c.n} de ${c.de}`}</small></td><td class="dinero">${pesos(c.valor)}</td></tr>`)}
    ${mes.manejo > 0 && h`<tr><td>Cuota de manejo</td><td class="dinero">${pesos(mes.manejo)}</td></tr>`}</tbody></table></details>`}` : h`<p>No tienes nada que pagar el ${fecha(cobro)}.</p>`}
  <p class="corte"><small>${hoy <= hasta ? `Lo que compres hasta el corte del ${fecha(hasta)} se suma al pago del ${fecha(cobro)}${quincena(p) || ""}.` : `El corte fue el ${fecha(hasta)}: lo que compres hoy lo pagas el ${fecha(dom.fechaCuota({ fecha: hoy }, 1, p))}.`}</small></p></article>
</div><div>
${vista && h`<article class="a-cuotas"><h2>A cuotas</h2><div class="aros">${aCuotas.map((c) => h`<button type="button" class="aro-${[...aCuotas].sort((a, b) => a.id - b.id).indexOf(c) % 5}" data-clic="ver-compra" data-id="${c.id}" aria-pressed="${String(c === vista)}" aria-label="${c.nombre}: ${pagadas[c.id]} de ${c.cuotas} cuotas pagadas">${aroCuotas(c, pagadas[c.id])}<span>${c.nombre}</span></button>`)}</div>
  <a class="compra-vista" href="${enlaceCompra(vista.id)}"><span><strong>${vista.nombre}</strong><small>${faltan > 0 ? `${faltan === 1 ? "falta 1 cuota" : `faltan ${faltan} cuotas`}, termina ${mesCorto(dom.fechaCuota(vista, vista.cuotas, p))}` : "★ Pagada"}${sinInteresDe(vista, p) && ", sin interés"}</small></span><span><strong>${pesos(dom.cuotaMensual(vista, p))}</strong><small>al mes ›</small></span></a></article>`}
${!recientes.length && h`<p class="sin-datos">Aún no tienes compras con la tarjeta.</p>`}
${grupos.map(([k, nombre, icono, cs, total]) => cs.length > 0 && h`<details class="desplegable grupo-compras" id="g-${k}"><summary>${emblema(icono)}<h2>${nombre}</h2><small>${cuantas(cs)}</small>${total && h`<strong>${total}</strong>`}</summary><ul class="lista compras">${cs.map(compra)}</ul></details>`)}
${capital > 0 && h`<details class="desplegable" id="pago-total">${cabeza("flecha", "Pagar todo hoy", ahorro >= 1 ? `te ahorras ${pesos(ahorro)}` : "para dejarla en $ 0", capital)}<p>${ahorro >= 1 ? h`Si sigues en cuotas pagarás ${pesos(deudaTotal)}. Pagando todo hoy te ahorras <strong>${pesos(ahorro)}</strong> en intereses.` : "Tus compras pendientes no tienen intereses: pagarlas antes no te ahorra nada."}</p>
  <p><small>Es un cálculo aproximado; el valor exacto sale en el extracto o en la app del banco.</small></p></details>`}</div></div>`;
}

export function detalleCompra(d, hoy, c) {
  const p = d.conf, tasa = dom.tasaCompra(c, p), pagos = new Map(c.pagos.map((x) => [x.n, x])), cuota = dom.cuotaMensual(c, p);
  const deuda = dom.deuda(c, p), pagada = !dom.pendientes(c), ultimo = fecha(dom.fechaCuota(c, c.cuotas, p));
  const proxima = Array.from({ length: c.cuotas }, (_, i) => i + 1).find((n) => !pagos.has(n) && dom.fechaCuota(c, n, p) >= hoy);
  const mas = [["Valor de la compra", pesos(c.valor)], ["Fecha de compra", fecha(c.fecha)], ["Primer pago", fecha(dom.fechaCuota(c, 1, p))], ["Último pago", ultimo],
    ["Total que pagarás", pesos(cuota * c.cuotas)], ["Para pagarla toda hoy", pesos(dom.saldoCapital(c, p))]];
  const fila = (_, i) => {
    const n = i + 1, f = dom.fechaCuota(c, n, p), pago = pagos.get(n), vencida = (!pago || pago.falta) && f < hoy, lista = pago && !pago.falta;
    return h`<tr class="${si(lista, "hecho", si(vencida, "vencida", si(n === proxima, "proxima")))}"><td><label><input type="checkbox" id="cuota-${n}" autocomplete="off"${marcado(lista)} data-cambio="cuota" data-id="${c.id}" data-n="${n}" data-desmarcar="¿Quitar el pago de la cuota ${n}?"><span class="nombre">Cuota ${n}</span></label><small>${fecha(f)}${si(vencida, " · vencida", si(n === proxima, " · próxima"))}</small>${pago?.falta > 0 && h`<small class="tarde">faltan ${pesos(pago.falta)} <button type="button" class="como-enlace" data-clic="perdonar-falta" data-id="${c.id}" data-n="${n}" aria-label="No debo lo que falta de la cuota ${n}: el banco cobró menos">el banco cobró menos</button></small>`}</td>
      <td class="dinero">${pago ? h`<input class="pesos" id="valor-${n}" inputmode="numeric" autocomplete="off" aria-label="Valor pagado de la cuota ${n}" value="${miles(pago.valor)}" data-cambio="valor-pagado" data-id="${c.id}" data-n="${n}">` : pesos(cuota)}</td></tr>`;
  };
  return h`<p><a href="#/tarjeta">← Todas las compras</a></p><header class="titulo"><h1>${c.nombre}</h1><div class="acciones"><a role="button" class="outline" href="#/tarjeta/${c.id}/editar">Editar</a></div></header>${AVISO}
<section class="balance-mes compra"><small>${pagada ? "Esta compra ya está" : "Te falta pagar"}</small>
  <p class="cifra ${si(pagada, "libre positivo")}"><strong>${pagada ? "Pagada" : pesos(deuda)}</strong></p>
  <p class="de">${pagada ? `La última cuota fue el ${ultimo}` : `Termina el ${ultimo}`}</p>
  <div class="avance">${barraCuotas(c)}<small>${dom.completas(c)} de ${c.cuotas} cuotas pagadas</small></div>
  <div class="partes"><div class="parte"><small>Cuota mensual</small><strong>${pesos(cuota)}</strong></div><div class="parte"><small>Interés</small><strong>${tasa ? `${porcentaje(tasa, 2)} al mes` : "Sin interés"}</strong></div>
  <div class="parte"><small>Intereses en total</small><strong>${pesos(dom.costoIntereses(c, p))}</strong></div></div>
  <details class="mas-datos"><summary>Más datos</summary><dl class="datos">${mas.map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl>${c.notas && h`<p><small>${c.notas}</small></p>`}</details></section>
<article><h2>Plan de cuotas</h2><table><tbody>${Array.from({ length: c.cuotas }, fila)}</tbody></table></article>
<article id="borrar"><details><summary>Borrar esta compra</summary><p>Se borran la compra y todos sus pagos. No se puede deshacer.</p>
  <button class="outline peligro" data-clic="borrar-compra" data-id="${c.id}" data-confirmar="¿Borrar «${c.nombre}» y todos sus pagos? No se puede deshacer.">Borrar compra</button></details></article>`;
}

const CUOTAS_RAPIDAS = [1, 3, 6, 12, 24, 36];
export function formCompra(d, hoy, c) {
  const manual = c && c.sinInteres !== dom.sugerirSinInteres(c.nombre, c.cuotas), cuotas = c?.cuotas ?? 1;
  return h`<p><a href="${c ? `#/tarjeta/${c.id}` : "#/tarjeta"}">← Volver</a></p><header class="titulo"><h1>${si(c, "Editar compra", "Nueva compra")}</h1></header>
<article class="form-compra"><form id="form-compra" data-enviar="compra" data-id="${c?.id ?? ""}" data-manual="${si(manual, "1")}" autocomplete="off">
  <label>Nombre <input name="nombre" value="${c?.nombre ?? ""}" maxlength="100" required></label>
  ${campoPesos("valor", "Valor total", c ? miles(c.valor) : "", OBLIGATORIO)}
  <fieldset class="cuotas"><legend>Cuotas</legend>${rapidos("cuotas", CUOTAS_RAPIDAS.filter((n) => n <= dom.MAX_CUOTAS), cuotas)}
    <input type="number" inputmode="numeric" name="cuotas" value="${cuotas}" min="1" max="${dom.MAX_CUOTAS}" required aria-label="Número de cuotas"></fieldset>
  <div id="simulacion" aria-live="polite">${simulacion(d, c)}</div>
  <label>Fecha de compra <input type="date" name="fecha" value="${c?.fecha ?? hoy}" required></label>
  <label><input type="checkbox" name="sinInteres"${marcado(c ? c.sinInteres : true)}> Sin interés</label>
  ${c && h`<label>Interés al mes (%) <input name="tasa" value="${tasaTexto(c.tasa)}" inputmode="decimal" autocomplete="off" required><small>El que tenía la tarjeta cuando compraste. Solo cuenta si tiene interés y más de una cuota.</small></label>`}
  <details class="nota-compra"${si(c?.notas, h` open`)}><summary>+ Agregar nota</summary><label>Nota <textarea name="notas" rows="2" maxlength="500">${c?.notas ?? ""}</textarea></label></details>
  ${AVISO}<button>Guardar</button></form></article>`;
}
/** El cálculo en vivo, en una línea bajo las cuotas. */
export function simulacion(d, c) {
  if (!c) return h`<p class="simulacion vacia">Escribe el valor para ver la cuota.</p>`;
  const p = d.conf, cuota = dom.cuotaMensual(c, p), intereses = dom.costoIntereses(c, p);
  return h`<p class="simulacion"><strong>${c.cuotas === 1 ? "1 cuota" : `${c.cuotas} cuotas`} de ${pesos(cuota)}</strong>
  <small>primer pago ${fecha(dom.fechaCuota(c, 1, p))} · ${intereses ? `intereses ${pesos(intereses)}` : "sin intereses"}</small></p>`;
}

// --- Ahorros -----------------------------------------------------------------
const plazoVencido = (a, hoy) => dom.finAhorro(a) !== null && dom.finAhorro(a) < hoy && dom.faltaAhorrar(a) > 0;
const redondo = (x) => Math.round(x);
/** Botones que ponen un número en un campo (cuotas, meses) y recalculan la vista en vivo. */
const rapidos = (campo, valores, actual) => h`<div class="rapidas">${valores.map((n) => h`<button type="button" class="outline secondary" data-clic="rapido" data-campo="${campo}" data-n="${n}" aria-pressed="${String(String(n) === String(actual ?? ""))}">${n}</button>`)}</div>`;

/** Lo mismo de un ahorro y de una deuda, para dibujarlos juntos en Planes. `clave` es "a" o "d" y su número. */
function planDe(x, deuda, hoy) {
  const [an, me] = dom.partes(hoy), ruta = `#/${deuda ? "deudas" : "ahorros"}/${x.id}`, base = { id: x.id, deuda, ruta, clave: `${deuda ? "d" : "a"}${x.id}`, tasa: 0 };
  if (deuda) {
    const falta = dom.faltaDeuda(x, hoy), saldo = dom.saldoDeuda(x, hoy);
    return { ...base, nombre: x.nombre, tasa: x.tasa, falta, saldo, puesto: dom.pagadoDeuda(x), total: dom.pagadoDeuda(x) + falta, lleno: avanceDeuda(x, hoy), listo: dom.saldada(x, hoy),
      vencido: plazoDeudaVencido(x, hoy), prox: dom.proximoPago(x, hoy), esteMes: dom.deudaEnMes(x, an, me, hoy)?.pagado ?? 0, normal: x.valor / x.meses };
  }
  const falta = dom.faltaAhorrar(x), idea = dom.esIdea(x);
  return { ...base, nombre: x.objetivo, idea, falta, saldo: falta, puesto: dom.ahorrado(x), total: x.valor, lleno: dom.avance(x), listo: dom.avance(x) >= 1,
    vencido: plazoVencido(x, hoy), prox: idea ? null : dom.proximoAporte(x, hoy), esteMes: dom.planDelMes(x, an, me, hoy)?.aportado ?? 0, normal: x.valor / x.meses };
}
/** Se llena con lo que se lleva ahorrado o pagado: vacío al empezar, lleno al cumplir. */
function frasco(x) {
  return h`<svg viewBox="0 0 74 90" aria-hidden="true"><clipPath id="fr-${x.clave}"><rect x="9" y="19" width="56" height="66" rx="15"/></clipPath>
    <rect class="tapa" x="17" y="7" width="40" height="9" rx="4"/><rect class="vidrio" x="9" y="19" width="56" height="66" rx="15"/>
    <g clip-path="url(#fr-${x.clave})"><rect class="nivel" x="9" y="19" width="56" height="66" style="transform:scaleY(${x.lleno.toFixed(4)})"/></g>
    <path class="brillo" d="M18 33v24"/><text x="37" y="57" text-anchor="middle">${x.idea && !x.puesto ? "idea" : porcentaje(x.lleno)}</text></svg>`;
}
/** El control para probar otro valor al mes y el botón que lo registra. No cambia el plan. */
function probarPlan(x, hoy, paso) {
  const [an, me] = dom.partes(hoy), desde = x.prox ? [x.prox.anio, x.prox.mes] : dom.sumarMeses(an, me, x.esteMes ? 1 : 0);
  const planeado = x.prox?.planeado ?? Math.min(x.saldo, x.normal), toca = redondo(planeado), valores = dom.valoresAlMes(planeado, x.saldo * (1 + x.tasa));
  const i = Math.min(paso ?? valores.indexOf(toca), valores.length - 1), valor = valores[i], igual = valor === toca;
  const plan = dom.terminarCon(x.saldo, x.tasa, planeado, ...desde), r = igual ? plan : dom.terminarCon(x.saldo, x.tasa, valor, ...desde);
  const meses = r && plan ? r.meses - plan.meses : 0, ahorra = r && plan ? redondo(plan.total - r.total) : 0;
  const cambio = !r ? "Con eso no alcanza ni para los intereses." : igual ? "Mueve el control para probar otro valor al mes." : [meses ? `${Math.abs(meses) === 1 ? "1 mes" : `${Math.abs(meses)} meses`} ${meses < 0 ? "antes" : "después"}` : "Terminas el mismo mes",
    x.tasa > 0 && ahorra !== 0 && `${pesos(Math.abs(ahorra))} ${ahorra > 0 ? "menos" : "más"} en intereses`].filter(Boolean).join(" y ") + ". Es solo para probar: tu plan no cambia.";
  return h`${valores.length > 1 && h`<label><span><small>Poniendo al mes</small><strong>${pesos(valor)}</strong></span><span><small>terminas en</small><strong>${r ? mesCorto(dom.clave(r.anio, r.mes)) : "—"}</strong></span>
    <input type="range" id="paso-plan" min="0" max="${valores.length - 1}" value="${i}" data-mover="plan" aria-valuetext="${pesos(valor)} al mes${r ? `, terminas en ${nombreMes(r.anio, r.mes)}` : ""}"></label>
  <p class="que-pasa" aria-live="polite"><small>${cambio}</small></p>`}
  <button type="button" class="${si(x.esteMes, "outline")}" data-clic="abonar" data-plan="${x.clave}" data-valor="${valor}">${x.deuda ? "Pagar" : "Aportar"} ${pesos(valor)}${x.esteMes ? " más" : ""}</button>`;
}

/** Ahorros y deudas en un mismo estante. `elegido` es la clave del plan que se ve y `paso`, la posición del control (null = lo que toca). */
export function planes(d, hoy, { elegido = null, paso = null, deudas = false } = {}) {
  const [an, me] = dom.partes(hoy), todos = [...d.ahorros.map((a) => planDe(a, false, hoy)), ...d.deudas.map((x) => planDe(x, true, hoy))];
  const estante = [...todos.filter((x) => !x.listo && !x.idea), ...todos.filter((x) => !x.listo && x.idea)], listos = todos.filter((x) => x.listo);
  const visto = estante.find((y) => y.clave === elegido) || (deudas && estante.find((y) => y.deuda)) || estante[0];
  const ahorros = todos.filter((y) => !y.deuda && !y.idea), debes = todos.filter((y) => y.deuda && !y.listo);
  const toca = dom.ahorrosDelMes(d.ahorros, an, me, hoy) + dom.deudasDelMes(d.deudas, an, me, hoy), puesto = todos.reduce((s, y) => s + y.esteMes, 0);
  const clase = (y) => si(y.deuda, "Deuda", si(y.idea, "Idea", "Ahorro"));
  const queToca = (y) => {
    if (y.idea) return "Sin fecha: no afecta ningún mes.";
    if (y.vencido && y.deuda) return `El plazo terminó: lo que falta se descuenta completo de ${MESES[me - 1]}. Puedes darle más meses en Editar.`;
    if (y.vencido) return "El plazo terminó. Puedes darle más meses en Editar.";
    const ya = y.esteMes ? `★ En ${MESES[me - 1]} ya ${y.deuda ? "pagaste" : "aportaste"} ${pesos(y.esteMes)}. ` : "";
    return y.prox ? `${ya}En ${MESES[y.prox.mes - 1]} toca ${pesos(y.prox.planeado)}.` : ya;
  };
  return h`<header class="titulo"><h1>Planes</h1><div class="acciones"><a role="button" class="outline" href="#/ahorros/nuevo">+ Ahorro</a><a role="button" class="outline" href="#/deudas/nueva">+ Deuda</a></div></header>${AVISO}
${(ahorros.length > 0 || debes.length > 0) && h`<section class="franja">${ahorros.length > 0 && h`<div><small>Llevas ahorrado</small><strong>${pesos(ahorros.reduce((s, y) => s + y.puesto, 0))}</strong></div>`}
  ${debes.length > 0 && h`<div><small>Te falta pagar</small><strong>${pesos(debes.reduce((s, y) => s + y.falta, 0))}</strong></div>`}
  <div><small>En ${MESES[me - 1]} toca</small><strong>${pesos(toca)}</strong>${puesto > 0 && h`<small>ya pusiste ${pesos(puesto)}</small>`}</div></section>`}
${visto ? h`<div class="columnas de-planes"><section class="estante" aria-label="Tus planes">${estante.map((y) => h`<button type="button" class="frasco${si(y.deuda, " deuda")}${si(y.idea, " idea")}" data-clic="ver-plan" data-plan="${y.clave}" aria-pressed="${String(y === visto)}" aria-label="${y.nombre}, ${clase(y).toLowerCase()}${si(!y.idea, `: ${y.deuda ? "llevas pagado el" : "llevas el"} ${porcentaje(y.lleno)}`)}">${frasco(y)}<span><strong>${y.nombre}</strong><small class="${si(y.vencido, "tarde")}">${y.vencido ? "Se pasó" : clase(y)}</small></span></button>`)}</section>
<article class="con-control plan-visto"><header><h2>${visto.nombre}</h2><a href="${visto.ruta}">Ver y editar ›</a></header>
  <p class="falta"><small>${visto.idea ? "Cuesta" : visto.deuda ? "Te falta pagar" : "Te falta ahorrar"}</small><strong>${pesos(visto.falta)}</strong></p>
  <p><small>${`${!visto.idea || visto.puesto ? `${visto.deuda ? "Has pagado" : "Llevas"} ${pesos(visto.puesto)} de ${pesos(visto.total)}${si(visto.tasa, ", con los intereses que faltan")}. ` : ""}${queToca(visto)}`.replaceAll("$ ", "$\u00a0")}</small></p>
  ${visto.idea ? h`<a role="button" class="outline" href="${visto.ruta}/editar">Ponerle fecha</a>` : probarPlan(visto, hoy, paso)}</article></div>`
  : h`<p class="sin-datos">${listos.length ? "No tienes planes pendientes." : "Aún no tienes planes."} Agrega algo para lo que quieras ahorrar o una deuda que pagues por meses, y su cuota se descuenta sola de cada mes.</p>`}
${listos.length > 0 && h`<details class="desplegable" id="planes-listos">${cabeza("estrella", "Cumplidos", listos.length === 1 ? "1 plan" : `${listos.length} planes`)}<ul class="lista ahorros">${listos.map((y) => h`<li><a href="${y.ruta}" class="cumplida"><strong>${y.nombre}</strong><span class="pct">${pesos(y.puesto)}</span><small>★ ${y.deuda ? "Deuda pagada" : "Meta cumplida"}</small></a></li>`)}</ul></details>`}`;
}

export function detalleAhorro(d, hoy, a) {
  const prox = dom.proximoAporte(a, hoy), plan = dom.planAhorro(a, hoy), falta = dom.faltaAhorrar(a), x = dom.avance(a), fin = dom.finAhorro(a);
  const mesHoy = hoy.slice(0, 7), cumplida = x >= 1;
  const aportes = [...a.aportes].sort((p, q) => q.fecha.localeCompare(p.fecha) || q.id - p.id);
  const filaPlan = (m) => {
    const k = `${m.anio}-${String(m.mes).padStart(2, "0")}`, actual = k === mesHoy;
    return h`<tr class="${si(m.aportado, "hecho", si(actual, "proxima"))}"><td>${nombreMes(m.anio, m.mes)}${actual && h`<small> · este mes</small>`}</td><td class="dinero">${pesos(m.planeado)}</td>
      <td class="dinero">${m.aportado ? h`<span class="positivo">★ ${pesos(m.aportado)}</span>` : m.cerrado ? pesos(0) : "—"}</td></tr>`;
  };
  const fila = (p) => h`<li id="fap-${p.id}"><span>${fecha(p.fecha)}</span><input class="pesos" id="ap-${p.id}" inputmode="numeric" autocomplete="off" value="${miles(p.valor)}" aria-label="Valor del aporte del ${fecha(p.fecha)}" data-cambio="cambiar-aporte" data-id="${a.id}" data-n="${p.id}">
    <button type="button" class="outline secondary quitar" data-clic="quitar-aporte" data-id="${a.id}" data-n="${p.id}" data-confirmar="¿Quitar el aporte de ${pesos(p.valor)} del ${fecha(p.fecha)}?" aria-label="Quitar el aporte del ${fecha(p.fecha)}">✕</button></li>`;
  return h`<p><a href="#/ahorros">← Todos mis planes</a></p><header class="titulo"><h1>${a.objetivo}</h1><div class="acciones"><a role="button" class="outline" href="#/ahorros/${a.id}/editar">Editar</a></div></header>${AVISO}
<section class="balance-mes compra"><small>${cumplida ? "Meta" : "Te falta ahorrar"}</small>
  <p class="cifra ${si(cumplida, "libre positivo")}"><strong>${cumplida ? "Cumplida" : pesos(falta)}</strong></p>
  <p class="de">${pesos(dom.ahorrado(a))} de ${pesos(a.valor)} (${porcentaje(x)})${fin ? ` · termina el ${fecha(fin)}` : " · sin fecha: no afecta ningún mes"}</p>
  <progress class="${si(cumplida, "cumplida")}" value="${x}" max="1" aria-label="Avance de ${a.objetivo}"></progress>
  ${plazoVencido(a, hoy) && h`<p class="aviso">El plazo terminó y faltan ${pesos(falta)}. Edita el ahorro y dale más meses.</p>`}
  <form id="form-aporte" class="aporte-rapido" data-enviar="aportar" data-id="${a.id}" autocomplete="off">
    <div class="en-linea">${campoPesos("valor", "Valor del aporte", prox ? miles(redondo(prox.planeado)) : "", OBLIGATORIO)}<button>Aportar</button></div>
    <details class="otra-fecha"><summary>Otra fecha</summary><label>Fecha del aporte <input type="date" name="fecha" value="${hoy}" required></label></details></form></section>
${plan.length > 0 && h`<article><h2>Plan mes a mes</h2><table><thead><tr><th>Mes</th><th class="dinero">Toca</th><th class="dinero">Aportado</th></tr></thead><tbody>${plan.map(filaPlan)}</tbody></table>
  <p><small>Si un mes aportas menos o más, los siguientes se ajustan solos.</small></p></article>`}
<article><h2>Aportes hechos</h2>${aportes.length ? h`<ul class="aportes">${aportes.map(fila)}</ul>` : h`<p class="sin-datos">Todavía no hay aportes.</p>`}</article>
<article id="borrar"><details><summary>Eliminar este ahorro</summary><p>Se borran el ahorro y todos sus aportes. No se puede deshacer.</p>
  <button class="outline peligro" data-clic="borrar-ahorro" data-id="${a.id}" data-confirmar="¿Eliminar «${a.objetivo}» y todos sus aportes? No se puede deshacer.">Eliminar ahorro</button></details></article>`;
}

/** El cálculo en vivo del formulario de ahorro. */
export function simulacionAhorro(valor, inicio, meses) {
  if (!(valor > 0) || !inicio || !(meses > 0)) return h`<p class="simulacion vacia">${valor > 0 ? "Pon la fecha del primer aporte y los meses para ver cuánto toca al mes. Sin ellos queda como idea." : "Escribe el valor para ver cuánto toca al mes."}</p>`;
  const fin = dom.finAhorro({ inicio, meses });
  const [a, m] = dom.partes(fin);
  return h`<p class="simulacion"><strong>${pesos(valor / meses)} al mes</strong><small>${meses === 1 ? "1 mes" : `${meses} meses`} · termina en ${nombreMes(a, m)}</small></p>`;
}

export function formAhorro(a) {
  return h`<p><a href="${a ? `#/ahorros/${a.id}` : "#/ahorros"}">← Volver</a></p><header class="titulo"><h1>${si(a, "Editar ahorro", "Nuevo ahorro")}</h1></header>
<article class="form-compra"><form id="form-ahorro" data-enviar="ahorro" data-id="${a?.id ?? ""}" autocomplete="off"><label>Objetivo <input name="objetivo" value="${a?.objetivo ?? ""}" maxlength="100" required placeholder="Un viaje, un curso…"></label>
  ${campoPesos("valor", "Valor objetivo", a ? miles(a.valor) : "", OBLIGATORIO)}
  <label>Fecha del primer aporte <input type="date" name="inicio" value="${a?.inicio ?? ""}"><small>Los siguientes caen el mismo día de cada mes.</small></label>
  <fieldset class="cuotas"><legend>Cantidad de meses</legend>${rapidos("meses", [3, 6, 12, 24], a?.meses)}
    <input type="number" inputmode="numeric" name="meses" value="${a?.meses ?? ""}" min="1" max="600" aria-label="Cantidad de meses"></fieldset>
  <div id="simulacion-ahorro" aria-live="polite">${simulacionAhorro(a?.valor, a?.inicio, a?.meses)}</div>
  ${AVISO}<button>Guardar</button></form></article>`;
}

// --- Deudas ------------------------------------------------------------------
const plazoDeudaVencido = (x, hoy) => dom.clave(...dom.finDeuda(x)) < hoy.slice(0, 7) && !dom.saldada(x, hoy);
const avanceDeuda = (x, hoy) => { const pagado = dom.pagadoDeuda(x), falta = dom.faltaDeuda(x, hoy); return falta ? pagado / (pagado + falta) : 1; };

export function detalleDeuda(d, hoy, x) {
  const plan = dom.planDeuda(x, hoy), prox = dom.proximoPago(x, hoy), lista = dom.saldada(x, hoy), falta = dom.faltaDeuda(x, hoy), pagado = dom.pagadoDeuda(x), saldo = dom.saldoDeuda(x, hoy);
  const pagos = [...x.pagos].sort((p, q) => q.fecha.localeCompare(p.fecha) || q.id - p.id), vencida = plazoDeudaVencido(x, hoy), a = avanceDeuda(x, hoy);
  const dia = dom.partes(x.inicio)[2];
  const filaPlan = (m) => {
    const actual = dom.clave(m.anio, m.mes) === hoy.slice(0, 7);
    return h`<tr class="${si(m.pagado, "hecho", si(actual, "proxima"))}"><td>${nombreMes(m.anio, m.mes)}${actual && h`<small> · este mes</small>`}</td><td class="dinero">${pesos(m.planeado)}</td>
      <td class="dinero">${m.pagado ? h`<span class="positivo">★ ${pesos(m.pagado)}</span>` : m.cerrado ? pesos(0) : "—"}</td></tr>`;
  };
  const fila = (p) => h`<li id="fpd-${p.id}"><span>${fecha(p.fecha)}</span><input class="pesos" id="pd-${p.id}" inputmode="numeric" autocomplete="off" value="${miles(p.valor)}" aria-label="Valor del pago del ${fecha(p.fecha)}" data-cambio="cambiar-pago-deuda" data-id="${x.id}" data-n="${p.id}">
    <button type="button" class="outline secondary quitar" data-clic="quitar-pago-deuda" data-id="${x.id}" data-n="${p.id}" data-confirmar="¿Quitar el pago de ${pesos(p.valor)} del ${fecha(p.fecha)}?" aria-label="Quitar el pago del ${fecha(p.fecha)}">✕</button></li>`;
  return h`<p><a href="#/ahorros">← Todos mis planes</a></p><header class="titulo"><h1>${x.nombre}</h1><div class="acciones"><a role="button" class="outline" href="#/deudas/${x.id}/editar">Editar</a></div></header>${AVISO}
<section class="balance-mes compra"><small>${lista ? "Esta deuda ya está" : "Te falta pagar"}</small>
  <p class="cifra ${si(lista, "libre positivo")}"><strong>${lista ? "Pagada" : pesos(falta)}</strong></p>
  <p class="de">Has pagado ${pesos(pagado)} (${porcentaje(a)}) · ${vencida ? "terminaba" : "termina"} en ${nombreMes(...dom.finDeuda(x))}</p>
  <progress class="${si(lista, "cumplida")}" value="${a}" max="1" aria-label="Avance de ${x.nombre}"></progress>
  <div class="partes"><div class="parte"><small>Te prestaron</small><strong>${pesos(x.valor)}</strong></div>
  ${x.tasa > 0 && h`<div class="parte"><small>Interés</small><strong>${porcentaje(x.tasa, 2)} al mes</strong></div>${!lista && h`<div class="parte"><small>Para saldarla hoy</small><strong>${pesos(saldo)}</strong></div>`}`}
  ${prox && h`<div class="parte"><small>Próximo pago, ${fecha(dom.conDia(prox.anio, prox.mes, dia))}</small><strong>${pesos(prox.planeado)}</strong></div>`}</div>
  ${vencida && h`<p class="aviso">El plazo terminó y faltan ${pesos(falta)}. Se descuentan completos de este mes; si los vas a pagar por partes, edita la deuda y dale más meses.</p>`}
  ${!lista && h`<form id="form-pago-deuda" class="aporte-rapido" data-enviar="pagar-deuda" data-id="${x.id}" autocomplete="off">
    <div class="en-linea">${campoPesos("valor", "Valor del pago", miles(redondo(prox?.planeado ?? saldo)), OBLIGATORIO)}<button>Pagar</button></div>
    <details class="otra-fecha"><summary>Otra fecha</summary><label>Fecha del pago <input type="date" name="fecha" value="${hoy}" required></label></details></form>`}</section>
<article><h2>Plan mes a mes</h2><table><thead><tr><th>Mes</th><th class="dinero">Toca</th><th class="dinero">Pagado</th></tr></thead><tbody>${plan.map(filaPlan)}</tbody></table>
  <p><small>Si un mes pagas menos o más, los siguientes se ajustan solos.</small></p></article>
<article><h2>Pagos hechos</h2>${pagos.length ? h`<ul class="aportes">${pagos.map(fila)}</ul>` : h`<p class="sin-datos">Todavía no hay pagos.</p>`}</article>
<article id="borrar"><details><summary>Eliminar esta deuda</summary><p>Se borran la deuda y todos sus pagos, también de los meses anteriores. No se puede deshacer.</p>
  <button class="outline peligro" data-clic="borrar-deuda" data-id="${x.id}" data-confirmar="¿Eliminar «${x.nombre}» y todos sus pagos? No se puede deshacer.">Eliminar deuda</button></details></article>`;
}

/** El cálculo en vivo del formulario de deuda. */
export function simulacionDeuda(x) {
  if (!x) return h`<p class="simulacion vacia">Escribe cuánto debes y en cuántos meses para ver la cuota.</p>`;
  const cuota = dom.planDeuda({ ...x, pagos: [] }, x.inicio)[0].planeado, intereses = cuota * x.meses - x.valor;
  return h`<p class="simulacion"><strong>${pesos(cuota)} al mes</strong><small>${x.meses === 1 ? "1 mes" : `${x.meses} meses`} · termina en ${nombreMes(...dom.finDeuda(x))}${x.tasa > 0 && ` · intereses ${pesos(intereses)}`}</small></p>`;
}
export function formDeuda(hoy, x) {
  const [a, m, dia] = dom.partes(hoy);
  return h`<p><a href="${x ? `#/deudas/${x.id}` : "#/ahorros"}">← Volver</a></p><header class="titulo"><h1>${si(x, "Editar deuda", "Nueva deuda")}</h1></header>
<article class="form-compra"><form id="form-deuda" data-enviar="deuda" data-id="${x?.id ?? ""}" autocomplete="off"><label>¿A quién o qué le debes? <input name="nombre" value="${x?.nombre ?? ""}" maxlength="100" required placeholder="Un familiar, el banco…"></label>
  ${campoPesos("valor", "¿Cuánto te prestaron?", x ? miles(x.valor) : "", OBLIGATORIO)}
  ${!x && h`<p><small>Si ya la venías pagando, escribe lo que debes hoy y los meses que te faltan.</small></p>`}
  <fieldset class="cuotas"><legend>¿En cuántos meses la pagas?</legend>${rapidos("meses", [3, 6, 12, 24], x?.meses)}
    <input type="number" inputmode="numeric" name="meses" value="${x?.meses ?? ""}" min="1" max="600" required aria-label="Cantidad de meses"></fieldset>
  <label>Fecha del primer pago <input type="date" name="inicio" value="${x?.inicio ?? dom.conDia(...dom.sumarMeses(a, m, 1), dia)}" required><small>Los siguientes caen el mismo día de cada mes.</small></label>
  <label>Interés al mes (%) <input name="tasa" value="${x?.tasa ? tasaTexto(x.tasa) : ""}" inputmode="decimal" placeholder="Vacío si no te cobran"></label>
  <div id="simulacion-deuda" aria-live="polite">${simulacionDeuda(x)}</div>
  ${AVISO}<button>Guardar</button></form></article>`;
}

// --- Proyección --------------------------------------------------------------
const PARADAS = { cambio: ["destello", (x) => `«${x.nombre}» pasa a ${pesos(x.valor)}`], tarjeta: ["flecha", (x, fin) => `Última cuota de la tarjeta${fin ? ` (se cobra el ${fecha(fin)})` : ""}`],
  deuda: ["estrella", (x) => `Terminas de pagar «${x.nombre}»`], ahorro: ["estrella-azul", (x) => `Completas «${x.nombre}»`] };
// Medidas del dibujo de las montañas, en las unidades de su viewBox
const ANCHO_MONTE = 320, CIMA = 48, FONDO = 186, ORILLA = 16, PASO_MONTE = (ANCHO_MONTE - 2 * ORILLA) / 11;
/** El mes (0 a 11) que está en esa parte del ancho del dibujo (0 a 1). */
export const mesEnMonte = (parte) => Math.max(0, Math.min(11, Math.round((parte * ANCHO_MONTE - ORILLA) / PASO_MONTE)));
/** El dinero libre de cada mes como montañas; bajo la línea no alcanza. La escala sale de los meses sin la compra,
 *  para que al probar bajen las montañas y no la escala. */
function montes(antes, meses, hitos, elegido, probando) {
  const libres = antes.map((x) => x.libre), alto = Math.max(1, ...libres), bajo = Math.min(-alto * 0.22, ...libres);
  const x = (i) => ORILLA + i * PASO_MONTE, y = (n) => Math.min(FONDO - 3, CIMA + (alto - n) / (alto - bajo) * (FONDO - 6 - CIMA)), n = (k) => k.toFixed(1), cero = n(y(0));
  const curva = (ms) => ms.reduce((s, m, i) => { const aqui = n(y(m.libre)), medio = n(x(i - 0.5)); return `${s}${i ? `C${medio} ${n(y(ms[i - 1].libre))} ${medio} ${aqui} ${n(x(i))} ${aqui}` : `M0 ${aqui}H${n(x(0))}`}`; }, "") + `H${ANCHO_MONTE}`;
  const linea = curva(meses), aqui = y(meses[elegido].libre);
  return h`<div class="montes"><svg id="montes" viewBox="0 0 ${ANCHO_MONTE} 206" role="img" aria-label="Dinero libre de los próximos 12 meses">
    <path class="monte" d="${linea}V${FONDO}H0Z"/><rect class="falta" x="0" y="${cero}" width="${ANCHO_MONTE}" height="${n(FONDO - y(0))}"/><path class="cero" d="M0 ${cero}H${ANCHO_MONTE}"/>
    <path class="antes" d="${probando ? curva(antes) : ""}"/><path class="cresta" d="${linea}"/>
    <g>${[...new Set(hitos.map((q) => q.i))].map((i) => h`<path class="bandera" d="M${n(x(i))} ${n(y(meses[i].libre))}v-19l11 5l-11 5"/>`)}</g>
    <path class="aqui" d="M${n(x(elegido))} ${n(aqui)}V${FONDO}"/>
    <g>${meses.map((m, i) => h`<text class="${si(i === elegido, "elegido")}" x="${n(x(i))}" y="201" text-anchor="middle">${MESES[m.mes - 1][0].toUpperCase()}</text>`)}</g>
    <rect class="zona" width="${ANCHO_MONTE}" height="206"/></svg>
  <img class="caminante" src="img/panel.svg" alt="" style="left:${(x(elegido) / ANCHO_MONTE * 100).toFixed(2)}%;top:${(aqui / 206 * 100).toFixed(2)}%"></div>`;
}

const mil = (a, b, paso) => Array.from({ length: (b - a) / paso }, (_, i) => a + (i + 1) * paso);
/** Valores del control de la compra: finos al comienzo y más separados después. */
export const PRECIOS = [0, ...mil(0, 1e6, 5e4), ...mil(1e6, 3e6, 1e5), ...mil(3e6, 1e7, 5e5)];
const CUOTAS_PRUEBA = [1, 3, 6, 12, 24, 36];
/** «¿Y si compro algo?»: valor, cuotas y qué pasaría. */
function pruebaCompra(d, { valor, cuotas, sinInteres }, { antes, despues, afectados, cuota, intereses, primera, ultima, cupo }) {
  const conTarjeta = bd.usaTarjeta(d), cerca = PRECIOS.reduce((s, x, i) => (Math.abs(x - valor) < Math.abs(PRECIOS[s] - valor) ? i : s), 0);
  const nombre = (i) => nombreMes(despues.meses[i].anio, despues.meses[i].mes);
  const respuesta = () => {
    const peor = afectados.reduce((a, i) => (despues.meses[i].libre < despues.meses[a].libre - 1 ? i : a), afectados[0]), queda = despues.meses[peor]?.libre ?? 0, cabe = !conTarjeta || valor <= cupo;
    const alcanza = queda >= -1, ya = !alcanza && antes.meses[peor].libre < -1;
    return h`<p class="respuesta ${si(alcanza && cabe, "si", "no")}"><strong>${alcanza ? (cabe ? "★ Te alcanza" : "No cabe en tu cupo") : ya ? "Ya vas corto" : "No te alcanza"}</strong>
      ${!cabe && h`<span>Con la tarjeta puedes gastar ${pesos(Math.max(0, cupo))}.</span>`}
      ${peor !== undefined && h`<span>${alcanza ? `De los meses en que la pagas, el más apretado sería ${nombre(peor)}, con ${pesos(queda)} libres.` : ya ? `En ${nombre(peor)} ya te faltaban ${pesos(-antes.meses[peor].libre)}; con esto te faltarían ${pesos(-queda)}.` : `En ${nombre(peor)} te faltarían ${pesos(-queda)}.`}</span>`}
      ${conTarjeta && h`<small>${(cuotas === 1 ? `La pagas completa el ${fecha(primera)}.` : `${cuotas} cuotas de ${pesos(cuota)}, del ${fecha(primera)} al ${fecha(ultima)}${intereses >= 1 ? `. Intereses: ${pesos(intereses)}` : ", sin intereses"}.`).replaceAll("$ ", "$\u00a0")}</small>`}</p>`;
  };
  return h`<article class="con-control probar-compra"><h2>¿Y si compro algo?</h2>
  <label class="precio"><span>¿Cuánto vale?</span><input class="dinero-form" id="precio-prueba" inputmode="numeric" autocomplete="off" placeholder="0" value="${valor ? miles(valor) : ""}" data-mover="precio"></label>
  <input type="range" id="paso-precio" min="0" max="${PRECIOS.length - 1}" value="${cerca}" data-mover="compra" aria-label="Valor de la compra" aria-valuetext="${pesos(valor)}">
  ${conTarjeta && h`<div class="rapidas"><span>¿En cuántas cuotas?</span>${CUOTAS_PRUEBA.map((x) => h`<button type="button" class="outline secondary" data-clic="cuotas-prueba" data-n="${x}" aria-label="${x === 1 ? "1 cuota" : `${x} cuotas`}" aria-pressed="${String(x === cuotas)}">${x}</button>`)}</div>
  ${cuotas > 1 && d.conf.tasa > 0 && h`<label class="sin-interes"><input type="checkbox" id="prueba-sin" data-cambio="prueba-sin"${marcado(sinInteres)}> Sin interés</label>`}`}
  <div aria-live="polite">${valor > 0 ? respuesta() : h`<p><small>${conTarjeta ? "Escribe un valor o mueve el control y mira cómo bajan las montañas." : "Escribe un valor o mueve el control. Saldría de lo que te queda libre este mes."}</small></p>`}</div>
  <p><small>Es solo para probar: no guarda la compra.</small></p></article>`;
}

/** `elegido` es el mes que se está viendo; `valor`, `cuotas` y `sinInteres`, la compra que se prueba. */
export function proyeccion(d, hoy, { elegido = 0, valor = 0, cuotas = 6, sinInteres = false } = {}) {
  const prueba = bd.probarCompra(d, hoy, { valor, cuotas, sinInteres }), p = prueba.antes, con = prueba.despues, mes = con.meses[elegido], previo = con.meses[elegido - 1], probando = valor > 0;
  const cambio = previo ? mes.libre - previo.libre : 0, suyos = p.hitos.filter((q) => q.i === elegido);
  const moverA = (i, lado, texto) => h`<button type="button" class="outline secondary flecha" data-clic="monte" data-n="${i}" aria-label="${texto}"${si(i < 0 || i > 11, h` disabled`)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${CHEVRON[lado]}"/></svg></button>`;
  const conDeudas = p.meses.some((x) => x.deudas > 0), conTarjeta = bd.usaTarjeta(d), meses = p.meses, fin = p.fin >= hoy ? p.fin : null, c = (n) => h`<td class="dinero">${pesos(n)}</td>`;
  const cambia = meses.some((x) => Math.abs(x.libre - meses[0].libre) > 1), ultima = conTarjeta ? meses.findLastIndex((x) => x.tarjeta > 0) : -1;
  const nota = (x, i) => [i === ultima && i < meses.length - 1 && fin && `Última cuota de la tarjeta (se cobra el ${fecha(fin)})`,
    cambia && x === p.ajustado && (x.libre < 0 ? "El mes más apretado: no alcanza" : "El mes más apretado")].filter(Boolean).join(" · ");
  const filaMes = (x, i) => h`<li><a class="fila-mes${si(x.estimado, " estimado")}" href="${deMes(x.anio, x.mes)}"><span>${nombreMes(x.anio, x.mes)}${x.estimado && h`<small>estimado</small>`}</span>
    <strong class="${si(x.libre < 0, "negativo")}">${pesos(x.libre)}</strong>${reparto(x, conTarjeta)}${nota(x, i) && h`<small class="nota-mes">${nota(x, i)}</small>`}</a></li>`;
  const fila = (x) => h`<tr><td><a href="${deMes(x.anio, x.mes)}">${nombreMes(x.anio, x.mes)}</a>${x.estimado && h`<small>estimado</small>`}</td>
    <td class="dinero"><strong class="${si(x.libre < 0, "negativo")}">${pesos(x.libre)}</strong></td>${c(x.ingresos)}${c(x.gastos)}${conTarjeta && c(x.tarjeta)}${conDeudas && c(x.deudas)}${c(x.ahorros)}</tr>`;
  const dato = (texto, valor, clase = "") => h`<div><small>${texto}</small><strong class="${clase}">${valor}</strong></div>`;
  return h`<header class="titulo"><h1>${medalla("proyeccion")}Próximos 12 meses</h1></header>
<section class="franja">${conTarjeta && h`${dato("Terminas la tarjeta", fin ? fecha(fin) : p.fin ? "Solo falta lo atrasado" : "No debes nada")}${p.deuda > 0 && dato("Debes en la tarjeta", pesos(p.deuda))}`}
  ${cambia ? dato(`Mes más apretado: ${nombreMes(p.ajustado.anio, p.ajustado.mes)}`, pesos(p.ajustado.libre), si(p.ajustado.libre < 0, "negativo")) : dato("Libre cada mes", pesos(meses[0].libre), si(meses[0].libre < 0, "negativo"))}</section>
<div class="columnas de-futuro"><article class="las-montes">${montes(p.meses, con.meses, p.hitos, elegido, probando)}
  <div class="rango">${moverA(elegido - 1, "atras", "Mes anterior")}<span class="mes-monte" aria-live="polite"><small>${nombreMes(mes.anio, mes.mes)}</small><strong class="${si(mes.libre < -1, "negativo", "positivo")}">${pesos(Math.abs(mes.libre))}</strong>
    <small>${mes.libre < -1 ? "te faltan" : "te quedan libres"}</small></span>${moverA(elegido + 1, "adelante", "Mes siguiente")}</div>
  <p class="cambio-monte"><small>${probando ? `Sin la compra: ${pesos(p.meses[elegido].libre)}` : !elegido ? "Toca un mes o arrastra el dedo" : Math.abs(cambio) > 1 ? `${pesos(Math.abs(cambio))} ${cambio > 0 ? "más" : "menos"} que en ${MESES[previo.mes - 1]}` : `Igual que en ${MESES[previo.mes - 1]}`}</small></p>
  ${suyos.length > 0 && h`<ul class="hitos">${suyos.map((q) => h`<li>${emblema(PARADAS[q.tipo][0])}<span>${PARADAS[q.tipo][1](q, fin)}</span></li>`)}</ul>`}
  <p class="ver-mes"><a href="${deMes(mes.anio, mes.mes)}">Ver ${nombreMes(mes.anio, mes.mes)} ›</a></p></article>
${pruebaCompra(d, { valor, cuotas, sinInteres }, prueba)}</div>
${p.hitos.length > 0 && h`<details class="desplegable" id="d-hitos">${cabeza("destello", "Lo que viene", p.hitos.length === 1 ? "1 cambio en el año" : `${p.hitos.length} cambios en el año`)}
<ul class="hitos">${p.hitos.map((q) => h`<li><button type="button" data-clic="monte" data-n="${q.i}">${emblema(PARADAS[q.tipo][0])}<span>${PARADAS[q.tipo][1](q, fin)}<small>${nombreMes(meses[q.i].anio, meses[q.i].mes)}</small></span></button></li>`)}</ul></details>`}
<details class="desplegable" id="d-meses">${cabeza("mariquita", "Mes a mes", "En qué se va la plata de cada mes")}
<ul class="leyenda" aria-hidden="true"><li><i class="r-gastos"></i>Gastos</li>${conTarjeta && h`<li><i class="r-tarjeta"></i>Tarjeta</li>`}${conDeudas && h`<li><i class="r-deudas"></i>Deudas</li>`}<li><i class="r-ahorros"></i>Ahorros</li><li><i class="r-libre"></i>Libre</li></ul>
<ul class="meses-futuro">${meses.map(filaMes)}</ul></details>
<details class="desplegable" id="d-detalle">${cabeza("estrella", "Detalle", "Todos los números de cada mes")}
  <div class="ancha" tabindex="0" role="region" aria-label="Detalle por mes"><table><thead><tr><th>Mes</th><th class="dinero">Libre</th><th class="dinero">Ingresos</th><th class="dinero">Gastos</th>${conTarjeta && h`<th class="dinero">Tarjeta</th>`}${conDeudas && h`<th class="dinero">Deudas</th>`}<th class="dinero">Ahorros</th></tr></thead>
  <tbody>${meses.map(fila)}</tbody></table></div></details>
<p><small>Los meses estimados repiten los ingresos y gastos del último mes creado.</small></p>`;
}

// --- Ajustes -----------------------------------------------------------------
// Cuatro pestañas. La parte de la ruta elige la pestaña; las anteriores (#/ajustes/salario…) siguen sirviendo.
const PESTANAS = { fijos: "Fijos", tarjeta: "Tarjeta", diseno: "Diseño", datos: "Copias" };
const PARTES = { salario: "fijos", ingresos: "fijos", gastos: "fijos", copias: "datos", instalar: "datos", borrar: "datos" };
export const pestanaDe = (parte) => (parte in PESTANAS ? parte : PARTES[parte] ?? "fijos");
const TEXTOS_FIJOS = { ingreso: { id: "ingresos", titulo: "Ingresos", accion: "Registrar aumento", uno: "ingreso" },
  gasto_fijo: { id: "gastos", titulo: "Gastos fijos", accion: "Editar", uno: "gasto" } };
const diasDePago = (conf) => conf.pagos.length === 2 ? `Quincenal: el ${conf.pagos[0].dia} y el ${conf.pagos[1].dia}` : `Mensual: el ${conf.pagos[0].dia}`;

/** Si el gasto sale del dinero libre o de la tarjeta; con la tarjeta, el día en que lo cobran. */
const campoMedio = (dia) => h`<fieldset class="medio"><p class="elige">¿Con qué lo pagas?</p>
  <div class="tipo-anotar" role="radiogroup" aria-label="¿Con qué lo pagas?"><label><input type="radio" name="medio" value="libre"${marcado(!dia)}> Dinero libre</label><label><input type="radio" name="medio" value="tarjeta"${marcado(dia)}> Tarjeta</label></div>
  <div class="dia-cobro"><label>Día del mes en que lo cobran <input name="dia" inputmode="numeric" maxlength="2" autocomplete="off" value="${dia ?? 1}"></label>
  <p><small>Ese día baja tu cupo. Se descuenta de tu dinero libre cuando pagas la tarjeta.</small></p></div></fieldset>`;
/** El día en que llega o se paga con el dinero libre. Es opcional: sin él, un gasto sale en el inicio bajo «sin día» y un ingreso, con el último pago. */
const campoDia = (dia, ingreso) => h`<label class="dia-mes">${ingreso ? "¿Qué día te llega?" : "¿Qué día lo pagas?"} <input name="diaMes" inputmode="numeric" maxlength="2" autocomplete="off" value="${dia ?? ""}" placeholder="Del 1 al 31"><small>Opcional, para el calendario del inicio. ${ingreso ? "Si lo dejas vacío, sale con tu último pago del mes." : "Vale para todos los meses."}</small></label>`;
function camposFijo(meses, pago, nombre, valor, desde) {
  return h`<label>Nombre <input name="nombre" value="${nombre}" maxlength="50" required></label>${campoPesos("valor", "Valor al mes", valor, OBLIGATORIO)}
  <label>¿Desde qué mes? <select name="desde">${meses.map(([a, m]) => h`<option value="${dom.clave(a, m)}"${elegido(dom.clave(a, m) === desde)}>${nombreMes(a, m)}${pago && ` (pago del ${fecha(dom.fechaSalario(a, m, pago))})`}</option>`)}</select></label>`;
}
function grupoFijos(d, tipo, hoy, meses) {
  const g = bd.fijos(d, tipo, hoy), t = TEXTOS_FIJOS[tipo], actual = hoy.slice(0, 7), ingreso = tipo === "ingreso", conMedio = !ingreso && bd.usaTarjeta(d);
  const cambioMedio = (x) => `${x.dia ? "con la tarjeta" : "con dinero libre"} desde ${nombreMes(...x.desde.split("-").map(Number))}`;
  const fila = (f) => h`<details name="editar" id="fijo-${f.id}"><summary><span>${f.salario ? bd.nombrePago(f.nombre, f.pago.dia) : f.nombre}${f.proximo && h`<small>${pesos(f.proximo.valor)} desde ${nombreMes(f.proximo.anio, f.proximo.mes)}</small>`}${f.dia ? h`<small>con la tarjeta, el ${f.dia}</small>` : !f.salario && f.diaMes && h`<small>${si(ingreso, "llega", "se paga")} el ${f.diaMes}</small>`}${f.proximoMedio && h`<small>${cambioMedio(f.proximoMedio)}</small>`}</span>
      <strong>${pesos(f.valor)}</strong><span class="accion">${t.accion}</span></summary>
    <form data-enviar="fijo" data-id="${f.id}" autocomplete="off">${camposFijo(meses, ingreso && f.pago, f.nombre, miles(f.valor), actual)}${conMedio && campoMedio(f.dia)}${!f.salario && campoDia(f.diaMes, ingreso)}
      <p><small>${conMedio ? "El valor y con qué lo pagas se ponen" : "El valor se pone"} en todos los meses desde el que elijas${f.cambios.length > 0 && ", hasta el siguiente cambio"}. Los anteriores no cambian.</small></p>
      <div class="acciones"><button>Guardar</button><button type="button" class="outline peligro" data-clic="eliminar-categoria" data-id="${f.id}" data-confirmar="¿Eliminar «${f.nombre}» desde este mes en adelante? Los meses anteriores no cambian.">Eliminar ${t.uno}</button></div></form>
    ${f.cambios.length > 0 && h`<h3 class="sub">Cambios registrados</h3><table><tbody>${f.cambios.map((x) => h`<tr id="cs-${x.id}"><td>Desde ${nombreMes(x.anio, x.mes)}</td>
      <td class="dinero">${pesos(x.valor)} ${equis("eliminar-cambio", x.id, `el cambio de ${nombreMes(x.anio, x.mes)}`, `¿Eliminar este cambio? Los meses desde ${nombreMes(x.anio, x.mes)} vuelven al valor anterior.`)}</td></tr>`)}</tbody></table>`}</details>`;
  return h`<article class="fijos" id="${t.id}"><header><h2>${t.titulo}</h2><p><small>${nombreMes(...dom.partes(hoy).slice(0, 2))}</small> <strong>${pesos(g.total)}</strong>${g.conTarjeta > 0 && h`<small class="de-tarjeta">${pesos(g.conTarjeta)} con la tarjeta</small>`}</p></header>
  ${g.filas.length ? g.filas.map(fila) : h`<p class="sin-datos">Todavía no hay ninguno.</p>`}
  <details name="editar" class="nuevo" id="nuevo-${t.uno}"><summary>+ Agregar ${t.uno}</summary><form data-enviar="fijo" autocomplete="off"><input type="hidden" name="tipo" value="${tipo}">
    ${camposFijo(meses, ingreso && bd.pagoDe(d, { pago: null }), "", "", actual)}${conMedio && campoMedio(null)}${campoDia(null, ingreso)}<div class="acciones"><button>Agregar</button></div></form></details></article>`;
}
function ajustesFijos(d, hoy) {
  const ingresos = bd.ingresosFijos(d), meses = bd.mesesParaElegir(d, hoy), viejas = bd.eliminados(d);
  // al pasar de mensual a quincenal se propone la mitad; al revés, la suma
  const sueldo = ingresos.filter((c) => c.pago !== null).reduce((s, c) => s + (d.meses[hoy.slice(0, 7)]?.mov[c.id] ?? c.valor), 0);
  const propuesto = (tipo) => (tipo === bd.frecuencia(d.conf) ? null : sueldo ? miles(tipo === "quincenal" ? sueldo / 2 : sueldo) : "");
  return h`<p><small>Lo que se repite cada mes. Si algo pasa una sola vez, agrégalo en <a href="#/">Inicio</a>. Si te prestaron plata y la pagas por meses, va en <a href="#/deudas">Deudas</a>.</small></p>
<article class="fijos" id="salario"><details name="editar" id="dias-pago"><summary><span>¿Cada cuánto te pagan?<small>${diasDePago(d.conf)}</small></span><span class="accion">Cambiar</span></summary>
  <form id="form-salario" data-enviar="salario" autocomplete="off">${camposSalario(d.conf, hoy, propuesto)}<p><small>Si cambias entre mensual y quincenal, se aplica desde los próximos pagos, o desde el mes que elijas si ya pasó. Los meses anteriores no cambian.</small></p><button>Guardar</button></form></details></article>
<div class="columnas">${grupoFijos(d, "ingreso", hoy, meses)}${grupoFijos(d, "gasto_fijo", hoy, meses)}</div>
${viejas.length > 0 && h`<details id="viejas"><summary>Eliminados que siguen en meses anteriores (${viejas.length})</summary><table><tbody>${viejas.map((c) => h`<tr><td>${c.nombre}<small>${bd.TIPOS[c.tipo].toLowerCase()}</small></td><td class="dinero">${pesos(c.ultimo)}</td>
  <td class="dinero"><form data-enviar="fijo" class="en-linea"><input type="hidden" name="tipo" value="${c.tipo}"><input type="hidden" name="nombre" value="${c.nombre}"><input type="hidden" name="valor" value="${c.ultimo}"><input type="hidden" name="desde" value="${hoy.slice(0, 7)}">
  <button class="outline quitar" aria-label="Volver a usar ${c.nombre} desde este mes">Volver a usar</button></form></td></tr>`)}</tbody></table></details>`}`;
}
/** Cada dato de la tarjeta es una fila que se abre. El formulario lleva los demás datos ocultos para guardarlos igual. */
function ajustesTarjeta(d, hoy) {
  if (!bd.usaTarjeta(d)) return h`<article id="tarjeta"><form id="form-tarjeta" data-enviar="tarjeta" autocomplete="off">${casillaTarjeta(false)}
  <fieldset id="datos-tarjeta" class="compacta" hidden disabled>${camposTarjeta(d.conf, hoy)}</fieldset><button>Guardar</button></form></article>`;
  const c = d.conf, valores = { cupo: miles(c.cupo), tasa: tasaTexto(c.tasa), cuotaManejo: miles(c.cuotaManejo), diaCorte: c.diaCorte, diaPago: c.diaPago };
  const ocultos = (visibles) => Object.entries(valores).filter(([k]) => !visibles.includes(k)).map(([k, v]) => h`<input type="hidden" name="${k}" value="${v}">`);
  const dia = (nombre, texto) => h`<label>${texto} <input type="number" inputmode="numeric" name="${nombre}" value="${valores[nombre]}" min="1" max="31" required></label>`;
  const fila = (id, nombre, valor, campos, visibles, ayuda = "") => h`<details name="editar" id="tj-${id}"><summary><span>${nombre}${ayuda && h`<small>${ayuda}</small>`}</span><strong>${valor}</strong><span class="accion">Cambiar</span></summary>
    <form data-enviar="tarjeta" class="${si(visibles.length === 1, "una")}" autocomplete="off"><input type="hidden" name="conTarjeta" value="on">${ocultos(visibles)}${campos}<div class="acciones"><button>Guardar</button></div></form></details>`;
  return h`<article class="fijos" id="tarjeta"><header><h2>Tarjeta de crédito</h2><p><small>Los datos están en el extracto de tu tarjeta</small></p></header>
  ${fila("cupo", "Cupo total", pesos(c.cupo), campoPesos("cupo", "Cupo total", valores.cupo, OBLIGATORIO), ["cupo"])}
  ${fila("tasa", "Interés", `${valores.tasa} % al mes`, h`<label>Interés mensual (%) <input name="tasa" value="${valores.tasa}" inputmode="decimal" autocomplete="off" required></label>`, ["tasa"], "para las compras nuevas; a 1 cuota no hay interés")}
  ${fila("manejo", "Cuota de manejo", pesos(c.cuotaManejo), campoPesos("cuotaManejo", "Cuota de manejo al mes", valores.cuotaManejo), ["cuotaManejo"], "al mes, si debes algo")}
  ${fila("dias", "Corte y pago", `el ${c.diaCorte} y el ${c.diaPago}`, h`${dia("diaCorte", "Día de corte")}${dia("diaPago", "Último día de pago")}<p><small class="explica-corte" aria-live="polite">${explicarCorte(c, hoy)}</small></p>`, ["diaCorte", "diaPago"])}
  <p><small>Los cambios recalculan todas las compras. Los pagos registrados no cambian.</small></p>
  <details name="editar" class="nuevo" id="tj-quitar"><summary>Ya no uso tarjeta</summary><form data-enviar="tarjeta" autocomplete="off">
    <p><small>${d.compras.length ? "Primero borra las compras registradas en la pantalla Tarjeta." : "La tarjeta deja de aparecer en tus meses y en el inicio."}</small></p><div class="acciones"><button class="outline peligro">Dejar de usar la tarjeta</button></div></form></details></article>`;
}
const ajustesDiseno = (d, imagen) => h`<article id="diseno"><h2>Diseño</h2>${opcionesTema(d.tema)}
  <h3 class="sub">Tu imagen en el inicio</h3>${imagen && h`<img class="mi-imagen" src="${imagen.datos}" alt="La imagen que elegiste">
  <label>Parte que se ve <select id="lado-imagen" data-cambio="lado-imagen">${Object.entries(LADOS).map(([k, t]) => h`<option value="${k}"${elegido(k === imagen.lado)}>${t}</option>`)}</select></label>`}
  <div class="acciones"><label class="archivo boton">${imagen ? "Cambiar imagen" : "Elegir imagen"}<input type="file" data-cambio="imagen" accept="image/*"></label>
  ${imagen && h`<button type="button" class="outline secondary" data-clic="quitar-imagen">Quitar</button>`}</div>
  <p><small>Se guarda solo en este dispositivo y sirve con cualquier diseño. No va en las copias.</small></p></article>`;
/** Estado de la última copia: sin copia o de hace más de un mes es una alerta. */
function estadoCopia(d, hoy) {
  if (!d.ultimaCopia) return h`<p class="estado-copia mal">Aún no tienes copia de tus cuentas</p>`;
  const dias = Math.round((Date.parse(hoy) - Date.parse(d.ultimaCopia)) / 864e5);
  return dias > 31 ? h`<p class="estado-copia mal">Tu última copia es del ${fecha(d.ultimaCopia)}: guarda una nueva</p>`
    : h`<p class="estado-copia bien">Última copia: ${fecha(d.ultimaCopia)}</p>`;
}
const ajustesDatos = (d, hoy, { instalar, instalada, guia }) => h`<div class="columnas"><article id="copias"><h2>Copias</h2>${estadoCopia(d, hoy)}
  <p><small>Tus cuentas viven solo en este dispositivo. El archivo no tiene contraseña: guárdalo donde solo lo veas tú.</small></p>
  <button data-clic="copia">Guardar copia</button><p class="otra-forma"><button type="button" class="como-enlace" data-clic="descargar-copia">o descargarla en este dispositivo</button></p>
  <details><summary>Recuperar una copia</summary><p><small>Reemplaza las cuentas de este dispositivo por las de la copia.</small></p><label class="archivo boton outline">Elegir el archivo<input type="file" data-cambio="restaurar" accept=".json,.txt,application/json,text/plain"></label></details></article>
<div>${!instalada && h`<article id="instalar"><h2>Instalar</h2>${instalar ? h`<p>Te queda en la pantalla de inicio y funciona sin internet.</p><button data-clic="instalar">Instalar la app</button>` : h`<p>${guia}</p>`}</article>`}
<article id="borrar"><details><summary>Empezar de cero</summary><p>Borra todas las cuentas de este dispositivo. Solo podrás recuperarlas con una copia.</p>
  <button class="outline peligro" data-clic="borrar-todo" data-confirmar="¿Borrar TODAS tus cuentas de este dispositivo? Solo podrás recuperarlas con una copia.">Borrar todo</button></details></article></div></div>`;

export function ajustes(d, hoy, { imagen = null, instalar, instalada, guia, parte }) {
  const pestana = pestanaDe(parte);
  const cuerpo = { fijos: () => ajustesFijos(d, hoy), tarjeta: () => ajustesTarjeta(d, hoy), diseno: () => ajustesDiseno(d, imagen), datos: () => ajustesDatos(d, hoy, { instalar, instalada, guia }) }[pestana]();
  return h`<header class="titulo"><h1>${medalla("configuracion")}Ajustes</h1></header>
<nav class="pestanas" aria-label="Secciones de ajustes">${Object.entries(PESTANAS).map(([k, t]) => h`<a href="#/ajustes${k === "fijos" ? "" : `/${k}`}"${si(k === pestana, h` aria-current="page"`)}>${t}</a>`)}</nav>
${AVISO}<div id="pestana-${pestana}">${cuerpo}</div>`;
}
export const noExiste = () => h`<article class="vacio"><p>Eso ya no existe.</p><a role="button" href="#/">Ir al inicio</a></article>`;
