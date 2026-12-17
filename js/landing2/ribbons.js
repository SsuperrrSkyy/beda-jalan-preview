// Two ribbons (teal = IPA, gold = IPS) that fly in from the sides as the students move together: each wraps its
// own student, then the two braid together where their backs meet and rise into the light.
// Drawn with Canvas 2D on two canvases: segments that pass behind the students go to `back` (under the characters canvas), segments in front go to `front` (over it).
const RIBBONS = [
  { from: -1, base: [46, 181, 192], light: [190, 250, 246], dark: [16, 104, 118], ry: 1.0, dy: -0.04, twist: 0.021, speed: 1.15 },
  { from: +1, base: [243, 181, 74], light: [255, 243, 200], dark: [168, 102, 30], ry: 0.82, dy: 0.07, twist: 0.018, speed: -0.95 },
];
const rgba = (r, g, b, a) => `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`;
const rgbaArr = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`;

const N_CTRL = 15;
const PER_SEG = 16;
const MAX_PTS = (N_CTRL - 1) * PER_SEG + 1;
const GLOW_SCALE = 0.35;
const MAX_PX = 2_200_000;

// Catmull-Rom through control points written into pre-allocated typed arrays (zero per-frame GC).
function splineInto(cx, cy, cd, nCtrl, outX, outY, outD) {
  let out = 0;
  const last = nCtrl - 1;
  for (let i = 0; i < last; i++) {
    const i0 = i > 0 ? i - 1 : 0;
    const i1 = i;
    const i2 = i + 1;
    const i3 = i + 2 < nCtrl ? i + 2 : last;
    const x0 = cx[i0], x1 = cx[i1], x2 = cx[i2], x3 = cx[i3];
    const y0 = cy[i0], y1 = cy[i1], y2 = cy[i2], y3 = cy[i3];
    const d1 = cd[i1], dd = cd[i2] - d1;
    const ax = 2 * x1, bx = -x0 + x2, cx2 = 2 * x0 - 5 * x1 + 4 * x2 - x3, dx = -x0 + 3 * x1 - 3 * x2 + x3;
    const ay = 2 * y1, by = -y0 + y2, cy2 = 2 * y0 - 5 * y1 + 4 * y2 - y3, dy = -y0 + 3 * y1 - 3 * y2 + y3;
    for (let k = 0; k < PER_SEG; k++) {
      const t = k / PER_SEG, t2 = t * t, t3 = t2 * t;
      outX[out] = 0.5 * (ax + bx * t + cx2 * t2 + dx * t3);
      outY[out] = 0.5 * (ay + by * t + cy2 * t2 + dy * t3);
      outD[out] = d1 + dd * t;
      out++;
    }
  }
  outX[out] = cx[last];
  outY[out] = cy[last];
  outD[out] = cd[last];
  return out + 1;
}

export function createRibbons({ back, front }) {
  const cb = back.getContext('2d'), cf = front.getContext('2d');
  // Small offscreen canvas for smooth Gaussian ribbon glow without full-res shadowBlur stalls
  const glowCv = document.createElement('canvas');
  glowCv.width = glowCv.height = 1;
  const cg = glowCv.getContext('2d');
  const st = { W: 1, H: 1, dpr: 1, hidden: false, hasInk: false, needsResize: true, resizeRaf: 0 };
  const prevRect = { x: 0, y: 0, w: 0, h: 0 };

  // Pre-allocated work buffers (reused across both ribbons and all frames)
  const ctrlX = new Float32Array(N_CTRL), ctrlY = new Float32Array(N_CTRL), ctrlD = new Float32Array(N_CTRL);
  const spX = new Float32Array(MAX_PTS), spY = new Float32Array(MAX_PTS), spD = new Float32Array(MAX_PTS);
  const arcL = new Float32Array(MAX_PTS);
  const totalSlots = RIBBONS.length * MAX_PTS;
  const ptX = new Float32Array(totalSlots), ptY = new Float32Array(totalSlots), ptD = new Float32Array(totalSlots);
  const ptS = new Float32Array(totalSlots), ptNx = new Float32Array(totalSlots), ptNy = new Float32Array(totalSlots);
  const nPtsArr = [0, 0];
  const headsArr = [0, 0];

  function applySize(rw, rh) {
    if (st.hidden) { st.needsResize = true; return; }
    const W = Math.max(2, rw), H = Math.max(2, rh);
    const baseDpr = Math.min(devicePixelRatio || 1, 1.5);
    const dpr = Math.min(baseDpr, Math.sqrt(MAX_PX / (W * H)));
    const w = Math.max(2, Math.round(W * dpr)), h = Math.max(2, Math.round(H * dpr));
    if (back.width !== w || back.height !== h) { back.width = w; back.height = h; st.hasInk = false; prevRect.w = prevRect.h = 0; }
    if (front.width !== w || front.height !== h) { front.width = w; front.height = h; st.hasInk = false; prevRect.w = prevRect.h = 0; }
    const gw = Math.max(2, Math.round(W * GLOW_SCALE)), gh = Math.max(2, Math.round(H * GLOW_SCALE));
    if (glowCv.width !== gw || glowCv.height !== gh) { glowCv.width = gw; glowCv.height = gh; }
    st.W = W; st.H = H; st.dpr = dpr; st.needsResize = false;
  }

  function resize(rect) {
    if (st.hidden) { st.needsResize = true; return; }
    const r = rect && rect.width > 0 && rect.height > 0 ? rect : back.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) applySize(r.width, r.height);
  }

  const ro = new ResizeObserver((entries) => {
    const cr = entries[entries.length - 1]?.contentRect;
    if (st.hidden) { st.needsResize = true; return; }
    if (st.resizeRaf) return;
    st.resizeRaf = requestAnimationFrame(() => {
      st.resizeRaf = 0;
      if (!st.hidden) resize(cr);
    });
  });
  ro.observe(back);
  resize();

  function setHidden(on) {
    const h = !!on;
    if (h === st.hidden) return;
    st.hidden = h;
    if (h) {
      if (st.resizeRaf) { cancelAnimationFrame(st.resizeRaf); st.resizeRaf = 0; }
      back.width = back.height = 1;
      front.width = front.height = 1;
      glowCv.width = glowCv.height = 1;
      st.hasInk = false;
      prevRect.w = prevRect.h = 0;
      st.needsResize = true;
    } else {
      resize();
    }
  }

  // Fill pre-allocated control point arrays for one ribbon and sample Catmull-Rom spline into spX/spY/spD.
  function samplePath(rb, bodies) {
    const { boy, girl } = bodies;
    const s = rb.from, own = s < 0 ? boy : girl;
    const Xx = (boy.back + girl.back) * 0.5, Xy = (boy.chest.y + girl.chest.y) * 0.5;
    const R = Math.max(boy.height, girl.height);
    const cx = own.chest.x, cy = own.chest.y, r = own.halfW * 1.3, ry = R * 0.06 * rb.ry;
    const out = cx + s * r, inn = cx - s * r;
    const W = st.W, b = R * 0.032, f = s < 0 ? 1 : 0;
    let i = 0;
    const set = (x, y, d) => { ctrlX[i] = x; ctrlY[i] = y; ctrlD[i] = d; i++; };
    set(s < 0 ? -0.12 * W : 1.12 * W, cy + R * 0.28, 1);
    set(out + s * r * 1.3, cy + R * 0.13, 1);
    set(out, cy + ry, 0.8);
    set(cx, cy + ry * 1.3, 1);
    set(inn, cy + ry * 0.4, 0.55);
    set(cx, cy - ry * 0.3, 0);
    set(out, cy - ry * 0.7, 0.4);
    set(cx, cy - ry * 1.2, 1);
    set(Xx + s * b * 1.2, Xy - R * 0.05, 0.8);
    set(Xx - s * b, Xy - R * 0.11, f);
    set(Xx + s * b, Xy - R * 0.17, 1 - f);
    set(Xx - s * b * 0.8, Xy - R * 0.23, f);
    set(Xx + s * b * 0.55, Xy - R * 0.29, 1 - f);
    set(Xx - s * b * 0.25, Xy - R * 0.34, f);
    set(Xx, Xy - R * 0.38, 0.5);
    return splineInto(ctrlX, ctrlY, ctrlD, i, spX, spY, spD);
  }

  function clearDirty() {
    cb.setTransform(1, 0, 0, 1, 0, 0);
    cf.setTransform(1, 0, 0, 1, 0, 0);
    if (prevRect.w > 0 && prevRect.h > 0) {
      cb.clearRect(prevRect.x, prevRect.y, prevRect.w, prevRect.h);
      cf.clearRect(prevRect.x, prevRect.y, prevRect.w, prevRect.h);
    } else {
      cb.clearRect(0, 0, back.width, back.height);
      cf.clearRect(0, 0, front.width, front.height);
    }
  }

  // progress 0..1 reveals the ribbon from its entry end; light brightens it; fade 0..1 hides it in the flash
  function draw(t, { progress = 0, light = 0, fade = 0, bodies } = {}) {
    if (st.hidden) return;
    if (st.needsResize) resize();
    if (!bodies || progress <= 0.001 || fade >= 0.999) {
      if (st.hasInk) { clearDirty(); st.hasInk = false; prevRect.w = prevRect.h = 0; }
      return;
    }

    const alpha = 1 - fade;
    const width = Math.max(9, Math.min(22, bodies.boy.height * 0.03));

    // Step 1: compute both ribbons' fluttered paths + combined bounding box
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (let ri = 0; ri < RIBBONS.length; ri++) {
      const rb = RIBBONS[ri];
      const off = ri * MAX_PTS;
      const spN = samplePath(rb, bodies);
      arcL[0] = 0;
      for (let i = 1; i < spN; i++) arcL[i] = arcL[i - 1] + Math.hypot(spX[i] - spX[i - 1], spY[i] - spY[i - 1]);
      const total = arcL[spN - 1], head = total * Math.min(1, progress * 1.02);
      headsArr[ri] = head;

      let nPts = 0;
      for (let i = 0; i < spN && arcL[i] <= head; i++) {
        const ia = i > 0 ? i - 1 : 0, ib = i + 1 < spN ? i + 1 : spN - 1;
        let nx = -(spY[ib] - spY[ia]), ny = spX[ib] - spX[ia];
        const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
        const sVal = arcL[i];
        const wave = Math.sin(sVal * 0.008 - t * 1.8 * rb.speed) * width * 0.45;
        const px = spX[i] + nx * wave, py = spY[i] + ny * wave;
        const idx = off + nPts;
        ptX[idx] = px; ptY[idx] = py; ptD[idx] = spD[i];
        ptS[idx] = sVal; ptNx[idx] = nx; ptNy[idx] = ny;
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
        nPts++;
      }
      nPtsArr[ri] = nPts;
    }

    if (nPtsArr[0] < 2 && nPtsArr[1] < 2) {
      if (st.hasInk) { clearDirty(); st.hasInk = false; prevRect.w = prevRect.h = 0; }
      return;
    }

    const { dpr } = st;
    if (st.hasInk) clearDirty();
    cb.setTransform(dpr, 0, 0, dpr, 0, 0);
    cf.setTransform(dpr, 0, 0, dpr, 0, 0);
    st.hasInk = true;

    const pad = Math.ceil(width * 2 + 56);
    const dx0 = Math.max(0, Math.floor(minX - pad));
    const dy0 = Math.max(0, Math.floor(minY - pad));
    const dx1 = Math.min(st.W, Math.ceil(maxX + pad));
    const dy1 = Math.min(st.H, Math.ceil(maxY + pad));

    // Step 2: batched 2-pass offscreen Gaussian glow (back & front), blitting ONLY the dirty sub-rect
    const gw = glowCv.width, gh = glowCv.height;
    const sx = gw / st.W, sy = gh / st.H;
    const blurPx = 18 * (1 + light) * (GLOW_SCALE / 1.6);
    const gx0 = Math.max(0, Math.floor(dx0 * sx) - 2);
    const gy0 = Math.max(0, Math.floor(dy0 * sy) - 2);
    const gx1 = Math.min(gw, Math.ceil(dx1 * sx) + 2);
    const gy1 = Math.min(gh, Math.ceil(dy1 * sy) + 2);
    const gsw = gx1 - gx0, gsh = gy1 - gy0;
    const cdx = gx0 / sx, cdy = gy0 / sy, cdw = gsw / sx, cdh = gsh / sy;

    // Store backing-store dirty rect strictly enclosing the full glow sub-rect + quads + sparkles
    const bx0 = Math.max(0, Math.floor(Math.min(dx0, cdx) * dpr) - 2);
    const by0 = Math.max(0, Math.floor(Math.min(dy0, cdy) * dpr) - 2);
    const bx1 = Math.min(back.width, Math.ceil(Math.max(dx1, cdx + cdw) * dpr) + 2);
    const by1 = Math.min(back.height, Math.ceil(Math.max(dy1, cdy + cdh) * dpr) + 2);
    prevRect.x = bx0; prevRect.y = by0;
    prevRect.w = Math.max(0, bx1 - bx0); prevRect.h = Math.max(0, by1 - by0);

    if (gsw > 0 && gsh > 0) {
      for (let pass = 0; pass < 2; pass++) {
        const ctx = pass === 0 ? cb : cf;
        const isFront = pass === 1;
        cg.setTransform(1, 0, 0, 1, 0, 0);
        cg.clearRect(0, 0, gw, gh);
        cg.save();
        cg.setTransform(sx, 0, 0, sy, 0, 0);
        cg.globalCompositeOperation = 'lighter';
        cg.lineCap = 'round';
        cg.lineJoin = 'round';
        cg.shadowBlur = blurPx;
        cg.lineWidth = width * 1.6;
        let anySeg = 0;
        for (let ri = 0; ri < RIBBONS.length; ri++) {
          const nPts = nPtsArr[ri];
          if (nPts < 2) continue;
          const rb = RIBBONS[ri], off = ri * MAX_PTS;
          cg.shadowColor = rgbaArr(rb.base, 0.55 * alpha);
          cg.strokeStyle = rgbaArr(rb.light, (0.10 + 0.25 * light) * alpha);
          cg.beginPath();
          let on = false, segCount = 0;
          for (let i = 0; i < nPts; i++) {
            const idx = off + i;
            const f = ptD[idx] > 0.5;
            if (f === isFront) {
              if (on) { cg.lineTo(ptX[idx], ptY[idx]); segCount++; }
              else cg.moveTo(ptX[idx], ptY[idx]);
              on = true;
            } else on = false;
          }
          if (segCount > 0) { cg.stroke(); anySeg += segCount; }
        }
        cg.restore();
        if (anySeg > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(glowCv, gx0, gy0, gsw, gsh, cdx, cdy, cdw, cdh);
          ctx.restore();
        }
      }
    }

    // Step 3: ribbon body quads + chasing sparkles
    for (let ri = 0; ri < RIBBONS.length; ri++) {
      const nPts = nPtsArr[ri];
      if (nPts < 2) continue;
      const rb = RIBBONS[ri], off = ri * MAX_PTS, head = headsArr[ri];
      const base = rb.base, lgt = rb.light, drk = rb.dark;
      const twist = rb.twist, phaseT = t * 1.3 * rb.speed, lk = light * 0.5;
      for (let i = 0; i < nPts - 1; i++) {
        const idx = off + i, idx1 = idx + 1;
        const isFront = ptD[idx] > 0.5;
        const ctx = isFront ? cf : cb;
        const s0 = ptS[idx], s1 = ptS[idx1];
        const phi0 = s0 * twist + phaseT, phi1 = s1 * twist + phaseT;
        const t0 = Math.min(1, s0 / 60, (head - s0) / 45 + 0.15);
        const t1 = Math.min(1, s1 / 60, (head - s1) / 45 + 0.15);
        const w0 = width * (0.22 + 0.78 * Math.abs(Math.cos(phi0))) * t0 * 0.5;
        const w1 = width * (0.22 + 0.78 * Math.abs(Math.cos(phi1))) * t1 * 0.5;
        const face = Math.cos((phi0 + phi1) * 0.5);
        const shade = 0.5 + 0.5 * Math.abs(face);
        let cr, cgC, cbC;
        if (face > 0) {
          const m = shade * shade * shade * 0.8;
          cr = base[0] + (lgt[0] - base[0]) * m;
          cgC = base[1] + (lgt[1] - base[1]) * m;
          cbC = base[2] + (lgt[2] - base[2]) * m;
        } else {
          const m = shade * 0.7;
          cr = drk[0] + (base[0] - drk[0]) * m;
          cgC = drk[1] + (base[1] - drk[1]) * m;
          cbC = drk[2] + (base[2] - drk[2]) * m;
        }
        if (lk > 0) {
          cr += (lgt[0] - cr) * lk;
          cgC += (lgt[1] - cgC) * lk;
          cbC += (lgt[2] - cbC) * lk;
        }
        ctx.fillStyle = rgba(cr, cgC, cbC, alpha * (isFront ? 1 : 0.92));
        const x0 = ptX[idx], y0 = ptY[idx], nx0 = ptNx[idx] * w0, ny0 = ptNy[idx] * w0;
        const x1 = ptX[idx1], y1 = ptY[idx1], nx1 = ptNx[idx1] * w1, ny1 = ptNy[idx1] * w1;
        ctx.beginPath();
        ctx.moveTo(x0 + nx0, y0 + ny0);
        ctx.lineTo(x1 + nx1, y1 + ny1);
        ctx.lineTo(x1 - nx1, y1 - ny1);
        ctx.lineTo(x0 - nx0, y0 - ny0);
        ctx.closePath();
        ctx.fill();
      }

      // A few sparkles chasing the leading end
      const tipIdx = off + nPts - 1;
      cf.save(); cf.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 5; k++) {
        const j = off + Math.max(0, nPts - 1 - k * 5);
        const tw = 0.5 + 0.5 * Math.sin(t * 6 + k * 1.7);
        const rad = (2 + 2.5 * tw) * (1 - k * 0.15);
        cf.fillStyle = rgbaArr(lgt, 0.75 * tw * alpha * (progress < 1 ? 1 : 0.4));
        cf.beginPath();
        cf.arc(ptX[j] + Math.sin(t * 3 + k) * 6, ptY[j] + Math.cos(t * 2.5 + k) * 6, rad, 0, Math.PI * 2);
        cf.fill();
      }
      if (progress < 1) {
        cf.fillStyle = rgbaArr(lgt, 0.9 * alpha);
        cf.beginPath();
        cf.arc(ptX[tipIdx], ptY[tipIdx], width * 0.45, 0, Math.PI * 2);
        cf.fill();
      }
      cf.restore();
    }
  }

  function dispose() {
    ro.disconnect();
    if (st.resizeRaf) { cancelAnimationFrame(st.resizeRaf); st.resizeRaf = 0; }
    glowCv.width = glowCv.height = 1;
  }

  return { draw, resize, setHidden, dispose };
}
