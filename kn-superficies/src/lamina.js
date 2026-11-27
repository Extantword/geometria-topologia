// La lámina «K_n en su superficie»: se escribe n; a la derecha aparece K_n, a la izquierda la superficie de género γ(K_n)
// (la esfera, el toro o una placa redondeada con γ agujeros) y luego las aristas se van dibujando sobre ella
// (primero las que no pasan por ningún agujero, después las que pasan por cada uno).
// Los encajes vienen precalculados (herramientas/precalcular.mjs → datos/encajes.json, incrustado como window.ENCAJES).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const ENCAJES = window.ENCAJES || {};
const DISPONIBLES = Object.keys(ENCAJES).map(Number).sort((a, b) => a - b);
const COLOR_TINTA = '#1b1b1b';
const COLORES_AGUJERO = ['#2f6fd0', '#e01fbf', '#e2701b', '#3d9a3a', '#c27a12', '#d33f33', '#6a4fc8', '#178a8a'];
const colorArista = asa => (asa < 0 ? COLOR_TINTA : COLORES_AGUJERO[asa % COLORES_AGUJERO.length]);
const genero = n => (n < 3 ? 0 : Math.max(0, Math.ceil((n - 3) * (n - 4) / 12)));
const facil = t => (t < 0 ? 0 : t > 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const sl = document.getElementById('kn-lamina');
const SALTAR = /[?&]fin\b/.test(location.search);     // para revisar: ?fin muestra el estado final de una vez
const FIJO = (/[?&]t=([\d.]+)/.exec(location.search) || [])[1];   // ?t=3.5 congela la animación en ese instante
const lienzo = sl.querySelector('#kn-3d');
const svg = sl.querySelector('#kn-grafo');
const entrada = sl.querySelector('#kn-n');
const formula = sl.querySelector('#kn-formula');
const pieIzq = sl.querySelector('#kn-pie-izq');
const pieDer = sl.querySelector('#kn-pie-der');
{ const m = /[?&]n=(\d+)/.exec(location.search); if (m) entrada.value = m[1]; }
entrada.min = DISPONIBLES[0]; entrada.max = DISPONIBLES[DISPONIBLES.length - 1];

/* ---------- three.js ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
renderer.setClearColor(0xffffff, 0);
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(30, lienzo.clientWidth / lienzo.clientHeight, 0.1, 100);
camara.position.set(0, 0.6, 9);
escena.add(camara);
escena.add(new THREE.HemisphereLight(0xffffff, 0xd9d4c8, 1.6));
const luz = new THREE.DirectionalLight(0xffffff, 1.5);
luz.position.set(-3, 4, 6);
camara.add(luz);
const controles = new OrbitControls(camara, lienzo);
controles.enableDamping = true;
controles.enablePan = false;
controles.minDistance = 3; controles.maxDistance = 20;
controles.autoRotate = true; controles.autoRotateSpeed = 0.7;
controles.addEventListener('start', () => { controles.autoRotate = false; });

const matSuperficie = new THREE.MeshStandardMaterial({ color: 0xefece6, roughness: 0.85, metalness: 0, transparent: true, side: THREE.DoubleSide });
let grupo = null;

function ajustarTamano() {
  const r = lienzo.getBoundingClientRect();
  const escala = r.width / lienzo.clientWidth || 1;
  renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * escala));
  renderer.setSize(lienzo.clientWidth, lienzo.clientHeight, false);
  camara.aspect = lienzo.clientWidth / lienzo.clientHeight;
  camara.updateProjectionMatrix();
}

// curva por un polígono, parametrizada por longitud de arco
class Poligonal extends THREE.Curve {
  constructor(puntos) {
    super();
    this.p = puntos;
    this.acum = [0];
    for (let i = 1; i < puntos.length; i++) this.acum.push(this.acum[i - 1] + puntos[i].distanceTo(puntos[i - 1]));
    this.largo = this.acum[this.acum.length - 1];
  }
  getPoint(t, out = new THREE.Vector3()) {
    const s = t * this.largo, a = this.acum;
    let lo = 0, hi = a.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= s) lo = m; else hi = m; }
    const k = (s - a[lo]) / ((a[hi] - a[lo]) || 1);
    return out.copy(this.p[lo]).lerp(this.p[hi], k);
  }
}

// la placa con agujeros: tapas planas a z = ±w y collares de perfil semicircular (radio w) en el borde y en cada agujero.
// Con un solo agujero y R + w = 1 − w no queda tapa plana: es un toro de revolución.
function geometriasPlaca({ w, huecos }) {
  const out = [];
  const anillo = (cx, cy, radio, signo) => {   // collar: signo −1 en el borde exterior (la placa queda adentro), +1 en un agujero
    const NT = 160, NP = 40, pos = [], idx = [];
    for (let i = 0; i <= NP; i++) {
      const psi = -Math.PI / 2 + Math.PI * i / NP, s = w - w * Math.cos(psi);
      const rr = signo < 0 ? radio - s : radio + s, z = w * Math.sin(psi);
      for (let j = 0; j <= NT; j++) {
        const t = 2 * Math.PI * j / NT;
        pos.push(cx + rr * Math.cos(t), cy + rr * Math.sin(t), z);
      }
    }
    for (let i = 0; i < NP; i++) for (let j = 0; j < NT; j++) {
      const a = i * (NT + 1) + j, b = a + NT + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    out.push(g);
  };
  anillo(0, 0, 1, -1);
  huecos.forEach(h => anillo(h.p[0], h.p[1], h.R, 1));
  const plana = 1 - w - Math.max(...huecos.map(h => Math.hypot(...h.p) + h.R + w));
  if (plana > 1e-3) {
    const forma = new THREE.Shape().absarc(0, 0, 1 - w, 0, 2 * Math.PI, false);
    huecos.forEach(h => forma.holes.push(new THREE.Path().absarc(h.p[0], h.p[1], h.R + w, 0, 2 * Math.PI, true)));
    for (const z of [w, -w]) {
      const g = new THREE.ShapeGeometry(forma, 96);
      g.translate(0, 0, z);
      out.push(g);
    }
  }
  return out;
}

/* ---------- el panel de K_n (SVG) ---------- */
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };

/* ---------- construir todo para un n ---------- */
let estado = null;     // { n, d, t0, aristasSvg, verticesSvg, aristas3d, vertices3d, cuerpo, plan }

function construir(n) {
  const d = ENCAJES[n];
  if (grupo) {
    escena.remove(grupo);
    grupo.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== matSuperficie) o.material.dispose(); });
  }
  grupo = new THREE.Group();
  escena.add(grupo);

  // la superficie: la esfera (género 0) o la placa con agujeros
  const cuerpo = new THREE.Group();
  if (d.superficie && d.superficie.tipo === 'placa') geometriasPlaca(d.superficie).forEach(gm => cuerpo.add(new THREE.Mesh(gm, matSuperficie)));
  else cuerpo.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), matSuperficie));
  grupo.add(cuerpo);
  const esEsfera = !d.superficie;

  // vértices
  const geoV = new THREE.SphereGeometry(0.045, 20, 14);
  const matV = new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.5 });
  const vertices3d = d.vertices.map(p => {
    const m = new THREE.Mesh(geoV, matV);
    m.position.set(...p);
    if (esEsfera) m.position.multiplyScalar(1.006);
    m.scale.setScalar(0.001);
    grupo.add(m);
    return m;
  });

  // aristas: tubos finos por el recorrido (ya viene un poco afuera de la superficie)
  const aristas3d = d.aristas.map(a => {
    const pts = [];
    a.tramos.forEach(tr => tr.forEach(p => {
      const v = new THREE.Vector3(...p);
      if (esEsfera) v.setLength(1.007);
      if (!pts.length || pts[pts.length - 1].distanceTo(v) > 1e-4) pts.push(v);
    }));
    const curva = new Poligonal(pts);
    const seg = Math.max(8, Math.ceil(curva.largo / 0.012)), rad = 6;
    const geo = new THREE.TubeGeometry(curva, seg, 0.0085, rad, false);
    const mat = new THREE.MeshStandardMaterial({ color: colorArista(a.asa), roughness: 0.55 });
    const m = new THREE.Mesh(geo, mat);
    geo.setDrawRange(0, 0);
    m.userData.total = seg * rad * 6;
    m.userData.paso = rad * 6;
    grupo.add(m);
    return m;
  });

  // la placa, inclinada para que se vea la cara de arriba y a través de los agujeros
  grupo.rotation.set(d.superficie ? -1.0 : 0, 0, 0);
  // la esfera: el vértice 0 hacia la cámara, para que se vea el grafo y no la cara de afuera
  if (!d.superficie) grupo.quaternion.setFromUnitVectors(new THREE.Vector3(...d.vertices[0]).normalize(), new THREE.Vector3(0.2, 0.3, 0.93).normalize());
  const rmax = d.superficie ? 1.08 : 1.1;
  const dist = rmax / Math.sin(THREE.MathUtils.degToRad(camara.fov / 2)) * 1.02;
  camara.position.setLength(dist);
  controles.target.set(0, 0, 0);
  controles.autoRotate = true;

  // panel SVG: K_n en un círculo
  svg.innerHTML = '';
  const W = 560, cx = W / 2, cy = W / 2, R = 220;
  const P = d.vertices.map((_, i) => {
    const t = -Math.PI / 2 + 2 * Math.PI * i / n;
    return [cx + R * Math.cos(t), cy + R * Math.sin(t)];
  });
  const capaA = el('g', {}), capaV = el('g', {});
  svg.append(capaA, capaV);
  const aristasSvg = d.aristas.map(a => {
    const [x1, y1] = P[a.u], [x2, y2] = P[a.v];
    const L = Math.hypot(x2 - x1, y2 - y1);
    const l = el('line', { x1, y1, x2, y2, stroke: COLOR_TINTA, 'stroke-width': 2, 'stroke-linecap': 'round',
      'stroke-dasharray': L, 'stroke-dashoffset': L });
    l._L = L;
    capaA.append(l);
    return l;
  });
  const verticesSvg = P.map(([x, y]) => {
    const c = el('circle', { cx: x, cy: y, r: 9, fill: COLOR_TINTA, opacity: 0 });
    capaV.append(c);
    return c;
  });

  // el plan de la animación (en segundos)
  const E = d.aristas.length;
  const plan = { grafo: [0, 1.3], cuerpo: [0.2, 1.0], vertices: [], aristas: [] };
  let t = 1.1;
  t += 0.3;
  for (let i = 0; i < n; i++) plan.vertices.push(t + i * 0.09);
  t += n * 0.09 + 0.35;
  // primero las aristas que no pasan por ningún agujero, luego las de cada agujero
  const orden = d.aristas.map((a, i) => i).sort((i, j) => d.aristas[i].asa - d.aristas[j].asa);
  const dur = 0.55, ritmo = Math.max(0.07, Math.min(0.3, 7 / E));
  let asaPrev = -2;
  orden.forEach(i => {
    if (d.aristas[i].asa !== asaPrev && asaPrev !== -2) t += 0.35;
    asaPrev = d.aristas[i].asa;
    plan.aristas[i] = [t, dur * (d.aristas[i].asa >= 0 ? 1.6 : 1)];
    t += ritmo * (d.aristas[i].asa >= 0 ? 1.5 : 1);
  });
  plan.fin = t + 1;

  estado = { n, d, t0: performance.now() - (SALTAR ? 1e6 : 0), aristasSvg, verticesSvg, aristas3d, vertices3d, cuerpo, plan };
  textos(n);
}

function textos(n) {
  const g = genero(n), d = ENCAJES[n];
  pieIzq.innerHTML = (g === 0 ? 'La esfera' : g === 1 ? 'El toro' : `Una superficie con ${g} agujeros`) + ` <span class="dim">(género ${g})</span>`;
  const porAgujeros = d.aristas.filter(a => a.asa >= 0).length;
  pieDer.innerHTML = `<math><msub><mi>K</mi><mn>${n}</mn></msub></math> · ${d.aristas.length} aristas` +
    (porAgujeros ? ` <span class="dim">· ${porAgujeros} pasan por ${g === 1 ? 'el agujero' : 'los agujeros'}</span>` : '');
  // el techo ⌈ ⌉ con bordes (la fuente no estira U+2308): un recuadro abierto abajo alrededor de cada fracción
  const par = x => `<mo stretchy="false" lspace="0" rspace="0">(</mo>${x}<mo stretchy="false" lspace="0" rspace="0">)</mo>`;
  formula.innerHTML = `
    <math><mi>γ</mi>${par('<msub><mi>K</mi><mi>n</mi></msub>')}<mo>=</mo></math>
    <span class="techo"><math displaystyle="true"><mfrac><mrow>${par('<mi>n</mi><mo>−</mo><mn>3</mn>')}${par('<mi>n</mi><mo>−</mo><mn>4</mn>')}</mrow><mn>12</mn></mfrac></math></span>
    <math><mo>=</mo></math>
    <span class="techo"><math displaystyle="true"><mfrac><mrow><mn>${n - 3}</mn><mo>·</mo><mn>${n - 4}</mn></mrow><mn>12</mn></mfrac></math></span>
    <math><mo>=</mo><mn class="kn-g">${g}</mn></math>`;
}

/* ---------- animación ---------- */
function animar(ahora) {
  if (!estado) return;
  const e = estado, p = e.plan, t = FIJO !== undefined ? +FIJO : (ahora - e.t0) / 1000;
  const fr = (ini, dur) => facil((t - ini) / dur);
  // K_n a la derecha: vértices y aristas aparecen
  e.verticesSvg.forEach((c, i) => c.setAttribute('opacity', fr(p.grafo[0] + i * 0.04, 0.3)));
  const E = e.aristasSvg.length;
  e.aristasSvg.forEach((l, i) => {
    const k = fr(p.grafo[0] + 0.2 + (i / E) * (p.grafo[1] - 0.4), 0.45);
    l.setAttribute('stroke-dashoffset', (1 - k) * l._L);
  });
  // la superficie
  const ke = fr(p.cuerpo[0], p.cuerpo[1]);
  e.cuerpo.scale.setScalar(0.6 + 0.4 * ke);
  matSuperficie.opacity = ke;
  if (matSuperficie.transparent !== ke < 1) { matSuperficie.transparent = ke < 1; matSuperficie.needsUpdate = true; }
  // vértices: aparecen a la vez en los dos lados
  e.vertices3d.forEach((m, i) => {
    const k = fr(p.vertices[i], 0.35);
    m.scale.setScalar(Math.max(0.001, k * (1 + 0.6 * Math.sin(Math.PI * k))));
    const c = e.verticesSvg[i];
    const pulso = t > p.vertices[i] && t < p.vertices[i] + 0.4 ? 1 + 0.6 * Math.sin(Math.PI * (t - p.vertices[i]) / 0.4) : 1;
    c.setAttribute('r', 9 * pulso);
  });
  // aristas: se dibujan en la superficie; a la derecha toman su color (negro: no pasa por ningún agujero; color: por cuál pasa)
  e.aristas3d.forEach((m, i) => {
    const [ini, dur] = p.aristas[i];
    const k = fr(ini, dur);
    m.geometry.setDrawRange(0, Math.round(k * m.userData.total / m.userData.paso) * m.userData.paso);
    const l = e.aristasSvg[i], a = e.d.aristas[i];
    const activa = t >= ini && t < ini + dur;
    l.setAttribute('stroke', t >= ini ? colorArista(a.asa) : COLOR_TINTA);
    l.setAttribute('stroke-width', activa ? 5 : t >= ini ? (a.asa >= 0 ? 3 : 2) : 2);
    l.setAttribute('opacity', t >= ini ? 1 : 0.28 + 0.72 * (1 - fr(p.vertices[0], 0.6)));
  });
}

let corriendo = false;
function cuadro(ahora) {
  if (!corriendo) return;
  animar(ahora);
  controles.update();
  renderer.render(escena, camara);
  requestAnimationFrame(cuadro);
}
function arrancar() {
  if (corriendo) return;
  corriendo = true;
  ajustarTamano();
  requestAnimationFrame(cuadro);
}
function parar() { corriendo = false; }

/* ---------- la entrada ---------- */
let espera = null;
function pedir() {
  const n = parseInt(entrada.value, 10);
  const aviso = sl.querySelector('#kn-aviso');
  if (!ENCAJES[n]) {
    aviso.textContent = isNaN(n) ? '' : `Por ahora hay encajes para n = ${DISPONIBLES[0]}, …, ${DISPONIBLES[DISPONIBLES.length - 1]}`;
    return;
  }
  aviso.textContent = '';
  if (estado && estado.n === n) return;
  construir(n);
}
entrada.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(pedir, 380); });
entrada.addEventListener('keydown', ev => {
  ev.stopPropagation();                     // que Enter, espacio o las flechas no cambien de lámina
  if (ev.key === 'Enter') { clearTimeout(espera); estado = estado && estado.n === +entrada.value ? null : estado; pedir(); }
});
entrada.addEventListener('click', ev => ev.stopPropagation());
// volver a ver la animación: clic en el panel de K_n
svg.addEventListener('click', ev => { ev.stopPropagation(); if (estado) construir(estado.n); });

window.addEventListener('resize', () => { if (corriendo) ajustarTamano(); });
new MutationObserver(() => {
  if (sl.classList.contains('active')) { arrancar(); if (!estado) pedir(); }
  else parar();
}).observe(sl, { attributes: true, attributeFilter: ['class'] });
if (sl.classList.contains('active')) { arrancar(); pedir(); }
