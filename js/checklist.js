/* ==========================================================================
 * CHECKLIST DEL MES — salario, ítems por separar e ingresos extra
 * --------------------------------------------------------------------------
 * S.sal['AAAA-MM']  → { d: fecha en que llegó, v: valor, a: cuenta donde llegó }
 * S.chk['AAAA-MM']  → estado de cada ítem: 'ok' (hecho), 'no' (no pude) o vacío
 * S.hist['AAAA-MM'] → resumen de cumplimiento del mes (para el historial)
 *
 * Los ítems salen de la variable 'plan', que arma calc().
 * ========================================================================== */

// Salario a usar este mes: el registrado este mes, o el último que registraste.
function salNow() {
  const o = S.sal[mes()];
  if (o && o.v > 0) return o.v;
  const ks = Object.keys(S.sal)
    .filter((k) => S.sal[k].v > 0)
    .sort();
  return ks.length ? S.sal[ks[ks.length - 1]].v : S.salario || 0;
}

// Botón "Llegó": registra que te llegó el salario de este mes.
function recv() {
  const v = M($("salIn").value);
  if (!(v > 0)) {
    $("salIn").focus();
    $("salIn").style.borderColor = "var(--bad)";
    return;
  }
  $("salIn").style.borderColor = "";
  S.sal[mes()] = { d: isoL(new Date()), v, a: S.salCta };
  calc();
}

// Cambia el estado de un ítem del checklist: pendiente → hecho → no pude → pendiente.
function tgl(k) {
  const m = mes();
  S.chk[m] = S.chk[m] || {};
  const c = S.chk[m][k];
  S.chk[m][k] = !c ? "ok" : c == "ok" ? "no" : "";
  calc();
}

// Controla la confirmación de "Reiniciar mes" (hay que tocar dos veces).
let rsw = 0;

// Reinicia el mes: borra el salario, el checklist y el cumplimiento de este mes.
function reset() {
  if (!rsw) {
    rsw = 1;
    $("rsBtn").textContent = "¿Seguro? Toca otra vez para reiniciar";
    setTimeout(() => {
      rsw = 0;
      renderChk();
    }, 4000);
    return;
  }
  rsw = 0;
  const m = mes();
  delete S.sal[m];
  delete S.chk[m];
  delete S.hist[m];
  calc();
}

// Recuerda qué grupos del checklist están desplegados.
const openG = {};

// Grupos del checklist: vehículos, ahorros y pagos.
let GR = [
  ["moto", "🏍️ Moto: separar (incluye gasolina)"],
  ["aho", "💰 Ahorros: separar"],
  ["pag", "💳 Pagos del mes"],
];

// Dibuja el checklist del mes y el historial de cumplimiento.
function renderChk() {
  const m = mes(),
    o = S.sal[m],
    d = o && o.d,
    rec = !!d,
    c = S.chk[m] || {};
  let ok = 0,
    no = 0,
    mOk = 0,
    mTot = 0;
  plan.forEach((p) => {
    mTot += p.v;
    if (c[p.k] == "ok") {
      ok++;
      mOk += p.v;
    }
    if (c[p.k] == "no") no++;
  });
  const ic = (p) => (!rec ? "•" : c[p.k] == "ok" ? "✅" : c[p.k] == "no" ? "❌" : "⬜");
  let html = rec
    ? `<div class="note">Salario recibido el ${d}: ${f(o.v)}. Abre cada grupo y toca cada ítem: ⬜ pendiente → ✅ hecho → ❌ no pude.</div>`
    : '<div class="note">Esto es lo que debes separar cada mes. Cuando te llegue el salario, escribe el monto arriba y toca Llegó para ir marcando.</div><button onclick="recv()">💵 Llegó</button>';
  html += GR.map(([g, t]) => {
    const it = plan.filter((p) => p.g == g);
    if (!it.length) return "";
    const sub = it.reduce((s, p) => s + p.v, 0);
    return (
      `<details class="sub" ${openG[g] ? "open" : ""} ontoggle="openG['${g}']=this.open"><summary>${t}<span class="tot">${f(sub)}</span></summary><div class="body">` +
      it
        .map(
          (p) =>
            `<div class="li" style="${rec ? "cursor:pointer;" : ""}padding:9px 0"${rec ? ` onclick="tgl('${p.k}')"` : ""}><span style="color:var(--tx)">${ic(p)} ${esc(p.t)}</span><b>${f(p.v)}</b></div>`,
        )
        .join("") +
      "</div></details>"
    );
  }).join("");
  if (rec)
    html += `<div class="li"><span>Llevas</span><b>${ok} de ${plan.length} · ${f(mOk)} de ${f(mTot)}</b></div>`;
  const fr = plan.filter((p) => c[p.k] == "no").reduce((s, p) => s + p.v, 0);
  if (fr > 0)
    html += `<div class="li"><span>🔓 Liberado por lo que no pudiste pagar</span><b class="ok">+${f(fr)}</b></div>`;
  html += `<div class="li"><span>💜 Libre para mí</span><b class="${libreG >= 0 ? "ok" : "bad"}">${f(libreG)}</b></div>`;
  if (rec) {
    html +=
      (no
        ? `<div class="note bad">Marcaste ${no} como "no pude": ese dinero ya quedó liberado en "Libre para mí". Recuerda reponerlo el próximo mes.</div>`
        : "") + '<button id="rsBtn" onclick="reset()" style="background:var(--mu)">Reiniciar mes</button>';
    S.hist[m] = { ok, no, tot: plan.length, mOk, mTot };
  }
  $("t_chk").textContent = rec ? ok + "/" + plan.length : f(mTot) + "/mes";
  $("chk").innerHTML = html;
  $("exBox").hidden = !rec;
  $("salLbl").textContent = rec
    ? "Salario que me llegó este mes (solo para corregirlo)"
    : "Salario que me llegó este mes (COP)";
  if (rec) {
    const E = S.tx.filter((x) => x.t == "i" && x.d.slice(0, 7) == m);
    $("exList").innerHTML =
      E.map(
        (x) =>
          `<div class="li"><span>${x.d.slice(8)}/${x.d.slice(5, 7)} · ${esc(x.n || x.c)} · ${esc(cN(x.a))}</span><span style="white-space:nowrap"><b class="ok">+${f(x.v)}</b> <button class="x" onclick="delTx('${x.id}',this)" aria-label="Borrar">✕</button></span></div>`,
      ).join("") +
      (E.length
        ? `<div class="li"><span>Total extra este mes</span><b class="ok">${f(E.reduce((a, x) => a + x.v, 0))}</b></div>`
        : "");
  }
  const ks = Object.keys(S.hist).sort().reverse().slice(0, 6);
  $("hist").innerHTML = ks.length
    ? '<div class="note">Historial de cumplimiento</div>' +
      ks
        .map((k) => {
          const x = S.hist[k];
          return `<div class="li"><span>${k}</span><span>${x.ok}/${x.tot} hechos · ${f(x.mOk)} de ${f(x.mTot)}</span></div>`;
        })
        .join("")
    : "";
}

// "¿Te llegó otro dinero?": lo registra como ingreso extra (no toca el salario).
function addExtra() {
  const v = M($("exV").value);
  if (!(v > 0)) {
    $("exV").style.borderColor = "var(--bad)";
    $("exV").focus();
    return;
  }
  $("exV").style.borderColor = "";
  S.tx.push({
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    t: "i",
    v,
    d: isoL(new Date()),
    a: $("exA").value,
    c: $("exC").value,
    n: $("exN").value.trim(),
  });
  S.tx.sort((p, q) => q.d.localeCompare(p.d) || q.id.localeCompare(p.id));
  $("exV").value = "";
  $("exN").value = "";
  calc();
  const b = $("exBtn");
  b.textContent = "✅ Sumado";
  setTimeout(() => {
    b.textContent = "Sumar al mes";
  }, 1400);
}
