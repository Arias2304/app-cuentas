// Anota en sw.js qué archivos se guardan y una huella de su contenido.
// Si cambia un archivo y no se ejecuta esto, los celulares seguirían con la versión vieja.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RAIZ = new URL("../", import.meta.url);
export function generar() {
  const archivos = ["index.html", "manifest.webmanifest",
    ...["css", "iconos", "img", "js", "vendor"].flatMap((c) => readdirSync(new URL(c, RAIZ)).map((f) => `${c}/${f}`))].sort();
  const huella = createHash("sha256");
  for (const f of archivos) {
    const b = readFileSync(new URL(f, RAIZ));
    huella.update(f).update(f.endsWith(".png") ? b : b.toString("utf8").replaceAll("\r\n", "\n"));
  }
  const lista = ["./", ...archivos.filter((f) => f !== "index.html")];
  const sw = readFileSync(new URL("sw.js", RAIZ), "utf8").replaceAll("\r\n", "\n");
  return sw.replace(/^const VERSION = .*$/m, `const VERSION = "${huella.digest("hex").slice(0, 12)}";`)
    .replace(/^const ARCHIVOS = .*$/m, `const ARCHIVOS = ${JSON.stringify(lista)};`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL("sw.js", RAIZ), generar());
  console.log("sw.js al día");
}
