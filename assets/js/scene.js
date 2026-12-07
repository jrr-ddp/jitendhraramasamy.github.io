/* =====================================================================
   JRR Portfolio — 3D particle scene (Three.js)
   A single particle system that morphs between shapes as you scroll
   through sections. Listens to "section:change" and "theme:change".
   ===================================================================== */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('webgl');
const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Per-section look: shape, placement, tilt, opacity ---------- */
// x / y are fractions of the visible half-width / half-height.
const SECTIONS = {
  home:          { shape: 0, x: 0.43, y: 0.02, s: 1.0,  tilt: 0.0,  o: 1.0  },
  about:         { shape: 1, x: -0.52, y: 0.02, s: 1.25, tilt: 0.35, o: 0.75 },
  skills:        { shape: 2, x: 0.0,  y: 0.0,  s: 1.05, tilt: 0.55, o: 0.38 },
  qualification: { shape: 3, x: 0.0,  y: 0.0,  s: 1.15, tilt: 0.05, o: 0.45 },
  services:      { shape: 4, x: 0.0,  y: 0.0,  s: 1.2,  tilt: 1.05, o: 0.4  },
  portfolio:     { shape: 5, x: 0.0,  y: -0.5, s: 1.0,  tilt: 0.38, o: 0.55 },
  testimonials:  { shape: 0, x: 0.0,  y: 0.0,  s: 1.35, tilt: 0.0,  o: 0.4  },
  contact:       { shape: 1, x: 0.55, y: 0.05, s: 0.85, tilt: 0.3,  o: 0.55 },
  footer:        { shape: 4, x: 0.0,  y: -0.55, s: 1.6, tilt: 1.25, o: 0.3  },
};
const SHAPE_COUNT = 6;
const WAVE = 5;

const PALETTE = {
  dark:  { a: '#c9a86a', b: '#6f8fc4', c: '#f3e2bd', dust: '#b8ad98', blending: THREE.AdditiveBlending, gain: 0.9 },
  light: { a: '#a3834a', b: '#1f3a5f', c: '#c4a56b', dust: '#8d929c', blending: THREE.NormalBlending, gain: 0.8 },
};

/* ---------- Shaders ---------- */
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x - floor(x * (1.0/289.0)) * 289.0;}
vec4 mod289(vec4 x){return x - floor(x * (1.0/289.0)) * 289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159 - 0.85373472095314 * r;}
float snoise(vec3 v){
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
            i.z + vec4(0.0, i1.z, i2.z, 1.0))
          + i.y + vec4(0.0, i1.y, i2.y, 1.0))
          + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 105.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}`;

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uW[${SHAPE_COUNT}];
uniform float uSize;
uniform float uPixelRatio;
uniform float uMorph;

attribute vec3 aShape1;
attribute vec3 aShape2;
attribute vec3 aShape3;
attribute vec3 aShape4;
attribute vec3 aShape5;
attribute float aRandom;

varying float vAlpha;
varying float vMix;

${NOISE}

void main() {
  vec3 p = position * uW[0] + aShape1 * uW[1] + aShape2 * uW[2]
         + aShape3 * uW[3] + aShape4 * uW[4] + aShape5 * uW[5];

  float t = uTime * 0.22;
  float n = snoise(p * 0.7 + vec3(t, t * 0.7, -t));
  vec3 dir = normalize(p + vec3(0.0001, 0.0002, 0.0003));

  // Gentle breathing + a swirl that kicks in while morphing
  p += dir * n * (0.07 + uMorph * 0.85);
  float ang = uMorph * (aRandom - 0.5) * 3.2;
  float ca = cos(ang); float sa = sin(ang);
  p.xz = mat2(ca, -sa, sa, ca) * p.xz;

  // Wave plane ripples
  p.y += uW[${WAVE}] * sin(p.x * 1.6 + uTime * 0.9) * cos(p.z * 1.4 + uTime * 0.6) * 0.14;

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float size = uSize * (0.35 + aRandom * 0.95);
  gl_PointSize = size * uPixelRatio / -mv.z;

  float depth = smoothstep(-10.0, -4.0, mv.z);
  float twinkle = 0.7 + 0.3 * sin(uTime * (0.8 + aRandom * 2.2) + aRandom * 40.0);
  vAlpha = (0.3 + 0.7 * depth) * twinkle;
  vMix = clamp(p.y * 0.24 + 0.5 + (aRandom - 0.5) * 0.35, 0.0, 1.0);
}`;

const fragmentShader = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uOpacity;

varying float vAlpha;
varying float vMix;

void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = pow(smoothstep(0.5, 0.0, d), 1.5);
  vec3 col = mix(uColorA, uColorB, vMix);
  col = mix(col, uColorC, smoothstep(0.78, 1.0, vMix) * 0.55);
  gl_FragColor = vec4(col, a * vAlpha * uOpacity);
}`;

/* ---------- Shape builders ---------- */
function randomUnit() {
  const z = Math.random() * 2 - 1;
  const phi = Math.random() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(phi), z, r * Math.sin(phi)];
}

function buildShapes(N) {
  const sphere = new Float32Array(N * 3);
  const knot = new Float32Array(N * 3);
  const cube = new Float32Array(N * 3);
  const helix = new Float32Array(N * 3);
  const torus = new Float32Array(N * 3);
  const wave = new Float32Array(N * 3);

  const golden = Math.PI * (3 - Math.sqrt(5));

  // Cube surface grid
  const m = Math.max(8, Math.floor(Math.sqrt(N / 6)));
  const half = 1.25;

  // Torus grid
  const tu = Math.round(Math.sqrt(N * 2.6));
  const tv = Math.ceil(N / tu);

  // Wave grid
  const wx = Math.round(Math.sqrt(N * 2.4));
  const wz = Math.ceil(N / wx);

  for (let i = 0; i < N; i++) {
    const k = i * 3;

    /* 0 — Fibonacci sphere with a soft shell */
    const sy = 1 - (i / (N - 1)) * 2;
    const sr = Math.sqrt(1 - sy * sy);
    const th = golden * i;
    const R = 1.75 * (0.93 + Math.random() * 0.07);
    sphere[k] = Math.cos(th) * sr * R;
    sphere[k + 1] = sy * R;
    sphere[k + 2] = Math.sin(th) * sr * R;

    /* 1 — Torus knot (2,3) */
    const t = (i / N) * Math.PI * 2;
    const Rk = 1.1, rk = 0.48;
    const cxk = (Rk + rk * Math.cos(3 * t)) * Math.cos(2 * t);
    const cyk = (Rk + rk * Math.cos(3 * t)) * Math.sin(2 * t);
    const czk = rk * Math.sin(3 * t);
    const [ux, uy, uz] = randomUnit();
    const jr = 0.2 * Math.cbrt(Math.random());
    knot[k] = cxk + ux * jr;
    knot[k + 1] = cyk + uy * jr;
    knot[k + 2] = czk + uz * jr;

    /* 2 — Cube: grid on 6 faces, extra points on edges */
    if (i < m * m * 6) {
      const face = Math.floor(i / (m * m));
      const idx = i % (m * m);
      const a = (idx % m) / (m - 1) * 2 * half - half;
      const b = Math.floor(idx / m) / (m - 1) * 2 * half - half;
      const s = face % 2 === 0 ? half : -half;
      const axis = Math.floor(face / 2);
      const v = axis === 0 ? [s, a, b] : axis === 1 ? [a, s, b] : [a, b, s];
      cube[k] = v[0]; cube[k + 1] = v[1]; cube[k + 2] = v[2];
    } else {
      const edge = Math.floor(Math.random() * 12);
      const tt = Math.random() * 2 * half - half;
      const sA = (edge & 1) ? half : -half;
      const sB = (edge & 2) ? half : -half;
      const axis = edge % 3;
      const v = axis === 0 ? [tt, sA, sB] : axis === 1 ? [sA, tt, sB] : [sA, sB, tt];
      cube[k] = v[0]; cube[k + 1] = v[1]; cube[k + 2] = v[2];
    }

    /* 3 — DNA double helix (vertical) */
    const H = 5.4, turns = 2.6, hr = 0.95;
    if (i % 10 < 7) {
      const strand = i % 2;
      const ht = Math.random();
      const ang = ht * turns * Math.PI * 2 + strand * Math.PI;
      helix[k] = Math.cos(ang) * hr + (Math.random() - 0.5) * 0.08;
      helix[k + 1] = (ht - 0.5) * H + (Math.random() - 0.5) * 0.08;
      helix[k + 2] = Math.sin(ang) * hr + (Math.random() - 0.5) * 0.08;
    } else {
      const rungs = 34;
      const ht = (Math.floor(Math.random() * rungs) + 0.5) / rungs;
      const ang = ht * turns * Math.PI * 2;
      const u = Math.random() * 2 - 1;
      helix[k] = Math.cos(ang) * hr * u;
      helix[k + 1] = (ht - 0.5) * H;
      helix[k + 2] = Math.sin(ang) * hr * u;
    }

    /* 4 — Torus rings */
    const tuI = i % tu;
    const tvI = Math.floor(i / tu);
    const U = (tuI / tu) * Math.PI * 2;
    const V = (tvI / tv) * Math.PI * 2;
    const RT = 1.55, rT = 0.52;
    torus[k] = (RT + rT * Math.cos(V)) * Math.cos(U);
    torus[k + 1] = rT * Math.sin(V);
    torus[k + 2] = (RT + rT * Math.cos(V)) * Math.sin(U);

    /* 5 — Wave plane */
    const gx = (i % wx) / (wx - 1);
    const gz = Math.floor(i / wx) / (wz - 1);
    const X = (gx - 0.5) * 9.5;
    const Z = (gz - 0.5) * 5;
    wave[k] = X;
    wave[k + 1] = Math.sin(X * 0.9) * Math.cos(Z * 1.1) * 0.35;
    wave[k + 2] = Z;
  }

  return [sphere, knot, cube, helix, torus, wave];
}

/* ---------- Init ---------- */
function init() {
  if (!canvas) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    root.classList.add('no-webgl');
    return;
  }

  const isSmall = () => window.innerWidth < 768;
  const COUNT = isSmall() ? 4200 : 9000;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 7);

  /* Particles */
  const shapes = buildShapes(COUNT);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(shapes[0], 3));
  for (let s = 1; s < SHAPE_COUNT; s++) {
    geometry.setAttribute('aShape' + s, new THREE.BufferAttribute(shapes[s], 3));
  }
  const rand = new Float32Array(COUNT);
  for (let i = 0; i < COUNT; i++) rand[i] = Math.random();
  geometry.setAttribute('aRandom', new THREE.BufferAttribute(rand, 1));

  const weights = [1, 0, 0, 0, 0, 0];
  const uniforms = {
    uTime: { value: 0 },
    uW: { value: weights },
    uSize: { value: isSmall() ? 30 : 34 },
    uPixelRatio: { value: renderer.getPixelRatio() },
    uMorph: { value: 0 },
    uOpacity: { value: 0 },
    uColorA: { value: new THREE.Color() },
    uColorB: { value: new THREE.Color() },
    uColorC: { value: new THREE.Color() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;

  const group = new THREE.Group();
  group.add(points);
  scene.add(group);

  /* Background dust for depth */
  const DUST = isSmall() ? 350 : 700;
  const dustPos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 24;
    dustPos[i * 3 + 1] = (Math.random() - 0.5) * 16;
    dustPos[i * 3 + 2] = -2 - Math.random() * 10;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({ size: 0.03, sizeAttenuation: true, transparent: true, opacity: 0.55, depthWrite: false });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  /* Theme */
  const applyTheme = () => {
    const pal = root.dataset.theme === 'light' ? PALETTE.light : PALETTE.dark;
    uniforms.uColorA.value.set(pal.a);
    uniforms.uColorB.value.set(pal.b);
    uniforms.uColorC.value.set(pal.c);
    material.blending = pal.blending;
    material.needsUpdate = true;
    dustMat.color.set(pal.dust);
    dustMat.opacity = root.dataset.theme === 'light' ? 0.35 : 0.55;
    state.gain = pal.gain;
  };

  /* State */
  const state = {
    target: SECTIONS[window.__jrrSection] || SECTIONS.home,
    x: 0, y: 0, s: 0.6, tilt: 0, o: 0,
    spin: 0,
    mx: 0, my: 0, tmx: 0, tmy: 0,
    gain: 1,
  };

  applyTheme();

  const viewSize = () => {
    const h = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    return { w: h * camera.aspect, h };
  };

  // Place the shape for the current section immediately (no fly-in from 0,0)
  {
    const v = viewSize();
    const small = isSmall();
    state.x = small ? 0 : state.target.x * v.w / 2;
    state.y = state.target.y * v.h / 2;
    state.tilt = state.target.tilt;
    for (let i = 0; i < SHAPE_COUNT; i++) weights[i] = i === state.target.shape ? 1 : 0;
  }

  document.addEventListener('section:change', (e) => {
    const next = SECTIONS[e.detail && e.detail.id];
    if (next) state.target = next;
  });

  document.addEventListener('theme:change', applyTheme);

  window.addEventListener('pointermove', (e) => {
    state.tmx = (e.clientX / window.innerWidth) * 2 - 1;
    state.tmy = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  const onResize = () => {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(w, h, false);
    uniforms.uPixelRatio.value = renderer.getPixelRatio();
  };
  window.addEventListener('resize', onResize);

  /* Loop */
  const clock = new THREE.Clock();
  let first = true;

  const tick = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    const tgt = state.target;
    const small = isSmall();
    const v = viewSize();

    if (!reduceMotion) uniforms.uTime.value += dt;

    // Morph weights toward the target shape
    const km = 1 - Math.exp(-dt * (reduceMotion ? 6 : 2.1));
    let maxW = 0;
    for (let i = 0; i < SHAPE_COUNT; i++) {
      weights[i] += ((i === tgt.shape ? 1 : 0) - weights[i]) * km;
      if (weights[i] > maxW) maxW = weights[i];
    }
    uniforms.uMorph.value = Math.min(1, (1 - maxW) * 2);

    // Placement
    const kp = 1 - Math.exp(-dt * 2.2);
    const fit = small ? Math.min(1, Math.max(0.55, camera.aspect * 1.35)) : 1;
    const tx = small ? 0 : tgt.x * v.w / 2;
    const ty = tgt.y * v.h / 2;
    const ts = tgt.s * fit;
    const to = (small ? Math.min(tgt.o, 0.55) : tgt.o) * state.gain;
    state.x += (tx - state.x) * kp;
    state.y += (ty - state.y) * kp;
    state.s += (ts - state.s) * kp;
    state.tilt += (tgt.tilt - state.tilt) * kp;
    state.o += (to - state.o) * (1 - Math.exp(-dt * 1.6));

    group.position.set(state.x, state.y, 0);
    group.scale.setScalar(state.s);
    uniforms.uOpacity.value = state.o;

    // Rotation: slow spin (not for the wave plane) + mouse parallax + scroll
    const waveW = weights[WAVE];
    if (!reduceMotion) state.spin += dt * 0.07 * (1 - waveW);
    const km2 = 1 - Math.exp(-dt * 3);
    state.mx += ((reduceMotion ? 0 : state.tmx) - state.mx) * km2;
    state.my += ((reduceMotion ? 0 : state.tmy) - state.my) * km2;

    const scrollRot = (window.scrollY || 0) * 0.00025;
    points.rotation.y = (state.spin + scrollRot) * (1 - waveW);
    group.rotation.y = state.mx * 0.35;
    group.rotation.x = state.tilt + state.my * 0.18;

    dust.rotation.y = state.spin * 0.25 + state.mx * 0.05;
    dust.position.y = state.my * -0.15;
    camera.position.x = state.mx * 0.25;
    camera.position.y = -state.my * 0.15;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);

    if (first) {
      first = false;
      canvas.classList.add('is-ready');
    }
    requestAnimationFrame(tick);
  };

  requestAnimationFrame(tick);
}

try {
  init();
} catch (err) {
  root.classList.add('no-webgl');
  console.warn('3D scene disabled:', err);
}
