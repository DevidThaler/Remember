// Ordnet die Kreise der Startseite an: gleicher Abstand auf einer Ellipse, so groß wie möglich,
// ohne dass sich Kreise und Namen berühren. Reine Rechnung, Test: test/layout.test.mjs
const LH = 16, GAP = 12; // Höhe der Beschriftung, Abstand zum Kreis (wie im CSS)
export const labelW = t => Math.min(110, t.length * 7.7);

// N Punkte mit gleichem Abstand entlang der Ellipse; off = 0 beginnt oben, 0.5 lässt oben die Mitte frei
function ring(N, rx, ry, off) {
  const M = 720, len = [0], pt = k => { const a = k / M * 2 * Math.PI - Math.PI / 2; return [Math.cos(a) * rx, Math.sin(a) * ry]; };
  for (let k = 1; k <= M; k++) { const a = pt(k - 1), b = pt(k); len.push(len[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  return Array.from({ length: N }, (_, i) => { const t = (i + off) / N * len[M]; let k = len.findIndex(l => l >= t); return pt(Math.max(0, k)); });
}
const box = n => ({ l: n.x - n.lw / 2, r: n.x + n.lw / 2, t: n.up ? n.y - n.s / 2 - GAP - LH : n.y + n.s / 2 + GAP - 4, b: n.up ? n.y - n.s / 2 - GAP + 4 : n.y + n.s / 2 + GAP + LH - 4 });
const toBox = (x, y, b) => Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b));

// Kleinster freier Platz zwischen allen Teilen (negativ = überlappt)
export function room(nodes, w, h, cs) {
  let m = Infinity; const cx = w / 2, cy = h / 2, B = nodes.map(n => n.lw ? box(n) : null);
  nodes.forEach((n, i) => {
    m = Math.min(m, n.x - n.s / 2, w - n.x - n.s / 2, n.y - n.s / 2, h - n.y - n.s / 2, Math.hypot(n.x - cx, n.y - cy) - (n.s + cs) / 2 - 6);
    if (B[i]) m = Math.min(m, B[i].l + 2, w - B[i].r + 2, B[i].t + 4, h - B[i].b + 4, toBox(cx, cy, B[i]) - cs / 2);
    nodes.forEach((o, k) => {
      if (k > i) m = Math.min(m, Math.hypot(n.x - o.x, n.y - o.y) - (n.s + o.s) / 2);
      if (k !== i && B[i]) m = Math.min(m, toBox(o.x, o.y, B[i]) - o.s / 2);
      if (k > i && B[i] && B[k]) m = Math.min(m, Math.max(Math.max(B[i].l, B[k].l) - Math.min(B[i].r, B[k].r), Math.max(B[i].t, B[k].t) - Math.min(B[i].b, B[k].b)));
    });
  });
  return m;
}

// items: [{ label, k }] – k = Größe im Verhältnis zu den Hauptkreisen (1, 0.84, 0.66)
export function layout(w, h, items) {
  const lw = items.map(o => o.label ? labelW(o.label) : 0);
  let best = null;
  for (let s = 78; s >= 40; s -= 2) {
    const cs = Math.round(Math.max(96, Math.min(150, w * .38, s * 2))), ry = h / 2 - s / 2 - GAP - LH - 2;
    for (const off of [.5, 0]) for (const wide of [1, .9]) for (const line of [-20, 20, -70]) {
      const rx = Math.min(w / 2 - 48, ry * 1.5) * wide, y1 = Math.min(ry, rx * 1.7);
      const nodes = ring(items.length, rx, y1, off).map(([x, y], i) => ({ x: w / 2 + x, y: h / 2 + y, s: Math.round(s * items[i].k), lw: lw[i], up: y < line }));
      const r = room(nodes, w, h, cs);
      if (!best || r > best.r) best = { nodes, cs, r };
      if (r >= 6) return { nodes, cs, r };
    }
  }
  return best;
}
