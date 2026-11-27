import { createShell, GLSL_HSV, geodesicSegments, MAX_BALLS } from './shell.js';
const NS = 24;                // trail segments the ray tracer looks at

// Sol: ℝ³ with the metric e^{2z}dx² + e^{−2z}dy² + dz², group law
//   (x₁, y₁, z₁)·(x₂, y₂, z₂) = (x₁ + e^{−z₁}x₂, y₁ + e^{z₁}y₂, z₁ + z₂),
// orthonormal left-invariant frame e₁ = e^{−z}∂x, e₂ = e^{z}∂y, e₃ = ∂z.
//
// Geodesics have no closed form, so this scene is ray traced: every pixel follows its light ray
// by integrating the geodesic equation in the frame (u = velocity in e₁, e₂, e₃):
//   u₁' = −u₁u₃,   u₂' = u₂u₃,   u₃' = u₁² − u₂²,     x' = e^{−z}u₁,  y' = e^{z}u₂,  z' = u₃.
// Scene: invariant under the lattice Γ built from A = [[2,1],[1,1]] (eigenvalues φ², φ⁻²):
//   Λ ⊂ ℝ² spanned by the eigen-coordinates of ℤ², stacked every h = ln φ² in z.
// Balls at the lattice points, bars along the two lattice directions in each floor, and
// vertical pillars (the lines x, y = const are geodesics).

const { THREE, renderer, scene, camera, movement, run, onShoot, shots, aim } = createShell({ background: 0x050409 });
renderer.xr.setFramebufferScaleFactor(0.6);      // ray tracing: fewer pixels in the headset
renderer.setPixelRatio(0.5);                     // y en pantalla, a la mitad de resolución: cada píxel traza su rayo
renderer.setSize(innerWidth, innerHeight);
const SCALE = 1.8;            // metres per unit of Sol
const SPEED = 0.4;

const phi = (1 + Math.sqrt(5)) / 2;
const H = Math.log(phi * phi);
const SPACING = 1.4;
// rows: left eigenvectors of A for φ⁻² (x, contracted going up) and φ² (y, expanded going up)
const rMinus = [1, -phi].map((v) => v / Math.hypot(1, phi));
const rPlus = [1, 1 / phi].map((v) => v / Math.hypot(1, 1 / phi));
const Mx = [rMinus[0] * SPACING, rMinus[1] * SPACING, rPlus[0] * SPACING, rPlus[1] * SPACING];  // (i,j) ↦ (x,y), row-major
const detM = Mx[0] * Mx[3] - Mx[1] * Mx[2];
const Minv = [Mx[3] / detM, -Mx[1] / detM, -Mx[2] / detM, Mx[0] / detM];                    // row-major

const uniforms = {
  uP: { value: new THREE.Vector3() },
  uM: { value: new THREE.Matrix2().set(...Mx) },
  uMinv: { value: new THREE.Matrix2().set(...Minv) },
  uH: { value: H },
  uScale: { value: SCALE },
  uTime: { value: 0 },
  uHeads: { value: Array.from({ length: MAX_BALLS }, () => new THREE.Vector4(0, 0, 0, 0)) },   // xyz, radius (0 = unused)
  uSegA: { value: Array.from({ length: NS }, () => new THREE.Vector4(0, 0, 0, -1)) },        // xyz, fade (−1 = unused)
  uSegB: { value: Array.from({ length: NS }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

const material = new THREE.ShaderMaterial({
  uniforms,
  side: THREE.BackSide,
  depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uP;
    uniform mat2 uM, uMinv;
    uniform float uH, uScale, uTime;
    uniform vec4 uHeads[${MAX_BALLS}];
    uniform vec4 uSegA[${NS}];
    uniform vec4 uSegB[${NS}];
    varying vec3 vWorld;
    ${GLSL_HSV}

    vec3 solMul(vec3 a, vec3 b) { return vec3(a.x + exp(-a.z) * b.x, a.y + exp(a.z) * b.y, a.z + b.z); }
    // metric at height z
    float g2(vec2 d, float z) { return exp(2.0 * z) * d.x * d.x + exp(-2.0 * z) * d.y * d.y; }
    float gdot(vec2 a, vec2 b, float z) { return exp(2.0 * z) * a.x * b.x + exp(-2.0 * z) * a.y * b.y; }

    // approximate distance from p to the scene; id: 0 ball, 1/2 bars, 3 pillar. n = normal in the frame
    float sceneDist(vec3 p, out float id, out vec3 n) {
      // bring p to the floor around z = 0 with the lattice element (0, 0, −k h)
      float k = floor(p.z / uH + 0.5);
      float c = exp(k * uH);
      vec3 q = vec3(c * p.x, p.y / c, p.z - k * uH);
      vec2 ij = uMinv * q.xy;
      vec2 base = floor(ij);
      float best = 1e9;
      id = 0.0; n = vec3(0.0, 0.0, 1.0);
      for (int a = 0; a < 2; a++) for (int b = 0; b < 2; b++) {
        vec2 node = uM * (base + vec2(float(a), float(b)));
        vec2 d = q.xy - node;
        float z = q.z;
        // ball
        float db = sqrt(g2(d, z) + z * z) - 0.17;
        if (db < best) { best = db; id = 0.0; n = vec3(exp(z) * d.x, exp(-z) * d.y, z); }
        // vertical pillar through the node
        float dp = sqrt(g2(d, z)) - 0.045;
        if (dp < best) { best = dp; id = 3.0; n = vec3(exp(z) * d.x, exp(-z) * d.y, 0.0); }
        // bars along the two lattice directions, in the floor z = 0 of this cell
        for (int e = 0; e < 2; e++) {
          vec2 dir = e == 0 ? uM[0] : uM[1];
          float t = gdot(d, dir, z) / gdot(dir, dir, z);
          vec2 perp = d - t * dir;
          float dbar = sqrt(g2(perp, z) + z * z) - 0.055;
          if (dbar < best) { best = dbar; id = 1.0 + float(e); n = vec3(exp(z) * perp.x, exp(-z) * perp.y, z); }
        }
      }
      // balls (distance measured with the metric at the midpoint height)
      for (int b = 0; b < ${MAX_BALLS}; b++) {
        if (uHeads[b].w <= 0.0) continue;
        vec3 d = p - uHeads[b].xyz;
        float zm = 0.5 * (p.z + uHeads[b].z);
        float db = sqrt(g2(d.xy, zm) + d.z * d.z) - uHeads[b].w;
        if (db < best) { best = db; id = 11.0; n = vec3(exp(zm) * d.x, exp(-zm) * d.y, d.z); }
      }
      // trails: thin tubes along straight pieces between consecutive samples
      for (int k = 0; k < ${NS}; k++) {
        if (uSegA[k].w < 0.0) continue;
        vec3 a = uSegA[k].xyz, e = uSegB[k].xyz - a, d = p - a;
        float zm = p.z;
        float ee = g2(e.xy, zm) + e.z * e.z;
        float t = clamp((gdot(d.xy, e.xy, zm) + d.z * e.z) / max(ee, 1e-9), 0.0, 1.0);
        vec3 r = d - t * e;
        float f = mix(uSegA[k].w, uSegB[k].w, t);
        float dt = sqrt(g2(r.xy, zm) + r.z * r.z) - 0.018 * (0.4 + 0.6 * f);
        if (dt < best) { best = dt; id = 10.0 + 0.999 * f; n = vec3(exp(zm) * r.x, exp(-zm) * r.y, r.z); }
      }
      n = normalize(n + 1e-6);
      return best;
    }

    // geodesic flow in the frame: x' = e^{−z}u₁, y' = e^{z}u₂, z' = u₃; u₁' = −u₁u₃, u₂' = u₂u₃, u₃' = u₁² − u₂²
    void solField(vec3 p, vec3 u, out vec3 dp, out vec3 du) {
      dp = vec3(exp(-p.z) * u.x, exp(p.z) * u.y, u.z);
      du = vec3(-u.x * u.z, u.y * u.z, u.x * u.x - u.y * u.y);
    }
    void solStep(inout vec3 p, inout vec3 u, float h) {
      vec3 k1p, k1u, k2p, k2u, k3p, k3u, k4p, k4u;
      solField(p, u, k1p, k1u);
      solField(p + 0.5 * h * k1p, u + 0.5 * h * k1u, k2p, k2u);
      solField(p + 0.5 * h * k2p, u + 0.5 * h * k2u, k3p, k3u);
      solField(p + h * k3p, u + h * k3u, k4p, k4u);
      p += h / 6.0 * (k1p + 2.0 * k2p + 2.0 * k3p + k4p);
      u = normalize(u + h / 6.0 * (k1u + 2.0 * k2u + 2.0 * k3u + k4u));
    }

    void main() {
      // ray direction in render axes → frame (e₁, e₂, e₃) = (x, −z, y)
      vec3 dw = normalize(vWorld - cameraPosition);
      vec3 u = vec3(dw.x, -dw.z, dw.y);
      vec3 eye = cameraPosition / uScale;
      vec3 p = solMul(uP, vec3(eye.x, -eye.z, eye.y));     // eyes and head tracking, as a small offset
      float travelled = 0.0;
      float id; vec3 n;
      vec3 col = vec3(0.0);
      bool hit = false;
      for (int i = 0; i < 70; i++) {
        float d = sceneDist(p, id, n);
        if (d < 0.004) { hit = true; break; }
        float h = clamp(0.8 * d, 0.012, 0.25);
        // one RK4 step of the geodesic flow (checked: error 3·10⁻⁴ after 6 units with h = 0.25)
        solStep(p, u, h);
        travelled += h;
        if (travelled > 7.0) break;
      }
      if (hit && id >= 10.0) {
        float f = min(id - 10.0, 1.0);
        float shade = 0.45 + 0.55 * max(0.0, dot(n, -u));
        col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.75), f) * shade * (0.35 + 0.65 * f) * exp(-0.2 * travelled);
      } else if (hit) {
        float shade = 0.35 + 0.65 * max(0.0, dot(n, -u));
        // colores fijos (sin pulsar ni cambiar con el tiempo): bolas, barras de cada dirección y pilares
        float hue = fract(0.22 * id);
        float sat = id < 0.5 ? 0.3 : 0.75;
        col = hsv(hue, sat, 1.0) * shade * exp(-0.28 * travelled);
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
});
// a sphere around the camera; each fragment traces the ray in its direction
const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), material);
sky.frustumCulled = false;
scene.add(sky);

// --- viewer -----------------------------------------------------------------------------------
const solMul = (a, b) => [a[0] + Math.exp(-a[2]) * b[0], a[1] + Math.exp(a[2]) * b[1], a[2] + b[2]];
function solExp(dir, t) {          // geodesic from the origin, initial frame direction dir, length t
  let p = [0, 0, 0], u = dir.slice();
  const n = Math.max(4, Math.ceil(t / 0.01)), h = t / n;
  for (let i = 0; i < n; i++) {
    const um = [u[0] - 0.5 * h * u[0] * u[2], u[1] + 0.5 * h * u[1] * u[2], u[2] + 0.5 * h * (u[0] ** 2 - u[1] ** 2)];
    const pz = p[2] + 0.5 * h * u[2];
    p = [p[0] + h * Math.exp(-pz) * um[0], p[1] + h * Math.exp(pz) * um[1], p[2] + h * um[2]];
    u = [u[0] - h * um[0] * um[2], u[1] + h * um[1] * um[2], u[2] + h * (um[0] ** 2 - um[1] ** 2)];
  }
  return p;
}
let P = [0.31, 0.27, 0.45 * H];
// invariance under Γ: keep the viewer in the floor around z = 0 and near the node at the origin
function recenter() {
  const k = Math.round(P[2] / H);
  P = solMul([0, 0, -k * H], P);
  if (k !== 0) moveBalls([0, 0, -k * H]);
  const i = Minv[0] * P[0] + Minv[1] * P[1], j = Minv[2] * P[0] + Minv[3] * P[1];
  const ri = Math.round(i), rj = Math.round(j);
  const node = [Mx[0] * ri + Mx[1] * rj, Mx[2] * ri + Mx[3] * rj, 0];
  P = solMul([-node[0], -node[1], 0], P);
  if (ri !== 0 || rj !== 0) moveBalls([-node[0], -node[1], 0]);
}

// --- balls: the geodesic flow integrated on the CPU, state (p, u) with u in the frame ---------------
// Left multiplication is an isometry and the frame is left-invariant, so re-centring moves p only.
const BALL_SPEED = 1.3, BALL_R = 0.05;
function moveBalls(g) {
  for (const b of shots.balls) {
    b.p = solMul(g, b.p); b.current = b.p;
    b.trail = b.trail.map((q) => solMul(g, q));
  }
}
// a ball leaving from `origin` (metres from the viewer: the controller): P · (offset in the frame)
function makeBall(dir, origin) {
  const p = solMul(P, [origin.x / SCALE, -origin.z / SCALE, origin.y / SCALE]);
  return { p, u: [dir.x, -dir.z, dir.y], current: p.slice() };
}
onShoot((dir, origin) => shots.add(makeBall(dir, origin)));
// same RK4 step as the shader
function solStepJS(p, u, h) {
  const F = (p, u) => [[Math.exp(-p[2]) * u[0], Math.exp(p[2]) * u[1], u[2]], [-u[0] * u[2], u[1] * u[2], u[0] ** 2 - u[1] ** 2]];
  const add = (a, b, s) => a.map((x, i) => x + s * b[i]);
  const [k1p, k1u] = F(p, u), [k2p, k2u] = F(add(p, k1p, h / 2), add(u, k1u, h / 2));
  const [k3p, k3u] = F(add(p, k2p, h / 2), add(u, k2u, h / 2)), [k4p, k4u] = F(add(p, k3p, h), add(u, k3u, h));
  const q = p.map((x, i) => x + (h / 6) * (k1p[i] + 2 * k2p[i] + 2 * k3p[i] + k4p[i]));
  const w = u.map((x, i) => x + (h / 6) * (k1u[i] + 2 * k2u[i] + 2 * k3u[i] + k4u[i]));
  const l = Math.hypot(...w);
  return [q, w.map((x) => x / l)];
}
function advanceBall(b, dt) {
  let { p, u } = b;
  const n = 2, h = (BALL_SPEED * dt) / n;
  for (let i = 0; i < n; i++) [p, u] = solStepJS(p, u, h);
  b.p = p; b.u = u; b.current = p;
}
function uploadBalls() {
  const H = uniforms.uHeads.value, A = uniforms.uSegA.value, B = uniforms.uSegB.value;
  let n = 0;
  for (const q of shots.heads()) H[n++].set(q[0], q[1], q[2], BALL_R);
  for (; n < MAX_BALLS; n++) H[n].w = 0;
  let k = 0;
  // while the trigger is held, the geodesic the ball will follow takes the first 14 pieces
  const a = aim();
  if (a) {
    for (const { a: p0, b: p1 } of geodesicSegments(() => makeBall(a.dir, a.origin), advanceBall, (b) => b.p.slice(), 7, BALL_SPEED, 14)) {
      A[k].set(p0[0], p0[1], p0[2], 1); B[k].set(p1[0], p1[1], p1[2], 1); k++;
    }
  }
  // share the rest among the balls; long (persistent) trails get coarser pieces
  const per = Math.max(1, Math.floor((NS - k) / Math.max(1, shots.balls.length)));
  for (const pts of shots.sparse(per)) {
    for (let i = 0; i + 1 < pts.length && k < NS; i++, k++) {
      const a = pts[i].s, b = pts[i + 1].s;
      A[k].set(a[0], a[1], a[2], pts[i].fade); B[k].set(b[0], b[1], b[2], pts[i + 1].fade);
    }
  }
  for (; k < NS; k++) A[k].w = -1;
}

run((dt, time) => {
  const step = movement();
  const len = step.length();
  if (len > 0) {
    P = solMul(P, solExp([step.x / len, -step.z / len, step.y / len], SPEED * dt * len));
    recenter();
  }
  shots.update(dt, advanceBall, (b) => b.p.slice());
  uploadBalls();
  sky.position.copy(camera.getWorldPosition(sky.position));
  uniforms.uP.value.set(...P);
  uniforms.uTime.value = time;
  renderer.render(scene, camera);
});
