// Gemeinsamer Stand aller Geräte. db = { id, rev, e: { schlüssel: { v, r } } }, v null = gelöscht, r = Nummer der letzten Änderung.
const KEY = /^[ifwl]:.{1,200}$/s;
export function exchange(db, { id, since, ch }) {
  if (!Number.isInteger(since) || since < 0 || !Array.isArray(ch) || ch.length > 20000) throw new Error('Ungültige Daten');
  if (!ch.every(c => Array.isArray(c) && typeof c[0] === 'string' && KEY.test(c[0]) && (c[1] === null || typeof c[1] === 'object'))) throw new Error('Ungültige Daten');
  if ((id && id !== db.id) || since > db.rev) return { reset: true };
  const start = db.rev;
  for (const [k, v] of ch) {
    const cur = Object.hasOwn(db.e, k) ? db.e[k] : null;
    if (cur && JSON.stringify(cur.v) === JSON.stringify(v)) continue;
    if (cur?.v && since === 0) continue;                 // neues Gerät: der gemeinsame Stand gilt
    if (v === null && (!cur || (cur.v && cur.r > since))) continue; // anderswo inzwischen geändert: Änderung schlägt Löschen
    db.e[k] = { v, r: ++db.rev };
  }
  return { id: db.id, rev: db.rev, dirty: db.rev !== start, ch: Object.entries(db.e).filter(([, x]) => x.r > since).sort((a, b) => a[1].r - b[1].r).map(([k, x]) => [k, x.v]) };
}
