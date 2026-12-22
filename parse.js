// Deutscher Regel-Parser: Satz -> Eintrag. Läuft komplett offline.
const WD = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];

export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const day = (n, now) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const nextWd = (i, now) => day(((i - now.getDay() + 7) % 7) || 7, now);

export function parse(s, now = new Date()) {
  let t = ' ' + s.replace(/[,!?]/g, ' ') + ' ', date = null, time = null, rep = null, area = 'Privat', prio = false, shared = false, type = null, m;
  const cut = re => { const x = t.match(re); if (x) t = t.replace(x[0], ' '); return x; };

  if (cut(/^\s*(notiz|notieren|idee)\s*:?\s/i)) type = 'note';
  if (m = cut(/\s(jeden|jede|alle)\s+(tag|woche|monat|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s/i)) {
    rep = { tag: 'täglich', woche: 'wöchentlich', monat: 'monatlich' }[m[2].toLowerCase()] || 'wöchentlich';
    if (WD.includes(m[2].toLowerCase())) date = nextWd(WD.indexOf(m[2].toLowerCase()), now);
  } else if (m = cut(/\s(täglich|wöchentlich|monatlich)\s/i)) rep = m[1].toLowerCase();

  if (cut(/\sübermorgen\s/i)) date = day(2, now);
  else if (cut(/\smorgen\s/i)) date = day(1, now);
  else if (cut(/\sheute\s/i)) date = day(0, now);
  else if (m = cut(/\s(am\s+)?(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?\s/i)) {
    const y = m[4] ? (+m[4] < 100 ? 2000 + +m[4] : +m[4]) : now.getFullYear();
    date = new Date(y, m[3] - 1, +m[2]);
    if (!m[4] && date < day(0, now)) date.setFullYear(y + 1);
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
    .replace(/\s(dass|ein|eintragen|am|um)\s*$/i, ' ').replace(/^\s*(dass|zu)\s/i, ' ')
    .replace(/(\w+)zu(rufen|machen|holen|bringen|räumen|kaufen|schicken|zahlen)\b/i, '$1$2')
    .replace(/\s+/g, ' ').trim();
  const title = t ? t[0].toUpperCase() + t.slice(1) : '';
  const words = title.split(' ').filter(Boolean).length;
  return {
    title, date: date && iso(date), time, rep, area, prio, shared,
    type: type || (time ? 'event' : 'task'),
    sure: type === 'note' || (words > 0 && words <= 6),
  };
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
