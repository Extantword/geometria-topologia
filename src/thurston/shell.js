import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';

// Shared shell for the Thurston-geometry scenes: renderer with WebXR, a camera rig whose head
// sits at the origin, and the same controls everywhere.
//   PC: click to look, WASD + Space/Shift to move.
//   VR: left stick moves where you look, right stick turns (x) and goes up/down (y).
// Each scene works in the viewer's frame: movement() returns the step the viewer wants to take,
// as a vector in that frame, and the scene moves its own idea of "where the viewer is".
export function createShell({ background = 0x04050b, fov = 80, near = 0.02, far = 100 } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(1);   // más cuadros por segundo (en VR el visor fija su propia resolución)
  renderer.setSize(innerWidth, innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setFoveation(1);
  renderer.setClearColor(new THREE.Color(background));
  document.body.appendChild(renderer.domElement);
  document.body.appendChild(VRButton.createButton(renderer));

  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, near, far);
  rig.add(camera);
  scene.add(rig);
  renderer.xr.addEventListener('sessionstart', () => rig.position.set(0, -1.6, 0));
  renderer.xr.addEventListener('sessionend', () => rig.position.set(0, 0, 0));

  const controls = new PointerLockControls(camera, renderer.domElement);
  renderer.domElement.addEventListener('click', () => { if (!renderer.xr.isPresenting) controls.lock(); });
  const keys = new Set();
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // actions bound to a keyboard key and/or a controller button (4 = A/X, 5 = B/Y, 3 = stick press)
  const actions = [];
  const action = ({ key, button, run: handler }) => actions.push({ key, button, handler, down: new Map() });
  addEventListener('keydown', (e) => { if (!e.repeat) for (const a of actions) if (a.key === e.code) a.handler(); });
  function pollButtons() {
    if (!renderer.xr.isPresenting) return;
    for (const src of renderer.xr.getSession().inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      for (const a of actions) {
        if (a.button === undefined) continue;
        const pressed = !!gp.buttons[a.button]?.pressed;
        if (pressed && !a.down.get(src)) a.handler();
        a.down.set(src, pressed);
      }
    }
  }

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), head = new THREE.Vector3();
  let snapReady = true;
  // desired movement this frame, in the viewer's (world) frame, length ≤ 1
  function movement() {
    camera.getWorldDirection(fwd);
    right.crossVectors(fwd, camera.up).normalize();
    const step = new THREE.Vector3();
    if (renderer.xr.isPresenting) {
      for (const src of renderer.xr.getSession().inputSources) {
        const gp = src.gamepad;
        if (!gp) continue;
        const [, , ax = 0, ay = 0] = gp.axes;
        const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);
        if (src.handedness === 'left') { step.addScaledVector(fwd, -dz(ay)); step.addScaledVector(right, dz(ax)); }
        else if (src.handedness === 'right') {
          step.y += -dz(ay);
          if (Math.abs(ax) > 0.7 && snapReady) {
            camera.getWorldPosition(head);
            const angle = -Math.sign(ax) * Math.PI / 6;
            rig.position.sub(head).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle).add(head);
            rig.rotateY(angle);
            snapReady = false;
          } else if (Math.abs(ax) < 0.3) snapReady = true;
        }
      }
    } else if (controls.isLocked) {
      if (keys.has('KeyW')) step.add(fwd);
      if (keys.has('KeyS')) step.sub(fwd);
      if (keys.has('KeyD')) step.add(right);
      if (keys.has('KeyA')) step.sub(right);
      if (keys.has('Space')) step.y += 1;
      if (keys.has('ShiftLeft')) step.y -= 1;
    }
    if (step.length() > 1) step.normalize();
    return step;
  }

  // shooting: left click (with the mouse captured) or a controller trigger. The callback gets the
  // direction of the shot in the viewer's (world) frame: where you look, or where the controller points.
  // Hold the trigger (or the left button) to see the geodesic; release to shoot. Handlers get the
  // direction and the origin of the shot in the viewer's (world) frame, in metres: the controller,
  // or the eye on the PC. The viewer's point of the geometry is the world origin.
  const shootHandlers = [];
  const fire = (dir, origin) => shootHandlers.forEach((h) => h(dir.clone().normalize(), origin.clone()));
  let mouseHeld = false;
  renderer.domElement.addEventListener('mousedown', (e) => { if (e.button === 0 && controls.isLocked) mouseHeld = true; });
  addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !mouseHeld) return;
    mouseHeld = false;
    fire(camera.getWorldDirection(new THREE.Vector3()), camera.getWorldPosition(new THREE.Vector3()));
  });
  const controllers = [], held = [false, false];
  const ctrlAim = (c) => ({ dir: new THREE.Vector3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())),
    origin: c.getWorldPosition(new THREE.Vector3()) });
  // the shot being aimed right now (trigger or button held), or null
  function aim() {
    for (let i = 0; i < 2; i++) if (held[i] && renderer.xr.isPresenting) return ctrlAim(controllers[i]);
    if (mouseHeld) return { dir: camera.getWorldDirection(new THREE.Vector3()), origin: camera.getWorldPosition(new THREE.Vector3()) };
    return null;
  }
  const q = new THREE.Quaternion();
  // controllers: the real Quest models (from the WebXR input profiles) and a pointing ray
  const modelFactory = new XRControllerModelFactory();
  const rayGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
  const rayMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 2; i++) {
    const c = renderer.xr.getController(i);
    rig.add(c);
    controllers[i] = c;
    c.addEventListener('selectstart', () => { held[i] = true; });
    c.addEventListener('selectend', () => { if (!held[i]) return; held[i] = false; const a = ctrlAim(c); fire(a.dir, a.origin); });
    const ray = new THREE.Line(rayGeom, rayMat);
    ray.scale.z = 2.5;
    c.add(ray);
    const grip = renderer.xr.getControllerGrip(i);
    grip.add(modelFactory.createControllerModel(grip));
    rig.add(grip);
  }
  const onShoot = (h) => shootHandlers.push(h);
  // balls shot in this scene; T or the grip button keeps the trails (they no longer fade)
  const shots = new Shots();
  const persistListeners = [];
  const onPersistent = (h) => persistListeners.push(h);
  // test mode: ?disparo fires three shots on its own (for checking a scene without mouse or headset)
  if (new URLSearchParams(location.search).has('disparo')) {
    [[0.15, 0.1, -1], [-0.6, 0.35, -1], [0.7, -0.3, -1]].forEach((d, i) =>
      setTimeout(() => fire(new THREE.Vector3(...d), camera.getWorldPosition(new THREE.Vector3())), 300 + 250 * i));
  }

  const timer = new THREE.Timer();
  function run(frame) {
    renderer.setAnimationLoop((t) => {
      timer.update(t);
      pollButtons();
      frame(Math.min(timer.getDelta(), 0.1), timer.getElapsed());
    });
  }
  action({ key: 'KeyT', button: 1, run: () => {
    shots.persistent = !shots.persistent;
    persistListeners.forEach((h) => h(shots.persistent));
    const el = document.getElementById('persist');
    if (el) el.textContent = shots.persistent ? 'Estelas permanentes (T / agarre para apagar)' : '';
  } });
  if (new URLSearchParams(location.search).has('permanente')) { shots.persistent = true; }
  return { THREE, renderer, scene, rig, camera, movement, run, onShoot, action, shots, onPersistent, aim };
}

// Small linear-algebra helpers on row-major 4×4 Float64Arrays.
export const mat4 = {
  identity() { const I = new Float64Array(16); I[0] = I[5] = I[10] = I[15] = 1; return I; },
  mul(A, B) {
    const R = new Float64Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += A[i * 4 + k] * B[k * 4 + j];
      R[i * 4 + j] = s;
    }
    return R;
  },
};

// Trails: a ball leaves a sample of its position every TRAIL_DT seconds. Normally the trail keeps
// TRAIL_LEN samples and fades out; in persistent mode it keeps up to TRAIL_KEEP samples at full
// strength and balls never expire. Positions are stored however each scene likes (one value per sample).
export const TRAIL_DT = 0.06, TRAIL_LEN = 40, TRAIL_KEEP = 1500, BALL_LIFE = 14, MAX_BALLS = 6;
export class Shots {
  constructor() { this.balls = []; this.persistent = false; }
  add(ball) {
    ball.age = 0; ball.since = 0; ball.trail = [];
    this.balls.push(ball);
    if (this.balls.length > MAX_BALLS) this.balls.shift();
  }
  // advance(ball, dt) moves the ball and sets ball.current; sample(ball) returns what to store
  update(dt, advance, sample) {
    const cap = this.persistent ? TRAIL_KEEP : TRAIL_LEN;
    for (const b of this.balls) {
      advance(b, dt);
      b.age += dt; b.since += dt;
      if (b.since >= TRAIL_DT) {
        b.since = 0;
        b.trail.unshift(sample(b));
      }
      if (b.trail.length > cap) b.trail.length = cap;
    }
    if (!this.persistent) this.balls = this.balls.filter((b) => b.age < BALL_LIFE);
  }
  fade(i) { return this.persistent ? 1 : Math.max(0, 1 - i / TRAIL_LEN); }
  // the balls themselves
  *heads() { for (const b of this.balls) yield b.current; }
  // consecutive pairs of samples along every trail, starting at the ball: { a, b, fa, fb }
  *segments() {
    for (const ball of this.balls) {
      let prev = ball.current;
      for (let i = 0; i < ball.trail.length; i++) {
        yield { a: prev, b: ball.trail[i], fa: this.fade(i), fb: this.fade(i + 1) };
        prev = ball.trail[i];
      }
    }
  }
  // for scenes that can only afford n trail samples: the ball plus samples spread over the trail
  *sparse(n) {
    for (const ball of this.balls) {
      const step = Math.max(1, Math.ceil(ball.trail.length / n));
      const pts = [{ s: ball.current, fade: 1 }];
      for (let i = step - 1; i < ball.trail.length; i += step) pts.push({ s: ball.trail[i], fade: this.fade(i) });
      if (ball.trail.length && (ball.trail.length - 1) % step) pts.push({ s: ball.trail[ball.trail.length - 1], fade: this.fade(ball.trail.length - 1) });
      yield pts;
    }
  }
}
export const MAX_SEGMENTS = MAX_BALLS * TRAIL_KEEP;

// Glowing ribbons along trails. Each segment is a quad facing the screen with constant width on
// screen, fading from aF.x to aF.y. The scene provides GLSL for
//   vec4 toClip(vec4 P, out float dist)   // clip position of a stored point, and the distance travelled by light
// and a function mapping a stored sample to the 4 numbers P that toClip receives.
// The whole geodesic a shot would follow: start a ball with make(), move it with the scene's own
// advance() and collect its samples. Returns segments for a ribbon renderer, at full strength.
export function geodesicSegments(make, advance, sample, length, speed, n = 240) {
  const b = make();
  const dt = length / (n * speed), out = [];
  let prev = sample(b);
  for (let i = 0; i < n; i++) {
    advance(b, dt);
    const cur = sample(b);
    out.push({ a: prev, b: cur, fa: 1, fb: 1 });
    prev = cur;
  }
  return out;
}

// clip function for scenes that already know where each point is seen (a position in metres)
export const EUCLID_CLIP = (scale) => /* glsl */ `
  vec4 toClip(vec4 P, out float d) { d = length(P.xyz) / ${scale.toFixed(4)}; return projectionMatrix * modelViewMatrix * vec4(P.xyz, 1.0); }`;

export function createRibbons(THREE, { uniforms = {}, clip, toVec4, max = MAX_SEGMENTS, width = 0.005, fog = 0.25 }) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
  geo.setIndex([0, 2, 1, 1, 2, 3]);
  const A = new Float32Array(max * 4), B = new Float32Array(max * 4), F = new Float32Array(max * 2);
  const attr = (arr, n) => { const a = new THREE.InstancedBufferAttribute(arr, n); a.setUsage(THREE.DynamicDrawUsage); return a; };
  geo.setAttribute('aA', attr(A, 4));
  geo.setAttribute('aB', attr(B, 4));
  geo.setAttribute('aF', attr(F, 2));
  geo.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${clip}
      attribute vec4 aA;
      attribute vec4 aB;
      attribute vec2 aF;
      varying float vFade;
      varying float vD;
      void main() {
        float da, db;
        vec4 ca = toClip(aA, da), cb = toClip(aB, db);
        if (ca.w <= 0.0 || cb.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec2 dir = cb.xy / cb.w - ca.xy / ca.w;
        dir = length(dir) > 1e-7 ? normalize(dir) : vec2(1.0, 0.0);
        vec2 nrm = vec2(-dir.y, dir.x);
        bool atA = position.x < 0.5;
        vec4 c = atA ? ca : cb;
        float f = atA ? aF.x : aF.y;
        c.xy += nrm * position.y * ${width} * (0.3 + 0.7 * f) * c.w;
        vFade = f;
        vD = atA ? da : db;
        gl_Position = c;
      }`,
    fragmentShader: /* glsl */ `
      varying float vFade;
      varying float vD;
      void main() {
        vec3 col = mix(vec3(1.0, 0.4, 0.12), vec3(1.0, 0.92, 0.7), vFade) * (0.15 + 0.85 * pow(vFade, 1.3));
        gl_FragColor = vec4(col * exp(-${fog} * vD), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  function update(segments) {
    let n = 0;
    for (const { a, b, fa, fb } of segments) {
      if (n >= max) break;
      A.set(toVec4(a), n * 4); B.set(toVec4(b), n * 4);
      F[n * 2] = fa; F[n * 2 + 1] = fb;
      n++;
    }
    geo.instanceCount = n;
    for (const k of ['aA', 'aB', 'aF']) {
      const at = geo.attributes[k];
      at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); at.needsUpdate = true;
    }
  }
  return { mesh, update };
}

// GLSL snippet shared by the scenes: HSV colour.
export const GLSL_HSV = /* glsl */ `
  vec3 hsv(float h, float s, float v) {
    vec3 k = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    return v * mix(vec3(1.0), k, s);
  }`;
