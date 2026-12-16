// Si se cancela la confirmación, la casilla vuelve a como estaba.
document.addEventListener("htmx:confirm", (e) => {
  if (!e.detail.question) return;
  e.preventDefault();
  if (confirm(e.detail.question)) e.detail.issueRequest(true);
  else if (e.target.type === "checkbox") e.target.checked = !e.target.checked;
});

// Separadores de miles al terminar de escribir.
document.addEventListener("change", (e) => {
  if (!e.target.matches("input.pesos, input.dinero-form")) return;
  const limpio = e.target.value.replace(/[$\s]/g, "");
  if (/^(\d{0,12}|\d{1,3}(\.\d{3}){1,3})$/.test(limpio)) {
    e.target.value = limpio.replaceAll(".", "").replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+$)/g, ".") || "0";
  }
});

// Formularios que piden confirmación antes de enviarse.
document.addEventListener("submit", (e) => {
  const pregunta = e.submitter?.dataset.confirmar || e.target.dataset.confirmar;
  if (pregunta && !confirm(pregunta)) e.preventDefault();
});

// Si el usuario toca "sin interés", deja de marcarse automáticamente.
document.addEventListener("input", (e) => {
  if (e.target.id === "sin-interes") document.getElementById("interes-manual").value = "true";
});

function avisar(texto) {
  const p = document.getElementById("aviso");
  if (p) p.textContent = texto;
}
document.addEventListener("htmx:responseError", () => avisar("No se guardó el cambio. Recarga la página e inténtalo de nuevo."));
document.addEventListener("htmx:sendError", () => avisar("No hay conexión con la app. ¿Sigue abierta la ventana de Cuentas?"));

// Secciones desplegables: recuerda cuáles están abiertas mientras la app siga abierta,
// también cuando HTMX vuelve a dibujar el panel.
const abiertas = new Set(JSON.parse(sessionStorage.getItem("abiertas") || "[]"));
const abrir = () => document.querySelectorAll("details.desplegable").forEach((d) => { if (abiertas.has(d.id)) d.open = true; });
document.addEventListener("toggle", (e) => {
  if (!e.target.matches?.("details.desplegable") || !e.target.isConnected) return;
  if (e.target.open) abiertas.add(e.target.id); else abiertas.delete(e.target.id);
  sessionStorage.setItem("abiertas", JSON.stringify([...abiertas]));
}, true);
document.addEventListener("htmx:afterSwap", abrir);
abrir();
