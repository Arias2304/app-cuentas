// Pantallas como texto HTML. `h` escapa todo lo que se interpola; aquí no se cambia ningún dato.
import * as bd from "./datos.js";
import * as dom from "./dominio.js";
import { MESES, fecha, miles, nombreMes, pesos, porcentaje } from "./formato.js";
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
const AVISO = h`<p id="aviso" class="aviso" role="alert"></p>`;

// --- Menú --------------------------------------------------------------------
const ICONOS = {
  inicio: "M4 11 12 4l8 7v9h-5v-6H9v6H4z", mes: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5", tarjeta: "M3 6h18v12H3zM3 10h18M7 15h4",
  ahorros: "M12 3l2.6 5.9 6.4.6-4.8 4.2 1.4 6.3L12 16.7 6.4 20l1.4-6.3L3 9.5l6.4-.6z", proyeccion: "M4 4v16h16M8 15l4-5 3 3 5-7",
  ajustes: "M4 7h9M17 7h3M4 17h3M11 17h9M13 4v6M7 14v6",
};
export function menu(d, seccion) {
  const enlaces = [["inicio", "Inicio", "#/"], ["mes", "Mes", "#/mes"], bd.usaTarjeta(d) && ["tarjeta", "Tarjeta", "#/tarjeta"],
    ["ahorros", "Ahorros", "#/ahorros"], ["proyeccion", "Futuro", "#/proyeccion"], ["ajustes", "Ajustes", "#/ajustes"]].filter(Boolean);
  return h`<a class="marca" href="#/">Cuentas</a>${enlaces.map(([k, t, u]) => h`<a class="enlace" href="${u}"${si(k === seccion, h` aria-current="page"`)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONOS[k]}"/></svg><span>${t}</span></a>`)}`;
}

// --- Piezas de formulario ----------------------------------------------------
const OBLIGATORIO = h`required`;
const campoPesos = (nombre, texto, valor = "", extra = "") => h`<label>${texto} <input class="dinero-form" name="${nombre}" value="${valor}" inputmode="numeric" autocomplete="off" placeholder="0" ${extra}></label>`;
const opcionesTema = (actual) => h`<div class="temas">${Object.entries(bd.TEMAS).map(([k, t]) => h`
  <label class="tema" data-tema="${k}"><input type="radio" name="tema" value="${k}"${marcado(k === actual)} data-cambio="tema"><span class="muestra" aria-hidden="true"><i></i><i></i><i></i></span>${t}</label>`)}</div>`;
/** Textos de la pregunta de un pago según su día y cuántos meses después se gasta. */
export function preguntaPago(dia, adelanto, hoy) {
  const f = dom.proximoSalario(dia, hoy), [a, m, d] = dom.partes(f), [anio, mes] = dom.sumarMeses(a, m, adelanto), es = nombreMes(anio, mes);
  const ejemplo = adelanto < 0 ? `Ojo: ${es} es anterior a ese pago. Revisa el año.` : adelanto > 11 ? `Ojo: ${es} está a más de un año de ese pago. Revisa el año.`
    : `El pago del ${fecha(f)} es el de las cuentas de ${es}${adelanto > 1 ? `: ${adelanto} meses después. Así seguirá con los demás pagos.` : "."}`;
  return { mes, anio, pregunta: `El pago del ${d} de ${MESES[m - 1]}, ¿para qué mes lo usas?`, ejemplo, mal: adelanto < 0 || adelanto > 11 };
}
const mayuscula = (t) => t[0].toUpperCase() + t.slice(1);
function campoPago(tipo, i, pago, hoy, valor) {
  const p = preguntaPago(pago.dia, pago.adelanto, hoy), n = `${tipo}-${i}`, actual = dom.partes(hoy)[0], doble = tipo === "quincenal";
  return h`<div class="pago" data-pago="${n}" data-adelanto="${pago.adelanto}">${doble && h`<h3 class="sub">${bd.NOMBRES_PAGO[tipo][i]}</h3>`}
  ${valor !== null && campoPesos(`valor-${n}`, doble ? "¿Cuánto te llega?" : "¿Cuánto te llega al mes?", valor, OBLIGATORIO)}
  <div class="grid"><label>Día en que te pagan <input type="number" inputmode="numeric" name="dia-${n}" value="${pago.dia}" min="1" max="31" required></label>
  <div><label for="mes-${n}" data-texto="pregunta">${p.pregunta}</label><div class="mes-anio">
    <select id="mes-${n}" name="mes-${n}">${MESES.map((t, j) => h`<option value="${j + 1}"${elegido(j + 1 === p.mes)}>${mayuscula(t)}</option>`)}</select>
    <select name="anio-${n}" aria-label="Año">${[0, 1, 2].map((j) => h`<option value="${actual + j}"${elegido(actual + j === p.anio)}>${actual + j}</option>`)}</select></div></div></div>
  <p><small data-texto="ejemplo">${p.ejemplo}</small></p></div>`;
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
const camposTarjeta = (c) => h`
  ${campoPesos("cupo", "Cupo total", c.cupo ? miles(c.cupo) : "", OBLIGATORIO)}
  <div class="grid"><label>Interés mensual (%) <input name="tasa" value="${tasaTexto(c.tasa)}" inputmode="decimal" autocomplete="off" required></label>
  ${campoPesos("cuotaManejo", "Cuota de manejo al mes", miles(c.cuotaManejo))}</div>
  <div class="grid"><label>Día de corte <input type="number" inputmode="numeric" name="diaCorte" value="${c.diaCorte}" min="1" max="31" required></label>
  <label>Día de pago <input type="number" inputmode="numeric" name="diaPago" value="${c.diaPago}" min="1" max="31" required></label></div>
  <p><small>Los encuentras en el extracto de tu tarjeta.</small></p>`;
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
  <article><h2>3. Tarjeta de crédito</h2>${casillaTarjeta(false)}<fieldset id="datos-tarjeta" hidden disabled>${camposTarjeta(conf)}</fieldset></article>
  <article><h2>4. Tu diseño</h2>${opcionesTema(tema)}</article>
  ${AVISO}<button>Empezar</button>
</form>
<p class="centro"><label class="archivo enlace-archivo">Ya tengo una copia: recuperarla<input type="file" data-cambio="restaurar" accept=".json,application/json"></label></p>`;
}

// --- Inicio ------------------------------------------------------------------
const puerta = (url, img, nombre, dato, detalle, clase = "") => h`<a class="puerta" href="${url}"><img src="img/${img}.svg" alt="" width="240" height="260">
  <span class="nombre">${nombre}</span><strong class="${clase}">${dato}</strong><small>${detalle}</small></a>`;

export function inicio(d, hoy, { recordar, instalar }) {
  const [anio, mes] = dom.partes(hoy), p = bd.panel(d, anio, mes, hoy), libre = p.resumen.libre;
  const cobro = dom.proximoCobro(d.compras, d.conf, hoy), fin = dom.finDeTarjeta(d.compras, d.conf);
  const ahorrado = d.ahorros.reduce((s, a) => s + dom.ahorrado(a), 0), metas = d.ahorros.filter((a) => !dom.esIdea(a)).length;
  const conTarjeta = bd.usaTarjeta(d);
  return h`<header class="portada"><span class="menacing golden" aria-hidden="true">ゴゴゴゴ</span><h1>${nombreMes(anio, mes)}</h1>
  ${p.existe ? h`<p>Te quedan libres</p><p class="cifra libre ${si(libre < 0, "negativo", "positivo")}"><strong>${pesos(libre)}</strong></p>`
    : h`<p>Este mes todavía no está creado.</p><p class="cobro"><a role="button" href="#/mes">Empezar ${nombreMes(anio, mes)}</a></p>`}
  ${conTarjeta && h`<p class="cobro">${cobro.aPagar ? h`El ${fecha(cobro.fecha)} pagas <strong>${pesos(cobro.aPagar)}</strong> de la tarjeta` : h`No tienes cobros de la tarjeta el ${fecha(cobro.fecha)}`}</p>`}</header>
${AVISO}
${instalar && h`<div class="nota"><p>Instala la app para abrirla desde tu pantalla de inicio y usarla sin internet.</p><a role="button" class="outline" href="#/ajustes/instalar">Instalar</a></div>`}
${recordar && h`<div class="nota"><p>${d.ultimaCopia ? `Tu última copia es del ${fecha(d.ultimaCopia)}.` : "Aún no tienes una copia de tus cuentas."} Si pierdes este dispositivo, se pierden con él.</p><button class="outline" data-clic="copia">Guardar copia</button></div>`}
<h2 class="pregunta">¿A dónde quieres ir?</h2>
<nav class="puertas${si(!conTarjeta, " cuatro")}" aria-label="Pantallas">
  ${puerta("#/mes", "panel", "Mi mes", "Ingresos y gastos", "Lo que entra y lo que sale")}
  ${conTarjeta && puerta("#/tarjeta", "tarjeta", "Tarjeta", pesos(p.cupo.disponible), "es lo que aún puedes gastar", p.cupo.alerta)}
  ${puerta("#/ahorros", "ahorros", "Ahorros", pesos(ahorrado), `ahorrados · ${metas} ${metas === 1 ? "objetivo" : "objetivos"} en marcha`)}
  ${puerta("#/proyeccion", "proyeccion", "Futuro", "12 meses", !conTarjeta ? "cuánto te quedará libre" : fin ? `terminas la tarjeta el ${fecha(fin)}` : "no debes nada en la tarjeta")}
  ${puerta("#/ajustes", "configuracion", "Ajustes", "Salario y diseño", "También tus copias")}
</nav>`;
}

// --- Mes ---------------------------------------------------------------------
const cabeza = (icono, nombre, detalle, total) => h`<summary>${emblema(icono)}<h2>${nombre}</h2><small>${detalle}</small><strong>${total}</strong></summary>`;
const carta = (clase, icono, nombre, valor) => h`<article class="carta ${clase}">${emblema(icono)}<small>${nombre}</small><strong>${pesos(valor)}</strong></article>`;
const campoFila = (ident, nombre, valor, cambio, n) => h`<input id="${ident}" class="pesos" aria-label="${nombre}" inputmode="numeric" autocomplete="off" value="${miles(valor)}" data-cambio="${cambio}" data-id="${n}">`;
const equis = (clic, n, nombre, pregunta) => h`<button type="button" class="outline secondary quitar" data-clic="${clic}" data-id="${n}" data-confirmar="${pregunta}" aria-label="Eliminar ${nombre}">✕</button>`;

function tablaMes(filas, extras, tipo, titulo) {
  return h`<table><tbody>
  ${filas.map((f) => h`<tr id="fm-${f.id}"><td>${f.nombre}</td><td class="dinero">${campoFila(`mov-${f.id}`, f.nombre, f.valor, "movimiento", f.id)} ${equis("eliminar-categoria", f.id, f.nombre, `¿Eliminar «${f.nombre}» desde ${titulo} en adelante? Los meses anteriores no cambian.`)}</td></tr>`)}
  ${extras.map((x) => h`<tr id="fx-${x.id}"><td>${x.nombre}<small>solo este mes</small></td><td class="dinero">${campoFila(`extra-${x.id}`, x.nombre, x.valor, "extra", x.id)} ${equis("eliminar-extra", x.id, x.nombre, `¿Eliminar «${x.nombre}» de este mes?`)}</td></tr>`)}
  </tbody></table>
  <form class="extra" id="nuevo-${tipo}" data-enviar="extra" autocomplete="off"><input type="hidden" name="tipo" value="${tipo}">
  <input name="nombre" maxlength="50" required placeholder="Otro ${tipo} de este mes" aria-label="Nombre del ${tipo} de este mes">
  <input class="dinero-form" name="valor" inputmode="numeric" required placeholder="Valor" aria-label="Valor del ${tipo} de este mes"><button class="outline">Agregar</button></form>`;
}

function filaCuota(c) {
  return h`<tr id="fc-${c.id}" class="${si(c.pagada, "hecho")}"><td><label><input type="checkbox" id="cuota-${c.id}" autocomplete="off"${marcado(c.pagada)} data-cambio="cuota" data-id="${c.id}" data-n="${c.n}" data-desmarcar="¿Quitar el pago de la cuota ${c.n} de «${c.nombre}»?"><span class="nombre">${c.nombre}</span></label>
    <small>cuota ${c.n} de ${c.de} · se cobra el ${fecha(c.fecha)}</small></td><td class="dinero">${pesos(c.valor)}</td></tr>`;
}
function filaAporte(a) {
  if (!a.aportado && !(a.planeado > 0))
    return h`<tr id="fa-${a.id}"><td>${a.objetivo} ${a.conMeta ? h`<small class="meta">meta cumplida</small>` : h`<small>sin valor objetivo</small>`}</td><td class="dinero">${pesos(0)}</td></tr>`;
  return h`<tr id="fa-${a.id}" class="${si(a.aportado, "hecho")}"><td><label><input type="checkbox" id="aporte-${a.id}" autocomplete="off"${marcado(a.aportado)} data-cambio="aporte" data-id="${a.id}" data-desmarcar="¿Quitar el aporte de ${pesos(a.aportado)} a «${a.objetivo}»?"><span class="nombre">${a.objetivo}</span></label>
    <small>toca aportar ${pesos(a.planeado)}</small></td><td class="dinero"><input class="pesos" id="valor-aporte-${a.id}" inputmode="numeric" autocomplete="off" value="${a.aportado ? miles(a.aportado) : ""}" placeholder="¿Cuánto?" aria-label="Lo que aportaste a ${a.objetivo}" data-cambio="valor-aporte" data-id="${a.id}"></td></tr>`;
}

export function mes(d, hoy, anio, m) {
  const p = bd.panel(d, anio, m, hoy), r = p.resumen, titulo = nombreMes(anio, m), conTarjeta = bd.usaTarjeta(d), t = p.tarjeta;
  const actual = hoy.slice(0, 7) === dom.clave(anio, m);
  return h`<header class="selector"><a role="button" class="atras" href="${deMes(...dom.sumarMeses(anio, m, -1))}" aria-label="Mes anterior">◀&#xFE0E;</a><h1>${titulo}</h1>
  <a role="button" href="${deMes(...dom.sumarMeses(anio, m, 1))}" aria-label="Mes siguiente">▶&#xFE0E;</a>${!actual && h`<a href="#/mes" class="ir-hoy">Ir al mes actual</a>`}</header>
<section id="resumen"><div class="cartas${si(!conTarjeta, " sin-tarjeta")}">
  ${carta("c-ingresos", "destello", "Ingresos", r.ingresos)}${carta("c-gastos", "mariquita", "Gastos", r.gastos)}
  ${conTarjeta && carta("c-tarjeta", "flecha", "Tarjeta", r.tarjeta)}${carta("c-ahorros", "estrella-azul", "Ahorros", r.ahorros)}
  <article class="carta libre ${si(r.libre < 0, "negativo", "positivo")}">${emblema("estrella")}<small>Dinero libre</small><strong>${pesos(r.libre)}</strong><em class="golden" lang="it">${si(r.libre < 0, "¡Arrivederci!", "¡Vento Aureo!")}</em></article></div>
  ${conTarjeta && h`<p class="cupo-mes ${p.cupo.alerta}">${si(p.proyectado, "Podrás gastar con la tarjeta", "Puedes gastar con la tarjeta")} <strong>${pesos(p.cupo.disponible)}</strong> <small>${si(p.proyectado, "al empezar el mes, si no compras más", `hoy, de un cupo de ${pesos(p.cupo.total)}`)}</small></p>`}</section>
${AVISO}
${!p.existe && h`<article class="vacio"><p>Este mes todavía no tiene ingresos ni gastos.</p><button data-clic="crear-mes">Crear mes copiando el anterior</button></article>`}
<div class="columnas">
  ${p.existe && h`<div>
  <details class="desplegable" id="d-ingresos">${cabeza("destello", "Ingresos", `${p.ingresos.length + p.ingresosExtra.length} en total`, pesos(r.ingresos))}
    ${tablaMes(p.ingresos, p.ingresosExtra, "ingreso", titulo)}
    ${p.fechas.map((f, i) => h`<label class="salario">${p.fechas.length === 2 ? `${bd.NOMBRES_PAGO.quincenal[i]} recibida` : "Salario recibido"} el <input type="date" id="fecha-salario-${i}" value="${f}" data-cambio="fecha-salario" data-n="${i}"></label>`)}
    <p class="agregar"><a href="#/ajustes/salario">Me aumentaron o cambié de trabajo</a></p></details>
  <details class="desplegable" id="d-gastos">${cabeza("mariquita", "Gastos", `${p.gastos.length + p.gastosExtra.length} en total`, pesos(r.gastos))}
    ${tablaMes(p.gastos, p.gastosExtra, "gasto", titulo)}<p class="agregar"><a href="#/ajustes/fijos">Cambiar los que se repiten cada mes</a></p></details></div>`}
  <div>${conTarjeta && h`<details class="desplegable" id="d-cuotas">${cabeza("flecha", "Cuotas de la tarjeta", `${p.cuotas.filter((c) => c.pagada).length} de ${p.cuotas.length} pagadas`, pesos(t.aPagar))}
    ${p.cuotas.length ? h`<table><tbody>${p.cuotas.map(filaCuota)}</tbody>
      <tfoot><tr><td>Cuota de manejo</td><td class="dinero">${pesos(t.manejo)}</td></tr><tr><th>Total a pagar</th><th class="dinero">${pesos(t.aPagar)}</th></tr>
      <tr><td>Pagado</td><td class="dinero">${pesos(t.pagado)}</td></tr><tr><th>Pendiente</th><th class="dinero">${pesos(t.pendiente)}</th></tr></tfoot></table>`
    : h`<p class="sin-datos">No hay cuotas este mes.</p>`}</details>`}
  <details class="desplegable" id="d-ahorros">${cabeza("estrella-azul", "Ahorros del mes", `${p.aportes.filter((a) => a.aportado).length} de ${p.aportes.length} con aporte`, pesos(r.ahorros))}
    ${p.aportes.length ? h`<table><tbody>${p.aportes.map(filaAporte)}</tbody></table>` : h`<p class="sin-datos">No hay ahorros programados este mes.</p>`}</details></div>
</div>`;
}

// --- Tarjeta -----------------------------------------------------------------
const FILTROS = { activas: "Activas", todas: "Todas", pagado: "Pagadas" };
const insignia = (c) => h`<span class="estado ${dom.estado(c).toLowerCase().replace(" ", "-")}">${dom.estado(c)}</span>`;

export function tarjeta(d, hoy, filtro) {
  const p = d.conf, cupo = dom.cupo(d.compras, p, hoy), n = bd.vencidas(d, hoy);
  if (!(filtro in FILTROS)) filtro = "activas";
  const lista = d.compras.filter((c) => filtro === "todas" || (dom.estado(c) === "PAGADO") === (filtro === "pagado"))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
  return h`<header class="titulo"><h1>${medalla("tarjeta")}Tarjeta de crédito</h1><div class="acciones">
  ${n > 0 && h`<button class="outline" data-clic="vencidas" data-confirmar="¿Registrar como pagadas ${n} cuota(s) vencida(s)?">Marcar vencidas como pagadas (${n})</button>`}<a role="button" href="#/tarjeta/nueva">Nueva compra</a></div></header>${AVISO}
<article class="cupo ${cupo.alerta}"><strong>Cupo utilizado: ${pesos(cupo.utilizado)}</strong> de ${pesos(cupo.total)} (${porcentaje(cupo.porcentaje)})
  <div class="energia"><progress value="${Math.round(cupo.utilizado)}" max="${cupo.total || 1}" aria-label="Cupo utilizado"></progress><span style="left:70%" aria-hidden="true"><small>70</small></span><span style="left:90%" aria-hidden="true"><small>90</small></span></div>
  Disponible: <strong>${pesos(cupo.disponible)}</strong> · Deuda con intereses: ${pesos(dom.deudaTotal(d.compras, p))}
  ${cupo.alerta && h`<div class="alerta"><strong>${si(cupo.alerta === "alta", "Cuidado: pasaste del 90 % del cupo", "Ojo: pasaste del 70 % del cupo")}</strong></div>`}</article>
<h2 class="aparte">Compras</h2><div class="filtros">${Object.entries(FILTROS).map(([k, t]) => h`<a href="#/tarjeta/ver/${k}"${si(k === filtro, h` aria-current="true"`)}>${t}</a>`)}</div>
${lista.length ? h`<ul class="lista">${lista.map((c) => h`<li><a href="#/tarjeta/${c.id}"><span><strong>${c.nombre}</strong><small>${fecha(c.fecha)} · ${pesos(c.valor)}</small><small>termina el ${fecha(dom.fechaCuota(c, c.cuotas, p))}</small></span>
  <span class="derecha"><strong>${pesos(dom.cuotaMensual(c, p))}</strong><small>${c.pagos.length} de ${c.cuotas} cuotas</small>${insignia(c)}</span></a></li>`)}</ul>` : h`<p class="sin-datos">No hay compras en esta lista.</p>`}`;
}

export function detalleCompra(d, hoy, c) {
  const p = d.conf, tasa = dom.tasaCompra(c, p), pagos = new Map(c.pagos.map((x) => [x.n, x]));
  const datos = [["Valor de la compra", pesos(c.valor)], ["Fecha de compra", fecha(c.fecha)], ["Cuota mensual", pesos(dom.cuotaMensual(c, p))],
    ["Interés mensual", tasa ? porcentaje(tasa, 2) : "Sin interés"], ["Costo en intereses", pesos(dom.costoIntereses(c, p))],
    ["Primer pago", fecha(dom.fechaCuota(c, 1, p))], ["Último pago", fecha(dom.fechaCuota(c, c.cuotas, p))], ["Cuotas pagadas", `${c.pagos.length} de ${c.cuotas}`],
    ["Deuda pendiente", pesos(dom.deuda(c, p))], ["Saldo de capital", pesos(dom.saldoCapital(c, p))]];
  const fila = (_, i) => {
    const n = i + 1, f = dom.fechaCuota(c, n, p), pago = pagos.get(n), vencida = !pago && f < hoy;
    return h`<tr class="${si(pago, "hecho", si(vencida, "vencida"))}"><td><label><input type="checkbox" id="cuota-${n}" autocomplete="off"${marcado(pago)} data-cambio="cuota" data-id="${c.id}" data-n="${n}" data-desmarcar="¿Quitar el pago de la cuota ${n}?"><span class="nombre">Cuota ${n}</span></label><small>${fecha(f)}${si(vencida, " · vencida")}</small></td>
      <td class="dinero">${pago ? h`<input class="pesos" id="valor-${n}" inputmode="numeric" autocomplete="off" aria-label="Valor pagado de la cuota ${n}" value="${miles(pago.valor)}" data-cambio="valor-pagado" data-id="${c.id}" data-n="${n}">` : pesos(dom.cuotaMensual(c, p))}</td></tr>`;
  };
  return h`<p><a href="#/tarjeta">← Todas las compras</a></p><header class="titulo"><h1>${c.nombre}</h1><div class="acciones"><a role="button" class="outline" href="#/tarjeta/${c.id}/editar">Editar</a>
  <button class="outline peligro" data-clic="borrar-compra" data-id="${c.id}" data-confirmar="¿Borrar «${c.nombre}» y todos sus pagos? No se puede deshacer.">Borrar</button></div></header>${AVISO}
<div class="columnas"><article><h2>Resumen ${insignia(c)}</h2><dl class="datos">${datos.map(([k, v]) => h`<dt>${k}</dt><dd>${v}</dd>`)}</dl>${c.notas && h`<p><small>${c.notas}</small></p>`}</article>
<article><h2>Plan de cuotas</h2><table><tbody>${Array.from({ length: c.cuotas }, fila)}</tbody></table></article></div>`;
}

export function formCompra(d, hoy, c) {
  const manual = c && c.sinInteres !== dom.sugerirSinInteres(c.nombre, c.cuotas);
  return h`<p><a href="${c ? `#/tarjeta/${c.id}` : "#/tarjeta"}">← Volver</a></p><header class="titulo"><h1>${si(c, "Editar compra", "Nueva compra")}</h1></header>
<div class="columnas"><article><form id="form-compra" data-enviar="compra" data-id="${c?.id ?? ""}" data-manual="${si(manual, "1")}" autocomplete="off">
  <label>Nombre <input name="nombre" value="${c?.nombre ?? ""}" maxlength="100" required></label>
  ${campoPesos("valor", "Valor total", c ? miles(c.valor) : "", OBLIGATORIO)}
  <div class="grid"><label>Cuotas <input type="number" inputmode="numeric" name="cuotas" value="${c?.cuotas ?? 1}" min="1" max="${dom.MAX_CUOTAS}" required></label>
  <label>Fecha de compra <input type="date" name="fecha" value="${c?.fecha ?? hoy}" required></label></div>
  <label><input type="checkbox" name="sinInteres"${marcado(c ? c.sinInteres : true)}> Sin interés</label>
  <label>Notas <textarea name="notas" rows="2" maxlength="500">${c?.notas ?? ""}</textarea></label>${AVISO}<button>Guardar</button></form></article>
<article><h2>Así quedaría</h2><div id="simulacion">${simulacion(d, c)}</div></article></div>`;
}
export function simulacion(d, c) {
  if (!c) return h`<p class="sin-datos">Escribe el valor, las cuotas y la fecha para ver la cuota.</p>`;
  const p = d.conf, tasa = dom.tasaCompra(c, p), cuota = dom.cuotaMensual(c, p);
  return h`<dl class="datos"><dt>Cuota mensual</dt><dd><strong>${pesos(cuota)}</strong></dd><dt>Interés mensual</dt><dd>${tasa ? porcentaje(tasa, 2) : "Sin interés"}</dd><dt>Costo en intereses</dt><dd>${pesos(dom.costoIntereses(c, p))}</dd>
  <dt>Total que pagarás</dt><dd>${pesos(cuota * c.cuotas)}</dd><dt>Primer pago</dt><dd>${fecha(dom.fechaCuota(c, 1, p))}</dd><dt>Último pago</dt><dd>${fecha(dom.fechaCuota(c, c.cuotas, p))}</dd></dl>`;
}

// --- Ahorros -----------------------------------------------------------------
function barraAvance(a) {
  const x = dom.avance(a);
  return h`<progress class="${si(x >= 1, "cumplida")}" value="${x}" max="1" aria-label="Avance de ${a.objetivo}"></progress>
<div><strong>${pesos(dom.ahorrado(a))}</strong> de ${pesos(a.valor)} (${porcentaje(x)}) ${x >= 1 && h`<span class="estado pagado">CUMPLIDO</span>`}</div>`;
}
const plazoVencido = (a, hoy) => dom.finAhorro(a) !== null && dom.finAhorro(a) < hoy && dom.faltaAhorrar(a) > 0;

export function ahorros(d, hoy) {
  const estado = (a) => {
    const prox = dom.proximoAporte(a, hoy), falta = dom.faltaAhorrar(a), fin = dom.finAhorro(a);
    if (dom.esIdea(a)) return h`<small>Sin fecha: no afecta ningún mes</small>`;
    if (plazoVencido(a, hoy)) return h`<small class="alerta">El plazo terminó y faltan ${pesos(falta)}: edítalo y dale más meses</small>`;
    return prox ? h`<small>En ${nombreMes(prox.anio, prox.mes)} toca ${pesos(prox.planeado)} · termina ${fecha(fin)}</small>`
      : h`<small>${falta > 0 && `Faltan ${pesos(falta)} · `}termina ${fecha(fin)}</small>`;
  };
  const ficha = (a) => h`<article><h3>${a.objetivo}</h3>${barraAvance(a)}${estado(a)}<div class="acciones"><a role="button" href="#/ahorros/${a.id}" aria-label="Aportar a ${a.objetivo}">Aportar</a>
    <a role="button" class="outline" href="#/ahorros/${a.id}/editar" aria-label="Editar ${a.objetivo}">Editar</a></div></article>`;
  const programados = d.ahorros.filter((a) => !dom.esIdea(a)), ideas = d.ahorros.filter(dom.esIdea);
  return h`<header class="titulo"><h1>${medalla("ahorros")}Ahorros</h1><div class="acciones"><a role="button" href="#/ahorros/nuevo">Nuevo ahorro</a></div></header>
<h2>Programados</h2>${programados.length ? h`<div class="objetivos">${programados.map(ficha)}</div>` : h`<p class="sin-datos">No tienes ahorros programados.</p>`}
${ideas.length > 0 && h`<h2>Ideas</h2><div class="objetivos">${ideas.map(ficha)}</div>`}`;
}

export function detalleAhorro(d, hoy, a) {
  const prox = dom.proximoAporte(a, hoy), plan = dom.planAhorro(a, hoy), falta = dom.faltaAhorrar(a);
  const aportes = [...a.aportes].sort((x, y) => y.fecha.localeCompare(x.fecha) || y.id - x.id);
  const filaPlan = (x) => h`<tr><td>${nombreMes(x.anio, x.mes)}</td><td class="dinero">${pesos(x.planeado)}</td><td class="dinero">${x.aportado || x.cerrado ? pesos(x.aportado) : "—"}</td></tr>`;
  const fila = (x) => h`<tr id="fap-${x.id}"><td>${fecha(x.fecha)}</td><td class="dinero"><input class="pesos" id="ap-${x.id}" inputmode="numeric" autocomplete="off" value="${miles(x.valor)}" aria-label="Valor del aporte del ${fecha(x.fecha)}" data-cambio="cambiar-aporte" data-id="${a.id}" data-n="${x.id}">
    <button type="button" class="outline secondary quitar" data-clic="quitar-aporte" data-id="${a.id}" data-n="${x.id}" data-confirmar="¿Quitar el aporte de ${pesos(x.valor)} del ${fecha(x.fecha)}?" aria-label="Quitar el aporte del ${fecha(x.fecha)}">✕</button></td></tr>`;
  return h`<p><a href="#/ahorros">← Todos los ahorros</a></p><header class="titulo"><h1>${a.objetivo}</h1><div class="acciones"><a role="button" class="outline" href="#/ahorros/${a.id}/editar">Editar</a>
  <button class="outline peligro" data-clic="borrar-ahorro" data-id="${a.id}" data-confirmar="¿Eliminar «${a.objetivo}» y todos sus aportes? No se puede deshacer.">Eliminar</button></div></header>${AVISO}
<div class="columnas"><article><h2>Aportes</h2><form id="form-aporte" data-enviar="aportar" data-id="${a.id}" autocomplete="off"><div class="grid">${campoPesos("valor", "Valor", "", OBLIGATORIO)}
  <label>Fecha <input type="date" name="fecha" value="${hoy}" required></label></div><button>Registrar aporte</button></form>
  ${aportes.length ? h`<table><tbody>${aportes.map(fila)}</tbody></table>` : h`<p class="sin-datos">Todavía no hay aportes.</p>`}</article>
<article><h2>Avance</h2>${barraAvance(a)}<dl class="datos"><dt>Falta</dt><dd><strong>${pesos(falta)}</strong></dd>
  ${dom.esIdea(a) ? h`<dt>Plazo</dt><dd>Sin definir</dd>` : h`${prox && h`<dt>Toca en ${nombreMes(prox.anio, prox.mes)}</dt><dd>${pesos(prox.planeado)}</dd>`}<dt>Empieza</dt><dd>${fecha(a.inicio)}</dd><dt>Termina</dt><dd>${fecha(dom.finAhorro(a))}</dd>`}</dl>
  ${plazoVencido(a, hoy) && h`<p class="aviso">El plazo terminó y faltan ${pesos(falta)}. Edita el ahorro y dale más meses.</p>`}
  ${plan.length > 0 && h`<h3 class="sub">Plan mes a mes</h3><table><thead><tr><th>Mes</th><th class="dinero">Toca</th><th class="dinero">Aportado</th></tr></thead><tbody>${plan.map(filaPlan)}</tbody></table>
  <p><small>Si un mes aportas menos o más, los siguientes se ajustan solos.</small></p>`}</article></div>`;
}

export function formAhorro(a) {
  return h`<p><a href="${a ? `#/ahorros/${a.id}` : "#/ahorros"}">← Volver</a></p><header class="titulo"><h1>${si(a, "Editar ahorro", "Nuevo ahorro")}</h1></header>
<article><form data-enviar="ahorro" data-id="${a?.id ?? ""}" autocomplete="off"><label>Objetivo <input name="objetivo" value="${a?.objetivo ?? ""}" maxlength="100" required placeholder="Un viaje, un curso…"></label>
  ${campoPesos("valor", "Valor objetivo", a ? miles(a.valor) : "", OBLIGATORIO)}
  <div class="grid"><label>Fecha de inicio <input type="date" name="inicio" value="${a?.inicio ?? ""}"></label><label>Cantidad de meses <input type="number" inputmode="numeric" name="meses" value="${a?.meses ?? ""}" min="1" max="600"></label></div>
  <p><small>Si dejas la fecha o los meses vacíos, queda como idea y no afecta ningún mes.</small></p>${AVISO}<button>Guardar</button></form></article>`;
}

// --- Proyección --------------------------------------------------------------
export function proyeccion(d, p) {
  const conTarjeta = bd.usaTarjeta(d), c = (n) => h`<td class="dinero">${pesos(n)}</td>`;
  const fila = (x) => h`<tr><td><a href="${deMes(x.anio, x.mes)}">${nombreMes(x.anio, x.mes)}</a>${x.estimado && h`<small>estimado</small>`}</td>
    <td class="dinero"><strong class="${si(x.libre < 0, "negativo")}">${pesos(x.libre)}</strong></td>${c(x.ingresos)}${c(x.gastos)}${conTarjeta && c(x.tarjeta)}${c(x.ahorros)}</tr>`;
  return h`<header class="titulo"><h1>${medalla("proyeccion")}Próximos 12 meses</h1></header><section class="resumen">
  ${conTarjeta && h`<article><small>Terminas de pagar la tarjeta</small><strong>${p.fin ? fecha(p.fin) : "No debes nada"}</strong></article><article><small>Deuda de la tarjeta</small><strong>${pesos(p.deuda)}</strong></article>`}
  <article><small>Menos dinero libre: ${nombreMes(p.ajustado.anio, p.ajustado.mes)}</small><strong class="${si(p.ajustado.libre < 0, "negativo")}">${pesos(p.ajustado.libre)}</strong></article></section>
<article><h2>Dinero libre por mes</h2><div class="lienzo"><canvas id="grafica-libre" role="img" aria-label="Dinero libre de cada mes; los valores están en la tabla"></canvas></div></article>
<article><h2>Ingresos y en qué se van</h2><div class="lienzo"><canvas id="grafica-gastos" role="img" aria-label="Ingresos, gastos, tarjeta y ahorros de cada mes; los valores están en la tabla"></canvas></div></article>
<article><h2>Detalle</h2><div class="ancha" tabindex="0" role="region" aria-label="Detalle por mes"><table><thead><tr><th>Mes</th><th class="dinero">Libre</th><th class="dinero">Ingresos</th><th class="dinero">Gastos</th>${conTarjeta && h`<th class="dinero">Tarjeta</th>`}<th class="dinero">Ahorros</th></tr></thead>
  <tbody>${p.meses.map(fila)}</tbody></table></div><p><small>Los meses estimados repiten los ingresos y gastos del último mes creado.</small></p></article>`;
}

// --- Ajustes -----------------------------------------------------------------
function filaCategoria(c) {
  return h`<form class="categoria" id="cat-${c.id}" data-enviar="categoria" data-id="${c.id}" autocomplete="off"><small>${bd.TIPOS[c.tipo]}</small><input name="nombre" value="${c.nombre}" maxlength="50" required aria-label="Nombre">
    <input class="dinero-form" name="valor" value="${miles(c.valor)}" inputmode="numeric" aria-label="Valor de ${c.nombre}"><button class="outline">${si(c.activa, "Guardar", "Volver a usar")}</button>
    ${c.activa && h`<button type="button" class="outline peligro" data-clic="eliminar-categoria" data-id="${c.id}" data-confirmar="¿Eliminar «${c.nombre}» desde este mes en adelante? Los meses anteriores no cambian.">Eliminar</button>`}</form>`;
}

export function ajustes(d, hoy, { imagen = null, instalar, instalada, guia }) {
  const ingresos = bd.ingresosFijos(d), viejas = d.categorias.filter((c) => !c.activa), conTarjeta = bd.usaTarjeta(d);
  const activas = [...ingresos, ...d.categorias.filter((c) => c.activa && c.tipo !== "ingreso")];
  const nombre = Object.fromEntries(d.categorias.map((c) => [c.id, c.nombre]));
  const cambios = [...d.cambios].sort((a, b) => dom.clave(a.anio, a.mes).localeCompare(dom.clave(b.anio, b.mes)));
  // al pasar de mensual a quincenal se propone la mitad; al revés, la suma
  const sueldo = ingresos.filter((c) => c.pago !== null).reduce((s, c) => s + (d.meses[hoy.slice(0, 7)]?.mov[c.id] ?? c.valor), 0);
  const propuesto = (tipo) => (tipo === bd.frecuencia(d.conf) ? null : sueldo ? miles(tipo === "quincenal" ? sueldo / 2 : sueldo) : "");
  const filaCambio = (x) => h`<tr id="cs-${x.id}"><td>${nombre[x.cat]}<small>desde las cuentas de ${nombreMes(x.anio, x.mes)}</small></td>
    <td class="dinero">${pesos(x.valor)} ${equis("eliminar-cambio", x.id, "el cambio", `¿Eliminar este cambio? Los meses desde ${nombreMes(x.anio, x.mes)} vuelven al valor anterior.`)}</td></tr>`;
  return h`<header class="titulo"><h1>${medalla("configuracion")}Ajustes</h1></header>${AVISO}
<article id="diseno"><h2>Diseño</h2>${opcionesTema(d.tema)}
  <h3 class="sub">Tu imagen en el inicio</h3>${imagen && h`<img class="mi-imagen" src="${imagen.datos}" alt="La imagen que elegiste">
  <label>Parte que se ve <select id="lado-imagen" data-cambio="lado-imagen">${Object.entries(LADOS).map(([k, t]) => h`<option value="${k}"${elegido(k === imagen.lado)}>${t}</option>`)}</select></label>`}
  <div class="acciones"><label class="archivo boton">${imagen ? "Cambiar imagen" : "Elegir imagen"}<input type="file" data-cambio="imagen" accept="image/*"></label>
  ${imagen && h`<button type="button" class="outline secondary" data-clic="quitar-imagen">Quitar</button>`}</div>
  <p><small>Se guarda solo en este dispositivo y sirve con cualquier diseño. No va en las copias.</small></p></article>
<article id="salario"><h2>Salario</h2><form id="form-salario" data-enviar="salario" autocomplete="off">${camposSalario(d.conf, hoy, propuesto)}<p><small>Si cambias entre mensual y quincenal, se aplica desde los próximos pagos. Los meses anteriores no cambian.</small></p><button class="outline">Guardar</button></form>
  <h3 class="sub">Me aumentaron o cambié de trabajo</h3><p><small>El valor nuevo se pone en todos los meses desde ese pago en adelante; los anteriores no cambian. ${d.conf.pagos.length === 2 && "Registra el cambio en cada quincena. "}${d.conf.pagos.map((x) => `${preguntaPago(x.dia, x.adelanto, hoy).ejemplo} `)}</small></p>
  ${cambios.length > 0 && h`<table><tbody>${cambios.map(filaCambio)}</tbody></table>`}
  ${ingresos.length ? h`<form class="cambio-salario" id="form-cambio" data-enviar="cambio-salario" autocomplete="off"><label>Ingreso <select name="cat">${ingresos.map((c) => h`<option value="${c.id}">${c.nombre}</option>`)}</select></label>
    <label>Primer pago con el valor nuevo <input type="date" name="fecha" required></label>${campoPesos("valor", "Cuánto te llegará en ese pago", "", OBLIGATORIO)}<button>Guardar cambio</button></form>` : h`<p>Primero agrega un ingreso abajo.</p>`}</article>
<article id="fijos"><h2>Ingresos y gastos fijos</h2><p><small>Los que se repiten cada mes. Se usan al crear un mes si el anterior no los tiene. Para cambiar un mes ya creado, edítalo en ese mes.</small></p>${activas.map(filaCategoria)}
  <h3 class="sub">Agregar</h3><form class="categoria" id="cat-nueva" data-enviar="categoria" autocomplete="off"><select name="tipo" aria-label="Tipo">${Object.entries(bd.TIPOS).map(([k, t]) => h`<option value="${k}"${elegido(k === "gasto_fijo")}>${t}</option>`)}</select>
  <input name="nombre" maxlength="50" required placeholder="Nombre" aria-label="Nombre nuevo"><input class="dinero-form" name="valor" inputmode="numeric" placeholder="Valor" aria-label="Valor"><button>Agregar</button></form>
  ${viejas.length > 0 && h`<details id="viejas"><summary>Eliminados que siguen en meses anteriores</summary>${viejas.map(filaCategoria)}</details>`}</article>
<article id="tarjeta"><h2>Tarjeta de crédito</h2><form id="form-tarjeta" data-enviar="tarjeta" autocomplete="off">${casillaTarjeta(conTarjeta)}
  <fieldset id="datos-tarjeta"${!conTarjeta && h` hidden disabled`}>${camposTarjeta(d.conf)}<p><small>Estos cambios recalculan todas las compras. Los pagos registrados no cambian.</small></p></fieldset><button>Guardar</button></form></article>
<article id="copias"><h2>Copias</h2><p>Tus cuentas viven solo en este dispositivo: si lo pierdes o borras los datos del navegador, se pierden. Guarda una copia en tu correo, Drive o computador de vez en cuando.</p>
  <p><small>${d.ultimaCopia ? `Última copia: ${fecha(d.ultimaCopia)}.` : "Todavía no has guardado ninguna."} El archivo no tiene contraseña: guárdalo donde solo lo veas tú.</small></p>
  <div class="acciones"><button data-clic="copia">Guardar copia</button><label class="archivo boton">Recuperar una copia<input type="file" data-cambio="restaurar" accept=".json,application/json"></label></div></article>
<article id="instalar"><h2>Instalar</h2>${instalada ? h`<p class="exito">Ya la estás usando como app instalada.</p>` : instalar ? h`<p>Te queda en la pantalla de inicio y funciona sin internet.</p><button data-clic="instalar">Instalar la app</button>` : h`<p>${guia}</p>`}</article>
<article id="borrar"><h2>Empezar de cero</h2><p>Borra todas las cuentas de este dispositivo.</p><button class="outline peligro" data-clic="borrar-todo" data-confirmar="¿Borrar TODAS tus cuentas de este dispositivo? Solo podrás recuperarlas con una copia.">Borrar todo</button></article>`;
}
export const noExiste = () => h`<article class="vacio"><p>Eso ya no existe.</p><a role="button" href="#/">Ir al inicio</a></article>`;
