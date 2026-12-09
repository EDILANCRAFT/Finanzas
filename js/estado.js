/* ==========================================================================
 * ESTADO — los datos de la app y cómo se guardan
 * --------------------------------------------------------------------------
 * Todo lo que registras vive en un solo objeto llamado S.
 * Se guarda en el almacenamiento del celular (localStorage) con la clave K.
 *
 * Al abrir la app:
 *   1. Se crea S con valores por defecto.
 *   2. Encima se ponen los datos guardados (así los campos nuevos que
 *      agreguemos en el futuro no rompen los datos viejos).
 *   3. Se corrigen datos guardados con formatos antiguos (migraciones).
 *
 * IMPORTANTE: los datos viven solo en el celular. Si desinstalas la app, se borran.
 * ========================================================================== */

// Clave con la que se guardan los datos en el celular. NO cambiarla: se perderían los datos.
const K = "finanzas_v1";

// Valores por defecto de todos los datos.
let S = {
  auto: true, // ahorro de viajes: aporte automático (true) o fijo
  tank: [], // tanqueadas del vehículo seleccionado
  cyc: { b: "", a: "", bk: 0, ak: 0 }, // odómetro del último mantenimiento básico (bk) y avanzado (ak)
  odo: [], // lecturas del odómetro
  aviso: 300, // avisar cuando falten estos km para el mantenimiento
  log: [], // historial de mantenimientos y pagos hechos
  sal: {}, // salario de cada mes
  chk: {}, // estado del checklist de cada mes
  hist: {}, // cumplimiento del checklist de cada mes
  serv: [], // servicios y suscripciones
  bP: [ // repuestos del mantenimiento básico
    { n: "Aceite", c: 0 },
    { n: "Filtro de aceite", c: 0 },
    { n: "O-ring", c: 0 },
  ],
  aP: [ // repuestos extra del mantenimiento avanzado
    { n: "Filtro de aire", c: 0 },
    { n: "Bujía", c: 0 },
    { n: "Ajuste de válvulas (mecánico)", c: 0 },
  ],
  bK: 3000, // cada cuántos km toca el básico
  aK: 9000, // cada cuántos km toca el avanzado
  fSaldo: 0, // lo que ya tienes en el fondo de imprevistos
  vSaldo: 0, // lo que ya tienes ahorrado para viajes
  retF: [], // retiros del fondo de imprevistos
  retV: [], // retiros del ahorro de viajes
  fondoMeta: 0, // meta del fondo de imprevistos
  fPlazo: 6, // meses para completar el fondo (1 a 6)
  tasaF: 0, // (ya no se usa)
  fFecha: "", // (ya no se usa)
  tFecha: "", // fecha en que actualizaste la tasa
  salario: 0, // (formato antiguo del salario)
  personal: 0, // (ya no se usa)
  km: 0, // km al mes del vehículo seleccionado
  rend: 0, // rendimiento estimado (km por galón)
  precio: 0, // precio estimado del galón
  meta: 0, // meta del ahorro de viajes
  plazo: 12, // meses para la meta de viajes
  tasa: 0, // tasa de rendimiento de los ahorros (% E.A.)
  aporte: 0, // aporte fijo a viajes (si no es automático)
  mant: [], // pagos con fecha del vehículo (SOAT, tecno...)
  deudas: [], // préstamos y créditos
  tx: [], // transacciones (ver transacciones.js)
  snap: {}, // "foto" del plan de cada mes, para el historial
  ahos: [], // ahorros propios
  cuentas: [ // cuentas y tarjetas (ver cuentas.js)
    { id: "tb", n: "Tarjeta débito (banco)", gmf: true },
    { id: "nq", n: "Nequi", gmf: false },
    { id: "ef", n: "Efectivo", gmf: false },
  ],
  salCta: "tb", // cuenta donde llega el salario
  vehs: [{ id: "main", n: "Moto", t: "moto" }], // lista de vehículos
  vAct: "main", // id del vehículo seleccionado
  vData: {}, // datos de los vehículos NO seleccionados
};

// Carga los datos guardados encima de los valores por defecto.
try {
  const r = localStorage.getItem(K);
  if (r) S = Object.assign(S, JSON.parse(r));
} catch (e) {}

// Migración: antes el salario se guardaba solo como fecha (texto).
Object.keys(S.sal).forEach((k) => {
  if (typeof S.sal[k] == "string") S.sal[k] = { d: S.sal[k], v: S.salario || 0 };
});

// Asegura que existan las fechas de ciclo del mantenimiento y el historial.
{
  const t0 = isoL(new Date());
  S.cyc = S.cyc || {};
  S.log = S.log || [];
  if (!S.cyc.b) S.cyc.b = t0;
  if (!S.cyc.a) S.cyc.a = t0;
}

// Migración: antes los servicios guardaban usos por mes; ahora son por semana.
S.serv.forEach((s) => {
  if (!s.m) {
    s.m = "w";
    s.u = Math.round(((s.u || 0) / 4.345) * 10) / 10;
  }
});

// Guarda todos los datos en el celular. Se llama al final de cada calc().
// Si la sincronización en la nube existe, se le avisa del cambio (ver sincronizacion.js).
const save = () => {
  try {
    const j = JSON.stringify(S);
    localStorage.setItem(K, j);
    if (window.nube) window.nube.cambio(j);
  } catch (e) {}
};
