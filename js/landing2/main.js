// Landing v2 glue: dusk sky -> back-to-back characters -> flash -> 3D classroom -> desk paper quiz flow.
import { MOBILE_MQ, heroPose, posterPose, deskPose, projectAll, boardCorners, paperCorners, reprojectMatrix } from '../scene/camera-math.js?v=ed2c83c6ab';
import { createDeskPaper } from './desk-paper.js?v=ed2c83c6ab';
import { createQuiz } from './quiz.js?v=ed2c83c6ab';
import { createResultPage } from './result-page.js?v=ed2c83c6ab';
import { createCheckout } from './checkout.js?v=ed2c83c6ab';
import { initReviews } from './reviews.js?v=ed2c83c6ab';
import { recordCheckout } from './submissions.js?v=ed2c83c6ab';
import { createTimeline, seg, smooth, easeSine } from '../landing/timeline.js?v=ed2c83c6ab';
import { initSections } from '../landing/sections.js?v=ed2c83c6ab';
import { initBukti } from './bukti.js?v=ed2c83c6ab';
import { createSkySea } from './sky-sea.js?v=ed2c83c6ab';
import { createRibbons } from './ribbons.js?v=ed2c83c6ab';
import { createSkyLayers } from './sky-layers.js?v=ed2c83c6ab';
import { CTA_LABEL, CTA_MICRO, waLink } from './config.js?v=ed2c83c6ab';

const qs = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const html = document.documentElement;
const hero = $('hero'), stage = $('stage'), poster = $('poster'), canvasGL = $('gl'), posterDesk = $('posterDesk');
const story = $('story'), nav = $('nav'), heroText = $('heroText'), boardTag = $('boardTag'), deskCta = $('deskCta');
const layer = $('sheetLayer'), sheet = $('sheet'), mbar = $('mbar'), manfaat = $('manfaat');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const raf = () => new Promise((r) => requestAnimationFrame(r));

const reducedMotion = qs.get('reduced') === '1' || matchMedia('(prefers-reduced-motion: reduce)').matches;
const DOLLY_MS = +qs.get('dur') || 1800;
const rigDebug = qs.get('rig') === '1';
const debugP = qs.has('p') ? +qs.get('p') : null;
const wantedState = qs.get('state') || 'hero';
const S = { layers: null, scene: null, c3d: null, hs: null, sky: null, state: 'story', canvasOn: false, W: 0, H: 0, opener: null, busy: false, p: 0, last: performance.now(), t0: performance.now() };
if (reducedMotion) html.classList.add('reduced');
if (wantedState !== 'hero') hero.classList.add('instant');

const paper = createDeskPaper({ hero, poster: posterDesk, layer, sheet });
// the Peta Minat page covers everything: the classroom and the sky stop drawing while it is open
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
  onOpen() { S.c3d?.setPaused('result', true); S.sky?.setPaused('result', true); },
  onClose() { S.c3d?.setPaused('result', false); S.sky?.setPaused('result', false); },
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

// ---- copy & links from config.js
document.querySelectorAll('[data-start]').forEach((b) => { b.textContent = CTA_LABEL; });
document.querySelectorAll('.hero-micro').forEach((m) => { m.textContent = CTA_MICRO; });
const footWa = $('footWa');
if (footWa) footWa.href = waLink();
if (reducedMotion) document.querySelectorAll('.thread').forEach((s) => s.pauseAnimations && s.pauseAnimations());

// ---- 3D gating: the cheap checks ran in the inline <head> script of landing.html; the GPU probe runs here, after first paint.
// No real GPU (SwiftShader / llvmpipe / blocklisted driver): the shaders would run on the CPU at a few fps and freeze the
// page, so those devices get the still poster story. Creating that first GL context can block for over a second on such
// machines, so it is done in a worker (OffscreenCanvas) and the main thread only waits for the answer.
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
  let w, timer;
  const done = (v) => { clearTimeout(timer); try { w.terminate(); } catch { /* gone */ } res(v || ''); };
  try {
    w = new Worker(URL.createObjectURL(new Blob([PROBE_SRC], { type: 'text/javascript' })));
    w.onmessage = (e) => done(e.data); w.onerror = () => done('');
    timer = setTimeout(() => done('timeout'), 4000);   // a real GPU answers well within a second
    w.postMessage(0);
  } catch { res(''); }
});
async function skipReason() {
  if (window.__skip3d) return window.__skip3d;
  const w = await probeWorker();
  if (w === 'timeout') return 'webgl too slow to start';  // e.g. software GL: probing again here would freeze the page
  const gpu = w || probeMain();                           // '' = no WebGL in OffscreenCanvas (older Safari): ask here
  if (gpu === null) return 'no webgl';
  return SOFT_GL.test(gpu) ? 'software webgl (' + gpu + ')' : '';
}
// switching to the poster story after first paint shortens the page; without the sheet overlap Manfaat stays below the fold (no layout shift)
const toPosterLate = () => { if (html.dataset.mode !== 'poster') html.classList.add('poster-late'); html.dataset.mode = 'poster'; };
const isMobileView = () => matchMedia(MOBILE_MQ).matches;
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

let tagMetrics = null, lastTagFont = 0;
const hotBox = $('hotspots'), hots = [...hotBox.children];
hots.forEach((h) => h.addEventListener('click', (e) => { e.stopPropagation(); const on = h.getAttribute('aria-expanded') !== 'true'; hots.forEach((o) => o.setAttribute('aria-expanded', 'false')); h.setAttribute('aria-expanded', String(on)); }));
addEventListener('click', () => hots.forEach((o) => o.setAttribute('aria-expanded', 'false')));
function placeBoardTag() {
  if (!tagMetrics) { const ctx = document.createElement('canvas').getContext('2d'); ctx.font = '700 100px Caveat, cursive'; tagMetrics = [ctx.measureText('Beda Jalan,').width / 100, ctx.measureText('Satu').width / 100 + 0.2 + ctx.measureText('Tujuan').width / 100 * 1.12]; }
  const c = boardPx(), xs = c.map((q) => q.x), ys = c.map((q) => q.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), bw = x1 - x0, bh = y1 - y0;
  const font = Math.min(0.9 * bw / Math.max(...tagMetrics), 0.78 * bh / 2.7, 84);
  if (Math.abs(font - lastTagFont) > 0.25) { boardTag.style.fontSize = font.toFixed(2) + 'px'; lastTagFont = font; }
  boardTag.style.transform = `translate(${((x0 + x1) / 2).toFixed(1)}px,${((y0 + y1) / 2 + bh * 0.02).toFixed(1)}px) translate(-50%,-50%)`;
  boardTag.style.setProperty('--tw', (Math.max(...tagMetrics) / 2).toFixed(2));
  // hotspots sit on classroom objects; offsets are in board widths from the board centre (hero camera framing)
  const bx = (x0 + x1) / 2, by = (y0 + y1) / 2;
  hots.forEach((h) => { h.style.transform = `translate(${(bx + +h.dataset.dx * bw).toFixed(1)}px,${(by + +h.dataset.dy * bw).toFixed(1)}px) translate(-50%,-50%)`; });
}
function placeDeskCta() {
  const c = paperPx(), cx = c.reduce((a, q) => a + q.x, 0) / 4, top = Math.min(...c.map((q) => q.y));
  const y = Math.max(96, top - 20);
  deskCta.style.transform = `translate(${cx.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
}

// ---- scroll story
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// beats() runs every frame; only touch the style when a value really changes, so an idle page does no style recalc
const beatVals = new Map();
function beats(p, t) {
  const st = hero.style, v = (k, x) => { const s = typeof x === 'number' ? x.toFixed(3) : x; if (beatVals.get(k) !== s) { beatVals.set(k, s); st.setProperty(k, s); } };
  const close = ease(seg(p, 0.02, 0.5)), light = smooth(seg(p, 0.46, 0.74));
  v('--txtO', 1 - smooth(seg(p, 0.06, 0.3))); v('--txtY', (-seg(p, 0.05, 0.3) * 70).toFixed(1) + 'px');
  v('--tagO', smooth(seg(p, 0.16, 0.28)) * (1 - smooth(seg(p, 0.4, 0.48))));
  v('--cueO', 1 - seg(p, 0, 0.04));
  const fr = smooth(seg(p, 0.56, 0.8)) * 135;
  v('--fr', fr.toFixed(1) + '%');
  v('--flashO', p < 0.82 ? smooth(seg(p, 0.6, 0.7)) : 1 - smooth(seg(p, 0.84, 0.98)));
  v('--fillO', p < 0.82 ? smooth(seg(p, 0.72, 0.8)) : 1 - smooth(seg(p, 0.84, 0.95)));
  const roomO = smooth(seg(p, 0.79, 0.82));
  v('--roomO', roomO); hero.classList.toggle('room-on', roomO > 0.001);
  v('--btO', smooth(seg(p, 0.88, 1))); v('--dcO', smooth(seg(p, 0.93, 1)));
  deskCta.inert = p < 0.95; hotBox.inert = p < 0.95; heroText.inert = p > 0.2;
  const gone = p > 0.83;
  hero.classList.toggle('sky-gone', gone);
  document.body.classList.toggle('flashing', p > 0.52 && p < 0.88);
  if (S.sky) { S.sky.setLook(smooth(seg(p, 0, 0.7)), smooth(seg(p, 0.5, 0.78)) * 0.55); S.sky.setPaused('room', gone); }
  if (S.hs && !gone) {
    S.hs.update(t, { close, light, alpha: 1 });
    S.hs.render();
    if (S.rb) S.rb.draw(t, { progress: smooth(seg(p, 0.1, 0.44)), light, fade: smooth(seg(p, 0.62, 0.74)), bodies: S.hs.bodiesPx() });
    const c = S.hs.contactPx(); v('--fx', c.x.toFixed(1) + 'px'); v('--fy', c.y.toFixed(1) + 'px');
  }
  if (S.c3d) S.c3d.setPaused('story', S.state === 'story' && p < 0.78);
  if (p > 0.78 && S.state === 'story') { placeBoardTag(); placeDeskCta(); }
}
function navTheme(p) {
  const r = story.getBoundingClientRect();
  const past = html.dataset.mode === 'poster' ? scrollY > innerHeight * 0.7 : manfaat.getBoundingClientRect().top < 72;
  const th = past ? 'light' : (html.dataset.mode !== 'poster' && p >= 0.9 ? 'room' : 'sky');
  if (nav.dataset.theme !== th) nav.dataset.theme = th;
  // mobile bar: a small scroll hint during the sky story, the CTA once the classroom is reached
  // poster mode: the hint gives way to the CTA as soon as the paper sheet reaches the bar (white text on paper would vanish)
  const cue = html.dataset.mode === 'poster' ? manfaat.getBoundingClientRect().top > innerHeight - 96 : p < 0.9 && !past;
  if (mbar.classList.contains('cue') !== cue) mbar.classList.toggle('cue', cue);
}
// each tap moves the story to its next stop: backs touching, then the classroom
const STOPS = [0.46, 1];
$('scrollBtn').addEventListener('click', () => {
  const behavior = reducedMotion ? 'instant' : 'smooth';
  if (html.dataset.mode === 'poster') { scrollTo({ top: scrollY + story.getBoundingClientRect().bottom, behavior }); return; }
  const next = STOPS.find((s) => s > S.p + 0.02) ?? 1;
  scrollTo({ top: tl.scrollYFor(next), behavior });
});
function tick(now) {
  const dt = Math.min(0.1, (now - S.last) / 1000); S.last = now;
  const t = (now - S.t0) / 1000;
  if (html.dataset.mode !== 'poster') {
    S.p = S.state === 'story' ? tl.step(dt) : tl.value;
    if (S.layers && S.p < 0.84) {
      const sun = S.layers.update(t, S.p);
    }
    if (S.sky) S.sky.setScroll(Math.min(S.p, 0.84));
    beats(S.p, t);
  }
  if (S.state === 'story') navTheme(S.p);
  // the classroom dims as the paper sheet covers it
  if (html.dataset.mode !== 'poster' && S.state === 'story') {
    const c = Math.min(1, Math.max(0, 1 - manfaat.getBoundingClientRect().top / innerHeight));
    if (Math.abs(c - (S.cover ?? -1)) > 0.002) { S.cover = c; story.style.setProperty('--cover', c.toFixed(3)); }
  }
  requestAnimationFrame(tick);
}

// ---- lazy 3D: sky first (tiny), then characters, then the classroom
function afterLoadIdle(cb, timeout = 2500) {
  const run = () => ('requestIdleCallback' in window ? requestIdleCallback(cb, { timeout }) : setTimeout(cb, 200));
  document.readyState === 'complete' ? run() : addEventListener('load', run, { once: true });
}
const isMob = () => innerWidth <= 600 || innerWidth < innerHeight;
function startSky() {
  try {
    S.sky = createSkySea({ back: $('sky'), front: $('skyFront') }, { scale: isMob() ? 0.6 : 0.75, cloudScale: isMob() ? 0.36 : 0.42 });
    if (!S.sky) throw new Error('no webgl');
    S.sky.drawOnce(); S.sky.start(); hero.classList.add('sky-on');
    addEventListener('resize', () => S.sky.setScale(isMob() ? 0.6 : 0.75));
  } catch (e) { console.warn('sky unavailable', e); S.sky = null; }
}
async function startCharacters() {
  const m = await import('./hero-scene.js?v=ed2c83c6ab');
  S.hs = await m.createHeroScene({ canvas: $('chars'), container: stage, isMobile: isMob(), rigDebug, sunHex: S.scene.sun.colorHex });
  S.hs.update(0, { close: 0, light: 0 }); S.hs.render();
  S.rb = createRibbons({ back: $('ribbonBack'), front: $('ribbonFront') });
  await raf();
  hero.classList.add('chars-on');
}
async function startClassroom() {
  const mod = await import('../scene/classroom3d.js?v=ed2c83c6ab');
  S.c3d = await mod.init({ container: stage, canvas: canvasGL, sceneData: S.scene, startAt: wantedState === 'hero' ? 'hero' : 'desk',
    glbUrl: 'assets/3d/classroom.glb', dracoPath: 'vendor/three/addons/libs/draco/gltf/', onFrame: () => {} });
  S.c3d.setPaused('story', S.state === 'story' && S.p < 0.78);
  S.c3d.renderOnce(); await raf(); await raf();
  S.canvasOn = true; hero.classList.add('canvas-on');
  if (!reducedMotion) setTimeout(() => S.c3d && S.c3d.setBreath(S.state === 'story' ? 1 : 0), 900);
}
const firstScrollOr = (ms) => new Promise((res) => {
  if (scrollY > 40) return res();
  const done = () => { removeEventListener('scroll', done); clearTimeout(t); res(); };
  const t = setTimeout(done, ms);
  addEventListener('scroll', done, { passive: true });
});
async function start3D() {
  try {
    startSky();
    if (!S.sky) throw new Error('sky');
    await startCharacters();
    html.dataset.mode = '3d';
    // the classroom (1.6 MB GLB + Draco decode) is only seen at the end of the story: fetch it once the visitor starts
    // scrolling, or after a quiet spell on the hero, instead of competing with the first screen
    if (debugP == null && wantedState === 'hero') await firstScrollOr(6000); else await wait(200);
    await startClassroom();
  } catch (err) {
    console.warn('3D unavailable, static hero:', err);
    S.hs?.dispose(); S.hs = null; S.c3d = null; S.canvasOn = false; toPosterLate(); hero.classList.remove('sky-on', 'chars-on');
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
    story.style.setProperty('--cover', '0');
    S.cover = 0;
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
  story.style.setProperty('--cover', '0'); S.cover = 0;
  tl.freeze(true); html.classList.add('lock');
  setBelowInert(true);
  hero.classList.add('away'); document.body.classList.add('leaving');
  scrollTo({ top: 0, behavior: 'instant' });
  nav.inert = true; heroText.inert = true; $('mbar').inert = true;
  S.state = 'flying';
  if (html.dataset.mode === 'poster') { hero.style.setProperty('--roomO', 1); hero.classList.add('room-on'); }
  if (S.c3d && S.canvasOn) await S.c3d.goToDesk(instant ? 1 : DOLLY_MS);
  loadDeskPoster(); try { await posterDesk.decode(); } catch { /* ignore */ }
  hero.classList.add('desk-poster');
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
  if (S.c3d && S.canvasOn) await S.c3d.goToHero(DOLLY_MS); else await wait(reducedMotion ? 220 : 650);
  if (html.dataset.mode === 'poster') {
    hero.style.setProperty('--roomO', 0); hero.classList.remove('room-on');
  }
  setBelowInert(false);
  html.classList.remove('lock');
  document.body.classList.remove('leaving');
  tailKey = '';
  if (html.dataset.mode === 'poster') {
    scrollTo({ top: 0, behavior: 'instant' });
  } else {
    scrollTo({ top: tl.scrollYFor(1), behavior: 'instant' });
    tl.snap();
    S.p = 1;
    beats(1, (performance.now() - S.t0) / 1000);
  }
  story.style.setProperty('--cover', '0'); S.cover = 0;
  await raf();
  S.state = 'story';
  nav.inert = false; heroText.inert = false; $('mbar').inert = false;
  hero.classList.remove('away');
  tl.freeze(false); tl.snap();
  navTheme(S.p);
  const focusTarget = S.opener && S.opener.isConnected && S.opener.closest('#story, #mbar, #nav') ? S.opener : $('desk-btn');
  focusTarget?.focus({ preventScroll: true });
  S.busy = false;
}
addEventListener('scroll', () => {
  if ((S.state === 'flying' || S.state === 'paper') && scrollY !== 0) scrollTo({ top: 0, behavior: 'instant' });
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

// ---- boot
async function boot() {
  initSections({ reduced: reducedMotion });
  initBukti({ reduced: reducedMotion });
  initReviews();
  S.layers = createSkyLayers(stage, { animate: !window.__skip3d });  // place the sky stills before any waiting
  S.layers.layout(); S.layers.update(0, 0);
  const [reason, scene] = await Promise.all([skipReason(), fetch('assets/3d/scene.json').then((r) => r.json())]);
  S.scene = scene;
  if (reason) { toPosterLate(); S.layers.setAnimate(false); } else html.dataset.mode = 'pending';
  layoutPoster(); size();
  S.layers.layout(); S.layers.update(0, 0);
  if (reason) setTimeout(() => S.layers.load(['front']), 0);   // the still front clouds are only needed without the shader
  hero.classList.add('ready');
  new ResizeObserver(() => { layoutPoster(); tl.read(); S.layers.layout(); if (html.dataset.mode === 'poster') S.layers.update(0, 0); }).observe(stage);
  afterLoadIdle(loadDeskPoster, 4000);
  requestAnimationFrame(tick);
  if (reason) { console.info('3D skipped:', reason); await applyDebug(); }
  else afterLoadIdle(async () => { await start3D(); await applyDebug(); });
}
async function applyDebug() {
  if (debugP != null && html.dataset.mode !== 'poster') { scrollTo({ top: tl.scrollYFor(debugP), behavior: 'instant' }); tl.snap(); S.p = tl.value; beats(S.p, 1); }
  if (wantedState !== 'hero') {
    if (S.c3d) S.c3d.jumpTo('desk');
    if (html.dataset.mode !== 'poster') { scrollTo({ top: tl.scrollYFor(1), behavior: 'instant' }); tl.snap(); S.p = 1; beats(1, 1); }
    if (wantedState === 'desk') { hero.classList.add('away'); document.body.classList.add('leaving'); S.state = 'desk'; if (html.dataset.mode === 'poster') { hero.style.setProperty('--roomO', 1); hero.classList.add('room-on'); } loadDeskPoster(); try { await posterDesk.decode(); } catch {} hero.classList.add('desk-poster'); }
    else {
      await openPaper({ instant: true });
      const q = /^q(\d+)$/.exec(wantedState);
      if (wantedState === 'page2' || q) quiz.debug('q', q ? +q[1] - 1 : 0);
      else if (wantedState === 'result') quiz.debug('result', qs.get('type'));
    }
    await wait(300); hero.classList.remove('instant');
  }
  window.__story = { jump(p) { scrollTo({ top: tl.scrollYFor(p), behavior: 'instant' }); tl.snap(); S.p = tl.value; beats(S.p, (performance.now() - S.t0) / 1000); return S.p; }, tl, S };
  html.dataset.ready = '1';
}
boot();
