/* ==========================================================================
 * SINCRONIZACIÓN CIFRADA — tus datos en la nube, solo legibles por ti
 * --------------------------------------------------------------------------
 * Mismo esquema de seguridad que la app del GYM (Serie):
 *
 *  • Cifrado de extremo a extremo: los datos se cifran AQUÍ, en el celular,
 *    antes de salir. En la nube solo hay un archivo ilegible.
 *  • AES-256-GCM: cifra y además detecta si alguien alteró el archivo.
 *  • La clave sale de tu contraseña con PBKDF2-SHA256 y 600.000 iteraciones
 *    (recomendación OWASP): probar contraseñas a la fuerza es muy lento.
 *  • La contraseña NUNCA se guarda ni se envía. En cada dispositivo se pide una
 *    vez, se convierte en clave y la clave se guarda como "no exportable":
 *    el código puede usarla pero nadie puede leerla ni copiarla.
 *  • La nube es un repositorio PRIVADO tuyo de GitHub, con un token que solo
 *    puede tocar ese repositorio. El token también se guarda cifrado.
 *  • Cada contraseña equivocada obliga a esperar más (hasta 15 minutos).
 *  • Toda la comunicación va por HTTPS, sin cookies ni datos de origen.
 *
 * Cómo se combinan los cambios de dos dispositivos (ver combinar3()):
 *  se compara cada parte de los datos contra la última versión que ambos
 *  tenían en común ("base"). Si solo un lado la cambió, gana ese lado. Si los
 *  dos la cambiaron: las listas que solo crecen (transacciones, tanqueadas,
 *  odómetro, historial) se juntan; los meses se combinan mes por mes; y en lo
 *  demás gana el cambio más reciente.
 *
 * Todo vive dentro de `nube` para no chocar con otros nombres de la app.
 * ========================================================================== */

const nube = (() => {
  const ITER = 600000; // iteraciones de PBKDF2
  const FILE = "finanzas-datos.enc"; // nombre del archivo en el repositorio
  const API = "https://api.github.com";
  const APP = "finanzas-sync"; // marca del formato del archivo
  const MIN_PW = 12; // largo mínimo de la contraseña
  const K_BASE = "finanzas_base"; // última versión sincronizada (para combinar)
  const K_MT = "finanzas_mt"; // momento del último cambio hecho en este dispositivo
  const K_LOCK = "finanzas_lock"; // intentos fallidos de contraseña
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  let hooks = { onApplied: () => {}, onStatus: () => {}, choose: async () => "cloud" };
  let running = null; // sincronización en curso
  let again = false; // hubo cambios mientras se sincronizaba
  let timer = null;
  let lastAuto = 0;
  let ultimo = null; // última versión de los datos vista por cambio()

  /* ---------- utilidades ---------- */

  function toB64(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let s = "";
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function fromB64(b64) {
    const s = atob(String(b64).replace(/\s+/g, ""));
    const u8 = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    return u8;
  }
  const b64url = (b) => toB64(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const fromB64url = (s) => fromB64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
  const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));

  // Texto JSON con las claves ordenadas: así dos objetos iguales dan el mismo texto
  // aunque sus campos estén en distinto orden.
  function sstr(o) {
    if (Array.isArray(o)) return "[" + o.map(sstr).join(",") + "]";
    if (o && typeof o === "object")
      return (
        "{" +
        Object.keys(o)
          .filter((k) => o[k] !== undefined)
          .sort()
          .map((k) => JSON.stringify(k) + ":" + sstr(o[k]))
          .join(",") +
        "}"
      );
    return JSON.stringify(o === undefined ? null : o);
  }
  const igual = (a, b) => sstr(a) === sstr(b);

  async function gzip(bytes) {
    if (typeof CompressionStream !== "function") return { z: false, bytes };
    const out = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
    return { z: true, bytes: new Uint8Array(out) };
  }
  async function gunzip(bytes) {
    const out = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    return new Uint8Array(out);
  }

  class NubeError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  /* ---------- cifrado ---------- */

  // Convierte la contraseña en una clave AES de 256 bits. La sal (16 bytes al azar)
  // hace que la misma contraseña dé claves distintas en cada cuenta.
  async function deriveKey(password, saltB64, iter = ITER) {
    const base = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFC")), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: fromB64(saltB64), iterations: iter, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false, // la clave no se puede exportar ni leer, solo usar
      ["encrypt", "decrypt"],
    );
  }

  // Cifra con un IV (número de un solo uso) nuevo de 12 bytes cada vez. "aad" son
  // datos que no se cifran pero quedan amarrados: si alguien los cambia, no abre.
  async function seal(key, bytes, aad) {
    const iv = rand(12);
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(aad) }, key, bytes);
    return { iv: toB64(iv), ct: toB64(ct) };
  }
  async function open(key, ivB64, ctB64, aad) {
    try {
      const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromB64(ivB64), additionalData: enc.encode(aad) }, key, fromB64(ctB64));
      return new Uint8Array(pt);
    } catch {
      // GCM verifica la integridad: contraseña equivocada o archivo alterado.
      throw new NubeError("bad-password", "Contraseña incorrecta (o el archivo de la nube fue alterado).");
    }
  }

  const fileAad = (h) => `${APP}|${h.v}|PBKDF2-SHA256|${h.iter}|${h.salt}|${h.z ? "gzip" : "raw"}`;

  // payload = { data: datos en forma canónica, mt: momento del último cambio }
  async function encryptPayload(key, salt, iter, payload) {
    const { z, bytes } = await gzip(enc.encode(JSON.stringify(payload)));
    const head = { app: APP, v: 1, kdf: "PBKDF2-SHA256", iter, salt, z };
    const { iv, ct } = await seal(key, bytes, fileAad(head));
    return JSON.stringify({ ...head, iv, data: ct });
  }

  function parseFile(text) {
    let f;
    try {
      f = JSON.parse(text);
    } catch {
      throw new NubeError("bad-file", "El archivo de la nube no es de Finanzas.");
    }
    if (!f || f.app !== APP || f.v !== 1 || !f.salt || !f.iv || !f.data || !(f.iter >= 100000)) {
      throw new NubeError("bad-file", "El archivo de la nube no es de Finanzas.");
    }
    return f;
  }

  async function decryptFile(key, f) {
    let bytes = await open(key, f.iv, f.data, fileAad(f));
    if (f.z) bytes = await gunzip(bytes);
    const p = JSON.parse(dec.decode(bytes));
    if (!p || typeof p.data !== "object") throw new NubeError("bad-file", "El archivo de la nube está dañado.");
    return p;
  }

  /* ---------- intentos fallidos ----------
     Desde el tercer error hay que esperar: 5 s, 10 s, 20 s... hasta 15 minutos.
     La protección de fondo es la derivación lenta de la clave y una contraseña larga. */

  function lockState() {
    try {
      return JSON.parse(localStorage.getItem(K_LOCK)) || { fails: 0, until: 0 };
    } catch {
      return { fails: 0, until: 0 };
    }
  }
  function checkLock() {
    const l = lockState();
    const wait = Math.ceil((l.until - Date.now()) / 1000);
    if (wait > 0) {
      const t = wait >= 60 ? `${Math.ceil(wait / 60)} min` : `${wait} s`;
      throw new NubeError("locked", `Demasiados intentos. Espera ${t} y vuelve a intentarlo.`);
    }
  }
  function registerFail() {
    const l = lockState();
    l.fails += 1;
    const secs = l.fails < 3 ? 0 : Math.min(900, 5 * 2 ** (l.fails - 3));
    l.until = Date.now() + secs * 1000;
    try {
      localStorage.setItem(K_LOCK, JSON.stringify(l));
    } catch {}
  }
  function clearFails() {
    try {
      localStorage.removeItem(K_LOCK);
    } catch {}
  }
  async function tryPassword(fn) {
    checkLock();
    try {
      const r = await fn();
      clearFails();
      return r;
    } catch (err) {
      if (err.code === "bad-password") registerFail();
      throw err;
    }
  }

  function passwordProblem(pw, pw2) {
    if (pw.length < MIN_PW) return `La contraseña debe tener al menos ${MIN_PW} caracteres. Una frase de 4 palabras es fácil de recordar y muy segura.`;
    if (/^(.)\1+$/.test(pw) || /^(0123456789|1234567890|abcdefghijkl|qwertyuiop|contraseña|password)/i.test(pw))
      return "Esa contraseña es muy fácil de adivinar.";
    if (pw2 !== undefined && pw !== pw2) return "Las dos contraseñas no coinciden.";
    return "";
  }

  /* ---------- GitHub ---------- */

  function cleanRepo(r) {
    const m = String(r || "")
      .trim()
      .replace(/^https?:\/\/github\.com\//i, "")
      .replace(/\.git$/i, "")
      .replace(/\/+$/, "")
      .match(/^([A-Za-z0-9-]{1,39})\/([A-Za-z0-9._-]{1,100})$/);
    if (!m) throw new NubeError("bad-repo", "Escribe el repositorio como usuario/nombre, por ejemplo usuario/finanzas-datos.");
    return `${m[1]}/${m[2]}`;
  }
  function cleanToken(t) {
    const s = String(t || "").trim();
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(s)) throw new NubeError("bad-token", "Ese token no parece de GitHub. Debe empezar por github_pat_.");
    return s;
  }

  async function gh(token, path, opts = {}) {
    if (!navigator.onLine) throw new NubeError("offline", "Sin internet.");
    let res;
    try {
      res = await fetch(API + path, {
        ...opts,
        cache: "no-store",
        credentials: "omit", // sin cookies
        referrerPolicy: "no-referrer", // GitHub no sabe desde dónde se llama
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
          ...(opts.body ? { "Content-Type": "application/json" } : {}),
        },
      });
    } catch {
      throw new NubeError("offline", "No se pudo conectar con GitHub.");
    }
    if (res.status === 401) throw new NubeError("token", "GitHub rechazó el token: venció o fue revocado. Crea uno nuevo y actualízalo aquí.");
    if (res.status === 403 || res.status === 429) {
      const body = await res.text().catch(() => "");
      if (/rate limit/i.test(body)) throw new NubeError("rate", "GitHub pidió esperar un poco. Se volverá a intentar más tarde.");
      throw new NubeError("perm", "El token no tiene permiso para escribir en ese repositorio (Contents: Read and write).");
    }
    return res;
  }

  // Comprueba que el repositorio existe, que el token llega a él y que es PRIVADO.
  async function checkRepo(token, repo) {
    const res = await gh(token, `/repos/${repo}`);
    if (res.status === 404) throw new NubeError("repo", "No encontré ese repositorio o el token no tiene acceso a él.");
    if (!res.ok) throw new NubeError("net", `GitHub respondió ${res.status}.`);
    const info = await res.json();
    if (!info.private) throw new NubeError("public", "Ese repositorio es público. Por seguridad usa uno privado.");
  }

  async function getFile(token, repo, path) {
    const res = await gh(token, `/repos/${repo}/contents/${path}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new NubeError("net", `GitHub respondió ${res.status}.`);
    const j = await res.json();
    let b64 = j.encoding === "base64" && j.content ? j.content : "";
    if (!b64) {
      // Archivos de más de 1 MB: se piden por su blob.
      const r2 = await gh(token, `/repos/${repo}/git/blobs/${j.sha}`);
      if (!r2.ok) throw new NubeError("net", `GitHub respondió ${r2.status}.`);
      b64 = (await r2.json()).content;
    }
    return { sha: j.sha, text: dec.decode(fromB64(b64)) };
  }

  // "sha" es la versión que se está reemplazando: si otro dispositivo la cambió
  // mientras tanto, GitHub responde 409 y se vuelve a combinar.
  async function putFile(token, repo, path, text, sha) {
    const body = { message: "Finanzas: sincronización cifrada", content: toB64(enc.encode(text)) };
    if (sha) body.sha = sha;
    const res = await gh(token, `/repos/${repo}/contents/${path}`, { method: "PUT", body: JSON.stringify(body) });
    if (res.status === 409 || res.status === 422) throw new NubeError("conflict", "Otro dispositivo cambió los datos al mismo tiempo.");
    if (res.status === 404) throw new NubeError("repo", "No encontré ese repositorio o el token no tiene acceso a él.");
    if (!res.ok) throw new NubeError("net", `GitHub respondió ${res.status}.`);
    return (await res.json()).content.sha;
  }

  /* ---------- almacén seguro del dispositivo (IndexedDB) ----------
     Aquí se guarda la clave (no exportable), el token cifrado y el estado.
     localStorage no puede guardar claves de cifrado; IndexedDB sí. */

  let dbp = null;
  function idb() {
    if (!dbp)
      dbp = new Promise((ok, fail) => {
        const r = indexedDB.open("finanzas-nube", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("kv");
        r.onsuccess = () => ok(r.result);
        r.onerror = () => fail(r.error);
      });
    return dbp;
  }
  async function kv(mode, fn) {
    const db = await idb();
    return new Promise((ok, fail) => {
      const tx = db.transaction("kv", mode);
      const r = fn(tx.objectStore("kv"));
      tx.oncomplete = () => ok(r && r.result);
      tx.onerror = () => fail(tx.error);
    });
  }
  const getV = () => kv("readonly", (s) => s.get("vault")).catch(() => null);
  const setV = (v) => kv("readwrite", (s) => s.put(v, "vault"));
  const delV = () => kv("readwrite", (s) => s.delete("vault"));

  async function tokenOf(v) {
    const bytes = await open(v.key, v.tokenIv, v.tokenCt, "finanzas-token");
    return JSON.parse(dec.decode(bytes));
  }
  async function storeSecrets(v, key, salt, iter, secrets) {
    const t = await seal(key, enc.encode(JSON.stringify(secrets)), "finanzas-token");
    Object.assign(v, { key, salt, iter, tokenIv: t.iv, tokenCt: t.ct, repo: secrets.repo, path: secrets.path });
    return v;
  }

  /* ---------- los datos de Finanzas ----------
     En S, el vehículo seleccionado guarda sus datos arriba (S.km, S.tank...) y los
     demás en S.vData. Para sincronizar se usa una forma "canónica": TODOS los
     vehículos en vData, y sin S.vAct (qué vehículo ves es cosa de cada celular). */

  function canon(s) {
    const c = clone(s);
    const act = c.vAct || "main";
    c.vData = c.vData || {};
    const cur = {};
    VK.forEach((k) => {
      if (k in c) {
        cur[k] = c[k];
        delete c[k];
      }
    });
    c.vData[act] = cur;
    delete c.vAct;
    return c;
  }

  // Lo contrario: pone arriba los datos del vehículo que este celular tiene seleccionado.
  function denorm(c, vAct) {
    const s = clone(c);
    s.vData = s.vData || {};
    const ids = (s.vehs || []).map((v) => v.id);
    const act = ids.includes(vAct) ? vAct : ids[0] || "main";
    const d = s.vData[act] || vNew(((s.vehs || []).find((v) => v.id == act) || {}).t || "moto");
    VK.forEach((k) => {
      if (k in d) s[k] = d[k];
    });
    delete s.vData[act];
    s.vAct = act;
    return s;
  }

  // Cómo combinar cada parte cuando los dos dispositivos la cambiaron.
  //  'map'  → se combina clave por clave (meses, vehículos...)
  //  'set'  → lista que solo crece: se juntan los elementos de ambos lados
  //  null   → gana el cambio más reciente
  const LOGS = ["tank", "odo", "log"];
  function politica(path) {
    const [a, b, c] = path;
    if (path.length === 0) return "map";
    if (path.length === 1 && ["sal", "chk", "hist", "snap", "vData"].includes(a)) return "map";
    if (path.length === 1 && a === "tx") return "set";
    if (path.length === 2 && (a === "chk" || a === "vData")) return "map";
    if (path.length === 3 && a === "vData" && LOGS.includes(c)) return "set";
    return null;
  }
  const idDe = (path) => (path[0] === "tx" ? (x) => String(x.id) : (x) => sstr(x));
  function ordenar(path, lista) {
    const k = path[path.length - 1];
    if (k === "tx") return lista.sort((p, q) => q.d.localeCompare(p.d) || String(q.id).localeCompare(String(p.id)));
    if (k === "odo") return lista.sort((p, q) => (q.d || "").localeCompare(p.d || "") || (q.km || 0) - (p.km || 0));
    return lista.sort((p, q) => (q.d || "").localeCompare(p.d || "")); // tank, log: lo más nuevo primero
  }

  // Lista que solo crece: se parte de la local, se quita lo que el otro lado borró
  // (estaba en la base y ya no está) y se agrega lo que el otro lado añadió.
  function juntarListas(path, b, l, r) {
    const id = idDe(path);
    const enB = new Set((b || []).map(id));
    const enR = new Set((r || []).map(id));
    const enL = new Set((l || []).map(id));
    const out = (l || []).filter((x) => !(enB.has(id(x)) && !enR.has(id(x))));
    for (const x of r || []) if (!enB.has(id(x)) && !enL.has(id(x))) out.push(clone(x));
    return ordenar(path, out);
  }

  // Combinación en tres vías. b = base común, l = este dispositivo, r = la nube.
  // lt y rt = momento del último cambio de cada lado (para "gana el más reciente").
  function combinar3(path, b, l, r, lt, rt) {
    if (igual(l, b)) return clone(r);
    if (igual(r, b)) return clone(l);
    if (igual(l, r)) return clone(l);
    const pol = politica(path);
    const obj = (o) => o && typeof o === "object" && !Array.isArray(o);
    if (pol === "map" && obj(l) && obj(r)) {
      const out = {};
      const ks = new Set([...Object.keys(b || {}), ...Object.keys(l), ...Object.keys(r)]);
      for (const k of ks) {
        const v = combinar3([...path, k], obj(b) ? b[k] : undefined, l[k], r[k], lt, rt);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (pol === "set" && (Array.isArray(l) || Array.isArray(r))) return juntarListas(path, b, l, r);
    return clone(lt >= rt ? l : r);
  }

  // ¿Tiene registros de verdad? (para preguntar qué datos conservar)
  function resumen(c) {
    const veh = Object.values(c.vData || {});
    return {
      tx: (c.tx || []).length,
      meses: Object.keys(c.sal || {}).length,
      tank: veh.reduce((a, v) => a + (v.tank || []).length, 0),
      deudas: (c.deudas || []).length,
    };
  }
  const hasRealData = (c) => {
    const r = resumen(c);
    return r.tx + r.meses + r.tank + r.deudas > 0;
  };

  const leerBase = () => {
    try {
      return JSON.parse(localStorage.getItem(K_BASE));
    } catch {
      return null;
    }
  };
  const guardarBase = (c) => {
    try {
      if (c) localStorage.setItem(K_BASE, JSON.stringify(c));
      else localStorage.removeItem(K_BASE);
    } catch {}
  };
  const mtLocal = () => Number(localStorage.getItem(K_MT)) || 0;

  // La llama save() cada vez que se guarda S. Si los datos cambiaron de verdad,
  // anota la hora del cambio y programa una sincronización.
  function cambio(json) {
    let s;
    try {
      s = sstr(canon(JSON.parse(json)));
    } catch {
      return;
    }
    if (s === ultimo) return;
    if (ultimo !== null) {
      try {
        localStorage.setItem(K_MT, String(Date.now()));
      } catch {}
      schedule();
    }
    ultimo = s;
  }

  // Reemplaza los datos de este celular por los combinados y redibuja.
  async function aplicarLocal(c) {
    const nuevo = denorm(c, S.vAct);
    Object.keys(nuevo).forEach((k) => (S[k] = nuevo[k]));
    ultimo = sstr(canon(S)); // para que no cuente como un cambio hecho aquí
    try {
      localStorage.setItem(K, JSON.stringify(S));
    } catch {}
    await hooks.onApplied();
  }

  /* ---------- sincronizar ---------- */

  async function syncOnce() {
    const v = await getV();
    if (!v || !v.key) return { skipped: true };
    if (v.state === "needs-password") return { skipped: true, needsPassword: true };
    const { repo, path, token } = await tokenOf(v);
    for (let attempt = 0; attempt < 3; attempt++) {
      const remote = await getFile(token, repo, path);
      const local = canon(S);
      const lt = mtLocal();
      let merged = local;
      let remoteP = null;
      if (remote && !v.overwrite) {
        const f = parseFile(remote.text);
        if (f.salt !== v.salt || f.iter !== v.iter) {
          // La contraseña cambió desde otro dispositivo.
          v.state = "needs-password";
          await setV(v);
          return { needsPassword: true };
        }
        try {
          remoteP = await decryptFile(v.key, f);
        } catch (err) {
          if (err.code === "bad-password") {
            v.state = "needs-password";
            await setV(v);
            return { needsPassword: true };
          }
          throw err;
        }
        merged = combinar3([], leerBase() || {}, local, remoteP.data, lt, remoteP.mt || 0);
      }
      const changedLocal = !igual(merged, local);
      if (changedLocal) await aplicarLocal(merged);
      let sha = remote && remote.sha;
      if (v.overwrite || !remoteP || !igual(merged, remoteP.data)) {
        const mt = Math.max(lt, (remoteP && remoteP.mt) || 0) || Date.now();
        const text = await encryptPayload(v.key, v.salt, v.iter, { data: merged, mt });
        try {
          sha = await putFile(token, repo, path, text, sha);
        } catch (err) {
          if (err.code === "conflict" && attempt < 2) continue;
          throw err;
        }
      }
      guardarBase(merged);
      v.sha = sha;
      v.overwrite = false;
      v.lastSync = Date.now();
      v.lastError = "";
      v.state = "ok";
      await setV(v);
      return { ok: true, changedLocal };
    }
    throw new NubeError("conflict", "No se pudo sincronizar. Inténtalo de nuevo.");
  }

  // Evita dos sincronizaciones a la vez: si llega otra, se repite al terminar.
  async function sync({ quiet = true } = {}) {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      let result;
      try {
        hooks.onStatus("syncing");
        result = await syncOnce();
        if (again) {
          again = false;
          result = await syncOnce();
        }
      } catch (err) {
        result = { error: err };
        const v = await getV();
        if (v && err.code !== "offline") {
          v.lastError = err.message;
          await setV(v);
        }
        if (!quiet || err.code === "token" || err.code === "perm") hooks.onStatus("error", err.message);
      } finally {
        running = null;
      }
      hooks.onStatus("done", result);
      return result;
    })();
    return running;
  }

  /* ---------- activar, vincular y demás ---------- */

  // Primer dispositivo: con tu repositorio privado, tu token y tu contraseña.
  async function setup({ repo, token, password, password2 }) {
    repo = cleanRepo(repo);
    token = cleanToken(token);
    const problem = passwordProblem(password, password2);
    if (problem) throw new NubeError("weak", problem);
    await checkRepo(token, repo);
    const remote = await getFile(token, repo, FILE);
    const v = { device: Date.now(), state: "ok" };
    if (remote) {
      // Ya hay datos en la nube: tu contraseña debe abrirlos.
      const f = parseFile(remote.text);
      const { key, p } = await tryPassword(async () => {
        const key = await deriveKey(password, f.salt, f.iter);
        return { key, p: await decryptFile(key, f) };
      });
      await storeSecrets(v, key, f.salt, f.iter, { repo, path: FILE, token });
      v.overwrite = await adoptRemote(p);
      v.sha = remote.sha;
    } else {
      const salt = toB64(rand(16));
      const key = await deriveKey(password, salt, ITER);
      await storeSecrets(v, key, salt, ITER, { repo, path: FILE, token });
      v.sha = null;
      v.overwrite = true; // la nube está vacía: se suben los datos de este celular
    }
    await setV(v);
    return sync({ quiet: false });
  }

  // Si este celular y la nube tienen datos distintos, tú eliges cuáles se quedan.
  // Devuelve true si se conservan los de este celular (y reemplazan la nube).
  async function adoptRemote(p) {
    const local = canon(S);
    if (hasRealData(local) && hasRealData(p.data) && !igual(local, p.data)) {
      const pick = await hooks.choose(resumen(local), resumen(p.data));
      if (pick === "cancel") throw new NubeError("cancel", "Cancelado. No se activó la sincronización.");
      if (pick === "local") {
        guardarBase(local);
        return true;
      }
    } else if (hasRealData(local) && !hasRealData(p.data)) {
      guardarBase(local);
      return true;
    }
    guardarBase(p.data);
    await aplicarLocal(p.data);
    return false;
  }

  // Código para vincular otro dispositivo: va cifrado con tu contraseña.
  async function linkCode() {
    const v = await getV();
    if (!v || !v.key) throw new NubeError("off", "Activa primero la sincronización.");
    const secrets = await tokenOf(v);
    const aad = `finanzas-link|${v.salt}|${v.iter}`;
    const { iv, ct } = await seal(v.key, enc.encode(JSON.stringify(secrets)), aad);
    return "FINANZAS1." + b64url(enc.encode(JSON.stringify({ s: v.salt, i: v.iter, iv, ct })));
  }

  async function link({ code, password }) {
    let c;
    try {
      const raw = String(code || "")
        .trim()
        .replace(/\s+/g, "");
      if (!raw.startsWith("FINANZAS1.")) throw 0;
      c = JSON.parse(dec.decode(fromB64url(raw.slice(10))));
      if (!c.s || !c.i || !c.iv || !c.ct) throw 0;
    } catch {
      throw new NubeError("bad-code", "Ese código no es válido. Cópialo completo desde el otro dispositivo.");
    }
    const { key, secrets } = await tryPassword(async () => {
      const key = await deriveKey(password, c.s, c.i);
      const secrets = JSON.parse(dec.decode(await open(key, c.iv, c.ct, `finanzas-link|${c.s}|${c.i}`)));
      return { key, secrets };
    });
    const remote = await getFile(secrets.token, secrets.repo, secrets.path);
    const v = { device: Date.now(), state: "ok" };
    if (remote) {
      const f = parseFile(remote.text);
      // Si la contraseña cambió después de crear el código, se usa la sal actual.
      const k2 = f.salt === c.s && f.iter === c.i ? key : await tryPassword(() => deriveKey(password, f.salt, f.iter));
      const p = await tryPassword(() => decryptFile(k2, f));
      await storeSecrets(v, k2, f.salt, f.iter, secrets);
      v.overwrite = await adoptRemote(p);
      v.sha = remote.sha;
    } else {
      await storeSecrets(v, key, c.s, c.i, secrets);
      v.overwrite = true;
    }
    await setV(v);
    return sync({ quiet: false });
  }

  // La contraseña cambió en otro dispositivo: se pide una vez aquí.
  async function unlock(password) {
    const v = await getV();
    if (!v) throw new NubeError("off", "La sincronización no está activa.");
    const secrets = await tokenOf(v);
    const remote = await getFile(secrets.token, secrets.repo, secrets.path);
    if (!remote) {
      v.state = "ok";
      await setV(v);
      return sync({ quiet: false });
    }
    const f = parseFile(remote.text);
    const key = await tryPassword(async () => {
      const k = await deriveKey(password, f.salt, f.iter);
      await decryptFile(k, f);
      return k;
    });
    await storeSecrets(v, key, f.salt, f.iter, secrets);
    v.state = "ok";
    await setV(v);
    return sync({ quiet: false });
  }

  // Cambia la contraseña: nueva sal, nueva clave y se vuelve a cifrar todo.
  // Los otros dispositivos pedirán la contraseña nueva una vez.
  async function changePassword({ current, password, password2 }) {
    const problem = passwordProblem(password, password2);
    if (problem) throw new NubeError("weak", problem);
    const v = await getV();
    if (!v) throw new NubeError("off", "La sincronización no está activa.");
    await tryPassword(async () => {
      const k = await deriveKey(current, v.salt, v.iter);
      await open(k, v.tokenIv, v.tokenCt, "finanzas-token"); // comprueba la actual
    });
    await sync({ quiet: false }); // primero se trae lo último de la nube
    const secrets = await tokenOf(v);
    const salt = toB64(rand(16));
    const key = await deriveKey(password, salt, ITER);
    const fresh = await getV();
    await storeSecrets(fresh, key, salt, ITER, secrets);
    const remote = await getFile(secrets.token, secrets.repo, secrets.path);
    const data = canon(S);
    const text = await encryptPayload(key, salt, ITER, { data, mt: mtLocal() || Date.now() });
    fresh.sha = await putFile(secrets.token, secrets.repo, secrets.path, text, remote && remote.sha);
    guardarBase(data);
    fresh.lastSync = Date.now();
    fresh.state = "ok";
    await setV(fresh);
  }

  async function updateToken(token) {
    token = cleanToken(token);
    const v = await getV();
    if (!v) throw new NubeError("off", "La sincronización no está activa.");
    const secrets = await tokenOf(v);
    await checkRepo(token, secrets.repo);
    await storeSecrets(v, v.key, v.salt, v.iter, { ...secrets, token });
    v.lastError = "";
    await setV(v);
    return sync({ quiet: false });
  }

  // Desvincula ESTE celular: borra la clave, el token y la base. Tus datos siguen
  // aquí y en la nube.
  async function unlinkDevice() {
    await delV();
    guardarBase(null);
  }

  async function status() {
    const v = await getV();
    if (!v || !v.key) return { on: false };
    return { on: true, repo: v.repo, lastSync: v.lastSync || 0, lastError: v.lastError || "", needsPassword: v.state === "needs-password" };
  }

  // Tras cualquier cambio, sincroniza a los pocos segundos.
  function schedule(ms = 4000) {
    clearTimeout(timer);
    timer = setTimeout(() => sync(), ms);
  }

  // Arranque: sincroniza al abrir, al volver a la app, al recuperar internet y al salir.
  function start(opts) {
    hooks = { ...hooks, ...opts };
    const auto = () => {
      if (Date.now() - lastAuto < 60000) return;
      lastAuto = Date.now();
      sync();
    };
    setTimeout(auto, 1500);
    window.addEventListener("online", () => schedule(1500));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") auto();
      else if (timer) {
        clearTimeout(timer);
        timer = null;
        sync();
      }
    });
  }

  return {
    start,
    sync,
    schedule,
    cambio,
    setup,
    link,
    unlock,
    linkCode,
    changePassword,
    updateToken,
    unlinkDevice,
    status,
    passwordProblem,
    MIN_PW,
    // Solo para pruebas: funciones puras de combinación
    _combinar3: combinar3,
    _canon: canon,
    _denorm: denorm,
  };
})();
window.nube = nube;
