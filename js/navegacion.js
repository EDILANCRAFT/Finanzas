/* ==========================================================================
 * NAVEGACIÓN — pestañas, botón atrás y animaciones
 * --------------------------------------------------------------------------
 * En el HTML las secciones están escritas como <details class="card">. Al arrancar,
 * este archivo las convierte en botones de la pantalla principal + una pestaña
 * a pantalla completa para cada una.
 * ========================================================================== */

// Pestaña abierta en este momento (null = pantalla principal).
let pgCur = null;

// Abre una pestaña y agrega un paso al historial (para que "atrás" la cierre).
function pgOpen(id) {
  const p = $(id);
  if (pgCur && pgCur !== p) pgHide();
  pgCur = p;
  p.scrollTop = 0;
  p.classList.add("on");
  p.removeAttribute("aria-hidden");
  document.body.classList.add("pgOn");
  try {
    history.pushState({ pg: id }, "");
  } catch (e) {}
}

// Cierra la pestaña abierta.
function pgHide() {
  if (!pgCur) return;
  pgCur.classList.remove("on");
  pgCur.setAttribute("aria-hidden", "true");
  pgCur = null;
  document.body.classList.remove("pgOn");
}

// Botón "‹ Atrás": vuelve un paso en el historial (eso cierra la pestaña).
function pgBack() {
  if (history.state && history.state.pg) history.back();
  else pgHide();
}

// Cuando se vuelve atrás en el historial, se cierra la pestaña.
window.addEventListener("popstate", () => pgHide());

// Botón atrás del CELULAR (complemento @capacitor/app): si hay una pestaña abierta la
// cierra; si el formulario de nuevo vehículo está abierto lo cierra; si no, sale de la app.
(function () {
  try {
    const A = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.App;
    if (!A || !A.addListener) return;
    A.addListener("backButton", () => {
      if (pgCur) {
        pgBack();
        return;
      }
      if (!$("vAdd").hidden) {
        vAddShow(0);
        return;
      }
      A.exitApp();
    });
  } catch (e) {}
})();

// Tecla Escape (en el PC) cierra la pestaña.
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && pgCur) pgBack();
});

// Convierte cada sección <details class="card"> (menos el Resumen) en un botón de la
// pantalla principal + una pestaña a pantalla completa.
(function () {
  const M = document.querySelector("body>main"),
    hmT = M.querySelector(".tile");
  let n = 0;
  [...M.querySelectorAll(":scope>details.card")].slice(1).forEach((d) => {
    const sm = d.querySelector(":scope>summary"),
      body = d.querySelector(":scope>.body"),
      tot = sm.querySelector(".tot"),
      id = "pg" + ++n;
    const title = [...sm.childNodes]
      .filter((x) => x !== tot)
      .map((x) => x.textContent)
      .join("")
      .trim();
    const b = document.createElement("button");
    b.className = "tile";
    b.innerHTML = '<span class="tt"></span><span class="ch" aria-hidden="true">›</span>';
    b.querySelector(".tt").textContent = title;
    if (tot) b.insertBefore(tot, b.lastChild);
    b.onclick = () => pgOpen(id);
    const p = document.createElement("section");
    p.className = "page";
    p.id = id;
    p.setAttribute("aria-hidden", "true");
    p.setAttribute("aria-label", title);
    p.innerHTML =
      '<header><div><button class="back" onclick="pgBack()">‹ Atrás</button><h1></h1></div></header><main><div class="card" style="padding:0"></div></main>';
    p.querySelector("h1").textContent = title;
    p.querySelector(".card").appendChild(body);
    d.replaceWith(b);
    document.body.insertBefore(p, $("hmView"));
  });
  $("hmView").setAttribute("aria-hidden", "true");
})();

// true si el celular tiene activado "reducir animaciones".
const RM = matchMedia("(prefers-reduced-motion: reduce)");

// Al tocar el título de un desplegable, en vez de abrirlo de golpe, lo anima.
document.addEventListener("click", (e) => {
  const sm = e.target.closest("summary"),
    d = sm && sm.parentElement;
  if (!d || d.tagName !== "DETAILS" || RM.matches) return;
  e.preventDefault();
  anD(d);
});

// Anima la apertura/cierre de un desplegable (altura + aparición suave del contenido).
function anD(d) {
  const op = d._a ? !d._t : !d.open;
  if (d._a) d._a.cancel();
  d._t = op;
  const from = d.getBoundingClientRect().height;
  d.open = false;
  const cH = d.getBoundingClientRect().height;
  d.open = true;
  const oH = d.getBoundingClientRect().height,
    to = op ? oH : cH;
  d.style.overflow = "hidden";
  const dur = Math.min(450, 200 + Math.abs(to - from) * 0.2),
    a = (d._a = d.animate(
      { height: [from + "px", to + "px"] },
      { duration: dur, easing: "cubic-bezier(.2,.8,.2,1)" },
    ));
  const b = d.querySelector(":scope>.body");
  if (op && b)
    b.animate(
      { opacity: [0, 1], transform: ["translateY(-8px)", "none"] },
      { duration: 300, delay: 60, easing: "ease-out", fill: "backwards" },
    );
  else if (b) {
    const fo = b.animate({ opacity: [1, 0] }, { duration: dur * 0.6, easing: "ease-in", fill: "forwards" });
    a.addEventListener("finish", () => fo.cancel());
    a.addEventListener("cancel", () => fo.cancel());
  }
  a.onfinish = () => {
    d._a = null;
    d.style.overflow = "";
    if (!op) d.open = false;
  };
  a.oncancel = () => {
    d.style.overflow = "";
  };
}
