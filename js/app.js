// Une los datos guardados, las pantallas y lo que hace la persona.
import * as bd from "./datos.js";
import { adelantoHasta, clave, iso, partes, proximoSalario, sugerirSinInteres } from "./dominio.js";
import { Aviso, leerFecha, leerPesos, miles, nombreMes, puntuar } from "./formato.js";
import { cambiarImagen, cambiarLado, leerImagen, ponerImagen, quitarImagen } from "./imagen.js";
import * as v from "./vistas.js";

const LLAVE = "cuentas";
const principal = document.querySelector("main"), menu = document.querySelector("nav.menu");
const ahora = () => { const f = new Date(); return iso(f.getFullYear(), f.getMonth() + 1, f.getDate()); };
let hoy = ahora();

// --- Guardado en el dispositivo ----------------------------------------------
let d = null, danado = false; // d es null hasta terminar la bienvenida
let temaBienvenida = "mascotas-todos";
function cargar() {
  const t = localStorage.getItem(LLAVE);
  danado = false;
  try { d = t ? bd.leerCopia(t) : null; } catch (e) { console.error(e); d = null; danado = true; }
}
function guardar(nuevo) {
  try { localStorage.setItem(LLAVE, JSON.stringify(nuevo)); } catch { throw new Aviso("No se pudo guardar: el dispositivo no tiene espacio o el navegador está en modo privado."); }
  d = nuevo;
}
/** Aplica el cambio sobre una copia: si algo falla, las cuentas quedan como estaban. */
function cambiar(f) {
  const copia = structuredClone(d), r = f(copia);
  guardar(copia);
  return r;
}

// --- Pantallas ---------------------------------------------------------------
const ruta = () => location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
function mesVisto() {
  const [s, a, m] = ruta(), [anio, mes] = [Number(a), Number(m)];
  return s === "mes" && anio >= 2000 && anio <= 2100 && mes >= 1 && mes <= 12 ? [anio, mes] : partes(hoy).slice(0, 2);
}
const esMesActual = () => mesVisto().join() === partes(hoy).slice(0, 2).join();
const enInicio = () => ["mes", undefined].includes(ruta()[0]);
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let avisoInstalar = null;
const GUIA = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/mac/i.test(navigator.platform) && navigator.maxTouchPoints > 1)
  ? "Abre esta página en Safari, toca el botón Compartir y elige «Agregar a pantalla de inicio»."
  : "En el menú de tu navegador elige «Instalar app» o «Agregar a pantalla de inicio». Funciona en Chrome y Edge.";
const dias = (f) => (Date.parse(hoy) - Date.parse(f)) / 864e5;

function vista() {
  if (!d) return ["", v.bienvenida(bd.nuevo(hoy).conf, temaBienvenida, hoy)];
  const [seccion = "inicio", x, y] = ruta();
  const uno = (lista) => lista.find((c) => c.id === Number(x));
  if (seccion === "calendario") return ["calendario", v.calendario(d, hoy, verDias)];
  if (seccion === "tarjeta") {
    if (!x || x === "ver") return ["tarjeta", v.tarjeta(d, hoy, verTarjeta)];
    if (x === "nueva") return ["tarjeta", v.formCompra(d, hoy)];
    const c = uno(d.compras);
    return ["tarjeta", !c ? v.noExiste() : y === "editar" ? v.formCompra(d, hoy, c) : v.detalleCompra(d, hoy, c)];
  }
  if (seccion === "ahorros") {
    if (!x) return ["ahorros", v.planes(d, hoy, verPlan)];
    if (x === "nuevo") return ["ahorros", v.formAhorro()];
    const a = uno(d.ahorros);
    return ["ahorros", !a ? v.noExiste() : y === "editar" ? v.formAhorro(a) : v.detalleAhorro(d, hoy, a)];
  }
  if (seccion === "deudas") { // comparte lugar en el menú con los ahorros
    if (!x) return ["ahorros", v.planes(d, hoy, { ...verPlan, deudas: true })];
    if (x === "nueva") return ["ahorros", v.formDeuda(hoy)];
    const a = uno(d.deudas);
    return ["ahorros", !a ? v.noExiste() : y === "editar" ? v.formDeuda(hoy, a) : v.detalleDeuda(d, hoy, a)];
  }
  if (seccion === "proyeccion") return ["proyeccion", v.proyeccion(d, hoy, verFuturo)];
  if (seccion === "ajustes") return ["ajustes", v.ajustes(d, hoy, { instalar: !!avisoInstalar, instalada: instalada(), guia: GUIA, imagen: leerImagen(), parte: x })];
  const recordar = dias(d.ultimaCopia ?? d.creado) >= (d.ultimaCopia ? 30 : 3);
  const [anio, m] = mesVisto(), avisos = esMesActual() ? { recordar, instalar: !instalada() && !recordar && innerWidth < 800 } : {};
  return ["inicio", v.inicio(d, hoy, anio, m, { cara: verCara, parte: verParte, diaReloj, pago: verPago, ...avisos })];
}

let verTarjeta = { paso: 0, elegida: null }; // el control de los meses y la compra que se está viendo en Tarjeta
let verPlan = { elegido: null, paso: null }; // el frasco que se está viendo en Planes y el valor que se prueba
const SIN_PRUEBA = { elegido: 0, valor: 0, cuotas: 6, sinInteres: false };
let verFuturo = SIN_PRUEBA; // el mes que se está viendo en las montañas y la compra que se prueba
let verParte = "libre"; // la parte del círculo de Inicio que se está viendo; se conserva al cambiar de mes
let verCara = "plata"; // la cara del círculo de Inicio: "plata" o "dias"

// --- Lo que se está viendo en Calendario y en el reloj ----------------------------
let verDias = { dia: null, visto: 0, cara: "calendario" }; // el día tocado en Calendario (null = según hoy), a cuántos meses de hoy y si se ve la gráfica
let verPago = null; // con pago quincenal: 0 o 1, o "mes"; null = el de hoy o, en otro mes, todo el mes
let diaReloj = null; // el día elegido en el reloj; null = hoy o, en otro mes, ninguno
const volverAHoy = () => { verDias = { dia: null, visto: 0, cara: "calendario" }; diaReloj = null; verPago = null; };

function ponerTema(tema) {
  const raiz = document.documentElement;
  raiz.dataset.tema = tema;
  raiz.dataset.theme = ["dulce", "mascotas-perro"].includes(tema) ? "light" : "dark";
  document.querySelector("meta[name=theme-color]").content = getComputedStyle(raiz).getPropertyValue("--noche").trim();
}

/** Cambia solo lo distinto, para no perder el foco, lo que se está escribiendo ni las secciones abiertas. */
function actualizar(viejo, nuevo) {
  const a = [...viejo.childNodes], b = [...nuevo.childNodes];
  b.forEach((n, i) => {
    const o = a[i];
    if (!o) return void viejo.append(n);
    if (o.nodeName !== n.nodeName || o.id !== n.id) return void o.replaceWith(n);
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    if (o.id === "aviso") return;
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name) && name !== "open") o.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) {
      if (o.getAttribute(name) === value) continue;
      o.setAttribute(name, value);
      if (name === "value" && o.matches("input")) o.value = value;
    }
    if (o.type === "checkbox" && o.dataset.cambio !== undefined) o.checked = n.hasAttribute("checked");
    if (o.nodeName !== "TEXTAREA") actualizar(o, n);
  });
  a.slice(b.length).forEach((n) => n.remove());
}

const abiertas = new Set(JSON.parse(sessionStorage.getItem("abiertas") || "[]"));
function pintar(entera = true) {
  const [seccion, html] = vista();
  menu.hidden = !d;
  menu.innerHTML = d ? String(v.menu(d, seccion)) : "";
  ponerTema(d?.tema ?? temaBienvenida);
  if (entera) principal.innerHTML = String(html);
  else { const t = document.createElement("main"); t.innerHTML = String(html); actualizar(principal, t); }
  principal.querySelectorAll("details.desplegable").forEach((x) => {
    x.open = abiertas.has(x.id);
  });
  const titulo = principal.querySelector("h1")?.textContent;
  document.title = titulo && seccion !== "inicio" ? `${titulo} · Cuentas` : "Cuentas";
  if (danado) avisar("No se pudieron leer las cuentas guardadas en este dispositivo. No se ha borrado nada: recupera tu última copia.");
}
document.addEventListener("toggle", (e) => {
  if (!e.target.matches?.("details.desplegable") || !e.target.isConnected) return;
  const x = e.target;
  if (x.open) abiertas.add(x.id); else abiertas.delete(x.id);
  sessionStorage.setItem("abiertas", JSON.stringify([...abiertas]));
}, true);

function navegar() {
  volverAHoy();
  if (!enInicio()) { verParte = "libre"; verCara = "plata"; }
  if (!["ahorros", "deudas"].includes(ruta()[0])) verPlan = { elegido: null, paso: null };
  if (ruta()[0] !== "proyeccion") verFuturo = SIN_PRUEBA;
  if (ruta()[0] !== "tarjeta") verTarjeta = { paso: 0, elegida: null };
  if (ruta()[0] === "anotar") { // acceso directo desde el ícono de la app
    history.replaceState(null, "", "#/");
    pintar();
    if (d) abrirHoja(hoy);
    return;
  }
  pintar();
  const [seccion, parte] = ruta(), destino = seccion === "ajustes" && parte && v.pestanaDe(parte) !== parte && document.getElementById(parte);
  if (destino) destino.scrollIntoView(); else scrollTo(0, 0);
}
const ir = (r) => { if (location.hash === r) navegar(); else location.hash = r; };
addEventListener("hashchange", navegar);
ponerImagen();

// --- Mensajes ----------------------------------------------------------------
const exito = document.getElementById("exito");
let reloj;
function celebrar(t) { exito.textContent = t; clearTimeout(reloj); reloj = setTimeout(() => { exito.textContent = ""; }, 2500); }
function avisar(t, cerca) {
  const p = cerca?.querySelector("#aviso") ?? document.getElementById("aviso");
  if (!p) { if (t) alert(t); return; }
  p.textContent = t;
  if (t) p.scrollIntoView({ block: "center" });
}

// --- Lo que se puede hacer ---------------------------------------------------
// Cada acción recibe el elemento. Si devuelve false, no hace falta volver a pintar.
const enMes = (f, ...x) => cambiar((c) => f(c, ...mesVisto(), ...x));
const campos = (form) => Object.fromEntries(new FormData(form));

// --- Hoja para anotar gastos e ingresos del día a día ------------------------
const hoja = document.getElementById("hoja");
function abrirHoja(fecha, x = null, cat = null) {
  hoja.innerHTML = String(v.hojaAnotar(fecha, bd.usaTarjeta(d), x, cat));
  if (!hoja.open) hoja.showModal();
  hoja.querySelector("[name=valor]").focus();
}
hoja.addEventListener("click", (e) => { if (e.target === hoja) hoja.close(); }); // tocar fuera la cierra
// El teclado del celular tapa la parte de abajo: la hoja sube para que «Cargar» siempre se vea
function sobreTeclado() {
  const p = window.visualViewport;
  hoja.style.setProperty("--teclado", `${p.scale > 1.01 ? 0 : Math.max(0, Math.round(innerHeight - p.height - p.offsetTop))}px`);
}
for (const cuando of ["resize", "scroll"]) window.visualViewport?.addEventListener(cuando, sobreTeclado);
/** Lo anotado con ese id y su mes: si no tiene día, la hoja muestra el día 1 de su mes. */
function anotado(n) {
  for (const [k, fila] of Object.entries(d.meses)) { const x = fila.extras.find((y) => y.id === Number(n)); if (x) return [x, x.fecha ?? `${k}-01`]; }
  return [];
}

const CAMBIOS = { // al modificar un campo
  movimiento: (e) => enMes(bd.guardarMovimiento, e.dataset.id, e.value),
  sobrante: (e) => enMes(bd.corregirSobrante, e.value, hoy),
  extra: (e) => enMes(bd.cambiarExtra, e.dataset.id, e.value),
  "fecha-salario": (e) => enMes(bd.guardarFechaSalario, Number(e.dataset.n), e.value),
  cuota: (e) => cambiar((c) => bd.marcarCuota(c, e.dataset.id, Number(e.dataset.n), e.checked)),
  aporte: (e) => cambiar((c) => bd.marcarAporte(c, e.dataset.id, ...mesVisto(), e.checked, hoy)),
  "valor-aporte": (e) => cambiar((c) => bd.ponerAporte(c, e.dataset.id, ...mesVisto(), leerPesos(e.value), hoy)),
  "valor-pagado": (e) => cambiar((c) => bd.valorPagado(c, e.dataset.id, Number(e.dataset.n), e.value)),
  "cambiar-aporte": (e) => cambiar((c) => bd.cambiarAporte(c, e.dataset.id, e.dataset.n, e.value)),
  "pago-deuda": (e) => cambiar((c) => bd.marcarPagoDeuda(c, e.dataset.id, ...mesVisto(), e.checked, hoy)),
  "valor-pago-deuda": (e) => cambiar((c) => bd.ponerPagoDeuda(c, e.dataset.id, ...mesVisto(), leerPesos(e.value), hoy)),
  "cambiar-pago-deuda": (e) => cambiar((c) => bd.cambiarPagoDeuda(c, e.dataset.id, e.dataset.n, e.value)),
  tema: (e) => {
    if (d) cambiar((c) => { c.tema = e.value; }); else temaBienvenida = e.value;
    ponerTema(e.value);
    return false;
  },
  imagen: async (e) => {
    const archivo = e.files[0];
    if (!archivo) return false;
    try { await cambiarImagen(archivo); } finally { e.value = ""; }
    ponerImagen();
    celebrar("Imagen puesta en el inicio");
  },
  "lado-imagen": (e) => { cambiarLado(e.value); ponerImagen(); },
  "prueba-sin": (e) => { verFuturo = { ...verFuturo, sinInteres: e.checked }; },
  frecuencia: (e) => { e.form.querySelectorAll("[data-frecuencia]").forEach((g) => { g.hidden = g.disabled = g.dataset.frecuencia !== e.value; }); return false; },
  conTarjeta: (e) => { const f = document.getElementById("datos-tarjeta"); f.hidden = f.disabled = !e.checked; return false; },
  restaurar: async (e) => {
    const archivo = e.files[0];
    if (!archivo) return false;
    const grande = archivo.size > 5e6, contenido = grande ? "" : await archivo.text();
    e.value = "";
    if (grande) throw new Aviso("Ese archivo es demasiado grande para ser una copia de Cuentas");
    const nueva = bd.leerCopia(contenido);
    if (d && !confirm("¿Reemplazar las cuentas de este dispositivo por las de la copia?")) return false;
    bd.pagarAutomatico(nueva, hoy);
    guardar(nueva);
    danado = false;
    ir("#/");
    celebrar("Copia recuperada");
    return false;
  },
};
const ENVIOS = { // al enviar un formulario
  empezar: (f) => {
    const nueva = bd.empezar(f, hoy);
    if (danado && !confirm("Hay cuentas guardadas que no se pudieron leer. ¿Borrarlas y empezar de nuevo?")) return false;
    guardar(nueva);
    danado = false;
    navigator.storage?.persist?.();
    ir("#/");
    return false;
  },
  anotar: (f, form) => {
    const conTarjeta = f.tipo === "gasto" && f.origen === "tarjeta", datos = { ...f, cat: f[`cat-${f.tipo}`] };
    cambiar((c) => (conTarjeta ? bd.anotarConTarjeta : bd.anotar)(c, form.dataset.id, datos));
    hoja.close();
    celebrar(conTarjeta ? "Gasto cargado a la tarjeta" : form.dataset.id ? "Cambio guardado" : f.tipo === "ingreso" ? "Ingreso anotado" : "Gasto anotado");
  },
  compra: (f, form) => { ir(`#/tarjeta/${cambiar((c) => bd.guardarCompra(c, form.dataset.id, f))}`); celebrar("Compra guardada"); return false; },
  ahorro: (f, form) => { const n = cambiar((c) => bd.guardarAhorro(c, form.dataset.id, f)); verPlan = { elegido: `a${n}`, paso: null }; ir(`#/ahorros/${n}`); celebrar("Ahorro guardado"); return false; },
  aportar: (f, form) => { cambiar((c) => bd.aportar(c, form.dataset.id, f)); form.reset(); celebrar("Aporte registrado"); },
  deuda: (f, form) => { const n = cambiar((c) => bd.guardarDeuda(c, form.dataset.id, f)); verPlan = { elegido: `d${n}`, paso: null }; ir(`#/deudas/${n}`); celebrar("Deuda guardada"); return false; },
  "pagar-deuda": (f, form) => { cambiar((c) => bd.pagarDeuda(c, form.dataset.id, f)); form.reset(); celebrar("Pago registrado"); },
  salario: (f) => { cambiar((c) => bd.guardarSalario(c, f, hoy)); celebrar("Cambios guardados"); },
  fijo: (f, form) => {
    cambiar((c) => bd.guardarFijo(c, form.dataset.id, f));
    const fila = form.closest("details");
    if (fila) fila.open = false;
    if (!form.dataset.id) form.reset();
    celebrar("Cambios guardados");
  },
  tarjeta: (f) => { cambiar((c) => bd.guardarTarjeta(c, f, hoy)); celebrar("Cambios guardados"); },
};
function descargarCopia() {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ ...d, ultimaCopia: hoy })], { type: "application/json" }));
  Object.assign(document.createElement("a"), { href: url, download: `cuentas-${hoy}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  cambiar((c) => { c.ultimaCopia = hoy; });
  celebrar("Copia guardada en Descargas");
}
const CLICS = { // al tocar un botón
  "crear-mes": () => enMes(bd.crearMes),
  "ver-dia": (e) => { // en la gráfica abre el detalle de ese día (o lo cierra si ya se está viendo); en el calendario su semana siempre está a la vista
    const lista = document.getElementById("dia-calendario"), abrir = e.getAttribute("aria-pressed") !== "true" || !lista?.open;
    verDias = { ...verDias, dia: Number(e.dataset.n) };
    if (lista) lista.open = abrir;
  },
  "dia-reloj": (e) => { verReloj(Number(e.dataset.n)); return false; },
  "cara-calendario": (e) => { verDias = { ...verDias, cara: e.dataset.cara }; },
  "mover-mes": (e) => { verDias = { ...verDias, dia: null, visto: Number(e.dataset.n) }; },
  monte: (e) => { verMonte(Number(e.dataset.n)); document.getElementById("montes").scrollIntoView({ block: "nearest" }); return false; },
  "cuotas-prueba": (e) => { verFuturo = { ...verFuturo, cuotas: Number(e.dataset.n) }; },
  "ver-plan": (e) => { verPlan = { elegido: e.dataset.plan, paso: null }; },
  abonar: (e) => {
    const plan = e.dataset.plan, deuda = plan[0] === "d", datos = { valor: e.dataset.valor, fecha: hoy };
    cambiar((c) => (deuda ? bd.pagarDeuda : bd.aportar)(c, plan.slice(1), datos));
    verPlan = { elegido: plan, paso: null };
    celebrar(deuda ? "Pago registrado" : "Aporte registrado");
  },
  "ver-compra": (e) => { verTarjeta = { ...verTarjeta, elegida: Number(e.dataset.id) }; },
  "parte-mes": (e) => { // si la lista queda fuera de la pantalla, sube la página para que se vea
    verParte = e.dataset.parte;
    pintar(false);
    if (verParte !== "libre" && document.getElementById("detalle-mes").getBoundingClientRect().top > innerHeight * 0.7)
      document.getElementById("resumen").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    return false;
  },
  "ver-pago": (e) => { verPago = e.dataset.n === "mes" ? "mes" : Number(e.dataset.n); verParte = "libre"; },
  "cara-inicio": (e) => { verCara = e.dataset.cara; diaReloj = null; },
  "ir-parte": (e) => { // abre la lista de un pago en el mes al que pertenece
    verCara = "plata";
    verParte = e.dataset.parte;
    if (e.dataset.ruta !== `#/mes/${mesVisto().join("/")}`) { ir(e.dataset.ruta); return false; }
    pintar(false);
    document.getElementById("resumen").scrollIntoView({ block: "start" });
    return false;
  },
  abrir: (e) => { // abre una sección plegable y la deja a la vista
    const x = document.getElementById(e.dataset.id);
    if (!x) return false;
    x.open = true;
    x.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    x.querySelector("summary").focus({ preventScroll: true });
    return false;
  },
  "eliminar-categoria": (e) => cambiar((c) => bd.eliminarCategoria(c, e.dataset.id, ...mesVisto())),
  "eliminar-extra": (e) => enMes(bd.eliminarExtra, e.dataset.id),
  "eliminar-cambio": (e) => cambiar((c) => bd.eliminarCambio(c, e.dataset.id)),
  "sobrante-calculado": (e) => enMes(bd.corregirSobrante, e.dataset.valor, hoy),
  "perdonar-falta": (e) => cambiar((c) => bd.perdonarFalta(c, e.dataset.id, Number(e.dataset.n))),
  vencidas: () => cambiar((c) => bd.pagarVencidas(c, hoy)),
  anotar: (e) => { abrirHoja(e.dataset.fecha || v.fechaParaAnotar(hoy, ...mesVisto()), null, e.dataset.cat); return false; },
  "editar-anotado": (e) => { const [x, f] = anotado(e.dataset.id); if (x) abrirHoja(f, x); return false; },
  "cerrar-hoja": () => { hoja.close(); return false; },
  "eliminar-anotado": (e) => { cambiar((c) => bd.eliminarAnotado(c, e.dataset.id)); hoja.close(); },
  rapido: (e) => { // pone el número (cuotas, meses) y recalcula la vista en vivo
    const campo = e.form.elements[e.dataset.campo];
    campo.value = e.dataset.n;
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    return false;
  },
  "borrar-compra": (e) => { cambiar((c) => bd.borrarCompra(c, e.dataset.id)); ir("#/tarjeta"); return false; },
  "borrar-ahorro": (e) => { cambiar((c) => bd.borrarAhorro(c, e.dataset.id)); ir("#/ahorros"); return false; },
  "quitar-aporte": (e) => cambiar((c) => bd.quitarAporte(c, e.dataset.id, e.dataset.n)),
  "borrar-deuda": (e) => { cambiar((c) => bd.borrarDeuda(c, e.dataset.id)); ir("#/ahorros"); return false; },
  "quitar-pago-deuda": (e) => cambiar((c) => bd.quitarPagoDeuda(c, e.dataset.id, e.dataset.n)),
  "borrar-todo": () => { localStorage.removeItem(LLAVE); quitarImagen(); ponerImagen(); d = null; ir("#/"); return false; },
  copia: async () => {
    // .txt y no .json: Chrome en Android no deja compartir archivos .json
    const archivo = new File([JSON.stringify({ ...d, ultimaCopia: hoy })], `cuentas-${hoy}.txt`, { type: "text/plain" });
    if (!(navigator.maxTouchPoints > 0 && navigator.canShare?.({ files: [archivo] }))) return descargarCopia();
    try { await navigator.share({ files: [archivo] }); } catch (e) {
      if (e.name === "AbortError") return false; // la persona cerró el menú
      console.error(e);
      return descargarCopia();
    }
    cambiar((c) => { c.ultimaCopia = hoy; });
    celebrar("Copia creada");
  },
  "descargar-copia": () => descargarCopia(),
  "quitar-imagen": () => { quitarImagen(); ponerImagen(); },
  instalar: async () => { const p = avisoInstalar; avisoInstalar = null; await p.prompt(); },
};

async function hacer(accion, elemento, cerca) {
  avisar("", cerca);
  try {
    if ((await accion()) !== false) pintar(false);
  } catch (e) {
    if (!(e instanceof Aviso)) console.error(e);
    avisar(e instanceof Aviso ? e.message : "Algo falló y no se guardó el cambio. Vuelve a abrir la app e inténtalo de nuevo.", cerca);
    if (elemento?.type === "checkbox") elemento.checked = !elemento.checked;
  }
}

document.addEventListener("change", (ev) => {
  const e = ev.target, f = CAMBIOS[e.dataset.cambio];
  if (e.type === "checkbox" && !e.checked && e.dataset.desmarcar && !confirm(e.dataset.desmarcar)) { e.checked = true; return; }
  if (f) hacer(() => f(e), e);
  // separadores de miles al terminar de escribir
  if (e.matches("input.pesos, input.dinero-form") && e.value) try { e.value = miles(leerPesos(e.value)); } catch { /* el aviso sale al guardar */ }
});
document.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const form = ev.target, f = ENVIOS[form.dataset.enviar];
  if (f) hacer(() => f(campos(form), form), null, form);
});
document.addEventListener("click", (ev) => {
  const e = ev.target.closest("[data-clic]");
  if (e && (!e.dataset.confirmar || confirm(e.dataset.confirmar))) hacer(() => CLICS[e.dataset.clic](e));
});
// Los controles de Tarjeta (los meses), Planes (el valor al mes) y Futuro (el valor de la compra): la pantalla cambia mientras se mueven
document.addEventListener("input", (ev) => {
  const cual = ev.target.dataset.mover, paso = Number(ev.target.value);
  if (cual === "tarjeta") verTarjeta = { ...verTarjeta, paso };
  else if (cual === "plan") verPlan = { ...verPlan, paso };
  else if (cual === "compra") verFuturo = { ...verFuturo, valor: v.PRECIOS[paso] };
  else if (cual === "precio") {
    let valor = 0;
    try { valor = leerPesos(ev.target.value); } catch { /* aún no es un número */ }
    verFuturo = { ...verFuturo, valor };
  }
  else return;
  pintar(false);
});
// El reloj del inicio: se toca un día o se arrastra el dedo por el borde. El centro no cuenta, para poder bajar la página desde ahí.
function verReloj(dia) {
  const nuevo = !dia || (esMesActual() && dia === Number(hoy.slice(8))) ? null : dia;
  if (nuevo === diaReloj) return;
  diaReloj = nuevo;
  pintar(false);
}
let girando = false;
function girar(ev) {
  const x = document.getElementById("reloj"), r = x.getBoundingClientRect();
  verReloj(v.diaEnReloj(ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2, Number(x.dataset.cantidad)));
}
document.addEventListener("pointerdown", (ev) => { if (ev.button === 0 && ev.target.matches?.(".reloj .zona")) { girando = true; ev.target.setPointerCapture(ev.pointerId); girar(ev); } });
document.addEventListener("pointermove", (ev) => { if (girando && document.getElementById("reloj")) girar(ev); });
for (const fin of ["pointerup", "pointercancel"]) document.addEventListener(fin, () => { girando = false; });
// La gráfica de Calendario: se toca un día o se arrastra el dedo de lado; hacia abajo baja la página.
let midiendo = false;
function medir(ev) {
  const x = document.getElementById("barras"), r = x.getBoundingClientRect(), dia = v.diaEnBarras((ev.clientX - r.left) / r.width, Number(x.dataset.cantidad));
  if (dia === verDias.dia) return;
  verDias = { ...verDias, dia };
  pintar(false);
}
document.addEventListener("pointerdown", (ev) => { const x = ev.button === 0 && ev.target.closest?.("#barras"); if (x) { midiendo = true; x.setPointerCapture(ev.pointerId); medir(ev); } });
document.addEventListener("pointermove", (ev) => { if (midiendo && document.getElementById("barras")) medir(ev); });
for (const fin of ["pointerup", "pointercancel"]) document.addEventListener(fin, () => { midiendo = false; });
// Las montañas de Futuro: se toca un mes o se arrastra el dedo de lado; hacia abajo baja la página.
function verMonte(elegido) {
  if (elegido === verFuturo.elegido) return;
  verFuturo = { ...verFuturo, elegido };
  pintar(false);
}
let caminando = false;
function caminar(ev) { const r = document.getElementById("montes").getBoundingClientRect(); verMonte(v.mesEnMonte((ev.clientX - r.left) / r.width)); }
document.addEventListener("pointerdown", (ev) => { if (ev.button === 0 && ev.target.matches?.("#montes .zona")) { caminando = true; ev.target.setPointerCapture(ev.pointerId); caminar(ev); } });
document.addEventListener("pointermove", (ev) => { if (caminando && document.getElementById("montes")) caminar(ev); });
for (const fin of ["pointerup", "pointercancel"]) document.addEventListener(fin, () => { caminando = false; });
// Puntos de miles mientras se escribe, sin mover el cursor de su sitio. Va primero (captura) para que los demás lean el valor ya puesto.
document.addEventListener("input", (ev) => {
  const e = ev.target;
  if (ev.isComposing || !e.matches("input.pesos, input.dinero-form")) return;
  const valor = puntuar(e.value);
  if (valor === e.value) return;
  let faltan = e.value.slice(e.selectionStart).replace(/\D/g, "").length, i = valor.length; // números a la derecha del cursor
  while (faltan > 0 && i > 0) if (/\d/.test(valor[--i])) faltan--;
  e.value = valor;
  e.setSelectionRange(i, i);
}, true);
// Al cambiar el día o el mes de un pago se ajusta el año y se avisa si ese mes no puede ser.
document.addEventListener("input", (ev) => {
  const e = ev.target, g = e.closest("[data-pago]");
  if (!g || e.matches(".dinero-form")) return;
  const [dia, mes, anio] = ["dia", "mes", "anio"].map((n) => e.form.elements[`${n}-${g.dataset.pago}`]), n = Number(dia.value);
  if (!(n >= 1 && n <= 31)) return;
  if (e !== dia) g.dataset.elegido = "1"; // desde aquí, cambiar el día no mueve el mes
  if (e === mes) { // el mes con ese nombre más cercano al pago, también si ya pasó; el año se puede cambiar
    const [a, m] = partes(proximoSalario(n, hoy));
    const lejos = Number(mes.value) - m;
    anio.value = lejos < -3 ? a + 1 : lejos > 8 ? a - 1 : a;
  }
  if (g.dataset.elegido) g.dataset.adelanto = adelantoHasta(Number(anio.value), Number(mes.value), n, hoy);
  const p = v.mesDelPago(n, Number(g.dataset.adelanto), hoy);
  mes.value = p.mes;
  anio.value = p.anio;
  const aviso = g.querySelector(".aviso-pago");
  aviso.textContent = p.aviso;
  aviso.classList.toggle("pasado", p.pasado);
});
// Botones rápidos: queda marcado el que coincide con lo escrito en su campo.
document.addEventListener("input", (ev) => {
  const e = ev.target;
  e.form?.querySelectorAll(`[data-clic=rapido][data-campo="${e.name}"]`).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.n === e.value)));
});
// En la hoja de anotar: a qué mes va según la fecha
document.addEventListener("input", (ev) => {
  if (ev.target.form?.id !== "form-anotar" || ev.target.name !== "fecha") return;
  const f = leerFecha(ev.target.value), mes = hoja.querySelector(".va-en span");
  if (f && mes) { const [a, m] = partes(f); mes.textContent = nombreMes(a, m); }
});
// Vista en vivo de lo que toca al mes en un ahorro.
document.addEventListener("input", (ev) => {
  const form = ev.target.form;
  if (form?.id !== "form-ahorro") return;
  const { valor, inicio, meses } = form.elements;
  let n = 0;
  try { n = leerPesos(valor.value); } catch { /* aún no es un número */ }
  document.getElementById("simulacion-ahorro").innerHTML = String(v.simulacionAhorro(n, inicio.value, Number(meses.value)));
});
// Vista en vivo de la cuota de una deuda.
document.addEventListener("input", (ev) => {
  const form = ev.target.form;
  if (form?.id !== "form-deuda") return;
  let x = null;
  try { x = bd.leerDeuda({ ...campos(form), nombre: "Deuda" }); } catch { /* faltan datos */ }
  document.getElementById("simulacion-deuda").innerHTML = String(v.simulacionDeuda(x));
});
// Vista en vivo de la cuota. Si la persona toca "sin interés", deja de marcarse sola.
document.addEventListener("input", (ev) => {
  const form = ev.target.form;
  if (form?.id !== "form-compra") return;
  const { sinInteres, nombre, cuotas } = form.elements;
  if (ev.target === sinInteres) form.dataset.manual = "1";
  if (!form.dataset.manual) sinInteres.checked = sugerirSinInteres(nombre.value, Number(cuotas.value));
  let c = null;
  try { c = bd.leerCompra({ ...campos(form), nombre: nombre.value || "Compra" }); } catch { /* faltan datos */ }
  document.getElementById("simulacion").innerHTML = String(v.simulacion(d, c));
});

// En los días de la tarjeta: qué compras entran en qué pago
document.addEventListener("input", (ev) => {
  const { form, name } = ev.target;
  if (!form || !["diaCorte", "diaPago"].includes(name)) return;
  const [diaCorte, diaPago] = [form.elements.diaCorte, form.elements.diaPago].map((x) => Number(x.value)), valido = (n) => Number.isInteger(n) && n >= 1 && n <= 31;
  form.querySelector(".explica-corte").innerHTML = valido(diaCorte) && valido(diaPago) ? String(v.explicarCorte({ diaCorte, diaPago }, hoy)) : "";
});

// --- Arranque ----------------------------------------------------------------
function alDia() {
  hoy = ahora();
  if (d && (!d.pagosHasta || d.pagosHasta < hoy)) cambiar((c) => bd.pagarAutomatico(c, hoy));
}
// Al volver a la app otro día, o si se cambió algo en otra pestaña
document.addEventListener("visibilitychange", () => { if (!document.hidden && hoy !== ahora()) { alDia(); volverAHoy(); pintar(); } });
addEventListener("storage", (e) => { if (e.key === LLAVE || e.key === null) { cargar(); pintar(); } });
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); avisoInstalar = e; if (d && ruta()[0] === "ajustes") pintar(false); });

cargar();
try { alDia(); } catch (e) { console.error(e); }
navegar();

// Uso sin internet. En localhost no se activa, para no ver versiones viejas al programar.
if ("serviceWorker" in navigator && location.hostname !== "localhost") {
  const teniaVersion = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").then((r) => {
    const ofrecer = () => {
      document.getElementById("version").hidden = false;
      document.getElementById("actualizar").onclick = () => r.waiting?.postMessage("actualizar");
    };
    if (r.waiting && teniaVersion) ofrecer();
    r.addEventListener("updatefound", () => {
      const n = r.installing;
      n.addEventListener("statechange", () => { if (n.state === "installed" && teniaVersion) ofrecer(); });
    });
  }).catch(console.error);
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (teniaVersion) location.reload(); });
}
