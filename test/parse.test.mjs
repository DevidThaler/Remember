import assert from 'node:assert/strict';
import { parse, nextDate } from '../parse.js';
const now = new Date(2026, 11, 22, 10); // Dienstag
const c = (s, exp) => { const r = parse(s, now); for (const k in exp) assert.deepEqual(r[k], exp[k], `${s} -> ${k}: ${r[k]}`); };
c('Morgen um 18 Uhr Vereinssitzung', { title: 'Vereinssitzung', date: '2026-12-23', time: '18:00', area: 'Verein', type: 'event' });
c('Jeden Montag Müll rausbringen', { title: 'Müll rausbringen', date: '2026-12-28', rep: 'wöchentlich' });
c('Freitag 20:00 Kino mit meiner Freundin', { title: 'Kino', date: '2026-12-25', time: '20:00', shared: true, area: 'Gemeinsam' });
c('Dringend Rechnung für den Verein zahlen', { title: 'Rechnung zahlen', prio: true, area: 'Verein', date: null });
c('Am 5.1. Steuer machen', { date: '2027-01-05' });
c('Übermorgen um 7 abends Präsentation für die Arbeit vorbereiten', { time: '19:00', area: 'Arbeit', date: '2026-12-24' });
c('Erinnere mich daran morgen Zahnarzt anzurufen', { title: 'Zahnarzt anrufen' });
c('Notiz: Geschenkidee Fotobuch', { type: 'note', title: 'Geschenkidee Fotobuch' });
c('ich sollte irgendwann mal schauen ob wir im sommer nach kroatien fahren oder doch lieber in die berge', { sure: false });
assert.equal(nextDate('2026-01-31', 'monatlich'), '2026-03-03'); // JS-Monatsüberlauf, akzeptiert
assert.equal(nextDate('2026-12-28', 'wöchentlich'), '2027-01-04');
console.log('parse ok');
import { remindAt } from '../parse.js';
assert.equal(remindAt({ date: '2026-12-24', time: '18:00', remind: 60 }), new Date(2026, 11, 24, 17).getTime());
assert.equal(remindAt({ date: '2026-12-24', remind: 1440 }), new Date(2026, 11, 23, 9).getTime());
assert.equal(remindAt({ date: '2026-12-24', remind: null }), null);
assert.equal(remindAt({ date: null, remind: 10 }), null);
console.log('remind ok');
