import * as THREE from 'three';
import { createShell, createRibbons, geodesicSegments, MAX_BALLS } from './thurston/shell.js';

// Regular hyperbolic honeycomb {4,3,5}: cubes with 72° dihedral angles, five around each edge.
//
// Model: Klein (projective) model of H³. Points are vectors v = (x, y, z, w) on the hyperboloid
// <v,v> = x²+y²+z²−w² = −1, and isometries are 4×4 Lorentz matrices. Geodesics and planes are
// straight in Klein coordinates (x/w, y/w, z/w), so the cubes are drawn as ordinary flat boxes.
// Seen from the origin, directions in Klein coordinates are true hyperbolic directions, so a
// normal perspective camera at the origin shows exactly what an observer inside H³ would see.
// In the vertex shader the homogeneous vector (G·g·(k,1)) goes straight into gl_Position, so the
// division by w happens in the rasterizer and interpolation stays correct.

const SCALE = 2.2;           // metres per Klein unit near the viewer (≈ per hyperbolic unit)
const RADIUS = 4;            // cells whose centre is within this hyperbolic distance
const SPEED = 0.3;           // hyperbolic units per second

// --- geometry of the honeycomb ----------------------------------------------------------------
// The face x = c (Klein) has spacelike normal n = (1,0,0,c). The dihedral angle θ between faces
// x = c and y = c satisfies cos θ = c²/(1−c²); θ = 2π/5 gives c² = cos72°/(1+cos72°).
const cos72 = Math.cos((2 * Math.PI) / 5);
const C = Math.sqrt(cos72 / (1 + cos72));

const mul = (A, B) => {
  const R = new Float64Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += A[i * 4 + k] * B[k * 4 + j];
    R[i * 4 + j] = s;
  }
  return R;
};
const identity = () => { const I = new Float64Array(16); I[0] = I[5] = I[10] = I[15] = 1; return I; };
// reflection in the plane with spacelike normal n:  v ↦ v − 2<v,n>n / <n,n>
function reflection(n) {
  const nn = n[0] ** 2 + n[1] ** 2 + n[2] ** 2 - n[3] ** 2;
  const Jn = [n[0], n[1], n[2], -n[3]];
  const R = new Float64Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) R[i * 4 + j] = (i === j ? 1 : 0) - (2 * n[i] * Jn[j]) / nn;
  return R;
}
const FACES = [];            // [axis, sign, reflection]
for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
  const n = [0, 0, 0, C]; n[a] = s;
  FACES.push([a, s, reflection(n)]);
}

// all cells within RADIUS: breadth-first search over the reflection group
function buildCells() {
  const key = (g) => [3, 7, 11].map((i) => Math.round((g[i] / g[15]) * 1e5)).join(',');
  const start = identity(), cells = [start], seen = new Set([key(start)]);
  for (let q = 0; q < cells.length; q++) {
    for (const [, , R] of FACES) {
      const h = mul(cells[q], R);
      if (Math.acosh(h[15]) > RADIUS) continue;
      const k = key(h);
      if (seen.has(k)) continue;
      seen.add(k); cells.push(h);
    }
  }
  return cells;
}

// --- renderer, camera rig, controls and shooting: the shared shell ---------------------------------
const { renderer, scene, camera, movement, run, onShoot, shots, aim } = createShell({ background: 0x04050b });

// --- the honeycomb: one instanced box, instanceMatrix = Lorentz matrix of the cell ------------
const cells = buildCells();
const box = new THREE.BoxGeometry(2 * C, 2 * C, 2 * C);

const uniforms = {
  uG: { value: new THREE.Matrix4() },     // world (honeycomb) → viewer frame
  uScale: { value: SCALE },
  uTime: { value: 0 },
  uC: { value: C },
};
const vertexShader = /* glsl */ `
  uniform mat4 uG;
  uniform float uScale;
  varying vec2 vUv;
  varying vec4 vQ;
  varying vec3 vRef;
  void main() {
    vUv = uv;
    vRef = position;
    vec4 q = uG * instanceMatrix * vec4(position, 1.0);
    vQ = q;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(q.xyz * uScale, q.w);
  }`;
const common = /* glsl */ `
  uniform float uTime, uC;
  varying vec2 vUv;
  varying vec4 vQ;
  varying vec3 vRef;
  vec3 hsv(float h, float s, float v) {
    vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return v * mix(vec3(1.0), k, s);
  }
  float hypDist() {                       // hyperbolic distance from the viewer
    float qq = vQ.w * vQ.w - dot(vQ.xyz, vQ.xyz);
    return acosh(max(vQ.w / sqrt(max(qq, 1e-12)), 1.0));
  }
  float edgeDist() { return min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)); }
  float hueAt(float d) {
    // colours flow outward from the viewer and drift slowly around each cube
    return fract(0.10 * d - 0.045 * uTime + 0.06 * (vRef.x + vRef.y + vRef.z) / uC);
  }`;

const BAND = 0.055;
const edgeMaterial = new THREE.ShaderMaterial({
  uniforms,
  vertexShader,
  side: THREE.DoubleSide,
  fragmentShader: /* glsl */ `
    ${common}
    void main() {
      float e = edgeDist();
      if (e > ${BAND}) discard;
      float d = hypDist();
      float core = smoothstep(${BAND}, 0.0, e);
      float pulse = 0.75 + 0.25 * sin(2.6 * d - 1.7 * uTime);
      vec3 col = hsv(hueAt(d), 0.78, 1.0) * (0.35 + 0.9 * core * core) * pulse;
      col += vec3(1.0) * 0.35 * pow(core, 6.0);               // white-hot centre line
      col *= exp(-0.62 * d);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const faceMaterial = new THREE.ShaderMaterial({
  uniforms,
  vertexShader,
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  fragmentShader: /* glsl */ `
    ${common}
    void main() {
      if (edgeDist() <= ${BAND}) discard;
      float d = hypDist();
      if (d > 2.6) discard;
      // faint stained-glass panes, shimmering slowly
      float shimmer = 0.5 + 0.5 * sin(9.0 * (vUv.x + vUv.y) + 0.9 * uTime + 3.0 * d);
      vec3 col = hsv(hueAt(d) + 0.45, 0.65, 1.0) * (0.025 + 0.02 * shimmer) * exp(-0.9 * d);
      gl_FragColor = vec4(col, 1.0);
    }`,
});

function makeInstanced(material) {
  const mesh = new THREE.InstancedMesh(box, material, cells.length);
  const m = new THREE.Matrix4();
  cells.forEach((g, i) => { m.set(...g); mesh.setMatrixAt(i, m); });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}
const edges = makeInstanced(edgeMaterial);
const panes = makeInstanced(faceMaterial);
panes.renderOrder = 1;
scene.add(edges, panes);

// --- viewer position in H³: G maps honeycomb coordinates to the viewer's frame ----------------
let G = identity();
// translation by distance s along unit direction d (in the viewer's frame)
function boost(d, s) {
  const ch = Math.cosh(s), sh = Math.sinh(s), T = identity();
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) T[i * 4 + j] += (ch - 1) * d[i] * d[j];
    T[i * 4 + 3] = sh * d[i];
    T[3 * 4 + i] = sh * d[i];
  }
  T[15] = ch;
  return T;
}
// keep G a Lorentz matrix despite rounding: Gram–Schmidt on its rows with the Minkowski form
function renormalize() {
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] - a[3] * b[3];
  const rows = [0, 1, 2, 3].map((i) => [G[i * 4], G[i * 4 + 1], G[i * 4 + 2], G[i * 4 + 3]]);
  const order = [3, 0, 1, 2];                 // timelike row first
  const done = [];
  for (const i of order) {
    const r = rows[i];
    for (const j of done) {
      const f = dot(r, rows[j]) / dot(rows[j], rows[j]);
      for (let k = 0; k < 4; k++) r[k] -= f * rows[j][k];
    }
    const n = Math.sqrt(Math.abs(dot(r, r)));
    for (let k = 0; k < 4; k++) r[k] /= n;
    done.push(i);
  }
  rows.forEach((r, i) => r.forEach((v, k) => { G[i * 4 + k] = v; }));
}
// The honeycomb is invariant under its reflection group, so when the viewer leaves the central
// cube we compose G with the reflection in the face crossed: the picture is unchanged and the
// viewer is back in the central cube, where the instanced cells are centred.
function recenter() {
  for (let pass = 0; pass < 4; pass++) {
    // viewer in honeycomb coordinates: G⁻¹·(0,0,0,1) = (−G[3][0], −G[3][1], −G[3][2], G[3][3])
    const w = G[15], k = [-G[12] / w, -G[13] / w, -G[14] / w];
    let a = 0;
    for (let i = 1; i < 3; i++) if (Math.abs(k[i]) > Math.abs(k[a])) a = i;
    if (Math.abs(k[a]) <= C) return;
    const s = Math.sign(k[a]);
    const R = FACES.find(([ax, sg]) => ax === a && sg === s)[2];
    G = mul(G, R);
    reflectBalls(R);
  }
}
function move(dir, s) {               // move the viewer by s along dir (viewer frame)
  const n = Math.hypot(...dir);
  if (n < 1e-9 || s === 0) return;
  G = mul(boost(dir.map((v) => v / n), -s), G);
  renormalize();
  recenter();
}
function upload() { uniforms.uG.value.set(...G); }

// --- balls shot along geodesics ------------------------------------------------------------------
// A ball is a point x on the hyperboloid and a unit tangent v (<v,v> = 1, <x,v> = 0), both in
// honeycomb coordinates. Along the geodesic: x ← cosh(s)x + sinh(s)v,  v ← sinh(s)x + cosh(s)v.
const BALL_SPEED = 1.4, BALL_R = 0.045;
const Ginv = () => {                       // Lorentz inverse J·Gᵀ·J
  const R = new Float64Array(16), J = [1, 1, 1, -1];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) R[i * 4 + j] = J[i] * G[j * 4 + i] * J[j];
  return R;
};
const apply = (M, v) => [0, 1, 2, 3].map((i) => M[i * 4] * v[0] + M[i * 4 + 1] * v[1] + M[i * 4 + 2] * v[2] + M[i * 4 + 3] * v[3]);
// a ball leaving from `origin` (metres from the viewer, i.e. the controller) in direction dir
function makeBall(dir, origin) {
  const o = [origin.x / SCALE, origin.y / SCALE, origin.z / SCALE], r = Math.hypot(...o);
  const y = r > 1e-9 ? [...o.map((x) => (Math.sinh(r) * x) / r), Math.cosh(r)] : [0, 0, 0, 1];
  // tangent at y: v = d + <d,y> y, then unit length for the Minkowski form
  const dy = dir.x * y[0] + dir.y * y[1] + dir.z * y[2];
  let v = [dir.x + dy * y[0], dir.y + dy * y[1], dir.z + dy * y[2], dy * y[3]];
  const n = Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - v[3] ** 2);
  v = v.map((c) => c / n);
  const Gi = Ginv(), x = apply(Gi, y);
  return { x, v: apply(Gi, v), current: x };
}
onShoot((dir, origin) => shots.add(makeBall(dir, origin)));
function advanceBall(b, dt) {
  const s = BALL_SPEED * dt, c = Math.cosh(s), sh = Math.sinh(s);
  const x = b.x.map((xi, i) => c * xi + sh * b.v[i]);
  const v = b.x.map((xi, i) => sh * xi + c * b.v[i]);
  b.x = x; b.v = v; b.current = x;
}
// when the viewer is re-centred by a reflection R (G ← G·R), honeycomb coordinates change by R
function reflectBalls(R) {
  for (const b of shots.balls) {
    b.x = apply(R, b.x); b.v = apply(R, b.v); b.current = b.x;
    b.trail = b.trail.map((p) => apply(R, p));
  }
}
const ballGeom = new THREE.SphereGeometry(1, 16, 12);
ballGeom.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BALLS).fill(1), 1));
ballGeom.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BALLS).fill(1), 1));
const ballMesh = new THREE.InstancedMesh(ballGeom, new THREE.ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */ `
    uniform mat4 uG;
    uniform float uScale;
    attribute float aSize;
    attribute float aFade;
    varying vec3 vN;
    varying float vFade;
    varying vec4 vQ;
    void main() {
      vN = position;
      vFade = aFade;
      vec4 q = uG * instanceMatrix * vec4(position * ${BALL_R} * aSize, 1.0);
      vQ = q;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(q.xyz * uScale, q.w);
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vN;
    varying float vFade;
    varying vec4 vQ;
    void main() {
      float qq = vQ.w * vQ.w - dot(vQ.xyz, vQ.xyz);
      float d = acosh(max(vQ.w / sqrt(max(qq, 1e-12)), 1.0));
      float shade = 0.55 + 0.45 * dot(normalize(vN), normalize(vec3(0.3, 0.8, 0.5)));
      vec3 col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.75), vFade) * shade * (0.35 + 0.65 * vFade);
      gl_FragColor = vec4(col * exp(-0.35 * d), 1.0);
    }`,
}), MAX_BALLS);
ballMesh.frustumCulled = false;
ballMesh.count = 0;
scene.add(ballMesh);
const tmpM = new THREE.Matrix4();
// trails: glowing ribbons between consecutive samples, drawn with the same projective map
const H3_CLIP = /* glsl */ `
    uniform mat4 uG;
    uniform float uScale;
    vec4 toClip(vec4 P, out float d) {
      vec4 q = uG * P;
      float qq = q.w * q.w - dot(q.xyz, q.xyz);
      d = acosh(max(q.w / sqrt(max(qq, 1e-12)), 1.0));
      return projectionMatrix * modelViewMatrix * vec4(q.xyz * uScale, q.w);
    }`;
const trails = createRibbons(THREE, { uniforms, toVec4: (x) => x, fog: 0.3, clip: H3_CLIP });
scene.add(trails.mesh);
// while the trigger is held: the whole geodesic the ball will follow
const preview = createRibbons(THREE, { uniforms, toVec4: (x) => x, fog: 0.22, width: 0.007, max: 260,
  clip: H3_CLIP });
scene.add(preview.mesh);
function drawPreview() {
  const a = aim();
  preview.update(a ? geodesicSegments(() => makeBall(a.dir, a.origin), advanceBall, (b) => b.x.slice(), 14, BALL_SPEED) : []);
}
function drawBalls() {
  drawPreview();
  let n = 0;
  trails.update(shots.segments());
  for (const x of shots.heads()) {
    const sz = 1, f = 1;
    // boost taking the origin to x
    const w = x[3], r = Math.hypot(x[0], x[1], x[2]);
    const d = r > 1e-9 ? [x[0] / r, x[1] / r, x[2] / r] : [1, 0, 0];
    tmpM.set(...boost(d, Math.asinh(r)));
    ballMesh.setMatrixAt(n, tmpM);
    n++;
  }
  ballMesh.count = n;
  ballMesh.instanceMatrix.needsUpdate = true;
}

// --- loop -------------------------------------------------------------------------------------
upload();
run((dt, time) => {
  const step = movement();
  const len = step.length();
  if (len > 0) move([step.x, step.y, step.z], SPEED * dt * len);
  shots.update(dt, advanceBall, (b) => b.x.slice());
  drawBalls();
  upload();
  uniforms.uTime.value = time;
  renderer.render(scene, camera);
});
document.getElementById('cells').textContent = cells.length;
