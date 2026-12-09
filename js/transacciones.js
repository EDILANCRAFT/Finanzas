/* ==========================================================================
 * TRANSACCIONES — gastos, ingresos, giros y retiros
 * --------------------------------------------------------------------------
 * Cada transacción de S.tx tiene:
 *   id → identificador     d → fecha "AAAA-MM-DD"     v → valor
 *   t  → tipo: 'g' gasto, 'i' ingreso, 't' giro entre cuentas
 *   r  → 1 si el giro es un RETIRO en efectivo
 *   a  → cuenta de origen (o donde llegó el ingreso)     b → cuenta de destino (giros)
 *   c  → categoría     n → descripción     q → cuotas (tarjeta de crédito)
 *   pl → 1 si el gasto 'ya estaba en el plan del mes' (no se descuenta dos veces)
 * ========================================================================== */

// Categorías de gastos (g) e ingresos (i).
const TXC = {
  g: [
    "Comida y mercado",
    "Transporte",
    "Moto",
    "Hogar",
    "Servicios",
    "Salud",
    "Ropa y cuidado personal",
    "Salidas y ocio",
    "Deudas",
    "Regalos",
    "Otro",
  ],
  i: ["Salario extra / bonos", "Trabajo independiente", "Ventas", "Reembolsos", "Regalos", "Otro"],
};

// Colores para las categorías.
const PAL = [
  "#f59e0b",
  "#fb7185",
  "#a78bfa",
  "#60a5fa",
  "#14b8a6",
  "#f472b6",
  "#facc15",
  "#4ade80",
  "#ef4444",
  "#38bdf8",
  "#94a3b8",
  "#c084fc",
  "#fdba74",
];

// Categorías que agrega la app sola en el historial.
const XC = ["Gasolina (tanqueadas)", "Moto: mantenimientos y pagos", "4x1000"];

// Color de una categoría (siempre el mismo para la misma categoría).
const cCol = (c) => {
  const a = [...TXC.g, ...XC];
  let i = a.indexOf(c);
  if (i < 0) {
    i = 0;
    for (const ch of c) i = (i * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return PAL[i % PAL.length];
};

// txT: tipo elegido en el formulario. txM: mes que se está viendo. hmM: mes del historial.
let txT = "g",
  txM = mes(),
  hmM = mes();

// Cambia el tipo del formulario (g gasto, i ingreso, t giro, r retiro) y ajusta los campos.
function txTipo(t) {
  if (t == "r" && !S.cuentas.some(isEfe)) {
    S.cuentas.push({ id: "ef" + Date.now().toString(36), k: "efe", nm: "", n: "Efectivo", gmf: false });
    renderCtas();
  }
  txT = t;
  document.querySelectorAll("#txTipo button").forEach((b) => {
    b.classList.toggle("on", b.dataset.t == t);
    b.setAttribute("aria-pressed", b.dataset.t == t);
  });
  $("fCat").hidden = t == "t" || t == "r";
  $("fB").hidden = t != "t";
  $("fCta").style.gridTemplateColumns = t == "t" || t == "r" ? "" : "1fr";
  $("lA").textContent = { g: "Pagué con", i: "Me llegó a", t: "Desde", r: "Retiré de (entidad)" }[t];
  $("fB").querySelector("label").textContent = t == "r" ? "A (efectivo)" : "Hacia";
  if (TXC[t]) $("txC").innerHTML = TXC[t].map((c) => `<option>${c}</option>`).join("");
  $("txN").placeholder = {
    g: "Ej: mercado de la semana",
    i: "Ej: venta del casco",
    t: "Ej: giro para pagar el arriendo",
    r: "Ej: cajero del centro",
  }[t];
  $("txBtn").textContent = "Guardar " + { g: "gasto", i: "ingreso", t: "giro", r: "retiro" }[t];
  ctaSel();
}

// Cuánto restan de "Libre para mí" los movimientos de un mes, contando cada peso UNA vez.
//
// Recorre las transacciones en orden de fecha y lleva, por cuenta, la plata que
// "ya se descontó" (P). Ejemplo: giras $500.000 a Nequi → se descuentan $500.000 y
// Nequi queda con P = 500.000. Si luego gastas $200.000 desde Nequi, ese gasto usa
// primero esa plata ya descontada, así que no se resta otra vez.
//
// - Gastos con tarjeta de crédito: no se restan (van a la cuota de la tarjeta).
// - Gastos marcados "ya en el plan" (pl): no se restan.
// - Giros hacia una tarjeta de crédito (abonos): no se restan (la cuota ya está en el plan).
function libreMov(m) {
  const L = S.tx
    .filter((x) => x.d && x.d.slice(0, 7) == m)
    .sort((a, b) => a.d.localeCompare(b.d) || String(a.id).localeCompare(String(b.id)));
  const P = {},
    take = (a, v) => {
      const c = Math.min(P[a] || 0, v);
      P[a] = (P[a] || 0) - c;
      return c;
    },
    isC = (id) => {
      const c = cta(id);
      return !!(c && c.tc);
    };
  let gastos = 0,
    mov = 0,
    gmf = 0,
    tc = 0,
    pl = 0;
  const cats = {};
  L.forEach((x) => {
    gmf += gmfOf(x);
    if (x.t == "g") {
      if (isC(x.a)) {
        tc += x.v;
        return;
      }
      const c = take(x.a, x.v);
      if (x.pl) {
        pl += x.v;
        mov -= c;
        return;
      }
      const d = x.v - c;
      gastos += d;
      if (d > 0) cats[x.c || "Otro"] = (cats[x.c || "Otro"] || 0) + d;
    } else if (x.t == "t") {
      if (isC(x.a)) return;
      const c = take(x.a, x.v);
      if (isC(x.b)) {
        mov -= c;
        return;
      }
      mov += x.v - c;
      P[x.b] = (P[x.b] || 0) + x.v;
    }
  });
  if (mov < 0) {
    gastos = Math.max(0, gastos + mov);
    mov = 0;
  }
  return { gastos, mov, gmf, tc, pl, cats };
}

// Vista previa debajo del formulario: 4x1000, cuota de la tarjeta, cupo, etc.
function txPrev() {
  const v = M($("txV").value),
    g = gmfOf({ t: txT == "r" ? "t" : txT, a: $("txA").value, v }),
    c = cta($("txA").value),
    isTC = (txT == "g" || txT == "r") && c && c.tc;
  $("fQ").hidden = !isTC;
  $("fPl").hidden = !(txT == "g" && !isTC);
  if (isTC) {
    const r = tcCalc(c),
      q = Math.max(1, parseInt($("txQ").value) || 1),
      i = Math.pow(1 + (c.t || 0) / 100, 1 / 12) - 1,
      af = r.usado + v,
      pp = r.cupo > 0 ? af / r.cupo : 0,
      col = tcTone(pp);
    $("txGmf").innerHTML =
      (txT == "r"
        ? "💳 Avance en efectivo: se suma a la deuda de la tarjeta y suele cobrar intereses desde el primer día.<br>"
        : "") +
      (v > 0
        ? `💳 Cuota aproximada: <b>${f(v / q + (q > 1 ? v * i : 0))}/mes</b> durante ${q} ${q == 1 ? "mes" : "meses"}.` +
          (r.cupo > 0
            ? af > r.cupo
              ? `<br><b class="bad">⚠️ Esta compra supera tu cupo disponible (${f(Math.max(0, r.cupo - r.usado))}).</b>`
              : `<br>Quedarías usando <b style="color:${col}">${Math.round(pp * 100)}% del cupo</b> (${f(af)} de ${f(r.cupo)}).`
            : "")
        : txT == "r"
          ? ""
          : "💳 Es una tarjeta de crédito: lo que pagues con ella se suma a lo que debes.");
    return;
  }
  const tb = txT == "t" && cta($("txB").value) && cta($("txB").value).tc;
  if (tb && !g) {
    $("txGmf").textContent = "💳 Este giro se registra como pago (abono) a la tarjeta de crédito.";
    return;
  }
  $("txGmf").textContent =
    (tb ? "💳 Pago a la tarjeta. " : "") +
    (g > 0
      ? `${txT == "r" ? "Este retiro" : txT == "t" ? "Esta transferencia" : "Esta compra"} te cobra ${f(g)} de 4x1000 (total ${f(v + g)}).`
      : txT != "i" && cta($("txA").value) && cta($("txA").value).gmf
        ? "Esta cuenta cobra 4x1000: 0,4% de lo que sale."
        : "");
}

// Guarda la transacción del formulario.
function addTx() {
  const v = M($("txV").value),
    d = $("txD").value || isoL(new Date()),
    a = $("txA").value,
    b = $("txB").value;
  if (!(v > 0)) {
    $("txV").style.borderColor = "var(--bad)";
    $("txV").focus();
    return;
  }
  if (txT == "t" && a == b) {
    $("txB").style.borderColor = "var(--bad)";
    $("txGmf").textContent = "Elige una cuenta de destino distinta a la de origen.";
    return;
  }
  $("txV").style.borderColor = "";
  $("txB").style.borderColor = "";
  if (txT == "r" && !b) {
    $("txGmf").textContent = "Agrega una cuenta de tipo Efectivo en Mis cuentas.";
    return;
  }
  const x = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    t: txT == "r" ? "t" : txT,
    v,
    d,
    a,
    n: $("txN").value.trim(),
  };
  if (txT == "r") x.r = 1;
  if (x.t == "t") x.b = b;
  else x.c = $("txC").value;
  if (txT == "g" && $("txPl").checked && !(cta(a) && cta(a).tc)) x.pl = 1;
  $("txPl").checked = false;
  if ((txT == "g" || txT == "r") && cta(a) && cta(a).tc) {
    x.q = Math.max(1, parseInt($("txQ").value) || 1);
    $("txQ").value = 1;
  }
  S.tx.push(x);
  S.tx.sort((p, q) => q.d.localeCompare(p.d) || q.id.localeCompare(p.id));
  $("txV").value = "";
  $("txN").value = "";
  txM = d.slice(0, 7);
  hmM = txM;
  calc();
  txPrev();
  // Muestra "✅ Guardado" un momento y luego vuelve al texto del tipo que esté
  // seleccionado EN ESE MOMENTO (antes volvía al texto viejo aunque cambiaras de tipo).
  const bt = $("txBtn");
  bt.textContent = "✅ Guardado";
  setTimeout(() => {
    bt.textContent = "Guardar " + { g: "gasto", i: "ingreso", t: "giro", r: "retiro" }[txT];
  }, 1400);
}

// Borra una transacción (pide dos toques).
function delTx(id, b) {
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
  S.tx = S.tx.filter((x) => x.id != id);
  calc();
}

// Cuánto entró y salió de cada cuenta en un mes (incluye el 4x1000).
function ctaMov(m) {
  const r = {},
    R = (id) => (r[id] = r[id] || { e: 0, s: 0, g: 0 }),
    inM = (x) => x.d.slice(0, 7) == m;
  const so = S.sal[m];
  if (so && so.v > 0) R(so.a || S.salCta).e += so.v;
  S.tx.filter(inM).forEach((x) => {
    const g = gmfOf(x);
    if (x.t == "i") R(x.a).e += x.v;
    else {
      const o = R(x.a);
      o.s += x.v + g;
      o.g += g;
      if (x.t == "t") R(x.b).e += x.v;
    }
  });
  return r;
}

// Dibuja el resumen "Por cuenta" de un mes.
function ctaHTML(m) {
  const r = ctaMov(m),
    ks = Object.keys(r);
  if (!ks.length) return "";
  return (
    '<div class="sec">Por cuenta</div>' +
    ks
      .map((id) => {
        const o = r[id];
        return `<div class="cm"><div><span>${esc(cN(id))}</span>${o.g ? `<small>Incluye ${f(o.g)} de 4x1000</small>` : ""}</div><div>${o.e ? `<b class="ok">+${f(o.e)}</b>` : ""}${o.s ? `<b style="color:#f59e0b">−${f(o.s)}</b>` : ""}</div></div>`;
      })
      .join("")
  );
}

// Dibuja la pestaña Transacciones: totales del mes, resumen por cuenta y movimientos.
function renderTx() {
  const ms = mAll().reverse();
  if (!ms.includes(txM)) txM = mes();
  $("txMes").innerHTML = ms
    .map((k) => `<option value="${k}"${k == txM ? " selected" : ""}>${mLbl(k)}</option>`)
    .join("");
  const L = S.tx.filter((x) => x.d.slice(0, 7) == txM),
    gm = L.reduce((a, x) => a + gmfOf(x), 0);
  const sI = L.filter((x) => x.t == "i").reduce((a, x) => a + x.v, 0),
    sG = L.filter((x) => x.t == "g").reduce((a, x) => a + x.v, 0) + gm;
  $("txOut").innerHTML = L.length
    ? `<div class="st"><div><small>Ingresos</small><b class="ok">${f(sI)}</b></div><div><small>Gastos</small><b style="color:#f59e0b">${f(sG)}</b></div><div><small>4x1000</small><b class="bad">${f(gm)}</b></div></div>`
    : "";
  const rt = L.filter((x) => x.r).reduce((a, x) => a + x.v, 0);
  $("txCtaOut").innerHTML =
    (rt
      ? `<div class="note" style="color:#2dd4bf;font-size:13px">💵 Retiraste ${f(rt)} en efectivo este mes.</div>`
      : "") + (L.length ? ctaHTML(txM) : "");
  const co = { g: "#f59e0b", i: "var(--ok)", t: "#a78bfa" };
  $("txList").innerHTML =
    (L.length ? '<div class="sec">Movimientos</div>' : "") +
    (L.length
      ? L.map((x) => {
          const g = gmfOf(x),
            dt = x.d.slice(8) + " " + mLbl(x.d.slice(0, 7), { month: "short" });
          const ptc = x.t == "t" && cta(x.b) && cta(x.b).tc,
            ti = x.r
              ? x.n || "💵 Retiro en efectivo"
              : x.t == "t"
                ? x.n || (ptc ? "Pago de tarjeta" : "Giro entre cuentas")
                : x.n || x.c,
            sub =
              x.t == "t"
                ? `${x.r && x.n ? "Retiro · " : ""}${esc(cN(x.a))} → ${esc(cN(x.b))}${x.q > 1 ? " · " + x.q + " cuotas" : ""} · ${dt}`
                : `${x.n ? esc(x.c) + " · " : ""}${esc(cN(x.a))}${x.q > 1 ? " · " + x.q + " cuotas" : ""}${x.pl ? " · ya en el plan" : ""} · ${dt}`;
          return `<div class="tx"><i class="dot" style="background:${x.r ? "#2dd4bf" : x.t == "g" ? cCol(x.c) : co[x.t]}"></i><div class="m"><div>${esc(ti)}</div><small>${sub}</small>${g ? `<small class="bad">+ ${f(g)} de 4x1000</small>` : ""}</div><b style="color:${x.r ? "#2dd4bf" : co[x.t]}">${x.r ? "💵" : { g: "−", i: "+", t: "⇄" }[x.t]} ${f(x.v)}</b><button class="x" onclick="delTx('${x.id}',this)" aria-label="Borrar">✕</button></div>`;
        }).join("")
      : '<div class="note">No hay transacciones en este mes. Usa el formulario de arriba para agregar la primera.</div>');
  const cur = S.tx
    .filter((x) => x.d.slice(0, 7) == mes() && x.t == "g")
    .reduce((a, x) => a + x.v + gmfOf(x), 0);
  $("t_tx").textContent = cur ? f(cur) + " este mes" : "";
  const n = mAll().length;
  $("t_hm").textContent = n + (n == 1 ? " mes" : " meses");
}
