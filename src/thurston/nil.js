import { createShell, GLSL_HSV, createRibbons, geodesicSegments, EUCLID_CLIP, MAX_BALLS } from './shell.js';

// Nil: the Heisenberg group with the left-invariant metric whose orthonormal frame is
//   e₁ = ∂x − (y/2)∂z,  e₂ = ∂y + (x/2)∂z,  e₃ = ∂z,     [e₁, e₂] = e₃,
// group law (x₁, y₁, z₁)·(x₂, y₂, z₂) = (x₁+x₂, y₁+y₂, z₁+z₂ + (x₁y₂ − y₁x₂)/2).
//
// Scene: a "jungle gym" invariant under the lattice Γ = δ_λ{(m, n, k + mn/2)}: a ball at every
// lattice point Q and three bars Q·(t,0,0), Q·(0,t,0), Q·(0,0,t), which are geodesics.
//
// Rendering: each vertex v is placed at log(P⁻¹·v), the initial velocity (in the viewer's frame)
// of the geodesic from the viewer P to v, scaled by its length — so it appears in the direction
// in which the viewer really sees it, at its true distance. Unit-speed geodesics from the origin
// with initial direction (a cos α, a sin α, c) are
//   x + iy = (2a/c) sin(ct/2) e^{i(ct/2 + α)},   z = ct + (a²/2c)(t − sin(ct)/c),
// so with s = ct/2 the inverse comes down to one monotone equation on (−π, π):
//   2s + r²(2s − sin 2s)/(8 sin²s) = z,   log = (A cos α, A sin α, 2s),  A = r s / sin s,  α = arg(x+iy) − s,
// solved by bisection in the vertex shader. (Checked numerically against the geodesic equation.)

const { THREE, renderer, scene, camera, movement, run, onShoot, shots, aim } = createShell({ background: 0x06040a });
const LAMBDA = 1.25;          // lattice spacing
const M = 4, K = 3;           // lattice points with |m|,|n| ≤ M and |k| ≤ K around the viewer
const SCALE = 1.6;            // metres per unit
const SPEED = 0.45;
const BAR = 0.045, BALL = 0.14;

// --- reference geometry: bars along e₁, e₂, e₃ of length 1 (times λ, λ, λ²) and a ball ------------
// attributes: aKind (0,1,2 bars, 3 ball), aT (parameter along the bar), aOff (small offset, local)
function geometry() {
  const kind = [], tpar = [], off = [], index = [];
  let base = 0;
  const SIDES = 6, SEG = 18;
  for (let k = 0; k < 3; k++) {
    // two unit vectors perpendicular to the bar's axis
    const axis = [0, 0, 0]; axis[k] = 1;
    const u = k === 2 ? [1, 0, 0] : [0, 0, 1];
    const v = [axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]];
    for (let i = 0; i <= SEG; i++) for (let j = 0; j < SIDES; j++) {
      const a = (2 * Math.PI * j) / SIDES;
      kind.push(k); tpar.push(i / SEG);
      off.push(...[0, 1, 2].map((c) => BAR * (Math.cos(a) * u[c] + Math.sin(a) * v[c])));
    }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < SIDES; j++) {
      const a = base + i * SIDES + j, b = base + i * SIDES + ((j + 1) % SIDES);
      index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
    base += (SEG + 1) * SIDES;
  }
  const ball = new THREE.SphereGeometry(BALL, 12, 8);
  const bp = ball.attributes.position;
  for (let i = 0; i < bp.count; i++) { kind.push(3); tpar.push(0); off.push(bp.getX(i), bp.getY(i), bp.getZ(i)); }
  for (const i of ball.index.array) index.push(base + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(off, 3));   // unused by three, needed for bounds
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(tpar, 1));
  g.setIndex(index);
  return g;
}

// --- lattice instances --------------------------------------------------------------------------
const geom = geometry();
const lattice = [];
for (let m = -M; m <= M; m++) for (let n = -M; n <= M; n++) for (let k = -K; k <= K; k++) {
  lattice.push(LAMBDA * m, LAMBDA * n, LAMBDA * LAMBDA * (k + (m * n) / 2));
}
geom.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(lattice), 3));
const count = lattice.length / 3;

const uniforms = {
  uP: { value: new THREE.Vector3() },    // viewer position in Nil
  uLambda: { value: LAMBDA },
  uScale: { value: SCALE },
  uTime: { value: 0 },
};
const material = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: /* glsl */ `
    uniform vec3 uP;
    uniform float uLambda, uScale;
    attribute vec3 aQ;
    attribute float aKind;
    attribute float aT;
    varying float vDist;
    varying float vKind;
    varying vec3 vOff;
    vec3 nilMul(vec3 a, vec3 b) { return vec3(a.xy + b.xy, a.z + b.z + 0.5 * (a.x * b.y - a.y * b.x)); }
    vec3 nilLog(vec3 p) {
      float r = length(p.xy);
      float lo = -3.1415, hi = 3.1415;
      for (int i = 0; i < 22; i++) {
        float s = 0.5 * (lo + hi);
        float sn = sin(s);
        float f = 2.0 * s + (abs(s) < 1e-4 ? r * r * s / 3.0 : r * r * (2.0 * s - sin(2.0 * s)) / (8.0 * sn * sn));
        if (f < p.z) lo = s; else hi = s;
      }
      float s = 0.5 * (lo + hi);
      float A = abs(s) < 1e-4 ? r : r * s / sin(s);
      float al = atan(p.y, p.x) - s;
      return vec3(A * cos(al), A * sin(al), 2.0 * s);
    }
    void main() {
      vec3 axisPoint = vec3(0.0);
      if (aKind < 0.5) axisPoint = vec3(aT * uLambda, 0.0, 0.0);
      else if (aKind < 1.5) axisPoint = vec3(0.0, aT * uLambda, 0.0);
      else if (aKind < 2.5) axisPoint = vec3(0.0, 0.0, aT * uLambda * uLambda);
      vec3 v = nilMul(nilMul(aQ, axisPoint), position);       // Q · γ(t) · offset
      vec3 rel = nilMul(-uP, v);                             // P⁻¹ · v
      vec3 L = nilLog(rel);
      vDist = length(L);
      vKind = aKind;
      vOff = position;
      // frame (e₁, e₂, e₃) → render axes (x, −z, y): e₃ points up
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vec3(L.x, L.z, -L.y) * uScale, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying float vDist;
    varying float vKind;
    varying vec3 vOff;
    ${GLSL_HSV}
    void main() {
      vec3 n = normalize(vOff);
      float shade = 0.55 + 0.45 * dot(n, normalize(vec3(0.4, 0.3, 0.8)));
      float hue = fract(0.21 * vKind + 0.05 * vDist - 0.045 * uTime);
      float sat = vKind > 2.5 ? 0.25 : 0.75;
      float pulse = 0.75 + 0.25 * sin(2.4 * vDist - 1.8 * uTime);
      vec3 col = hsv(hue, sat, 1.0) * shade * pulse * exp(-0.16 * vDist);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const mesh = new THREE.InstancedMesh(geom, material, count);
mesh.frustumCulled = false;
scene.add(mesh);

// --- viewer ----------------------------------------------------------------------------------
const mulNil = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2] + 0.5 * (a[0] * b[1] - a[1] * b[0])];
function expo(d, t) {                      // geodesic from the origin, unit direction d, length t
  const a = Math.hypot(d[0], d[1]), c = d[2], al = Math.atan2(d[1], d[0]);
  if (Math.abs(c) < 1e-9) return [a * t * Math.cos(al), a * t * Math.sin(al), 0];
  const s = (c * t) / 2;
  return [(2 * a / c) * Math.sin(s) * Math.cos(s + al), (2 * a / c) * Math.sin(s) * Math.sin(s + al),
    c * t + ((a * a) / (2 * c)) * (t - Math.sin(c * t) / c)];
}
let P = [0.42 * LAMBDA, 0.47 * LAMBDA, 0.3 * LAMBDA * LAMBDA];   // start between the bars
// the scene is invariant under left multiplication by Γ: keep the viewer near the origin
function recenter() {
  const m = Math.round(P[0] / LAMBDA), n = Math.round(P[1] / LAMBDA);
  const g = [LAMBDA * m, LAMBDA * n, LAMBDA * LAMBDA * (m * n) / 2];
  P = mulNil([-g[0], -g[1], -g[2]], P);
  const k = Math.round(P[2] / (LAMBDA * LAMBDA));
  P = mulNil([0, 0, -LAMBDA * LAMBDA * k], P);
  // the same left multiplication moves the balls, so that nothing changes on screen
  const gk = mulNil([0, 0, -LAMBDA * LAMBDA * k], [-g[0], -g[1], -g[2]]);
  if (gk.some((x) => x !== 0)) for (const b of shots.balls) {
    b.Q0 = mulNil(gk, b.Q0); b.current = mulNil(gk, b.current);
    b.trail = b.trail.map((q) => mulNil(gk, q));
  }
}

// --- balls: Nil geodesics from the viewer, Q(t) = Q₀·exp(t·d) in closed form ---------------------------
const BALL_SPEED = 1.5, BALL_R = 0.05;
// a ball leaving from `origin` (metres from the viewer: the controller): P · (offset in the frame)
function makeBall(dir, origin) {
  const Q0 = mulNil(P, [origin.x / SCALE, -origin.z / SCALE, origin.y / SCALE]);
  return { Q0, d: [dir.x, -dir.z, dir.y], t: 0, current: Q0.slice() };
}
onShoot((dir, origin) => shots.add(makeBall(dir, origin)));
function advanceBall(b, dt) { b.t += BALL_SPEED * dt; b.current = mulNil(b.Q0, expo(b.d, b.t)); }
// log map on the CPU, same as the vertex shader
function nilLog(p) {
  const r = Math.hypot(p[0], p[1]);
  let lo = -Math.PI + 1e-6, hi = Math.PI - 1e-6;
  for (let i = 0; i < 40; i++) {
    const s = 0.5 * (lo + hi), sn = Math.sin(s);
    const f = 2 * s + (Math.abs(s) < 1e-4 ? (r * r * s) / 3 : (r * r * (2 * s - Math.sin(2 * s))) / (8 * sn * sn));
    if (f < p[2]) lo = s; else hi = s;
  }
  const s = 0.5 * (lo + hi), A = Math.abs(s) < 1e-4 ? r : (r * s) / Math.sin(s), al = Math.atan2(p[1], p[0]) - s;
  return [A * Math.cos(al), A * Math.sin(al), 2 * s];
}
const ballGeom = new THREE.IcosahedronGeometry(1, 2);
ballGeom.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BALLS).fill(1), 1));
const balls = new THREE.InstancedMesh(ballGeom, new THREE.ShaderMaterial({
  vertexShader: /* glsl */ `
    attribute float aFade;
    varying vec3 vN;
    varying float vFade;
    varying float vDepth;
    void main() {
      vN = position; vFade = aFade;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDepth = length(mv.xyz) / ${SCALE.toFixed(3)};
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    varying vec3 vN;
    varying float vFade;
    varying float vDepth;
    void main() {
      float shade = 0.55 + 0.45 * dot(normalize(vN), normalize(vec3(0.3, 0.8, 0.5)));
      vec3 col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.75), vFade) * shade * (0.35 + 0.65 * vFade);
      gl_FragColor = vec4(col * exp(-0.16 * vDepth), 1.0);
    }`,
}), MAX_BALLS);
balls.frustumCulled = false; balls.count = 0;
scene.add(balls);
const bMat = new THREE.Matrix4();
const seenAt = (q) => { const L = nilLog(mulNil([-P[0], -P[1], -P[2]], q)); return [L[0] * SCALE, L[2] * SCALE, -L[1] * SCALE, 1]; };
const trails = createRibbons(THREE, { clip: EUCLID_CLIP(SCALE), fog: 0.16, toVec4: seenAt });
scene.add(trails.mesh);
// while the trigger is held: the whole helix the ball will follow
const preview = createRibbons(THREE, { clip: EUCLID_CLIP(SCALE), fog: 0.14, width: 0.007, max: 260, toVec4: seenAt });
scene.add(preview.mesh);
function drawBalls() {
  let n = 0;
  for (const q of shots.heads()) {
    const [x, y, z] = seenAt(q), r = BALL_R * SCALE;
    bMat.makeScale(r, r, r).setPosition(x, y, z);
    balls.setMatrixAt(n, bMat);
    n++;
  }
  balls.count = n;
  balls.instanceMatrix.needsUpdate = true;
  trails.update(shots.segments());
  const a = aim();
  preview.update(a ? geodesicSegments(() => makeBall(a.dir, a.origin), advanceBall, (b) => b.current.slice(), 10, BALL_SPEED) : []);
}

run((dt, time) => {
  const step = movement();
  const len = step.length();
  if (len > 0) {
    const d = [step.x / len, -step.z / len, step.y / len];   // render axes → frame (e₁, e₂, e₃)
    P = mulNil(P, expo(d, SPEED * dt * len));
    recenter();
  }
  shots.update(dt, advanceBall, (b) => b.current.slice());
  drawBalls();
  uniforms.uP.value.set(...P);
  uniforms.uTime.value = time;
  renderer.render(scene, camera);
});
document.getElementById('info').textContent = `${count} nodos`;
