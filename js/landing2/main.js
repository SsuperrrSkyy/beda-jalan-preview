// Landing v2 glue: dusk sky -> back-to-back characters -> flash -> 3D classroom -> desk paper quiz flow.
import { MOBILE_MQ, heroPose, posterPose, deskPose, projectAll, boardCorners, paperCorners, reprojectMatrix } from '../scene/camera-math.js?v=890a5b553b';
import { createDeskPaper } from './desk-paper.js?v=890a5b553b';
import { createQuiz } from './quiz.js?v=890a5b553b';
import { createResultPage } from './result-page.js?v=890a5b553b';
import { createCheckout } from './checkout.js?v=890a5b553b';
import { recordCheckout } from './submissions.js?v=890a5b553b';
import { createTimeline, clamp01, seg, smooth } from '../landing/timeline.js?v=890a5b553b';
import { initSections } from '../landing/sections.js?v=890a5b553b';
import { initBukti } from './bukti.js?v=890a5b553b';
import { createSkySea } from './sky-sea.js?v=890a5b553b';
import { createRibbons } from './ribbons.js?v=890a5b553b';
import { createSkyLayers } from './sky-layers.js?v=890a5b553b';
import { CTA_LABEL, CTA_MICRO, waLink } from './config.js?v=890a5b553b';

const qs = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const html = document.documentElement;
const hero = $('hero'), stage = $('stage'), poster = $('poster'), posterImg = $('posterImg'), canvasGL = $('gl'), posterDesk = $('posterDesk');
const story = $('story'), storyCover = $('storyCover'), nav = $('nav'), heroText = $('heroText'), tagSmall = $('tagSmall');
const scrollCue = $('scrollCue'), roomLayer = $('roomLayer'), roomVig = $('roomVig'), boardTag = $('boardTag'), deskCta = $('deskCta');
const flash = $('flash'), flashGlow = $('flashGlow'), flashFill = $('flashFill');
const layer = $('sheetLayer'), sheet = $('sheet'), mbar = $('mbar'), manfaat = $('manfaat');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const raf = () => new Promise((r) => requestAnimationFrame(r));

const reducedMotion = qs.get('reduced') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const DOLLY_MS = +qs.get('dur') || 1800;
const rigDebug = qs.get('rig') === '1';
const debugP = qs.has('p') ? +qs.get('p') : null;
const wantedState = qs.get('state') || 'hero';
const S = {
  layers: null, scene: null, c3d: null, hs: null, rb: null, sky: null,
  state: 'story', canvasOn: false, skyOn: false, heroInView: true,
  W: 0, H: 0, opener: null, busy: false, p: 0, cover: 0, covered: false,
  last: performance.now(), t0: performance.now(),
  rbWasActive: false, gone: false, textGone: false, cueGone: false, roomOn: false, flashing: false,
  storyPaused: null, boardPlaced: false, fx: 0, fy: 0, hasFx: false,
};
if (reducedMotion) html.classList.add('reduced');
if (wantedState !== 'hero') hero.classList.add('instant');

function ensureCss(id) {
  const link = $(id);
  if (!link) return Promise.resolve();
  if (link.dataset.loaded === '1' || (link.media === 'all' && link.sheet)) {
    link.media = 'all';
    return Promise.resolve();
  }
  return new Promise((res) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      link.dataset.loaded = '1';
      link.media = 'all';
      res();
    };
    link.addEventListener('load', done, { once: true });
    link.addEventListener('error', done, { once: true });
    link.media = 'all';
    setTimeout(done, 2000);
  });
}

let staticCharsLoaded = false;
function hydrateStaticChars() {
  if (staticCharsLoaded) return;
  staticCharsLoaded = true;
  document.querySelectorAll('.static-chars img[data-src]').forEach((img) => {
    if (!img.getAttribute('src')) img.src = img.dataset.src;
  });
}

let roomPosterLoaded = false;
function hydrateRoomPoster() {
  if (roomPosterLoaded) return;
  roomPosterLoaded = true;
  poster?.querySelectorAll('source[data-srcset]').forEach((s) => {
    if (!s.srcset) s.srcset = s.dataset.srcset;
  });
  if (posterImg && !posterImg.getAttribute('src') && posterImg.dataset.src) {
    posterImg.src = posterImg.dataset.src;
  }
}

const paper = createDeskPaper({ hero, poster: posterDesk, layer, sheet });
// the Peta Minat page covers everything: the classroom, sky, and main rAF stop drawing while it is open
const checkout = createCheckout({
  onSuccess(order) {
    result.markPurchased(order);
    if (wantedState !== 'result') {
      recordCheckout({
        nama: order.nama,
        kelas: order.kelas,
        email: order.email,
        telepon: order.telp,
        pkgName: order.pkgName,
        total: order.total,
        orderId: order.id,
      });
    }
  },
});
const result = createResultPage({
  reduced: reducedMotion,
  onOpen() {
    S.c3d?.setPaused('result', true);
    S.sky?.setPaused('result', true);
    stopTick();
  },
  onClose() {
    S.c3d?.setPaused('result', false);
    S.sky?.setPaused('result', false);
    wakeTick();
  },
  onRetry() { quiz.retry(); },
  onBack() { closePaper(); },
  onCheckout(payload) { checkout.open(payload); },
});
const quiz = createQuiz({ sheet, paper, result, reduced: reducedMotion });

// the Manfaat section slides up over the finished classroom like a sheet of paper (negative margin-top = the tail)
let tailKey = '', tailPx = 0;
const tail = () => {
  const k = innerHeight + html.dataset.mode;
  if (k !== tailKey) { tailKey = k; tailPx = html.dataset.mode === 'poster' ? 0 : Math.max(0, -parseFloat(getComputedStyle(manfaat).marginTop) || 0); }
  return tailPx;
};
const sheetCovers = () => html.dataset.mode !== 'poster' && manfaat.getBoundingClientRect().top < innerHeight - 2;
const tl = createTimeline(story, { tail });

// ---- copy, hover sheen wrapper & links from config.js
document.querySelectorAll('[data-start]').forEach((b) => {
  b.textContent = CTA_LABEL;
  if (!b.querySelector('.cta-sheen')) {
    const sh = document.createElement('span');
    sh.className = 'cta-sheen';
    sh.setAttribute('aria-hidden', 'true');
    b.append(sh);
  }
});
document.querySelectorAll('.hero-micro').forEach((m) => { m.textContent = CTA_MICRO; });
const footWa = $('footWa');
if (footWa) footWa.href = waLink();

// ---- 3D gating: cheap checks ran in the inline <head> script; GPU probe runs off-main-thread without blocking first paint.
const SOFT_GL = /swiftshader|llvmpipe|softpipe|software|basic render/i;
function probeMain() {
  try {
    const cv = document.createElement('canvas'); const gl = cv.getContext('webgl2') || cv.getContext('webgl'); if (!gl) return null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return gpu;
  } catch { return null; }
}
const PROBE_SRC = `onmessage = () => { let r = '';
  try { const gl = new OffscreenCanvas(1, 1).getContext('webgl2') || new OffscreenCanvas(1, 1).getContext('webgl');
    if (gl) { const d = gl.getExtension('WEBGL_debug_renderer_info'); r = String(gl.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
      const l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } } catch (e) { r = ''; }
  postMessage(r); };`;
const probeWorker = () => new Promise((res) => {
  if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') return res('');
  let w, timer, url = '';
  const done = (v) => {
    clearTimeout(timer);
    try { w?.terminate(); } catch { /* gone */ }
    if (url) { try { URL.revokeObjectURL(url); } catch { /* ignore */ } url = ''; }
    res(v || '');
  };
  try {
    url = URL.createObjectURL(new Blob([PROBE_SRC], { type: 'text/javascript' }));
    w = new Worker(url);
    w.onmessage = (e) => done(e.data); w.onerror = () => done('');
    timer = setTimeout(() => done('timeout'), 4000);   // a real GPU answers well within a second
    w.postMessage(0);
  } catch {
    if (url) try { URL.revokeObjectURL(url); } catch { /* ignore */ }
    res('');
  }
});
async function skipReason() {
  if (window.__skip3d) return window.__skip3d;
  const w = await probeWorker();
  // On mobile touch browsers, OffscreenCanvas inside a Blob Worker can hang even when hardware WebGL works fine; fall through to probeMain
  const isTouch = matchMedia('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0;
  if (w === 'timeout' && !isTouch) return 'webgl too slow to start';
  const gpu = (w && w !== 'timeout') ? w : probeMain();
  if (gpu === null) return 'no webgl';
  return SOFT_GL.test(gpu) ? 'software webgl (' + gpu + ')' : '';
}
// switching to the poster story after first paint shortens the page; without the sheet overlap Manfaat stays below the fold (no layout shift)
const toPosterLate = () => {
  if (html.dataset.mode !== 'poster') html.classList.add('poster-late');
  html.dataset.mode = 'poster';
  docOffsetsDirty = true;
  tailKey = '';
  leafCache.delete('txtO');
  leafCache.delete('txtTf');
  hydrateStaticChars();
  hydrateRoomPoster();
  scrollDirty = true;
  wakeTick();
};
const mobileMql = matchMedia(MOBILE_MQ);
let isMobCache = mobileMql.matches;
mobileMql.addEventListener?.('change', (e) => { isMobCache = e.matches; });
const isMobileView = () => isMobCache;
function size() { const r = stage.getBoundingClientRect(); S.W = Math.round(r.width); S.H = Math.round(r.height); }

// ---- classroom geometry (poster maths; used until / alongside the canvas)
function layoutPoster() {
  if (!S.scene) return;
  size();
  const hp = heroPose(S.scene, S.W, S.H, isMobileView());
  poster.style.transform = hp.portrait ? reprojectMatrix(posterPose(S.scene, S.W, S.H, true), hp, S.W, S.H) : '';
}
const boardPx = () => (S.c3d && S.canvasOn ? S.c3d.projectBoard() : projectAll(heroPose(S.scene, S.W, S.H, isMobileView()), S.W, S.H, boardCorners(S.scene)));
const paperPx = () => (S.c3d && S.canvasOn ? S.c3d.projectPaperCorners() : projectAll(deskPose(S.scene, S.W, S.H), S.W, S.H, paperCorners(S.scene)));

let tagMetrics = null, lastTagFont = 0, twSet = false;
let lastTagX = NaN, lastTagY = NaN, lastDeskX = NaN, lastDeskY = NaN;
const hotBox = $('hotspots'), hots = [...hotBox.children];
const lastHotPos = hots.map(() => [NaN, NaN]);
hots.forEach((h) => h.addEventListener('click', (e) => { e.stopPropagation(); const on = h.getAttribute('aria-expanded') !== 'true'; hots.forEach((o) => o.setAttribute('aria-expanded', 'false')); h.setAttribute('aria-expanded', String(on)); }));
addEventListener('click', () => hots.forEach((o) => o.setAttribute('aria-expanded', 'false')));

function layoutBoardFont() {
  if (!S.scene || !S.W || !S.H) return;
  if (!tagMetrics) {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = '700 100px Caveat, cursive';
    tagMetrics = [ctx.measureText('Beda Jalan,').width / 100, ctx.measureText('Satu').width / 100 + 0.2 + ctx.measureText('Tujuan').width / 100 * 1.12];
  }
  const c = projectAll(heroPose(S.scene, S.W, S.H, isMobileView()), S.W, S.H, boardCorners(S.scene));
  const bw = Math.max(c[0].x, c[1].x, c[2].x, c[3].x) - Math.min(c[0].x, c[1].x, c[2].x, c[3].x);
  const bh = Math.max(c[0].y, c[1].y, c[2].y, c[3].y) - Math.min(c[0].y, c[1].y, c[2].y, c[3].y);
  const maxMetric = Math.max(tagMetrics[0], tagMetrics[1]);
  const font = Math.min(0.9 * bw / maxMetric, 0.78 * bh / 2.7, 84);
  if (Math.abs(font - lastTagFont) > 0.25) { boardTag.style.fontSize = font.toFixed(2) + 'px'; lastTagFont = font; }
  if (!twSet) { boardTag.style.setProperty('--tw', (maxMetric / 2).toFixed(2)); twSet = true; }
}
function placeBoardTag() {
  if (!S.scene) return;
  if (!lastTagFont) layoutBoardFont();
  const c = boardPx();
  const x0 = Math.min(c[0].x, c[1].x, c[2].x, c[3].x), x1 = Math.max(c[0].x, c[1].x, c[2].x, c[3].x);
  const y0 = Math.min(c[0].y, c[1].y, c[2].y, c[3].y), y1 = Math.max(c[0].y, c[1].y, c[2].y, c[3].y);
  const bw = x1 - x0, bh = y1 - y0;
  const tx = (x0 + x1) / 2, ty = (y0 + y1) / 2 + bh * 0.02;
  if (!(Math.abs(tx - lastTagX) <= 0.5 && Math.abs(ty - lastTagY) <= 0.5)) {
    lastTagX = tx; lastTagY = ty;
    boardTag.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0) translate(-50%,-50%)`;
  }
  // hotspots are hidden on mobile/portrait: skip DOM writes there
  if (isMobileView()) return;
  const bx = (x0 + x1) / 2, by = (y0 + y1) / 2;
  for (let i = 0; i < hots.length; i++) {
    const h = hots[i], hx = bx + +h.dataset.dx * bw, hy = by + +h.dataset.dy * bw;
    if (Math.abs(hx - lastHotPos[i][0]) <= 0.5 && Math.abs(hy - lastHotPos[i][1]) <= 0.5) continue;
    lastHotPos[i][0] = hx; lastHotPos[i][1] = hy;
    h.style.transform = `translate3d(${hx.toFixed(1)}px,${hy.toFixed(1)}px,0) translate(-50%,-50%)`;
  }
}
function placeDeskCta() {
  if (!S.scene || isMobileView()) return;
  const c = paperPx();
  const cx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4;
  const top = Math.min(c[0].y, c[1].y, c[2].y, c[3].y);
  const y = Math.max(96, top - 20);
  if (Math.abs(cx - lastDeskX) <= 0.5 && Math.abs(y - lastDeskY) <= 0.5) return;
  lastDeskX = cx; lastDeskY = y;
  deskCta.style.transform = `translate3d(${cx.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
}
function onClassroomFrame() {
  if (S.state === 'story' && S.p >= 0.805 && S.heroInView && !S.covered) {
    placeBoardTag();
    placeDeskCta();
  }
}

// ---- scroll story (direct leaf style writes: zero inherited CSS custom properties on #hero / #story)
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const leafCache = new Map();
function setOp(el, key, val) {
  if (!el) return;
  const s = val.toFixed(3);
  if (leafCache.get(key) !== s) { leafCache.set(key, s); el.style.opacity = s; }
}
function setTf(el, key, val) {
  if (!el) return;
  if (leafCache.get(key) !== val) { leafCache.set(key, val); el.style.transform = val; }
}
function setInertFlag(el, on) {
  if (el && el.inert !== on) el.inert = on;
}

let flashWasVis = false;
function beats(p, t) {
  const close = ease(seg(p, 0.02, 0.5)), light = smooth(seg(p, 0.46, 0.74));
  const txtO = 1 - smooth(seg(p, 0.06, 0.3));
  const txtY = (-seg(p, 0.05, 0.3) * 70).toFixed(1);
  setOp(heroText, 'txtO', txtO);
  setTf(heroText, 'txtTf', `translate3d(-50%,calc(${isMobileView() ? '-100%' : '-50%'} + ${txtY}px),0)`);

  const textGone = p > 0.32;
  if (textGone !== S.textGone) {
    S.textGone = textGone;
    hero.classList.toggle('text-gone', textGone);
  }

  setOp(tagSmall, 'tagO', smooth(seg(p, 0.16, 0.28)) * (1 - smooth(seg(p, 0.4, 0.48))));
  setOp(scrollCue, 'cueO', 1 - seg(p, 0, 0.04));
  const cueGone = p > 0.05;
  if (cueGone !== S.cueGone) {
    S.cueGone = cueGone;
    hero.classList.toggle('cue-gone', cueGone);
  }

  const fr = smooth(seg(p, 0.56, 0.8)) * 1.35;
  const flashO = p < 0.82 ? smooth(seg(p, 0.6, 0.7)) : 1 - smooth(seg(p, 0.84, 0.98));
  const fillO = p < 0.82 ? smooth(seg(p, 0.72, 0.8)) : 1 - smooth(seg(p, 0.84, 0.95));
  const flashVis = flashO > 0.001 || fillO > 0.001;

  const roomO = smooth(seg(p, 0.80, 0.82));
  setOp(roomLayer, 'roomO', roomO);
  const roomOn = roomO > 0.001;
  if (roomOn !== S.roomOn) { S.roomOn = roomOn; hero.classList.toggle('room-on', roomOn); }
  if (p > 0.52 && !S.canvasOn) hydrateRoomPoster();

  const btO = smooth(seg(p, 0.88, 1));
  const dcO = smooth(seg(p, 0.93, 1));
  setOp(roomVig, 'btO', btO);
  setOp(boardTag, 'btO2', btO);
  setOp(deskCta, 'dcO', dcO);
  setOp(hotBox, 'dcO2', dcO);

  setInertFlag(deskCta, p < 0.95);
  setInertFlag(hotBox, p < 0.95);
  setInertFlag(heroText, p > 0.2);

  const gone = p >= 0.80;
  if (gone !== S.gone) {
    S.gone = gone;
    hero.classList.toggle('sky-gone', gone);
    S.sky?.setPaused('room', gone);
    S.rb?.setHidden?.(gone);
    S.hs?.setHidden?.(gone);
  }

  const flashing = p > 0.52 && p < 0.88;
  if (flashing !== S.flashing) {
    S.flashing = flashing;
    document.body.classList.toggle('flashing', flashing);
  }

  if (S.sky && !gone) {
    S.sky.setLook(smooth(seg(p, 0, 0.7)), smooth(seg(p, 0.5, 0.78)) * 0.55);
  }

  if (S.hs && !gone) {
    S.hs.update(t, { close, light, alpha: 1 });
    S.hs.render();
    const rbProg = smooth(seg(p, 0.1, 0.44));
    const rbFade = smooth(seg(p, 0.62, 0.74));
    if (S.rb) {
      if (rbProg > 0.001 && rbFade < 0.999) {
        S.rb.draw(t, { progress: rbProg, light, fade: rbFade, bodies: S.hs.bodiesPx() });
        S.rbWasActive = true;
      } else if (S.rbWasActive) {
        S.rb.draw(t, { progress: 0, light: 0, fade: 1, bodies: null });
        S.rbWasActive = false;
      }
    }
    if (flashVis) {
      const c = S.hs.contactPx();
      S.fx = c.x; S.fy = c.y; S.hasFx = true;
    }
  }

  if (flashVis !== flashWasVis) {
    flashWasVis = flashVis;
    flash.style.visibility = flashVis ? 'visible' : 'hidden';
  }
  if (flashVis) {
    const fx = S.hasFx ? S.fx : S.W * 0.5;
    const fy = S.hasFx ? S.fy : S.H * 0.6;
    const R = Math.hypot(Math.max(fx, S.W - fx), Math.max(fy, S.H - fy)) || Math.hypot(S.W, S.H) * 0.6 || 400;
    const sc = Math.max(0.05, ((fr + 0.38) * R) / 256);
    setOp(flashGlow, 'flashO', flashO);
    setTf(flashGlow, 'flashTf', `translate3d(${fx.toFixed(1)}px,${fy.toFixed(1)}px,0) scale(${sc.toFixed(3)})`);
    setOp(flashFill, 'fillO', flashO * fillO);
  }

  const storyPaused = S.state === 'story' && p < 0.805;
  if (S.c3d && storyPaused !== S.storyPaused) {
    S.storyPaused = storyPaused;
    S.c3d.setPaused('story', storyPaused);
  }
  if (p >= 0.805 && S.state === 'story') {
    if (!S.boardPlaced) {
      placeBoardTag();
      placeDeskCta();
      S.boardPlaced = true;
    }
  } else {
    S.boardPlaced = false;
  }
}

let lastNavTheme = '', lastCue = null;
function navTheme(p, manfaatTop, ih, sy) {
  const isPoster = html.dataset.mode === 'poster';
  const past = manfaatTop < 72;
  const th = past ? 'light' : (!isPoster && p >= 0.9 ? 'room' : 'sky');
  if (lastNavTheme !== th) { lastNavTheme = th; nav.dataset.theme = th; }
  const cue = isPoster ? manfaatTop > ih - 96 : p < 0.9 && !past;
  if (lastCue !== cue) { lastCue = cue; mbar.classList.toggle('cue', cue); }
}

// each tap moves the story to its next stop: backs touching, then the classroom
const STOPS = [0.46, 1];
$('scrollBtn').addEventListener('click', () => {
  const behavior = reducedMotion ? 'instant' : 'smooth';
  if (html.dataset.mode === 'poster') { scrollTo({ top: Math.max(0, scrollY + manfaat.getBoundingClientRect().top), behavior }); return; }
  const next = STOPS.find((s) => s > S.p + 0.02) ?? 1;
  scrollTo({ top: tl.scrollYFor(next), behavior });
});

// ---- demand-driven Read-all -> Write-all tick loop (0 getBoundingClientRect() during pure scroll)
let rafId = 0, scrollDirty = true, resizeDirty = false, docOffsetsDirty = true;
let storyDocTop = 0, storyHeight = 1, manfaatDocTop = 9999;
const cachedStoryRect = { top: 0, height: 1 };
let cachedManfaatTop = 9999, cachedIH = innerHeight, cachedSY = scrollY;

function measureDocOffsets() {
  cachedIH = innerHeight;
  cachedSY = scrollY;
  const sr = story.getBoundingClientRect();
  const mr = manfaat.getBoundingClientRect();
  storyDocTop = sr.top + cachedSY;
  storyHeight = sr.height;
  manfaatDocTop = mr.top + cachedSY;
  cachedStoryRect.top = sr.top;
  cachedStoryRect.height = sr.height;
  cachedManfaatTop = mr.top;
  docOffsetsDirty = false;
}

function stopTick() {
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
}
function wakeTick() {
  if (!rafId && !document.hidden && S.state === 'story' && !result.isOpen) {
    S.last = performance.now();
    rafId = requestAnimationFrame(tick);
  }
}

function tick(now) {
  rafId = 0;
  if (document.hidden || S.state !== 'story' || result.isOpen) return;
  const dt = Math.min(0.1, (now - S.last) / 1000); S.last = now;
  const t = (now - S.t0) / 1000;
  const isPoster = html.dataset.mode === 'poster';

  // Phase 1: Measure layout ONLY on resize/mode change; derive rects from scrollY during pure scroll
  let didRead = false;
  if (scrollDirty || resizeDirty || docOffsetsDirty) {
    didRead = true;
    if (resizeDirty || docOffsetsDirty) {
      measureDocOffsets();
    } else {
      cachedSY = scrollY;
      cachedStoryRect.top = storyDocTop - cachedSY;
      cachedStoryRect.height = storyHeight;
      cachedManfaatTop = manfaatDocTop - cachedSY;
    }
    scrollDirty = false;
    resizeDirty = false;
  }

  // Phase 2: Write all DOM/WebGL updates (zero layout reads below)
  if (!isPoster) {
    S.p = tl.step(dt, didRead ? cachedStoryRect : false);
    if (S.layers && !S.skyOn && S.p < 0.80) S.layers.update(t, S.p);
    beats(S.p, t);
    if (S.sky && !S.gone && S.heroInView) {
      S.sky.setScroll(Math.min(S.p, 0.84));
      S.sky.step?.(dt);
    }
    const c = Math.min(1, Math.max(0, 1 - cachedManfaatTop / cachedIH));
    if (Math.abs(c - (S.cover ?? -1)) > 0.002) {
      S.cover = c;
      storyCover.style.opacity = (c * 0.5).toFixed(3);
    }
    const covered = c >= 0.995;
    if (covered !== S.covered) {
      S.covered = covered;
      hero.classList.toggle('covered', covered);
      S.c3d?.setPaused('covered', covered);
    }
  } else {
    // Poster mode: keep hero pinned behind rising #manfaat with gentle dim; fade headline smoothly only as #manfaat reaches the upper third
    const c = clamp01(1 - cachedManfaatTop / cachedIH);
    if (Math.abs(c - (S.cover ?? -1)) > 0.002) {
      S.cover = c;
      storyCover.style.opacity = (c * 0.5).toFixed(3);
    }
    const covered = c >= 0.995;
    if (covered !== S.covered) {
      S.covered = covered;
      hero.classList.toggle('covered', covered);
    }
    const pinSpan = Math.max(0, cachedStoryRect.height - cachedIH);
    const unpinY = Math.max(0, -cachedStoryRect.top - pinSpan);
    const fade = Math.max(clamp01((c - 0.62) / 0.30), clamp01(unpinY / Math.max(60, cachedIH * 0.14)));
    const txtO = 1 - smooth(fade);
    setOp(heroText, 'txtO', txtO);
    setTf(heroText, 'txtTf', `translate3d(-50%,${isMobileView() ? '-100%' : '-50%'},0)`);
    setInertFlag(heroText, fade > 0.6 || covered);
    const textGone = fade > 0.85 || covered;
    if (textGone !== S.textGone) {
      S.textGone = textGone;
      hero.classList.toggle('text-gone', textGone);
    }
  }
  navTheme(S.p, cachedManfaatTop, cachedIH, cachedSY);

  // Phase 3: Sleep when idle/offscreen, continue only when active animation or scroll easing needs frames
  const heroAnimating = !isPoster && S.heroInView && S.p < 0.80 && (S.sky || S.hs || (S.layers && !S.skyOn && S.layers.state.animate));
  if (scrollDirty || resizeDirty || (!isPoster && tl.isSettling) || heroAnimating) {
    rafId = requestAnimationFrame(tick);
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopTick();
  else wakeTick();
});

// ---- lazy 3D: sky first (tiny), then characters, then the classroom during quiet idle
function afterLoadIdle(cb, timeout = 2500) {
  const run = () => ('requestIdleCallback' in window ? requestIdleCallback(cb, { timeout }) : setTimeout(cb, 200));
  document.readyState === 'complete' ? run() : addEventListener('load', run, { once: true });
}
const isMob = () => innerWidth <= 600 || innerWidth < innerHeight;

function startSky() {
  try {
    S.sky = createSkySea({ back: $('sky'), front: $('skyFront') }, { scale: isMob() ? 0.6 : 0.75, cloudScale: isMob() ? 0.36 : 0.42 });
    if (!S.sky) throw new Error('no webgl');
    S.sky.drawOnce();
    if (!S.sky.step) S.sky.start();
    S.sky.setPaused('room', S.gone);
    S.sky.setPaused('offscreen', !S.heroInView);
    S.skyOn = true;
    hero.classList.add('sky-on');
    wakeTick();
  } catch (e) { console.warn('sky unavailable', e); S.sky = null; }
}
async function startCharacters() {
  const m = await import('./hero-scene.js?v=890a5b553b');
  S.hs = await m.createHeroScene({ canvas: $('chars'), container: stage, isMobile: isMob(), rigDebug, sunHex: S.scene.sun.colorHex });
  S.hs.update(0, { close: 0, light: 0 }); S.hs.render();
  S.hs.setHidden?.(S.gone);
  S.rb = createRibbons({ back: $('ribbonBack'), front: $('ribbonFront') });
  S.rb.setHidden?.(S.gone);
  await raf();
  hero.classList.add('chars-on');
  wakeTick();
}
async function startClassroom() {
  try {
    const mod = await import('../scene/classroom3d.js?v=890a5b553b');
    const startPaused = S.state === 'story' && S.p < 0.805;
    S.c3d = await mod.init({
      container: stage,
      canvas: canvasGL,
      sceneData: S.scene,
      startAt: wantedState === 'hero' ? 'hero' : 'desk',
      startPaused,
      glbUrl: 'assets/3d/classroom.glb',
      dracoPath: 'vendor/three/addons/libs/draco/gltf/',
      onFrame: onClassroomFrame,
    });
    S.storyPaused = startPaused;
    S.c3d.setPaused('story', startPaused);
    if (S.covered) S.c3d.setPaused('covered', true);
    if (S.state === 'paper') S.c3d.setPaused('paper', true);
    if (result.isOpen) S.c3d.setPaused('result', true);
    S.c3d.renderOnce(); await raf(); await raf();
    S.canvasOn = true;
    S.boardPlaced = false;
    hero.classList.add('canvas-on');
    if (S.p >= 0.805 && S.state === 'story') { placeBoardTag(); placeDeskCta(); S.boardPlaced = true; }
    if (!reducedMotion) setTimeout(() => S.c3d && S.c3d.setBreath(S.state === 'story' ? 1 : 0), 900);
  } catch (err) {
    console.warn('classroom 3D unavailable, keeping poster:', err);
    hydrateRoomPoster();
    S.c3d = null;
    S.canvasOn = false;
  }
}
async function start3D() {
  try {
    startSky();
    if (!S.sky) throw new Error('sky');
    await startCharacters();
    html.dataset.mode = '3d';
    docOffsetsDirty = true;
    tailKey = '';
    // Load the classroom during quiet idle (~1.2s) after the hero settles instead of colliding mid-scroll
    if (debugP == null && wantedState === 'hero') await wait(1200);
    else await wait(100);
    await startClassroom();
  } catch (err) {
    console.warn('3D unavailable, static hero:', err);
    S.sky?.dispose(); S.sky = null;
    S.hs?.dispose(); S.hs = null; S.c3d = null; S.canvasOn = false; S.skyOn = false;
    toPosterLate();
    hero.classList.remove('sky-on', 'chars-on');
    S.layers?.load(['front']);
  }
}

// ---- CTA -> classroom -> desk -> paper
const loadDeskPoster = () => { if (!posterDesk.src) posterDesk.src = posterDesk.dataset.src; };
const belowSections = [...document.querySelectorAll('main > .sec, footer.foot-site')];
function setBelowInert(on) { belowSections.forEach((el) => { el.inert = on; }); }
async function toClassroom() {
  if (html.dataset.mode === 'poster') return;
  const targetY = tl.scrollYFor(1);
  // Already scrolled down into lower sections: jump straight back to the classroom instead of a slow smooth scroll
  if (sheetCovers() || scrollY > targetY + 24) {
    tl.freeze(false);
    scrollTo({ top: targetY, behavior: 'instant' });
    tl.snap();
    S.p = 1;
    storyCover.style.opacity = '0';
    S.cover = 0; S.covered = false;
    hero.classList.remove('covered');
    S.c3d?.setPaused('covered', false);
    beats(1, (performance.now() - S.t0) / 1000);
    await raf();
    return;
  }
  if (S.p >= 0.97) return;
  tl.freeze(false);
  scrollTo({ top: targetY, behavior: reducedMotion ? 'instant' : 'smooth' });
  const t0 = performance.now();
  while ((tl.value < 0.97 || sheetCovers()) && performance.now() - t0 < 5000) await wait(80);
  if (tl.value < 0.97 || sheetCovers()) { scrollTo({ top: tl.scrollYFor(1), behavior: 'instant' }); tl.snap(); await raf(); }
}
async function openPaper({ instant = false } = {}) {
  if (S.busy || S.state !== 'story') return;
  S.busy = true; S.opener = document.activeElement;
  await Promise.all([ensureCss('cssPaper'), ensureCss('cssResult')]);
  if (!instant) await toClassroom();
  const r = story.getBoundingClientRect();
  if (html.dataset.mode === 'poster' && (r.bottom < innerHeight * 0.5 || r.top > innerHeight * 0.3)) { scrollTo({ top: scrollY + r.top, behavior: 'instant' }); await raf(); }
  if (html.dataset.mode !== 'poster' && (sheetCovers() || r.bottom < innerHeight * 0.6 || r.top > innerHeight * 0.4)) {
    scrollTo({ top: tl.scrollYFor(1), behavior: 'instant' });
    tl.snap();
    S.p = 1;
    beats(1, (performance.now() - S.t0) / 1000);
    await raf();
  }
  storyCover.style.opacity = '0'; S.cover = 0; S.covered = false;
  hero.classList.remove('covered');
  stopTick();
  S.sky?.setPaused('paper', true);
  S.c3d?.setPaused('covered', false);
  S.c3d?.setPaused('story', false);
  S.c3d?.setPaused('paper', false);
  S.storyPaused = false;
  tl.freeze(true); html.classList.add('lock');
  setBelowInert(true);
  hero.classList.add('away'); document.body.classList.add('leaving');
  scrollTo({ top: 0, behavior: 'instant' });
  nav.inert = true; heroText.inert = true; mbar.inert = true;
  S.state = 'flying';
  if (html.dataset.mode === 'poster') {
    hydrateRoomPoster();
    setOp(roomLayer, 'roomO', 1);
    S.roomOn = true;
    hero.classList.add('room-on');
  }
  if (S.c3d && S.canvasOn) await S.c3d.goToDesk(instant ? 1 : DOLLY_MS);
  loadDeskPoster(); try { await posterDesk.decode(); } catch { /* ignore */ }
  hero.classList.add('desk-poster');
  S.c3d?.setPaused('paper', true);
  document.body.classList.add('sheet-open');
  paper.open(S.scene);
  quiz.opened();
  S.state = 'paper'; S.busy = false;
}
async function closePaper() {
  if (S.busy || S.state !== 'paper') return;
  S.busy = true;
  document.body.classList.remove('sheet-open');
  paper.close();
  S.state = 'flying';
  hero.classList.remove('desk-poster');
  S.c3d?.setPaused('paper', false);
  if (S.c3d && S.canvasOn) await S.c3d.goToHero(DOLLY_MS); else await wait(reducedMotion ? 220 : 650);
  if (html.dataset.mode === 'poster') {
    setOp(roomLayer, 'roomO', 0);
    S.roomOn = false;
    hero.classList.remove('room-on');
  }
  setBelowInert(false);
  html.classList.remove('lock');
  document.body.classList.remove('leaving');
  tailKey = '';
  docOffsetsDirty = true;
  if (html.dataset.mode === 'poster') {
    scrollTo({ top: 0, behavior: 'instant' });
  } else {
    scrollTo({ top: tl.scrollYFor(1), behavior: 'instant' });
    tl.snap();
    S.p = 1;
    S.boardPlaced = false;
    beats(1, (performance.now() - S.t0) / 1000);
  }
  storyCover.style.opacity = '0'; S.cover = 0; S.covered = false;
  hero.classList.remove('covered');
  S.c3d?.setPaused('covered', false);
  await raf();
  S.state = 'story';
  S.sky?.setPaused('paper', false);
  nav.inert = false; heroText.inert = false; mbar.inert = false;
  hero.classList.remove('away');
  tl.freeze(false); tl.snap();
  if (html.dataset.mode !== 'poster') {
    S.boardPlaced = false;
    placeBoardTag();
    placeDeskCta();
    S.boardPlaced = true;
  }
  measureDocOffsets();
  navTheme(S.p, cachedManfaatTop, cachedIH, cachedSY);
  scrollDirty = true;
  wakeTick();
  const focusTarget = S.opener && S.opener.isConnected && S.opener.closest('#story, #mbar, #nav') ? S.opener : $('desk-btn');
  focusTarget?.focus({ preventScroll: true });
  S.busy = false;
}
addEventListener('scroll', () => {
  if (html.classList.contains('lock') && (S.state === 'flying' || S.state === 'paper')) {
    if (scrollY !== 0) scrollTo({ top: 0, behavior: 'instant' });
    return;
  }
  scrollDirty = true;
  wakeTick();
}, { passive: true });
for (const b of document.querySelectorAll('[data-start]')) b.addEventListener('click', () => openPaper());
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', closePaper);
document.addEventListener('keydown', (e) => {
  if (S.state !== 'paper' || result.isOpen || checkout.isOpen) return;
  if (e.key === 'Escape') { e.preventDefault(); closePaper(); } else paper.trap(e);
});

// ---- footer legal modal (Kebijakan Privasi & Syarat & Ketentuan)
const LEGAL_COPY = {
  privasi: {
    title: 'Kebijakan Privasi',
    html: '<p>Data yang kamu isi di lembar tes (nama panggilan, kelas, email, dan nomor HP) dipakai untuk mencatat hasil Peta Minatmu dan, kalau kamu setuju, mengirim info belajar yang sesuai.</p><p>Hasil Peta Minat dan gambar Instagram Story dibuat langsung di perangkatmu. Ulasan yang kamu kirim di halaman ini tersimpan secara lokal di browser yang kamu gunakan.</p>',
  },
  syarat: {
    title: 'Syarat & Ketentuan',
    html: '<p>Tes Peta Minat adalah panduan awal untuk membantu mengenali kecenderungan minat belajar (IPA, IPS, atau lintas keduanya), bukan penentu mutlak jurusan sekolah.</p><p>Alur checkout paket ruangbelajar di halaman hasil menampilkan simulasi pembayaran QRIS sebagai pratinjau alur pendaftaran. Untuk transaksi resmi, silakan hubungi kontak WhatsApp atau situs resmi Ruangguru.</p>',
  },
};
const legalModal = $('legalModal'), legalTitle = $('legalTitle'), legalBody = $('legalBody');
let legalReturn = null;
function openLegal(key, opener) {
  const doc = LEGAL_COPY[key];
  if (!doc || !legalModal) return;
  legalReturn = opener || document.activeElement;
  legalTitle.textContent = doc.title;
  legalBody.innerHTML = doc.html;
  legalModal.hidden = false;
  legalTitle.focus({ preventScroll: true });
}
function closeLegal() {
  if (!legalModal || legalModal.hidden) return;
  legalModal.hidden = true;
  if (legalReturn && legalReturn.isConnected) legalReturn.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const link = e.target.closest('[data-legal]');
  if (!link) return;
  e.preventDefault();
  openLegal(link.dataset.legal, link);
});
$('legalClose')?.addEventListener('click', closeLegal);
legalModal?.addEventListener('click', (e) => { if (e.target === legalModal) closeLegal(); });
document.addEventListener('keydown', (e) => {
  if (legalModal && !legalModal.hidden && e.key === 'Escape') { e.preventDefault(); closeLegal(); }
});

// ---- nav menu (mobile)
const hamb = $('hamb'), menu = $('navMenu');
hamb.addEventListener('click', () => { const open = hamb.getAttribute('aria-expanded') !== 'true'; hamb.setAttribute('aria-expanded', String(open)); menu.hidden = !open; });
menu.addEventListener('click', (e) => { if (e.target.closest('a')) { hamb.setAttribute('aria-expanded', 'false'); menu.hidden = true; } });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { hamb.setAttribute('aria-expanded', 'false'); menu.hidden = true; hamb.focus(); } });

// ---- lazy reviews hydration (deferred off initial paint)
let reviewsStarted = false;
function loadReviews() {
  if (reviewsStarted) return;
  reviewsStarted = true;
  import('./reviews.js?v=890a5b553b').then((m) => m.initReviews()).catch((e) => console.warn('reviews init failed', e));
}

// ---- boot
async function boot() {
  if (wantedState !== 'hero') { ensureCss('cssPaper'); ensureCss('cssResult'); }
  initSections({ reduced: reducedMotion });
  initBukti({ reduced: reducedMotion });
  const ulasan = $('ulasan');
  if (ulasan && 'IntersectionObserver' in window) {
    const rio = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { rio.disconnect(); loadReviews(); }
    }, { rootMargin: '1200px 0px' });
    rio.observe(ulasan);
  }
  afterLoadIdle(loadReviews, 1600);

  S.layers = createSkyLayers(stage, { animate: !window.__skip3d });  // place the sky stills before any waiting
  S.layers.layout(); S.layers.update(0, 0);
  if (window.__skip3d) { hydrateStaticChars(); hydrateRoomPoster(); }
  hero.classList.add('ready');                                       // reveal hero headline immediately without waiting for GPU probe

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => {
      const vis = es[es.length - 1].isIntersecting;
      if (vis === S.heroInView) return;
      S.heroInView = vis;
      hero.classList.toggle('offscreen', !vis);
      S.sky?.setPaused('offscreen', !vis);
      if (vis) wakeTick();
    }, { rootMargin: '80px 0px' }).observe(story);
  }

  const [reason, scene] = await Promise.all([skipReason(), fetch('assets/3d/scene.json').then((r) => r.json())]);
  S.scene = scene;
  if (reason) { toPosterLate(); S.layers.setAnimate(false); } else { html.dataset.mode = 'pending'; docOffsetsDirty = true; tailKey = ''; }
  layoutPoster(); size(); layoutBoardFont();
  if (document.fonts && document.fonts.status !== 'loaded') {
    document.fonts.ready.then(() => {
      tagMetrics = null; lastTagFont = 0; twSet = false;
      layoutBoardFont();
    });
  }
  if (!S.skyOn) { S.layers.layout(); S.layers.update(0, 0); }
  if (reason) setTimeout(() => S.layers.load(['front']), 0);   // the still front clouds are only needed without the shader

  let stageRoRaf = 0, lastStageW = S.W, lastStageH = S.H;
  new ResizeObserver(() => {
    if (stageRoRaf) return;
    stageRoRaf = requestAnimationFrame(() => {
      stageRoRaf = 0;
      isMobCache = mobileMql.matches;
      const r = stage.getBoundingClientRect();
      const nw = Math.round(r.width), nh = Math.round(r.height);
      if (Math.abs(nw - lastStageW) < 1 && Math.abs(nh - lastStageH) < 1) return;
      lastStageW = nw; lastStageH = nh;
      S.W = nw; S.H = nh;
      tailKey = '';
      docOffsetsDirty = true;
      S.boardPlaced = false;
      lastTagFont = 0;
      lastTagX = NaN; lastTagY = NaN; lastDeskX = NaN; lastDeskY = NaN;
      for (const p of lastHotPos) { p[0] = NaN; p[1] = NaN; }
      leafCache.delete('txtTf');
      layoutBoardFont();
      if (S.sky) S.sky.setScale(isMob() ? 0.6 : 0.75);
      if (S.state === 'story') {
        layoutPoster();
        tl.read();
        if (!S.skyOn) {
          S.layers.layout();
          if (html.dataset.mode === 'poster') S.layers.update(0, 0);
        }
        resizeDirty = true;
        scrollDirty = true;
        wakeTick();
      }
    });
  }).observe(stage);
  addEventListener('resize', () => {
    isMobCache = mobileMql.matches;
    docOffsetsDirty = true;
    tailKey = '';
    resizeDirty = true;
    scrollDirty = true;
    wakeTick();
  }, { passive: true });

  afterLoadIdle(loadDeskPoster, 4000);
  scrollDirty = true;
  wakeTick();
  if (reason) { console.info('3D skipped:', reason); await applyDebug(); }
  else afterLoadIdle(async () => { await start3D(); await applyDebug(); });
}
async function applyDebug() {
  if (debugP != null && html.dataset.mode !== 'poster') {
    scrollTo({ top: tl.scrollYFor(debugP), behavior: 'instant' });
    tl.snap(); S.p = tl.value;
    beats(S.p, 1);
  }
  if (wantedState !== 'hero') {
    await Promise.all([ensureCss('cssPaper'), ensureCss('cssResult')]);
    if (S.c3d) S.c3d.jumpTo('desk');
    if (html.dataset.mode !== 'poster') {
      scrollTo({ top: tl.scrollYFor(1), behavior: 'instant' });
      tl.snap(); S.p = 1;
      beats(1, 1);
    }
    if (wantedState === 'desk') {
      hero.classList.add('away'); document.body.classList.add('leaving'); S.state = 'desk';
      if (html.dataset.mode === 'poster') { hydrateRoomPoster(); setOp(roomLayer, 'roomO', 1); S.roomOn = true; hero.classList.add('room-on'); }
      loadDeskPoster(); try { await posterDesk.decode(); } catch {}
      hero.classList.add('desk-poster');
      S.c3d?.setPaused('paper', true);
    } else {
      await openPaper({ instant: true });
      const q = /^q(\d+)$/.exec(wantedState);
      if (wantedState === 'page2' || q) quiz.debug('q', q ? +q[1] - 1 : 0);
      else if (wantedState === 'result') quiz.debug('result', qs.get('type'));
    }
    await wait(300); hero.classList.remove('instant');
  }
  window.__story = {
    jump(p) {
      scrollTo({ top: tl.scrollYFor(p), behavior: 'instant' });
      tl.snap(); S.p = tl.value;
      S.boardPlaced = false;
      beats(S.p, (performance.now() - S.t0) / 1000);
      measureDocOffsets();
      navTheme(S.p, cachedManfaatTop, cachedIH, cachedSY);
      const c = Math.min(1, Math.max(0, 1 - cachedManfaatTop / cachedIH));
      S.cover = c; storyCover.style.opacity = (c * 0.5).toFixed(3);
      const covered = c >= 0.995;
      if (covered !== S.covered) {
        S.covered = covered;
        hero.classList.toggle('covered', covered);
        S.c3d?.setPaused('covered', covered);
      }
      return S.p;
    },
    tl, S,
  };
  html.dataset.ready = '1';
}
boot();
