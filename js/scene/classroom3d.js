// Reusable 3D classroom: loads the baked GLB, runs the "living classroom" loops, owns the camera.
// API: init(opts) / goToDesk() / goToHero() / projectPaperCorners() / dispose()  (+ small helpers).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createShafts } from './shafts.js?v=2c99297a89';
import { createDust } from './dust.js?v=2c99297a89';
import { heroPose, deskPose, project, easeInOut, MOBILE_MQ } from './camera-math.js?v=2c99297a89';

const DEG = Math.PI / 180;
const MAX_PX = 3_000_000;
let S = null; // singleton state

const mq = (q) => matchMedia(q).matches;

export async function init({ container, canvas, sceneData, glbUrl, dracoPath, onFrame, startAt = 'hero', startPaused = false, quality } = {}) {
  if (S) dispose();
  const isMobile = mq('(pointer: coarse)') || mq('(max-width: 600px)');
  const maxDpr = 1.5;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'default' });
  renderer.toneMapping = THREE.NoToneMapping;       // textures are baked + already tone-mapped
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xe9e2d4, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120);

  const draco = new DRACOLoader().setDecoderPath(dracoPath);
  const loader = new GLTFLoader().setDRACOLoader(draco);
  let gltf;
  try {
    gltf = await loader.loadAsync(glbUrl);
  } finally {
    draco.dispose();
  }
  scene.add(gltf.scene);

  const byName = {};
  const textures = [];
  const seenTex = new Set();
  gltf.scene.traverse((o) => {
    if (o.name) byName[o.name] = o;
    if (o.isMesh && o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        m.toneMapped = false;
        for (const k in m) {
          const v = m[k];
          if (v && v.isTexture && !seenTex.has(v)) { seenTex.add(v); textures.push(v); }
        }
      }
    }
  });
  // the paper is baked into the desk texture: hide the helper plane (avoids a second, z-fighting sheet)
  if (byName.Paper_Anchor) byName.Paper_Anchor.visible = false;

  const fan = byName.Fan_Blades, hand = byName.Clock_SecondHand, curL = byName.Curtain_L, curR = byName.Curtain_R;
  const fanBase = fan ? fan.rotation.y : 0;

  const gainParam = parseFloat(new URLSearchParams(location.search).get('sg')); // debug: shaft gain
  const shafts = createShafts(scene, { windows: sceneData.windows, sun: sceneData.sun, steps: 10, ...(gainParam ? { gain: gainParam } : {}) });
  const dust = createDust(scene, { windows: sceneData.windows, sun: sceneData.sun, count: isMobile ? 220 : 340, pixelRatio: 1 });

  const paused = new Set();
  if (startPaused) paused.add(typeof startPaused === 'string' ? startPaused : 'story');

  S = {
    THREE, renderer, scene, camera, gltf, shafts, dust, sceneData, container, canvas, onFrame, isMobile, maxDpr,
    W: 1, H: 1, rectLeft: 0, rectTop: 0, dpr: 0, lastFov: 0, lastAspect: 0, needsResize: false, resizeRaf: 0,
    mode: startAt, tween: null, breath: 0, breathTarget: 0, pointer: { x: 0, y: 0, sx: 0, sy: 0 },
    paused, raf: 0, t0: performance.now(), last: performance.now(), clock: 0, disposed: false,
    fan, hand, curL, curR, fanBase, mobilePoster: mq(MOBILE_MQ), parallax: !isMobile && mq('(hover: hover) and (pointer: fine)'),
    handLast: -1, handT0: 0,
  };
  resize();
  placeCamera(performance.now(), 0);
  const ro = new ResizeObserver((entries) => {
    if (!S || S.disposed) return;
    if (S.paused.size) { S.needsResize = true; return; }
    const cr = entries[entries.length - 1]?.contentRect;
    if (S.resizeRaf) return;
    S.resizeRaf = requestAnimationFrame(() => {
      if (!S || S.disposed) return;
      S.resizeRaf = 0;
      if (S.paused.size) { S.needsResize = true; return; }
      resize(cr);
    });
  });
  ro.observe(container); S.ro = ro;
  S.onPointer = (e) => {
    if (!S || S.disposed || S.paused.size) return;
    S.pointer.x = ((e.clientX - S.rectLeft) / S.W) * 2 - 1;
    S.pointer.y = ((e.clientY - S.rectTop) / S.H) * 2 - 1;
  };
  if (S.parallax) addEventListener('pointermove', S.onPointer, { passive: true });
  S.onVis = () => setPaused('hidden', document.hidden);
  document.addEventListener('visibilitychange', S.onVis);
  S.io = new IntersectionObserver((es) => setPaused('offscreen', !es[es.length - 1].isIntersecting));
  S.io.observe(container);

  // Stagger GPU texture uploads + async shader compile across frames so cold-GLB scroll never drops a frame
  const yieldFrame = () => (document.hidden ? Promise.resolve() : new Promise((r) => requestAnimationFrame(r)));
  await yieldFrame();
  if (!S || S.disposed) return api();
  if (typeof renderer.initTexture === 'function' && textures.length) {
    let weight = 0;
    for (let i = 0; i < textures.length; i++) {
      if (!S || S.disposed) return api();
      const tex = textures[i];
      renderer.initTexture(tex);
      const tw = tex.image?.width || 512;
      weight += tw >= 1024 ? 2 : 1;
      if (weight >= 2) { weight = 0; await yieldFrame(); }
    }
  }
  if (!S || S.disposed) return api();
  await yieldFrame();
  if (!S || S.disposed) return api();
  if (typeof renderer.compileAsync === 'function') await renderer.compileAsync(scene, camera);
  else renderer.compile(scene, camera);
  await yieldFrame();
  if (!S || S.disposed) return api();

  if (!S.paused.size) animate();
  return api();
}

function api() {
  return { projectWorld, getContext, addUpdater, setPoseHook, goToDesk, goToHero, projectPaperCorners, projectBoard, jumpTo, setPaused, setBreath, renderOnce, resize, dispose,
    get canvas() { return S.canvas; }, get mode() { return S.mode; }, getPose };
}

// ---- poses --------------------------------------------------------------
function basePose(which) {
  const { W, H, sceneData, mobilePoster } = S;
  if (which === 'desk') return deskPose(sceneData, W, H);
  const p = heroPose(sceneData, W, H, mobilePoster);
  return S.poseHook ? S.poseHook(p, W, H) : p;   // landing page: scroll-driven dolly
}
// extension points for page-level scenes (characters, sparks) that live in the same THREE.Scene
export function getContext() { return { THREE, scene: S.scene, camera: S.camera, renderer: S.renderer, sceneData: S.sceneData, isMobile: S.isMobile, get W() { return S.W; }, get H() { return S.H; }, maxDpr: S.maxDpr }; }
export function addUpdater(fn) { (S.updaters ||= []).push(fn); }
export function setPoseHook(fn) { S.poseHook = fn; S.dirty = true; }
export function getPose() {
  const { camera } = S;
  return { pos: camera.position.toArray(), quat: camera.quaternion.toArray(), fov: camera.fov };
}

function syncProj(fov) {
  const aspect = S.W / S.H;
  if (Math.abs(fov - S.lastFov) > 1e-4 || Math.abs(aspect - S.lastAspect) > 1e-4) {
    S.camera.fov = fov;
    S.camera.aspect = aspect;
    S.camera.updateProjectionMatrix();
    S.lastFov = fov;
    S.lastAspect = aspect;
  }
}

function resize(rect) {
  if (!S) return;
  const br = S.container.getBoundingClientRect();
  S.rectLeft = br.left; S.rectTop = br.top;
  const W = Math.max(1, Math.round(rect && rect.width > 0 ? rect.width : br.width));
  const H = Math.max(1, Math.round(rect && rect.height > 0 ? rect.height : br.height));
  const baseDpr = Math.min(window.devicePixelRatio || 1, S.maxDpr);
  const dpr = Math.min(baseDpr, Math.sqrt(MAX_PX / (W * H)));
  S.mobilePoster = mq(MOBILE_MQ);
  if (W === S.W && H === S.H && Math.abs(dpr - S.dpr) < 1e-3) { S.needsResize = false; return; }
  S.W = W; S.H = H; S.dpr = dpr; S.needsResize = false;
  S.renderer.setPixelRatio(dpr);
  S.renderer.setSize(S.W, S.H, false);
  syncProj(S.camera.fov);
  S.shafts.setGainScale(S.W / S.H < 0.8 ? 1.5 : 1); // portrait: windows sit at the edges, make the beams read
  S.dust.setView(S.H * dpr, 50, dpr);
  S.dirty = true;
}

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
function applyPose(p) {
  S.camera.position.set(p.pos[0], p.pos[1], p.pos[2]);
  S.camera.quaternion.set(p.quat[0], p.quat[1], p.quat[2], p.quat[3]);
  syncProj(p.fov);
}

function placeCamera(now, dt) {
  const t = (now - S.t0) / 1000;
  if (S.tween) {
    const tw = S.tween, k = Math.min(1, (now - tw.start) / tw.dur), e = easeInOut(k);
    const to = basePose(tw.to), fp = tw.from.pos, tp = to.pos;
    S.camera.position.set(
      fp[0] + (tp[0] - fp[0]) * e,
      fp[1] + (tp[1] - fp[1]) * e + Math.sin(Math.PI * e) * tw.arc,
      fp[2] + (tp[2] - fp[2]) * e
    );
    _q.set(tw.from.quat[0], tw.from.quat[1], tw.from.quat[2], tw.from.quat[3]);
    _q2.set(to.quat[0], to.quat[1], to.quat[2], to.quat[3]);
    _q.slerp(_q2, e);
    S.camera.quaternion.copy(_q);
    syncProj(tw.from.fov + (to.fov - tw.from.fov) * e);
    if (k >= 1) { S.mode = tw.to; const done = tw.resolve; S.tween = null; done(); }
    return;
  }
  const p = basePose(S.mode);
  applyPose(p);
  // breathing + pointer parallax (hero only, and only once the canvas is showing; ramps in/out smoothly)
  S.breath += (S.breathTarget - S.breath) * Math.min(1, dt * 2.5);
  const b = S.breath * (S.mode === 'hero' ? 1 : 0);
  if (b > 0.001) {
    const px = S.pointer, k = Math.min(1, dt * 3);
    px.sx += (px.x - px.sx) * k; px.sy += (px.y - px.sy) * k;
    const lim = 1.5 * DEG;
    const yaw = -px.sx * lim * (S.parallax ? 1 : 0), pitch = -px.sy * lim * 0.6 * (S.parallax ? 1 : 0);
    S.camera.position.x += Math.sin(t * 0.55) * 0.018 * b + (S.parallax ? px.sx * 0.03 * b : 0);
    S.camera.position.y += Math.sin(t * 0.43 + 1.3) * 0.014 * b;
    S.camera.position.z += Math.sin(t * 0.31) * 0.02 * b;
    _e.set(pitch * b + Math.sin(t * 0.37) * 0.12 * DEG * b, yaw * b, Math.sin(t * 0.29) * 0.08 * DEG * b, 'YXZ');
    _q.setFromEuler(_e); S.camera.quaternion.multiply(_q);
  }
}

// ---- tweens ---------------------------------------------------------------
function tweenTo(to, dur) {
  return new Promise((resolve) => {
    const from = getPose();
    S.tween = { from, to, start: performance.now(), dur, arc: to === 'desk' ? 0.22 : 0.16, resolve };
    S.breathTarget = 0; S.breath = 0;
    wake();
  });
}
export function goToDesk(dur = 1800) { if (S.mode === 'desk' && !S.tween) return Promise.resolve(); return tweenTo('desk', dur); }
export function goToHero(dur = 1800) {
  if (S.mode === 'hero' && !S.tween) return Promise.resolve();
  return tweenTo('hero', dur).then(() => { S.breathTarget = 1; });
}
export function jumpTo(which) { S.tween = null; S.mode = which; S.breath = 0; S.breathTarget = which === 'hero' ? 1 : 0; placeCamera(performance.now(), 0); renderOnce(); }
export function setBreath(v) { S.breathTarget = v; }

// ---- projection (px relative to the container) -------------------------------
const _projV = new THREE.Vector3();
const _boardOut = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
const _paperOut = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
function projectInto(arr, out) {
  S.camera.updateMatrixWorld(true);
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    _projV.set(p[0], p[1], p[2]).project(S.camera);
    out[i].x = (_projV.x * 0.5 + 0.5) * S.W;
    out[i].y = (0.5 - _projV.y * 0.5) * S.H;
  }
  return out;
}
function projectPoints(arr) {
  S.camera.updateMatrixWorld(true);
  const out = new Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    _projV.set(p[0], p[1], p[2]).project(S.camera);
    out[i] = { x: (_projV.x * 0.5 + 0.5) * S.W, y: (0.5 - _projV.y * 0.5) * S.H };
  }
  return out;
}
export function projectPaperCorners() { return projectInto(S.sceneData.paperAnchor.corners_TL_TR_BR_BL, _paperOut); }
export function projectWorld(pts) { return projectPoints(pts); }
export function projectBoard() { return projectInto(S.sceneData.chalkboard.corners_TL_TR_BR_BL, _boardOut); }

// ---- loop ------------------------------------------------------------------
function setPaused(reason, on) { on ? S.paused.add(reason) : S.paused.delete(reason); if (!on) wake(); }
function wake() {
  if (!S || S.disposed || S.raf || S.paused.size) return;
  if (S.needsResize) resize();
  S.last = performance.now();
  S.raf = requestAnimationFrame(animate);
}

const _sq = new THREE.Quaternion(), _se = new THREE.Euler();
function swayCurtain(node, aboutZ, aboutX) {
  if (!node) return;
  if (!node.userData.rest) node.userData.rest = node.quaternion.clone();
  _se.set(aboutX, 0, aboutZ, 'XYZ'); _sq.setFromEuler(_se);          // billow towards the room (world X) and along the wall (world Z)
  node.quaternion.copy(_sq).multiply(node.userData.rest);
}

function updateAnimated(now) {
  const t = (now - S.t0) / 1000;
  if (S.fan) S.fan.rotation.y = S.fanBase + (t / 2.4) * Math.PI * 2;
  if (S.hand) {
    const epoch = Date.now(), ms = epoch % 1000, sec = Math.floor(epoch / 1000) % 60;
    const e = 1 - Math.pow(1 - Math.min(1, ms / 140), 3); // quick tick, then rest (like a quartz movement)
    S.hand.rotation.z = -(sec + e) * 6 * DEG;
  }
  const sway = (ph, a) => Math.sin(t * 0.55 + ph) * 0.6 + Math.sin(t * 0.93 + ph * 2.1) * 0.3 + Math.sin(t * 0.21 + ph * 0.7) * 0.4;
  // curtains hang on the side walls and their nodes carry a 90 deg turn: sway about WORLD axes on top of the rest orientation
  swayCurtain(S.curL, sway(0.0) * 1.4 * DEG, sway(1.7) * 0.9 * DEG);
  swayCurtain(S.curR, sway(3.1) * 1.4 * DEG, sway(4.6) * 0.9 * DEG);
  S.shafts.update(t); S.dust.update(t);
  if (S.updaters) for (const u of S.updaters) u(t, now);
}

function animate() {
  if (!S || S.disposed) return;
  S.raf = 0;
  if (S.paused.size) return;
  if (S.needsResize) resize();
  const now = performance.now(), dt = Math.min(0.1, (now - S.last) / 1000); S.last = now;
  updateAnimated(now);
  placeCamera(now, dt);
  S.renderer.render(S.scene, S.camera);
  if (S.onFrame) S.onFrame({ camera: S.camera, mode: S.mode, tweening: !!S.tween });
  S.raf = requestAnimationFrame(animate);
}
export function renderOnce() {
  if (!S || S.disposed) return;
  if (S.needsResize) resize();
  updateAnimated(performance.now());
  S.renderer.render(S.scene, S.camera);
  if (S.onFrame) S.onFrame({ camera: S.camera, mode: S.mode, tweening: !!S.tween });
}

export function dispose() {
  if (!S) return;
  S.disposed = true; cancelAnimationFrame(S.raf);
  if (S.resizeRaf) { cancelAnimationFrame(S.resizeRaf); S.resizeRaf = 0; }
  S.ro?.disconnect(); S.io?.disconnect();
  removeEventListener('pointermove', S.onPointer); document.removeEventListener('visibilitychange', S.onVis);
  S.shafts.dispose(); S.dust.dispose();
  S.scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) { for (const k of Object.keys(o.material)) { const v = o.material[k]; if (v && v.isTexture) v.dispose(); } o.material.dispose(); }
  });
  S.renderer.dispose(); S.renderer.forceContextLoss();
  S = null;
}
