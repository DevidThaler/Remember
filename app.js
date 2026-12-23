import { parse, command, iso, fromIso, nextDate, remindAt } from './parse.js';
import { PHOTOS } from './scene.js';
import { fresh, syncOnce } from './sync.js';

const $ = id => document.getElementById(id);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// Daten liegen in localStorage; mit Server-Adresse und Schlüssel gleicht sync.js sie zwischen den Geräten ab.
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const NA = window.RememberAndroid; // nur in der Android-App vorhanden
// Immer alles zusammen schreiben: sind zwei Tabs offen, passen Einträge und Abgleich-Stand trotzdem zueinander.
function persist() {
  queueSync();
  try {
    for (const [k, v] of [['items', items], ['lists', lists], ['alarms', alarms], ['cfg', { ...load('remember.cfg', cfg), labels: cfg.labels, mig2: cfg.mig2 }], ['sync', st]]) localStorage.setItem('remember.' + k, JSON.stringify(v));
  } catch { toast('Speichern fehlgeschlagen – Sicherung exportieren!'); }
}
const save = () => { try { NA?.sync(JSON.stringify(items)); } catch {} persist(); };
let items = load('remember.items', []);
// { id, time 'HH:MM', days [0=So … 6=Sa] (leer = einmalig), date (einmalig), label, on }
let alarms = load('remember.alarms', []);
let st = load('remember.sync', null); // Stand des letzten Abgleichs
let cfg = load('remember.cfg', { end: '18:00', key: '' });
// Labels wie in TimeTree: Name + Farbe, frei verwaltbar. Die vier ersten kennt der Sprach-Parser.
cfg.labels ||= [['Arbeit', '#4d7cff'], ['Verein', '#ff6b4a'], ['Gemeinsam', '#ff4fa0'], ['Privat', '#ffc23d']];
const col = n => (cfg.labels.find(l => l[0] === n) || [, '#a9adb8'])[1];
// Ordner mit Unterordnern, gemeinsam für Notizen und To-dos (Inhalte bleiben getrennt). Gespeichert unter dem alten Namen „lists“.
let lists = load('remember.lists', [{ id: 'einkauf', name: 'Einkauf', page: '' }, { id: 'ideen', name: 'Ideen', page: '' }]);
const saveLists = persist;
const lname = id => lists.find(l => l.id === id)?.name;
const pathOf = id => { const out = []; for (let f = lists.find(l => l.id === id), n = 0; f && n < 20; f = lists.find(l => l.id === f.parent), n++) out.unshift(f); return out; };
const fpath = id => pathOf(id).map(f => f.name).join(' / ');
const kids = pid => lists.filter(l => (l.parent || null) === pid).sort((a, b) => a.name.localeCompare(b.name, 'de'));
const tree = (pid = null, d = 0) => kids(pid).flatMap(f => [{ f, d }, ...tree(f.id, d + 1)]);
const under = id => [id, ...kids(id).flatMap(f => under(f.id))];
const ofKind = (it, k) => k === 'note' ? it.type === 'note' : it.type !== 'note';
const saveCfg = () => { try { localStorage.setItem('remember.cfg', JSON.stringify(cfg)); } catch {} persist(); };
// Einmalig: alte Notizseiten der Listen werden zu Notizen im gleichen Ordner.
if (!cfg.mig2) {
  for (const l of lists) if (l.page?.trim()) { items.push({ id: crypto.randomUUID(), title: `${l.name} – Notizseite`, type: 'note', lid: l.id, notes: l.page, done: false, created: Date.now(), remind: null }); l.page = ''; }
  cfg.mig2 = true; saveCfg();
}

const today = () => iso(new Date());
const fmtDay = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => fromIso(s).toLocaleDateString('de-DE', o);

/* ---------- Anlegen ---------- */
function add(r, raw, extra = {}, quiet = false) {
  const it = { ...extra, id: crypto.randomUUID(), title: r.title || raw, type: r.type, date: r.date, time: r.time, rep: r.rep, area: r.area, prio: r.prio, shared: r.shared, done: false, notes: '', created: Date.now(), remind: r.remind ?? (/^\s*erinner/i.test(raw) && r.date ? 0 : null) };
  items.push(it); save(); render();
  if (quiet) return;
  const where = it.lid ? ` in ${lname(it.lid)}` : r.missing ? ` ohne Ordner („${r.missing}“ gibt es nicht)` : '';
  toast((r.viaClaude ? 'Claude: ' : '') + `„${it.title}“ ${it.date ? 'am ' + fmtDay(it.date, { weekday: 'short', day: 'numeric', month: 'short' }) : 'gespeichert'}${where}`, () => { items = items.filter(x => x.id !== it.id); save(); render(); });
}

async function submit(text) {
  text = text.trim(); if (!text) return;
  // Zuerst „Art, Ordner, Text“ (Notiz / To-do / Termin / Erinnerung …), sonst wie bisher raten.
  const c = command(text, lists);
  if (c?.type === 'alarm') { if (!c.time) return toast('Für den Wecker fehlt die Uhrzeit, z. B. „Wecker 6:30“'); addAlarm(c); $('q').value = ''; preview(); return; }
  if (c) { add(c, text, { lid: c.lid }); $('q').value = ''; preview(); return; }
  let r = parse(text);
  if (!r.sure && cfg.key) {
    $('prev').innerHTML = '<span>Claude denkt nach …</span>';
    try { r = await (await import('./claude.js')).askClaude(text, cfg.key, today()); }
    catch (e) { toast('Claude nicht erreichbar, Regel-Parser genutzt'); console.warn(e); }
  }
  add(r, text);
  $('q').value = ''; preview();
}

function preview() {
  const q = $('q'); q.style.height = 'auto'; q.style.height = q.scrollHeight + 2 + 'px'; // Feld wächst mit dem Text
  const v = q.value.trim();
  if (!v) { $('prev').innerHTML = ''; return; }
  const c = command(v, lists), r = c || parse(v);
  if (c?.type === 'alarm') { $('prev').innerHTML = ['Wecker', c.time || 'Uhrzeit fehlt', alarmDays(c), c.label].filter(Boolean).map(b => `<span>${esc(b)}</span>`).join(''); return; }
  const bits = [{ task: 'To-do', event: 'Termin', note: 'Notiz' }[r.type], c && (c.lid ? '▸ ' + fpath(c.lid) : 'ohne Ordner'), c?.remind === 0 && 'Erinnerung', r.date && fmtDay(r.date, { weekday: 'short', day: 'numeric', month: 'short' }), r.time, r.rep, r.area, r.prio && 'wichtig', !r.sure && (cfg.key ? 'Claude hilft' : 'unsicher')].filter(Boolean);
  $('prev').innerHTML = bits.map(b => `<span>${esc(b)}</span>`).join('');
}

$('addForm').addEventListener('submit', e => { e.preventDefault(); submit($('q').value); });
$('q').addEventListener('input', preview);
$('q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('addForm').requestSubmit(); } });
// Android-Tastaturen schicken oft kein Enter-keydown, sondern nur einen Zeilenumbruch: auch der schickt ab.
let shiftDown = false;
$('q').addEventListener('keydown', e => shiftDown = e.shiftKey);
$('q').addEventListener('beforeinput', e => { if (/^insert(LineBreak|Paragraph)$/.test(e.inputType) && !shiftDown) { e.preventDefault(); $('addForm').requestSubmit(); } });

/* ---------- Sprache ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, recStop = null;
// Schreibt ins Eingabefeld (nicht speichern). Hört zu, bis du wieder tippst oder 2,5 s nach dem letzten Wort Ruhe ist (ohne Sprechen: 10 s).
// Android beendet die Erkennung oft selbst nach kurzer Pause; dann wird still neu gestartet.
function listen() {
  if (NA) { toast('Ich höre zu – danach prüfen und abschicken'); NA.listen(); return; } // Android: Spracheingabe von Google
  if (!SR) { $('q').focus(); toast('Kein Mikro im Browser – nutz das Mikro der Tastatur'); return; }
  if (recStop) { recStop(); return; }
  let done = '', seg = '', live = '', ended = false, quiet;
  const pick = res => { // von mehreren Vorschlägen den nehmen, der einen Ordner trifft
    const alts = [...res].map(x => x.transcript);
    return alts.find(t => command(((done + ' ' + t).trim()), lists)?.lid) || alts[0] || '';
  };
  const text = () => (done + ' ' + live).replace(/\s+/g, ' ').trim();
  const wait = ms => { clearTimeout(quiet); quiet = setTimeout(() => recStop?.(), ms); };
  const finish = () => {
    if (ended) return; ended = true; clearTimeout(quiet); recStop = null;
    document.body.classList.remove('listening');
    const r = rec; rec = null; try { r?.stop(); } catch {}
    $('q').value = text(); preview(); // nur ins Feld schreiben – abschicken machst du selbst
  };
  recStop = finish;
  const start = () => {
    rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 5;
    rec.onresult = e => {
      live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const t = pick(r).trim(); if (!t || done.endsWith(t)) continue;
          // manche Android-Handys schicken denselben Satz wachsend nochmal: dann ersetzen statt anhängen
          if (seg && t.toLowerCase().startsWith(seg.toLowerCase())) done = done.slice(0, done.length - seg.length).trim();
          done = (done + ' ' + t).trim(); seg = t;
        }
        else live += r[0].transcript;
      }
      $('q').value = text(); preview(); wait(2500);
    };
    rec.onerror = e => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      toast(e.error === 'not-allowed' ? 'Mikrofon nicht erlaubt' : 'Nicht verstanden'); finish();
    };
    rec.onend = () => { if (ended) return; if (live) { done = text(); live = ''; } try { start(); } catch { finish(); } };
    rec.start();
  };
  document.body.classList.add('listening'); $('q').value = ''; wait(10000); toast('Ich höre zu – danach prüfen und abschicken');
  try { start(); } catch { finish(); }
}
$('mic').addEventListener('click', listen);

/* ---------- Toast mit Rückgängig ---------- */
let undoFn = null, tmr;
function toast(t, undo) {
  undoFn = undo; $('toastT').textContent = t; $('toastB').hidden = !undo;
  $('toast').classList.add('on'); clearTimeout(tmr); tmr = setTimeout(() => $('toast').classList.remove('on'), 5000);
}
$('toastB').addEventListener('click', () => { undoFn?.(); undoFn = null; $('toast').classList.remove('on'); });

/* ---------- Zeilen ---------- */
function row(it, showDate) {
  const days = it.cd && it.date ? Math.round((fromIso(it.date) - fromIso(today())) / 864e5) : null;
  const sub = [it.lid && it.lid !== hereFolder() && fpath(it.lid), days > 0 && `noch ${days} ${days === 1 ? 'Tag' : 'Tage'}`, showDate && it.date && fmtDay(it.date, { weekday: 'short', day: 'numeric', month: 'short' }), it.loc, it.rep, it.list?.length && `${it.list.filter(x => x.d).length}/${it.list.length}`, it.type === 'note' && 'Notiz', it.notes && it.notes.slice(0, 40)].filter(Boolean).join(' · ');
  return `<div class="row${it.done ? ' done' : ''}" style="--c:${col(it.area)}">
    ${it.type === 'note' ? '<span class="dot"></span>' : `<button class="ck" data-ck="${it.id}" aria-label="Erledigt: ${esc(it.title)}">${it.done ? '✓' : ''}</button>`}
    <div class="tt" data-ed="${it.id}" role="button" tabindex="0">${it.prio ? '<span class="prio">!</span>' : ''}${esc(it.title)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>
    ${it.time ? `<span class="time">${esc(it.time)}${it.endTime ? '–' + esc(it.endTime) : ''}</span>` : ''}</div>`;
}
const list = (arr, showDate, empty = 'Nichts hier.') => arr.length ? arr.map(i => row(i, showDate)).join('') : `<div class="empty">${empty}</div>`;
const sortT = (a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.time || '99').localeCompare(b.time || '99') || b.prio - a.prio;

document.addEventListener('click', e => {
  const ck = e.target.closest('[data-ck]'), ed = e.target.closest('[data-ed]');
  if (ck) toggle(ck.dataset.ck); else if (ed) openEdit(ed.dataset.ed);
});
document.addEventListener('keydown', e => { const ed = e.target.closest?.('[data-ed]'); if (ed && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openEdit(ed.dataset.ed); } });

function toggle(id) {
  const it = items.find(x => x.id === id); if (!it) return;
  const before = { ...it };
  if (!it.done && it.rep && it.date) { it.date = nextDate(it.date, it.rep); toast(`Nächstes Mal: ${fmtDay(it.date)}`, () => { Object.assign(it, before); save(); render(); }); }
  else { it.done = !it.done; it.doneAt = Date.now(); if (it.done) toast('Erledigt', () => { Object.assign(it, before); save(); render(); }); }
  save(); render();
}

/* ---------- Ansichten ---------- */
let sceneDay = '';
function header() {
  const now = new Date(), h = now.getHours();
  $('hDate').textContent = now.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  $('hDate').textContent = '// ' + $('hDate').textContent;
  const open = dueCount();
  if (view === 'netz') {
    $('hTitle').innerHTML = esc(h < 11 ? 'Guten Morgen' : h < 18 ? 'Servus' : 'Guten Abend') + '<span class="cur" aria-hidden="true"></span>';
    $('hSub').textContent = open ? `${open} offen für heute` : 'heute ist alles erledigt';
  } else {
    $('hTitle').textContent = TITLES[view] || 'Remember';
    $('hSub').textContent = '~/' + ({ heute: 'to-dos', listen: 'notizen', mehr: 'einstellungen' }[view] || view);
  }
  if (sceneDay !== today()) { sceneDay = today(); const [src, name, by, url] = PHOTOS.find(p => p[0].includes('seceda')); $('scene').src = src; $('hPlace').href = url; $('hPlace').innerHTML = `${esc(name)}<br><small>Foto: ${esc(by)}</small>`; }
}

const TITLES = { heute: 'To-dos', kalender: 'Kalender', listen: 'Notizen', alle: 'Alles', mehr: 'Einstellungen', erinnerungen: 'Erinnerungen', wecker: 'Wecker' };
const dueCount = () => items.filter(i => !i.done && i.type !== 'note' && i.date && i.date <= today()).length;

/* ---------- Netz: Startseite mit Kugeln ---------- */
const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  kalender: SVG('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
  heute: SVG('<circle cx="12" cy="12" r="8.5"/><path d="M8.3 12.2l2.4 2.4 5-5"/>'),
  listen: SVG('<path d="M6 3.5h9l4 4v13H6z"/><path d="M15 3.5v4h4M9 12h7M9 16h5"/>'),
  erinnerungen: SVG('<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>'),
  wecker: SVG('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2M4 5.5l3-2.5M20 5.5l-3-2.5"/>'),
  finanzen: SVG('<path d="M4 20h16M6.5 16.5v-4M11 16.5V8M15.5 16.5v-6M20 16.5V4.5"/>'),
  alle: SVG('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  liste: SVG('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'),
  plus: SVG('<path d="M12 5v14M5 12h14"/>')
};
const CORE = [['kalender', 'kalender'], ['heute', 'to-dos'], ['listen', 'notizen'], ['erinnerungen', 'erinnerungen'], ['wecker', 'wecker'], ['finanzen', 'finanzen']];
const MAXPINS = 3; // zusätzliche Punkte im Netz
cfg.pins ||= [];
const remSoon = () => { const now = Date.now(), end = new Date(); end.setHours(23, 59, 59); return items.filter(i => { const at = remindAt(i); return !i.done && at && at > now && at <= end; }).length; };
function nodeCount(v) {
  const t = today();
  if (v === 'kalender') return items.filter(i => !i.done && i.type === 'event' && i.date === t).length;
  if (v === 'heute') return dueCount() + items.filter(i => !i.done && !i.date && !i.lid && i.type !== 'note').length;
  if (v === 'listen') return items.filter(i => i.type === 'note').length;
  if (v === 'erinnerungen') return remSoon();
  if (v === 'wecker') return alarms.filter(x => x.on).length;
  if (v === 'alle') return 0;
  if (/^(note|task):/.test(v)) { const [k, id] = v.split(':'); return openIn(id, k); }
  return 0;
}
function vNetz() {
  const net = $('net'), w = net.clientWidth, h = net.clientHeight;
  if (!w || !h) return;
  // Alle Punkte gleichmäßig auf einer Ellipse, die die freie Fläche ausnutzt; das + kommt zuletzt.
  const cx = w / 2, cy = h / 2, rx = w / 2 - 52, ry = Math.min(h / 2 - 74, rx * 1.7);
  cfg.pins = cfg.pins.map(p => p.replace(/^list:/, 'task:'));
  const pins = cfg.pins.filter(p => p === 'alle' || lists.some(l => p.endsWith(':' + l.id))).slice(0, MAXPINS);
  const raw = [
    ...CORE.map(([v, label]) => ({ v, label, s: 74 })),
    ...pins.map(p => ({ v: p, label: p === 'alle' ? 'alles' : lname(p.split(':')[1]).toLowerCase(), s: 60, ico: p === 'alle' ? IC.alle : p.startsWith('note:') ? IC.listen : IC.heute })),
    { v: 'pin', label: '', s: 48, add: true }
  ];
  const N = raw.length, start = -90 - 180 / N;
  const nodes = raw.map((o, k) => { const a = (start + k * 360 / N) * Math.PI / 180; return { ...o, at: [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry], d: o.s < 70 ? 1.8 : 1.4, dl: -k * 1.3 }; });
  const n = dueCount();
  const cs = Math.round(Math.min(150, w * .38));
  // Linien nur zwischen den Kreisrändern, damit sie nicht durchs Glas scheinen.
  const wire = (o, cls = '') => { const [x, y] = o.at, L = Math.hypot(x - cx, y - cy), a = cs / 2 / L, b = 1 - o.s / 2 / L;
    return `<line x1="${cx + (x - cx) * a}" y1="${cy + (y - cy) * a}" x2="${cx + (x - cx) * b}" y2="${cy + (y - cy) * b}"${cls ? ` class="${cls}"` : ''}/>`; };
  net.innerHTML = `<svg class="wires" aria-hidden="true">${nodes.map(o => o.add ? wire(o, 'dash') : wire(o) + wire(o, 'flow')).join('')}</svg>` +
    nodes.map((o, k) => {
      const c = o.add ? 0 : nodeCount(o.v);
      const lbl = o.add ? 'Weiteren Bereich ins Netz hängen' : `${o.label}${c ? ', ' + c : ''}`;
      return `<button class="orb${o.add ? ' add' : ''}${o.at[1] < cy - 20 ? ' up' : ''}" data-go="${esc(o.v)}" aria-label="${esc(lbl)}" style="--x:${o.at[0]}px;--y:${o.at[1]}px;--s:${o.s}px;--i:${k + 1};--dl:${o.dl || 0}s">
        <span class="ball">${o.add ? IC.plus : o.ico || IC[o.v]}${c ? `<i>${c > 99 ? '99+' : c}</i>` : ''}</span>${o.label ? `<b>${esc(o.label)}</b>` : ''}</button>`;
    }).join('') +
    `<button class="orb core" id="core" aria-label="${n} offen für heute. Antippen zum Sprechen" style="--x:${cx}px;--y:${cy}px;--s:${cs}px;--d:.6">
      <span class="ball"><span><strong>${n}</strong><em>heute</em><small>tippen · sprechen</small></span></span></button>`;
}
$('net').addEventListener('click', e => {
  if (e.target.closest('#core')) return listen();
  const b = e.target.closest('[data-go]'); if (!b) return;
  const v = b.dataset.go;
  if (v === 'pin') return openPins();
  if (v === 'finanzen') { // eigene App auf demselben Server, mit eigenem Passwort; keine Finanzdaten in Remember
    let host; try { host = new URL(cfg.server).hostname; } catch { toast('Zuerst hier „Handy und PC verbinden“ ausfüllen'); return go('mehr'); }
    const url = `http://${host}:3030/`;
    if (NA) location.href = url; else open(url, '_blank', 'noopener');
    return;
  }
  if (/^(note|task):/.test(v)) { const [k, id] = v.split(':'); fold[k] = id; return go(k === 'note' ? 'listen' : 'heute'); }
  if (v === 'listen') fold.note = null;
  if (v === 'heute') fold.task = null;
  go(v);
});
addEventListener('resize', () => { if (view === 'netz') vNetz(); });

function openPins() {
  const opts = [['alle', 'Alles & Suche'], ...tree().flatMap(({ f }) => [['note:' + f.id, 'Notizen: ' + fpath(f.id)], ['task:' + f.id, 'To-dos: ' + fpath(f.id)]])];
  $('pinList').innerHTML = opts.map(([id, name]) => `<label class="chk" style="padding:4px 20px"><input type="checkbox" value="${esc(id)}"${cfg.pins.includes(id) ? ' checked' : ''}><span>${esc(name)}</span></label>`).join('') +
    `<p style="padding:0 20px;color:var(--mut);font-size:14px">Bis zu ${MAXPINS} Punkte. Neue Ordner legst du unter Notizen oder To-dos an.</p>`;
  $('pinDlg').showModal();
}
$('pinList').addEventListener('change', e => {
  const on = [...$('pinList').querySelectorAll('input:checked')];
  if (on.length > MAXPINS) { e.target.checked = false; toast(`Höchstens ${MAXPINS} zusätzliche Punkte`); return; }
  cfg.pins = on.map(x => x.value); saveCfg(); vNetz();
});
$('pinOk').addEventListener('click', () => $('pinDlg').close());

/* ---------- Wecker: eigener Bereich, läutet in der Android-App ---------- */
const saveAlarms = () => { persist(); NA?.alarms?.(JSON.stringify(alarms)); };
const WDS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
function alarmDays(x) {
  const d = [...(x.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (!d.length) return x.date ? 'einmal · ' + fmtDay(x.date, { weekday: 'short', day: 'numeric', month: 'short' }) : 'einmal';
  if (d.length === 7) return 'täglich';
  if (d.join() === '1,2,3,4,5') return 'Mo–Fr';
  if (d.join() === '6,0') return 'Sa, So';
  return d.map(i => WDS[i]).join(', ');
}
// Nächstes Läuten in ms oder null
function nextRing(x) {
  if (!x.on || !x.time) return null;
  const [h, m] = x.time.split(':').map(Number), now = new Date();
  for (let k = 0; k < 8; k++) {
    const d = new Date(now); d.setDate(d.getDate() + k); d.setHours(h, m, 0, 0);
    if (d <= now) continue;
    if (x.days?.length ? x.days.includes(d.getDay()) : !x.date || iso(d) >= x.date) return d.getTime();
  }
  return null;
}
const inTxt = ms => { const min = Math.round((ms - Date.now()) / 60000), h = Math.floor(min / 60); return h >= 24 ? `in ${Math.floor(h / 24)} T. ${h % 24} Std.` : h ? `in ${h} Std. ${min % 60} Min.` : `in ${min} Min.`; };
function addAlarm(c) {
  const x = { id: crypto.randomUUID(), time: c.time, days: c.days || [], date: c.days?.length ? null : c.date, label: c.label || '', on: true };
  alarms.push(x); saveAlarms(); render();
  const at = nextRing(x);
  toast(`⏰ Wecker ${x.time} · ${alarmDays(x)}${at ? ' – läutet ' + inTxt(at) : ''}${NA ? '' : ' (läutet nur in der Android-App)'}`, () => { alarms = alarms.filter(y => y.id !== x.id); saveAlarms(); render(); });
}
// Einmal-Wecker, die schon geläutet haben, schaltet die Android-App ab
function syncFired() {
  let ids = []; try { ids = JSON.parse(NA?.firedOnce?.() || '[]'); } catch {}
  if (ids.length) { alarms.forEach(x => { if (ids.includes(x.id) && !x.days?.length) x.on = false; }); saveAlarms(); render(); }
}
let wDays = [];
function vWecker() {
  const list = [...alarms].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  const perm = NA?.canRing && !NA.canRing();
  $('v-wecker').innerHTML =
    (NA ? (perm ? `<div class="empty">Damit der Wecker auch bei gesperrtem Handy groß erscheint, einmal erlauben: <button type="button" class="btn" data-wperm>Erlauben</button></div>` : '') :
      `<div class="empty">Läuten kann der Wecker nur in der Android-App. Hier kannst du ihn trotzdem stellen.</div>`) +
    (list.length ? list.map(x => { const at = nextRing(x); return `<div class="alarm${x.on ? '' : ' off'}">
      <button type="button" class="at" data-wtime="${esc(x.id)}" aria-label="Uhrzeit ändern">${esc(x.time)}</button>
      <div class="ai"><b>${esc(x.label || 'Wecker')}</b><span>${esc(alarmDays(x))}${at ? ' · ' + inTxt(at) : ''}</span></div>
      <input type="checkbox" class="sw" data-won="${esc(x.id)}" ${x.on ? 'checked' : ''} aria-label="Wecker an oder aus">
      <button type="button" class="ax" data-wdel="${esc(x.id)}" aria-label="Wecker löschen">✕</button></div>`; }).join('') : '<div class="empty">Noch kein Wecker. Sag z. B. „Wecker werktags 6:30“.</div>') +
    `<h2>Neuer Wecker</h2><form class="wnew" data-wnew><input type="time" name="t" required value="06:30" aria-label="Uhrzeit"><input name="l" placeholder="Name (optional)" aria-label="Name">
      <div class="wd">${[1, 2, 3, 4, 5, 6, 0].map(i => `<button type="button" data-wd="${i}" class="${wDays.includes(i) ? 'on' : ''}">${WDS[i]}</button>`).join('')}</div>
      <div class="hint">Kein Tag gewählt = läutet einmal.</div><button class="btn pri">Wecker stellen</button></form>`;
}
$('v-wecker').addEventListener('click', e => {
  const b = e.target.closest('[data-wd],[data-wdel],[data-wtime],[data-wperm]'); if (!b) return;
  if (b.dataset.wd) { const i = +b.dataset.wd; wDays = wDays.includes(i) ? wDays.filter(x => x !== i) : [...wDays, i]; b.classList.toggle('on'); return; }
  if (b.dataset.wperm != null) return NA?.ringSettings?.();
  const x = alarms.find(y => y.id === (b.dataset.wdel || b.dataset.wtime)); if (!x) return;
  if (b.dataset.wdel) { alarms = alarms.filter(y => y !== x); saveAlarms(); render(); toast('Wecker gelöscht', () => { alarms.push(x); saveAlarms(); render(); }); return; }
  const t = prompt('Neue Uhrzeit (HH:MM)', x.time); if (!t || !/^\d{1,2}[:.]\d{2}$/.test(t.trim())) return;
  const [h, m] = t.trim().split(/[:.]/); x.time = h.padStart(2, '0') + ':' + m; x.on = true;
  if (!x.days?.length) x.date = iso(new Date(nextRing({ ...x, date: null }) || Date.now()));
  saveAlarms(); render();
});
$('v-wecker').addEventListener('change', e => {
  const x = alarms.find(y => y.id === e.target.dataset.won); if (!x) return;
  x.on = e.target.checked;
  if (x.on && !x.days?.length) x.date = iso(new Date(nextRing({ ...x, date: null }) || Date.now())); // Einmal-Wecker neu: nächstes Mal
  saveAlarms(); render();
  const at = nextRing(x); if (at) toast(`⏰ läutet ${inTxt(at)}`);
});
$('v-wecker').addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, t = f.t.value; if (!t) return;
  const x = { time: t, days: wDays, label: f.l.value.trim() };
  x.date = wDays.length ? null : iso(new Date(nextRing({ ...x, on: true, date: null }) || Date.now()));
  wDays = []; addAlarm(x);
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncFired(); });

function vErinnerungen() {
  const now = Date.now(), all = items.map(it => ({ it, at: remindAt(it) })).filter(x => x.at && !x.it.done).sort((a, b) => a.at - b.at);
  const when = at => new Date(at).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const block = arr => arr.length ? arr.map(({ it, at }) => `<div style="font:400 11px var(--mono);color:var(--a2);margin:0 0 4px 4px">→ ${esc(when(at))}</div>${row(it, true)}`).join('') : '';
  const next = all.filter(x => x.at > now), past = all.filter(x => x.at <= now && x.at > now - 864e5);
  $('v-erinnerungen').innerHTML = `<h2>Kommend</h2>${block(next) || '<div class="empty">Keine Erinnerungen geplant. Sag z. B. „Erinnere mich morgen um 8 an Material“.</div>'}` +
    (past.length ? `<h2>Letzte 24 Stunden</h2>${block(past)}` : '');
}

function vHeute() {
  const t = today(), act = items.filter(i => i.type !== 'note');
  const late = act.filter(i => !i.done && i.date && i.date < t).sort(sortT);
  const now = act.filter(i => i.date === t && (!i.done || i.doneAt > Date.now() - 864e5)).sort(sortT);
  const inbox = items.filter(i => !i.done && !i.date && !i.lid && i.type !== 'note').sort((a, b) => b.prio - a.prio || b.created - a.created);
  const week = act.filter(i => !i.done && i.date > t && i.date <= iso(new Date(Date.now() + 7 * 864e5))).sort(sortT);
  if (fold.task && !lists.some(l => l.id === fold.task)) fold.task = null;
  if (fold.task) { $('v-heute').innerHTML = folderBody('task'); return; }
  $('v-heute').innerHTML =
    (late.length ? `<h2>Überfällig</h2>${list(late, true)}` : '') +
    `<h2>Heute</h2>${list(now, false, 'Frei. Sag einfach, was ansteht.')}` +
    `<h2>Ordner</h2>${fRows(null, 'task') || '<div class="empty">Noch keine Ordner.</div>'}${fNew('task', 'Neuer Ordner, z. B. Pfadfinder')}` +
    `<h2>Ohne Datum</h2>${list(inbox, false, 'Keine offenen To-dos ohne Datum und Ordner.')}` +
    `<h2>Nächste 7 Tage</h2>${list(week, true, 'Noch nichts geplant.')}`;
}

let month = new Date(); month.setDate(1);
let sel = today();
// Findet eine Serie an Tag s statt? (ab ihrem nächsten Datum, nur offene)
function occurs(it, s) {
  if (!it.date || it.done || s < it.date) return false;
  if (s === it.date) return true;
  const a = fromIso(it.date), b = fromIso(s);
  return it.rep === 'täglich' || (it.rep === 'wöchentlich' && a.getDay() === b.getDay()) ||
    (it.rep === 'monatlich' && a.getDate() === b.getDate()) || (it.rep === 'jährlich' && s.slice(5) === it.date.slice(5));
}
function vKalender() {
  $('mName').textContent = month.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const first = new Date(month), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const open = items.filter(i => i.date && !i.done);
  let h = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => `<b>${d}</b>`).join('');
  for (let k = 0; k < 42; k++) {
    const d = new Date(start); d.setDate(start.getDate() + k); const s = iso(d);
    const dots = open.filter(i => occurs(i, s)).slice(0, 4).map(i => `<span style="--c:${col(i.area)}"></span>`).join('');
    h += `<button data-day="${s}" class="${d.getMonth() !== month.getMonth() ? 'out ' : ''}${s === today() ? 'today ' : ''}${s === sel ? 'sel' : ''}" aria-label="${fmtDay(s)}">${d.getDate()}<i>${dots}</i></button>`;
  }
  $('cal').innerHTML = h;
  $('selName').textContent = fmtDay(sel);
  $('selList').innerHTML = list(items.filter(i => i.date === sel || occurs(i, sel)).sort(sortT), false, 'Nichts eingetragen.');
}
$('cal').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { sel = b.dataset.day; vKalender(); } });
$('prevM').addEventListener('click', () => { month.setMonth(month.getMonth() - 1); vKalender(); });
$('nextM').addEventListener('click', () => { month.setMonth(month.getMonth() + 1); vKalender(); });

let filter = 'Offen';
function vAlle() {
  const L = cfg.labels.map(l => l[0]);
  $('filters').innerHTML = ['Offen', ...L, 'Notizen', 'Erledigt'].map(f => `<button data-f="${esc(f)}" class="${f === filter ? 'on' : ''}">${L.includes(f) ? `<span class="dot" style="--c:${col(f)}"></span>` : ''}${esc(f)}</button>`).join('');
  const s = $('search').value.toLowerCase();
  const arr = items.filter(i =>
    (filter === 'Erledigt' ? i.done : filter === 'Notizen' ? i.type === 'note' : !i.done && (filter === 'Offen' || i.area === filter)) &&
    (!s || (i.title + ' ' + i.notes).toLowerCase().includes(s))).sort(sortT);
  $('allList').innerHTML = list(arr, true);
}
$('filters').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { filter = b.dataset.f; vAlle(); } });
$('search').addEventListener('input', vAlle);

let view = 'netz';
function show(v) {
  view = v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  document.body.classList.toggle('sub', v !== 'netz');
  if (v === 'netz') { $('net').classList.add('enter'); setTimeout(() => $('net').classList.remove('enter'), 1600); }
  scrollTo(0, 0); render();
}
// Vom Netz aus einen Schritt in den Verlauf, damit die Zurück-Taste von Android wieder ins Netz führt.
function go(v) { if (v === view) return; if (view === 'netz') history.pushState({ v }, ''); else history.replaceState({ v }, ''); show(v); }
addEventListener('popstate', e => show(e.state?.v || 'netz'));
$('back').addEventListener('click', () => history.state?.v ? history.back() : show('netz'));
document.querySelector('.top').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) go(b.dataset.v); });
/* ---------- Ordner: gleicher Baum für Notizen (v-listen) und To-dos (v-heute) ---------- */
const fold = { note: null, task: null };
const hereFolder = () => view === 'listen' ? fold.note : view === 'heute' ? fold.task : undefined;
const FIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3.5 7.5a2 2 0 012-2h4l2 2h7a2 2 0 012 2v8a2 2 0 01-2 2h-13a2 2 0 01-2-2z"/></svg>';
const openIn = (id, k) => items.filter(i => under(id).includes(i.lid) && ofKind(i, k) && !(k === 'task' && i.done)).length;
const fRows = (pid, k) => kids(pid).map(f => `<button class="lst" data-fo="${k}:${esc(f.id)}">${FIC}<span>${esc(f.name)}</span><em>${openIn(f.id, k) || ''}</em><b class="go">›</b></button>`).join('');
const fNew = (k, ph) => `<form class="addl" data-fnew="${k}"><input placeholder="${ph}" aria-label="${ph}" autocomplete="off"><button aria-label="Ordner anlegen">+</button></form>`;
function folderBody(k) {
  const f = lists.find(l => l.id === fold[k]);
  if (!f) return '';
  const p = pathOf(f.id), arr = items.filter(i => i.lid === f.id && ofKind(i, k));
  const what = k === 'note' ? 'Notiz' : 'To-do';
  const body = k === 'note' ? list(arr.sort((a, b) => b.created - a.created), false, 'Noch keine Notizen in diesem Ordner.')
    : list(arr.filter(i => !i.done).sort(sortT), true, 'Keine offenen To-dos.') + (arr.some(i => i.done) ? `<details><summary>Erledigt (${arr.filter(i => i.done).length})</summary>${list(arr.filter(i => i.done), true)}</details>` : '');
  return `<div class="calhead"><button data-fup="${k}" aria-label="Eine Ebene zurück">‹</button><div class="crumb"><small>${esc(p.slice(0, -1).map(x => x.name).join(' / ') || (k === 'note' ? 'notizen' : 'to-dos'))}</small><h1>${esc(f.name)}</h1></div><button data-fren="${esc(f.id)}" aria-label="Ordner umbenennen">✎</button><button data-fdel="${esc(f.id)}" aria-label="Ordner löschen">✕</button></div>
    <form class="addl" data-fadd="${k}"><input placeholder="${what} hinzufügen" aria-label="${what} hinzufügen" autocomplete="off"><button aria-label="Hinzufügen">+</button></form>
    ${body}
    ${kids(f.id).length ? `<h2>Unterordner</h2>${fRows(f.id, k)}` : ''}
    ${kids(f.id).length ? '' : '<h2>Unterordner</h2>'}${fNew(k, 'Neuer Unterordner, z. B. AK Sommerlager')}`;
}
function vListen() {
  if (fold.note && !lists.some(l => l.id === fold.note)) fold.note = null;
  $('v-listen').innerHTML = fold.note ? folderBody('note') :
    `<h2>Ordner</h2>${fRows(null, 'note') || '<div class="empty">Noch keine Ordner.</div>'}${fNew('note', 'Neuer Ordner, z. B. Pfadfinder')}` +
    `<h2>Ohne Ordner</h2>${list(items.filter(i => i.type === 'note' && !i.lid).sort((a, b) => b.created - a.created), false, 'Sag z. B. „Notiz, Pfadfinder, Elternabend planen“.')}`;
}
function onFolder(e) {
  const t = e.target, o = t.closest('[data-fo]'), up = t.closest('[data-fup]'), ren = t.closest('[data-fren]'), del = t.closest('[data-fdel]');
  if (o) { const [k, id] = o.dataset.fo.split(':'); fold[k] = id; render(); scrollTo(0, 0); }
  else if (up) { const k = up.dataset.fup; fold[k] = lists.find(l => l.id === fold[k])?.parent || null; render(); }
  else if (ren) { const f = lists.find(l => l.id === ren.dataset.fren), n = prompt('Neuer Name (gilt für Notizen und To-dos)', f.name)?.trim(); if (n) { f.name = n; saveLists(); render(); } }
  else if (del) {
    // Löschen: Inhalt und Unterordner rutschen eine Ebene hoch, in beiden Bereichen; rückgängig möglich.
    const f = lists.find(l => l.id === del.dataset.fdel), up2 = f.parent || null, movedF = kids(f.id), movedI = items.filter(i => i.lid === f.id), i0 = lists.indexOf(f);
    movedF.forEach(x => x.parent = up2); movedI.forEach(x => x.lid = up2); lists.splice(i0, 1);
    fold.note = fold.note === f.id ? up2 : fold.note; fold.task = fold.task === f.id ? up2 : fold.task;
    saveLists(); save(); render();
    toast(`Ordner „${f.name}“ gelöscht, Inhalt eine Ebene höher`, () => { lists.splice(i0, 0, f); movedF.forEach(x => x.parent = f.id); movedI.forEach(x => x.lid = f.id); saveLists(); save(); render(); });
  }
}
function onFolderForm(e) {
  const fm = e.target.closest('form[data-fnew],form[data-fadd]'); if (!fm) return;
  e.preventDefault();
  const v = fm.querySelector('input').value.trim(); if (!v) return;
  if (fm.dataset.fnew) {
    const k = fm.dataset.fnew, parent = fold[k] || null;
    if (kids(parent).some(f => f.name.toLowerCase() === v.toLowerCase())) return toast(`„${v}“ gibt es hier schon`);
    lists.push({ id: crypto.randomUUID(), name: v, parent, page: '' }); saveLists(); render();
    toast(`Ordner „${v}“ angelegt – bei Notizen und To-dos`);
  } else {
    const k = fm.dataset.fadd, r = parse(v);
    add(k === 'note' ? { ...r, type: 'note', title: v[0].toUpperCase() + v.slice(1), date: null, time: null } : { ...r, type: r.time ? 'event' : 'task' }, v, { lid: fold[k] }, true);
    document.querySelector(`form[data-fadd="${k}"] input`)?.focus();
  }
}
for (const id of ['v-listen', 'v-heute']) { $(id).addEventListener('click', onFolder); $(id).addEventListener('submit', onFolderForm); }

function render() { header(); ({ netz: vNetz, heute: vHeute, kalender: vKalender, listen: vListen, alle: vAlle, erinnerungen: vErinnerungen, wecker: vWecker })[view]?.(); }
setInterval(header, 60000);

/* ---------- Erinnerungen ---------- */
// shortcut: feuert nur, solange die App offen ist oder im Hintergrund läuft; für geschlossene App Web-Push über einen Server nachrüsten.
async function notify(it) {
  const body = [it.date && fmtDay(it.date, { weekday: 'short', day: 'numeric', month: 'short' }), it.time && it.time + ' Uhr', it.loc].filter(Boolean).join(' · ');
  try {
    if (Notification.permission !== 'granted') throw 0;
    const r = await navigator.serviceWorker?.getRegistration();
    if (r) await r.showNotification(it.title, { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: it.id });
    else new Notification(it.title, { body, icon: 'icon-192.png' });
  } catch { toast(`⏰ ${it.title}${body ? ' – ' + body : ''}`); }
}
function checkReminders() {
  const now = Date.now();
  for (const it of items) {
    const at = remindAt(it);
    // Verpasste Erinnerungen bis 24 h nachholen, jede nur einmal; geänderte Zeit ergibt neues at und erinnert erneut.
    if (at && at <= now && at > now - 864e5 && it.notified !== at) { it.notified = at; save(); notify(it); }
  }
}
setInterval(checkReminders, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkReminders(); });
const notifState = () => $('notifState').textContent = NA ? 'Erinnerungen kommen von der Android-App.' : !('Notification' in window) ? 'Dieser Browser kann keine Benachrichtigungen.' : Notification.permission === 'granted' ? 'Benachrichtigungen sind an.' : Notification.permission === 'denied' ? 'Blockiert – in den Browser-Einstellungen für diese Seite erlauben.' : 'Noch nicht erlaubt.';
$('notifBtn').addEventListener('click', async () => {
  try { await Notification.requestPermission(); } catch {}
  notifState();
  if (window.Notification?.permission === 'granted') notify({ id: 'test', title: 'Remember erinnert dich', date: null, time: null });
});
notifState();

// Push über Server01: Erinnerungen dort hinterlegen, damit sie auch bei geschlossener App kommen.
const bodyOf = it => [it.date && fmtDay(it.date, { weekday: 'short', day: 'numeric', month: 'short' }), it.time && it.time + ' Uhr', it.loc].filter(Boolean).join(' · ');
const b64 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
var syncT, syncing = false; // var: persist() läuft beim Start schon vor dieser Zeile
function queueSync() { clearTimeout(syncT); syncT = setTimeout(() => { dataSync(); pushSync().catch(e => console.warn('sync', e)); }, 1500); }
// Nicht umbauen, während ein Fenster offen ist oder gerade getippt wird (das Eingabefeld unten stört nicht).
const editing = () => !!document.querySelector('dialog[open]') || !!document.activeElement?.matches('input:not([type=checkbox]):not(#q), textarea:not(#q), select');
// Gleiche Einträge auf allen Geräten: eigene Änderungen hin, fremde zurück.
async function dataSync() {
  if (syncing || !cfg.server || !cfg.token) return;
  syncing = true;
  const base = cfg.server.replace(/\/+$/, ''), say = t => $('dataState').textContent = t;
  try {
    if (st?.srv !== base) st = fresh(base);
    const r = await syncOnce(st, () => ({ items, lists, alarms, labels: cfg.labels }), async body => {
      const a = await fetch(base + '/data', { method: 'POST', headers: { 'content-type': 'application/json', 'x-token': cfg.token }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
      const j = await a.json().catch(() => ({}));
      if (!a.ok) throw new Error(j.error || 'Fehler ' + a.status);
      return j;
    }, editing);
    if (r) {
      const moved = r.st.rev !== st.rev || r.st.id !== st.id; st = r.st;
      if (r.changed) { save(); NA?.alarms?.(JSON.stringify(alarms)); render(); } else if (moved) persist();
      say(`Abgeglichen um ${new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}: ${items.length} Einträge auf allen verbundenen Geräten.`);
    }
  } catch (e) { say(`Kein Abgleich (${e.message || e}). Änderungen bleiben hier und gehen beim nächsten Mal mit.`); }
  finally { syncing = false; }
}
setInterval(() => { if (!document.hidden) dataSync(); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) dataSync(); });
addEventListener('online', dataSync);
async function pushSync(loud) {
  const say = t => { if (loud) $('pushState').textContent = t; };
  if (!cfg.server || !cfg.token) return say('Adresse und Schlüssel eintragen.');
  if (window.Notification?.permission !== 'granted') return say('Erst oben Benachrichtigungen erlauben.');
  const reg = await navigator.serviceWorker?.getRegistration();
  if (!reg?.pushManager) return say('Push geht nur in der installierten App.');
  const base = cfg.server.replace(/\/+$/, '');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) { const { key } = await (await fetch(base + '/vapid')).json(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) }); }
  const now = Date.now();
  const rem = items.map(it => ({ it, at: remindAt(it) })).filter(x => x.at && x.at > now - 864e5).map(({ it, at }) => ({ id: it.id, at, title: it.title, body: bodyOf(it) }));
  const r = await fetch(base + '/sync', { method: 'POST', headers: { 'content-type': 'application/json', 'x-token': cfg.token }, body: JSON.stringify({ sub, rem }) });
  const j = await r.json().catch(() => ({}));
  $('pushState').textContent = r.ok ? `Verbunden, ${j.count} Erinnerung${j.count === 1 ? '' : 'en'} auf Server01.` : 'Fehler: ' + (j.error || r.status);
}
$('srv').value = cfg.server || '';
$('pushBtn').addEventListener('click', () => {
  cfg.server = $('srv').value.trim(); cfg.token = $('srvKey').value.trim() || cfg.token; $('srvKey').value = ''; saveCfg();
  $('pushState').textContent = $('dataState').textContent = 'Verbinde …';
  dataSync(); nexiUi();
  pushSync(true).catch(e => { $('pushState').textContent = 'Server nicht erreichbar: ' + (e.message || e); });
});

// Nexi-Meldungen (nur Android-App ab 1.4)
function nexiUi() {
  if (!NA?.nexiState) { // Browser oder alte App: sagen, was fehlt
    $('nexiBtn').hidden = $('nexiInfo').hidden = true; $('nexiGet').hidden = !cfg.server; $('nexiGet').href = (cfg.server || '').replace(/\/+$/, '') + '/remember.apk';
    $('nexiState').textContent = NA ? 'Deine Android-App ist zu alt. ' + (cfg.server ? 'Lade Version 1.4 und installiere sie drüber, deine Einträge bleiben.' : 'Zuerst oben verbinden, dann kannst du hier Version 1.4 laden.') : 'Das geht nur in der Android-App ab Version 1.4, nicht im Browser.';
    return;
  }
  if (cfg.server && cfg.token) NA.server(cfg.server, cfg.token);
  const s = JSON.parse(NA.nexiState());
  $('nexiInfo').hidden = s.on; $('nexiBtn').textContent = s.on ? 'Zugriff ändern' : 'Zugriff erlauben';
  $('nexiState').textContent = !cfg.server || !cfg.token ? 'Zuerst oben Handy und PC verbinden.' : !s.on ? 'Aus. Ist der Schalter grau: „App-Info öffnen“ → ⋮ oben rechts → „Eingeschränkte Einstellungen zulassen“, dann nochmal.' :
    'An.' + (s.last ? ` Zuletzt gesendet ${new Date(s.last).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}.` : ' Noch keine Zahlung gesendet.') + (s.waiting ? ` ${s.waiting} warten${s.error ? ': ' + s.error : ''}.` : '');
}
$('nexiBtn').addEventListener('click', () => NA.nexiSettings());
$('nexiInfo').addEventListener('click', () => NA.appSettings());
document.addEventListener('visibilitychange', () => { if (!document.hidden) nexiUi(); });
nexiUi();

/* ---------- Bearbeiten (TimeTree-Stil, alles von Hand) ---------- */
let cur = null, draft = null;
const XTRA = [['rep', 'Wiederholung'], ['prio', 'Wichtig'], ['cd', 'Countdown'], ['loc', 'Ort'], ['url', 'URL'], ['notes', 'Notiz'], ['list', 'Aufgabenliste']];
const has = (d, k) => k === 'list' ? d.list?.length : k === 'cd' ? d.cd : !!d[k];
let shown = new Set();
function drawEdit() {
  const d = draft;
  document.querySelectorAll('#eType button').forEach(b => b.classList.toggle('on', b.dataset.t === d.type));
  $('eAll').checked = !d.time; $('eNoDate').checked = !d.date;
  $('when').hidden = !d.date;
  $('eTime').hidden = $('eEndT').hidden = !d.time;
  $('eLblDot').style.background = col(d.area); $('eLblName').textContent = d.area;
  document.querySelectorAll('#extra [data-x]').forEach(e => e.hidden = !shown.has(e.dataset.x));
  $('more').innerHTML = XTRA.filter(([k]) => !shown.has(k)).map(([k, t]) => `<button type="button" data-add="${k}">+ ${t}</button>`).join('');
  $('eList').innerHTML = (d.list || []).map((x, i) => `<div class="chk${x.d ? ' d' : ''}"><input type="checkbox" data-li="${i}" ${x.d ? 'checked' : ''} aria-label="${esc(x.t)}"><span>${esc(x.t)}</span><button type="button" data-lx="${i}" aria-label="Entfernen">✕</button></div>`).join('');
}
function openEdit(id, pre) {
  cur = id ? items.find(x => x.id === id) : null;
  if (id && !cur) return;
  draft = cur ? { ...cur, list: (cur.list || []).map(x => ({ ...x })) } : { type: 'event', date: sel || today(), time: null, area: cfg.labels[0][0], list: [], ...pre };
  shown = new Set(XTRA.map(x => x[0]).filter(k => has(draft, k)));
  $('eTitle').value = draft.title || ''; $('eDate').value = draft.date || ''; $('eTime').value = draft.time || '';
  $('eEnd').value = draft.endDate || ''; $('eEndT').value = draft.endTime || ''; $('eRem').value = draft.remind ?? '';
  $('eRep').value = draft.rep || ''; $('ePrio').checked = !!draft.prio; $('eCd').checked = !!draft.cd;
  $('eLoc').value = draft.loc || ''; $('eUrl').value = draft.url || ''; $('eNotes').value = draft.notes || '';
  $('eLid').innerHTML = '<option value="">kein Ordner</option>' + tree().map(({ f, d }) => `<option value="${esc(f.id)}">${'  '.repeat(d)}${d ? '└ ' : ''}${esc(f.name)}</option>`).join(''); $('eLid').value = draft.lid || hereFolder() || '';
  $('eDel').hidden = !cur;
  drawEdit(); $('dlg').showModal(); if (!cur) $('eTitle').focus();
}
$('plus').addEventListener('click', () => openEdit(null));
$('eType').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { draft.type = b.dataset.t; drawEdit(); } });
$('eAll').addEventListener('change', () => { draft.time = $('eAll').checked ? null : ($('eTime').value || '09:00'); if (draft.time && !$('eTime').value) $('eTime').value = draft.time; drawEdit(); });
$('eTime').addEventListener('change', () => { draft.time = $('eTime').value || null; });
$('eNoDate').addEventListener('change', () => { draft.date = $('eNoDate').checked ? null : ($('eDate').value || sel || today()); $('eDate').value = draft.date || ''; drawEdit(); });
$('eDate').addEventListener('change', () => { draft.date = $('eDate').value || null; if ($('eEnd').value && $('eEnd').value < $('eDate').value) $('eEnd').value = $('eDate').value; });
$('more').addEventListener('click', e => { const b = e.target.closest('[data-add]'); if (!b) return; shown.add(b.dataset.add); drawEdit(); document.querySelector(`#extra [data-x="${b.dataset.add}"] input:not(.sw),#extra [data-x="${b.dataset.add}"] textarea,#extra [data-x="${b.dataset.add}"] select`)?.focus(); });
const addLi = () => { const t = $('eListIn').value.trim(); if (t) { draft.list.push({ t, d: false }); $('eListIn').value = ''; drawEdit(); } $('eListIn').focus(); };
$('eListAdd').addEventListener('click', addLi);
$('eListIn').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addLi(); } });
$('eList').addEventListener('click', e => {
  const c = e.target.closest('[data-li]'), x = e.target.closest('[data-lx]');
  if (c) draft.list[c.dataset.li].d = c.checked; if (x) draft.list.splice(x.dataset.lx, 1); if (c || x) drawEdit();
});
$('dlg').addEventListener('close', () => {
  if ($('dlg').returnValue !== 'ok' || !draft) return;
  const title = $('eTitle').value.trim(); if (!title) return;
  const date = $('eNoDate').checked ? null : $('eDate').value || null, allDay = $('eAll').checked;
  Object.assign(draft, {
    title, date, time: !allDay && date ? $('eTime').value || null : null,
    endDate: date && $('eEnd').value > date ? $('eEnd').value : null, endTime: !allDay && date ? $('eEndT').value || null : null,
    remind: $('eRem').value === '' ? null : +$('eRem').value, rep: $('eRep').value || null, prio: $('ePrio').checked, cd: $('eCd').checked,
    lid: $('eLid').value || null, loc: $('eLoc').value.trim(), url: $('eUrl').value.trim(), notes: $('eNotes').value, shared: draft.area === 'Gemeinsam'
  });
  if (cur) Object.assign(cur, draft);
  else { items.push({ id: crypto.randomUUID(), done: false, created: Date.now(), ...draft }); toast(`„${title}“ gespeichert`); }
  save(); render();
});
// Label-Auswahl als Sheet von unten, neues Label wird sofort gewählt
function drawLbl() {
  $('lblList').innerHTML = cfg.labels.map(([n, c], i) => `<button type="button" class="lrow${n === draft.area ? ' on' : ''}" data-l="${i}" style="--c:${esc(c)}"><i></i><span>${esc(n)}</span><b></b></button>`).join('');
}
$('eLbl').addEventListener('click', () => { drawLbl(); $('lbl').showModal(); });
$('lblList').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (b) { draft.area = cfg.labels[b.dataset.l][0]; drawEdit(); $('lbl').close(); } });
$('lblAdd').addEventListener('click', () => {
  const n = $('lblNew').value.trim(); if (!n || cfg.labels.some(l => l[0] === n)) return;
  cfg.labels.push([n, $('lblCol').value]); saveCfg(); draft.area = n; $('lblNew').value = ''; drawEdit(); $('lbl').close();
});
$('lblClose').addEventListener('click', () => $('lbl').close());
$('eDel').addEventListener('click', () => {
  const it = cur, idx = items.indexOf(it);
  items.splice(idx, 1); save(); $('dlg').close(); render();
  toast('Gelöscht', () => { items.splice(idx, 0, it); save(); render(); });
});

// TimeTree hat keine offene Schnittstelle: wir bieten Text + .ics über das Teilen-Menü an.
function ics(it) {
  const d = (it.date || today()).replace(/-/g, ''), t = (it.time || '').replace(':', '');
  const dt = t ? `DTSTART:${d}T${t}00` : `DTSTART;VALUE=DATE:${d}`;
  const rr = { täglich: 'DAILY', wöchentlich: 'WEEKLY', monatlich: 'MONTHLY', jährlich: 'YEARLY' }[it.rep];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Remember//DE', 'BEGIN:VEVENT', `UID:${it.id}@remember`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, dt, rr ? `RRULE:FREQ=${rr}` : '', `SUMMARY:${it.title.replace(/[,;\\]/g, m => '\\' + m)}`, it.endDate && !t ? `DTEND;VALUE=DATE:${iso(new Date(fromIso(it.endDate).getTime() + 864e5)).replace(/-/g, '')}` : it.endTime && t ? `DTEND:${(it.endDate || it.date).replace(/-/g, '')}T${it.endTime.replace(':', '')}00` : '', it.loc ? `LOCATION:${it.loc.replace(/[,;\\]/g, m => '\\' + m)}` : '', it.url ? `URL:${it.url}` : '', ...(it.remind != null ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${it.title.replace(/[,;\\]/g, m => '\\' + m)}`, `TRIGGER:-PT${it.remind}M`, 'END:VALARM'] : []), 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
}
$('eShare').addEventListener('click', async () => {
  const it = cur, text = `${it.title}${it.date ? ' – ' + fmtDay(it.date) : ''}${it.time ? ', ' + it.time + ' Uhr' : ''}`;
  const file = new File([ics(it)], 'termin.ics', { type: 'text/calendar' });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: it.title, text });
    else if (navigator.share) await navigator.share({ title: it.title, text });
    else { await navigator.clipboard.writeText(text); toast('Text kopiert'); }
  } catch (e) { if (e.name !== 'AbortError') toast('Teilen nicht möglich'); }
});

/* ---------- Einstellungen ---------- */
$('keyState').textContent = cfg.key ? 'Schlüssel gespeichert.' : 'Kein Schlüssel – nur Regel-Parser aktiv.';
$('saveKey').addEventListener('click', () => { cfg.key = $('apiKey').value.trim() || cfg.key; $('apiKey').value = ''; saveCfg(); $('keyState').textContent = cfg.key ? 'Schlüssel gespeichert.' : 'Kein Schlüssel.'; });
$('testKey').addEventListener('click', async () => {
  const k = $('apiKey').value.trim() || cfg.key; if (!k) { $('keyState').textContent = 'Erst Schlüssel eintragen.'; return; }
  $('keyState').textContent = 'Teste …';
  try { const r = await (await import('./claude.js')).askClaude('nächsten Dienstag nach der Arbeit Reifen wechseln lassen', k, today()); $('keyState').textContent = `Funktioniert: „${r.title}“, ${r.date || 'ohne Datum'}`; }
  catch (e) { $('keyState').textContent = 'Fehler: ' + (e.message || e); }
});
$('exp').addEventListener('click', () => {
  if (NA) { NA.saveFile(`remember-${today()}.json`, JSON.stringify({ v: 2, items, folders: lists }, null, 1)); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 2, items, folders: lists }, null, 1)], { type: 'application/json' }));
  a.download = `remember-${today()}.json`; a.click();
});
$('impBtn').addEventListener('click', () => $('imp').click());
$('imp').addEventListener('change', async () => {
  try {
    const data = JSON.parse(await $('imp').files[0].text()), arr = Array.isArray(data) ? data : data?.items;
    if (Array.isArray(data?.folders)) { const fids = new Set(lists.map(l => l.id)); lists.push(...data.folders.filter(f => f && typeof f.id === 'string' && typeof f.name === 'string' && !fids.has(f.id))); saveLists(); }
    if (!Array.isArray(arr) || !arr.every(x => x && typeof x.id === 'string' && typeof x.title === 'string')) throw 0;
    const ids = new Set(items.map(i => i.id)); const neu = arr.filter(x => !ids.has(x.id));
    items.push(...neu); save(); render(); toast(`${neu.length} Einträge importiert`);
  } catch { toast('Datei ist keine Remember-Sicherung'); }
  $('imp').value = '';
});
let deferred;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; $('install').hidden = false; });
$('install').addEventListener('click', () => deferred?.prompt());

/* ---------- Start: Shortcuts und Teilen-Ziel ---------- */
/* ---------- Android-App: Sprache, Teilen, „Zum Kalender hinzufügen“ ---------- */
// Vorschläge von Google: den nehmen, der einen Ordner trifft, sonst den ersten.
window.nativeSpeech = json => {
  const alts = JSON.parse(json || '[]'); if (!alts.length) return toast('Nicht verstanden');
  $('q').value = alts.find(t => command(t, lists)?.lid) || alts[0]; preview();
};
const pad = n => String(n).padStart(2, '0');
const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
// Termin aus Kalender-Datei (.ics) in Editor-Felder
function fromIcs(text) {
  const t = text.replace(/\r?\n[ \t]/g, ''), get = k => t.match(new RegExp('^' + k + '(;[^:\\n]*)?:(.*)$', 'mi'));
  const val = k => get(k)?.[2]?.replace(/\\([,;\\n])/gi, (m, c) => c.toLowerCase() === 'n' ? '\n' : c).trim();
  const dt = k => { const m = get(k); if (!m) return null; const v = m[2].trim(), all = /VALUE=DATE(?!-)/i.test(m[1] || '') || /^\d{8}$/.test(v);
    const d = all ? new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8)) : /Z$/.test(v) ? new Date(Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(9, 11), +v.slice(11, 13))) : new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8), +v.slice(9, 11), +v.slice(11, 13));
    return { d, all }; };
  const s = dt('DTSTART'), e = dt('DTEND');
  if (e?.all) e.d.setDate(e.d.getDate() - 1); // ICS-Ende ganztägig ist exklusiv
  return { title: val('SUMMARY') || '', date: s ? iso(s.d) : today(), time: s && !s.all ? hm(s.d) : null,
    endDate: e && iso(e.d) !== iso(s?.d || e.d) ? iso(e.d) : null, endTime: e && !e.all ? hm(e.d) : null, loc: val('LOCATION') || '', notes: val('DESCRIPTION') || '' };
}
window.nativeIntent = () => {
  let x; try { x = JSON.parse(NA?.pending() || 'null'); } catch { return; }
  if (!x) return;
  if (x.kind === 'speak') return listen();
  if (x.kind === 'new') return $('q').focus();
  if (x.kind === 'wecker') return go('wecker');
  if (x.kind === 'text') { $('q').value = x.text; preview(); return; }
  if (x.kind === 'ics' && /BEGIN:VEVENT/i.test(x.text)) return openEdit(null, { type: 'event', ...fromIcs(x.text) });
  if (x.kind === 'ics') { $('q').value = x.text.slice(0, 500); preview(); return; }
  if (x.kind === 'event') {
    const b = x.begin ? new Date(x.begin) : null, e = x.end ? new Date(x.end) : null;
    return openEdit(null, { type: 'event', title: x.title || '', date: b ? iso(b) : today(), time: b && !x.allDay ? hm(b) : null,
      endDate: e && b && iso(e) !== iso(b) && !x.allDay ? iso(e) : null, endTime: e && !x.allDay ? hm(e) : null, loc: x.loc || '', notes: x.notes || '' });
  }
};
if (NA) { setTimeout(window.nativeIntent, 300); NA.sync(JSON.stringify(items)); NA.alarms?.(JSON.stringify(alarms)); syncFired(); }
dataSync();
const p = new URLSearchParams(location.search);
if (p.get('text') || p.get('title')) { $('q').value = [p.get('title'), p.get('text')].filter(Boolean).join(' '); preview(); }
if (p.get('a') === 'neu') $('q').focus();
if (p.get('a') === 'sprechen') listen();
if (p.size) history.replaceState(null, '', location.pathname);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
$('net').classList.add('enter'); setTimeout(() => $('net').classList.remove('enter'), 1600);
checkReminders();
