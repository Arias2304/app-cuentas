// Dinero, fechas y meses en español de Colombia. Las fechas son textos AAAA-MM-DD.
// Error con un mensaje pensado para mostrárselo a la persona.
export class Aviso extends Error {}

export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];

// Redondea al peso (la mitad hacia arriba). El margen absorbe el error de los decimales binarios.
export const redondear = (n) => (Math.sign(n) * Math.floor(Math.abs(n) + 0.5 + 1e-6)) || 0;
export const miles = (n) => {
  const r = redondear(n);
  return (r < 0 ? "-" : "") + String(Math.abs(r)).replace(/\B(?=(\d{3})+$)/g, ".");
};
export const pesos = (n) => {
  const t = miles(n);
  return t.startsWith("-") ? `-$ ${t.slice(1)}` : `$ ${t}`;
};
/** Para casillas pequeñas: 80000 -> "80k", 2400000 -> "2,4 M". */
export const corto = (n) => {
  const r = redondear(n);
  return r >= 999500 ? `${String(Number((r / 1e6).toFixed(r < 9950000 ? 1 : 0))).replace(".", ",")}\u202fM` : r >= 1000 ? `${Math.round(r / 1000)}k` : String(r);
};
export const porcentaje = (n, decimales = 0) => `${(n * 100).toFixed(decimales)} %`.replace(".", ",");
export const fecha = (f) => f.split("-").reverse().join("/");
export const nombreMes = (anio, mes) => `${MESES[mes - 1]} ${anio}`;

/** "$ 1.234.567" o "1234567" -> 1234567. Vacío es 0. */
export function leerPesos(texto) {
  const limpio = String(texto).replace(/[$\s]/g, "");
  if (!limpio) return 0;
  if (!/^(\d{1,12}|\d{1,3}(\.\d{3}){1,3})$/.test(limpio))
    throw new Aviso(`«${texto}» no es un valor válido. Escribe solo pesos, sin decimales (por ejemplo 450.000)`);
  return Number(limpio.replaceAll(".", ""));
}

/** Lo que se va escribiendo, con los puntos de miles: "1400000" -> "1.400.000". Quita lo que no sea número y los centavos pegados. */
export const puntuar = (texto) => String(texto).replace(/,\d{1,2}$/, "").replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 12).replace(/\B(?=(\d{3})+$)/g, ".");

/** Devuelve la fecha si existe en el calendario y está entre 2000 y 2100. */
export function leerFecha(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto || "");
  if (!m) return null;
  const [a, me, d] = m.slice(1).map(Number);
  const real = new Date(Date.UTC(a, me - 1, d));
  return a >= 2000 && a <= 2100 && real.getUTCMonth() === me - 1 && real.getUTCDate() === d ? texto : null;
}
