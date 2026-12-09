/* Pantalla de carga: se oculta cuando la app termina de arrancar (ver inicio.js),
   o a los 4 segundos como máximo por si algo falla. T0 = momento en que abrió la app. */
window.T0 = Date.now();
window.hideSplash = function () {
  var e = document.getElementById("splash");
  if (e && !e.classList.contains("hide")) {
    e.classList.add("hide");
    setTimeout(function () {
      e.remove();
    }, 450);
  }
};
setTimeout(window.hideSplash, 4000);
