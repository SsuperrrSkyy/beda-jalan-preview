// Hexagon Kekuatanmu: one geometry for the Peta Minat page (SVG on a glass card, hexGlassSVG)
// and the Instagram Story image (canvas, see story-image.js). Corners go clockwise from the top, sides alternating.
import { STRENGTHS } from './quiz-data.js?v=9c46d53e71';

// 24x24 line icons, also used as Path2D on the canvas
export const ICONS = {
  logika: 'M17 5H7.5l5.5 7-5.5 7H17',                                                              // sigma
  komunikasi: 'M4.5 5.5h15v10H10l-4.5 3.5v-3.5h-1.5zM8.5 9.5h7M8.5 12.5h4',                        // speech bubble
  eksperimen: 'M9.5 3.5h5M10.5 3.5v5.5L5.4 17.6A2 2 0 0 0 7.1 20.5h9.8a2 2 0 0 0 1.7-2.9L13.5 9V3.5M7.6 14.5h8.8', // flask
  empati: 'M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z',     // heart
  rancang: 'M9.5 17.5h5M10.5 20.5h3M12 3.5a5.8 5.8 0 0 0-3.4 10.5c.6.5.9 1.1.9 1.9v.6h5v-.6c0-.8.3-1.4.9-1.9A5.8 5.8 0 0 0 12 3.5z', // light bulb
  wawasan: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.3 2.4 3.5 5.2 3.5 8.5s-1.2 6.1-3.5 8.5c-2.3-2.4-3.5-5.2-3.5-8.5s1.2-6.1 3.5-8.5z', // globe
};
export const COLORS = { st: '#2EB5C0', sh: '#F2A53A' };   // the hero's teal (IPA) and gold (IPS)

// the smallest radius drawn: a strength the answers never pointed at still shows as a small corner, not a hole
export const FLOOR = 0.2;
export const radius = (v) => FLOOR + (1 - FLOOR) * Math.max(0, Math.min(1, v));
export function corner(i, r) {
  const a = (-90 + 60 * i) * Math.PI / 180;
  return [r * Math.cos(a), r * Math.sin(a)];
}
// two lines for the longer names ("Merancang" / "Solusi"); "&" stays with the first word
export function labelLines(name) {
  if (name.length <= 10) return [name];
  const w = name.split(' ');
  return w.length === 3 ? [w[0] + ' ' + w[1], w[2]] : [w[0], w.slice(1).join(' ')];
}

const f = (n) => +n.toFixed(1);
const pts = (list) => list.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');

// The Peta Minat page's hexagon, drawn like the Story's (story-image.js) for a glass card over the profession's room:
// faint rings, wedges blending teal and gold, a glowing outline, an icon badge at each corner, the three strongest
// numbered and in bold. Colours and label sizes live in classes (hg-*), so the page can set larger labels on phones and
// the print stylesheet can redraw it in ink on white; result-page.js then fits the viewBox to .hg-all.
export function hexGlassSVG(values, top, { id = 'hg', title = '' } = {}) {
  const R = 90, B = 14;                                    // radius and badge radius, in viewBox units
  const rank = new Map(top.map((i, k) => [i, k + 1]));
  const ring = (k) => `<polygon class="hg-ring" points="${pts(STRENGTHS.map((_, i) => corner(i, R * k)))}"/>`;
  const spokes = STRENGTHS.map((_, i) => { const [x, y] = corner(i, R); return `<line class="hg-spoke" x1="0" y1="0" x2="${f(x)}" y2="${f(y)}"/>`; }).join('');
  const P = values.map((v, i) => corner(i, R * radius(v)));
  const grads = P.map((p, i) => {
    const q = P[(i + 1) % 6];
    return `<linearGradient id="${id}g${i}" gradientUnits="userSpaceOnUse" x1="${f(p[0])}" y1="${f(p[1])}" x2="${f(q[0])}" y2="${f(q[1])}">`
      + `<stop offset="0" stop-color="${COLORS[STRENGTHS[i].side]}"/><stop offset="1" stop-color="${COLORS[STRENGTHS[(i + 1) % 6].side]}"/></linearGradient>`;
  }).join('');
  const wedges = P.map((p, i) => `<polygon points="0,0 ${pts([p, P[(i + 1) % 6]])}" fill="url(#${id}g${i})" stroke="url(#${id}g${i})" stroke-width=".8"/>`).join('');
  const dots = P.map(([x, y], i) => `<circle class="hg-dot" cx="${f(x)}" cy="${f(y)}" r="4.6"/><circle class="hg-dot-in hx-${STRENGTHS[i].side}" cx="${f(x)}" cy="${f(y)}" r="2.4"/>`).join('');
  const k = (B * 1.18) / 24;                               // the 24-unit icons, scaled into the badge
  const corners = STRENGTHS.map((s, i) => {
    const [bx, by] = corner(i, R + B + 9), r = rank.get(i);
    const right = i <= 3;                                  // top, the right side and bottom read to the right of the badge
    const lines = i === 0 || i === 3 ? [s.name] : labelLines(s.name);
    const tx = bx + (right ? 1 : -1) * (B + (r && right ? 13 : 7));
    const first = (0.36 - 0.56 * (lines.length - 1)).toFixed(2);   // em: the lines centred on the badge
    const text = lines.map((l, n) => `<tspan x="${f(tx)}" dy="${n ? '1.12' : first}em">${l.replace('&', '&amp;')}</tspan>`).join('');
    const nx = f(bx + B * 0.78), ny = f(by - B * 0.78);
    const num = r ? `<circle class="hg-rank" cx="${nx}" cy="${ny}" r="8.2"/><text class="hg-rank-n" x="${nx}" y="${ny}" dy=".36em" text-anchor="middle">${r}</text>` : '';
    return `<g class="hg-corner hx-${s.side}${r ? ' is-top' : ''}"><circle class="hg-badge" cx="${f(bx)}" cy="${f(by)}" r="${B}"/>`
      + `<path class="hg-icon" d="${ICONS[s.id]}" transform="translate(${f(bx - 12 * k)} ${f(by - 12 * k)}) scale(${f(k * 100) / 100})"/>`
      + `${num}<text class="hg-name" y="${f(by)}" text-anchor="${right ? 'start' : 'end'}">${text}</text></g>`;
  }).join('');
  return `<svg class="hg" viewBox="-216 -142 432 284" role="img" aria-label="${title}" focusable="false">`
    + `<defs>${grads}<filter id="${id}glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>`
    + `<g class="hg-all"><g class="hg-grid">${ring(1 / 3)}${ring(2 / 3)}${ring(1)}${spokes}</g>`
    + `<g class="hg-shape"><g class="hg-fill">${wedges}</g>`
    + `<polygon class="hg-glow" points="${pts(P)}" filter="url(#${id}glow)"/><polygon class="hg-line" points="${pts(P)}"/>${dots}</g>`
    + `${corners}</g></svg>`;
}
