/* ==========================================================================
 * INICIO — conecta los campos y arranca la app
 * --------------------------------------------------------------------------
 * Este archivo se carga AL FINAL, cuando ya existen todas las funciones.
 *   1. Conecta los campos fijos (km, tasa, metas...) con S.
 *   2. Corrige datos guardados con formatos antiguos.
 *   3. Dibuja todo por primera vez y oculta la pantalla de carga.
 * ========================================================================== */

// ---- 1. Conectar los campos fijos con S ----
// Cada campo de esta lista guarda su valor en S[id] y recalcula al cambiar.
[
  "bK",
  "aK",
  "aviso",
  "fSaldo",
  "vSaldo",
  "fPlazo",
  "fondoMeta",
  "km",
  "rend",
  "precio",
  "meta",
  "plazo",
  "tasa",
  "aporte",
].forEach((id) => {
  $(id).value = S[id] || "";
  $(id).addEventListener("input", (e) => {
    S[id] = M(e.target.value);
    calc();
  });
});

// Fecha en que actualizaste la tasa.
["tFecha"].forEach((id) => {
  $(id).value = S[id] || "";
  $(id).addEventListener("input", (e) => {
    S[id] = e.target.value;
    calc();
  });
});

// Casillas y campos de la gasolina y del ahorro de viajes.
$("auto").checked = S.auto !== false;
$("gasTrend").checked = S.gasTrend !== false;
$("gasTrend").onchange = (e) => {
  S.gasTrend = e.target.checked;
  calc();
};
$("gasMarg").value = S.gasMarg || "";
$("gasMarg").addEventListener("input", (e) => {
  S.gasMarg = Math.max(0, parseFloat(e.target.value) || 0);
  calc();
});
$("auto").onchange = (e) => {
  S.auto = e.target.checked;
  if (!S.auto) $("aporte").value = S.aporte || "";
  calc();
};

// Odómetro del último mantenimiento y salario del mes.
$("cycBk").addEventListener("input", (e) => {
  S.cyc.bk = parseFloat(e.target.value) || 0;
  calc();
});
$("cycAk").addEventListener("input", (e) => {
  S.cyc.ak = parseFloat(e.target.value) || 0;
  calc();
});
if (S.sal[mes()]) $("salIn").value = S.sal[mes()].v || "";
$("salIn").addEventListener("input", (e) => {
  const o = S.sal[mes()];
  if (o) {
    o.v = M(e.target.value);
    calc();
  }
});

// ---- 2. Migraciones: corrige datos guardados con formatos antiguos ----
// Las transacciones de tipo "ahorro" se eliminaron de la app.
S.tx = S.tx.filter((x) => x.t != "a");

// Cuentas antiguas sin tipo: se les asigna uno según su nombre.
S.cuentas.forEach((c) => {
  if (!c.k) {
    c.k = c.tc
      ? "cre"
      : c.id == "nq" || /nequi|daviplata|movii|dale/i.test(c.n)
        ? "bil"
        : c.id == "ef" || /efectivo/i.test(c.n)
          ? "efe"
          : "deb";
    c.nm = c.n == CK[c.k][1] ? "" : c.n;
  }
  if (c.k == "efe" || c.k == "cre") c.gmf = false;
  c.n = c.nm || CK[c.k][1];
});

// ---- 3. Arranque: llenar selectores y dibujar todo por primera vez ----
$("exC").innerHTML = TXC.i.map((c) => `<option>${c}</option>`).join("");
$("txD").value = isoL(new Date());
renderCtas();
ctaSel();
txTipo("g");

// Cada vez que se dibujan las listas, también se aplica el formato de dinero.
const _l = lists;
lists = function () {
  _l();
  maskAll();
};

// Asegura que exista al menos un vehículo y que el seleccionado sea válido.
S.vehs = S.vehs && S.vehs.length ? S.vehs : [{ id: "main", n: "Moto", t: "moto" }];
if (!S.vehs.find((v) => v.id == S.vAct)) S.vAct = S.vehs[0].id;
lists();
calc();
vUI();
tintSubs();

// Arranca la sincronización cifrada (solo hace algo si la activaste en su pestaña).
nube.start({ onApplied: refrescarTodo, onStatus: estadoNube, choose: elegirDatos });
pintarNube();

// Oculta la pantalla de carga (se muestra mínimo 1,2 s para que se alcance a ver).
setTimeout(window.hideSplash, Math.max(0, 1200 - (Date.now() - window.T0)));
