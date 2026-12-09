/* ==========================================================================
 * PANTALLA DE LA NUBE — activar, vincular y administrar la sincronización
 * --------------------------------------------------------------------------
 * Dibuja la pestaña "☁️ Sincronización en la nube" (dentro de #nbBox) según el
 * estado: desactivada, activa, o pidiendo la contraseña porque cambió en otro
 * dispositivo. El trabajo de verdad lo hace `nube` (sincronizacion.js).
 * ========================================================================== */

const fmtCuando = new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short" });
let nbOcupado = false; // hay un formulario verificando (no redibujar encima)
let nbEleccion = null; // promesa pendiente de "¿qué datos conservar?"
let nbRefrescoPendiente = false;

// Pone el contenido de la pestaña solo si cambió (así no se "pierde" un toque
// cuando la pantalla se redibuja justo en ese momento).
function nbPoner(html) {
  const box = $("nbBox");
  if (box.dataset.h !== html) {
    box.innerHTML = html;
    box.dataset.h = html;
  }
}

// Texto del botón de la pantalla principal.
function nbTile(txt) {
  const t = $("t_nube");
  if (t) t.textContent = txt;
}

// Llega una actualización desde la nube: se vuelven a llenar todos los campos.
// Si estás escribiendo en un campo, espera a que salgas de él.
function refrescarTodo() {
  const f = document.activeElement;
  if (f && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName) && !f.closest("#nbBox")) {
    if (!nbRefrescoPendiente) {
      nbRefrescoPendiente = true;
      f.addEventListener(
        "blur",
        () => {
          nbRefrescoPendiente = false;
          setTimeout(refrescarTodo, 0);
        },
        { once: true },
      );
    }
    return;
  }
  ["fSaldo", "vSaldo", "fPlazo", "fondoMeta", "meta", "plazo", "tasa", "aporte", "tFecha"].forEach((id) => ($(id).value = S[id] || ""));
  $("auto").checked = S.auto !== false;
  $("salIn").value = S.sal[mes()] ? S.sal[mes()].v || "" : "";
  vFill(); // campos del vehículo seleccionado
  renderCtas();
  ctaSel();
  lists();
  calc();
  vUI();
  maskAll();
}

// Avisos de la sincronización: actualiza el botón y, si está abierta, la pestaña.
function estadoNube(kind, info) {
  if (kind === "syncing") nbTile("Sincronizando…");
  if (kind === "error" && info) nbAviso(info, true);
  if (kind === "done") pintarNube();
}

// Mensaje dentro de la pestaña.
function nbAviso(txt, malo) {
  const e = $("nbMsg");
  if (!e) return;
  e.className = malo ? "warn" : "note ok";
  e.innerHTML = malo ? `<b>No se pudo completar</b>${esc(txt)}` : esc(txt);
  e.hidden = !txt;
}

/* ---------- estado principal ---------- */

async function pintarNube() {
  if (nbOcupado || nbEleccion) return;
  const st = await nube.status();
  if (!st.on) {
    nbTile("Desactivada");
    nbPoner(`
      <div class="note" style="margin-top:0">Ten tus finanzas respaldadas en internet y las mismas en todos tus dispositivos. Se cifran <b>aquí</b>, con tu contraseña, antes de salir del celular, y se guardan en un repositorio <b>privado</b> tuyo de GitHub. Nadie más puede leerlas, ni siquiera GitHub.</div>
      <div class="note">La contraseña se pide una sola vez en cada dispositivo. <b>Si la olvidas, la copia de la nube no se puede recuperar</b> (tus datos del celular siguen intactos).</div>
      <div class="nb-acc"><button onclick="nbFormActivar()">Activar en este dispositivo</button><button class="sec" onclick="nbFormVincular()">Vincular con un código</button></div>
      <button class="lnk" onclick="nbAyuda()">Cómo crear el repositorio y el token ›</button>
      ${nbSeguridad()}`);
    return;
  }
  if (st.needsPassword) {
    nbTile("⚠️ Contraseña");
    nbPoner(`
      <div class="warn amb" style="margin-top:0"><b>La contraseña cambió en otro dispositivo</b>Escríbela una vez aquí para seguir sincronizando.</div>
      <form id="nbForm" autocomplete="off" onsubmit="return nbEnviar(event,(d)=>nube.unlock(d.password),'Listo. La sincronización sigue activa.')">
        ${nbClave("password", "Contraseña", "current-password")}
        <div id="nbMsg" hidden></div><div class="nb-acc"><button type="submit">Continuar</button></div>
      </form>
      ${nbDesvincular()}`);
    return;
  }
  nbTile(st.lastError ? "⚠️ Revisar" : st.lastSync ? "✓ Al día" : "Activa");
  nbPoner(`
    <div class="li" style="margin-top:0"><span>Repositorio</span><b>${esc(st.repo)}</b></div>
    <div class="li"><span>Última sincronización</span><b>${st.lastSync ? esc(fmtCuando.format(new Date(st.lastSync))) : "Todavía no"}</b></div>
    ${st.lastError ? `<div class="warn amb"><b>Último problema</b>${esc(st.lastError)}</div>` : `<div class="note ok">🔒 Sincronización activa. Tus datos viajan y se guardan cifrados.</div>`}
    <div id="nbMsg" hidden></div>
    <div class="nb-acc">
      <button onclick="nbAhora(this)">Sincronizar ahora</button>
      <button class="sec" onclick="nbCodigo()">Vincular otro dispositivo</button>
      <button class="sec" onclick="nbFormClave()">Cambiar contraseña</button>
      <button class="sec" onclick="nbFormToken()">Actualizar token</button>
    </div>
    ${nbDesvincular()}
    ${nbSeguridad()}`);
}

function nbSeguridad() {
  return `<details class="sub" style="margin-top:12px"><summary>🔐 Cómo se protegen tus datos</summary><div class="body"><ul class="nb-lista">
    <li><b>Cifrado de extremo a extremo:</b> se cifran en este celular antes de salir. En la nube solo queda un archivo ilegible.</li>
    <li><b>AES-256-GCM:</b> el estándar que usan los bancos. Además detecta si alguien alteró el archivo.</li>
    <li><b>Tu contraseña nunca se guarda ni se envía.</b> Se convierte en la clave con PBKDF2-SHA256 y 600.000 repeticiones, para que adivinarla a la fuerza tome muchísimo tiempo.</li>
    <li><b>La clave queda guardada como "no exportable":</b> la app puede usarla, pero nadie puede leerla ni copiarla.</li>
    <li><b>Repositorio privado y token limitado:</b> el token solo puede tocar ese repositorio. Aunque alguien lo robara, solo vería datos cifrados.</li>
    <li><b>Intentos limitados:</b> cada contraseña equivocada obliga a esperar más, hasta 15 minutos.</li>
    <li><b>Conexión segura:</b> todo va por HTTPS y la app solo puede conectarse a GitHub.</li>
    <li><b>Historial:</b> GitHub guarda cada versión del archivo cifrado, así que una versión anterior se puede recuperar.</li>
  </ul></div></details>`;
}

const nbClave = (name, label, auto = "new-password") =>
  `<label>${label}</label><input name="${name}" type="password" required autocomplete="${auto}" autocapitalize="off" spellcheck="false" maxlength="200">`;
const nbToken = () =>
  `<label>Token de GitHub</label><input name="token" type="password" required autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" placeholder="github_pat_…">`;
const nbPie = (label) =>
  `<div id="nbMsg" hidden></div><div class="nb-acc"><button type="submit">${label}</button><button type="button" class="sec" onclick="nbCancelar()">Cancelar</button></div>`;
const nbDesvincular = () =>
  `<button class="peligro" onclick="nbDesvincularClick(this)">Desvincular este dispositivo</button>`;

// Muestra un formulario (o el código, la ayuda...) en la pestaña.
function nbForma(html) {
  const box = $("nbBox");
  box.innerHTML = html;
  box.dataset.h = "";
}

function nbCancelar() {
  nbOcupado = false;
  pintarNube();
}

/* ---------- formularios ---------- */

function nbFormActivar() {
  nbForma(`
    <form id="nbForm" autocomplete="off" onsubmit="return nbEnviar(event,(d)=>nube.setup(d),'Sincronización activada. Tus datos ya están cifrados en la nube.')">
      <div class="note" style="margin-top:0">Necesitas un repositorio privado y un token que solo tenga acceso a ese repositorio. <button type="button" class="lnk" onclick="nbAyuda()">Ver cómo</button></div>
      <label>Repositorio privado</label><input name="repo" required autocapitalize="off" spellcheck="false" maxlength="140" placeholder="usuario/finanzas-datos">
      ${nbToken()}
      ${nbClave("password", `Contraseña (mínimo ${nube.MIN_PW} caracteres)`)}
      ${nbClave("password2", "Repite la contraseña")}
      <div class="note">Si la nube ya tiene datos de Finanzas, escribe la contraseña que usaste allí.</div>
      ${nbPie("Activar")}
    </form>`);
}

function nbFormVincular() {
  nbForma(`
    <form id="nbForm" autocomplete="off" onsubmit="return nbEnviar(event,(d)=>nube.link(d),'Dispositivo vinculado. Tus datos ya están aquí.')">
      <div class="note" style="margin-top:0">En el dispositivo donde ya está activa, entra a esta pestaña → <b>Vincular otro dispositivo</b>, copia el código y pégalo aquí.</div>
      <label>Código</label><textarea name="code" required rows="3" autocapitalize="off" spellcheck="false" placeholder="FINANZAS1.…"></textarea>
      ${nbClave("password", "Contraseña", "current-password")}
      ${nbPie("Vincular")}
    </form>`);
}

function nbFormClave() {
  nbForma(`
    <form id="nbForm" autocomplete="off" onsubmit="return nbEnviar(event,(d)=>nube.changePassword(d),'Contraseña cambiada. Tus otros dispositivos la pedirán una vez.')">
      ${nbClave("current", "Contraseña actual", "current-password")}
      ${nbClave("password", `Contraseña nueva (mínimo ${nube.MIN_PW} caracteres)`)}
      ${nbClave("password2", "Repite la contraseña nueva")}
      ${nbPie("Cambiar contraseña")}
    </form>`);
}

function nbFormToken() {
  nbForma(`
    <form id="nbForm" autocomplete="off" onsubmit="return nbEnviar(event,(d)=>nube.updateToken(d.token),'Token actualizado.')">
      <div class="note" style="margin-top:0">Úsalo cuando el token venza o lo revoques. Crea uno nuevo igual que el primero. <button type="button" class="lnk" onclick="nbAyuda()">Ver cómo</button></div>
      ${nbToken()}
      ${nbPie("Guardar token")}
    </form>`);
}

// Envía un formulario: deshabilita el botón mientras verifica (derivar la clave
// tarda uno o dos segundos a propósito) y muestra el error si algo falla.
async function nbEnviar(ev, run, okMsg) {
  ev.preventDefault();
  const form = ev.target;
  const btn = form.querySelector('button[type="submit"]');
  const d = Object.fromEntries(new FormData(form).entries());
  const label = btn.textContent;
  nbOcupado = true;
  btn.disabled = true;
  btn.textContent = "Verificando…";
  nbAviso("");
  try {
    const r = await run(d);
    if (r && r.error) throw r.error;
    nbOcupado = false;
    await pintarNube();
    nbAviso(okMsg);
  } catch (err) {
    nbOcupado = !!$("nbForm"); // si el formulario sigue en pantalla, no se redibuja encima
    if (!$("nbForm")) await pintarNube();
    btn.disabled = false;
    btn.textContent = label;
    nbAviso(err && err.message ? err.message : "Algo salió mal.", true);
  } finally {
    // Las contraseñas no se quedan en los campos (el token sí, para no tener que pegarlo otra vez).
    form.querySelectorAll('input[name^="password"], input[name="current"]').forEach((i) => (i.value = ""));
  }
  return false;
}

async function nbAhora(btn) {
  btn.disabled = true;
  btn.textContent = "Sincronizando…";
  const r = await nube.sync({ quiet: false });
  await pintarNube(); // primero se redibuja, después se muestra el mensaje
  if (r && r.error) nbAviso(r.error.message, true);
  else if (!(r && r.needsPassword)) nbAviso(r && r.changedLocal ? "Listo. Llegaron cambios de otro dispositivo." : "Listo. Todo está al día.");
}

async function nbCodigo() {
  let code;
  try {
    code = await nube.linkCode();
  } catch (err) {
    return nbAviso(err.message, true);
  }
  nbOcupado = true;
  nbForma(`
    <div class="note" style="margin-top:0">En el otro dispositivo abre esta pestaña → <b>Vincular con un código</b>, pega este código y escribe tu contraseña.</div>
    <textarea id="nbCode" class="nb-code" readonly rows="5">${esc(code)}</textarea>
    <div id="nbMsg" hidden></div>
    <div class="nb-acc"><button onclick="nbCopiar()">Copiar código</button><button class="sec" onclick="nbCancelar()">Listo</button></div>
    <div class="note">El código va cifrado con tu contraseña: sin ella no sirve. Aun así, envíatelo solo a ti mismo.</div>`);
}

async function nbCopiar() {
  const t = $("nbCode");
  try {
    await navigator.clipboard.writeText(t.value);
  } catch {
    t.select();
    document.execCommand("copy");
  }
  nbAviso("Código copiado.");
}

function nbDesvincularClick(b) {
  if (!b.dataset.c) {
    b.dataset.c = 1;
    b.textContent = "¿Seguro? Toca otra vez para desvincular";
    setTimeout(() => {
      if (b.isConnected) {
        delete b.dataset.c;
        b.textContent = "Desvincular este dispositivo";
      }
    }, 3500);
    return;
  }
  nube.unlinkDevice().then(() => {
    nbOcupado = false;
    pintarNube();
    nbAviso("Este dispositivo dejó de sincronizar. Tus datos siguen aquí y en la nube.");
  });
}

function nbAyuda() {
  nbOcupado = true;
  nbForma(`
    <div class="sec" style="margin-top:0">Repositorio y token (una sola vez)</div>
    <ol class="nb-lista">
      <li>En GitHub toca <b>+ → New repository</b>. Nombre: <b>finanzas-datos</b>. Marca <b>Private</b> y toca <b>Create repository</b>.</li>
      <li>Ve a tu foto → <b>Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token</b>.</li>
      <li>Nombre: <b>Finanzas</b>. En <b>Expiration</b> elige la fecha más lejana que te deje.</li>
      <li>En <b>Repository access</b> elige <b>Only select repositories</b> y marca solo <b>finanzas-datos</b>.</li>
      <li>En <b>Permissions → Repository permissions</b>, pon <b>Contents</b> en <b>Read and write</b>. No actives nada más.</li>
      <li>Toca <b>Generate token</b> y copia el token (empieza por <b>github_pat_</b>). Pégalo aquí. No lo compartas con nadie.</li>
    </ol>
    <div class="note">Usa un repositorio <b>distinto</b> al del código de la app, y nunca lo hagas público. El token solo puede tocar ese repositorio: aunque alguien lo obtuviera, solo vería datos cifrados.</div>
    <div class="nb-acc"><button onclick="nbFormActivar()">Ya lo tengo: activar</button><button class="sec" onclick="nbCancelar()">Volver</button></div>`);
}

// Este celular y la nube tienen datos distintos: tú decides cuáles se quedan.
function elegirDatos(local, nubeR) {
  const pl = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
  const n = (r) =>
    `${pl(r.tx, "transacción", "transacciones")}, ${pl(r.meses, "mes con salario", "meses con salario")}, ${pl(r.tank, "tanqueada", "tanqueadas")}`;
  return new Promise((resolve) => {
    nbEleccion = resolve;
    nbForma(`
      <div class="warn amb" style="margin-top:0"><b>¿Qué datos conservar?</b>Este celular y la nube ya tienen datos distintos.</div>
      <div class="li"><span>☁️ Nube</span><b>${esc(n(nubeR))}</b></div>
      <div class="li"><span>📱 Este celular</span><b>${esc(n(local))}</b></div>
      <div class="nb-acc"><button onclick="nbElegir('cloud')">Usar los de la nube</button><button class="sec" onclick="nbElegir('local')">Usar los de este celular</button></div>
      <button class="lnk" onclick="nbElegir('cancel')">Cancelar</button>
      <div class="note">La opción que no elijas se reemplaza. Si no estás seguro, elige la nube: en GitHub queda el historial de versiones.</div>`);
  });
}
function nbElegir(v) {
  const r = nbEleccion;
  nbEleccion = null;
  nbForma(`<div class="note" style="margin-top:0">Verificando…</div>`);
  if (r) r(v);
}
