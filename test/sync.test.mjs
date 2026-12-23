import assert from 'node:assert/strict';
import { fresh, syncOnce } from '../sync.js';
import { exchange } from '../server/sync.mjs';
let db = { id: 's1', rev: 0, e: {} };
const wire = x => JSON.parse(JSON.stringify(x));
const server = async b => wire(exchange(db, wire(b)));
const dev = (items = [], lists = []) => ({ items, lists, alarms: [], labels: [['Arbeit', '#1']], st: fresh('x') });
const sync = async (d, call = server) => { const r = await syncOnce(d.st, () => d, call); d.st = r.st; return r.changed; };
const it = (id, title, x = {}) => ({ id, title, ...x });
const T = d => d.items.map(i => i.title).sort().join();

const a = dev([it('1', 'Milch'), it('2', 'Brot')], [{ id: 'ek', name: 'Einkauf' }]);
const b = dev([it('3', 'Kino')], [{ id: 'ek', name: 'Shopping' }]);
await sync(a); await sync(b); await sync(a);
assert.equal(T(a), 'Brot,Kino,Milch'); assert.equal(T(b), 'Brot,Kino,Milch');   // beide Seiten zusammengeführt
assert.equal(b.lists[0].name, 'Einkauf');                                       // gemeinsamer Stand gilt für neues Gerät
assert.equal(await sync(a), false); const rev = db.rev; await sync(b); assert.equal(db.rev, rev); // Ruhe, kein Hin und Her

a.items.find(i => i.id === '1').title = 'Milch 2l'; const ref = b.items.find(i => i.id === '1');
await sync(a); await sync(b); assert.equal(ref.title, 'Milch 2l');               // Objekt bleibt dasselbe
b.items = b.items.filter(i => i.id !== '2'); await sync(b); await sync(a); assert.equal(T(a), 'Kino,Milch 2l'); // Löschen
b.items.push(it('2', 'Brot')); await sync(b); await sync(a); assert.equal(T(a), 'Brot,Kino,Milch 2l');         // Rückgängig

// offline: A löscht, B ändert denselben Eintrag → Änderung bleibt; verschiedene Einträge → beide bleiben
a.items = a.items.filter(i => i.id !== '3'); a.items.push(it('4', 'neu A'));
b.items.find(i => i.id === '3').title = 'Kino 20 Uhr'; b.items.push(it('5', 'neu B'));
await sync(b); await sync(a); await sync(b);
assert.equal(T(a), 'Brot,Kino 20 Uhr,Milch 2l,neu A,neu B'); assert.equal(T(b), T(a));

// Änderung während der Anfrage geht nicht verloren
b.items.find(i => i.id === '1').title = 'B war hier'; await sync(b);
await sync(a, async x => { const r = await server(x); a.items.find(i => i.id === '1').title = 'A tippt'; return r; });
assert.equal(a.items.find(i => i.id === '1').title, 'A tippt'); await sync(a); await sync(b);
assert.equal(b.items.find(i => i.id === '1').title, 'A tippt');

// „schon erinnert“ bleibt auf dem Gerät
a.items[0].notified = 5; const r0 = db.rev; await sync(a); assert.equal(db.rev, r0);
b.items.find(i => i.id === a.items[0].id).title = 'x'; await sync(b); await sync(a); assert.equal(a.items[0].notified, 5);

// leeres Gerät übernimmt alles und mischt keine Vorgaben dazu
const c = dev([], [{ id: 'ideen', name: 'Ideen' }]); await sync(c); assert.equal(T(c), T(a)); assert.deepEqual(c.lists.map(l => l.id), ['ek']);
// Fehler bei der Anfrage ändert nichts
const s0 = JSON.stringify(a); await assert.rejects(sync(a, async () => { throw new Error('weg'); })); assert.equal(JSON.stringify(a), s0);
// Server neu aufgesetzt: Einträge kommen vom Gerät zurück
db = { id: 's2', rev: 0, e: {} }; const vor = T(a); await sync(a); assert.equal(T(a), vor); await sync(b); assert.equal(T(b), vor);
for (const bad of [{}, { since: 0, ch: [['x:1', {}]] }, { since: 0, ch: [['i:1', 'text']] }, { since: -1, ch: [] }]) assert.throws(() => exchange(db, bad));

// Zufallslauf: drei Geräte, am Ende überall derselbe Stand
db = { id: 's3', rev: 0, e: {} }; const D = [dev(), dev(), dev()]; let n = 0;
for (let i = 0; i < 4000; i++) { const d = D[Math.random() * 3 | 0], x = Math.random(), k = Math.random() * d.items.length | 0;
  if (x < .3) d.items.push(it('r' + n, 'n' + n++)); else if (x < .5 && d.items.length) d.items[k].title = 'e' + i; else if (x < .7 && d.items.length) d.items.splice(k, 1); else await sync(d); }
for (let i = 0; i < 2; i++) for (const d of D) await sync(d);
assert.ok(D[0].items.length); assert.equal(T(D[0]), T(D[1])); assert.equal(T(D[1]), T(D[2]));
console.log('sync ok');
