import { createShell, mat4, GLSL_HSV, createRibbons, geodesicSegments, MAX_BALLS } from './shell.js';

// S³ with the 120-cell {5,3,3}: 120 regular dodecahedra, three around each edge.
//
// Model: points of S³ ⊂ ℝ⁴, isometries are 4×4 orthogonal matrices, and we draw in the gnomonic
// (projective) chart around the viewer, where great circles and great spheres are straight.
// A point v = (x, w) is seen twice: along the short arc in the direction of x (distance d) and
// along the long arc in the direction of −x (distance 2π − d). Feeding the homogeneous vector
// (x, w) to gl_Position shows the short-arc image; feeding −(x, w) shows the long-arc image.
// So every frame we draw the long-arc pass, clear depth, and draw the short-arc pass on top.

const { THREE, renderer, scene, camera, movement, run, onShoot, action, shots, onPersistent, aim } = createShell({ background: 0x000000 });
const SCALE = 3.0;
const SPEED = 0.22;            // radians per second

// --- one dodecahedron in the gnomonic chart ----------------------------------------------------
// faces n·x = c·w with n the 12 icosahedron vertex directions. Adjacent n's have n₁·n₂ = 1/√5, and
// the dihedral angle is 120° when (1/√5 + c²)/(1 + c²) = cos 60°, i.e. c² = 1 − 2/√5.
const C = Math.sqrt(1 - 2 / Math.sqrt(5));
const phi = (1 + Math.sqrt(5)) / 2;
const normals = [];
for (const a of [1, -1]) for (const b of [1, -1]) {
  normals.push([0, a, b * phi], [a, b * phi, 0], [b * phi, 0, a]);
}
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const N = normals.map(unit);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// dodecahedron vertices: directions of the icosahedron's face centres, on three face planes each
const verts = [];
for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) {
  const adj = (p, q) => Math.abs(dot3(N[p], N[q]) - 1 / Math.sqrt(5)) < 1e-6;
  if (!(adj(i, j) && adj(j, k) && adj(i, k))) continue;
  const m = unit([0, 1, 2].map((t) => N[i][t] + N[j][t] + N[k][t]));
  const s = C / dot3(m, N[i]);
  verts.push(m.map((x) => x * s));
}
// geometry: each pentagon as a fan from its centre; aEdge = 1 at the centre, 0 on the rim,
// so it is the (affine) distance to the pentagon's boundary
// las 30 aristas del dodecaedro de referencia (pares de índices de verts), para darle a cada una su color
const aristas = [];
const idArista = (a, b) => {
  const ia = verts.indexOf(a), ib = verts.indexOf(b), k = Math.min(ia, ib) + ',' + Math.max(ia, ib);
  let i = aristas.findIndex((x) => x.k === k);
  if (i < 0) { aristas.push({ k, a, b }); i = aristas.length - 1; }
  return i;
};
function cellGeometry() {
  const pos = [], edge = [], id = [];
  for (const n of N) {
    const ring = verts.filter((v) => Math.abs(dot3(v, n) - C) < 1e-6);
    const center = [0, 1, 2].map((t) => ring.reduce((s, v) => s + v[t], 0) / 5);
    const e1 = unit(ring[0].map((x, t) => x - center[t]));
    const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
    ring.sort((p, q) => {
      const ang = (v) => Math.atan2(dot3(v.map((x, t) => x - center[t]), e2), dot3(v.map((x, t) => x - center[t]), e1));
      return ang(p) - ang(q);
    });
    for (let r = 0; r < 5; r++) {
      pos.push(...center, ...ring[r], ...ring[(r + 1) % 5]);
      edge.push(1, 0, 0);
      const ia = idArista(ring[r], ring[(r + 1) % 5]); id.push(ia, ia, ia);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1));
  g.setAttribute('aArista', new THREE.Float32BufferAttribute(id, 1));
  return g;
}

// --- the 120 cells: orbit of the reference cell under the reflections in its faces --------------
function reflection(n4) {                      // Euclidean reflection in ℝ⁴ through the hyperplane ⟂ n4
  const nn = n4.reduce((s, x) => s + x * x, 0), R = new Float64Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) R[i * 4 + j] = (i === j ? 1 : 0) - (2 * n4[i] * n4[j]) / nn;
  return R;
}
const REFL = N.map((n) => reflection([n[0], n[1], n[2], -C]));
const cells = [mat4.identity()];
{
  const key = (g) => [3, 7, 11, 15].map((i) => Math.round(g[i] * 1e5)).join(',');
  const seen = new Set([key(cells[0])]);
  for (let q = 0; q < cells.length; q++) for (const R of REFL) {
    const h = mat4.mul(cells[q], R), k = key(h);
    if (!seen.has(k)) { seen.add(k); cells.push(h); }
  }
}

// --- el color fijo de cada arista del 120-celda ------------------------------------------------------
// Cada arista se reconoce por su punto medio en S³ (el mismo desde las tres celdas que la comparten); a cada una se le
// da un color de una paleta. La tabla (30 aristas × 120 celdas) va en una textura.
const PALETA = [[0.18, 0.44, 0.82], [0.88, 0.12, 0.75], [0.89, 0.44, 0.11], [0.24, 0.6, 0.23], [0.83, 0.25, 0.2], [0.95, 0.8, 0.2], [0.42, 0.31, 0.78], [0.1, 0.65, 0.65]];
const coloresAristas = (() => {
  const geo0 = cellGeometry();                 // para que la lista de aristas esté completa
  geo0.dispose();
  const datos = new Uint8Array(30 * cells.length * 4), ids = new Map(), unicas = [];
  const enS3 = (g, v) => { const m = [v[0], v[1], v[2], 1]; const q = [0, 1, 2, 3].map((i) => g[i * 4] * m[0] + g[i * 4 + 1] * m[1] + g[i * 4 + 2] * m[2] + g[i * 4 + 3] * m[3]); const n = Math.hypot(...q); return q.map((x) => x / n); };
  cells.forEach((g, c) => aristas.forEach((ar, e) => {
    const q = enS3(g, [0, 1, 2].map((t) => (ar.a[t] + ar.b[t]) / 2)), k = q.map((x) => Math.round(x * 1e4)).join(',');
    if (!ids.has(k)) { ids.set(k, ids.size); unicas.push({ A: enS3(g, ar.a), B: enS3(g, ar.b), lugares: [] }); }
    const id = ids.get(k), col = PALETA[(id * 5 + (id >> 3)) % PALETA.length], o = (c * 30 + e) * 4;
    unicas[id].lugares.push(o); unicas[id].color = col;
    datos[o] = col[0] * 255; datos[o + 1] = col[1] * 255; datos[o + 2] = col[2] * 255; datos[o + 3] = 255;
  }));
  const tx = new THREE.DataTexture(datos, 30, cells.length, THREE.RGBAFormat);
  tx.needsUpdate = true;
  tx.userData = { datos, unicas };
  if (/[?&]prueba\b/.test(location.search)) { for (const o of unicas[0].lugares) datos[o + 3] = 128; console.log("PRUEBA", unicas.length, unicas[0].lugares.join(" ")); }
  return tx;
})();

// --- shaders --------------------------------------------------------------------------------
const uniforms = {
  uG: { value: new THREE.Matrix4() },
  uSign: { value: 1 },          // +1 short arc, −1 long arc
  uScale: { value: SCALE },
  uTime: { value: 0 },
  uColores: { value: coloresAristas },
};
const vertexShader = /* glsl */ `
  uniform mat4 uG;
  uniform float uSign, uScale;
  attribute float aEdge;
  attribute float aArista;
  varying float vEdge;
  varying vec2 vColorUv;
  varying vec4 vQ;
  varying vec3 vRef;
  void main() {
    vEdge = aEdge;
    vColorUv = vec2((aArista + 0.5) / 30.0, (float(gl_InstanceID) + 0.5) / ${cells.length}.0);
    vRef = position;
    vec4 q = uG * instanceMatrix * vec4(position, 1.0);
    vQ = q;
    vec4 h = uSign * q;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(h.xyz * uScale, h.w);
    // the projective depth is useless past π/2 (w < 0), so depth = distance travelled by the light,
    // normalised within this pass: d/π for short arcs, (2π − d − π)/π for long arcs
    float d = acos(clamp(q.w / length(q), -1.0, 1.0));
    float zn = uSign > 0.0 ? d / 3.14159265 : (3.14159265 - d) / 3.14159265;
    gl_Position.z = (2.0 * clamp(zn, 0.0, 1.0) - 1.0) * gl_Position.w;
  }`;
const common = /* glsl */ `
  uniform float uTime, uSign;
  uniform sampler2D uColores;
  varying vec2 vColorUv;
  varying float vEdge;
  varying vec4 vQ;
  varying vec3 vRef;
  ${GLSL_HSV}
  float sphDist() {             // distance travelled by the light: d (short arc) or 2π − d (long arc)
    float d = acos(clamp(vQ.w / length(vQ), -1.0, 1.0));
    return uSign > 0.0 ? d : 6.28318530718 - d;
  }`;
const BAND = 0.09;
const edgeMat = new THREE.ShaderMaterial({
  uniforms, vertexShader, side: THREE.DoubleSide,
  fragmentShader: /* glsl */ `
    ${common}
    void main() {
      if (vEdge > ${BAND}) discard;
      float d = sphDist();
      float core = smoothstep(${BAND}, 0.0, vEdge);
      // cada arista con su color fijo (el mismo cuando se ve repetida a lo lejos); más tenue con la distancia
      vec4 tc = texture2D(uColores, vColorUv);
      vec3 col = tc.rgb * (0.45 + 0.75 * core * core) + 0.2 * pow(core, 6.0);
      // la arista elegida (alfa < 1): blanca y brillante, y se apaga menos con la distancia para que se vea su imagen lejana
      if (tc.a < 0.99) col = vec3(1.0, 0.97, 0.85) * (0.8 + 0.9 * core) * exp(-0.12 * d);
      else col *= exp(-0.3 * d);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const geom = cellGeometry();
function instanced(mat) {
  const mesh = new THREE.InstancedMesh(geom, mat, cells.length);
  const m = new THREE.Matrix4();
  cells.forEach((g, i) => { m.set(...g); mesh.setMatrixAt(i, m); });
  mesh.frustumCulled = false;
  return mesh;
}
const edges = instanced(edgeMat);
scene.add(edges);

// --- elegir una barra -------------------------------------------------------------------------------
// Con G, un punto q de S³ queda en v = G·q; su imagen corta se ve en la dirección v.xyz y la larga en −v.xyz. Para una
// dirección de mirada r, se busca la arista (muestreada a lo largo de su arco) con alguna imagen más cerca de r.
let elegida = -1;
function marcar(id, si) {
  const { datos, unicas } = coloresAristas.userData;
  for (const o of unicas[id].lugares) datos[o + 3] = si ? 128 : 255;
  coloresAristas.needsUpdate = true;
}
function elegirEn(r) {
  const { unicas } = coloresAristas.userData;
  const ap = (v) => [0, 1, 2, 3].map((i) => G[i * 4] * v[0] + G[i * 4 + 1] * v[1] + G[i * 4 + 2] * v[2] + G[i * 4 + 3] * v[3]);
  const cam = camera.getWorldPosition(new THREE.Vector3()).toArray();
  let mejor = -1, angMejor = 0.035;
  unicas.forEach((u, id) => {
    const a = ap(u.A), b = ap(u.B);
    for (let s = 0; s <= 8; s++) {
      // el punto (x, w) se dibuja en x·SCALE/w; visto desde la cámara, su dirección es ±(x·SCALE − w·cam)
      const q = [0, 1, 2, 3].map((t) => a[t] * (1 - s / 8) + b[t] * (s / 8));
      const x = [0, 1, 2].map((t) => q[t] * SCALE - q[3] * cam[t]), n = Math.hypot(...x);
      if (n < 1e-6) continue;
      // la imagen corta está en la dirección +x; la larga (más lejana y tenue, tapada por las cercanas), en −x
      const c = (x[0] * r.x + x[1] * r.y + x[2] * r.z) / n, ang = c > 0 ? Math.acos(Math.min(1, c)) : Math.acos(Math.min(1, -c)) + 0.03;
      if (ang < angMejor) { angMejor = ang; mejor = id; }
    }
  });
  if (elegida >= 0) marcar(elegida, false);
  elegida = mejor === elegida ? -1 : mejor;
  if (elegida >= 0) marcar(elegida, true);
}
const rayoElegir = new THREE.Raycaster();
function elegirCentro() { elegirEn(camera.getWorldDirection(new THREE.Vector3())); }
renderer.domElement.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (document.pointerLockElement) return elegirCentro();
  const rc = renderer.domElement.getBoundingClientRect();
  rayoElegir.setFromCamera(new THREE.Vector2((e.clientX - rc.left) / rc.width * 2 - 1, -((e.clientY - rc.top) / rc.height) * 2 + 1), camera);
  elegirEn(rayoElegir.ray.direction);
});
action({ key: 'KeyH', run: elegirCentro });
// para revisar: ?barra elige la barra del centro al cargar
if (/[?&]barra\b/.test(location.search)) setTimeout(elegirCentro, 300);

// --- viewer: G ∈ O(4) maps S³ to the viewer's frame (viewer at (0,0,0,1)) -------------------------
let G = mat4.identity();
function rotationToward(d, s) {        // moves the origin a distance s along unit d
  const c = Math.cos(s), sn = Math.sin(s), T = mat4.identity();
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) T[i * 4 + j] += (c - 1) * d[i] * d[j];
    T[i * 4 + 3] = sn * d[i];
    T[12 + i] = -sn * d[i];
  }
  T[15] = c;
  return T;
}
function renormalize() {               // Gram–Schmidt on the rows
  const rows = [0, 1, 2, 3].map((i) => Array.from(G.slice(i * 4, i * 4 + 4)));
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < i; j++) {
      const f = rows[i].reduce((s, x, k) => s + x * rows[j][k], 0);
      rows[i] = rows[i].map((x, k) => x - f * rows[j][k]);
    }
    const n = Math.hypot(...rows[i]);
    rows[i] = rows[i].map((x) => x / n);
  }
  G = Float64Array.from(rows.flat());
}

// --- balls along great circles --------------------------------------------------------------------
// x ∈ S³ and a unit tangent v ⟂ x, in S³ coordinates: x ← cos(s)x + sin(s)v, v ← −sin(s)x + cos(s)v.
// A ball comes back to you after travelling 2π.
const BALL_SPEED = 0.9, BALL_R = 0.025;
const applyT = (M, v) => [0, 1, 2, 3].map((i) => M[i] * v[0] + M[4 + i] * v[1] + M[8 + i] * v[2] + M[12 + i] * v[3]); // Gᵀ·v = G⁻¹·v
// a ball leaving from `origin` (metres from the viewer, i.e. the controller) in direction dir
function makeBall(dir, origin) {
  const o = [origin.x / SCALE, origin.y / SCALE, origin.z / SCALE], r = Math.hypot(...o);
  const y = r > 1e-9 ? [...o.map((x) => (Math.sin(r) * x) / r), Math.cos(r)] : [0, 0, 0, 1];
  const dy = dir.x * y[0] + dir.y * y[1] + dir.z * y[2];
  let v = [dir.x - dy * y[0], dir.y - dy * y[1], dir.z - dy * y[2], -dy * y[3]];   // tangent at y
  const n = Math.hypot(...v);
  v = v.map((c) => c / n);
  const x = applyT(G, y);
  return { x, v: applyT(G, v), current: x };
}
onShoot((dir, origin) => {
  if (linesMesh.visible) { pickLine(dir); return; }      // with the streamlines on, the trigger selects one
  shots.add(makeBall(dir, origin));
});
function advanceBall(b, dt) {
  const s = BALL_SPEED * dt, c = Math.cos(s), sn = Math.sin(s);
  const x = b.x.map((xi, i) => c * xi + sn * b.v[i]);
  const v = b.x.map((xi, i) => -sn * xi + c * b.v[i]);
  b.x = x; b.v = v; b.current = x;
}
const ballGeom = new THREE.SphereGeometry(1, 16, 12);
ballGeom.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BALLS).fill(1), 1));
ballGeom.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BALLS).fill(1), 1));
const ballMesh = new THREE.InstancedMesh(ballGeom, new THREE.ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */ `
    uniform mat4 uG;
    uniform float uSign, uScale;
    attribute float aSize;
    attribute float aFade;
    varying vec3 vN;
    varying float vFade;
    varying float vD;
    void main() {
      vN = position;
      vFade = aFade;
      vec4 q = uG * instanceMatrix * vec4(position * ${BALL_R} * aSize, 1.0);
      vec4 h = uSign * q;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(h.xyz * uScale, h.w);
      float d = acos(clamp(q.w / length(q), -1.0, 1.0));
      vD = uSign > 0.0 ? d : 6.28318530718 - d;
      float zn = uSign > 0.0 ? d / 3.14159265 : (3.14159265 - d) / 3.14159265;
      gl_Position.z = (2.0 * clamp(zn, 0.0, 1.0) - 1.0) * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vN;
    varying float vFade;
    varying float vD;
    void main() {
      float shade = 0.55 + 0.45 * dot(normalize(vN), normalize(vec3(0.3, 0.8, 0.5)));
      vec3 col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.75), vFade) * shade * (0.35 + 0.65 * vFade);
      gl_FragColor = vec4(col * exp(-0.25 * vD), 1.0);
    }`,
}), MAX_BALLS);
ballMesh.frustumCulled = false;
ballMesh.count = 0;
scene.add(ballMesh);
const tmpM = new THREE.Matrix4();
// S³ projective map with the depth = distance travelled by the light, for either pass
const S3_CLIP = /* glsl */ `
  uniform mat4 uG;
  uniform float uSign, uScale;
  vec4 s3Clip(vec4 p, out float dist) {
    vec4 h = uSign * p;
    vec4 c = projectionMatrix * modelViewMatrix * vec4(h.xyz * uScale, h.w);
    float d = acos(clamp(p.w, -1.0, 1.0));
    dist = uSign > 0.0 ? d : 6.28318530718 - d;
    float zn = uSign > 0.0 ? d / 3.14159265 : (3.14159265 - d) / 3.14159265;
    c.z = (2.0 * clamp(zn, 0.0, 1.0) - 1.0) * c.w;
    return c;
  }`;
const trails = createRibbons(THREE, {
  uniforms, toVec4: (x) => x, fog: 0.25,
  clip: `${S3_CLIP}
    vec4 toClip(vec4 P, out float d) { return s3Clip(normalize(uG * P), d); }`,
});
scene.add(trails.mesh);
// while the trigger is held: the whole great circle the ball will follow (one full turn)
const preview = createRibbons(THREE, {
  uniforms, toVec4: (x) => x, fog: 0.2, width: 0.007, max: 260,
  clip: `${S3_CLIP}
    vec4 toClip(vec4 P, out float d) { return s3Clip(normalize(uG * P), d); }`,
});
scene.add(preview.mesh);
function drawBalls() {
  const a = aim();
  preview.update(a && !linesMesh.visible
    ? geodesicSegments(() => makeBall(a.dir, a.origin), advanceBall, (b) => b.x.slice(), 2 * Math.PI, BALL_SPEED) : []);
  let n = 0;
  trails.update(shots.segments());
  for (const x of shots.heads()) {
    // rotation taking the origin (0,0,0,1) to x
    const r = Math.hypot(x[0], x[1], x[2]);
    const d = r > 1e-9 ? [x[0] / r, x[1] / r, x[2] / r] : [1, 0, 0];
    tmpM.set(...rotationToward(d, Math.atan2(r, x[3])));
    ballMesh.setMatrixAt(n, tmpM);
    n++;
  }
  ballMesh.count = n;
  ballMesh.instanceMatrix.needsUpdate = true;
}

// --- flows on S³: glowing particles with trails that follow a tangent vector field --------------------
// Fields are written in ℝ⁴ coordinates (x, y, z, w) and are tangent to S³ (v·p = 0).
const PHI = (1 + Math.sqrt(5)) / 2;
const FIELDS = [
  { name: 'Hopf: v = (−y, x, −w, z) — cada órbita es un círculo máximo y dos órbitas cualesquiera están enlazadas',
    f: ([x, y, z, w]) => [-y, x, -w, z] },
  { name: 'Hopf al revés: v = (−y, x, w, −z) — las fibras se enlazan con la quiralidad opuesta',
    f: ([x, y, z, w]) => [-y, x, w, -z] },
  { name: 'Toro irracional: v = (−y, x, −φw, φz) — las órbitas se enrollan en toros de Clifford sin cerrarse',
    f: ([x, y, z, w]) => [-y, x, -PHI * w, PHI * z] },
  { name: 'Rotación en un plano: v = (−y, x, 0, 0) — se anula en todo el círculo máximo x = y = 0',
    f: ([x, y]) => [-y, x, 0, 0] },
  { name: 'Gradiente de la altura w: fuente en (0,0,0,−1) y sumidero en (0,0,0,1)',
    f: (p) => { const e = [0, 0, 0, 1], d = p[3]; return e.map((ei, i) => 1.6 * (ei - d * p[i])); } },
];
let field = 0, flowOn = false;
const NP = 700, TRAIL = 300, FADE_LEN = 40, SAMPLE_DT = 0.05, FLOW_SPEED = 0.55;
// Trail storage: a float texture with one row per sample slot (ring of TRAIL rows) and one column
// per particle, so each frame only the newest row is uploaded. A particle born at sample count b
// ignores older rows; in persistent mode particles are never respawned and keep TRAIL samples.
const pos = new Float64Array(NP * 4), life = new Float32Array(NP), birth = new Float32Array(NP * 4);
const randomPoint = () => {
  let v;
  do { v = [0, 0, 0, 0].map(() => Math.random() * 2 - 1); } while (Math.hypot(...v) > 1 || Math.hypot(...v) < 1e-3);
  const n = Math.hypot(...v);
  return v.map((x) => x / n);
};
const trailX = new Float32Array(NP * TRAIL * 4);
let head = 0, count = 0, sinceSample = 0;
function spawn(i) {
  pos.set(randomPoint(), i * 4);
  birth[i * 4] = count;
  life[i] = 4 + 8 * Math.random();
}
for (let i = 0; i < NP; i++) spawn(i);
const trailTex = new THREE.DataTexture(trailX, NP, TRAIL, THREE.RGBAFormat, THREE.FloatType);
const birthTex = new THREE.DataTexture(birth, NP, 1, THREE.RGBAFormat, THREE.FloatType);
trailTex.needsUpdate = true; birthTex.needsUpdate = true;
uniforms.uHead = { value: 0 };
uniforms.uCount = { value: 0 };
uniforms.uLen = { value: FADE_LEN };
uniforms.uTrail = { value: trailTex };
uniforms.uBirth = { value: birthTex };
const FLOW_COMMON = /* glsl */ `
  ${S3_CLIP}
  uniform sampler2D uTrail, uBirth;
  uniform float uHead, uCount, uLen;
  float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  vec4 sampleAt(int slot, int i) { return normalize(uG * texelFetch(uTrail, ivec2(i, slot), 0)); }`;
const FLOW_FRAG = /* glsl */ `
  uniform float uTime;
  varying float vFade;
  varying float vSeed;
  varying float vD;
  ${GLSL_HSV}
  void main() {
    vec3 col = hsv(fract(vSeed * 0.35 + 0.55 + 0.03 * uTime), 0.6 * (1.0 - pow(vFade, 10.0)), 1.0);
    col *= (0.12 + 0.88 * pow(vFade, 1.5)) * exp(-0.3 * vD);
    gl_FragColor = vec4(col, 1.0);
  }`;
const glow = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };

// trails: one thin ribbon per pair of consecutive samples, facing the screen
const ribbonGeom = new THREE.BufferGeometry();
ribbonGeom.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));  // x = end, y = side
ribbonGeom.setIndex([0, 2, 1, 1, 2, 3]);
const ribbons = new THREE.InstancedMesh(ribbonGeom, new THREE.ShaderMaterial({
  uniforms, ...glow,
  vertexShader: /* glsl */ `
    ${FLOW_COMMON}
    varying float vFade;
    varying float vSeed;
    varying float vD;
    void main() {
      int k = gl_InstanceID / ${NP};
      int i = gl_InstanceID - k * ${NP};
      int k2 = (k + ${TRAIL - 1}) % ${TRAIL};                        // the next older slot
      float age = mod(uHead - float(k) + ${TRAIL}.0, ${TRAIL}.0);
      float born = texelFetch(uBirth, ivec2(i, 0), 0).x;
      // keep segments within the visible length and not older than the particle
      if (age + 1.0 > uLen || uCount - age - 1.0 < born) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float da, db;
      vec4 qa = sampleAt(k, i), qb = sampleAt(k2, i);
      vec4 ca = s3Clip(qa, da), cb = s3Clip(qb, db);
      if (ca.w <= 0.0 || cb.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec2 dir = cb.xy / cb.w - ca.xy / ca.w;
      dir = length(dir) > 1e-7 ? normalize(dir) : vec2(1.0, 0.0);
      vec2 nrm = vec2(-dir.y, dir.x);
      float end = position.x;
      vec4 c = end < 0.5 ? ca : cb;
      float fade = uLen > ${FADE_LEN + 1}.0 ? 0.85 : 1.0 - (age + end) / uLen;
      c.xy += nrm * position.y * 0.0035 * (0.25 + 0.75 * fade) * c.w;
      vFade = fade;
      vSeed = hash(float(i));
      vD = end < 0.5 ? da : db;
      gl_Position = c;
    }`,
  fragmentShader: FLOW_FRAG,
}), NP * TRAIL);
ribbons.frustumCulled = false;

// the particles themselves: small bright blobs at the newest sample
const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.ShaderMaterial({
  uniforms, ...glow,
  vertexShader: /* glsl */ `
    ${FLOW_COMMON}
    varying float vFade;
    varying float vSeed;
    varying float vD;
    void main() {
      int i = gl_InstanceID;
      vec4 q = sampleAt(int(uHead), i);
      vec4 o = vec4(position, 0.0);
      vec4 p = normalize(q + 0.0055 * (o - dot(o, q) * q));
      vFade = 1.0;
      vSeed = hash(float(i));
      gl_Position = s3Clip(p, vD);
    }`,
  fragmentShader: FLOW_FRAG,
}), NP);
heads.frustumCulled = false;
const flowMesh = new THREE.Group();
flowMesh.add(ribbons, heads);
flowMesh.visible = false;
scene.add(flowMesh);

function stepFlow(dt) {
  const f = FIELDS[field].f, h = FLOW_SPEED * dt;
  for (let i = 0; i < NP; i++) {
    if (!shots.persistent) { life[i] -= dt; if (life[i] <= 0) { spawn(i); continue; } }
    const p = Array.from(pos.subarray(i * 4, i * 4 + 4));
    const k1 = f(p);
    const mid = p.map((x, j) => x + 0.5 * h * k1[j]);
    const k2 = f(mid);
    let q = p.map((x, j) => x + h * k2[j]);
    const n = Math.hypot(...q);
    q = q.map((x) => x / n);
    pos.set(q, i * 4);
  }
  sinceSample += dt;
  if (sinceSample >= SAMPLE_DT) { sinceSample = 0; head = (head + 1) % TRAIL; count++; }
  // the newest row always holds the current positions; upload only that row
  const row = head * NP * 4;
  for (let i = 0; i < NP * 4; i++) trailX[row + i] = pos[i];
  if (trailTex.addUpdateRange) { trailTex.clearUpdateRanges(); trailTex.addUpdateRange(row, NP * 4); }
  trailTex.needsUpdate = true;
  birthTex.needsUpdate = true;
  uniforms.uHead.value = head;
  uniforms.uCount.value = count;
  uniforms.uLen.value = shots.persistent ? TRAIL : FADE_LEN;
}

// --- streamlines: in persistent mode the flow is shown as a few whole integral curves, standing still ---
const MAX_LINES = 48, LINE_H = 0.02, MAX_LINE_SEG = 700;
let LINES = 10;                         // how many streamlines (+ / − on the PC)
// how long to follow each field: one full turn for the closed orbits, longer for the irrational torus,
// both directions for the gradient (from near the source to near the sink)
const LINE_T = [2 * Math.PI, 2 * Math.PI, 4 * Math.PI, 2 * Math.PI, 5];
const lineGeo = new THREE.InstancedBufferGeometry();
lineGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
lineGeo.setIndex([0, 2, 1, 1, 2, 3]);
const LA = new Float32Array(MAX_LINES * MAX_LINE_SEG * 4), LB = new Float32Array(MAX_LINES * MAX_LINE_SEG * 4), LH = new Float32Array(MAX_LINES * MAX_LINE_SEG);
const LI = new Float32Array(MAX_LINES * MAX_LINE_SEG);           // which streamline each segment belongs to
lineGeo.setAttribute('aA', new THREE.InstancedBufferAttribute(LA, 4));
lineGeo.setAttribute('aB', new THREE.InstancedBufferAttribute(LB, 4));
lineGeo.setAttribute('aHue', new THREE.InstancedBufferAttribute(LH, 1));
lineGeo.setAttribute('aLine', new THREE.InstancedBufferAttribute(LI, 1));
uniforms.uSel = { value: -1 };                 // selected streamline (−1: none)
lineGeo.instanceCount = 0;
const linesMesh = new THREE.Mesh(lineGeo, new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    ${S3_CLIP}
    attribute vec4 aA;
    attribute vec4 aB;
    attribute float aHue;
    attribute float aLine;
    uniform float uSel;
    varying float vGlow;
    varying float vHue;
    varying float vD;
    void main() {
      float da, db;
      vec4 ca = s3Clip(normalize(uG * aA), da), cb = s3Clip(normalize(uG * aB), db);
      if (ca.w <= 0.0 || cb.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec2 dir = cb.xy / cb.w - ca.xy / ca.w;
      dir = length(dir) > 1e-7 ? normalize(dir) : vec2(1.0, 0.0);
      bool atA = position.x < 0.5;
      vec4 c = atA ? ca : cb;
      bool chosen = uSel >= 0.0 && abs(aLine - uSel) < 0.5;
      // the selected line is thicker and brighter, the others step back
      vGlow = uSel < 0.0 ? 1.0 : (chosen ? 2.4 : 0.3);
      c.xy += vec2(-dir.y, dir.x) * position.y * (chosen ? 0.009 : 0.0045) * c.w;
      vHue = aHue;
      vD = atA ? da : db;
      gl_Position = c;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying float vHue;
    varying float vD;
    varying float vGlow;
    ${GLSL_HSV}
    void main() {
      float sat = vGlow > 1.5 ? 0.35 : 0.65;
      gl_FragColor = vec4(hsv(fract(vHue + 0.02 * uTime), sat, 1.0) * 0.9 * vGlow * exp(-0.28 * vD / min(vGlow, 1.6)), 1.0);
    }`,
}));
linesMesh.frustumCulled = false;
linesMesh.visible = false;
scene.add(linesMesh);

function buildStreamlines() {
  const f = FIELDS[field].f, T = LINE_T[field];
  const rk4 = (p, h) => {
    const add = (a, b, t) => a.map((x, j) => x + t * b[j]);
    const k1 = f(p), k2 = f(add(p, k1, h / 2)), k3 = f(add(p, k2, h / 2)), k4 = f(add(p, k3, h));
    const q = p.map((x, j) => x + (h / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    const n = Math.hypot(...q);
    return q.map((x) => x / n);
  };
  const both = field === 4;                    // the gradient: follow it backwards too
  let n = 0;
  for (let l = 0; l < LINES; l++) {
    const seed = randomPoint(), hue = l / LINES;
    for (const sign of both ? [1, -1] : [1]) {
      let p = seed;
      const steps = Math.min(Math.ceil(T / LINE_H), both ? MAX_LINE_SEG / 2 : MAX_LINE_SEG);
      for (let i = 0; i < steps; i++) {
        const q = rk4(p, sign * LINE_H);
        LA.set(p, n * 4); LB.set(q, n * 4); LH[n] = hue; LI[n] = l; n++;
        p = q;
      }
    }
  }
  lineGeo.instanceCount = n;
  for (const k of ['aA', 'aB', 'aHue', 'aLine']) lineGeo.attributes[k].needsUpdate = true;
  uniforms.uSel.value = -1;
}
// Picking: a point p of S³ is seen in the direction of the x-part of q = G·p (short arc) and in the
// opposite direction (long arc). The chosen line is the one with some image closest to the ray, within 4°.
function pickLine(dir) {
  const d = [dir.x, dir.y, dir.z];
  let best = -1, bestCos = Math.cos((4 * Math.PI) / 180);
  for (let n = 0; n < lineGeo.instanceCount; n++) {
    const o = n * 4;
    const q = [0, 1, 2].map((i) => G[i * 4] * LA[o] + G[i * 4 + 1] * LA[o + 1] + G[i * 4 + 2] * LA[o + 2] + G[i * 4 + 3] * LA[o + 3]);
    const len = Math.hypot(...q);
    if (len < 1e-6) continue;
    const c = Math.abs(d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / len;     // |cos|: short or long arc image
    if (c > bestCos) { bestCos = c; best = LI[n]; }
  }
  uniforms.uSel.value = best === uniforms.uSel.value ? -1 : best;   // clicking the same line again clears it
}

// what is on screen: moving particles (normal) or still streamlines (persistent trails)
function updateFlowView() {
  const lines = flowOn && shots.persistent;
  flowMesh.visible = flowOn && !lines;
  linesMesh.visible = lines;
  if (lines) buildStreamlines();
}
onPersistent(() => { updateFlowView(); showFlow(); });
const changeLines = (d) => { LINES = Math.max(2, Math.min(MAX_LINES, LINES + d)); if (linesMesh.visible) buildStreamlines(); showFlow(); };
action({ key: 'Equal', run: () => changeLines(2) });
action({ key: 'NumpadAdd', run: () => changeLines(2) });
action({ key: 'Minus', run: () => changeLines(-2) });
action({ key: 'NumpadSubtract', run: () => changeLines(-2) });

const hudFlow = document.getElementById('flow');
function showFlow() {
  if (hudFlow) hudFlow.textContent = flowOn
    ? `Flujo: ${FIELDS[field].name}${shots.persistent ? ` · ${LINES} líneas de flujo (+ / −)` : ''}`
    : 'Flujo apagado (F o A/X para encenderlo)';
}
action({ key: 'KeyF', button: 4, run: () => { flowOn = !flowOn; updateFlowView(); showFlow(); } });
action({ key: 'KeyB', button: 5, run: () => { edges.visible = !edges.visible; } });
action({ key: 'KeyG', button: 3, run: () => { field = (field + 1) % FIELDS.length; updateFlowView(); showFlow(); } });
if (new URLSearchParams(location.search).has('flujo')) { flowOn = true; updateFlowView(); }
showFlow();

renderer.autoClear = false;
run((dt, time) => {
  if (flowOn && !shots.persistent) stepFlow(dt);
  shots.update(dt, advanceBall, (b) => b.x.slice());
  drawBalls();
  const step = movement();
  const len = step.length();
  if (len > 0) {
    G = mat4.mul(rotationToward([step.x / len, step.y / len, step.z / len], -SPEED * dt * len), G);
    renormalize();
  }
  uniforms.uG.value.set(...G);
  uniforms.uTime.value = time;
  renderer.clear();
  uniforms.uSign.value = -1;            // long-arc images first …
  renderer.render(scene, camera);
  renderer.clearDepth();
  uniforms.uSign.value = 1;             // … then the short-arc images, which hide them
  renderer.render(scene, camera);
});
document.getElementById('info').textContent = `${cells.length} dodecaedros`;
