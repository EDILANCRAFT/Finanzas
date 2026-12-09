/* ==========================================================================
 * VEHÍCULOS — gasolina, mantenimiento por km, odómetro y pagos con fecha
 * --------------------------------------------------------------------------
 * El vehículo SELECCIONADO guarda sus datos directamente en S (S.km, S.tank, S.odo...).
 * Los demás vehículos guardan los suyos en S.vData[id].
 * Al cambiar de vehículo, vSwitch() intercambia esos datos.
 *
 * vehCalc(V) hace todos los cálculos de UN vehículo y devuelve cuánto separar al mes.
 * ========================================================================== */

// Última lectura del odómetro del vehículo seleccionado.
const curOdo = () => (S.odo.length ? S.odo[0].km : 0);

// Guarda una lectura del odómetro (no puede ser menor que la anterior).
function addOdo() {
  const v = parseFloat($("odoIn").value);
  if (!(v > 0) || (S.odo.length && v < S.odo[0].km)) {
    $("odoIn").style.borderColor = "var(--bad)";
    return;
  }
  $("odoIn").style.borderColor = "";
  $("odoIn").value = "";
  S.odo.unshift({ d: isoL(new Date()), km: v });
  calc();
}

// Borra una lectura del odómetro.
function delOdo(i) {
  S.odo.splice(i, 1);
  calc();
}

// Registra que hiciste el mantenimiento básico ('b') o avanzado ('a'):
// reinicia el conteo de km y lo anota en el historial.
function doneSvc(t) {
  const sm = (a) => a.reduce((s, p) => s + (p.c || 0), 0),
    bC = sm(S.bP),
    aC = bC + sm(S.aP),
    td = isoL(new Date()),
    K = t.toUpperCase();
  const c = M($("cost" + K).value) || (t == "b" ? bC : aC),
    odo = parseFloat($("odoSvc").value) || curOdo();
  if (odo > 0) {
    S.cyc.bk = odo;
    if (t == "a") S.cyc.ak = odo;
    if (!S.odo.length || odo > S.odo[0].km) S.odo.unshift({ d: td, km: odo });
  }
  S.log.unshift({ d: td, t: "Mantenimiento " + (t == "b" ? "básico" : "avanzado"), c, km: odo || 0 });
  $("cost" + K).value = "";
  $("odoSvc").value = "";
  calc();
}

// Registra que pagaste un pago con fecha y lo renueva un año.
function paid(i) {
  const m = S.mant[i];
  if (!(m.c > 0)) return;
  S.log.unshift({ d: isoL(new Date()), t: "Pago: " + (m.n || "sin nombre"), c: m.c });
  if (m.f) {
    const d = new Date(m.f + "T00:00:00");
    d.setFullYear(d.getFullYear() + 1);
    m.f = isoL(d);
  }
  lists();
  calc();
}

// Guarda una tanqueada: km recorridos, cuánto pagaste y galones.
function addTank() {
  const km = parseFloat($("tkm").value),
    c = M($("tc").value),
    g = parseFloat($("tg").value) || 0;
  if (!(km > 0 && c > 0)) {
    ["tkm", "tc"].forEach((i) => {
      if (!(M($(i).value) > 0)) $(i).style.borderColor = "var(--bad)";
    });
    return;
  }
  ["tkm", "tc", "tg"].forEach((i) => {
    $(i).value = "";
    $(i).style.borderColor = "";
  });
  S.tank.unshift({ d: isoL(new Date()), km, c, g });
  calc();
}

// Borra una tanqueada.
function delTank(i) {
  S.tank.splice(i, 1);
  calc();
}

// Datos que pertenecen a cada vehículo (se intercambian al cambiar de vehículo).
const VK = [
  "km",
  "rend",
  "precio",
  "tank",
  "gasTrend",
  "gasMarg",
  "bP",
  "aP",
  "bK",
  "aK",
  "cyc",
  "odo",
  "aviso",
  "log",
  "mant",
];

// Datos iniciales de un vehículo nuevo. Un carro arranca con repuestos y km de carro.
function vNew(t) {
  const car = t != "moto",
    t0 = isoL(new Date());
  return {
    km: 0,
    rend: 0,
    precio: S.precio || 0,
    tank: [],
    gasTrend: true,
    gasMarg: 0,
    bP: car
      ? [
          { n: "Aceite", c: 0 },
          { n: "Filtro de aceite", c: 0 },
        ]
      : [
          { n: "Aceite", c: 0 },
          { n: "Filtro de aceite", c: 0 },
          { n: "O-ring", c: 0 },
        ],
    aP: car
      ? [
          { n: "Filtro de aire", c: 0 },
          { n: "Filtro de combustible", c: 0 },
          { n: "Bujías", c: 0 },
        ]
      : [
          { n: "Filtro de aire", c: 0 },
          { n: "Bujía", c: 0 },
          { n: "Ajuste de válvulas (mecánico)", c: 0 },
        ],
    bK: car ? 5000 : 3000,
    aK: car ? 10000 : 9000,
    cyc: { b: t0, a: t0, bk: 0, ak: 0 },
    odo: [],
    aviso: car ? 500 : 300,
    log: [],
    mant: [],
  };
}

// Pone en los campos los datos del vehículo seleccionado.
function vFill() {
  ["bK", "aK", "aviso", "km", "rend", "precio"].forEach((id) => ($(id).value = S[id] || ""));
  $("gasTrend").checked = S.gasTrend !== false;
  $("gasMarg").value = S.gasMarg || "";
  ["tkm", "tc", "tg", "odoIn", "odoSvc", "costB", "costA"].forEach((i) => {
    $(i).value = "";
    $(i).style.borderColor = "";
  });
}

// Cambia de vehículo: guarda los datos del actual en S.vData y trae los del nuevo.
function vSwitch(id, keep) {
  if (id == S.vAct || !S.vData[id]) return;
  const o = {};
  VK.forEach((k) => (o[k] = S[k]));
  S.vData[S.vAct] = o;
  const d = S.vData[id];
  VK.forEach((k) => {
    S[k] = d[k];
  });
  delete S.vData[id];
  S.vAct = id;
  vFill();
  lists();
  calc();
  vUI();
  const b = $("vBody");
  if (b && !RM.matches)
    b.animate(
      { opacity: [0, 1], transform: ["translateX(12px)", "none"] },
      { duration: 260, easing: "ease-out" },
    );
}

// Muestra u oculta el formulario de "Nuevo vehículo".
function vAddShow(o) {
  $("vAdd").hidden = !o;
  if (o) {
    $("vAn").value = "";
    $("vAn").focus();
  }
}

// Crea un vehículo nuevo y lo selecciona.
function vAdd() {
  const t = $("vAt").value,
    id = "v" + Date.now().toString(36),
    n =
      $("vAn").value.trim() ||
      { moto: "Moto", carro: "Carro", otro: "Vehículo" }[t] + " " + (S.vehs.length + 1);
  S.vehs.push({ id, n, t });
  S.vData[id] = vNew(t);
  vAddShow(0);
  vSwitch(id);
}

// Cambia el nombre del vehículo seleccionado.
function vRen(v) {
  const m = S.vehs.find((x) => x.id == S.vAct);
  m.n = v.trim() || m.n;
  vUI();
  calc();
}

// Cambia el tipo (moto, carro, otro) del vehículo seleccionado.
function vTipo(t) {
  S.vehs.find((x) => x.id == S.vAct).t = t;
  vUI();
  calc();
}

// Elimina el vehículo seleccionado y todos sus datos (pide dos toques).
function vDel(b) {
  if (S.vehs.length < 2) return;
  if (!b.dataset.c) {
    b.dataset.c = 1;
    b.textContent = "¿Seguro? Se borran sus datos. Toca otra vez";
    setTimeout(() => {
      if (b.isConnected) {
        delete b.dataset.c;
        b.textContent = "Eliminar este vehículo";
      }
    }, 3500);
    return;
  }
  const id = S.vAct,
    nx = S.vehs.find((x) => x.id != id).id;
  vSwitch(nx);
  delete S.vData[id];
  S.vehs = S.vehs.filter((x) => x.id != id);
  vUI();
  calc();
}

// Dibuja los botones de vehículos y actualiza el título de la pestaña.
function vUI() {
  const multi = S.vehs.length > 1,
    a = S.vehs.find((x) => x.id == S.vAct);
  $("vChips").innerHTML =
    (multi
      ? S.vehs
          .map(
            (v) =>
              `<button class="chip${v.id == S.vAct ? " on" : ""}" onclick="vSwitch('${v.id}')" aria-pressed="${v.id == S.vAct}">${VI[v.t]} ${esc(v.n)}</button>`,
          )
          .join("")
      : "") +
    `<button class="chip add" onclick="vAddShow($('vAdd').hidden)">+ ${multi ? "Agregar" : "Agregar otro vehículo"}</button>`;
  $("vName").value = a.n;
  $("vType").value = a.t;
  $("vDelB").hidden = !multi;
  $("vSum").textContent = VI[a.t] + " " + a.n;
  const ttl = multi ? "🚘 Vehículos" : VI[a.t] + " " + a.n,
    tile = $("t_moto").closest(".tile"),
    pg = $("km").closest(".page");
  if (tile) tile.querySelector(".tt").textContent = ttl;
  if (pg) {
    pg.querySelector("h1").textContent = ttl;
    pg.setAttribute("aria-label", ttl);
  }
}

// Junta una lista (ej: 'tank') de todos los vehículos.
const allV = (k) => [...(S[k] || []), ...Object.values(S.vData).flatMap((d) => d[k] || [])];

// Ícono de cada tipo de vehículo.
const VI = { moto: "🏍️", carro: "🚗", otro: "🚙" };

// Elemento "falso": para calcular un vehículo sin dibujarlo en pantalla.
const NOEL = { style: {} };

// Calcula todo de UN vehículo. V = sus datos. ui = true si es el seleccionado
// (entonces también dibuja sus secciones); si es false solo calcula.
// Devuelve: gasolina, servicio por km y pagos con fecha por mes, avisos, etc.
function vehCalc(V, ui) {
  const $ = ui ? (id) => document.getElementById(id) : () => NOEL;
  let gasAl = "";
  // -- Gasolina --
  // Se usan las últimas 10 tanqueadas. cpkR = costo real por km.
  // rendR = km por galón real. lastP = precio del galón en la última tanqueada.
  const tk = V.tank.slice(0, 10),
    sK = tk.reduce((s, x) => s + x.km, 0),
    sC = tk.reduce((s, x) => s + x.c, 0),
    tg = tk.filter((x) => x.g > 0),
    sG = tg.reduce((s, x) => s + x.g, 0),
    sKg = tg.reduce((s, x) => s + x.km, 0),
    sCg = tg.reduce((s, x) => s + x.c, 0);
  const cpkR = sK > 0 ? sC / sK : 0,
    cpkE = V.rend > 0 ? V.precio / V.rend : 0;
  const rendR = sG > 0 ? sKg / sG : 0,
    lastT = tg[0],
    lastP = lastT ? lastT.c / lastT.g : 0;
  // Costo por km: con el precio más reciente (L), o el promedio (R), o el estimado (E).
  const cpkL = rendR > 0 && lastP > 0 ? lastP / rendR : 0,
    cpkB = cpkL || cpkR || cpkE,
    src = cpkL ? "L" : cpkR ? "R" : cpkE ? "E" : "";
  // Tendencia del precio: precio promedio del galón por mes (últimos 6 meses)
  // y cuánto sube en promedio cada mes (tr, máximo ±10%).
  const byMP = {};
  V.tank
    .filter((x) => x.g > 0 && x.c > 0)
    .forEach((x) => {
      const m = x.d.slice(0, 7);
      byMP[m] = byMP[m] || { c: 0, g: 0 };
      byMP[m].c += x.c;
      byMP[m].g += x.g;
    });
  const pm = Object.keys(byMP)
    .sort()
    .slice(-6)
    .map((m) => [m, byMP[m].c / byMP[m].g]);
  const mIx = (m) => +m.slice(0, 4) * 12 + +m.slice(5, 7);
  let tr = 0,
    dmT = 0;
  if (pm.length >= 2) {
    dmT = mIx(pm[pm.length - 1][0]) - mIx(pm[0][0]);
    if (dmT >= 1 && pm[0][1] > 0)
      tr = Math.max(-0.1, Math.min(0.1, Math.pow(pm[pm.length - 1][1] / pm[0][1], 1 / dmT) - 1));
  }
  const trOn = V.gasTrend !== false,
    pF = trOn && tr > 0 ? 1 + tr : 1,
    mg = Math.max(0, V.gasMarg || 0) / 100;
  // Gasolina del mes = base + aumento por tendencia + margen de seguridad.
  const gasB = V.km * cpkB,
    gasT = gasB * (pF - 1),
    gasM = (gasB + gasT) * mg,
    gas = gasB + gasT + gasM,
    cpk = V.km > 0 ? gas / V.km : cpkB;
  {
    const L = [];
    if (src == "L")
      L.push(
        `<div class="li"><span>Precio del galón (última tanqueada, ${lastT.d})</span><b>${f(lastP)}</b></div><div class="li"><span>Tu rendimiento real</span><b>${rendR.toFixed(1)} km/galón</b></div>`,
      );
    else if (src == "R")
      L.push(
        '<div class="note bad">Tus tanqueadas no tienen galones: la app usa el promedio de costo por km y reacciona lento si sube el precio. Anota los galones en la próxima.</div>',
      );
    else
      L.push(
        '<div class="note">Usando tu precio y rendimiento estimados. Registra tanqueadas con galones para usar datos reales.</div>',
      );
    if (pm.length >= 2 && dmT >= 1) {
      const tot = (pm[pm.length - 1][1] / pm[0][1] - 1) * 100;
      L.push(
        `<div class="li"><span>Tendencia (${dmT} ${dmT == 1 ? "mes" : "meses"}: ${f(pm[0][1])} → ${f(pm[pm.length - 1][1])})</span><b class="${tr > 0 ? "bad" : "ok"}">${tr > 0 ? "▲ +" : "▼ "}${(tr * 100).toFixed(1).replace(".", ",")}% al mes</b></div>`,
      );
      L.push(
        tr > 0
          ? trOn
            ? `<div class="note">Proyección para el próximo mes: ${f(lastP ? lastP * pF : pm[pm.length - 1][1] * pF)} por galón.</div>`
            : '<div class="note">La proyección está apagada.</div>'
          : '<div class="note ok">El precio no viene subiendo, así que no se proyecta aumento.</div>',
      );
      if (Math.abs(tot) >= 3)
        L.push(
          `<div class="note ${tot > 0 ? "bad" : "ok"}">La gasolina te ha ${tot > 0 ? "subido" : "bajado"} ${Math.abs(tot).toFixed(0)}% en ${dmT == 1 ? "el último mes" : "los últimos " + dmT + " meses"}.</div>`,
        );
    } else
      L.push(
        '<div class="note">Para ver la tendencia necesitas tanqueadas con galones en al menos dos meses distintos.</div>',
      );
    if (gas > 0)
      L.push(
        `<div class="li" style="margin-top:6px"><span>Base</span><b>${f(gasB)}</b></div>` +
          (gasT > 0
            ? `<div class="li"><span>+ Por tendencia</span><b class="bad">${f(gasT)}</b></div>`
            : "") +
          (gasM > 0
            ? `<div class="li"><span>+ Margen ${Math.round(mg * 100)}%</span><b>${f(gasM)}</b></div>`
            : "") +
          `<div class="li"><span>= Separar para gasolina</span><b>${f(gas)}/mes</b></div>`,
      );
    $("gpOut").innerHTML = L.join("");
    $("t_gp").textContent = [
      tr > 0 && trOn ? "▲ " + (tr * 100).toFixed(1).replace(".", ",") + "%" : "",
      mg > 0 ? "+" + Math.round(mg * 100) + "% margen" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    gasAl =
      pm.length >= 2 && dmT >= 1 && pm[pm.length - 1][1] / pm[0][1] - 1 >= 0.03
        ? `⛽ La gasolina te ha subido ${((pm[pm.length - 1][1] / pm[0][1] - 1) * 100).toFixed(0)}% en ${dmT == 1 ? "el último mes" : "los últimos " + dmT + " meses"}${trOn ? ": ya lo estoy proyectando" : ""}.`
        : "";
  }
  // Km al mes según las tanqueadas registradas.
  const asc = [...tk].reverse();
  let kmR = 0;
  if (asc.length >= 2) {
    const sp =
      (new Date(asc[asc.length - 1].d + "T00:00:00") - new Date(asc[0].d + "T00:00:00")) / (30.44 * 864e5);
    if (sp >= 0.3) kmR = asc.slice(1).reduce((s, x) => s + x.km, 0) / sp;
  }
  $("tankOut").innerHTML =
    (cpkR ? `<div class="li"><span>Costo real por km</span><b>${f(cpkR)}</b></div>` : "") +
    (sG > 0
      ? `<div class="li"><span>Rendimiento real</span><b>${(sKg / sG).toFixed(1)} km/galón</b></div><div class="li"><span>Precio promedio pagado</span><b>${f(sCg / sG)}/galón</b></div>`
      : "") +
    (kmR > 0
      ? `<div class="li"><span>Km al mes según tus registros</span><b>~${Math.round(kmR)}</b></div><button onclick="S.km=${Math.round(kmR)};$('km').value=S.km;calc()">Usar como mis km al mes</button>`
      : "");
  $("tankLog").innerHTML = tk
    .map(
      (x, i) =>
        `<div class="li"><span>${x.d} · ${x.km} km${x.g ? " · " + x.g + " gal" : ""}</span><span>${f(x.c)} <button class="x" onclick="delTank(${i})">✕</button></span></div>`,
    )
    .join("");
  $("t_tank").textContent = V.tank.length ? V.tank.length + " registros" : "";
  // -- Servicio por km --
  // bC = costo del básico. aC = costo del avanzado (básico + extras).
  // Ahorro al mes = (km al mes ÷ cada cuántos km) × costo.
  const sum = (a) => a.reduce((s, p) => s + (p.c || 0), 0),
    bC = sum(V.bP),
    aC = bC + sum(V.aP);
  $("t_bP").textContent = f(bC);
  $("t_aP").textContent = "+" + f(aC - bC);
  $("bTot").textContent = f(bC);
  $("aTot").textContent = f(aC);
  const svc = (V.bK > 0 ? (V.km / V.bK) * bC : 0) + (V.aK > 0 ? (V.km / V.aK) * Math.max(0, aC - bC) : 0);
  // Km recorridos desde el último mantenimiento y cuántos faltan (remB / remA).
  const odo = V.odo.length ? V.odo[0].km : 0,
    kB = odo > 0 && V.cyc.bk > 0 ? Math.max(0, odo - V.cyc.bk) : null,
    kA = odo > 0 && V.cyc.ak > 0 ? Math.max(0, odo - V.cyc.ak) : null;
  const remB = kB == null || !(V.bK > 0) ? null : V.bK - kB,
    remA = kA == null || !(V.aK > 0) ? null : V.aK - kA;
  $("cycB").textContent =
    bC > 0
      ? remB == null
        ? "Anota el odómetro del último básico y tu lectura actual para ver el progreso."
        : `Ahorrado para el próximo básico: ${f(bC * Math.min(1, kB / V.bK))} de ${f(bC)} · toca a los ${V.cyc.bk + V.bK} km (${remB > 0 ? "faltan " + remB + " km" : "¡ya toca!"})`
      : "";
  $("cycA").textContent =
    aC > bC
      ? remA == null
        ? "Anota el odómetro del último avanzado para ver el progreso."
        : `Ahorrado extra para el avanzado: ${f((aC - bC) * Math.min(1, kA / V.aK))} de ${f(aC - bC)} · toca a los ${V.cyc.ak + V.aK} km (${remA > 0 ? "faltan " + remA + " km" : "¡ya toca!"})`
      : "";
  // Avisos: 🔴 ya toca, 🟠 falta poco.
  const lv = (n, r) =>
    r == null
      ? null
      : r <= 0
        ? `🔴 Ya toca el mantenimiento ${n} (te pasaste ${-r} km)`
        : r <= V.aviso
          ? `🟠 Mantenimiento ${n} en ${r} km`
          : null;
  const lA = lv("avanzado", remA),
    lB = lv("básico", remB),
    al = [];
  if (lA) al.push(lA);
  if (lB && !(lA && remA <= remB)) al.push(lB);
  if (document.activeElement !== $("cycBk")) $("cycBk").value = V.cyc.bk || "";
  if (document.activeElement !== $("cycAk")) $("cycAk").value = V.cyc.ak || "";
  // -- Odómetro: km recorridos por mes --
  const rd = [...V.odo].slice(0, 40).reverse(),
    byM = {};
  let pv = null;
  rd.forEach((x) => {
    const m = x.d.slice(0, 7);
    if (!byM[m]) byM[m] = { s: pv ? pv.km : x.km, e: x.km };
    byM[m].e = x.km;
    pv = x;
  });
  let oKm = 0;
  if (rd.length >= 2) {
    const sp =
      (new Date(rd[rd.length - 1].d + "T00:00:00") - new Date(rd[0].d + "T00:00:00")) / (30.44 * 864e5);
    if (sp >= 0.3) oKm = (rd[rd.length - 1].km - rd[0].km) / sp;
  }
  $("odoOut").innerHTML =
    (odo
      ? `<div class="li"><span>Lectura actual</span><b>${odo} km</b></div>`
      : '<div class="note">Guarda tu primera lectura del odómetro.</div>') +
    Object.keys(byM)
      .sort()
      .reverse()
      .slice(0, 6)
      .map((m) => `<div class="li"><span>Recorrido en ${m}</span><b>${byM[m].e - byM[m].s} km</b></div>`)
      .join("") +
    (oKm > 0
      ? `<div class="li"><span>Promedio real por mes</span><b>~${Math.round(oKm)} km</b></div><button onclick="S.km=${Math.round(oKm)};$('km').value=S.km;calc()">Usar como mis km al mes</button>`
      : "");
  $("odoLog").innerHTML = V.odo
    .slice(0, 8)
    .map(
      (x, i) =>
        `<div class="li"><span>${x.d}</span><span>${x.km} km <button class="x" onclick="delOdo(${i})">✕</button></span></div>`,
    )
    .join("");
  $("t_odo").textContent = odo ? odo + " km" : "";
  $("motoLog").innerHTML = V.log.length
    ? V.log
        .slice(0, 15)
        .map(
          (x) =>
            `<div class="li"><span>${x.d}${x.km ? " · " + x.km + " km" : ""} · ${esc(x.t)}</span><b>${f(x.c)}</b></div>`,
        )
        .join("") +
      `<div class="li"><span>Total gastado</span><b>${f(V.log.reduce((s, x) => s + x.c, 0))}</b></div>`
    : '<div class="note">Aún no has registrado mantenimientos.</div>';
  $("t_log").textContent = V.log.length ? V.log.length + " registros" : "";
  // -- Pagos con fecha: costo ÷ meses que faltan --
  let mant = 0;
  const mantL = [];
  V.mant.forEach((m, i) => {
    const mo = mesesA(m.f),
      r = !m.f ? 0 : mo <= 0 ? m.c : m.c / faOf(Math.max(1, Math.ceil(mo)));
    mant += r;
    mantL.push([m, r]);
    const e = $("mn" + i);
    if (e)
      e.textContent = !m.f
        ? "Elige una fecha"
        : mo <= 0
          ? "⚠️ Fecha vencida: actualízala o paga " + f(m.c)
          : `Faltan ${mo.toFixed(1)} meses → apartar ${f(r)}/mes`;
  });
  $("gasNote").textContent =
    cpk > 0
      ? `Gasolina a separar: ${f(gas)}/mes con ${V.km} km · ${f(cpk)} por km (${src == "L" ? "precio de tu última tanqueada y rendimiento real" : src == "R" ? "promedio de tus últimas " + tk.length + " tanqueadas" : "según rendimiento y precio estimados"}${gasT > 0 ? ", con tendencia" : ""}${gasM > 0 ? ", con margen" : ""})`
      : "";
  $("svcNote").textContent =
    V.km > 0 && V.bK > 0
      ? `Con ${V.km} km/mes: básico cada ~${(V.bK / V.km).toFixed(1)} meses${V.aK > 0 ? ", avanzado cada ~" + (V.aK / V.km).toFixed(1) + " meses" : ""}. Apartar ${f(svc)}/mes.`
      : "Llena los km al mes en la tarjeta de gasolina.";
  // Lo que ya llevas acumulado para el próximo mantenimiento (para el rendimiento informativo).
  const svcAcc =
    (remB != null && bC > 0 ? bC * Math.min(1, kB / V.bK) : 0) +
    (remA != null && aC > bC ? (aC - bC) * Math.min(1, kA / V.aK) : 0);
  return { gas, svc, mant, mantL, al, remA, remB, gasAl, svcAcc };
}

// Calcula todos los vehículos. Devuelve [{ v: vehículo, r: resultados }].
function vehAll() {
  return S.vehs.map((v) => ({ v, r: v.id == S.vAct ? vehCalc(S, true) : vehCalc(S.vData[v.id], false) }));
}
