/* ==========================================================================
 * APP INSTALABLE — service worker y almacenamiento persistente
 * --------------------------------------------------------------------------
 * Registra sw.js (para abrir la app sin internet) y pide al navegador que no
 * borre los datos guardados de la app cuando le falte espacio.
 * ========================================================================== */

(function () {
  // Solo en https (GitHub Pages) o en el PC con Live Server.
  const seguro = location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (seguro && "serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
  try {
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  } catch (e) {}
})();
