/* ==========================================================================
 * LISTAS — las partes de la app donde puedes agregar y borrar elementos
 * --------------------------------------------------------------------------
 * lists() dibuja: ahorros propios, tarjetas, servicios, retiros de los ahorros,
 * repuestos del vehículo, pagos con fecha y deudas.
 *
 * Cada campo de esas listas llama a up(...) cuando cambia: up guarda el valor en S
 * y llama a calc() para que todo se recalcule.
 * ========================================================================== */

// Categorías de los servicios y suscripciones.
const CATS = ["Telefonía", "Internet", "Entretenimiento", "Cursos / educación", "Otro"];

// Agrega un servicio o suscripción.
function addS() {
  S.serv.push({ n: "", cat: "Entretenimiento", c: 0, u: 0, v: 0, e: "a", m: "w" });
  lists();
}

// Agrega un retiro a un ahorro ('retF' fondo de imprevistos, 'retV' viajes).
function addR(k) {
  S[k].push({ c: 0, f: isoL(new Date()), m: "" });
  lists();
}

// Agrega un repuesto al mantenimiento básico ('bP') o avanzado ('aP').
function addP(k) {
  S[k].push({ n: "", c: 0 });
  lists();
}

// Recuerda qué ahorros propios están desplegados.
const ahOpen = {};

// Agrega un ahorro propio (ej: computador).
function addAho() {
  const id = "a" + Date.now().toString(36);
  S.ahos.push({ id, n: "", meta: 0, plazo: 12, s: 0, auto: true, ap: 0 });
  ahOpen[id] = true;
  lists();
  calc();
  const e = $("ahn_" + id);
  if (e) e.focus();
}

// Elimina un ahorro propio (pide dos toques).
function delAho(k, b) {
  if (!b.dataset.c) {
    b.dataset.c = 1;
    b.textContent = "¿Seguro? Toca otra vez para eliminar";
    setTimeout(() => {
      if (b.isConnected) {
        delete b.dataset.c;
        b.textContent = "Eliminar este ahorro";
      }
    }, 3000);
    return;
  }
  S.ahos.splice(k, 1);
  lists();
  calc();
}

// Dibuja todas las listas editables. Cada campo llama a up() al cambiar.
function lists() {
  tcRender();
  $("ahos").innerHTML = S.ahos
    .map(
      (
        a,
        k,
      ) => `<details class="sub"${ahOpen[a.id] ? " open" : ""} ontoggle="ahOpen['${a.id}']=this.open"><summary>🎯 ${esc(a.n || "Nuevo ahorro")}<span class="tot" id="ta${k}"></span></summary><div class="body">
  <label for="ahn_${a.id}">Nombre del ahorro</label><input id="ahn_${a.id}" value="${esc(a.n || "").replace(/"/g, "&quot;")}" placeholder="Ej: computador nuevo" oninput="up('ahos',${k},'n',this.value,1)" onchange="lists();calc()">
  <div class="g2"><div><label>Meta (COP)</label><input type="text" inputmode="numeric" class="money" value="${a.meta || ""}" oninput="up('ahos',${k},'meta',this.value)"></div><div><label>Plazo (meses)</label><input type="number" inputmode="decimal" value="${a.plazo || ""}" oninput="up('ahos',${k},'plazo',this.value)"></div></div>
  <div class="g2"><div><label>Ya tengo ahorrado</label><input type="text" inputmode="numeric" class="money" value="${a.s || ""}" oninput="up('ahos',${k},'s',this.value)"></div><div><label>Aporte mensual</label><input id="aa${k}" type="text" inputmode="numeric" class="money" value="${a.ap || ""}" oninput="up('ahos',${k},'ap',this.value)"></div></div>
  <label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" style="width:auto"${a.auto !== false ? " checked" : ""} onchange="S.ahos[${k}].auto=this.checked;if(!this.checked)$('aa${k}').value=fm(S.ahos[${k}].ap||0);calc()"> Aporte automático (lo necesario para llegar a la meta)</label>
  <div id="an${k}" style="margin-top:8px"></div>
  <button onclick="delAho(${k},this)" style="background:transparent;color:var(--bad);padding:6px 0">Eliminar este ahorro</button></div></details>`,
    )
    .join("");
  $("serv").innerHTML = S.serv
    .map(
      (s, i) => `<div class="row"><button class="x" onclick="del('serv',${i})">✕</button>
  <label>Servicio</label><input value="${s.n || ""}" oninput="up('serv',${i},'n',this.value,1)">
  <div class="g2"><div><label>Tipo</label><select onchange="up('serv',${i},'cat',this.value,1)">${CATS.map((c) => `<option${c == s.cat ? " selected" : ""}>${c}</option>`).join("")}</select></div>
  <div><label>Estado</label><select onchange="up('serv',${i},'e',this.value,1)"><option value="a"${s.e != "d" ? " selected" : ""}>Lo pago</option><option value="d"${s.e == "d" ? " selected" : ""}>En debate</option></select></div></div>
  <div class="g2"><div><label>Costo mensual</label><input type="text" inputmode="numeric" class="money" value="${s.c || ""}" oninput="up('serv',${i},'c',this.value)"></div>
  <div><label>Tipo de uso</label><select onchange="up('serv',${i},'m',this.value,1);lists();calc()"><option value="w"${s.m != "c" ? " selected" : ""}>Por semana</option><option value="c"${s.m == "c" ? " selected" : ""}>Continuo (todo el día)</option></select></div></div>
  ${s.m == "c" ? "" : `<label>Usos por semana</label><input type="number" inputmode="decimal" value="${s.u || ""}" oninput="up('serv',${i},'u',this.value)">`}
  <label>${s.m == "c" ? "Cuánto pagarías al mes por este servicio" : "Cuánto pagarías por cada uso"}</label><input type="text" inputmode="numeric" class="money" value="${s.v || ""}" oninput="up('serv',${i},'v',this.value)"><div class="note" id="sv${i}"></div></div>`,
    )
    .join("");
  ["retF", "retV"].forEach(
    (k) =>
      ($(k).innerHTML = S[k]
        .map(
          (r, i) =>
            `<div class="row"><button class="x" onclick="del('${k}',${i})">✕</button><div class="g2"><div><label>Monto retirado</label><input type="text" inputmode="numeric" class="money" value="${r.c || ""}" oninput="up('${k}',${i},'c',this.value)"></div><div><label>Fecha</label><input type="date" value="${r.f || ""}" oninput="up('${k}',${i},'f',this.value,1)"></div></div><label>Motivo</label><input value="${r.m || ""}" placeholder="Ej: llantas de la moto" oninput="up('${k}',${i},'m',this.value,1)"></div>`,
        )
        .join("")),
  );
  ["bP", "aP"].forEach(
    (k) =>
      ($(k).innerHTML = S[k]
        .map(
          (p, i) =>
            `<div class="g2" style="grid-template-columns:1.4fr 1fr auto;align-items:center;margin-top:6px"><input value="${p.n || ""}" oninput="up('${k}',${i},'n',this.value,1)"><input type="text" inputmode="numeric" class="money" placeholder="Costo" value="${p.c || ""}" oninput="up('${k}',${i},'c',this.value)"><button class="x" onclick="del('${k}',${i})">✕</button></div>`,
        )
        .join("")),
  );
  $("mant").innerHTML = S.mant
    .map(
      (m, i) => `<div class="row"><button class="x" onclick="del('mant',${i})">✕</button>
  <label>Concepto</label><input value="${m.n || ""}" oninput="up('mant',${i},'n',this.value,1)">
  <div class="g2"><div><label>Costo</label><input type="text" inputmode="numeric" class="money" value="${m.c || ""}" oninput="up('mant',${i},'c',this.value)"></div>
  <div><label>Fecha de pago</label><input type="date" value="${m.f || ""}" oninput="up('mant',${i},'f',this.value,1)"></div></div><div class="note" id="mn${i}"></div><button onclick="paid(${i})">✅ Ya lo pagué (renovar 1 año)</button></div>`,
    )
    .join("");
  $("deudas").innerHTML = S.deudas
    .map(
      (d, i) => `<div class="row"><button class="x" onclick="del('deudas',${i})">✕</button>
  <label>Deuda</label><input value="${d.n || ""}" oninput="up('deudas',${i},'n',this.value,1)">
  <div class="g2"><div><label>Saldo actual</label><input type="text" inputmode="numeric" class="money" value="${d.s || ""}" oninput="up('deudas',${i},'s',this.value)"></div>
  <div><label>Interés (% E.A.)</label><input type="number" inputmode="decimal" step="0.01" value="${d.t || ""}" oninput="up('deudas',${i},'t',this.value)"></div></div>
  <label>Cuota mensual</label><input type="text" inputmode="numeric" class="money" value="${d.q || ""}" oninput="up('deudas',${i},'q',this.value)"></div>`,
    )
    .join("");
}

// Guarda un cambio de una lista: S[l][i][k] = valor. txt=1 si es texto; si no, número.
function up(l, i, k, v, txt) {
  S[l][i][k] = txt ? v : M(v);
  calc();
}

// Borra el elemento i de la lista l.
function del(l, i) {
  S[l].splice(i, 1);
  lists();
  calc();
}

// Agrega un pago con fecha (SOAT, tecnomecánica...).
function addM() {
  S.mant.push({ n: "", c: 0, f: "" });
  lists();
}

// Agrega una deuda (préstamo o crédito).
function addD() {
  S.deudas.push({ n: "", s: 0, t: 0, q: 0 });
  lists();
}
