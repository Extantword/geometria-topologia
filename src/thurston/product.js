import { createShell, GLSL_HSV, createRibbons, geodesicSegments, EUCLID_CLIP, MAX_BALLS } from './shell.js';

// Product geometries X² × ℝ with X² = H² (kappa = −1) or S² (kappa = +1).
//
// The horizontal factor is tiled by the regular polygon {p,q}; the tiling is repeated in floors
// at heights k·H and the polygon vertices are joined by vertical pillars.
//
// Rendering: geodesics of a product are products of geodesics travelled at constant speed, so
// the geodesic from the viewer (o, t₀) to a point (x, t) has horizontal length α = d(o, x), in the
// direction u of x, and vertical length t − t₀. Each vertex is placed at its inverse exponential
// map  log(x, t) = (α·u, t − t₀)  in the viewer's frame: that is exactly the direction in which
// the viewer sees it, at its true distance. Edges are subdivided so that the curved images of
// long edges come out smooth.
// On S² every point is also seen the long way round (α − 2π, in the direction −u): a second pass,
// drawn first and hidden behind the first, shows those images.
//
// Horizontal points use the hyperboloid / sphere model: (x, z, w) with x² + z² − κ'w² = ±1, and
// the tiles are built in the Klein / gnomonic chart (x/w, z/w), where geodesics are straight.

export function createProductScene({ kappa, p, q, radius, floors, floorHeight, scale, title }) {
  const { THREE, renderer, scene, camera, movement, run, onShoot, shots, aim } = createShell({ background: kappa < 0 ? 0x04060b : 0x08050b });
  const SPEED = 0.35;
  const sph = kappa > 0;

  // --- the regular polygon {p,q} in the Klein / gnomonic chart -------------------------------
  const cotp = 1 / Math.tan(Math.PI / p), cotq = 1 / Math.tan(Math.PI / q);
  const Rc = sph ? Math.acos(cotp * cotq) : Math.acosh(cotp * cotq);    // circumradius
  const rk = sph ? Math.tan(Rc) : Math.tanh(Rc);                         // in the chart
  const c = rk * Math.cos(Math.PI / p);                                  // distance to an edge
  const corner = (k) => { const a = (2 * Math.PI * k) / p; return [rk * Math.cos(a), rk * Math.sin(a)]; };

  // --- 3×3 isometries of the horizontal factor -------------------------------------------------
  const J = [1, 1, sph ? 1 : -1];
  const mul3 = (A, B) => {
    const R = new Float64Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      let s = 0; for (let k = 0; k < 3; k++) s += A[i * 3 + k] * B[k * 3 + j]; R[i * 3 + j] = s;
    }
    return R;
  };
  const id3 = () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  // reflection in the geodesic {n·k = c} of the chart: normal N = (n, ∓c) for the bilinear form J
  const reflect = (N) => {
    const nn = N[0] ** 2 + N[1] ** 2 + J[2] * N[2] ** 2, M = new Float64Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) M[i * 3 + j] = (i === j ? 1 : 0) - (2 * N[i] * J[j] * N[j]) / nn;
    return M;
  };
  const EDGE = [];
  for (let k = 0; k < p; k++) {
    const a = (2 * Math.PI * (k + 0.5)) / p;
    EDGE.push({ n: [Math.cos(a), Math.sin(a)], R: reflect([Math.cos(a), Math.sin(a), sph ? -c : c]) });
  }
  const centreDist = (g) => (sph ? Math.acos(Math.max(-1, Math.min(1, g[8]))) : Math.acosh(g[8]));
  const tiles = [id3()];
  {
    const key = (g) => [2, 5, 8].map((i) => Math.round(g[i] * 1e5)).join(',');
    const seen = new Set([key(tiles[0])]);
    for (let i = 0; i < tiles.length; i++) for (const { R } of EDGE) {
      const h = mul3(tiles[i], R);
      if (!sph && centreDist(h) > radius) continue;
      const k = key(h);
      if (!seen.has(k)) { seen.add(k); tiles.push(h); }
    }
  }

  // --- geometry of one tile and one floor slab: square tubes along the edges + pillars --------
  // attributes: position.xz = chart coordinates, position.y = height above the floor (metres
  // of the ℝ factor, in geometry units); aGlow = 0 on the tube surface edge, 1 in the middle
  const TUBE = 0.035, SEG = 14;
  function tileGeometry() {
    const pos = [], glow = [];
    const quad = (a, b, cc, d, ga, gb, gc, gd) => { pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); glow.push(ga, gb, gc, ga, gc, gd); };
    for (let k = 0; k < p; k++) {
      const A = corner(k), B = corner(k + 1);
      const dir = [B[0] - A[0], B[1] - A[1]], len = Math.hypot(...dir);
      const nrm = [-dir[1] / len, dir[0] / len];
      // horizontal tube: four faces, subdivided along the edge
      const at = (s, off, y) => [A[0] + dir[0] * s + nrm[0] * off, y, A[1] + dir[1] * s + nrm[1] * off];
      const ring = [[-TUBE, -TUBE], [TUBE, -TUBE], [TUBE, TUBE], [-TUBE, TUBE]];
      for (let i = 0; i < SEG; i++) {
        const s0 = i / SEG, s1 = (i + 1) / SEG;
        for (let r = 0; r < 4; r++) {
          const [o0, y0] = ring[r], [o1, y1] = ring[(r + 1) % 4];
          quad(at(s0, o0, y0), at(s0, o1, y1), at(s1, o1, y1), at(s1, o0, y0), 0, 0, 0, 0);
        }
      }
      // pillar at corner A, from this floor up to the next one
      const ph = 1;     // in units of floorHeight, see vertex shader
      const P = (dx, dz, y) => [A[0] + dx, y, A[1] + dz];
      const sq = [[-TUBE, -TUBE], [TUBE, -TUBE], [TUBE, TUBE], [-TUBE, TUBE]];
      for (let i = 0; i < 6; i++) {
        const y0 = (i / 6) * ph, y1 = ((i + 1) / 6) * ph;
        for (let r = 0; r < 4; r++) {
          const [a0, b0] = sq[r], [a1, b1] = sq[(r + 1) % 4];
          quad(P(a0, b0, y0), P(a1, b1, y0), P(a1, b1, y1), P(a0, b0, y1), 1, 1, 1, 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aPillar', new THREE.Float32BufferAttribute(glow, 1));
    return g;
  }

  // --- instances: every tile on every floor -------------------------------------------------
  const geom = tileGeometry();
  const count = tiles.length * floors;
  const mesh = new THREE.InstancedMesh(geom, null, count);
  const floorAttr = new Float32Array(count);
  {
    const m = new THREE.Matrix4();
    let n = 0;
    for (let f = 0; f < floors; f++) for (const g of tiles) {
      // embed the 3×3 isometry acting on (x, z, w) into a 4×4 acting on (x, y, z, w)
      m.set(g[0], 0, g[1], g[2], 0, 1, 0, 0, g[3], 0, g[4], g[5], g[6], 0, g[7], g[8]);
      mesh.setMatrixAt(n, m);
      floorAttr[n] = f - (floors - 1) / 2;
      n++;
    }
  }
  geom.setAttribute('aFloor', new THREE.InstancedBufferAttribute(floorAttr, 1));
  mesh.frustumCulled = false;

  const uniforms = {
    uG: { value: new THREE.Matrix4() },      // horizontal isometry, embedded like the instances
    uT0: { value: 0 },                       // viewer height (geometry units)
    uH: { value: floorHeight },
    uScale: { value: scale },
    uTime: { value: 0 },
    uWrap: { value: 0 },                     // 0: direct images, 1: the long way round (S² only)
  };
  mesh.material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform mat4 uG;
      uniform float uT0, uH, uScale, uWrap;
      attribute float aFloor;
      attribute float aPillar;
      varying float vDist;
      varying float vHeight;
      varying float vPillar;
      void main() {
        // horizontal point on the hyperboloid / sphere
        vec2 k = position.xz;
        vec3 x = vec3(k, 1.0) / sqrt(max(1.0 ${sph ? '+' : '-'} dot(k, k), 1e-6));
        vec4 q = uG * instanceMatrix * vec4(x.x, 0.0, x.y, x.z);
        float w = q.w;
        vec2 h2 = q.xz;
        float r = length(h2);
        ${sph
          ? 'float alpha = atan(r, w);                                  // in [0, π]'
          : 'float alpha = log(w + sqrt(max(w * w - 1.0, 0.0)));        // acosh'}
        vec2 u = r > 1e-6 ? h2 / r : vec2(0.0);
        if (uWrap > 0.5) { alpha = alpha - 6.28318530718; }   // long way round: −u, length 2π − α
        float height = (aFloor + position.y * (aPillar > 0.5 ? 1.0 : 0.0)) * uH
                     + (aPillar > 0.5 ? 0.0 : position.y) - uT0;
        vec3 L = vec3(alpha * u.x, height, alpha * u.y);
        vDist = length(L);
        vHeight = height;
        vPillar = aPillar;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(L * uScale, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uH;
      varying float vDist;
      varying float vHeight;
      varying float vPillar;
      ${GLSL_HSV}
      void main() {
        float hue = fract(0.06 * vDist + 0.11 * vHeight / uH - 0.05 * uTime + 0.18 * vPillar);
        float pulse = 0.72 + 0.28 * sin(2.2 * vDist - 1.6 * uTime);
        vec3 col = hsv(hue, 0.72, 1.0) * pulse;
        col *= exp(-0.11 * vDist);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  scene.add(mesh);

  // --- viewer: horizontal isometry G (3×3) and height t₀ ---------------------------------------
  let G = id3(), T0 = floorHeight / 2;      // start halfway between two floors
  function translate(d, s) {           // moves the horizontal origin a distance s along unit d
    const ch = sph ? Math.cos(s) : Math.cosh(s), sh = sph ? Math.sin(s) : Math.sinh(s), T = id3();
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) T[i * 3 + j] += (ch - 1) * d[i] * d[j];
      T[i * 3 + 2] = sh * d[i];
      T[6 + i] = (sph ? -1 : 1) * sh * d[i];
    }
    T[8] = ch;
    return T;
  }
  function renormalize() {
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + J[2] * a[2] * b[2];
    const rows = [0, 1, 2].map((i) => [G[i * 3], G[i * 3 + 1], G[i * 3 + 2]]);
    for (const i of [2, 0, 1]) {
      for (const j of [2, 0, 1]) {
        if (j === i) break;
        const f = dot(rows[i], rows[j]) / dot(rows[j], rows[j]);
        rows[i] = rows[i].map((x, k) => x - f * rows[j][k]);
      }
      const n = Math.sqrt(Math.abs(dot(rows[i], rows[i])));
      rows[i] = rows[i].map((x) => x / n);
    }
    G = Float64Array.from(rows.flat());
  }
  // stay in the central tile (H² only: the S² tiling is finite and drawn whole)
  function recenter() {
    if (sph) return;
    for (let pass = 0; pass < 4; pass++) {
      const w = G[8], k = [-G[6] / w, -G[7] / w];        // viewer in tile coordinates (Lorentz inverse)
      const out = EDGE.find(({ n }) => n[0] * k[0] + n[1] * k[1] > c);
      if (!out) return;
      G = mul3(G, out.R);
      // tile coordinates change by the reflection R (an involution): move the balls with them
      for (const b of shots.balls) {
        b.x = apply3(out.R, b.x); b.v = apply3(out.R, b.v); b.current = [b.x, b.h];
        b.trail = b.trail.map(([x, h]) => [apply3(out.R, x), h]);
      }
    }
  }

  // --- balls: horizontal geodesic at constant speed, vertical straight line ------------------------
  // x on the hyperboloid / sphere and a unit tangent v (for the form J), both in tile coordinates.
  const BALL_SPEED = 1.6, BALL_R = 0.04;
  const apply3 = (M, v) => [0, 1, 2].map((i) => M[i * 3] * v[0] + M[i * 3 + 1] * v[1] + M[i * 3 + 2] * v[2]);
  const Ginv = () => {               // J·Gᵀ·J (Lorentz) or Gᵀ (orthogonal)
    const R = new Float64Array(9);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = J[i] * G[j * 3 + i] * J[j];
    return R;
  };
  // a ball leaving from `origin` (metres from the viewer: the controller) in direction dir
  function makeBall(dir, origin) {
    const o = [origin.x / scale, origin.z / scale], r = Math.hypot(...o);
    const cs = sph ? Math.cos(r) : Math.cosh(r), sn = sph ? Math.sin(r) : Math.sinh(r);
    const y = r > 1e-9 ? [(sn * o[0]) / r, (sn * o[1]) / r, cs] : [0, 0, 1];
    const hz = Math.hypot(dir.x, dir.z);
    const d = hz > 1e-6 ? [dir.x / hz, dir.z / hz, 0] : [1, 0, 0];
    // horizontal direction made tangent at y (for the form J), unit length
    const dy = d[0] * y[0] + d[1] * y[1];
    let v = sph ? d.map((c, i) => c - dy * y[i]) : d.map((c, i) => c + dy * y[i]);
    const n = Math.sqrt(Math.abs(v[0] ** 2 + v[1] ** 2 + J[2] * v[2] ** 2));
    v = v.map((c) => c / n);
    const Gi = Ginv(), x = apply3(Gi, y), h = T0 + origin.y / scale;
    return { x, v: apply3(Gi, v), h, vh: BALL_SPEED * dir.y, sp: BALL_SPEED * hz, current: [x, h] };
  }
  onShoot((dir, origin) => shots.add(makeBall(dir, origin)));
  function advanceBall(b, dt) {
    const s = b.sp * dt;
    const cs = sph ? Math.cos(s) : Math.cosh(s), sn = sph ? Math.sin(s) : Math.sinh(s);
    const x = b.x.map((xi, i) => cs * xi + sn * b.v[i]);
    const v = b.x.map((xi, i) => (sph ? -sn : sn) * xi + cs * b.v[i]);
    b.x = x; b.v = v; b.h += b.vh * dt;
    b.current = [x, b.h];
  }
  // where the viewer sees a point: log map, as in the vertex shader (wrap: the long way round)
  function logPoint([x, h], wrap, out) {
    const q = apply3(G, x);
    const r = Math.hypot(q[0], q[1]);
    let alpha = sph ? Math.atan2(r, q[2]) : Math.acosh(Math.max(q[2], 1));
    if (wrap) alpha -= 2 * Math.PI;
    const u = r > 1e-9 ? [q[0] / r, q[1] / r] : [0, 0];
    return out.set(alpha * u[0], h - T0, alpha * u[1]).multiplyScalar(scale);
  }
  const ballMaterial = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      attribute float aFade;
      varying vec3 vN;
      varying float vFade;
      varying float vDepth;
      void main() {
        vN = position; vFade = aFade;
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vDepth = length(mv.xyz) / ${scale.toFixed(3)};
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying float vFade;
      varying float vDepth;
      void main() {
        float shade = 0.55 + 0.45 * dot(normalize(vN), normalize(vec3(0.3, 0.8, 0.5)));
        vec3 col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.75), vFade) * shade * (0.35 + 0.65 * vFade);
        gl_FragColor = vec4(col * exp(-0.11 * vDepth), 1.0);
      }`,
  });
  function ballMesh() {
    const g = new THREE.IcosahedronGeometry(1, 2);
    g.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BALLS).fill(1), 1));
    const m = new THREE.InstancedMesh(g, ballMaterial, MAX_BALLS);
    m.frustumCulled = false; m.count = 0;
    scene.add(m);
    return m;
  }
  const ballsDirect = ballMesh(), ballsWrap = sph ? ballMesh() : null;
  // trails as ribbons through the points where the viewer sees each sample
  const ribbonPos = new THREE.Vector3();
  const ribbons = (wrap) => {
    const r = createRibbons(THREE, { clip: EUCLID_CLIP(scale), fog: 0.11,
      toVec4: (pt) => { logPoint(pt, wrap, ribbonPos); return [ribbonPos.x, ribbonPos.y, ribbonPos.z, 1]; } });
    scene.add(r.mesh);
    return r;
  };
  const trailsDirect = ribbons(false), trailsWrap = sph ? ribbons(true) : null;
  // while the trigger is held: the whole geodesic the ball will follow
  const previewRibbons = (wrap) => {
    const r = createRibbons(THREE, { clip: EUCLID_CLIP(scale), fog: 0.1, width: 0.007, max: 260,
      toVec4: (pt) => { logPoint(pt, wrap, ribbonPos); return [ribbonPos.x, ribbonPos.y, ribbonPos.z, 1]; } });
    scene.add(r.mesh);
    return r;
  };
  const previewDirect = previewRibbons(false), previewWrap = sph ? previewRibbons(true) : null;
  let previewSegs = [];
  const bPos = new THREE.Vector3(), bMat = new THREE.Matrix4();
  function drawBalls(mesh, wrap) {
    let n = 0;
    for (const pt of shots.heads()) {
      logPoint(pt, wrap, bPos);
      const r = BALL_R * scale;
      bMat.makeScale(r, r, r).setPosition(bPos);
      mesh.setMatrixAt(n, bMat);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    (wrap ? trailsWrap : trailsDirect).update(shots.segments());
    (wrap ? previewWrap : previewDirect).update(previewSegs);
  }

  renderer.autoClear = !sph;
  run((dt, time) => {
    const step = movement();
    const h = Math.hypot(step.x, step.z);
    if (h > 1e-6) {
      G = mul3(translate([step.x / h, step.z / h], -SPEED * dt * h), G);
      renormalize(); recenter();
    }
    T0 += SPEED * dt * step.y;
    // the floors repeat every H: keep the viewer within one floor of the middle (and the balls with it)
    const wrapped = ((T0 % floorHeight) + floorHeight) % floorHeight;
    if (wrapped !== T0) {
      const shift = T0 - wrapped;
      for (const b of shots.balls) { b.h -= shift; b.current = [b.x, b.h]; b.trail = b.trail.map(([x, h]) => [x, h - shift]); }
      T0 = wrapped;
    }
    shots.update(dt, advanceBall, (b) => [b.x.slice(), b.h]);
    const a = aim();
    previewSegs = a ? geodesicSegments(() => makeBall(a.dir, a.origin), advanceBall, (b) => [b.x.slice(), b.h], 12, BALL_SPEED) : [];
    drawBalls(ballsDirect, false);
    if (ballsWrap) drawBalls(ballsWrap, true);
    uniforms.uG.value.set(G[0], 0, G[1], G[2], 0, 1, 0, 0, G[3], 0, G[4], G[5], G[6], 0, G[7], G[8]);
    uniforms.uT0.value = T0;
    uniforms.uTime.value = time;
    if (sph) {
      renderer.clear();
      uniforms.uWrap.value = 1; ballsDirect.visible = false; ballsWrap.visible = true;
      trailsDirect.mesh.visible = false; trailsWrap.mesh.visible = true;
      previewDirect.mesh.visible = false; previewWrap.mesh.visible = true;
      renderer.render(scene, camera);
      renderer.clearDepth();
      uniforms.uWrap.value = 0; ballsDirect.visible = true; ballsWrap.visible = false;
      trailsDirect.mesh.visible = true; trailsWrap.mesh.visible = false;
      previewDirect.mesh.visible = true; previewWrap.mesh.visible = false;
      renderer.render(scene, camera);
    } else {
      renderer.render(scene, camera);
    }
  });
  const info = document.getElementById('info');
  if (info) info.textContent = `${tiles.length} ${title} por piso × ${floors} pisos`;
}
