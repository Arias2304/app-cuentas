// Guarda la app en el dispositivo para usarla sin internet. Las cuentas NO pasan por aquí.
// Las dos líneas siguientes las escribe `npm run version`: no editarlas a mano.
const VERSION = "475a0e728738";
const ARCHIVOS = ["./","css/app.css","iconos/icono-180.png","iconos/icono-192.png","iconos/icono-512.png","iconos/icono.svg","img/ahorros.svg","img/configuracion.svg","img/dulce-ahorros.svg","img/dulce-configuracion.svg","img/dulce-i-destello.svg","img/dulce-i-estrella-azul.svg","img/dulce-i-estrella.svg","img/dulce-i-flecha.svg","img/dulce-i-mariquita.svg","img/dulce-i-punta.svg","img/dulce-panel.svg","img/dulce-portada.svg","img/dulce-proyeccion.svg","img/dulce-tarjeta.svg","img/farol-ahorros.svg","img/farol-configuracion.svg","img/farol-i-destello.svg","img/farol-i-estrella-azul.svg","img/farol-i-estrella.svg","img/farol-i-flecha.svg","img/farol-i-mariquita.svg","img/farol-i-punta.svg","img/farol-panel.svg","img/farol-portada.svg","img/farol-proyeccion.svg","img/farol-tarjeta.svg","img/i-destello.svg","img/i-estrella-azul.svg","img/i-estrella.svg","img/i-flecha.svg","img/i-mariquita.svg","img/i-punta.svg","img/mascotas-gatos-ahorros.svg","img/mascotas-gatos-configuracion.svg","img/mascotas-gatos-panel.svg","img/mascotas-gatos-portada.svg","img/mascotas-gatos-proyeccion.svg","img/mascotas-gatos-tarjeta.svg","img/mascotas-i-destello.svg","img/mascotas-i-estrella-azul.svg","img/mascotas-i-estrella.svg","img/mascotas-i-flecha.svg","img/mascotas-i-huellas.svg","img/mascotas-i-mariquita.svg","img/mascotas-i-punta.svg","img/mascotas-perro-ahorros.svg","img/mascotas-perro-configuracion.svg","img/mascotas-perro-panel.svg","img/mascotas-perro-portada.svg","img/mascotas-perro-proyeccion.svg","img/mascotas-perro-tarjeta.svg","img/mascotas-todos-ahorros.svg","img/mascotas-todos-configuracion.svg","img/mascotas-todos-panel.svg","img/mascotas-todos-portada.svg","img/mascotas-todos-proyeccion.svg","img/mascotas-todos-tarjeta.svg","img/neon-ahorros.svg","img/neon-configuracion.svg","img/neon-i-destello.svg","img/neon-i-estrella-azul.svg","img/neon-i-estrella.svg","img/neon-i-flecha.svg","img/neon-i-mariquita.svg","img/neon-i-punta.svg","img/neon-panel.svg","img/neon-portada.svg","img/neon-proyeccion.svg","img/neon-tarjeta.svg","img/panel.svg","img/portada.svg","img/proyeccion.svg","img/tarjeta.svg","js/app.js","js/datos.js","js/dominio.js","js/formato.js","js/grafica.js","js/imagen.js","js/vistas.js","manifest.webmanifest","vendor/chart.umd.js","vendor/pico.min.css"];

const CAJA = `cuentas-app-${VERSION}`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CAJA).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((todas) => Promise.all(todas.filter((k) => k.startsWith("cuentas-app-") && k !== CAJA).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "actualizar") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const pedido = e.request.mode === "navigate" ? "./" : e.request;
  e.respondWith(caches.open(CAJA).then((c) => c.match(pedido, { ignoreSearch: true })).then((r) => r ?? fetch(e.request)));
});
