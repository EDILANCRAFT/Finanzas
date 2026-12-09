/* ==========================================================================
 * HISTORIAL POR MES — gráfico de barras y detalle de cada mes
 * --------------------------------------------------------------------------
 * mData(mes) junta todo lo de un mes: salario, ingresos, gastos por categoría,
 * tanqueadas, mantenimientos y 4x1000. renderHM() lo dibuja.
 * ========================================================================== */

// Lista de todos los meses que tienen algún dato, ordenados.
function mAll() {
  const s = new Set([mes()]);
  [S.sal, S.snap, S.hist].forEach((o) => Object.keys(o || {}).forEach((k) => s.add(k)));
  [S.tx, allV("tank"), allV("log")].forEach((a) => (a || []).forEach((x) => x.d && s.add(x.d.slice(0, 7))));
  return [...s].filter((k) => /^\d{4}-\d{2}$/.test(k)).sort();
}

// Junta todo lo de un mes: ingresos, gastos por categoría, 4x1000, plan y checklist.
function mData(m) {
  const g = {},
    inM = (x) => x.d && x.d.slice(0, 7) == m;
  let oi = 0,
    gm = 0;
  S.tx.filter(inM).forEach((x) => {
    gm += gmfOf(x);
    if (x.t == "i") oi += x.v;
    else if (x.t == "g") g[x.c] = (g[x.c] || 0) + x.v;
  });
  if (gm) g["4x1000"] = gm;
  const vm = S.vehs.length > 1;
  S.vehs.forEach((v) => {
    const d = v.id == S.vAct ? S : S.vData[v.id];
    if (!d) return;
    const tq = (d.tank || []).filter(inM).reduce((s, x) => s + (x.c || 0), 0),
      lg = (d.log || []).filter(inM).reduce((s, x) => s + (x.c || 0), 0),
      k1 = vm ? "Gasolina (" + v.n + ")" : "Gasolina (tanqueadas)",
      k2 = vm ? "Mantenimientos y pagos (" + v.n + ")" : "Moto: mantenimientos y pagos";
    if (tq) g[k1] = (g[k1] || 0) + tq;
    if (lg) g[k2] = (g[k2] || 0) + lg;
  });
  const sal = (S.sal[m] && S.sal[m].v) || 0,
    gas = Object.values(g).reduce((a, b) => a + b, 0),
    ing = sal + oi;
  return {
    sal,
    oi,
    ing,
    g,
    gas,
    gm,
    neto: ing - gas,
    snap: S.snap[m],
    h: S.hist[m],
    any: ing + gas > 0 || !!S.snap[m],
  };
}

// Abre la pestaña del historial en el mes actual.
function hmOpen() {
  hmM = mes();
  renderHM();
  pgOpen("hmView");
}

// Va al mes anterior (n=-1) o siguiente (n=1) del historial.
function hmGo(n) {
  const ms = mAll(),
    i = ms.indexOf(hmM) + n;
  if (i >= 0 && i < ms.length) {
    hmM = ms[i];
    renderHM();
  }
}

// Selecciona un mes del historial (al tocar una barra).
function hmSel(m) {
  hmM = m;
  renderHM();
}

// Dibuja el gráfico de barras y el detalle del mes seleccionado.
function renderHM() {
  const ms = mAll();
  if (!ms.includes(hmM)) hmM = mes();
  let rg = [],
    m = ms[0];
  while (m <= ms[ms.length - 1] && rg.length < 60) {
    rg.push(m);
    m = mAdd(m, 1);
  }
  rg = rg.slice(-24);
  const D = rg.map((k) => [k, mData(k)]),
    mx = Math.max(1, ...D.map(([k, d]) => Math.max(d.ing, d.gas)));
  const W = 56,
    H = 120,
    base = 132,
    h = (v) => (v / mx) * H;
  $("hmChart").innerHTML =
    `<svg width="${rg.length * W}" height="172" viewBox="0 0 ${rg.length * W} 172" role="img" aria-label="Ingresos y gastos por mes">` +
    D.map(([k, d], i) => {
      const x = i * W,
        sel = k == hmM,
        yr = i == 0 || k.slice(5) == "01";
      return (
        `<g onclick="hmSel('${k}')"><rect x="${x + 2}" y="2" width="${W - 4}" height="168" rx="10" style="fill:${sel ? "#1e2a3a" : "transparent"}"/>` +
        `<rect x="${x + 10}" y="${base - h(d.ing)}" width="16" height="${h(d.ing)}" rx="3" style="fill:var(--ok)"/>` +
        `<rect x="${x + 30}" y="${base - h(d.gas)}" width="16" height="${h(d.gas)}" rx="3" style="fill:#f59e0b"/>` +
        `<text x="${x + W / 2}" y="${base + 16}" text-anchor="middle" style="fill:${sel ? "var(--tx)" : "var(--mu)"};font-size:12px;font-weight:${sel ? 700 : 400};text-transform:capitalize">${mLbl(k, { month: "short" }).replace(".", "")}</text>` +
        (yr
          ? `<text x="${x + W / 2}" y="${base + 31}" text-anchor="middle" style="fill:var(--mu);font-size:10px">${k.slice(0, 4)}</text>`
          : "") +
        "</g>"
      );
    }).join("") +
    "</svg>";
  const c = $("hmChart"),
    ix = rg.indexOf(hmM);
  requestAnimationFrame(() => {
    c.scrollLeft = Math.max(0, ix * W - c.clientWidth / 2 + W / 2);
  });
  $("hmLbl").textContent = mLbl(hmM);
  const d = mData(hmM),
    p = mData(mAdd(hmM, -1));
  if (!d.any) {
    $("hmOut").innerHTML =
      '<div class="note">Sin movimientos en este mes. Registra tu salario en el checklist o agrega transacciones para verlo aquí.</div>';
    return;
  }
  let o = `<div class="li" style="margin-top:10px"><span>Balance del mes (ingresos − gastos)</span></div><div class="big ${d.neto >= 0 ? "ok" : "bad"}">${d.neto < 0 ? "−" : ""}${f(Math.abs(d.neto))}</div>`;
  if (d.ing > 0)
    o += `<div class="note" style="margin:0">Gastaste el ${((d.gas / d.ing) * 100).toFixed(0)}% de tus ingresos${d.gm ? `; ${f(d.gm)} se fueron en 4x1000` : ""}.</div>`;
  else if (d.gas > 0)
    o +=
      '<div class="note" style="margin:0">No hay salario registrado este mes, así que el balance solo muestra lo que salió.</div>';
  o +=
    '<div class="sec">Ingresos</div>' +
    `<div class="li"><span>Salario${S.sal[hmM] ? " (" + esc(cN(S.sal[hmM].a || S.salCta)) + ")" : ""}</span><b>${f(d.sal)}</b></div>` +
    (d.oi ? `<div class="li"><span>Otros ingresos</span><b>${f(d.oi)}</b></div>` : "") +
    `<div class="li"><span>Total</span><b class="ok">${f(d.ing)}</b></div>`;
  const cs = Object.entries(d.g).sort((a, b) => b[1] - a[1]),
    cm = cs.length ? cs[0][1] : 1;
  o +=
    '<div class="sec">Gastos por categoría</div>' +
    (cs.length
      ? cs
          .map(
            ([k, v]) =>
              `<div class="li"><span>${esc(k)}</span><b>${f(v)}</b></div><div class="mini"><i style="width:${(v / cm) * 100}%;background:${cCol(k)}"></i></div>`,
          )
          .join("") +
        `<div class="li"><span>Total gastos</span><b style="color:#f59e0b">${f(d.gas)}</b></div>`
      : '<div class="note">Sin gastos registrados.</div>');
  o += ctaHTML(hmM);
  if (d.snap && d.snap.out > 0) {
    const df = d.gas - d.snap.out;
    o +=
      '<div class="sec">Plan vs. registrado</div>' +
      `<div class="li"><span>Plan del mes (gastos y aportes)</span><b>${f(d.snap.out)}</b></div><div class="li"><span>Gastos registrados</span><b>${f(d.gas)}</b></div><div class="li"><span>Libre planeado</span><b>${f(d.snap.libre)}</b></div>` +
      (d.gas > 0
        ? `<div class="note ${df > 0 ? "bad" : "ok"}">${df > 0 ? `Registraste ${f(df)} más de lo planeado.` : `Vas ${f(-df)} por debajo de lo planeado.`} La comparación es exacta solo si anotas todos tus pagos del mes.</div>`
        : "");
  }
  if (d.h)
    o +=
      '<div class="sec">Checklist del salario</div>' +
      `<div class="li"><span>Ítems separados</span><b>${d.h.ok} de ${d.h.tot}</b></div><div class="li"><span>Dinero separado</span><b>${f(d.h.mOk)} de ${f(d.h.mTot)}</b></div>` +
      (d.h.no
        ? `<div class="li"><span>Marcados como "no pude"</span><b class="bad">${d.h.no}</b></div>`
        : "");
  if (p.gas > 0 && d.gas > 0) {
    const v = ((d.gas - p.gas) / p.gas) * 100;
    o += `<div class="note ${v > 0 ? "bad" : "ok"}" style="margin-top:12px">${v > 0 ? "▲" : "▼"} Gastaste ${Math.abs(v).toFixed(0)}% ${v > 0 ? "más" : "menos"} que en ${mLbl(mAdd(hmM, -1), { month: "long" })}.</div>`;
  }
  $("hmOut").innerHTML = o;
}
