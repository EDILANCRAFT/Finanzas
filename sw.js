/* ==========================================================================
 * SERVICE WORKER — permite abrir la app sin internet
 * --------------------------------------------------------------------------
 * Guarda una copia de los archivos de la app en el celular.
 *  • Con internet: siempre trae la versión más nueva (y actualiza la copia).
 *  • Sin internet (o si la red tarda más de 4 s): usa la copia guardada.
 * Nunca toca las conexiones con GitHub (la sincronización cifrada): esas van
 * directo y no se guardan en ninguna copia.
 * Al publicar una versión nueva no hace falta cambiar nada aquí.
 * ========================================================================== */

const CACHE = "finanzas-app-v3";
const ARCHIVOS = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/estilos.css",
  "js/splash.js",
  "js/utilidades.js",
  "js/estado.js",
  "js/cuentas.js",
  "js/tarjetas.js",
  "js/listas.js",
  "js/vehiculos.js",
  "js/notificaciones.js",
  "js/checklist.js",
  "js/transacciones.js",
  "js/historial.js",
  "js/calculo.js",
  "js/navegacion.js",
  "js/sincronizacion.js",
  "js/pantalla-nube.js",
  "js/pwa.js",
  "js/inicio.js",
  "icons/icono-192.png",
  "icons/icono-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon-32.png",
  "icons/fondo-carga.jpg",
  "icons/marca-agua.jpg",
];

// Al instalarse: guarda todos los archivos de la app.
self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(ARCHIVOS))
      .then(() => self.skipWaiting()),
  );
});

// Al activarse: borra copias de versiones viejas del service worker.
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Primero la red (versión nueva); si no hay red o tarda, la copia guardada.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return; // GitHub y demás: directo
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const red = await Promise.race([
          fetch(req, { cache: "no-cache" }),
          new Promise((_, no) => setTimeout(() => no(new Error("lento")), 4000)),
        ]);
        if (red && red.ok) cache.put(req, red.clone());
        return red;
      } catch {
        const copia = (await cache.match(req, { ignoreSearch: true })) || (req.mode === "navigate" && (await cache.match("index.html")));
        return copia || Response.error();
      }
    })(),
  );
});
