// Remember-Push: merkt sich Erinnerungen pro Handy und schickt sie per Web-Push zur richtigen Zeit.
// Läuft auf Server01, ohne Datenbank: alles in data.json neben dieser Datei.
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { exchange } from './sync.mjs';
import { generateVAPIDKeys, setVapidDetails, sendNotification } from 'web-push';

const FILE = process.env.DATA_FILE || new URL('./data.json', import.meta.url);
const SHARED = process.env.SHARED_FILE || new URL('./shared.json', import.meta.url); // Einträge aller Geräte
const PORT = +process.env.PORT || 8787;
const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {};
if (!db.vapid) db.vapid = generateVAPIDKeys();
if (!db.token) db.token = crypto.randomBytes(9).toString('base64url');
db.devices ||= {};
const NEXI = process.env.NEXI_FILE; // Datei der Finanz-App für Nexi-Meldungen; ohne Angabe ist der Weg aus
const persist = () => fs.writeFileSync(FILE, JSON.stringify(db));
persist();
const shared = fs.existsSync(SHARED) ? JSON.parse(fs.readFileSync(SHARED, 'utf8')) : { id: crypto.randomUUID(), rev: 0, e: {} };
// Erst daneben schreiben, dann umbenennen: bei Stromausfall bleibt der alte Stand ganz.
const persistShared = () => { const p = SHARED instanceof URL ? SHARED.pathname : SHARED; fs.writeFileSync(p + '.tmp', JSON.stringify(shared), { mode: 0o600 }); fs.renameSync(p + '.tmp', p); };
setVapidDetails('mailto:remember@localhost', db.vapid.publicKey, db.vapid.privateKey);

// Fällige Erinnerungen eines Geräts: noch nicht gesendet, Zeitpunkt erreicht, höchstens 24 h verspätet.
export const due = (rem, now) => rem.filter(r => !r.sent && r.at <= now && r.at > now - 864e5);

async function tick() {
  const now = Date.now();
  for (const [key, dev] of Object.entries(db.devices)) {
    for (const r of due(dev.rem, now)) {
      r.sent = true;
      try { await sendNotification(dev.sub, JSON.stringify({ title: r.title, body: r.body, tag: r.id })); }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { delete db.devices[key]; break; } console.warn('push', e.statusCode || e.message); }
    }
  }
  persist();
}

const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, x-token' }); res.end(JSON.stringify(obj)); };

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  const u = new URL(req.url, 'http://x');
  if (req.method === 'GET' && u.pathname === '/vapid') return send(res, 200, { key: db.vapid.publicKey });
  if (req.method === 'GET' && u.pathname === '/remember.apk' && process.env.APK_FILE) { // Android-App zum Installieren, enthält keine Daten
    return fs.readFile(process.env.APK_FILE, (e, buf) => {
      if (e) return send(res, 404, { error: 'Nicht gefunden' });
      res.writeHead(200, { 'content-type': 'application/vnd.android.package-archive', 'content-disposition': 'attachment; filename="remember.apk"' }); res.end(buf);
    });
  }
  if (req.headers['x-token'] !== db.token) return send(res, 401, { error: 'Falscher Schlüssel' });
  if (req.method === 'POST' && u.pathname === '/data') {
    const parts = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 2e7) req.destroy(); else parts.push(c); });
    req.on('end', () => {
      let q; try { q = JSON.parse(Buffer.concat(parts)); } catch { return send(res, 400, { error: 'Ungültige Daten' }); }
      let out; try { out = exchange(shared, q || {}); } catch { return send(res, 400, { error: 'Ungültige Daten' }); }
      const { dirty, ...r } = out;
      try { if (dirty) persistShared(); } catch (e) { console.error('speichern', e.message); return send(res, 500, { error: 'Server kann nicht speichern' }); }
      send(res, 200, r);
    });
    return;
  }
  // Kartenzahlung aus einer Nexi-Meldung: nur anhängen, gelesen und gedeutet wird in der Finanz-App.
  if (req.method === 'POST' && u.pathname === '/nexi') {
    if (!NEXI) return send(res, 404, { error: 'Nicht eingerichtet' });
    let body = '';
    req.setEncoding('utf8');
    req.on('data', c => { body += c; if (body.length > 1e4) req.destroy(); });
    req.on('end', () => {
      let m; try { m = JSON.parse(body); } catch { m = null; }
      if (!/^[0-9a-f]{16}$/.test(m?.id) || !Number.isSafeInteger(m.at) || Math.abs(m.at) > 8e15 || typeof m.text !== 'string') return send(res, 400, { error: 'Ungültige Daten' });
      try {
        const old = fs.existsSync(NEXI) ? fs.readFileSync(NEXI, 'utf8') : '';
        if (old.length > 5e6) return send(res, 507, { error: 'Datei voll' });
        if (!old.includes(`{"id":"${m.id}"`)) fs.appendFileSync(NEXI, JSON.stringify({ id: m.id, at: m.at, title: String(m.title || '').slice(0, 200), text: m.text.slice(0, 1000) }) + '\n', { mode: 0o600 });
      } catch (e) { console.error('nexi', e.message); return send(res, 500, { error: 'Server kann nicht speichern' }); }
      send(res, 200, { ok: true });
    });
    return;
  }
  if (req.method === 'POST' && u.pathname === '/sync') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try {
        const { sub, rem } = JSON.parse(body);
        if (!sub?.endpoint || !Array.isArray(rem)) throw 0;
        const key = crypto.createHash('sha256').update(sub.endpoint).digest('hex');
        const old = new Map((db.devices[key]?.rem || []).map(r => [r.id + r.at, r.sent]));
        db.devices[key] = { sub, rem: rem.slice(0, 2000).map(r => ({ id: String(r.id), at: +r.at, title: String(r.title).slice(0, 200), body: String(r.body || '').slice(0, 300), sent: old.get(String(r.id) + +r.at) || false })) };
        persist(); send(res, 200, { ok: true, count: db.devices[key].rem.length });
      } catch { send(res, 400, { error: 'Ungültige Daten' }); }
    });
    return;
  }
  send(res, 404, { error: 'Nicht gefunden' });
});

if (process.argv[1] === new URL(import.meta.url).pathname) {
  server.listen(PORT, () => console.log(`Remember-Push läuft auf Port ${PORT}\nSchlüssel für die App: ${db.token}`));
  setInterval(tick, 30000); tick();
}
