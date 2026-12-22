// Südtiroler Landschaften für den Kopfbereich, wechseln täglich. Reines SVG, läuft offline.
const trees = (x0, x1, y, h, c, step = 9) => {
  let d = '';
  for (let x = x0; x < x1; x += step) { const k = h * (0.7 + ((x * 37) % 10) / 25); d += `M${x} ${y}l${step / 2 + 1} -${k.toFixed(1)}l${step / 2 + 1} ${k.toFixed(1)}z`; }
  return `<path d="${d}" fill="${c}"/>`;
};
const hut = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><rect x="0" y="-9" width="16" height="9" fill="#7a4a2a"/><path d="M-2 -9 L8 -16 L18 -9Z" fill="#4e2f1c"/><rect x="6" y="-5" width="4" height="5" fill="#3a2414"/></g>`;
const sky = (id, a, b) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="dim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".55" stop-color="#000" stop-opacity="0"/></linearGradient></defs><rect width="400" height="200" fill="url(#${id})"/>`;
const end = '<rect width="400" height="200" fill="url(#dim)"/><path d="M0 200 L0 184 C80 172 150 192 230 180 C300 170 360 186 400 178 L400 200Z" fill="#0f1116"/>';

export const SCENES = [
  ['Villnöß · Geislergruppe', sky('s1', '#6fa7de', '#f8cfa6') +
    '<path d="M140 128 L160 84 L168 96 L180 52 L188 72 L197 38 L205 64 L214 44 L222 70 L232 50 L242 78 L252 58 L262 86 L276 68 L292 100 L320 128Z" fill="#ece0d8"/>' +
    '<path d="M180 52 L188 72 L176 128 L162 128Z M214 44 L222 70 L214 128 L204 128Z M252 58 L262 86 L254 128 L242 128Z" fill="#c2aea8"/>' +
    '<path d="M0 138 C60 112 110 118 160 124 L330 126 C360 116 380 112 400 118 L400 200 L0 200Z" fill="#2f5a34"/>' +
    trees(0, 400, 134, 14, '#24482a', 8) +
    '<path d="M0 168 C80 140 160 146 230 156 C300 166 350 146 400 150 L400 200 L0 200Z" fill="#78b44a"/>' +
    '<path d="M0 182 C100 160 220 170 400 166 L400 200 L0 200Z" fill="#5f9c3a"/>' +
    '<rect x="198" y="146" width="18" height="12" fill="#f7f3ea"/><path d="M196 146 L207 139 L218 146Z" fill="#9a4a33"/><rect x="214" y="130" width="7" height="28" fill="#f7f3ea"/><path d="M213 130 L217.5 112 L222 130Z" fill="#9a4a33"/>' +
    trees(150, 190, 158, 16, '#2c5a2c', 10) + trees(232, 262, 160, 18, '#2c5a2c', 10) + end],
  ['Seiser Alm · Langkofel', sky('s2', '#7fb8ea', '#fde2b6') +
    '<path d="M30 138 L64 74 L80 52 L96 66 L110 40 L128 60 L140 84 L160 78 L180 100 L206 138Z" fill="#ddd2cb"/>' +
    '<path d="M110 40 L128 60 L120 138 L100 138Z M80 52 L96 66 L84 138 L70 138Z" fill="#b8a69f"/>' +
    '<path d="M186 138 L240 86 L304 138Z" fill="#d2c5bd"/><path d="M240 86 L304 138 L262 138Z" fill="#ad9b93"/>' +
    '<path d="M290 140 L312 98 L358 94 L370 82 L384 98 L400 104 L400 142Z" fill="#d6c8be"/>' +
    '<path d="M0 146 C100 130 300 130 400 140 L400 200 L0 200Z" fill="#94c95c"/>' +
    '<path d="M0 170 C120 150 260 156 400 160 L400 200 L0 200Z" fill="#74ad44"/>' +
    hut(70, 150, .8) + hut(232, 148, .7) + hut(300, 168, 1.1) + hut(140, 176, 1.2) +
    trees(10, 50, 168, 20, '#3d6b2e', 11) + trees(340, 390, 166, 22, '#3d6b2e', 11) + end],
  ['Pragser Wildsee', sky('s3', '#86bfec', '#f4d8b2') +
    '<path d="M96 126 L160 58 L178 70 L206 38 L242 80 L300 126Z" fill="#e0d6cf"/><path d="M206 38 L242 80 L226 126 L200 126Z" fill="#b9a8a0"/>' +
    '<path d="M0 150 L0 98 C40 92 80 110 120 128 L140 150Z" fill="#284f2f"/><path d="M400 150 L400 96 C350 92 310 110 280 128 L262 150Z" fill="#284f2f"/>' +
    trees(0, 120, 128, 22, '#1f4226', 9) + trees(282, 400, 128, 22, '#1f4226', 9) +
    '<rect x="0" y="126" width="400" height="56" fill="#22a2a4"/>' +
    '<path d="M96 126 L160 160 L178 154 L206 170 L242 148 L300 126Z" fill="#e0d6cf" opacity=".28"/>' +
    '<path d="M60 140 h280 M90 150 h220 M120 160 h160" stroke="#ffffff" stroke-opacity=".25" stroke-width="1.5"/>' +
    '<rect x="292" y="128" width="26" height="12" fill="#7a4a2a"/><path d="M289 128 L305 119 L321 128Z" fill="#4e2f1c"/>' +
    '<path d="M250 146 h18 l-3 4 h-12z M226 152 h16 l-3 4 h-10z" fill="#6b3f22"/>' + end]
];

export const sceneOfDay = d => SCENES[Math.floor(d / 864e5) % SCENES.length];
