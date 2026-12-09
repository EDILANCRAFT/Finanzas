/* ==========================================================================
 * TARJETAS DE CRÉDITO — cupo, cuotas e intereses
 * --------------------------------------------------------------------------
 * Una tarjeta de crédito es una cuenta con tc=true y además:
 *   cupo → cupo total     t  → tasa (% efectivo anual)
 *   s    → lo que ya debía antes de usar la app     qi → cuota de esa deuda vieja
 *
 * Las compras con la tarjeta son transacciones de tipo gasto (t:'g') con a = id de la
 * tarjeta y q = número de cuotas. Los abonos son giros (t:'t') con b = id de la tarjeta.
 * ========================================================================== */

// Color según el % del cupo usado: verde (0%) → amarillo → naranja → rojo (100%).
const tcTone = (p) => `hsl(${Math.round(135 * (1 - Math.min(1, Math.max(0, p))))} 75% 58%)`;

// Mensaje según el % del cupo usado.
const tcMsg = (p) =>
  p >= 1
    ? "🚨 Superaste el cupo de la tarjeta"
    : p >= 0.9
      ? "🔴 Casi sin cupo: evita usarla hasta abonar"
      : p >= 0.75
        ? "🟠 Cerca del límite del cupo"
        : p >= 0.5
          ? "🟡 Ya usaste más de la mitad del cupo"
          : "🟢 Vas bien con el cupo";

// Recuerda qué tarjetas están desplegadas.
const tcOpen = {};

// Calcula todo de una tarjeta: lo usado, el % del cupo y la cuota de este mes.
function tcCalc(c) {
  const i = Math.pow(1 + (c.t || 0) / 100, 1 / 12) - 1,
    cur = mIxG(mes()),
    C = S.tx.filter((x) => (x.t == "g" || (x.t == "t" && x.r)) && x.a == c.id),
    P = S.tx.filter((x) => x.t == "t" && x.b == c.id);
  // Usado = deuda vieja + compras − abonos.
  const usado = Math.max(0, (c.s || 0) + C.reduce((a, x) => a + x.v, 0) - P.reduce((a, x) => a + x.v, 0)),
    cupo = c.cupo || 0,
    p = cupo > 0 ? usado / cupo : 0;
  // Cuota del mes: por cada compra en cuotas que siga activa, valor ÷ cuotas +
  // interés sobre lo que falta (las compras a 1 cuota no cobran interés).
  let cap = 0,
    it = 0;
  const act = [];
  C.forEach((x) => {
    const n = Math.max(1, x.q || 1),
      k = cur - mIxG(x.d.slice(0, 7));
    if (k >= 0 && k < n) {
      const ca = x.v / n,
        ii = n > 1 ? x.v * (1 - k / n) * i : 0;
      cap += ca;
      it += ii;
      act.push({ x, n, k, ca, ii });
    }
  });
  if (usado > 0 && (c.s || 0) > 0) cap += c.qi || 0;
  const cuota = usado > 0 ? Math.min(usado, cap) + it : 0,
    pm = P.filter((x) => x.d.slice(0, 7) == mes()).reduce((a, x) => a + x.v, 0);
  return { usado, cupo, p, cuota, it, act, pm, disp: cupo - usado };
}

// Agrega una tarjeta de crédito (desde la pestaña Deudas).
function addTC() {
  const id = "tc" + Date.now().toString(36);
  S.cuentas.push({
    id,
    k: "cre",
    nm: "",
    n: "Tarjeta de crédito",
    tc: true,
    gmf: false,
    cupo: 0,
    t: 0,
    s: 0,
    qi: 0,
  });
  tcOpen[id] = true;
  lists();
  renderCtas();
  ctaSel();
  calc();
}

// Actualiza un dato de la tarjeta. m=1 nombre, m=2 número con decimales, otro: dinero.
function upTC(i, k, v, m) {
  const c = S.cuentas[i];
  if (m == 1) {
    c.nm = v.trim();
    c.n = c.nm || CK.cre[1];
  } else c[k] = m == 2 ? parseFloat(v) || 0 : M(v);
  if (m == 1) {
    lists();
    renderCtas();
    ctaSel();
  }
  calc();
}

// Elimina una tarjeta (pide dos toques).
function delTC(i, b) {
  if (!b.dataset.c) {
    b.dataset.c = 1;
    b.textContent = "¿Seguro? Toca otra vez para eliminar";
    setTimeout(() => {
      if (b.isConnected) {
        delete b.dataset.c;
        b.textContent = "Eliminar tarjeta";
      }
    }, 3500);
    return;
  }
  S.cuentas.splice(i, 1);
  lists();
  renderCtas();
  ctaSel();
  calc();
}

// Dibuja la lista de tarjetas en la pestaña Deudas.
function tcRender() {
  const L = S.cuentas.filter((c) => c.tc);
  $("tcs").innerHTML = L.length
    ? L.map((c) => {
        const i = S.cuentas.indexOf(c);
        return `<details class="sub"${tcOpen[c.id] ? " open" : ""} ontoggle="tcOpen['${c.id}']=this.open"><summary>💳 ${esc(c.n)}<span class="tot" id="tct_${c.id}"></span></summary><div class="body">
  <div id="tcm_${c.id}"></div>
  <details class="sub"${c.cupo ? "" : " open"}><summary>⚙️ Datos de la tarjeta</summary><div class="body">
  <label>Nombre</label><input value="${esc(c.nm || "").replace(/"/g, "&quot;")}" placeholder="Ej: Visa Bancolombia" onchange="upTC(${i},'n',this.value,1)">
  <div class="g2"><div><label>Cupo total</label><input class="money" type="text" inputmode="numeric" value="${c.cupo || ""}" oninput="upTC(${i},'cupo',this.value)"></div><div><label>Tasa (% E.A.)</label><input type="number" inputmode="decimal" step="0.01" value="${c.t || ""}" oninput="upTC(${i},'t',this.value,2)"></div></div>
  <div class="g2"><div><label>Lo que ya debía</label><input class="money" type="text" inputmode="numeric" value="${c.s || ""}" oninput="upTC(${i},'s',this.value)"></div><div><label>Cuota de lo que ya debía</label><input class="money" type="text" inputmode="numeric" value="${c.qi || ""}" oninput="upTC(${i},'qi',this.value)"></div></div>
  <div class="note">Las compras que registres con esta tarjeta en Transacciones se suman solas. Para abonar, haz un "Giro entre cuentas" hacia esta tarjeta.</div>
  <button onclick="delTC(${i},this)" style="background:transparent;color:var(--bad);padding:6px 0">Eliminar tarjeta</button></div></details></div></details>`;
      }).join("")
    : '<div class="note" style="margin-top:0">Agrega tu tarjeta para controlar el cupo y saber cuánto separar cada mes.</div>';
}
