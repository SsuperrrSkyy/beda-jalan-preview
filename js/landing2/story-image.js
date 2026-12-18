// The Peta Minat as a 1080x1920 Instagram Story image, drawn on a canvas in the browser.
// Nothing is uploaded: the image only leaves the device when the reader shares or saves it.
// Layout keeps the important parts inside Instagram's safe area (about 250 px free at the top and bottom).
import { STRENGTHS, TYPES } from './quiz-data.js?v=2c99297a89';
import { ICONS, COLORS, radius, corner, labelLines } from './hexagon.js?v=2c99297a89';

const W = 1080, H = 1920;
const ASSET = 'assets/img/result/';
const FONTS = ['800 150px Inter', '700 30px Inter', '600 30px Inter', '700 90px Caveat'];
const INK = '#1c1640';
// where the figures are in the chibi renders, as fractions of the image height: [highest head top, lowest stand bottom]
// (printed by tools/result_assets.py chibi; the same for every profession)
const FRAME = { cowok: [0.082, 0.929], cewek: [0.124, 0.929], berdua: [0.197, 0.85] };
const PLATE = { st: '#0f6f78', sh: '#a2560a', dd: '#b23f5e' };   // the profession's ink on the nameplate
// title fills: the hero's IPA (teal) and IPS (gold) word gradients, both for Dua Dunia
const TITLE = {
  st: ['#ffffff', '#cdf8fb', '#6fe0e8', '#2EB5C0'],
  sh: ['#ffffff', '#ffeab8', '#ffb98c', '#f27aa4'],
};

const cache = new Map();
function img(src) {
  if (!cache.has(src)) {
    cache.set(src, new Promise((res, rej) => {
      const i = new Image();
      i.decoding = 'async';
      i.onload = () => res(i);
      i.onerror = () => { cache.delete(src); rej(new Error('image ' + src)); };
      i.src = src;
    }));
  }
  return cache.get(src);
}
// start the downloads early (the sheet calls this when the Peta Minat opens and when its photo changes)
export function preloadStory(avatar, prof) {
  img(ASSET + 'sky-story.webp').catch(() => {});
  if (prof) img(ASSET + `chibi-${prof}-${avatar}.webp`).catch(() => {});
}

function rounded(x, cx, y, w, h, r) {
  x.beginPath();
  if (x.roundRect) x.roundRect(cx, y, w, h, r);
  else { x.moveTo(cx + r, y); x.arcTo(cx + w, y, cx + w, y + h, r); x.arcTo(cx + w, y + h, cx, y + h, r); x.arcTo(cx, y + h, cx, y, r); x.arcTo(cx, y, cx + w, y, r); x.closePath(); }
}
// letter-spaced text for the small caps lines (canvas letterSpacing is not everywhere yet)
function spaced(x, text, cx, y, track, align = 'center') {
  const chars = [...text], widths = chars.map((c) => x.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
  let px = align === 'center' ? cx - total / 2 : align === 'right' ? cx - total : cx;
  const keep = x.textAlign; x.textAlign = 'left';
  chars.forEach((c, i) => { x.fillText(c, px, y); px += widths[i] + track; });
  x.textAlign = keep;
  return total;
}
function fit(x, text, font, size, maxW) {
  let s = size;
  for (; s > 20; s -= 2) { x.font = font.replace('{s}', s); if (x.measureText(text).width <= maxW) break; }
  return s;
}
function clip(x, text, maxW) {
  if (x.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && x.measureText(t + '…').width > maxW) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}
// frosted glass: the pixels under the card, blurred by halving down and doubling back up (works in every browser)
function frost(x, cx, y, w, h, r) {
  const m = 48, sx = Math.max(0, cx - m), sy = Math.max(0, y - m), sw = Math.min(W, cx + w + m) - sx, sh = Math.min(H, y + h + m) - sy;
  let src = x.canvas, srcW = sw, srcH = sh, ox = sx, oy = sy;
  const steps = [];
  for (let k = 0; k < 5; k++) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(srcW / 2)); c.height = Math.max(1, Math.round(srcH / 2));
    const cx2 = c.getContext('2d'); cx2.imageSmoothingQuality = 'high';
    cx2.drawImage(src, ox, oy, srcW, srcH, 0, 0, c.width, c.height);
    steps.push(c); src = c; srcW = c.width; srcH = c.height; ox = 0; oy = 0;
  }
  for (let k = steps.length - 2; k >= 0; k--) {
    const c = steps[k], cx2 = c.getContext('2d');
    cx2.imageSmoothingQuality = 'high';
    cx2.drawImage(steps[k + 1], 0, 0, c.width, c.height);
  }
  x.save();
  rounded(x, cx, y, w, h, r); x.clip();
  x.imageSmoothingQuality = 'high';
  x.drawImage(steps[0], sx, sy, sw, sh);
  x.restore();
  for (const sc of steps) { sc.width = 0; sc.height = 0; }
}
function badge(x, id, side, bx, by, br) {
  x.save();
  x.shadowColor = 'rgba(16, 10, 50, .35)'; x.shadowBlur = 14;
  x.beginPath(); x.arc(bx, by, br, 0, Math.PI * 2); x.fillStyle = COLORS[side]; x.fill();
  x.restore();
  x.beginPath(); x.arc(bx, by, br, 0, Math.PI * 2); x.lineWidth = 2.5; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
  x.save();
  const k = (br * 1.18) / 24;
  x.translate(bx - 12 * k, by - 12 * k); x.scale(k, k);
  x.lineWidth = 2.1; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#fff';
  x.stroke(new Path2D(ICONS[id]));
  x.restore();
}

const yieldFrame = () => (document.hidden ? Promise.resolve() : new Promise((r) => requestAnimationFrame(r)));

// type: st | sh | dd; values/top/st: from scoreProfile(); name: '' hides it; avatar: berdua | cowok | cewek
// prof/profName: the chibi's profession (PROFESI id and name); link: what to print as the address;
// label: an extra line at the bottom (the preview's "prototipe" note)
export async function renderStory({ type, values, top, st, name = '', avatar = 'berdua', prof, profName, link = '', label = '' }) {
  await Promise.all(FONTS.map((f) => document.fonts.load(f).catch(() => {})));
  const [sky, fig] = await Promise.all([img(ASSET + 'sky-story.webp'), img(ASSET + `chibi-${prof}-${avatar}.webp`)]);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.textBaseline = 'alphabetic';

  // ---- sky, a soft colour wash for the type, and a dark top so the title reads over the sun's ray
  x.drawImage(sky, 0, 0, W, H);
  const wash = (cx, cy, r, col, a) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0));
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  };
  x.save(); x.globalCompositeOperation = 'soft-light';
  if (type !== 'sh') wash(type === 'dd' ? 180 : 540, 980, 820, 'rgba(46,181,192,A)', 0.9);
  if (type !== 'st') wash(type === 'dd' ? 900 : 540, 980, 820, 'rgba(242,165,58,A)', 0.9);
  x.restore();
  let g = x.createLinearGradient(0, 0, 0, 900);
  g.addColorStop(0, 'rgba(14,10,52,.78)'); g.addColorStop(0.45, 'rgba(18,12,64,.5)'); g.addColorStop(1, 'rgba(18,12,64,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, 900);
  g = x.createLinearGradient(0, 1500, 0, H);
  g.addColorStop(0, 'rgba(30,14,60,0)'); g.addColorStop(1, 'rgba(30,14,60,.55)');
  x.fillStyle = g; x.fillRect(0, 1500, W, H - 1500);

  // the glass card (drawn later) and a warm light behind where the chibi will stand
  const CX = 52, CY = 1150, CW = W - 104, CH = 500, CR = 46;
  wash(540, 880, 560, 'rgba(255,240,214,A)', 0.5);

  // ---- title block
  x.textAlign = 'center';
  x.fillStyle = 'rgba(255,255,255,.84)';
  x.font = '700 25px Inter';
  spaced(x, 'BEDA JALAN, SATU TUJUAN', W / 2, 150, 5);
  x.fillStyle = '#fff';
  x.font = '700 29px Inter';
  const who = name ? `PETA MINAT ${name.toLocaleUpperCase('id-ID')}` : 'PETA MINATKU';
  const tw = spaced(x, clip(x, who, 760), W / 2, 232, 6);
  x.fillStyle = 'rgba(255,255,255,.5)';
  x.fillRect(W / 2 - tw / 2 - 70, 222, 46, 2); x.fillRect(W / 2 + tw / 2 + 24, 222, 46, 2);

  x.save();
  x.translate(W / 2, 318); x.rotate(-0.04);
  x.font = '700 88px Caveat'; x.fillStyle = '#fff';
  x.shadowColor = 'rgba(20,10,70,.45)'; x.shadowBlur = 18;
  x.fillText('Penjelajah', 0, 0);
  x.restore();

  const tname = TYPES[type].name;
  const ts = fit(x, tname, '800 {s}px Inter', 158, 940);
  x.font = `800 ${ts}px Inter`;
  const ty = 318 + 22 + ts * 0.78;
  const tW = x.measureText(tname).width;
  if (type === 'dd') {
    g = x.createLinearGradient(W / 2 - tW / 2, 0, W / 2 + tW / 2, 0);
    g.addColorStop(0, '#7fe6ee'); g.addColorStop(0.48, '#ffffff'); g.addColorStop(1, '#ffc38f');
  } else {
    g = x.createLinearGradient(0, ty - ts * 0.78, 0, ty + ts * 0.05);
    TITLE[type].forEach((col, i, a) => g.addColorStop(i / (a.length - 1), col));
  }
  x.save();
  x.shadowColor = 'rgba(20,10,72,.55)'; x.shadowBlur = 34; x.shadowOffsetY = 6;
  x.fillStyle = g;
  if ('letterSpacing' in x) x.letterSpacing = '-4px';
  x.fillText(tname, W / 2, ty);
  x.restore();

  // ---- lean bar (IPA share from the left, IPS from the right, the marker where they meet)
  const pst = Math.round(st * 100), psh = 100 - pst;
  const LW = 470, LX = W / 2 - LW / 2, LY = ty + 66;
  x.save();
  x.shadowColor = 'rgba(20,10,60,.5)'; x.shadowBlur = 14;
  x.font = '800 31px Inter'; x.fillStyle = '#fff';
  x.textAlign = 'right'; x.fillText(`IPA ${pst}%`, LX - 26, LY + 11);
  x.textAlign = 'left'; x.fillText(`${psh}% IPS`, LX + LW + 26, LY + 11);
  x.restore();
  x.save();
  rounded(x, LX, LY - 8, LW, 16, 8); x.clip();
  x.fillStyle = COLORS.st; x.fillRect(LX, LY - 8, LW * st, 16);
  x.fillStyle = COLORS.sh; x.fillRect(LX + LW * st, LY - 8, LW * (1 - st), 16);
  x.restore();
  rounded(x, LX, LY - 8, LW, 16, 8); x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.55)'; x.stroke();
  const mx = LX + LW * st;
  x.save(); x.shadowColor = 'rgba(20,10,60,.45)'; x.shadowBlur = 12;
  x.beginPath(); x.arc(mx, LY, 16, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
  x.restore();
  x.beginPath(); x.arc(mx, LY, 7, 0, Math.PI * 2); x.fillStyle = INK; x.fill();

  // ---- glass card with the hexagon (yield around frost() so 1080x1920 draw never creates a >50ms Long Task)
  await yieldFrame();
  x.save();
  x.shadowColor = 'rgba(24,10,64,.38)'; x.shadowBlur = 70; x.shadowOffsetY = 24;
  rounded(x, CX, CY, CW, CH, CR); x.fillStyle = 'rgba(40,24,90,.2)'; x.fill();
  x.restore();
  frost(x, CX, CY, CW, CH, CR);
  await yieldFrame();
  x.save();
  rounded(x, CX, CY, CW, CH, CR); x.clip();
  g = x.createLinearGradient(0, CY, 0, CY + CH);
  g.addColorStop(0, 'rgba(255,255,255,.24)'); g.addColorStop(1, 'rgba(255,255,255,.08)');
  x.fillStyle = g; x.fillRect(CX, CY, CW, CH);
  x.fillStyle = 'rgba(28,18,70,.2)'; x.fillRect(CX, CY, CW, CH);
  x.restore();
  rounded(x, CX + 1, CY + 1, CW - 2, CH - 2, CR - 1);
  g = x.createLinearGradient(CX, CY, CX + CW, CY + CH);
  g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(0.5, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,.5)');
  x.lineWidth = 2.5; x.strokeStyle = g; x.stroke();

  // ---- the chibi on its stand, standing on the card's top edge, head under the lean bar; a nameplate on the stand
  const [ft, fb] = FRAME[avatar] || FRAME.berdua;
  const headTop = LY + 46, foot = CY - 4;
  const ih = (foot - headTop) / (fb - ft), iw = ih * fig.width / fig.height;
  const sw = avatar === 'berdua' ? iw * 0.44 : iw * 0.27;                  // half the stand's width, for its shadow
  x.save();                                       // a soft contact shadow: only the blurred shadow of an off-canvas shape lands
  x.shadowColor = 'rgba(28,12,70,.45)'; x.shadowBlur = 26; x.shadowOffsetY = 4000;
  x.beginPath(); x.ellipse(W / 2, foot - 6 - 4000, sw, 20, 0, 0, Math.PI * 2); x.fillStyle = '#000'; x.fill();
  x.restore();
  x.drawImage(fig, (W - iw) / 2, foot - fb * ih, iw, ih);

  x.font = '800 36px Inter';
  const plateName = clip(x, (name || 'Aku').trim(), 330), ink = PLATE[type];
  let ps = 36, pw = 0;
  const parts = () => [[`${plateName} `, `800 ${ps}px Inter`, INK], ['versi ', `500 ${ps}px Inter`, '#5a5478'], [profName, `800 ${ps}px Inter`, ink]];
  for (; ps > 24; ps -= 2) {
    pw = parts().reduce((sum, [t, f]) => { x.font = f; return sum + x.measureText(t).width; }, 0);
    if (pw <= 820) break;
  }
  const PH = ps + 30, PW = pw + 64, PX = W / 2 - PW / 2, PY = foot - 30;
  x.save();
  x.shadowColor = 'rgba(24,10,64,.45)'; x.shadowBlur = 24; x.shadowOffsetY = 8;
  rounded(x, PX, PY, PW, PH, PH / 2); x.fillStyle = '#fffdf8'; x.fill();
  x.restore();
  g = x.createLinearGradient(PX, 0, PX + PW, 0);
  if (type === 'sh') { g.addColorStop(0, COLORS.sh); g.addColorStop(1, '#ffcf7a'); }
  else if (type === 'st') { g.addColorStop(0, COLORS.st); g.addColorStop(1, '#7fe6ee'); }
  else { g.addColorStop(0, COLORS.st); g.addColorStop(1, COLORS.sh); }
  rounded(x, PX + 2, PY + 2, PW - 4, PH - 4, PH / 2 - 2); x.lineWidth = 4; x.strokeStyle = g; x.stroke();
  x.textAlign = 'left';
  let px = PX + 32;
  for (const [t, f, c] of parts()) { x.font = f; x.fillStyle = c; x.fillText(t, px, PY + PH / 2 + ps * 0.36); px += x.measureText(t).width; }

  x.textAlign = 'center'; x.font = '700 23px Inter'; x.fillStyle = 'rgba(255,255,255,.8)';
  spaced(x, 'HEXAGON KEKUATANKU', W / 2, CY + 74, 4.5);

  const HX = W / 2 - 14, HY = CY + 292, R = 118, BR = 25;
  x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.28)';
  for (const k of [1 / 3, 2 / 3, 1]) {
    x.beginPath();
    STRENGTHS.forEach((_, i) => { const [px, py] = corner(i, R * k); i ? x.lineTo(HX + px, HY + py) : x.moveTo(HX + px, HY + py); });
    x.closePath(); x.stroke();
  }
  x.strokeStyle = 'rgba(255,255,255,.18)';
  STRENGTHS.forEach((_, i) => { const [px, py] = corner(i, R); x.beginPath(); x.moveTo(HX, HY); x.lineTo(HX + px, HY + py); x.stroke(); });
  const P = values.map((v, i) => { const [px, py] = corner(i, R * radius(v)); return [HX + px, HY + py]; });
  x.save();
  x.globalAlpha = 0.88;
  P.forEach((p, i) => {
    const q = P[(i + 1) % 6], lg = x.createLinearGradient(p[0], p[1], q[0], q[1]);
    lg.addColorStop(0, COLORS[STRENGTHS[i].side]); lg.addColorStop(1, COLORS[STRENGTHS[(i + 1) % 6].side]);
    x.beginPath(); x.moveTo(HX, HY); x.lineTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.closePath();
    x.fillStyle = lg; x.fill();
    x.lineWidth = 1; x.strokeStyle = lg; x.stroke();          // close the hairline seams between wedges
  });
  x.restore();
  x.save();
  x.shadowColor = 'rgba(255,255,255,.7)'; x.shadowBlur = 16;
  x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath();
  x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = '#fff'; x.stroke();
  x.restore();
  P.forEach(([px, py], i) => {
    x.beginPath(); x.arc(px, py, 7.5, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
    x.beginPath(); x.arc(px, py, 4, 0, Math.PI * 2); x.fillStyle = COLORS[STRENGTHS[i].side]; x.fill();
  });
  // corner badges and names; the three that stand out are bright and numbered, the others step back
  const rank = new Map(top.map((i, k) => [i, k + 1]));
  STRENGTHS.forEach((s, i) => {
    const [bx0, by0] = corner(i, R + BR + 12), bx = HX + bx0, by = HY + by0, r = rank.get(i);
    badge(x, s.id, s.side, bx, by, BR);
    if (r) {
      const nx = bx + BR * 0.8, ny = by - BR * 0.8;
      x.save(); x.shadowColor = 'rgba(16,10,50,.35)'; x.shadowBlur = 8;
      x.beginPath(); x.arc(nx, ny, 15, 0, Math.PI * 2); x.fillStyle = '#fff'; x.fill();
      x.restore();
      x.font = '800 20px Inter'; x.textAlign = 'center'; x.fillStyle = INK; x.fillText(String(r), nx, ny + 7);
    }
    const side = i === 3 ? 1 : i === 0 ? 1 : i < 3 ? 1 : -1;   // top and bottom names sit to the right of their badge
    const lines = i === 0 || i === 3 ? [s.name] : labelLines(s.name), lh = 31;
    x.font = r ? '800 28px Inter' : '600 27px Inter';
    x.fillStyle = r ? '#fff' : 'rgba(255,255,255,.66)';
    x.textAlign = side > 0 ? 'left' : 'right';
    const tx = bx + side * (BR + (r && side > 0 ? 20 : 12)), y0 = by + 10 - (lines.length - 1) * lh / 2;
    lines.forEach((l, k) => x.fillText(l, tx, y0 + k * lh));
  });

  // ---- call to action and footer
  x.textAlign = 'center'; x.fillStyle = '#fff';
  x.font = '800 46px Inter';
  x.save(); x.shadowColor = 'rgba(20,10,60,.5)'; x.shadowBlur = 20;
  x.fillText('Kamu tipe apa?', W / 2, 1712);
  x.restore();
  x.font = '600 28px Inter'; x.fillStyle = 'rgba(255,255,255,.92)';
  x.fillText('Tes minat gratis 3 menit', W / 2, 1756);
  if (link) { x.font = '700 28px Inter'; x.fillStyle = '#fff'; x.fillText(link, W / 2, 1795); }
  x.font = '700 24px Inter'; x.fillStyle = 'rgba(255,255,255,.8)';
  x.fillText('#JurusanBukanUkuran', W / 2, 1840);
  if (label) { x.font = '500 20px Inter'; x.fillStyle = 'rgba(255,255,255,.72)'; x.fillText(label, W / 2, 1876); }

  await yieldFrame();
  return pngBlob(c);
}

// PNG keeps the text crisp (Instagram compresses again on upload). Prefer async toBlob to keep the mobile UI
// thread responsive, falling back to synchronous toDataURL if unavailable, and release the 1080x1920 buffer right away.
function pngBlobSync(c) {
  const bin = atob(c.toDataURL('image/png').split(',')[1]), buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return new Blob([buf], { type: 'image/png' });
}
async function pngBlob(c) {
  try {
    if (typeof c.toBlob === 'function') {
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      if (blob) return blob;
    }
    return pngBlobSync(c);
  } finally {
    c.width = 0; c.height = 0;
  }
}
