/* ==========================================================================
 * UTILIDADES — funciones pequeñas que usa toda la app
 * --------------------------------------------------------------------------
 * Este archivo se carga primero: lo de aquí lo usan todos los demás.
 *
 * GLOSARIO de nombres cortos (aparecen en todo el código):
 *   $(id)      → busca un elemento de la página por su id. Ej: $('km')
 *   f(n)       → formatea pesos para mostrar: 1234567 → "$1.234.567"
 *   fm(n)      → formatea pesos para un campo de texto: "$ 1.234.567"
 *   M(texto)   → convierte lo que escribió el usuario en número: "$ 1.500" → 1500
 *   isoL(fecha)→ fecha como texto "AAAA-MM-DD" (hora de Colombia, no UTC)
 *   mes()      → el mes actual como "AAAA-MM". Ej: "2026-10"
 *   esc(texto) → evita que un texto escrito por el usuario se interprete como HTML
 *   S          → TODOS los datos de la app (ver estado.js)
 *   calc()     → recalcula y vuelve a dibujar todo (ver calculo.js)
 * ========================================================================== */

// Abre (o=1) o cierra (o=0) todos los desplegables. Ya no se usa en pantalla, se deja por si acaso.
function tg(o) {
  document.querySelectorAll("details").forEach((x) => (x.open = !!o));
}

// Busca un elemento por su id.
const $ = (id) => document.getElementById(id);

// Pesos para mostrar: 1234567 → "$1.234.567".
const f = (n) => "$" + Math.round(n).toLocaleString("es-CO");

// Aviso si la tasa de rendimiento no tiene fecha o tiene más de 30 días.
const stale = (d) =>
  !d
    ? " ⚠️ Anota la fecha de tu tasa."
    : (new Date() - new Date(d + "T00:00:00")) / 864e5 > 30
      ? " ⚠️ Tasa con más de 30 días: revísala en Nu y actualízala."
      : "";

// Convierte "AAAA-MM" en un número de meses, para restar meses fácilmente.
const mIxG = (m) => +m.slice(0, 4) * 12 + +m.slice(5, 7);

// Factor de acumulación de ahorro: hoy es simplemente n meses (los rendimientos
// ya NO se descuentan de los aportes; solo se muestran como información).
const faOf = (n) => n;

// Lee un número escrito por el usuario. Si empieza por "$" quita los puntos de miles.
const M = (v) => {
  const s = String(v).trim();
  return s[0] == "$" ? parseInt(s.replace(/\D/g, "")) || 0 : parseFloat(s) || 0;
};

// Pesos para un campo de texto: 1500000 → "$ 1.500.000" (vacío si es 0).
const fm = (n) => {
  const d = String(Math.round(n));
  return n > 0 ? "$ " + d.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
};

// Mientras escribes en un campo de dinero (clase "money"), le pone "$" y puntos de miles.
document.addEventListener(
  "input",
  (e) => {
    const t = e.target;
    if (t.classList && t.classList.contains("money")) {
      const d = t.value.replace(/\D/g, "").replace(/^0+/, "");
      t.value = d ? "$ " + d.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
    }
  },
  true,
);

// Aplica el formato de dinero a todos los campos "money" que todavía no lo tengan.
function maskAll() {
  document.querySelectorAll(".money").forEach((t) => {
    if (t.value && t.value[0] != "$") t.value = fm(parseFloat(t.value));
  });
}

// Fecha como "AAAA-MM-DD" usando la hora local del celular.
function isoL(d) {
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

// Mes actual como "AAAA-MM".
const mes = () => isoL(new Date()).slice(0, 7);

// Evita que un texto escrito por el usuario se convierta en HTML.
const esc = (t) => String(t).replace(/</g, "&lt;");

// Cuántos meses faltan para una fecha "AAAA-MM-DD" (negativo si ya pasó).
const mesesA = (x) => (x ? (new Date(x + "T00:00:00") - new Date()) / (30.44 * 864e5) : 0);

// Nombre del mes para mostrar: "2026-10" → "octubre 2026".
const mLbl = (m, o) =>
  new Date(m + "-01T00:00:00")
    .toLocaleDateString("es-CO", o || { month: "long", year: "numeric" })
    .replace(" de ", " ");

// Suma (o resta) meses a "AAAA-MM": mAdd("2026-01", -1) → "2025-12".
const mAdd = (m, n) => {
  const d = new Date(m + "-01T00:00:00");
  d.setMonth(d.getMonth() + n);
  return isoL(d).slice(0, 7);
};
