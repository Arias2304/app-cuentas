// Gráficas de la proyección, con los colores del tema elegido. Chart.js se carga solo aquí.
import { MESES, pesos } from "./formato.js";

let libreria, graficas = [];
const cargar = () => (libreria ??= new Promise((bien, mal) => {
  const s = Object.assign(document.createElement("script"), { src: "vendor/chart.umd.js", onload: bien });
  s.onerror = () => { libreria = null; mal(new Error("No cargó Chart.js")); };
  document.head.append(s);
}));
const corto = (n) => {
  const abs = Math.abs(n), signo = n < 0 ? "-" : "";
  if (abs >= 1e6) return `${signo}$ ${String(+(abs / 1e6).toFixed(1)).replace(".", ",")} M`;
  return abs >= 1000 ? `${signo}$ ${Math.round(abs / 1000)} mil` : `${signo}$ ${abs}`;
};

export async function dibujar(meses, conTarjeta) {
  await cargar();
  graficas.forEach((g) => g.destroy());
  graficas = [];
  if (!document.getElementById("grafica-libre")) return; // ya se fue a otra pantalla
  const tema = getComputedStyle(document.documentElement), c = (n) => tema.getPropertyValue(`--${n}`).trim();
  const { Chart } = window, etiquetas = meses.map((x) => `${MESES[x.mes - 1].slice(0, 3)} ${String(x.anio).slice(2)}`);
  Chart.defaults.color = c("lavanda");
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  const opciones = (varias) => ({
    maintainAspectRatio: false, animation: false, interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: varias, position: "top", align: "start", labels: { usePointStyle: true, boxHeight: 8 } },
      tooltip: {
        backgroundColor: c("noche"), borderColor: c("oro-viejo"), borderWidth: 1, cornerRadius: 6, titleColor: c("oro"), bodyColor: c("marfil"),
        callbacks: { label: (t) => ` ${t.dataset.label}: ${pesos(t.parsed.y)}` },
      },
    },
    scales: {
      x: { stacked: varias, grid: { display: false } },
      y: { stacked: varias, beginAtZero: true, border: { display: false }, grid: { color: c("reja") }, ticks: { callback: corto, maxTicksLimit: 6 } },
    },
  });
  const barra = (label, campo, color) => ({
    type: "bar", label, data: meses.map((x) => x[campo]), backgroundColor: c(color), borderColor: c("violeta"), borderWidth: { top: 2 },
    borderSkipped: false, borderRadius: 1, maxBarThickness: 24, pointStyle: "rectRounded",
  });
  const linea = { type: "line", label: "Ingresos", data: meses.map((x) => x.ingresos), stack: "ingresos", borderColor: c("marfil"), backgroundColor: c("marfil"), borderWidth: 2, pointRadius: 3, pointStyle: "circle" };
  const libre = { label: "Dinero libre", data: meses.map((x) => x.libre), backgroundColor: meses.map((x) => c(x.libre < 0 ? "magenta" : "esmeralda")), borderRadius: 2, maxBarThickness: 24 };
  graficas = [
    new Chart("grafica-libre", { type: "bar", data: { labels: etiquetas, datasets: [libre] }, options: opciones(false) }),
    new Chart("grafica-gastos", {
      data: { labels: etiquetas, datasets: [linea, barra("Gastos", "gastos", "oro"), ...(conTarjeta ? [barra("Tarjeta", "tarjeta", "magenta")] : []), barra("Ahorros", "ahorros", "esmeralda")] },
      options: opciones(true),
    }),
  ];
}
