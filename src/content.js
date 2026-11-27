import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Builds everything that lives inside ONE fundamental domain as a single geometry
// with vertex colors, so the whole universe is one InstancedMesh (one draw call).
export function buildDomainGeometry(L) {
  const parts = [];
  const add = (geom, color, matrix) => {
    geom.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    const n = geom.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) colors.set([c.r, c.g, c.b], v * 3);
    geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(geom);
  };
  const m = () => new THREE.Matrix4();
  const h = L / 2;

  // Cube edges: show where the fundamental domain is glued.
  const t = 0.015;
  for (const a of [-h, h]) for (const b of [-h, h]) {
    add(new THREE.BoxGeometry(L, t, t), 0x4a5670, m().makeTranslation(0, a, b));
    add(new THREE.BoxGeometry(t, L, t), 0x4a5670, m().makeTranslation(a, 0, b));
    add(new THREE.BoxGeometry(t, t, L), 0x4a5670, m().makeTranslation(a, b, 0));
  }

  // Right-handed frame (x red, y green, z blue): chiral, so reflections are visible.
  const origin = new THREE.Vector3(-0.55, -0.35, -0.45);
  const arrow = (dir, color) => {
    const len = 0.6;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const shaft = new THREE.CylinderGeometry(0.03, 0.03, len, 10);
    shaft.translate(0, len / 2, 0);
    const tip = new THREE.ConeGeometry(0.08, 0.18, 12);
    tip.translate(0, len + 0.09, 0);
    const place = m().compose(origin, q, new THREE.Vector3(1, 1, 1));
    add(shaft, color, place);
    add(tip, color, place.clone());
  };
  arrow(new THREE.Vector3(1, 0, 0), 0xe5484d);
  arrow(new THREE.Vector3(0, 1, 0), 0x46a758);
  arrow(new THREE.Vector3(0, 0, 1), 0x3e63dd);
  add(new THREE.SphereGeometry(0.06, 12, 8), 0xffffff, m().makeTranslation(origin.x, origin.y, origin.z));

  // Letter "F": another chiral marker, easy to read when it appears mirrored.
  const F = m().makeTranslation(0.6, -0.2, 0.55);
  add(new THREE.BoxGeometry(0.1, 0.8, 0.1), 0xf76b15, F.clone().multiply(m().makeTranslation(0, 0, 0)));
  add(new THREE.BoxGeometry(0.45, 0.1, 0.1), 0xf76b15, F.clone().multiply(m().makeTranslation(0.175, 0.35, 0)));
  add(new THREE.BoxGeometry(0.3, 0.1, 0.1), 0xf76b15, F.clone().multiply(m().makeTranslation(0.1, 0.05, 0)));

  // A sphere off-center, useful to count copies.
  add(new THREE.SphereGeometry(0.22, 20, 14), 0xffd479, m().makeTranslation(0.75, 0.75, -0.6));

  return mergeGeometries(parts);
}

// Walls of the room (the fundamental domain). Only the three faces x = -L/2, y = -L/2, z = -L/2
// are built: the gluing sends each of them onto the opposite face of the neighbouring copy, so
// across all copies every wall of the universe is drawn exactly once.
// Faces glued together share a colour: x walls red, y walls green, z walls blue.
export function buildWallGeometry(L) {
  const h = L / 2;
  const parts = [];
  const face = (color, matrix) => {
    const g = new THREE.PlaneGeometry(L, L);
    g.applyMatrix4(matrix);
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let v = 0; v < g.attributes.position.count; v++) colors.set([c.r, c.g, c.b], v * 3);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  };
  const m = () => new THREE.Matrix4();
  face(0xe5484d, m().makeTranslation(-h, 0, 0).multiply(m().makeRotationY(Math.PI / 2)));
  face(0x46a758, m().makeTranslation(0, -h, 0).multiply(m().makeRotationX(-Math.PI / 2)));
  face(0x3e63dd, m().makeTranslation(0, 0, -h));
  return mergeGeometries(parts);
}

// ---------------------------------------------------------------------------------------------
// "Habitaciones": the three-torus scene of 3-dimensional.space, rebuilt with ordinary triangles.
// In unit coordinates the fundamental domain is [-1, 1]^3 and the solid is the complement of
//   a central ball of radius 1.3 and eight balls of radius 0.5 centred at the cube's corners.
// So the only visible surfaces are pieces of those spheres: the central sphere inside the cube
// (outside the corner balls) and an octant of each corner sphere (outside the central ball).
// Where the central sphere leaves the cube there is a round window into the next room.
// The shader discards the exact excess; here we only drop triangles that are entirely outside,
// which removes about two thirds of them.
export const ROOM = { center: 1.3, corner: 0.5, earth: 0.1, earthPos: [0, 0, -0.25] };

function keepTriangles(geom, keep) {
  const g = geom.index ? geom.toNonIndexed() : geom;
  const pos = g.attributes.position, attrs = Object.keys(g.attributes);
  const out = Object.fromEntries(attrs.map((a) => [a, []]));
  const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let t = 0; t < pos.count; t += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, t + k);
    if (!keep(v)) continue;
    for (const a of attrs) {
      const attr = g.attributes[a];
      for (let k = 0; k < 3; k++) for (let c = 0; c < attr.itemSize; c++) out[a].push(attr.array[(t + k) * attr.itemSize + c]);
    }
  }
  const res = new THREE.BufferGeometry();
  for (const a of attrs) res.setAttribute(a, new THREE.Float32BufferAttribute(out[a], g.attributes[a].itemSize));
  return res;
}

export function buildRoomGeometry(L) {
  const s = L / 2, m = 0.04 * s;
  const inCube = (p) => Math.abs(p.x) <= s + m && Math.abs(p.y) <= s + m && Math.abs(p.z) <= s + m;
  const parts = [];
  const tag = (g, kind) => {
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(kind), 1));
    g.deleteAttribute('uv');
    parts.push(g);
  };
  // central sphere: keep triangles with some vertex inside the cube
  tag(keepTriangles(new THREE.SphereGeometry(ROOM.center * s, 72, 48), (v) => v.some(inCube)), 0);
  // corner spheres: keep the octant inside the cube that is outside the central ball
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Vector3(i & 1 ? s : -s, i & 2 ? s : -s, i & 4 ? s : -s);
    const g = new THREE.SphereGeometry(ROOM.corner * s, 24, 16);
    g.translate(c.x, c.y, c.z);
    tag(keepTriangles(g, (v) => v.some((p) => inCube(p) && p.length() >= ROOM.center * s - m)), 1);
  }
  return mergeGeometries(parts);
}

export function buildEarthGeometry(L) {
  const s = L / 2;
  const g = new THREE.SphereGeometry(ROOM.earth * s, 32, 20);
  g.translate(ROOM.earthPos[0] * s, ROOM.earthPos[1] * s, ROOM.earthPos[2] * s);
  return g;
}
