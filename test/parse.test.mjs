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

// Sprachformat „Art, Ordner, Text“
import { command, alarmCmd } from '../parse.js';
const F = [{ id: 'pf', name: 'Pfadfinder', parent: null }, { id: 'so', name: 'AK Sommerlager', parent: 'pf' }, { id: 'pw', name: 'AK Preiswatten', parent: 'pf' }, { id: 'ek', name: 'Einkauf', parent: null }];
const k = (s, exp) => { const r = command(s, F, now); assert.ok(r, s + ' -> null'); for (const x in exp) assert.deepEqual(r[x], exp[x], `${s} -> ${x}: ${JSON.stringify(r[x])}`); };
k('Notiz, AK Sommerlager, Zelte zählen', { type: 'note', lid: 'so', title: 'Zelte zählen', sure: true });
k('notiz ak sommerlager zelte zählen', { type: 'note', lid: 'so', title: 'Zelte zählen' }); // Sprache ohne Kommas
k('Notiz Pfadfinder AK Preiswatten Preise 3,40 €', { lid: 'pw', title: 'Preise 3,40 €' });
k('Notiz Pfadfinder Elternabend planen', { lid: 'pf', title: 'Elternabend planen' });
k('Notiz morgen anrufen', { type: 'note', lid: null, title: 'Morgen anrufen', date: null }); // Notiz behält Datumswörter
k('To-do, Einkauf, Milch', { type: 'task', lid: 'ek', title: 'Milch' });
k('todo einkauf brot morgen', { type: 'task', lid: 'ek', title: 'Brot', date: '2026-12-23' });
k('Aufgabe AK Sommerlager Zelte bestellen bis Freitag', { type: 'task', lid: 'so', date: '2026-12-25' });
k('Termin Pfadfinder Sitzung morgen 20 Uhr', { type: 'event', lid: 'pf', title: 'Sitzung', date: '2026-12-23', time: '20:00' });
k('Erinnerung morgen 8 Uhr Material abholen', { remind: 0, date: '2026-12-23', time: '08:00', title: 'Material abholen' });
k('Erinnerung 17 Uhr Auto holen', { remind: 0, date: '2026-12-22', time: '17:00' }); // ohne Datum: heute
k('Notiz, Sommerlagr, Zelte', { lid: 'so', title: 'Zelte' }); // kleiner Hörfehler, AK fehlt
k('Notiz a k Sommerlager Zelte zählen', { lid: 'so', title: 'Zelte zählen' }); // „a k“ gesprochen
k('Notiz Pfadfinder AK Preiswaten Liste', { lid: 'pw', title: 'Liste' });
k('Notiz, Weihnachten, Kekse', { lid: null, missing: 'Weihnachten', title: 'Weihnachten, Kekse' }); // unbekannt: nichts verlieren
k('Notiz Einkaufen gehen', { lid: null }); // zu weit weg vom Ordner Einkauf
k('Kalender morgen 18 Uhr Zahnarzt', { type: 'event', title: 'Zahnarzt', date: '2026-12-23', time: '18:00' });
k('Kalender Pfadfinder Lagerfeuer Samstag', { type: 'event', lid: 'pf', date: '2026-12-26' });
k('Kalendereintrag Weihnachtsfeier 24.12.', { type: 'event', date: '2026-12-24' });
k('Termin Friseur', { type: 'event', date: '2026-12-22' }); // ohne Datum: heute
k('To Do Einkauf Milch', { type: 'task', lid: 'ek', title: 'Milch' });
k('ToDo Rechnung zahlen', { type: 'task', title: 'Rechnung zahlen' });
k('Notizen Pfadfinder Ideen fürs Lager', { type: 'note', lid: 'pf' });
k('Notitz Pfadfinder Ideen', { type: 'note', lid: 'pf' }); // Hörfehler im ersten Wort
k('Neue Notiz Einkauf Butter', { type: 'note', lid: 'ek', title: 'Butter' });
k('Neuer Termin morgen 9 Uhr Werkstatt', { type: 'event', time: '09:00' });
assert.equal(command('Morgen 18 Uhr Kino', F, now), null);
// Wecker (now = Di 22.12. 10:00)
k('Wecker 6 Uhr', { type: 'alarm', time: '06:00', days: [], date: '2026-12-23' }); // schon vorbei → morgen
k('Wecker 11:30 Pizza', { type: 'alarm', time: '11:30', date: '2026-12-22', label: 'Pizza' }); // noch heute
k('Wecker morgen 6:30 Aufstehen', { time: '06:30', date: '2026-12-23', label: 'Aufstehen' });
k('Wecker werktags 6 Uhr', { time: '06:00', days: [1, 2, 3, 4, 5], date: null });
k('Wecker am Wochenende 8 Uhr', { time: '08:00', days: [0, 6] });
k('Wecker samstags 7 Uhr Markt', { time: '07:00', days: [6], label: 'Markt' });
k('Wecker täglich 5:45', { time: '05:45', days: [0, 1, 2, 3, 4, 5, 6] });
k('Wecker Aufstehen', { type: 'alarm', time: null, sure: false });
// Ohne Art: beginnt mit Datum/Tag → Kalender
const P = (s, exp) => { const r = parse(s, now); for (const x in exp) assert.deepEqual(r[x], exp[x], `${s} -> ${x}: ${JSON.stringify(r[x])}`); };
P('Morgen Zahnarzt', { type: 'event', date: '2026-12-23', title: 'Zahnarzt' });
P('Freitag Weihnachtsfeier', { type: 'event', date: '2026-12-25' });
P('24.12. Bescherung', { type: 'event', date: '2026-12-24' });
P('Am Montag Kino', { type: 'event', date: '2026-12-28' });
P('am 5. Januar Geburtstag Oma', { type: 'event', date: '2027-01-05', title: 'Geburtstag Oma' });
P('In 3 Tagen Paket abholen', { type: 'event', date: '2026-12-25', title: 'Paket abholen' });
P('Milch kaufen morgen', { type: 'task', date: '2026-12-23' }); // Datum hinten: weiter To-do
P('Rechnung zahlen', { type: 'task' });
P('Jeden Donnerstag Gruppenstunde', { type: 'event', rep: 'wöchentlich', date: '2026-12-24', title: 'Gruppenstunde' });
P('Donnerstags Gruppenstunde Pfadfinder', { type: 'event', rep: 'wöchentlich', date: '2026-12-24', title: 'Gruppenstunde Pfadfinder' });
P('Immer am Donnerstag 18 Uhr Gruppenstunde', { type: 'event', rep: 'wöchentlich', date: '2026-12-24', time: '18:00' });
P('Donnerstag Gruppenstunde', { type: 'event', rep: null, date: '2026-12-24' }); // einmalig
k('Termin Pfadfinder jeden Donnerstag 18 Uhr Gruppenstunde', { type: 'event', lid: 'pf', rep: 'wöchentlich', date: '2026-12-24', time: '18:00', title: 'Gruppenstunde' });
k('To-do morgen Milch kaufen', { type: 'task', date: '2026-12-23' }); // mit Art gewinnt die Art // ohne Art wie bisher
console.log('command ok');
