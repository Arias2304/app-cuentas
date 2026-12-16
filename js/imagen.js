// La imagen que la persona pone en la portada. Se guarda aparte de las cuentas, solo en este dispositivo.
import { Aviso } from "./formato.js";

const LLAVE = "portada", MAXIMO = 900000; // letras que ocupa guardada; el navegador da unos 5 millones
export const LADOS = { top: "La parte de arriba", center: "El centro", bottom: "La parte de abajo" };

export function leerImagen() {
  try {
    const x = JSON.parse(localStorage.getItem(LLAVE));
    return /^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(x?.datos) ? { datos: x.datos, lado: x.lado in LADOS ? x.lado : "center" } : null;
  } catch { return null; }
}
function guardar(x) {
  try { localStorage.setItem(LLAVE, JSON.stringify(x)); } catch { throw new Aviso("No hay espacio en el dispositivo para esa imagen."); }
}
export function ponerImagen() {
  const x = leerImagen(), raiz = document.documentElement;
  raiz.toggleAttribute("data-imagen", !!x);
  raiz.style.setProperty("--mi-imagen", x ? `url("${x.datos}")` : "none");
  raiz.style.setProperty("--mi-lado", x?.lado ?? "center");
}
/** La reduce para que ocupe poco. Conserva lo transparente si el resultado no queda muy pesado. */
export async function cambiarImagen(archivo) {
  let foto;
  try { foto = await createImageBitmap(archivo); } catch { throw new Aviso("No se pudo abrir esa imagen. Prueba con una foto JPG o PNG."); }
  const lienzo = document.createElement("canvas"), c = lienzo.getContext("2d");
  for (const lado of [1280, 900, 600]) {
    const r = Math.min(1, lado / Math.max(foto.width, foto.height));
    [lienzo.width, lienzo.height] = [foto.width, foto.height].map((n) => Math.max(1, Math.round(n * r)));
    c.drawImage(foto, 0, 0, lienzo.width, lienzo.height);
    let datos = lienzo.toDataURL("image/webp", 0.82); // Safari no crea webp y devuelve png
    if (datos.startsWith("data:image/png") && (archivo.type === "image/jpeg" || datos.length > MAXIMO)) datos = lienzo.toDataURL("image/jpeg", 0.82);
    if (datos.length <= MAXIMO) return guardar({ datos, lado: "center" });
  }
  throw new Aviso("Esa imagen es demasiado pesada. Prueba con otra.");
}
export function cambiarLado(lado) { const x = leerImagen(); if (x) guardar({ ...x, lado }); }
export const quitarImagen = () => localStorage.removeItem(LLAVE);
