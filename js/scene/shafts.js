// Volumetric-looking sun shafts: one beam volume per window, extruded along sun.direction down to the floor.
// Each pixel analytically finds the ray's entry into the (convex) volume, then integrates a few samples of a
// density made of crisp window-plane edges, louvre/mullion stripes and a slow shimmer. Additive, depthTest on, depthWrite off.
import * as THREE from 'three';
import { sunWindows } from './windows.js?v=faf6005a95';

const VERT = /* glsl */`
varying vec3 vWorld;
void main(){
  vec4 w = modelMatrix * vec4(position,1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const makeFrag = (steps) => /* glsl */`
precision highp float;
varying vec3 vWorld;
uniform vec3 uSunDir;      // direction the light travels
uniform vec3 uColor;
uniform vec3 uP0, uN, uR, uU;  // window centre, normal (into the room), right, up
uniform vec2 uHalf;            // half width / half height of the window
uniform float uDn;             // dot(sunDir, normal)
uniform float uTime;
uniform float uGain;
uniform float uFade;       // 0..1 master fade
const int STEPS = ${steps};

float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z);
}
void clipFace(float a, float b, inout float sEnter, inout float sExit){
  float s = -a / (abs(b) < 1e-6 ? 1e-6 : b);
  if(b > 0.0) sEnter = max(sEnter, s);
  else sExit = min(sExit, s);
}
float density(float t, vec2 W, float py){
  float ex = uHalf.x - abs(W.x), ey = uHalf.y - abs(W.y);
  float pen = 0.022 + 0.010*t;                            // crisp edge, penumbra grows slowly with distance
  float edge = smoothstep(0.0, pen, min(ex,ey));
  float along = smoothstep(0.12, 1.1, t) * (1.0 - smoothstep(1.6, 4.9, t));
  float floorF = smoothstep(0.02, 1.0, py);
  float blades = 0.5 + 0.5*cos(6.2831853*W.y/0.115);     // nako louvre blades
  blades = smoothstep(0.15, 0.85, blades);
  float mull = 1.0 - 0.55*(1.0 - smoothstep(0.012, 0.045, abs(W.x))); // centre mullion
  float contrast = 0.55*exp(-t*0.28);
  float stripes = mix(1.0, 0.45 + 0.55*blades, contrast) * mull;
  float shim = 1.0 + 0.07*sin(uTime*0.55 + W.y*4.0 + W.x*2.3);
  float n = noise(vec3(W*2.1, t*0.9) + vec3(0.0, uTime*0.03, uTime*0.02));
  float body = mix(0.86, 1.12, n);
  return edge * along * floorF * stripes * shim * body;
}
void main(){
  vec3 O = cameraPosition;
  vec3 D = vWorld - O;
  float sExit = length(D);
  D /= sExit;
  // Precompute linear ray coeffs once: t(s) = tO + tD*s, W(s) = WO + WD*s
  vec3 relO = O - uP0;
  float invDn = 1.0 / uDn;
  float tO = dot(relO, uN) * invDn;
  float tD = dot(D, uN) * invDn;
  vec3 qO = relO - uSunDir * tO;
  vec3 qD = D - uSunDir * tD;
  vec2 WO = vec2(dot(qO, uR), dot(qO, uU));
  vec2 WD = vec2(dot(qD, uR), dot(qD, uU));
  float sEnter = 0.0;
  clipFace(WO.x + uHalf.x, WD.x, sEnter, sExit);
  clipFace(uHalf.x - WO.x, -WD.x, sEnter, sExit);
  clipFace(WO.y + uHalf.y, WD.y, sEnter, sExit);
  clipFace(uHalf.y - WO.y, -WD.y, sEnter, sExit);
  clipFace(tO, tD, sEnter, sExit);
  clipFace(O.y, D.y, sEnter, sExit);
  if(sEnter >= sExit) discard;
  float ds = (sExit - sEnter) / float(STEPS);
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453);
  float s0 = sEnter + (0.15 + 0.7*jitter) * ds;
  float t = tO + tD * s0, dt = tD * ds;
  vec2 W = WO + WD * s0, dW = WD * ds;
  float py = O.y + D.y * s0, dpy = D.y * ds;
  float acc = 0.0;
  for(int i=0;i<STEPS;i++){
    acc += density(t, W, py) * ds;
    t += dt; W += dW; py += dpy;
  }
  float phase = 1.0 - 0.62 * smoothstep(0.72, 0.96, dot(D, -uSunDir)); // tame the glare when looking straight down a beam
  float I = acc * uGain * uFade * phase;
  gl_FragColor = vec4(uColor * I, 1.0);
}`;

export function createShafts(scene, { windows, sun, gain = 0.2, steps = 10 }) {
  const fragSrc = makeFrag(steps);
  const group = new THREE.Group();
  group.name = 'Shafts';
  const color = new THREE.Color(sun.colorHex).convertLinearToSRGB(); // shader works in display space
  const col = new THREE.Vector3(color.r, color.g, color.b);
  const uniforms = { uTime: { value: 0 }, uFade: { value: 1 } };
  const mats = [];
  for (const w of sunWindows(windows, sun.direction)) {
    const d = w.d;
    const far = w.c.map((p) => p.clone().addScaledVector(d, p.y / -d.y)); // along d until y = 0
    const V = [...w.c, ...far]; // 0..3 window, 4..7 floor
    const q = [[0,1,2,3],[7,6,5,4],[0,4,5,1],[3,2,6,7],[0,3,7,4],[1,5,6,2]];
    const pos = [];
    for (const f of q) for (const i of [0,1,2,0,2,3]) pos.push(V[f[i]].x, V[f[i]].y, V[f[i]].z);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: fragSrc,
      uniforms: {
        uSunDir: { value: d.clone() }, uColor: { value: col.clone() }, uP0: { value: w.center }, uN: { value: w.n }, uR: { value: w.r },
        uU: { value: w.u }, uHalf: { value: new THREE.Vector2(w.hw, w.hh) }, uDn: { value: w.dn },
        uGain: { value: gain }, uTime: uniforms.uTime, uFade: uniforms.uFade,
      },
      side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending,
      depthTest: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = true; mesh.renderOrder = 10; mesh.name = 'Shaft_' + w.name;
    group.add(mesh); mats.push(mat);
  }
  scene.add(group);
  return {
    group, uniforms, count: mats.length,
    update(t) { uniforms.uTime.value = t; },
    setGainScale(k) { for (const m of mats) m.uniforms.uGain.value = gain * k; },
    setFade(v) { uniforms.uFade.value = v; },
    dispose() { group.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); scene.remove(group); },
  };
}
