// Deutscher Regel-Parser: Satz -> Eintrag. Läuft komplett offline.
const WD = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];

export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const day = (n, now) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const nextWd = (i, now) => day(((i - now.getDay() + 7) % 7) || 7, now);

const DATE_FIRST = /^\s*(am\s+|nächste[nrs]?\s+|kommende[nrs]?\s+|in\s+\S+\s+(tag|tagen|woche|wochen)\b|\d{1,2}\.|(über)?morgen\b|heute\b|(jeden|jede|alle|immer|täglich|wöchentlich|monatlich|jährlich)\b|(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s?\b)/i;
export function parse(s, now = new Date()) {
  let t = ' ' + s.replace(/[,!?]/g, ' ') + ' ', date = null, time = null, rep = null, area = 'Privat', prio = false, shared = false, type = null, m;
  const cut = re => { const x = t.match(re); if (x) t = t.replace(x[0], ' '); return x; };

  if (cut(/^\s*(notiz|notieren|idee)\s*:?\s/i)) type = 'note';
  if (m = cut(/\s(jeden|jede|alle)\s+(tag|woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s/i)) {
    rep = { tag: 'täglich', woche: 'wöchentlich', monat: 'monatlich' }[m[2].toLowerCase()] || 'wöchentlich';
    if (WD.includes(m[2].toLowerCase())) date = nextWd(WD.indexOf(m[2].toLowerCase()), now);
  } else if (m = cut(/\s(?:immer\s+)?(?:am\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s\s/i) || cut(/\simmer\s+(?:am\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s/i)) {
    rep = 'wöchentlich'; date = nextWd(WD.indexOf(m[1].toLowerCase()), now); // „donnerstags“, „immer am Donnerstag“
  } else if (m = cut(/\s(täglich|wöchentlich|monatlich|jährlich)\s/i)) rep = m[1].toLowerCase();

  if (cut(/\sübermorgen\s/i)) date = day(2, now);
  else if (cut(/\smorgen\s/i)) date = day(1, now);
  else if (cut(/\sheute\s/i)) date = day(0, now);
  else if (m = cut(/\s(am\s+)?(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?\s/i)) {
    const y = m[4] ? (+m[4] < 100 ? 2000 + +m[4] : +m[4]) : now.getFullYear();
    date = new Date(y, m[3] - 1, +m[2]);
    if (!m[4] && date < day(0, now)) date.setFullYear(y + 1);
  } else if (m = cut(/\s(am\s+)?(\d{1,2})\.?\s+(januar|jänner|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)(\s+\d{4})?\s/i)) {
    const M = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
    const mo = m[3].toLowerCase() === 'jänner' ? 0 : M.indexOf(m[3].toLowerCase()), y = m[4] ? +m[4] : now.getFullYear();
    date = new Date(y, mo, +m[2]);
    if (!m[4] && date < day(0, now)) date.setFullYear(y + 1);
  } else if (m = cut(/\sin\s+(\d+|einem|einer|zwei|drei)\s+(tag|tagen|woche|wochen)\s/i)) {
    const n = { einem: 1, einer: 1, zwei: 2, drei: 3 }[m[1].toLowerCase()] || +m[1];
    date = day(/^w/i.test(m[2]) ? n * 7 : n, now);
  } else if (m = cut(/\s(am\s+|nächsten\s+|kommenden\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s/i)) date = nextWd(WD.indexOf(m[2].toLowerCase()), now);

  if (m = cut(/\s(um\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*uhr\s/i) || cut(/\s(um\s+)?(\d{1,2})[:.](\d{2})\s/i) || cut(/\s(um)\s+(\d{1,2})()\s/i)) {
    let h = +m[2];
    if (/\s(abends?|nachmittags?)\s/i.test(t) && h < 12) h += 12;
    if (h < 24) time = String(h).padStart(2, '0') + ':' + (m[3] || '00');
  }
  cut(/\s(abends?|nachmittags?|morgens|früh)\s/i);
  if (cut(/\s(dringend|wichtig)\s/i)) prio = true;
  if (cut(/\s(gemeinsam\s+)?mit\s+(meiner\s+|der\s+)?(freundin|schatz)\s/i) || cut(/\s(gemeinsam|zusammen)\s/i)) { shared = true; area = 'Gemeinsam'; }
  if (cut(/\s(für\s+den|im|beim|fürn)\s+verein\s/i) || /verein/i.test(t)) area = shared ? area : 'Verein';
  else if (cut(/\s(für\s+die\s+|in\s+der\s+|auf\s+der\s+)?(arbeit|büro|job)\s/i)) area = shared ? area : 'Arbeit';

  t = t.replace(/^\s*(erinnere\s+mich(\s+daran)?|trag(\s+mir)?|notier(e)?|neue\s+aufgabe|ich\s+muss|termin)\s+/i, ' ')
    .replace(/\s(dass|ein|eintragen|am|um|bis)\s*$/i, ' ').replace(/^\s*(dass|zu)\s/i, ' ')
    .replace(/(\w+)zu(rufen|machen|holen|bringen|räumen|kaufen|schicken|zahlen)\b/i, '$1$2')
    .replace(/\s+/g, ' ').trim();
  const title = t ? t[0].toUpperCase() + t.slice(1) : '';
  const words = title.split(' ').filter(Boolean).length;
  return {
    title, date: date && iso(date), time, rep, area, prio, shared,
    // Beginnt der Satz mit Datum oder Tag, ist es meistens ein Kalendereintrag.
    type: type || (time || (date && DATE_FIRST.test(s)) ? 'event' : 'task'),
    sure: type === 'note' || (words > 0 && words <= 6),
  };
}

// Sprachformat „Art, Ordner, Text“: „Notiz, AK Sommerlager, Zelte zählen“.
// Gesprochen kommen keine Kommas an, darum wird der Ordner am Namen erkannt (auch als Pfad „Pfadfinder AK Sommerlager“).
// Ohne Art am Anfang: null, dann gilt parse() wie bisher.
// Erstes Wort = Art. Auch gängige Hörfehler (Notitz, To Do, Tu Du) und „Neue/Neuer …“ davor.
const KIND = /^\s*(?:(?:neue[rsnm]?|eine?n?)\s+)?(notit?z(?:en)?|idee|t[ou][\s-]?d[ou]s?|aufgabe|termin|kalender(?:eintrag)?|wecker|erinnerung|erinnere\s+mich(?:\s+daran)?)(?=[\s,:.\-–]|$)[\s,:.\-–]*/i;
const norm = x => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Wörter mit Zahl der Original-Wörter; einzelne Buchstaben („a k“) werden zusammengezogen.
function toks(x) {
  const out = [];
  for (const w of norm(x).split(' ').filter(Boolean)) {
    const last = out[out.length - 1];
    if (w.length === 1 && /\p{L}/u.test(w) && last?.single) { last.w += w; last.n++; }
    else out.push({ w, n: 1, single: w.length === 1 && /\p{L}/u.test(w) });
  }
  return out;
}
function lev(a, b) {
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}
// Passt der Anfang von R auf die Ordnerwörter c? Kleine Hörfehler sind erlaubt. Gibt Fehlerzahl oder -1.
function fit(R, c) {
  if (!c.length || c.length > R.length) return -1;
  let e = 0;
  for (let i = 0; i < c.length; i++) {
    const a = R[i].w, b = c[i];
    if (a === b) continue;
    const d = b.length >= 4 ? lev(a, b) : 99;
    if (d > (b.length >= 8 ? 2 : 1)) return -1;
    e += d;
  }
  return e;
}
const cap = x => x ? x[0].toUpperCase() + x.slice(1) : '';
export function command(s, folders = [], now = new Date()) {
  const m = s.match(KIND); if (!m) return null;
  if (/^wecker/i.test(m[1])) return alarmCmd(s.slice(m[0].length), now);
  const w = m[1].toLowerCase(), kind = /^not|^idee/.test(w) ? 'note' : /^(termin|kalender)/.test(w) ? 'event' : /^erinner/.test(w) ? 'remind' : 'task';
  let rest = s.slice(m[0].length);
  const path = f => { const out = []; for (let x = f, n = 0; x && n < 20; x = folders.find(y => y.id === x.parent), n++) out.unshift(x.name); return out; };
  const R = toks(rest); let hit = null, best = [0, 0, -9];
  for (const f of folders) {
    const name = toks(f.name).map(t => t.w), cands = [name, toks(path(f).join(' ')).map(t => t.w)];
    if (name.length > 1 && name[0].length <= 2) cands.push(name.slice(1)); // „AK“ darf fehlen
    for (const c of cands) {
      const e = fit(R, c); if (e < 0) continue;
      const score = [c.length, c.join('').length, -e];
      if (score[0] > best[0] || (score[0] === best[0] && (score[2] > best[2] || (score[2] === best[2] && score[1] > best[1])))) { hit = f; best = score; }
    }
  }
  let missing = null;
  if (hit) { const n = R.slice(0, best[0]).reduce((a, t) => a + t.n, 0); rest = rest.replace(new RegExp(`^(?:[^\\p{L}\\p{N}]*[\\p{L}\\p{N}]+){${n}}[^\\p{L}\\p{N}]*`, 'u'), ''); }
  else if (rest.includes(',')) missing = rest.split(',')[0].trim();
  const r = parse(rest, now);
  const out = { ...r, lid: hit ? hit.id : null, missing, sure: true };
  if (kind === 'note') return { ...out, type: 'note', title: cap(rest.trim()), date: null, time: null, rep: null };
  if (kind === 'remind') return { ...out, type: r.time ? 'event' : 'task', date: r.date || iso(now), remind: 0 };
  if (kind === 'event') return { ...out, type: 'event', date: r.date || iso(now) }; // Kalender ohne Datum: heute
  return { ...out, type: kind };
}

// Nächster Termin einer Serie, wenn sie abgehakt wird.
export function nextDate(dateIso, rep) {
  const d = fromIso(dateIso);
  if (rep === 'täglich') d.setDate(d.getDate() + 1);
  else if (rep === 'wöchentlich') d.setDate(d.getDate() + 7);
  else if (rep === 'monatlich') d.setMonth(d.getMonth() + 1);
  else if (rep === 'jährlich') d.setFullYear(d.getFullYear() + 1);
  return iso(d);
}

// Zeitpunkt der Erinnerung in ms, oder null. Ganztägig: Start gilt als 9:00.
export function remindAt(it) {
  if (it.remind == null || !it.date || it.done) return null;
  const [h, m] = (it.time || '09:00').split(':').map(Number), d = fromIso(it.date);
  d.setHours(h, m, 0, 0);
  return d.getTime() - it.remind * 60000;
}

// „Wecker werktags 6:30 Aufstehen“ → { type: 'alarm', time, days (0 = So … 6 = Sa), date (einmalig), label }
const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
export function alarmCmd(s, now = new Date()) {
  let t = ' ' + s.replace(/[,!?]/g, ' ') + ' ', days = [], m;
  const cut = re => { const x = t.match(re); if (x) t = t.replace(x[0], ' '); return x; };
  if (cut(/\s(werktags|wochentags|unter der woche|montag bis freitag)\s/i)) days = [1, 2, 3, 4, 5];
  else if (cut(/\s(am\s+)?wochenende\s/i)) days = [6, 0];
  else if (cut(/\s(täglich|jeden\s+tag|immer)\s/i)) days = [0, 1, 2, 3, 4, 5, 6];
  while (m = cut(/\s(?:jeden\s+|immer\s+)?(?:am\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)s\s/i) || cut(/\s(?:jeden|immer)\s+(?:am\s+)?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s/i)) days.push(DAYS.indexOf(m[1].toLowerCase()));
  const r = parse(t, now);
  if (!r.time) return { type: 'alarm', time: null, days, date: null, label: r.title, sure: false };
  let date = null;
  if (!days.length) { // einmalig: angegebener Tag, sonst heute wenn noch nicht vorbei, sonst morgen
    date = r.date;
    if (!date) { const d = new Date(now), [h, mi] = r.time.split(':').map(Number); d.setHours(h, mi, 0, 0); if (d <= now) d.setDate(d.getDate() + 1); date = iso(d); }
  }
  return { type: 'alarm', time: r.time, days: [...new Set(days)].sort(), date, label: r.title, sure: true };
}
