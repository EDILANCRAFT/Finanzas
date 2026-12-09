/* ==========================================================================
 * CÁLCULO PRINCIPAL — el corazón de la app
 * --------------------------------------------------------------------------
 * calc() se ejecuta cada vez que cambias cualquier dato. Recalcula TODO desde cero,
 * dibuja el resumen y guarda.
 *
 *   Libre para mí = Salario + ingresos extra
 *                   − plan del mes (gasolina, servicios, cuotas, ahorros...)
 *                   − gastos, giros y retiros registrados (sin contar dos veces)
 *                   − 4x1000
 *                   + lo que marcaste como "no pude" en el checklist
 * ========================================================================== */

// plan: ítems por separar este mes (los arma calc). libreG: último "Libre para mí".
let plan = [],
  libreG = 0;

// Color de cada tipo de sección (barra lateral al desplegarla), según su título.
const SC = [
  ["separar (incluye", "#f59e0b"],
  ["Ahorros: separar", "#10b981"],
  ["Pagos del mes", "#ef4444"],
  ["Predicción", "#fbbf24"],
  ["tanqueada", "#fb923c"],
  ["Gasolina", "#f59e0b"],
  ["Básico", "#38bdf8"],
  ["Avanzado", "#38bdf8"],
  ["Odómetro", "#7dd3fc"],
  ["Servicio por kilometraje", "#0ea5e9"],
  ["Pagos con fecha", "#60a5fa"],
  ["Historial de mantenimientos", "#94a3b8"],
  ["Datos del vehículo", "#94a3b8"],
  ["Tasa", "#facc15"],
  ["Viajes", "#10b981"],
  ["Fondo de imprevistos", "#22d3ee"],
  ["🎯", "#a78bfa"],
  ["Mis cuentas", "#a78bfa"],
  ["Datos de la tarjeta", "#94a3b8"],
  ["Km al mes", "#fbbf24"],
  ["💳", "#ef4444"],
];

// Aplica esos colores a las secciones que aún no lo tienen.
function tintSubs() {
  document.querySelectorAll("details.sub:not([data-t])").forEach((d) => {
    const t = d.querySelector(":scope>summary").textContent,
      m = SC.find((x) => t.includes(x[0]));
    if (m) d.style.setProperty("--sc", m[1]);
    d.dataset.t = 1;
  });
}

// Recalcula TODO, dibuja el resumen y guarda. Ver los pasos numerados adentro.
function calc() {
  // ---- Paso 1: salario y saldos de los ahorros (descontando retiros) ----
  const SAL = salNow();
  const sR = (a) => a.reduce((s, r) => s + (r.c || 0), 0),
    rF = sR(S.retF),
    rV = sR(S.retV),
    sF = Math.max(0, S.fSaldo - rF),
    sV = Math.max(0, S.vSaldo - rV);
  // ---- Paso 2: vehículos (gasolina, servicio por km, pagos con fecha) y sus avisos ----
  const VR = vehAll(),
    A = VR.find((x) => x.v.id == S.vAct).r,
    multi = S.vehs.length > 1;
  const gas = VR.reduce((t, x) => t + x.r.gas, 0),
    svc = VR.reduce((t, x) => t + x.r.svc, 0),
    mant = VR.reduce((t, x) => t + x.r.mant, 0);
  const al = [],
    gAl = [];
  VR.forEach(({ v, r }) => {
    const nm = multi ? v.n + ": " : "";
    r.al.forEach((x) => al.push(x.replace(/^(🔴|🟠) /, "$1 " + nm)));
    if (r.gasAl) gAl.push(r.gasAl.replace("⛽ ", "⛽ " + nm));
  });
  $("alerts").innerHTML =
    al.map((x) => `<div class="note bad" style="font-size:14px;margin:0 0 6px">${x}</div>`).join("") +
    gAl
      .map((x) => `<div class="note" style="font-size:14px;margin:0 0 6px;color:#f59e0b">${x}</div>`)
      .join("");
  notifyAl(al, A.remA, A.remB);
  GR[0][1] = (multi ? "🚘 Vehículos" : VI[S.vehs[0].t] + " " + S.vehs[0].n) + ": separar (incluye gasolina)";
  // ---- Paso 3: tarjetas de crédito y deudas: cuotas del mes ----
  const TCR = S.cuentas.filter((c) => c.tc).map((c) => [c, tcCalc(c)]);
  const cuotas = S.deudas.reduce((a, d) => a + d.q, 0) + TCR.reduce((a, x) => a + x[1].cuota, 0);
  const inter =
    S.deudas.reduce((a, d) => a + d.s * (Math.pow(1 + d.t / 100, 1 / 12) - 1), 0) +
    TCR.reduce((a, x) => a + x[1].it, 0);
  TCR.forEach(([c, r]) => {
    const col = tcTone(r.p),
      e = $("tcm_" + c.id),
      t = $("tct_" + c.id);
    if (t)
      t.innerHTML = r.cupo > 0 ? `<span style="color:${col}">${Math.round(r.p * 100)}% usado</span>` : "";
    if (e)
      e.innerHTML =
        `<div class="li"><span>Llevas gastado</span><b style="color:${r.cupo ? col : "var(--tx)"}">${f(r.usado)}${r.cupo ? " de " + f(r.cupo) : ""}</b></div>` +
        (r.cupo
          ? `<div class="meter"><i style="width:${Math.min(100, r.p * 100)}%;background:${col}"></i></div><div class="li"><span>Disponible</span><b style="color:${col}">${f(Math.max(0, r.disp))}</b></div><div class="note" style="margin-top:0;color:${col}">${tcMsg(r.p)} (${Math.round(r.p * 100)}%)</div>`
          : '<div class="note">Escribe el cupo en ⚙️ Datos de la tarjeta para ver cuánto te queda.</div>') +
        `<div class="li" style="margin-top:6px"><span>Separar este mes para el pago</span><b>${f(r.cuota)}</b></div>` +
        (r.it > 0
          ? `<div class="note" style="margin-top:0">Incluye unos ${f(r.it)} de intereses.</div>`
          : "") +
        (r.pm > 0
          ? `<div class="li"><span>Ya abonaste este mes</span><b class="ok">${f(r.pm)}</b></div>`
          : "") +
        (r.act.length
          ? '<div class="sec">Compras que estás pagando</div>' +
            r.act
              .map(
                (a) =>
                  `<div class="li"><span>${esc(a.x.n || a.x.c || (a.x.r ? "Avance en efectivo" : "Compra"))} · cuota ${a.k + 1} de ${a.n}</span><b>${f(a.ca + a.ii)}</b></div>`,
              )
              .join("")
          : "");
  });
  const tcAl = TCR.filter(([c, r]) => r.cupo > 0 && r.p >= 0.75)
    .map(
      ([c, r]) =>
        `<div class="note" style="font-size:14px;margin:0 0 6px;color:${tcTone(r.p)}">💳 ${esc(c.n)}: llevas el ${Math.round(r.p * 100)}% del cupo (${f(r.usado)} de ${f(r.cupo)}).</div>`,
    )
    .join("");
  if (tcAl) $("alerts").insertAdjacentHTML("beforeend", tcAl);
  // ---- Paso 4: ahorro de viajes. i = rendimiento mensual (solo informativo) ----
  // Aporte = (meta − lo que ya tienes) ÷ meses.
  const i = Math.pow(1 + S.tasa / 100, 1 / 12) - 1,
    n = S.plazo;
  const fa = n > 0 ? n : 0,
    faI = n > 0 ? (i > 0 ? (Math.pow(1 + i, n) - 1) / i : n) : 0;
  const gV = sV,
    need = fa > 0 ? Math.max(0, S.meta - sV) / fa : 0,
    ap = S.auto ? need : S.aporte;
  $("aporte").disabled = S.auto;
  if (S.auto) $("aporte").value = Math.round(need) || "";
  const fv = sV + ap * fa,
    rVi = Math.max(0, sV * Math.pow(1 + i, n) + ap * faI - fv);
  // ---- Paso 5: servicios y suscripciones (¿vale la pena cada uno?) ----
  let sv = 0,
    ahorro = 0,
    cats = {};
  S.serv.forEach((s, i) => {
    const act = s.e != "d",
      con = s.m == "c",
      mu = (s.u || 0) * 4.345,
      cpu = con ? s.c : mu > 0 ? s.c / mu : Infinity,
      ok = s.v > 0 && cpu <= s.v,
      bad = s.c > 0 && ((!con && s.u <= 0) || (s.v > 0 && !ok));
    if (act) {
      sv += s.c;
      cats[s.cat] = (cats[s.cat] || 0) + s.c;
      if (bad) ahorro += s.c;
    }
    const e = $("sv" + i);
    if (!e) return;
    const no = act ? `cancelarlo ahorra ${f(s.c)}/mes (${f(s.c * 12)}/año)` : "mejor no contratarlo";
    e.textContent =
      !con && s.u <= 0
        ? s.c > 0
          ? `⚠️ Sin uso: ${no}.`
          : ""
        : (con ? `Te cuesta ${f(s.c / 30)} al día. ` : `Te cuesta ${f(cpu)} por uso (${s.u} por semana). `) +
          (s.v <= 0
            ? con
              ? "Define cuánto pagarías al mes para evaluarlo."
              : "Define cuánto pagarías por uso para evaluarlo."
            : ok
              ? act
                ? "✅ Vale la pena."
                : "✅ Sería rentable."
              : `⚠️ Pagas más de lo que vale para ti: ${no}.`);
  });
  $("servOut").innerHTML =
    Object.keys(cats)
      .map((k) => `<div class="li"><span>${k}</span><b>${f(cats[k])}</b></div>`)
      .join("") +
    (sv ? `<div class="li"><span>Total servicios</span><b>${f(sv)}/mes</b></div>` : "") +
    (ahorro
      ? `<div class="li"><span>Ahorro si cancelas los no rentables</span><b class="ok">${f(ahorro)}/mes · ${f(ahorro * 12)}/año</b></div>`
      : "");
  // ---- Paso 6: fondo de imprevistos y ahorros propios ----
  const iF = Math.pow(1 + S.tasa / 100, 1 / 12) - 1,
    nF = Math.min(6, Math.max(1, S.fPlazo || 6));
  const faF = iF > 0 ? (Math.pow(1 + iF, nF) - 1) / iF : nF;
  const fondo = Math.max(0, (S.fondoMeta - sF) / nF);
  let ahX = 0;
  const ahL = [];
  S.ahos.forEach((a, k) => {
    const n2 = Math.max(1, a.plazo || 12),
      fa2 = i > 0 ? (Math.pow(1 + i, n2) - 1) / i : n2,
      s0 = a.s || 0,
      nd = Math.max(0, (a.meta || 0) - s0) / n2,
      au = a.auto !== false,
      v = au ? nd : a.ap || 0,
      fv2 = s0 + v * n2,
      rd2 = Math.max(0, s0 * Math.pow(1 + i, n2) + v * fa2 - fv2);
    ahX += v;
    ahL.push([a, v]);
    const inp = $("aa" + k);
    if (inp) {
      inp.disabled = au;
      if (au && document.activeElement !== inp) inp.value = fm(nd);
    }
    const t = $("ta" + k);
    if (t) t.textContent = v > 0 ? f(v) + "/mes" : a.meta > 0 && fv2 >= a.meta ? "✅" : "";
    const e = $("an" + k);
    if (e)
      e.innerHTML = !(a.meta > 0)
        ? '<div class="note">Define la meta para calcular el aporte.</div>'
        : `<div class="li"><span>Aporte mensual${au ? " (automático)" : ""}</span><b>${f(v)}</b></div><div class="li"><span>Tendrás en ${n2} meses</span><b>${f(fv2)}</b></div>` +
          (rd2 > 0
            ? `<div class="note ok" style="margin-top:2px">💡 Además generarías cerca de ${f(rd2)} de rendimiento (informativo).</div>`
            : "") +
          (fv2 >= a.meta
            ? '<div class="note ok">✅ Con esto alcanzas la meta.</div>'
            : `<div class="note bad">Te faltarían ${f(a.meta - fv2)}: sube el aporte o el plazo.</div>`);
  });
  // ---- Paso 7: armar el plan del mes (lo que aparece en el checklist) ----
  // pl(clave, texto, valor, grupo). Grupos: 'moto' vehículos, 'aho' ahorros, 'pag' pagos.
  plan = [];
  const pl = (k, t, v, g) => {
    if (v > 0) plan.push({ k, t, v, g });
  };
  VR.forEach(({ v, r }) => {
    const sf = v.id == "main" ? "" : "_" + v.id,
      nm = multi ? " (" + v.n + ")" : "";
    pl("gas" + sf, "Gasolina del mes" + nm, r.gas, "moto");
    pl("svc" + sf, "Servicio por km" + nm + " (aceite, filtros, bujía…)", r.svc, "moto");
    r.mantL.forEach(([m, x], i) =>
      pl(
        (v.id == "main" ? "m" : "m" + sf + "_") + i,
        "Pago con fecha" + nm + ": " + (m.n || "sin nombre") + (m.f ? " (" + m.f + ")" : ""),
        x,
        "moto",
      ),
    );
  });
  pl("fondo", "Fondo de imprevistos", fondo, "aho");
  pl("viaje", "Ahorro para viajes", ap, "aho");
  ahL.forEach(([a, v]) => pl("ah_" + a.id, "Ahorro: " + (a.n || "sin nombre"), v, "aho"));
  TCR.forEach(([c, r]) => pl("tc_" + c.id, "Tarjeta " + c.n + ": pago del mes", r.cuota, "pag"));
  S.deudas.forEach((d, i) => pl("d" + i, "Cuota: " + (d.n || "deuda"), d.q, "pag"));
  pl("serv", "Servicios y suscripciones", sv, "pag");
  // ---- Paso 8: LIBRE PARA MÍ ----
  // freed = lo marcado como "no pude" en el checklist (se libera).
  const cc = S.chk[mes()] || {},
    freed = plan.filter((p) => cc[p.k] == "no").reduce((s, p) => s + p.v, 0);
  const ext = S.tx.filter((x) => x.t == "i" && x.d.slice(0, 7) == mes()).reduce((a, x) => a + x.v, 0);
  const LM = libreMov(mes()),
    gastosR = LM.gastos,
    movR = LM.mov,
    gmfM = LM.gmf;
  const out = gas + svc + mant + fondo + sv + cuotas + ap + ahX,
    libre = SAL + ext - out + freed - gastosR - movR - gmfM;
  $("retFNote").textContent = `Retirado: ${f(rF)} · Saldo disponible del fondo: ${f(sF)}`;
  $("retVNote").textContent = `Retirado: ${f(rV)} · Saldo disponible para viajes: ${f(sV)}`;
  $("tasaNote").textContent =
    (stale(S.tFecha) || "") +
    " Solo se usa para mostrarte cuánto generan tus ahorros; no cambia tus aportes.";
  // ---- Paso 9: dibujar totales de cada sección, el resumen y la barra ----
  const T = (k, v) => {
    $(k).textContent = v > 0 ? f(v) + "/mes" : "";
  };
  T("t_gas", A.gas);
  T("t_svc", A.svc);
  T("t_mant", A.mant);
  T("t_fondo", fondo);
  T("t_moto", gas + svc + mant);
  T("t_serv", sv);
  T("t_deu", cuotas);
  T("t_aho", ap + fondo + ahX);
  $("t_tasa").textContent =
    S.tasa > 0
      ? String(S.tasa).replace(".", ",") + "% E.A." + (stale(S.tFecha) ? " ⚠️" : "")
      : "Sin definir ⚠️";
  T("t_viaje", ap);
  $("fondoNote").textContent =
    S.fondoMeta <= 0
      ? "Define la meta (ej: 2 meses de gastos o una reparación fuerte)."
      : fondo === 0
        ? "✅ Fondo completo: no hay aporte hasta que lo uses."
        : `Aporte automático: ${f(fondo)}/mes durante ${nF} meses; luego solo mantén el saldo.`;
  const L = $("libre");
  L.textContent = f(libre);
  L.className = "big " + (libre >= 0 ? "ok" : "bad");
  $("libreSub").textContent =
    SAL <= 0
      ? "Registra tu salario en el checklist del mes para calcular lo que te queda libre para ti."
      : libre >= 0
        ? `≈ ${f(libre / 4.345)} por semana · ${f(libre / 30)} por día` +
          (SAL > 0 ? ` · ${((libre / (SAL + ext)) * 100).toFixed(0)}% de lo que te entró` : "")
        : `⚠️ Te faltan ${f(-libre)} al mes: reduce gastos o baja algún aporte.`;
  const items = [
    ["Gasolina", gas, "#f59e0b"],
    ["Servicio por km", svc, "#0ea5e9"],
    ["Pagos con fecha", mant, "#60a5fa"],
    ["Fondo imprevistos", fondo, "#22d3ee"],
    ["Servicios y suscripciones", sv, "#14b8a6"],
    ["Deudas y tarjetas", cuotas, "#ef4444"],
    ["Ahorro viajes", ap, "#10b981"],
    ["Otros ahorros", ahX, "#a78bfa"],
  ];
  const base = Math.max(SAL + ext, out) || 1;
  const base2 = Math.max(SAL + ext, out + gastosR + movR + gmfM) || 1;
  $("bar").innerHTML = [...items, ["g", gastosR, "#f472b6"], ["m", movR, "#2dd4bf"], ["x", gmfM, "#ff6b6b"]]
    .map((x) => `<i style="width:${(x[1] / base2) * 100}%;background:${x[2]}"></i>`)
    .join("");
  $("sum").innerHTML =
    `<div class="li"><span>Salario</span><b>${f(SAL)}</b></div>${ext > 0 ? `<div class="li"><span>+ Ingresos extra del mes</span><b class="ok">${f(ext)}</b></div>` : ""}` +
    items
      .map(
        (x) =>
          `<div class="li"><span style="color:${x[2]}">● ${x[0]}</span><b style="color:${x[2]}">${f(x[1])}</b></div>`,
      )
      .join("") +
    `<div class="li"><span>− Total gastos y aportes</span><b>${f(out)}</b></div>${freed > 0 ? `<div class="li"><span>+ Liberado (pagos que no pudiste hacer)</span><b class="ok">${f(freed)}</b></div>` : ""}${
      gastosR > 0
        ? `<div class="li"><span style="color:#f472b6">● Gastos registrados del mes</span><b style="color:#f472b6">−${f(gastosR)}</b></div>` +
          Object.entries(LM.cats)
            .sort((a, b) => b[1] - a[1])
            .map(
              ([k, v]) =>
                `<div class="li" style="padding:1px 0 1px 16px;font-size:13px"><span>${esc(k)}</span><span style="color:#f472b6">${f(v)}</span></div>`,
            )
            .join("")
        : ""
    }${movR > 0 ? `<div class="li"><span style="color:#2dd4bf">● Giros y retiros del mes</span><b style="color:#2dd4bf">−${f(movR)}</b></div>` : ""}${gmfM > 0 ? `<div class="li"><span style="color:#ff6b6b">● 4x1000 del mes</span><b class="bad">−${f(gmfM)}</b></div>` : ""}<div class="li"><span>= Libre para mí</span><b class="${libre >= 0 ? "ok" : "bad"}">${f(libre)}</b></div>` +
    (LM.tc > 0
      ? `<div class="note" style="margin:0 0 4px">💳 Compras con tarjeta de crédito este mes: ${f(LM.tc)}. No se restan aquí: se pagan con la cuota de la tarjeta (en Deudas y tarjetas).</div>`
      : "") +
    (LM.pl > 0
      ? `<div class="note" style="margin:0 0 4px">✅ Pagos ya incluidos en el plan: ${f(LM.pl)} (no se restan dos veces).</div>`
      : "") +
    (S.deudas.length || TCR.length
      ? `<div class="li"><span>De tus cuotas, intereses / abono a capital</span><b>${f(inter)} / ${f(cuotas - inter)}</b></div>`
      : "") +
    (SAL > 0
      ? `<div class="li"><span>% del salario comprometido</span><b>${((out / SAL) * 100).toFixed(0)}%</b></div>`
      : "");
  $("ahorroOut").innerHTML =
    `<div class="li"><span>Aporte mensual${S.auto ? " (automático)" : ""}</span><b>${f(ap)}</b></div>
  <div class="li"><span>Tendrás en ${n} meses</span><b>${f(fv)}</b></div>
  ${rVi > 0 ? `<div class="note ok">💡 Además generarías cerca de ${f(rVi)} de rendimiento en ese tiempo (informativo).</div>` : ""}` +
    (S.meta > 0 && !S.auto
      ? `<div class="li"><span>${fv >= S.meta ? "✅ Alcanzas la meta" : "Te faltan"}</span><b>${fv >= S.meta ? "" : f(S.meta - fv)}</b></div>`
      : "");
  {
    const B = [
      ["🛟 Fondo de imprevistos", sF, "#22d3ee"],
      ["✈️ Viajes", sV, "#10b981"],
      ...S.ahos.map((a) => ["🎯 " + (a.n || "Ahorro"), a.s || 0, "#a78bfa"]),
      ...VR.map(({ v, r }) => [
        "🔧 Servicio por km" + (multi ? " (" + v.n + ")" : ""),
        r.svcAcc || 0,
        "#0ea5e9",
      ]),
    ].filter((x) => x[1] > 0);
    const tot = B.reduce((a, x) => a + x[1], 0),
      g = tot * i;
    $("rendNote").innerHTML =
      i > 0 && g >= 1
        ? `💡 Este mes tus ahorros generan cerca de <b class="ok">${f(g)}</b> de rendimiento. Es informativo: no se descuenta de tus aportes.`
        : "";
    $("rendBox").innerHTML = !(S.tasa > 0)
      ? '<div class="note">Escribe la tasa de rendimiento para ver cuánto generan tus ahorros cada mes.</div>'
      : !B.length
        ? '<div class="note">Cuando tengas dinero ahorrado aquí verás cuánto genera cada mes.</div>'
        : '<div class="note" style="margin:0 0 4px">💡 Lo que genera tu dinero ahorrado este mes (informativo, no cambia tus aportes):</div>' +
          B.map(
            (x) =>
              `<div class="li"><span style="color:${x[2]}">${esc(x[0])} · ${f(x[1])}</span><b class="ok">+${f(x[1] * i)}</b></div>`,
          ).join("") +
          `<div class="li"><span>Total del mes</span><b class="ok">+${f(g)}</b></div>`;
  }
  {
    const ing = SAL + ext,
      gR = mData(mes()).gas;
    let ob = "";
    if (ing > 0) {
      if (libre < 0)
        ob += `<div class="warn"><b>🚨 Tus gastos del mes superan tus ingresos</b>Lo que tienes que cubrir este mes (${f(out)}) es ${f(-libre)} más de lo que te entra (${f(ing)}). Revisa qué gasto o aporte puedes bajar.</div>`;
      if (gR > ing)
        ob += `<div class="warn"><b>🚨 Ya gastaste más de lo que ganaste este mes</b>Tus gastos registrados suman ${f(gR)}: ${f(gR - ing)} por encima de tus ingresos (${f(ing)}).</div>`;
      else if (gR >= ing * 0.85)
        ob += `<div class="warn amb"><b>⚠️ Ojo: ya usaste el ${Math.round((gR / ing) * 100)}% de tus ingresos</b>Te quedan ${f(ing - gR)} antes de gastar más de lo que te entró este mes.</div>`;
    }
    $("overBox").innerHTML = ob;
  }
  // ---- Paso 10: guardar la "foto" del mes, dibujar las demás partes y guardar ----
  libreG = libre;
  if (SAL > 0 || out > 0)
    S.snap[mes()] = { sal: Math.round(SAL), out: Math.round(out), libre: Math.round(libre) };
  renderChk();
  renderTx();
  tintSubs();
  if ($("hmView").classList.contains("on")) renderHM();
  maskAll();
  save();
}
