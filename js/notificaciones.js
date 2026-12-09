/* ==========================================================================
 * NOTIFICACIONES — avisos del celular
 * --------------------------------------------------------------------------
 * Usa el complemento de Capacitor 'LocalNotifications'. En el navegador del PC no
 * existe, así que ahí esta función simplemente no hace nada.
 * ========================================================================== */

// Programa las notificaciones: avisos activos (a las 9 a. m.) y aviso del próximo
// mantenimiento (según los km que faltan y tus km al mes). Solo reprograma si algo cambió.
function notifyAl(al, remA, remB) {
  try {
    const L = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.LocalNotifications;
    if (!L) return;
    const T = "Finanzas",
      pl = [];
    if (al.length)
      pl.push({
        id: 1001,
        title: T,
        body: al.join(" · ").replace(/[🔴🟠]\s?/g, ""),
        schedule: { on: { hour: 9, minute: 0 }, allowWhileIdle: true },
      });
    [
      ["avanzado", remA, 1002],
      ["básico", remB, 1003],
    ].forEach(([n, r, id]) => {
      if (r != null && r > S.aviso && S.km > 0) {
        const d = ((r - S.aviso) / S.km) * 30.44;
        pl.push({
          id,
          title: T,
          body: `Pronto toca el mantenimiento ${n}: en unos ${S.aviso} km.`,
          schedule: { at: new Date(Date.now() + d * 864e5), allowWhileIdle: true },
          _d: Math.round(d),
        });
      }
    });
    const key = JSON.stringify(pl.map((p) => [p.id, p.body, p._d || 0]));
    if (S.lastN === key) return;
    S.lastN = key;
    pl.forEach((p) => delete p._d);
    L.requestPermissions()
      .then(() => L.cancel({ notifications: [{ id: 1001 }, { id: 1002 }, { id: 1003 }] }))
      .then(() => (pl.length ? L.schedule({ notifications: pl }) : 0))
      .catch(() => {});
  } catch (e) {}
}
