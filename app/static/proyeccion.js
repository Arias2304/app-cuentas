const datos = JSON.parse(document.getElementById("datos-grafica").textContent);

const pesos = (n) => (n < 0 ? "-" : "") + "$ " + String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, ".");
const corto = (n) => {
  const abs = Math.abs(n), signo = n < 0 ? "-" : "";
  if (abs >= 1e6) return `${signo}$ ${String(+(abs / 1e6).toFixed(1)).replace(".", ",")} M`;
  return abs >= 1000 ? `${signo}$ ${Math.round(abs / 1000)} mil` : `${signo}$ ${abs}`;
};

// Los colores son los del tema, definidos en app.css
const tema = getComputedStyle(document.documentElement);
const color = (nombre) => tema.getPropertyValue(`--${nombre}`).trim();
const c = {
  gastos: color("oro"), tarjeta: color("magenta"), ahorros: color("esmeralda"),
  ingresos: color("marfil"), texto: color("lavanda"), fondo: color("violeta"),
  reja: "rgba(169, 158, 196, .15)", bien: color("esmeralda"), mal: color("magenta"),
};
Chart.defaults.color = c.texto;
Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;

const opciones = (leyenda, apilada) => ({
  maintainAspectRatio: false,
  animation: false,
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: { display: leyenda, position: "top", align: "start", labels: { usePointStyle: true, boxHeight: 8 } },
    tooltip: { backgroundColor: color("noche"), borderColor: color("oro-viejo"), borderWidth: 1, cornerRadius: 2, titleColor: c.gastos, bodyColor: c.ingresos, callbacks: { label: (t) => ` ${t.dataset.label}: ${pesos(t.parsed.y)}` } },
  },
  scales: {
    x: { stacked: apilada, grid: { display: false } },
    y: { stacked: apilada, beginAtZero: true, border: { display: false }, grid: { color: c.reja }, ticks: { callback: corto, maxTicksLimit: 6 } },
  },
});
const barra = (label, data, color) => ({
  type: "bar", label, data, backgroundColor: color, borderColor: c.fondo, borderWidth: { top: 2 },
  borderSkipped: false, borderRadius: 1, maxBarThickness: 24, pointStyle: "rectRounded",
});

new Chart("grafica-libre", {
  type: "bar",
  data: {
    labels: datos.meses,
    datasets: [{ label: "Dinero libre", data: datos.libre, backgroundColor: datos.libre.map((v) => (v < 0 ? c.mal : c.bien)), borderRadius: 2, maxBarThickness: 24 }],
  },
  options: opciones(false, false),
});
new Chart("grafica-gastos", {
  data: {
    labels: datos.meses,
    datasets: [
      { type: "line", label: "Ingresos", data: datos.ingresos, stack: "ingresos", borderColor: c.ingresos, backgroundColor: c.ingresos, borderWidth: 2, pointRadius: 4, pointStyle: "circle" },
      barra("Gastos", datos.gastos, c.gastos),
      barra("Tarjeta", datos.tarjeta, c.tarjeta),
      barra("Ahorros", datos.ahorros, c.ahorros),
    ],
  },
  options: opciones(true, true),
});
