import { parse, iso, fromIso, nextDate, remindAt } from './parse.js';
import { photoOfDay } from './scene.js';

const $ = id => document.getElementById(id);
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

// shortcut: Daten nur in localStorage dieses Geräts; für den geteilten Bereich mit der Freundin auf Supabase-Sync umstellen.
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = () => { queueSync(); try { localStorage.setItem('remember.items', JSON.stringify(items)); } catch { toast('Speichern fehlgeschlagen – Sicherung exportieren!'); } };
let items = load('remember.items', []);
let cfg = load('remember.cfg', { end: '18:00', key: '' });
// Labels wie in TimeTree: Name + Farbe, frei verwaltbar. Die vier ersten kennt der Sprach-Parser.
cfg.labels ||= [['Arbeit', '#4d7cff'], ['Verein', '#ff6b4a'], ['Gemeinsam', '#ff4fa0'], ['Privat', '#ffc23d']];
const col = n => (cfg.labels.find(l => l[0] === n) || [, '#a9adb8'])[1];
// Listen wie in Microsoft To Do, jede mit einer freien Notizseite wie in OneNote.
let lists = load('remember.lists', [{ id: 'einkauf', name: 'Einkauf', page: '' }, { id: 'ideen', name: 'Ideen', page: '' }]);
const saveLists = () => { try { localStorage.setItem('remember.lists', JSON.stringify(lists)); } catch { toast('Speichern fehlgeschlagen – Sicherung exportieren!'); } };
const lname = id => lists.find(l => l.id === id)?.name;
const saveCfg = () => { try { localStorage.setItem('remember.cfg', JSON.stringify(cfg)); } catch {} };

const today = () => iso(new Date());
const fmtDay = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => fromIso(s).toLocaleDateString('de-DE', o);

/* ---------- Anlegen ---------- */
function add(r, raw, extra = {}) {
  const it = { ...extra, id: crypto.randomUUID(), title: r.title || raw, type: r.type, date: r.date, time: r.time, rep: r.rep, area: r.area, prio: r.prio, shared: r.shared, done: false, notes: '', created: Date.now(), remind: /^\s*erinner/i.test(raw) && r.date ? 0 : null };
  items.push(it); save(); render();
  if (extra.lid) return;
  toast((r.viaClaude ? 'Claude: ' : '') + `„${it.title}“ ${it.date ? 'am ' + fmtDay(it.date, { weekday: 'short', day: 'numeric', month: 'short' }) : 'gespeichert'}`, () => { items = items.filter(x => x.id !== it.id); save(); render(); });
}

async function submit(text) {
  text = text.trim(); if (!text) return;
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
  const v = $('q').value.trim();
  if (!v) { $('prev').innerHTML = ''; return; }
  const r = parse(v);
  const bits = [{ task: 'Aufgabe', event: 'Termin', note: 'Notiz' }[r.type], r.date && fmtDay(r.date, { weekday: 'short', day: 'numeric', month: 'short' }), r.time, r.rep, r.area, r.prio && 'wichtig', !r.sure && (cfg.key ? 'Claude hilft' : 'unsicher')].filter(Boolean);
  $('prev').innerHTML = bits.map(b => `<span>${esc(b)}</span>`).join('');
}

$('addForm').addEventListener('submit', e => { e.preventDefault(); submit($('q').value); });
$('q').addEventListener('input', preview);

/* ---------- Sprache ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function listen() {
  if (!SR) { $('q').focus(); toast('Kein Mikro im Browser – nutz das Mikro der Tastatur'); return; }
  if (rec) { rec.stop(); return; }
  rec = new SR(); rec.lang = 'de-DE'; rec.interimResults = true;
  $('mic').classList.add('live');
  let final = '';
  rec.onresult = e => { final = [...e.results].map(x => x[0].transcript).join(' '); $('q').value = final; preview(); };
  rec.onerror = e => toast(e.error === 'not-allowed' ? 'Mikrofon nicht erlaubt' : 'Nicht verstanden');
  rec.onend = () => { $('mic').classList.remove('live'); rec = null; if (final) submit(final); };
  rec.start();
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
  const sub = [view !== 'listen' && lname(it.lid), days > 0 && `noch ${days} ${days === 1 ? 'Tag' : 'Tage'}`, showDate && it.date && fmtDay(it.date, { weekday: 'short', day: 'numeric', month: 'short' }), it.loc, it.rep, it.list?.length && `${it.list.filter(x => x.d).length}/${it.list.length}`, it.type === 'note' && 'Notiz', it.notes && it.notes.slice(0, 40)].filter(Boolean).join(' · ');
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
  $('hTitle').textContent = h < 11 ? 'Guten Morgen' : h < 18 ? 'Servus' : 'Guten Abend';
  const open = items.filter(i => !i.done && i.type !== 'note' && i.date && i.date <= today()).length;
  $('hSub').textContent = open ? `${open} offen für heute` : 'Heute ist alles erledigt';
  if (sceneDay !== today()) { sceneDay = today(); const [src, name, by, url] = photoOfDay(fromIso(today()).getTime()); $('scene').src = src; $('hPlace').href = url; $('hPlace').innerHTML = `${esc(name)}<br><small>Foto: ${esc(by)}</small>`; }
}

function vHeute() {
  const t = today(), act = items.filter(i => i.type !== 'note');
  const late = act.filter(i => !i.done && i.date && i.date < t).sort(sortT);
  const now = act.filter(i => i.date === t && (!i.done || i.doneAt > Date.now() - 864e5)).sort(sortT);
  const inbox = items.filter(i => !i.done && !i.date && !i.lid && i.type !== 'note').sort((a, b) => b.prio - a.prio || b.created - a.created);
  const week = act.filter(i => !i.done && i.date > t && i.date <= iso(new Date(Date.now() + 7 * 864e5))).sort(sortT);
  $('v-heute').innerHTML =
    (late.length ? `<h2>Überfällig</h2>${list(late, true)}` : '') +
    `<h2>Heute</h2>${list(now, false, 'Frei. Sag einfach, was ansteht.')}` +
    `<h2>Ohne Datum</h2>${list(inbox, false, 'Keine offenen Aufgaben ohne Datum.')}` +
    `<h2>Nächste 7 Tage</h2>${list(week, true, 'Noch nichts geplant.')}`;
}

let month = new Date(); month.setDate(1);
let sel = today();
function vKalender() {
  $('mName').textContent = month.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const first = new Date(month), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const byDay = {}; items.forEach(i => { if (i.date && !i.done) (byDay[i.date] ||= []).push(i); });
  let h = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map(d => `<b>${d}</b>`).join('');
  for (let k = 0; k < 42; k++) {
    const d = new Date(start); d.setDate(start.getDate() + k); const s = iso(d);
    const dots = (byDay[s] || []).slice(0, 4).map(i => `<span style="--c:${col(i.area)}"></span>`).join('');
    h += `<button data-day="${s}" class="${d.getMonth() !== month.getMonth() ? 'out ' : ''}${s === today() ? 'today ' : ''}${s === sel ? 'sel' : ''}" aria-label="${fmtDay(s)}">${d.getDate()}<i>${dots}</i></button>`;
  }
  $('cal').innerHTML = h;
  $('selName').textContent = fmtDay(sel);
  $('selList').innerHTML = list(items.filter(i => i.date === sel).sort(sortT), false, 'Nichts eingetragen.');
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

let view = 'heute';
function show(v) {
  view = v;
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  render();
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) show(b.dataset.v); });
let openList = null;
const ICO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg>';
function vListen() {
  const l = lists.find(x => x.id === openList);
  if (!l) {
    $('v-listen').innerHTML = '<h2>Meine Listen</h2>' + lists.map(l => `<button class="lst" data-ol="${esc(l.id)}">${ICO}<span>${esc(l.name)}</span><em>${items.filter(i => i.lid === l.id && !i.done).length || ''}</em></button>`).join('') +
      '<form class="addl" id="nlForm"><input id="nlName" placeholder="Neue Liste" aria-label="Neue Liste" autocomplete="off"><button aria-label="Liste anlegen">+</button></form>';
    return;
  }
  const arr = items.filter(i => i.lid === l.id), open = arr.filter(i => !i.done).sort(sortT), done = arr.filter(i => i.done);
  $('v-listen').innerHTML = `<div class="calhead"><button data-ol="" aria-label="Zurück zu allen Listen">‹</button><h1>${esc(l.name)}</h1><button data-dl="${esc(l.id)}" aria-label="Liste löschen">✕</button></div>
    <form class="addl" id="ntForm"><input id="ntIn" placeholder="Aufgabe hinzufügen" aria-label="Aufgabe hinzufügen" autocomplete="off"><button aria-label="Hinzufügen">+</button></form>
    ${list(open, true, 'Noch leer. Oben eintippen.')}
    ${done.length ? `<details><summary>Erledigt (${done.length})</summary>${list(done, true)}</details>` : ''}
    <h2>Notizseite</h2><textarea id="page" class="page" placeholder="Freier Text wie in OneNote: Ideen, Infos, Protokolle …" aria-label="Notizseite">${esc(l.page)}</textarea>`;
}
$('v-listen').addEventListener('click', e => {
  const o = e.target.closest('[data-ol]'), d = e.target.closest('[data-dl]');
  if (o) { openList = o.dataset.ol || null; vListen(); }
  if (d) {
    const i = lists.findIndex(x => x.id === d.dataset.dl), l = lists[i], gone = items.filter(x => x.lid === l.id);
    lists.splice(i, 1); items = items.filter(x => x.lid !== l.id); openList = null; saveLists(); save(); render();
    toast(`Liste „${l.name}“ gelöscht`, () => { lists.splice(i, 0, l); items.push(...gone); saveLists(); save(); render(); });
  }
});
$('v-listen').addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'nlForm') { const n = $('nlName').value.trim(); if (!n) return; const id = crypto.randomUUID(); lists.push({ id, name: n, page: '' }); saveLists(); openList = id; vListen(); $('ntIn').focus(); }
  if (e.target.id === 'ntForm') { const t = $('ntIn').value.trim(); if (!t) return; const r = parse(t); add({ ...r, type: r.type === 'note' ? 'note' : r.time ? 'event' : 'task', area: r.area }, t, { lid: openList }); $('ntIn').focus(); }
});
$('v-listen').addEventListener('input', e => { if (e.target.id === 'page') { lists.find(x => x.id === openList).page = e.target.value; saveLists(); } });

function render() { header(); ({ heute: vHeute, kalender: vKalender, listen: vListen, alle: vAlle })[view]?.(); }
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
const notifState = () => $('notifState').textContent = !('Notification' in window) ? 'Dieser Browser kann keine Benachrichtigungen.' : Notification.permission === 'granted' ? 'Benachrichtigungen sind an.' : Notification.permission === 'denied' ? 'Blockiert – in den Browser-Einstellungen für diese Seite erlauben.' : 'Noch nicht erlaubt.';
$('notifBtn').addEventListener('click', async () => {
  try { await Notification.requestPermission(); } catch {}
  notifState();
  if (window.Notification?.permission === 'granted') notify({ id: 'test', title: 'Remember erinnert dich', date: null, time: null });
});
notifState();

// Push über Server01: Erinnerungen dort hinterlegen, damit sie auch bei geschlossener App kommen.
const bodyOf = it => [it.date && fmtDay(it.date, { weekday: 'short', day: 'numeric', month: 'short' }), it.time && it.time + ' Uhr', it.loc].filter(Boolean).join(' · ');
const b64 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
let syncT;
function queueSync() { clearTimeout(syncT); syncT = setTimeout(() => pushSync().catch(e => console.warn('sync', e)), 1500); }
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
  $('pushState').textContent = 'Verbinde …';
  pushSync(true).catch(e => { $('pushState').textContent = 'Server nicht erreichbar: ' + (e.message || e); });
});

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
function openEdit(id) {
  cur = id ? items.find(x => x.id === id) : null;
  if (id && !cur) return;
  draft = cur ? { ...cur, list: (cur.list || []).map(x => ({ ...x })) } : { type: 'event', date: sel || today(), time: null, area: cfg.labels[0][0], list: [] };
  shown = new Set(XTRA.map(x => x[0]).filter(k => has(draft, k)));
  $('eTitle').value = draft.title || ''; $('eDate').value = draft.date || ''; $('eTime').value = draft.time || '';
  $('eEnd').value = draft.endDate || ''; $('eEndT').value = draft.endTime || ''; $('eRem').value = draft.remind ?? '';
  $('eRep').value = draft.rep || ''; $('ePrio').checked = !!draft.prio; $('eCd').checked = !!draft.cd;
  $('eLoc').value = draft.loc || ''; $('eUrl').value = draft.url || ''; $('eNotes').value = draft.notes || '';
  $('eLid').innerHTML = '<option value="">keine</option>' + lists.map(l => `<option value="${esc(l.id)}">${esc(l.name)}</option>`).join(''); $('eLid').value = draft.lid || (view === 'listen' && openList) || '';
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
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(items, null, 1)], { type: 'application/json' }));
  a.download = `remember-${today()}.json`; a.click();
});
$('impBtn').addEventListener('click', () => $('imp').click());
$('imp').addEventListener('change', async () => {
  try {
    const arr = JSON.parse(await $('imp').files[0].text());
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
const p = new URLSearchParams(location.search);
if (p.get('text') || p.get('title')) { $('q').value = [p.get('title'), p.get('text')].filter(Boolean).join(' '); preview(); }
if (p.get('a') === 'neu') $('q').focus();
if (p.get('a') === 'sprechen') listen();
if (p.size) history.replaceState(null, '', location.pathname);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
checkReminders();
