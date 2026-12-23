// Abgleich zwischen Geräten über Server01. Reine Logik, ohne Browser testbar.
// Jeder Eintrag hat einen Schlüssel: i: Eintrag, f: Ordner, w: Wecker, l: Label.
// st = { srv, id, rev, base } – base ist der Stand jedes Eintrags beim letzten Abgleich. Unterschied dazu = hier geändert.
export const fresh = srv => ({ srv, id: null, rev: 0, base: {} });
const clean = ({ notified, ...x }) => x; // „schon erinnert“ gilt nur für dieses Gerät

export function snapshot({ items, lists, alarms, labels }) {
  const m = new Map();
  for (const x of items) m.set('i:' + x.id, clean(x));
  for (const x of lists) m.set('f:' + x.id, x);
  for (const x of alarms) m.set('w:' + x.id, x);
  for (const x of labels) m.set('l:' + x[0], x);
  return m;
}
export function changes(base, snap) {
  const ch = [];
  for (const [k, v] of snap) if (base[k] !== JSON.stringify(v)) ch.push([k, v]);
  for (const k in base) if (!snap.has(k)) ch.push([k, null]);
  return ch;
}
// Änderung vom Server eintragen. Objekte bleiben dieselben, damit offene Verweise (Rückgängig) gültig sind.
function put(data, k, v) {
  const [arr, same] = { i: [data.items, x => x.id], f: [data.lists, x => x.id], w: [data.alarms, x => x.id], l: [data.labels, x => x[0]] }[k[0]];
  const n = arr.findIndex(x => same(x) === k.slice(2));
  if (v === null) { if (n >= 0) arr.splice(n, 1); return; }
  if (n < 0) { arr.push(v); return; }
  if (Array.isArray(v)) { arr[n] = v; return; }
  const o = arr[n], keep = o.notified;
  for (const p of Object.keys(o)) delete o[p];
  Object.assign(o, v); if (keep !== undefined) o.notified = keep;
}

// data() liefert die aktuellen Listen, call(body) spricht mit dem Server, busy() = gerade nichts umbauen.
// Rückgabe: { st, changed } oder null, wenn verschoben.
export async function syncOnce(st, data, call, busy = () => false) {
  if (busy()) return null;
  const before = snapshot(data());
  // Leeres Gerät: übernimmt den Serverstand, statt seine Vorgaben (Ordner, Labels) dazuzumischen.
  const empty = !st.rev && !data().items.length && !data().alarms.length;
  const res = await call({ id: st.id, since: st.rev, ch: empty ? [] : changes(st.base, before) });
  if (res.reset) return syncOnce(fresh(st.srv), data, call, busy); // Server neu aufgesetzt: alles neu abgleichen
  if (busy()) return null; // der Stand am Server bleibt richtig, beim nächsten Mal kommt dieselbe Antwort
  const d = data(), now = snapshot(d), base = { ...st.base };
  let changed = false;
  if (!empty) for (const [k, v] of before) base[k] = JSON.stringify(v);
  for (const k in base) if (!before.has(k)) delete base[k];
  if (empty && res.ch.length) {
    const has = new Set(res.ch.map(c => c[0]));
    for (const k of before.keys()) if (!has.has(k)) { put(d, k, null); now.delete(k); changed = true; }
  }
  for (const [k, v] of res.ch) {
    const mine = JSON.stringify(now.get(k)), sent = JSON.stringify(before.get(k)), theirs = v === null ? undefined : JSON.stringify(v);
    if (mine === sent && mine !== theirs) { put(d, k, v); changed = true; } // während der Anfrage hier geändert: bleibt, geht beim nächsten Mal raus
    if (v === null) delete base[k]; else base[k] = theirs;
  }
  return { st: { srv: st.srv, id: res.id, rev: res.rev, base }, changed };
}
