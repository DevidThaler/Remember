import assert from 'node:assert/strict';
import { layout } from '../layout.js';
const core = ['kalender', 'to-dos', 'notizen', 'erinnerungen', 'wecker', 'finanzen'], pins = ['alles', 'ideen', 'einkauf', 'ak sommerlager', 'pfadfinder', 'baustelle'];
let min = 99;
for (const [w, h] of [[320, 440], [360, 440], [360, 450], [360, 530], [390, 594], [412, 665], [430, 680], [720, 440], [720, 550], [720, 830]]) {
  const row = [];
  for (let p = 0; p <= 5; p++) {
    const l = layout(w, h, [...core.map(label => ({ label, k: 1 })), ...pins.slice(0, p).map(label => ({ label, k: .84 })), { label: '', k: .66 }]);
    row.push(`${l.nodes[0].s}${l.r < -1.5 ? '!' + l.r.toFixed(0) : ''}`); min = Math.min(min, l.r);
  }
  if (process.argv[2]) console.log(w, h, row.join(' '));
  else assert.ok(!row.some(x => x.includes('!')), `${w}x${h}: ${row}`);
}
console.log('layout ok');
