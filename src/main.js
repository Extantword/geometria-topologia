import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { SPACES, cellMatrix } from './spaces.js';
import { Shots, MAX_BALLS } from './thurston/shell.js';
import { buildDomainGeometry, buildWallGeometry, buildRoomGeometry, buildEarthGeometry, ROOM } from './content.js';

const L = 3;          // side of the fundamental domain (meters)
const R = 3;          // copies drawn in each direction around the player
const BG = new THREE.Color(0x0b0d12);

// --- renderer / scene ------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);   // más cuadros por segundo (en VR el visor fija su propia resolución)
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
document.body.appendChild(renderer.domElement);
document.body.appendChild(VRButton.createButton(renderer));

const scene = new THREE.Scene();
scene.background = BG;

// The rig moves through the universal cover; the camera (head) lives inside it.
const rig = new THREE.Group();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 100);
rig.add(camera);
scene.add(rig);
camera.position.set(0, 0, 1.1);           // desktop start, inside the first cube
renderer.xr.addEventListener('sessionstart', () => rig.position.set(0, -1.6, 1.1));

// --- the universe: one instanced mesh of the fundamental domain -------------
// Shading uses the normal in domain coordinates, so every copy is lit exactly like
// the original (as it must be: it IS the same point set), and mirrored copies need
// no special handling of face winding.
const material = new THREE.ShaderMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  uniforms: {
    fogColor: { value: BG },
    fogNear: { value: L * 0.8 },
    fogFar: { value: L * (R - 0.2) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vColor;
    varying vec3 vNormal;
    varying float vDepth;
    void main() {
      vColor = color;
      vNormal = normal;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDepth = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 fogColor;
    uniform float fogNear, fogFar;
    varying vec3 vColor;
    varying vec3 vNormal;
    varying float vDepth;
    void main() {
      vec3 l = normalize(vec3(0.4, 0.8, 0.5));
      float diff = max(dot(normalize(vNormal), l), 0.0);
      vec3 col = vColor * (0.35 + 0.65 * diff);
      float f = smoothstep(fogNear, fogFar, vDepth);
      gl_FragColor = vec4(mix(col, fogColor, f), 1.0);
    }`,
});

const COUNT = (2 * R + 1) ** 3;
const universe = new THREE.InstancedMesh(buildDomainGeometry(L), material, COUNT);
universe.frustumCulled = false;
scene.add(universe);

// --- walls of the room: translucent, with a grid, can be switched off -------
const wallMaterial = new THREE.ShaderMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
  transparent: true,
  depthWrite: false,
  uniforms: {
    fogNear: { value: L * 0.8 },
    fogFar: { value: L * (R - 0.2) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vColor;
    varying vec2 vUv;
    varying float vDepth;
    void main() {
      vColor = color;
      vUv = uv;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDepth = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform float fogNear, fogFar;
    varying vec3 vColor;
    varying vec2 vUv;
    varying float vDepth;
    void main() {
      vec2 q = vUv * 6.0;
      vec2 gd = abs(fract(q - 0.5) - 0.5) / fwidth(q);
      float line = 1.0 - min(min(gd.x, gd.y), 1.0);
      float alpha = 0.12 + 0.5 * line;
      float f = smoothstep(fogNear, fogFar, vDepth);
      gl_FragColor = vec4(vColor, alpha * (1.0 - f));
    }`,
});
const walls = new THREE.InstancedMesh(buildWallGeometry(L), wallMaterial, COUNT);
walls.frustumCulled = false;
walls.renderOrder = 1;
scene.add(walls);
function toggleWalls() { walls.visible = !walls.visible; }

// --- scene "Habitaciones": solid with a spherical cavity in every room (see content.js) ------
const S = L / 2;
const roomMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: {
    s: { value: S },
    rCenter: { value: ROOM.center * S },
    rCorner: { value: ROOM.corner * S },
    fogColor: { value: BG },
    fogNear: { value: L * 1.5 },
    fogFar: { value: L * (R + 0.3) },
  },
  vertexShader: /* glsl */ `
    attribute float aKind;
    varying vec3 vLocal;
    varying vec3 vNormal;
    varying float vKind;
    varying float vDepth;
    void main() {
      vLocal = position;
      vNormal = -normal;          // the solid is outside the balls: its normal points into the cavity
      vKind = aKind;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDepth = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform float s, rCenter, rCorner;
    uniform vec3 fogColor;
    uniform float fogNear, fogFar;
    varying vec3 vLocal;
    varying vec3 vNormal;
    varying float vKind;
    varying float vDepth;
    void main() {
      vec3 p = vLocal;
      // exact boundary: stay inside the cube, and outside the other kind of ball
      if (any(greaterThan(abs(p), vec3(s)))) discard;
      if (vKind < 0.5) {
        vec3 c = sign(p) * s;                       // nearest corner
        if (length(p - c) < rCorner) discard;
      } else {
        if (length(p) < rCenter) discard;
      }
      vec3 u = p / s;                               // unit coordinates
      vec3 base = vec3(1.0, 0.2, 0.2) + vec3(0.0, -0.2, 0.2) * u;
      vec3 n = normalize(vNormal);
      float light = 0.18;
      vec3 L0 = vec3(1.0, 0.0, 0.0) * s, L1 = vec3(0.0, 1.0, -1.0) * s, L2 = vec3(-1.0, -1.0, 1.0) * s;
      light += 0.4 * max(0.0, (dot(n, normalize(L0 - p)) + 0.5) / 1.5);
      light += 0.4 * max(0.0, (dot(n, normalize(L1 - p)) + 0.5) / 1.5);
      light += 0.4 * max(0.0, (dot(n, normalize(L2 - p)) + 0.5) / 1.5);
      vec3 col = clamp(base, 0.0, 1.0) * light;
      float f = smoothstep(fogNear, fogFar, vDepth);
      gl_FragColor = vec4(mix(col, fogColor, f), 1.0);
    }`,
});
const rooms = new THREE.InstancedMesh(buildRoomGeometry(L), roomMaterial, COUNT);
rooms.frustumCulled = false;
scene.add(rooms);

const earthTex = new THREE.TextureLoader().load('earth.jpg');
// sampled as raw sRGB on purpose: these ShaderMaterials write their colour straight to the screen
earthTex.anisotropy = 4;
const earthMaterial = new THREE.ShaderMaterial({
  uniforms: {
    map: { value: earthTex },
    fogColor: { value: BG },
    fogNear: { value: L * 1.5 },
    fogFar: { value: L * (R + 0.3) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying float vDepth;
    void main() {
      vUv = uv;
      vNormal = normal;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDepth = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D map;
    uniform vec3 fogColor;
    uniform float fogNear, fogFar;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying float vDepth;
    void main() {
      vec3 col = texture2D(map, vUv).rgb;
      float light = 0.35 + 0.65 * max(0.0, dot(normalize(vNormal), normalize(vec3(1.0, 0.3, 0.6))));
      float f = smoothstep(fogNear, fogFar, vDepth);
      gl_FragColor = vec4(mix(col * light, fogColor, f), 1.0);
    }`,
});
const earth = new THREE.InstancedMesh(buildEarthGeometry(L), earthMaterial, COUNT);
earth.frustumCulled = false;
scene.add(earth);

// which content fills the rooms
const CONTENTS = ['Habitaciones con la Tierra', 'Cubo con triedro'];
let contentIndex = 0;
function setContent(i) {
  contentIndex = (i + CONTENTS.length) % CONTENTS.length;
  const roomsOn = contentIndex === 0;
  rooms.visible = roomsOn; earth.visible = roomsOn; universe.visible = !roomsOn;
  const el = document.getElementById('content-name');
  if (el) el.textContent = CONTENTS[contentIndex];
}
walls.visible = false;

let spaceIndex = 0;
let lastCell = null;
const tmp = new THREE.Matrix4();

function rebuild(ci, cj, ck) {
  const space = SPACES[spaceIndex];
  let n = 0;
  for (let i = ci - R; i <= ci + R; i++)
    for (let j = cj - R; j <= cj + R; j++)
      for (let k = ck - R; k <= ck + R; k++)
      {
        cellMatrix(space, i, j, k, L, tmp);
        universe.setMatrixAt(n, tmp);
        walls.setMatrixAt(n, tmp);
        rooms.setMatrixAt(n, tmp);
        earth.setMatrixAt(n, tmp);
        n++;
      }
  universe.instanceMatrix.needsUpdate = true;
  walls.instanceMatrix.needsUpdate = true;
  rooms.instanceMatrix.needsUpdate = true;
  earth.instanceMatrix.needsUpdate = true;
}

function setSpace(idx) {
  spaceIndex = (idx + SPACES.length) % SPACES.length;
  document.getElementById('space-name').textContent = SPACES[spaceIndex].name;
  document.getElementById('space-desc').textContent = SPACES[spaceIndex].desc;
  lastCell = null; // force rebuild
}
setSpace(0);
setContent(0);

// --- desktop controls ------------------------------------------------------
const controls = new PointerLockControls(camera, renderer.domElement);
renderer.domElement.addEventListener('click', () => { if (!renderer.xr.isPresenting) controls.lock(); });
const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Digit1') setSpace(0);
  if (e.code === 'Digit2') setSpace(1);
  if (e.code === 'Digit3') setSpace(2);
  if (e.code === 'KeyP') toggleWalls();
  if (e.code === 'KeyC') setContent(contentIndex + 1);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// --- VR controls -------------------------------------------------------------
const SPEED = 0.75;                 // m/s
let snapReady = true;
const buttonWasDown = new Map();

function handleXR(dt) {
  const session = renderer.xr.getSession();
  if (!session) return;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();

  for (const src of session.inputSources) {
    const gp = src.gamepad;
    if (!gp) continue;
    const [, , ax = 0, ay = 0] = gp.axes;
    const dz = (v) => (Math.abs(v) < 0.15 ? 0 : v);

    if (src.handedness === 'left') {
      // fly in the direction you look
      rig.position.addScaledVector(fwd, -dz(ay) * SPEED * dt);
      rig.position.addScaledVector(right, dz(ax) * SPEED * dt);
    } else if (src.handedness === 'right') {
      rig.position.y += -dz(ay) * SPEED * dt;
      if (Math.abs(ax) > 0.7 && snapReady) {
        // snap-turn around the head, not around the rig origin
        const head = new THREE.Vector3();
        camera.getWorldPosition(head);
        const angle = -Math.sign(ax) * Math.PI / 6;
        rig.position.sub(head).applyAxisAngle(THREE.Object3D.DEFAULT_UP, angle).add(head);
        rig.rotateY(angle);
        snapReady = false;
      } else if (Math.abs(ax) < 0.3) snapReady = true;
    }

    // A (right) / X (left) is button 4 on Quest controllers
    const down = !!gp.buttons[4]?.pressed;
    if (down && !buttonWasDown.get(src)) setSpace(spaceIndex + 1);
    buttonWasDown.set(src, down);

    // B (right) / Y (left) is button 5: walls on/off
    const downB = !!gp.buttons[5]?.pressed;
    if (downB && !buttonWasDown.get(src.handedness + 'B')) toggleWalls();
    buttonWasDown.set(src.handedness + 'B', downB);

    // grip (button 1): persistent trails
    const downG = !!gp.buttons[1]?.pressed;
    if (downG && !buttonWasDown.get(src.handedness + 'G')) togglePersistent();
    buttonWasDown.set(src.handedness + 'G', downG);

    // pressing a thumbstick (button 3) switches the content of the rooms
    const downS = !!gp.buttons[3]?.pressed;
    if (downS && !buttonWasDown.get(src.handedness + 'S')) setContent(contentIndex + 1);
    buttonWasDown.set(src.handedness + 'S', downS);
  }
}

function handleDesktop(dt) {
  if (!controls.isLocked) return;
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
  const v = SPEED * 1.5 * dt;
  if (keys.has('KeyW')) rig.position.addScaledVector(fwd, v);
  if (keys.has('KeyS')) rig.position.addScaledVector(fwd, -v);
  if (keys.has('KeyD')) rig.position.addScaledVector(right, v);
  if (keys.has('KeyA')) rig.position.addScaledVector(right, -v);
  if (keys.has('Space')) rig.position.y += v;
  if (keys.has('ShiftLeft')) rig.position.y -= v;
}

// --- balls: straight lines in the universal cover, seen in every copy ----------------------------
// A ball lives in the universal cover (world coordinates). To draw it we bring it back to the
// fundamental domain with the inverse of the cell's group element, and draw that point in every
// copy around the player, exactly like the rest of the content. In Klein × S¹ or the half-turn space
// you therefore see its mirrored / rotated images too.
// balls and trails are drawn in the same copies as the rooms (R in each direction), with the same fog
const BALL_SPEED = 2.2, BALL_R = 0.05, BALL_COPIES = R;
const MAX_SEGMENTS = 1500;      // trail segments per frame, before repeating them in every copy
const shots = new Shots();
// the ball leaves from the controller (or the eye on the PC); hold to see the line, release to shoot
function shoot(dir, origin) {
  const p = origin.clone();
  shots.add({ p, v: dir.clone().normalize().multiplyScalar(BALL_SPEED), current: p.clone() });
}
let mouseHeld = false;
const eyeAim = () => ({ dir: camera.getWorldDirection(new THREE.Vector3()), origin: camera.getWorldPosition(new THREE.Vector3()) });
renderer.domElement.addEventListener('mousedown', (e) => { if (e.button === 0 && controls.isLocked) mouseHeld = true; });
addEventListener('mouseup', (e) => {
  if (e.button !== 0 || !mouseHeld) return;
  mouseHeld = false;
  const a = eyeAim(); shoot(a.dir, a.origin);
});
const ctrls = [], held = [false, false];
const ctrlAim = (c) => ({ dir: new THREE.Vector3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())),
  origin: c.getWorldPosition(new THREE.Vector3()) });
const modelFactory = new XRControllerModelFactory();
const rayGeom = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
const rayMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
for (let i = 0; i < 2; i++) {
  const ctrl = renderer.xr.getController(i);
  rig.add(ctrl);
  ctrls[i] = ctrl;
  const ray = new THREE.Line(rayGeom, rayMat);
  ray.scale.z = 2.5;
  ctrl.add(ray);
  const grip = renderer.xr.getControllerGrip(i);
  grip.add(modelFactory.createControllerModel(grip));
  rig.add(grip);
  ctrl.addEventListener('selectstart', () => { held[i] = true; });
  ctrl.addEventListener('selectend', () => { if (!held[i]) return; held[i] = false; const a = ctrlAim(ctrl); shoot(a.dir, a.origin); });
}
function aim() {
  for (let i = 0; i < 2; i++) if (held[i] && renderer.xr.isPresenting) return ctrlAim(ctrls[i]);
  return mouseHeld ? eyeAim() : null;
}
if (new URLSearchParams(location.search).has('disparo')) {
  [[0.15, 0.1, -1], [-0.6, 0.35, -1], [0.7, -0.3, -1]].forEach((d, i) => setTimeout(() => shoot(new THREE.Vector3(...d).normalize(), camera.getWorldPosition(new THREE.Vector3())), 300 + 250 * i));
}
const ballCopies = (2 * BALL_COPIES + 1) ** 3;
const ballGeom = new THREE.IcosahedronGeometry(1, 1);
ballGeom.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(MAX_BALLS * ballCopies).fill(1), 1));
const ballMesh = new THREE.InstancedMesh(ballGeom, new THREE.ShaderMaterial({
  uniforms: { fogColor: { value: BG }, fogNear: { value: L * 1.5 }, fogFar: { value: L * (R + 0.3) } },
  vertexShader: /* glsl */ `
    attribute float aFade;
    varying vec3 vN;
    varying float vFade;
    varying float vDepth;
    void main() {
      vN = position; vFade = aFade;
      vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vDepth = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 fogColor;
    uniform float fogNear, fogFar;
    varying vec3 vN;
    varying float vFade;
    varying float vDepth;
    void main() {
      float shade = 0.55 + 0.45 * dot(normalize(vN), normalize(vec3(0.3, 0.8, 0.5)));
      vec3 col = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.95, 0.75), vFade) * shade * (0.35 + 0.65 * vFade);
      gl_FragColor = vec4(mix(col, fogColor, smoothstep(fogNear, fogFar, vDepth)), 1.0);
    }`,
}), MAX_BALLS * ballCopies);
ballMesh.frustumCulled = false;
ballMesh.count = 0;
scene.add(ballMesh);
const bM = new THREE.Matrix4(), bInv = new THREE.Matrix4(), bLocal = new THREE.Vector3(), bS = new THREE.Matrix4();
// trails: ribbons between consecutive samples. Each segment is uploaded once, in the coordinates of
// the fundamental domain, and the GPU repeats it in every copy (copy = instance % copies).
const copyData = new Float32Array(ballCopies * 16);
const copyTex = new THREE.DataTexture(copyData, 4, ballCopies, THREE.RGBAFormat, THREE.FloatType);
const segGeo = new THREE.InstancedBufferGeometry();
segGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3));
segGeo.setIndex([0, 2, 1, 1, 2, 3]);
const segA = new Float32Array(MAX_SEGMENTS * 3), segB = new Float32Array(MAX_SEGMENTS * 3), segF = new Float32Array(MAX_SEGMENTS * 2);
for (const [name, arr, n] of [['aA', segA, 3], ['aB', segB, 3], ['aF', segF, 2]]) {
  const at = new THREE.InstancedBufferAttribute(arr, n, false, ballCopies);    // one value per segment, shared by its copies
  at.setUsage(THREE.DynamicDrawUsage);
  segGeo.setAttribute(name, at);
}
segGeo.instanceCount = 0;
const trailMesh = new THREE.Mesh(segGeo, new THREE.ShaderMaterial({
  uniforms: { uCopies: { value: copyTex }, fogNear: { value: L * 1.5 }, fogFar: { value: L * (R + 0.3) } },
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    uniform sampler2D uCopies;
    attribute vec3 aA;
    attribute vec3 aB;
    attribute vec2 aF;
    varying float vFade;
    varying float vDepth;
    void main() {
      int c = gl_InstanceID % ${ballCopies};
      mat4 M = mat4(texelFetch(uCopies, ivec2(0, c), 0), texelFetch(uCopies, ivec2(1, c), 0),
                    texelFetch(uCopies, ivec2(2, c), 0), texelFetch(uCopies, ivec2(3, c), 0));
      vec4 va = viewMatrix * M * vec4(aA, 1.0), vb = viewMatrix * M * vec4(aB, 1.0);
      vec4 ca = projectionMatrix * va, cb = projectionMatrix * vb;
      if (ca.w <= 0.0 || cb.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      vec2 dir = cb.xy / cb.w - ca.xy / ca.w;
      dir = length(dir) > 1e-7 ? normalize(dir) : vec2(1.0, 0.0);
      bool atA = position.x < 0.5;
      vec4 cc = atA ? ca : cb;
      float f = atA ? aF.x : aF.y;
      cc.xy += vec2(-dir.y, dir.x) * position.y * 0.005 * (0.3 + 0.7 * f) * cc.w;
      vFade = f;
      vDepth = length(atA ? va.xyz : vb.xyz);
      gl_Position = cc;
    }`,
  fragmentShader: /* glsl */ `
    uniform float fogNear, fogFar;
    varying float vFade;
    varying float vDepth;
    void main() {
      vec3 col = mix(vec3(1.0, 0.4, 0.12), vec3(1.0, 0.92, 0.7), vFade) * (0.15 + 0.85 * pow(vFade, 1.3));
      gl_FragColor = vec4(col * (1.0 - smoothstep(fogNear, fogFar, vDepth)), 1.0);
    }`,
}));
trailMesh.frustumCulled = false;
scene.add(trailMesh);

const toLocal = (p, cellOf, out) => {      // p in the coordinates of the fundamental domain of cellOf's cell
  const c = [cellOf.x, cellOf.y, cellOf.z].map((x) => Math.floor(x / L + 0.5));
  bInv.copy(cellMatrix(SPACES[spaceIndex], c[0], c[1], c[2], L, bM)).invert();
  return out.copy(p).applyMatrix4(bInv);
};
const la = new THREE.Vector3(), lb = new THREE.Vector3();
// the trail pieces to draw: every sample normally; long persistent trails are thinned out evenly
function* trailSegments() {
  // while aiming: the straight line the ball will follow (12 m), seen in every copy like the rest
  const a = aim();
  if (a) for (let i = 0; i < 24; i++) {
    yield { a: a.origin.clone().addScaledVector(a.dir, 0.5 * i), b: a.origin.clone().addScaledVector(a.dir, 0.5 * (i + 1)), fa: 1, fb: 1 };
  }
  let total = 0;
  for (const b of shots.balls) total += b.trail.length;
  if (total <= MAX_SEGMENTS) { yield* shots.segments(); return; }
  const per = Math.max(2, Math.floor(MAX_SEGMENTS / Math.max(1, shots.balls.length)));
  for (const pts of shots.sparse(per)) {
    for (let i = 0; i + 1 < pts.length; i++) yield { a: pts[i].s, b: pts[i + 1].s, fa: pts[i].fade, fb: pts[i + 1].fade };
  }
}
function drawBalls(center) {
  const space = SPACES[spaceIndex];
  // the copies around the player
  let k = 0;
  for (let i = -BALL_COPIES; i <= BALL_COPIES; i++) for (let j = -BALL_COPIES; j <= BALL_COPIES; j++) for (let m = -BALL_COPIES; m <= BALL_COPIES; m++) {
    copyData.set(cellMatrix(space, center[0] + i, center[1] + j, center[2] + m, L, bM).elements, 16 * k++);
  }
  copyTex.needsUpdate = true;
  // balls
  let n = 0;
  for (const p of shots.heads()) {
    toLocal(p, p, bLocal);
    bS.makeTranslation(bLocal.x, bLocal.y, bLocal.z).scale(new THREE.Vector3(BALL_R, BALL_R, BALL_R));
    for (let c = 0; c < ballCopies; c++) {
      bM.fromArray(copyData, 16 * c).multiply(bS);
      ballMesh.setMatrixAt(n++, bM);
    }
  }
  ballMesh.count = n;
  ballMesh.instanceMatrix.needsUpdate = true;
  // trail segments, both ends taken to the domain of the first end's cell so the segment stays whole
  let sN = 0;
  for (const { a, b, fa, fb } of trailSegments()) {
    if (sN >= MAX_SEGMENTS) break;
    toLocal(a, a, la);
    lb.copy(b).applyMatrix4(bInv);
    segA.set([la.x, la.y, la.z], sN * 3); segB.set([lb.x, lb.y, lb.z], sN * 3);
    segF[sN * 2] = fa; segF[sN * 2 + 1] = fb;
    sN++;
  }
  segGeo.instanceCount = sN * ballCopies;
  for (const name of ['aA', 'aB', 'aF']) {
    const at = segGeo.attributes[name];
    at.clearUpdateRanges(); at.addUpdateRange(0, sN * at.itemSize); at.needsUpdate = true;
  }
}

// T or the grip button: trails stay instead of fading
function togglePersistent() {
  shots.persistent = !shots.persistent;
  const el = document.getElementById('persist');
  if (el) el.textContent = shots.persistent ? 'Estelas permanentes (T / agarre para apagar)' : '';
}
addEventListener('keydown', (e) => { if (e.code === 'KeyT' && !e.repeat) togglePersistent(); });

// --- loop --------------------------------------------------------------------
const clock = new THREE.Clock();
const head = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);
  if (renderer.xr.isPresenting) handleXR(dt); else handleDesktop(dt);

  // Keep the drawn copies centered on the cube the player is in.
  camera.getWorldPosition(head);
  const c = [head.x, head.y, head.z].map((p) => Math.floor(p / L + 0.5));
  const key = c.join(',');
  if (key !== lastCell) { rebuild(...c); lastCell = key; }

  shots.update(dt, (b, t) => { b.p.addScaledVector(b.v, t); b.current = b.p; }, (b) => b.p.clone());
  drawBalls(c);

  renderer.render(scene, camera);
});
