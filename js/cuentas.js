/* ==========================================================================
 * CUENTAS — débito, crédito, billeteras y efectivo
 * --------------------------------------------------------------------------
 * Cada cuenta de S.cuentas tiene:
 *   id   → identificador interno (no cambia)
 *   k    → tipo: 'deb' (débito), 'cre' (crédito), 'bil' (billetera), 'efe' (efectivo)
 *   nm   → nombre que escribió el usuario (puede estar vacío)
 *   n    → nombre que se muestra (nm, o el nombre del tipo si nm está vacío)
 *   gmf  → true si cobra 4x1000 (0,4% de cada salida)
 *   tc   → true si es tarjeta de crédito (ver tarjetas.js)
 * ========================================================================== */

// Busca una cuenta por su id.
const cta = (id) => S.cuentas.find((c) => c.id == id);

// Nombre de una cuenta (o "Sin cuenta" si ya no existe).
const cN = (id) => {
  const c = cta(id);
  return c ? c.n : "Sin cuenta";
};

// 4x1000 de una transacción: 0,4% si es gasto o giro desde una cuenta que lo cobra.
const gmfOf = (x) => ((x.t == "g" || x.t == "t") && cta(x.a) && cta(x.a).gmf ? Math.round(x.v * 0.004) : 0);

// true si la cuenta NO es tarjeta de crédito.
const noTC = (c) => !c.tc;

// Tipos de cuenta: ícono y nombre por defecto.
const CK = {
  deb: ["💳", "Tarjeta débito"],
  cre: ["💳", "Tarjeta de crédito"],
  bil: ["📱", "Billetera digital"],
  efe: ["💵", "Efectivo"],
};

// Texto de cada tipo en el selector.
const CKS = { deb: "💳 Débito", cre: "💳 Crédito", bil: "📱 Billetera", efe: "💵 Efectivo" };

// true si la cuenta es de efectivo.
const isEfe = (c) => c.k == "efe";

// Arma las <option> de un selector de cuentas. 'fl' filtra qué cuentas mostrar.
const ctaOpts = (sel, fl) =>
  S.cuentas
    .filter((c) => !fl || fl(c))
    .map(
      (c) =>
        `<option value="${c.id}"${c.id == sel ? " selected" : ""}>${CK[c.k || "deb"][0]} ${esc(c.n)}${c.tc ? " · crédito" : c.gmf ? " · 4x1000" : ""}</option>`,
    )
    .join("");

// Llena los selectores de cuentas (transacciones, salario, ingreso extra) según el tipo
// de movimiento: en ingresos y giros no aparecen las de crédito; en retiros no aparece el efectivo.
function ctaSel() {
  const a = $("txA").value,
    b = $("txB").value,
    fl = txT == "g" ? null : txT == "r" ? (c) => !isEfe(c) : noTC,
    L = S.cuentas.filter((c) => !fl || fl(c));
  $("txA").innerHTML = ctaOpts(L.some((c) => c.id == a) ? a : (L[0] || {}).id, fl);
  if (txT == "r") {
    const E = S.cuentas.filter(isEfe);
    $("txB").innerHTML = ctaOpts(E.some((c) => c.id == b) ? b : (E[0] || {}).id, isEfe);
    $("fB").hidden = E.length < 2;
  } else $("txB").innerHTML = ctaOpts(b || (S.cuentas.find((c) => c.id != $("txA").value) || {}).id);
  const nt = S.cuentas.filter(noTC);
  if (!nt.some((c) => c.id == S.salCta) && nt[0]) S.salCta = nt[0].id;
  const o = S.sal[mes()];
  $("salCta").innerHTML = ctaOpts((o && o.a) || S.salCta, noTC);
  $("exA").innerHTML = ctaOpts(
    nt.some((c) => c.id == $("exA").value) ? $("exA").value : (o && o.a) || S.salCta,
    noTC,
  );
  txPrev();
}

// Dibuja la pestaña "Mis cuentas y tarjetas".
function renderCtas() {
  $("ctas").innerHTML = S.cuentas
    .map(
      (
        c,
        i,
      ) => `<div class="row ctr"><div class="g2" style="grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr)"><div><label>Tipo</label><select onchange="ctaTipo(${i},this.value)">${Object.keys(
        CK,
      )
        .map((k) => `<option value="${k}"${k == c.k ? " selected" : ""}>${CKS[k]}</option>`)
        .join(
          "",
        )}</select></div><div><label>Nombre (opcional)</label><input value="${esc(c.nm || "").replace(/"/g, "&quot;")}" placeholder="${c.k == "deb" || c.k == "cre" ? "Ej: Bancolombia" : c.k == "bil" ? "Ej: Nequi" : "Ej: Billetera"}" onchange="ctaNom(${i},this.value)"></div></div>
  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px">${c.k == "deb" || c.k == "bil" ? `<label class="ck"><input type="checkbox"${c.gmf ? " checked" : ""} onchange="S.cuentas[${i}].gmf=this.checked;ctaSel();calc()"> Cobra 4x1000</label>` : c.k == "cre" ? `<button class="lnk" onclick="pgOpen($('tcs').closest('.page').id)">Cupo y tasa en 💳 Deudas ›</button>` : '<span class="note" style="margin:0">El efectivo no paga 4x1000</span>'}<button class="x" onclick="delCta(${i},this)" aria-label="Borrar cuenta">✕</button></div></div>`,
    )
    .join("");
  const n = S.cuentas.length;
  $("t_cta").textContent = n + (n == 1 ? " cuenta" : " cuentas");
}

// Cambia el nombre (opcional) de una cuenta.
function ctaNom(i, v) {
  const c = S.cuentas[i];
  c.nm = v.trim();
  c.n = c.nm || CK[c.k][1];
  lists();
  ctaSel();
  calc();
}

// Cambia el tipo de una cuenta. El efectivo y el crédito nunca cobran 4x1000.
function ctaTipo(i, v) {
  const c = S.cuentas[i];
  if (c.k != "cre" && v == "cre" && !c.tc && S.cuentas.filter(noTC).length < 2) {
    renderCtas();
    return;
  }
  c.k = v;
  c.tc = v == "cre";
  if (v == "efe" || v == "cre") c.gmf = false;
  if (v == "deb" && c.gmf == null) c.gmf = true;
  if (c.tc) {
    c.cupo = c.cupo || 0;
    c.t = c.t || 0;
    c.s = c.s || 0;
    c.qi = c.qi || 0;
  }
  c.n = c.nm || CK[v][1];
  renderCtas();
  lists();
  ctaSel();
  calc();
}

// Agrega una cuenta nueva (débito por defecto).
function addCta() {
  S.cuentas.push({ id: "c" + Date.now().toString(36), k: "deb", nm: "", n: CK.deb[1], gmf: true });
  renderCtas();
  ctaSel();
  calc();
  const l = $("ctas").querySelectorAll(".ctr select");
  l[l.length - 1].focus();
}

// Borra una cuenta (pide dos toques). Siempre debe quedar al menos una que no sea de crédito.
function delCta(i, b) {
  if (!S.cuentas[i].tc && S.cuentas.filter(noTC).length < 2) return;
  if (!b.dataset.c) {
    b.dataset.c = 1;
    b.textContent = "¿Borrar?";
    setTimeout(() => {
      if (b.isConnected) {
        delete b.dataset.c;
        b.textContent = "✕";
      }
    }, 3000);
    return;
  }
  S.cuentas.splice(i, 1);
  renderCtas();
  lists();
  ctaSel();
  calc();
}
