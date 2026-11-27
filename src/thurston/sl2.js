import { createShell, GLSL_HSV, geodesicSegments, MAX_BALLS } from './shell.js';
const NS = 24;                // trail segments the ray tracer looks at

// SL(2,ℝ)~: the universal cover of SL(2,ℝ) with the left-invariant metric whose orthonormal frame is
//   e₁ = X₁ = diag(1,−1)/2,  e₂ = X₂ = [[0,1],[1,0]]/2,  e₃ = X₃ = [[0,1],[−1,0]]/2,
//   [e₁,e₂] = e₃,  [e₂,e₃] = −e₁,  [e₃,e₁] = −e₂.
// g ↦ g·i projects it onto H² (a Riemannian submersion) and the fibres g·exp(tX₃) are geodesics.
// Geodesic equation in the frame (checked against u_k' = ⟨u, [u, e_k]⟩):
//   u₃ = const,  (u₁, u₂) rotates with angular speed 2u₃,  and g' = g·(u₁X₁ + u₂X₂ + u₃X₃).
// Ray traced like Sol. The fibre coordinate θ of g = σ(z)·exp(θX₃), with σ the upper-triangular
// section, is θ = 2·atan2(−c, d); it is unwrapped along each ray, which is what makes this the
// universal cover rather than SL(2,ℝ) itself.
// Scene: threads along the fibres over the vertices of the tiling {7,3} of H², beads on them every
// Θ in θ, and rings along the tile edges at the same heights.

const { THREE, renderer, scene, camera, movement, run, onShoot, shots, aim } = createShell({ background: 0x05040a });
renderer.xr.setFramebufferScaleFactor(0.6);
const SCALE = 1.8;
const SPEED = 0.4;
const THETA = 1.3;           // spacing of the beads along each fibre

// {7,3} in the Poincaré disk: edges are circles orthogonal to the boundary
const P = 7, Q = 3;
const ri = Math.acosh(Math.cos(Math.PI / Q) / Math.sin(Math.PI / P));       // inradius
const Rc = Math.acosh(1 / (Math.tan(Math.PI / P) * Math.tan(Math.PI / Q))); // circumradius
const t = Math.tanh(ri / 2);
const cd = (1 + t * t) / (2 * t), rho = Math.sqrt(cd * cd - 1);
const edges = [], verts = [];
for (let k = 0; k < P; k++) {
  const a = (2 * Math.PI * k) / P;
  edges.push(cd * Math.cos(a), cd * Math.sin(a));
  const b = a + Math.PI / P, rv = Math.tanh(Rc / 2);
  verts.push(rv * Math.cos(b), rv * Math.sin(b));
}

const uniforms = {
  uG: { value: new THREE.Vector4(1, 0, 0, 1) },     // viewer g = [[a, b], [c, d]]
  uTheta0: { value: 0 },                            // its unwrapped fibre coordinate
  uEdges: { value: edges },
  uVerts: { value: verts },
  uRho: { value: rho },
  uScale: { value: SCALE },
  uTime: { value: 0 },
  uBallM: { value: Array.from({ length: MAX_BALLS }, () => new THREE.Vector4(1, 0, 0, 1)) },   // ball g = [[a,b],[c,d]]
  uBallInfo: { value: Array.from({ length: MAX_BALLS }, () => new THREE.Vector3(0, 0, 0)) },   // θ, radius (0 = unused), fade
  uSegInv: { value: Array.from({ length: NS }, () => new THREE.Vector4(1, 0, 0, 1)) },         // A⁻¹ of the first end
  uSegS: { value: Array.from({ length: NS }, () => new THREE.Vector4(0, 0, 0, 0)) },           // A⁻¹B in the frame, θ_A
  uSegF: { value: Array.from({ length: NS }, () => new THREE.Vector3(0, 0, -1)) },             // fades at both ends, active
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
    uniform vec4 uG;
    uniform float uTheta0, uRho, uScale, uTime;
    uniform vec4 uBallM[${MAX_BALLS}];
    uniform vec3 uBallInfo[${MAX_BALLS}];
    uniform vec4 uSegInv[${NS}];
    uniform vec4 uSegS[${NS}];
    uniform vec3 uSegF[${NS}];
    // frame coordinates (u₁, u₂, u₃) of M ≈ I + u₁X₁ + u₂X₂ + u₃X₃
    vec3 frameCoords(mat2 M) { return vec3(M[0][0] - M[1][1], M[1][0] + M[0][1], M[1][0] - M[0][1]); }
    uniform float uEdges[${2 * P}];
    uniform float uVerts[${2 * P}];
    varying vec3 vWorld;
    ${GLSL_HSV}

    mat2 M(vec4 g) { return mat2(g.x, g.z, g.y, g.w); }          // column-major: [[a,b],[c,d]]
    // exp of the traceless matrix U = u₁X₁ + u₂X₂ + u₃X₃ (times h)
    mat2 expU(vec3 u, float h) {
      mat2 U = 0.5 * h * mat2(u.x, u.y - u.z, u.y + u.z, -u.x);   // [[u₁, u₂+u₃], [u₂−u₃, −u₁]]·h/2
      float delta = -(U[0][0] * U[1][1] - U[1][0] * U[0][1]);     // U² = δ·I
      float s = sqrt(abs(delta));
      float c0, c1;
      if (delta > 1e-9) { c0 = cosh(s); c1 = sinh(s) / s; }
      else if (delta < -1e-9) { c0 = cos(s); c1 = sin(s) / s; }
      else { c0 = 1.0; c1 = 1.0; }
      return c0 * mat2(1.0) + c1 * U;
    }
    float hypDisk(vec2 w, vec2 v) {
      float num = 2.0 * dot(w - v, w - v);
      return acosh(1.0 + num / max((1.0 - dot(w, w)) * (1.0 - dot(v, v)), 1e-6));
    }
    // scene distance at a point with disk coordinate w and fibre coordinate theta
    float sceneDist(vec2 w, float theta, mat2 g, out float id) {
      // balls: M = B⁻¹g; near the identity M − I ≈ u₁X₁ + u₂X₂ + u₃X₃, and |u| is the distance
      float bestBall = 1e9, ballId = 0.0;
      for (int b = 0; b < ${MAX_BALLS}; b++) {
        vec3 info = uBallInfo[b];
        if (info.y <= 0.0 || abs(theta - info.x) > 3.0) continue;   // other sheets of the universal cover
        vec4 B = uBallM[b];
        mat2 M = mat2(B.w, -B.z, -B.y, B.x) * g;                     // B⁻¹ = [[d,−b],[−c,a]]
        float a = M[0][0], bb = M[1][0], c = M[0][1], d = M[1][1];
        vec3 u = vec3(a - d, bb + c, bb - c);
        float db = length(u) - info.y;
        if (db < bestBall) { bestBall = db; ballId = 11.0; }
      }
      // trails: straight tubes in the frame of each segment's first end
      for (int k = 0; k < ${NS}; k++) {
        vec3 F = uSegF[k];
        if (F.z < 0.0 || abs(theta - uSegS[k].w) > 3.0) continue;
        vec4 Ai = uSegInv[k];
        vec3 u = frameCoords(mat2(Ai.x, Ai.z, Ai.y, Ai.w) * g);
        vec3 e = uSegS[k].xyz;
        float t = clamp(dot(u, e) / max(dot(e, e), 1e-9), 0.0, 1.0);
        float f = mix(F.x, F.y, t);
        float dt = length(u - t * e) - 0.018 * (0.4 + 0.6 * f);
        if (dt < bestBall) { bestBall = dt; ballId = 10.0 + 0.999 * f; }
      }
      // fold w into the central heptagon by inverting in the edge circles
      for (int it = 0; it < 14; it++) {
        bool moved = false;
        for (int k = 0; k < ${P}; k++) {
          vec2 C = vec2(uEdges[2 * k], uEdges[2 * k + 1]);
          vec2 d = w - C;
          float r2 = dot(d, d);
          if (r2 < uRho * uRho) { w = C + uRho * uRho * d / r2; moved = true; }
        }
        if (!moved) break;
      }
      float dTheta = theta - ${THETA.toFixed(4)} * floor(theta / ${THETA.toFixed(4)} + 0.5);
      float best = 1e9; id = 0.0;
      for (int k = 0; k < ${P}; k++) {
        float dv = hypDisk(w, vec2(uVerts[2 * k], uVerts[2 * k + 1]));
        float thread = dv - 0.05;
        if (thread < best) { best = thread; id = 0.0; }
        float bead = sqrt(dv * dv + dTheta * dTheta) - 0.16;
        if (bead < best) { best = bead; id = 1.0; }
        // ring along the edge k, at the bead heights
        vec2 C = vec2(uEdges[2 * k], uEdges[2 * k + 1]);
        float de = asinh(abs(dot(w - C, w - C) - uRho * uRho) / (uRho * max(1.0 - dot(w, w), 1e-6)));
        float ring = sqrt(de * de + dTheta * dTheta) - 0.045;
        if (ring < best) { best = ring; id = 2.0; }
      }
      if (bestBall < best) { best = bestBall; id = ballId; }
      return best;
    }

    void main() {
      vec3 dw = normalize(vWorld - cameraPosition);
      vec3 u = vec3(dw.x, -dw.z, dw.y);                  // render axes → frame (e₁, e₂, e₃): e₃ up
      vec3 eye = cameraPosition / uScale;
      mat2 g = M(uG) * expU(vec3(eye.x, -eye.z, eye.y), 1.0);
      float phi = atan(-g[0][1], g[1][1]);               // atan2(−c, d)
      float dp0 = phi - atan(-uG.z, uG.w);
      dp0 -= 6.2831853 * floor(dp0 / 6.2831853 + 0.5);
      float theta = uTheta0 + 2.0 * dp0;
      float travelled = 0.0, id = 0.0;
      bool hit = false;
      // exact geodesic: g(t) = g₀·exp(t(u₁X₁ + u₂X₂ − u₃X₃))·exp(2u₃t X₃)  (the velocity turns by conjugation)
      mat2 g0 = g;
      vec3 W = vec3(u.xy, -u.z);
      for (int i = 0; i < 90; i++) {
        // upper half-plane point z = g·i, then the Poincaré disk
        float a = g[0][0], b = g[1][0], c = g[0][1], d = g[1][1];
        float den = c * c + d * d;
        vec2 z = vec2((a * c + b * d) / den, 1.0 / den);
        vec2 num = vec2(z.x, z.y - 1.0), dn = vec2(z.x, z.y + 1.0);
        vec2 w = vec2(num.x * dn.x + num.y * dn.y, num.y * dn.x - num.x * dn.y) / dot(dn, dn);
        float dist = sceneDist(w, theta, g, id);
        if (dist < 0.004) { hit = true; break; }
        float h = clamp(0.8 * dist, 0.012, 0.25);
        travelled += h;
        float half_ = u.z * travelled;                     // exp(sX₃) = [[cos s/2, sin s/2], [−sin s/2, cos s/2]], s = 2u₃t
        g = g0 * expU(W, travelled) * mat2(cos(half_), -sin(half_), sin(half_), cos(half_));
        float phiNew = atan(-g[0][1], g[1][1]);
        float dp = phiNew - phi;
        dp -= 6.2831853 * floor(dp / 6.2831853 + 0.5);
        theta += 2.0 * dp;
        phi = phiNew;
        if (travelled > 6.0) break;
      }
      vec3 col = vec3(0.0);
      if (hit && id >= 10.0) {
        float f = min(id - 10.0, 1.0);
        col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.75), f) * (0.35 + 0.65 * f) * exp(-0.3 * travelled);
      } else if (hit) {
        float hue = fract(0.27 * id + 0.07 * travelled + 0.05 * theta - 0.05 * uTime);
        float sat = id > 0.5 && id < 1.5 ? 0.3 : 0.75;
        float pulse = 0.75 + 0.25 * sin(2.5 * travelled - 1.8 * uTime);
        // no surface normal at hand: shade by how far the ray went, with a rim from the step count
        col = hsv(hue, sat, 1.0) * pulse * exp(-0.5 * travelled);
      }
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), material);
sky.frustumCulled = false;
scene.add(sky);

// --- viewer: g ∈ SL(2,ℝ) and its unwrapped fibre coordinate -----------------------------------------
const mul2 = (A, B) => [A[0] * B[0] + A[1] * B[2], A[0] * B[1] + A[1] * B[3], A[2] * B[0] + A[3] * B[2], A[2] * B[1] + A[3] * B[3]];
function expU(u, h) {
  const U = [u[0], u[1] + u[2], u[1] - u[2], -u[0]].map((x) => 0.5 * h * x);
  const delta = U[0] * U[0] + U[1] * U[2];
  const s = Math.sqrt(Math.abs(delta));
  const [c0, c1] = delta > 1e-12 ? [Math.cosh(s), Math.sinh(s) / s] : delta < -1e-12 ? [Math.cos(s), Math.sin(s) / s] : [1, 1];
  return [c0 + c1 * U[0], c1 * U[1], c1 * U[2], c0 + c1 * U[3]];
}
let G = expU([0, 0, 1], THETA / 2);               // start halfway between two rows of beads
let theta = THETA / 2;
const phiOf = (g) => Math.atan2(-g[2], g[3]);

// --- balls: same flow as the light, on the CPU: g ← g·exp(U(u_mid)h), (u₁,u₂) rotates by 2u₃h ---------
const BALL_SPEED = 1.3, BALL_R = 0.05;
// a ball leaving from `origin` (metres from the viewer: the controller): G·exp(offset), as the shader does for the eyes
function makeBall(dir, origin) {
  const g = mul2(G, expU([origin.x / SCALE, -origin.z / SCALE, origin.y / SCALE], 1));
  let dp = phiOf(g) - phiOf(G);
  dp -= 2 * Math.PI * Math.round(dp / (2 * Math.PI));
  const th = theta + 2 * dp;
  return { g0: g.slice(), g, theta: th, t: 0, u: [dir.x, -dir.z, dir.y], current: [g.slice(), th] };
}
onShoot((dir, origin) => shots.add(makeBall(dir, origin)));
// exact geodesic g(t) = g₀·exp(t(u₁X₁ + u₂X₂ − u₃X₃))·exp(2u₃t X₃); θ is unwrapped in small steps
function advanceBall(b, dt) {
  const n = 4, h = (BALL_SPEED * dt) / n, W = [b.u[0], b.u[1], -b.u[2]];
  for (let i = 0; i < n; i++) {
    const before = phiOf(b.g);
    b.t += h;
    const half = b.u[2] * b.t;
    b.g = mul2(mul2(b.g0, expU(W, b.t)), [Math.cos(half), Math.sin(half), -Math.sin(half), Math.cos(half)]);
    let dp = phiOf(b.g) - before;
    dp -= 2 * Math.PI * Math.round(dp / (2 * Math.PI));
    b.theta += 2 * dp;
  }
  b.current = [b.g.slice(), b.theta];
}
const inv2 = ([a, b, c, d]) => [d, -b, -c, a];
const frame = ([a, b, c, d]) => [a - d, b + c, b - c];
function uploadBalls() {
  const Ms = uniforms.uBallM.value, info = uniforms.uBallInfo.value;
  let n = 0;
  for (const [g, th] of shots.heads()) { Ms[n].set(...g); info[n].set(th, BALL_R, 1); n++; }
  for (; n < MAX_BALLS; n++) info[n].y = 0;
  const Si = uniforms.uSegInv.value, SS = uniforms.uSegS.value, SF = uniforms.uSegF.value;
  let k = 0;
  // while the trigger is held, the geodesic the ball will follow takes the first 14 pieces
  const aimNow = aim();
  if (aimNow) {
    const segs = geodesicSegments(() => makeBall(aimNow.dir, aimNow.origin), advanceBall, (b) => [b.g.slice(), b.theta], 7, BALL_SPEED, 14);
    for (const { a: [A0, thA], b: [B0] } of segs) {
      const Ai = inv2(A0), e = frame(mul2(Ai, B0));
      Si[k].set(...Ai); SS[k].set(e[0], e[1], e[2], thA); SF[k].set(1, 1, 1); k++;
    }
  }
  const per = Math.max(1, Math.floor((NS - k) / Math.max(1, shots.balls.length)));
  for (const pts of shots.sparse(per)) {
    for (let i = 0; i + 1 < pts.length && k < NS; i++, k++) {
      const [A, thA] = pts[i].s, [B] = pts[i + 1].s;
      const Ai = inv2(A), e = frame(mul2(Ai, B));
      Si[k].set(...Ai); SS[k].set(e[0], e[1], e[2], thA); SF[k].set(pts[i].fade, pts[i + 1].fade, 1);
    }
  }
  for (; k < NS; k++) SF[k].z = -1;
}

run((dt, time) => {
  const step = movement();
  const len = step.length();
  if (len > 0) {
    const before = phiOf(G);
    G = mul2(G, expU([step.x / len, -step.z / len, step.y / len], SPEED * dt * len));
    const det = G[0] * G[3] - G[1] * G[2], s = Math.sqrt(det);
    G = G.map((x) => x / s);
    let dp = phiOf(G) - before;
    dp -= 2 * Math.PI * Math.round(dp / (2 * Math.PI));
    theta += 2 * dp;
  }
  shots.update(dt, advanceBall, (b) => b.current.slice());
  uploadBalls();
  sky.position.copy(camera.getWorldPosition(sky.position));
  uniforms.uG.value.set(...G);
  uniforms.uTheta0.value = theta;
  uniforms.uTime.value = time;
  renderer.render(scene, camera);
});
