// Geodésicas en la esfera y proyecciones de la Tierra.
//  · .slide.geo-esfera: una esfera que se gira arrastrando; con clics se eligen pares de puntos y aparece la geodésica
//    (el arco corto del círculo máximo) que los une. Un clic sobre un punto que ya existe lo toma como punto del par
//    nuevo.
//  · .slide.proy[data-proy]: a la izquierda el mapa de una proyección, a la derecha la Tierra. En el paso 1 se dibuja
//    la geodésica de Bogotá a Madrid en los dos; también se pueden elegir pares con clics (en el mapa o en el globo).
// Las láminas crean su contexto WebGL solo mientras se ven (hay un límite de contextos por página).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';

const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const RAD = Math.PI / 180;
const MAGENTA = 0xe01fbf;
// (lat, lon) en radianes ↔ vector unitario (la misma convención que la textura equirectangular de SphereGeometry)
const aVector = (lat, lon) => new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
const aLatLon = v => [Math.asin(Math.max(-1, Math.min(1, v.y))), Math.atan2(-v.z, v.x)];
const BOGOTA = aVector(4.71 * RAD, -74.07 * RAD), MADRID = aVector(40.42 * RAD, -3.70 * RAD);
// la geodésica de a a b: n puntos por interpolación esférica
function geodesica(a, b, n = 160) {
  const ang = a.angleTo(b), pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (ang < 1e-6) { pts.push(a.clone()); continue; }
    pts.push(a.clone().multiplyScalar(Math.sin((1 - t) * ang) / Math.sin(ang)).addScaledVector(b, Math.sin(t * ang) / Math.sin(ang)).normalize());
  }
  return pts;
}

// el contorno de Colombia (lat, lon en grados; Natural Earth, simplificado) y su centro
const COLOMBIA = [[-0.15, -75.37], [0.08, -75.8], [0.42, -76.29], [0.26, -76.58], [0.4, -77.42], [0.83, -77.67], [0.81, -77.86], [1.38, -78.86], [1.69, -78.99], [1.77, -78.62], [2.27, -78.66], [2.63, -78.43], [2.7, -77.93], [3.33, -77.51], [3.85, -77.13], [4.09, -77.5], [4.67, -77.31], [5.58, -77.53], [5.85, -77.32], [6.69, -77.48], [7.22, -77.88], [7.71, -77.75], [7.64, -77.43], [7.94, -77.24], [8.52, -77.47], [8.67, -77.35], [8.64, -76.84], [9.34, -76.09], [9.44, -75.67], [9.77, -75.66], [10.62, -75.48], [11.08, -74.91], [11.1, -74.28], [11.31, -74.2], [11.23, -73.41], [11.73, -72.63], [11.96, -72.24], [12.44, -71.75], [12.38, -71.4], [12.11, -71.14], [11.78, -71.33], [11.61, -71.97], [11.11, -72.23], [10.82, -72.61], [10.45, -72.91], [9.74, -73.03], [9.15, -73.3], [9.09, -72.79], [8.63, -72.66], [8.41, -72.44], [8.0, -72.36], [7.63, -72.48], [7.42, -72.44], [7.34, -72.2], [6.99, -71.96], [7.09, -70.67], [6.96, -70.09], [6.1, -69.39], [6.21, -68.99], [6.15, -68.27], [6.27, -67.7], [6.1, -67.34], [5.56, -67.52], [5.22, -67.74], [4.5, -67.82], [3.84, -67.62], [3.54, -67.34], [3.32, -67.3], [2.82, -67.81], [2.6, -67.45], [2.25, -67.18], [1.25, -66.88], [1.13, -67.07], [1.72, -67.26], [2.04, -67.54], [1.69, -67.87], [1.71, -69.82], [1.09, -69.8], [0.99, -69.22], [0.6, -69.25], [0.71, -69.45], [0.54, -70.02], [-0.19, -70.02], [-0.55, -69.58], [-1.12, -69.42], [-1.56, -69.44], [-4.3, -69.89], [-3.77, -70.39], [-3.74, -70.69], [-2.73, -70.05], [-2.26, -70.81], [-2.34, -71.41], [-2.17, -71.77], [-2.43, -72.33], [-2.31, -73.07], [-1.26, -73.66], [-1.0, -74.12], [-0.53, -74.44], [-0.06, -75.11], [-0.15, -75.37]];
const C_COL = aVector(4.48 * RAD, -72.74 * RAD);
// la silueta llevada (girando la esfera) de su lugar al punto c: conserva la forma en la Tierra
function siluetaEn(c) {
  const q = new THREE.Quaternion().setFromUnitVectors(C_COL, c);
  return COLOMBIA.map(([la, lo]) => aVector(la * RAD, lo * RAD).applyQuaternion(q));
}
// un marco de ángulos rectos centrado en c: un cuadrado con lados al norte y al este (geodésicos), de medio lado h
function marcoEn(c, h = 9 * RAD) {
  let este = new THREE.Vector3(0, 1, 0).cross(c);
  if (este.length() < 1e-6) este = new THREE.Vector3(1, 0, 0);
  este.normalize();
  const norte = c.clone().cross(este).normalize(), k = Math.tan(h);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => c.clone().addScaledVector(este, x * k).addScaledVector(norte, y * k).normalize());
}

/* ---------- las proyecciones: directa (lat, lon) → (x, y) e inversa; null si el punto no entra en el mapa ---------- */
const MERC_LAT = 80 * RAD, MERC_Y = Math.log(Math.tan(Math.PI / 4 + MERC_LAT / 2));
const GN0 = [30 * RAD, -40 * RAD], GN_MAX = 2.1;
const ST_MIN = -25 * RAD, ST_R = 2 * Math.tan((Math.PI / 2 - ST_MIN) / 2);
const PROYECCIONES = {
  mercator: {
    caja: [-Math.PI, Math.PI, -MERC_Y, MERC_Y],
    ida: (la, lo) => (Math.abs(la) > MERC_LAT ? null : [lo, Math.log(Math.tan(Math.PI / 4 + la / 2))]),
    vuelta: (x, y) => [2 * Math.atan(Math.exp(y)) - Math.PI / 2, x],
  },
  lambert: {
    caja: [-Math.PI, Math.PI, -1, 1],
    ida: (la, lo) => [lo, Math.sin(la)],
    vuelta: (x, y) => (Math.abs(y) > 1 ? null : [Math.asin(y), x]),
  },
  gnomonica: {
    caja: [-GN_MAX * 1.45, GN_MAX * 1.45, -GN_MAX, GN_MAX],
    ida: (la, lo) => {
      const [f0, l0] = GN0, cc = Math.sin(f0) * Math.sin(la) + Math.cos(f0) * Math.cos(la) * Math.cos(lo - l0);
      if (cc < 0.2) return null;
      return [Math.cos(la) * Math.sin(lo - l0) / cc, (Math.cos(f0) * Math.sin(la) - Math.sin(f0) * Math.cos(la) * Math.cos(lo - l0)) / cc];
    },
    vuelta: (x, y) => {
      const [f0, l0] = GN0, r = Math.hypot(x, y), c = Math.atan(r);
      if (r < 1e-9) return [f0, l0];
      return [Math.asin(Math.cos(c) * Math.sin(f0) + y * Math.sin(c) * Math.cos(f0) / r), l0 + Math.atan2(x * Math.sin(c), r * Math.cos(f0) * Math.cos(c) - y * Math.sin(f0) * Math.sin(c))];
    },
  },
  estereografica: {
    caja: [-ST_R * 1.45, ST_R * 1.45, -ST_R, ST_R],
    ida: (la, lo) => {
      if (la < ST_MIN) return null;
      const r = 2 * Math.tan((Math.PI / 2 - la) / 2);
      return [r * Math.sin(lo), -r * Math.cos(lo)];
    },
    vuelta: (x, y) => {
      const r = Math.hypot(x, y), la = Math.PI / 2 - 2 * Math.atan(r / 2);
      return la < ST_MIN ? null : [la, Math.atan2(x, -y)];
    },
  },
};

// la imagen de la Tierra en píxeles (para reproyectarla), una sola vez
let pixelesTierra = null;
function cargarTierra(src) {
  if (!pixelesTierra) pixelesTierra = new Promise(listo => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      listo({ w: c.width, h: c.height, datos: g.getImageData(0, 0, c.width, c.height).data });
    };
    img.src = src;
  });
  return pixelesTierra;
}

function lamina(sl) {
  const esProy = sl.classList.contains('proy'), P = esProy ? PROYECCIONES[sl.dataset.proy] : null;
  const marco = sl.querySelector('.gd-globo'), mapa = sl.querySelector('.gd-mapa');
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  const tierraSrc = sl.dataset.tierra ? document.getElementById('img-tierra').src : null;   // la Tierra va una sola vez en la página

  // los puntos y los pares elegidos con clics (vectores unitarios); el par de Bogotá–Madrid aparte (paso 1)
  const puntos = [], pares = [];
  let pendiente = null;
  function elegir(v) {
    // un clic sobre un punto que ya existe lo reutiliza
    const cerca = puntos.find(p => p.angleTo(v) < 0.05);
    const p = cerca || v.clone();
    if (!cerca) puntos.push(p);
    if (!pendiente) pendiente = p;
    else if (pendiente !== p) { const par = [pendiente, p]; par.t0 = performance.now(); pares.push(par); pendiente = null; }
    redibujar();
  }

  // la silueta de Colombia (paso 2) y el marco de ángulos rectos (paso 3) siguen al ratón, en el mapa o en el globo
  const conMarco = esProy && sl.dataset.proy !== 'mercator';
  let siluetaC = null, marcoC = null;
  function seguir(v) {
    if (!esProy || paso < 2) return;
    if (paso >= 3 && conMarco) marcoC = v; else siluetaC = v;
    redibujar();
  }

  /* ----- el mapa (2D) ----- */
  let mapaFondo = null, cx = null;
  const W = mapa ? mapa.width : 0, H = mapa ? mapa.height : 0;
  const aPix = (x, y) => { const [x0, x1, y0, y1] = P.caja; return [(x - x0) / (x1 - x0) * W, (y1 - y) / (y1 - y0) * H]; };
  const dePix = (px, py) => { const [x0, x1, y0, y1] = P.caja; return [x0 + px / W * (x1 - x0), y1 - py / H * (y1 - y0)]; };
  async function prepararMapa() {
    if (!mapa || mapaFondo) return;
    const T = await cargarTierra(tierraSrc);
    cx = mapa.getContext('2d');
    const img = cx.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const [x, y] = dePix(i + 0.5, j + 0.5), ll = P.vuelta(x, y), k = (j * W + i) * 4;
      if (!ll || !isFinite(ll[0])) { img.data[k + 3] = 0; continue; }
      let lo = ((ll[1] / RAD + 540) % 360) - 180;
      const u = Math.min(T.w - 1, Math.floor((lo + 180) / 360 * T.w)), v = Math.min(T.h - 1, Math.floor((90 - ll[0] / RAD) / 180 * T.h));
      const q = (v * T.w + u) * 4;
      img.data[k] = T.datos[q]; img.data[k + 1] = T.datos[q + 1]; img.data[k + 2] = T.datos[q + 2]; img.data[k + 3] = 255;
    }
    mapaFondo = await createImageBitmap(img);
    redibujar();
  }
  function dibujarCurvaMapa(pts, frac, color) {
    const n = Math.max(1, Math.round((pts.length - 1) * frac));
    cx.strokeStyle = color; cx.lineWidth = 4; cx.lineCap = 'round'; cx.beginPath();
    let antes = null;
    for (let i = 0; i <= n; i++) {
      const [la, lo] = aLatLon(pts[i]), q = P.ida(la, lo);
      if (!q) { antes = null; continue; }
      const p = aPix(q[0], q[1]);
      if (antes && Math.hypot(p[0] - antes[0], p[1] - antes[1]) < W * 0.3) cx.lineTo(p[0], p[1]); else cx.moveTo(p[0], p[1]);
      antes = p;
    }
    cx.stroke();
  }
  // un polígono de la esfera en el mapa (relleno si no lo corta el borde del mapa)
  function poligonoMapa(pts, relleno, borde) {
    const q = pts.map(v => { const [la, lo] = aLatLon(v), r = P.ida(la, lo); return r ? aPix(r[0], r[1]) : null; });
    if (q.some(x => !x)) return;
    const salta = q.some((x, i) => { const y = q[(i + 1) % q.length]; return Math.hypot(x[0] - y[0], x[1] - y[1]) > W * 0.3; });
    cx.beginPath(); q.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y))); cx.closePath();
    if (!salta) { cx.fillStyle = relleno; cx.fill(); }
    cx.strokeStyle = borde; cx.lineWidth = 2.5; cx.lineJoin = 'round'; cx.stroke();
  }
  // el marco en el mapa: sus lados (geodésicas entre las esquinas) y el ángulo que se ve en cada esquina
  function marcoMapa(c) {
    const E = marcoEn(c), lados = E.map((a, i) => geodesica(a, E[(i + 1) % 4], 24));
    const todo = [].concat(...lados);
    poligonoMapa(todo, 'rgba(61, 154, 58, 0.18)', '#2c7a2a');
    E.forEach((a, i) => {
      const q0 = P.ida(...aLatLon(a)); if (!q0) return;
      const sig = lados[i][1], ant = lados[(i + 3) % 4][23];
      const q1 = P.ida(...aLatLon(sig)), q2 = P.ida(...aLatLon(ant)); if (!q1 || !q2) return;
      const p0 = aPix(...q0), p1 = aPix(...q1), p2 = aPix(...q2);
      const a1 = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), a2 = Math.atan2(p2[1] - p0[1], p2[0] - p0[0]);
      let d = Math.abs(a1 - a2) * 180 / Math.PI; if (d > 180) d = 360 - d;
      const cen = aPix(...P.ida(...aLatLon(c)) || q0), fx = p0[0] + (p0[0] - cen[0]) * 0.25, fy = p0[1] + (p0[1] - cen[1]) * 0.25;
      cx.font = 'bold 18px Georgia, serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.lineWidth = 4; cx.strokeStyle = '#fff'; cx.strokeText(d.toFixed(0) + '°', fx, fy); cx.fillStyle = '#2c7a2a'; cx.fillText(d.toFixed(0) + '°', fx, fy);
    });
  }
  function puntoMapa(v, color) {
    const [la, lo] = aLatLon(v), q = P.ida(la, lo);
    if (!q) return;
    const [x, y] = aPix(q[0], q[1]);
    cx.fillStyle = color; cx.strokeStyle = '#fff'; cx.lineWidth = 2;
    cx.beginPath(); cx.arc(x, y, 7, 0, 2 * Math.PI); cx.fill(); cx.stroke();
  }

  /* ----- el globo (3D), creado solo mientras la lámina se ve ----- */
  let tres = null;
  function crearGlobo() {
    const lienzo = document.createElement('canvas');
    lienzo.className = 'gd-lienzo';
    marco.append(lienzo);
    const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
    renderer.setClearColor(0xffffff, 0);
    const escena = new THREE.Scene(), camara = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    escena.add(camara, new THREE.HemisphereLight(0xffffff, 0xd0d6e0, 1.5));
    const luz = new THREE.DirectionalLight(0xffffff, 1.2); luz.position.set(-2, 3, 4); camara.add(luz);
    const mat = new THREE.MeshStandardMaterial({ color: tierraSrc ? 0xffffff : 0xe9eef7, roughness: 0.8 });
    if (tierraSrc) { const t = new THREE.TextureLoader().load(tierraSrc); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; mat.map = t; }
    const esfera = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), mat);
    escena.add(esfera);
    // las líneas de grosor fijo en pantalla; res: el tamaño del lienzo en píxeles, para todas
    const res = new THREE.Vector2(1, 1), materiales = [];
    const linea = (pts, color, ancho, r = 1.004, fija = true) => {
      const g = new LineGeometry(); g.setPositions(pts.flatMap(p => [p.x * r, p.y * r, p.z * r]));
      const m = new LineMaterial({ color, linewidth: ancho }); m.resolution = res;
      if (fija) materiales.push(m);
      const l = new Line2(g, m); l.computeLineDistances(); return l;
    };
    if (!tierraSrc) {                              // la rejilla de la esfera sin Tierra
      for (let lat = -60; lat <= 60; lat += 30) escena.add(linea(Array.from({ length: 121 }, (_, i) => aVector(lat * RAD, i * 3 * RAD)), 0xb8c2d2, 1.2, 1.001));
      for (let lon = 0; lon < 180; lon += 30) escena.add(linea(Array.from({ length: 121 }, (_, i) => aVector((i * 3 - 180) * RAD, lon * RAD).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0)), 0xb8c2d2, 1.2, 1.001));
    }
    const capa = new THREE.Group(); escena.add(capa);
    const objetivo = esProy ? aVector(-8 * RAD, -40 * RAD) : aVector(25 * RAD, -30 * RAD);   // un poco al sur del plano de la geodésica, para verla curva
    camara.position.copy(objetivo).multiplyScalar(esProy ? 3.95 : 4.2);   // en las proyecciones, el globo llena su espacio
    const controles = new OrbitControls(camara, lienzo);
    controles.enablePan = false; controles.enableDamping = true; controles.minDistance = 2.2; controles.maxDistance = 8;
    // clic sin arrastrar: elige un punto
    const rayo = new THREE.Raycaster(), ndc = new THREE.Vector2();
    let abajo = null;
    lienzo.addEventListener('pointerdown', ev => { abajo = [ev.clientX, ev.clientY]; });
    lienzo.addEventListener('pointerup', ev => {
      if (abajo && Math.hypot(ev.clientX - abajo[0], ev.clientY - abajo[1]) < 5) {
        const r = lienzo.getBoundingClientRect();
        ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
        rayo.setFromCamera(ndc, camara);
        const hit = rayo.intersectObject(esfera)[0];
        if (hit) elegir(hit.point.clone().normalize());
      }
      abajo = null;
    });
    lienzo.addEventListener('click', ev => ev.stopPropagation());
    lienzo.addEventListener('pointermove', ev => {
      if (ev.buttons) return;                     // arrastrando: gira el globo
      const r = lienzo.getBoundingClientRect();
      ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      rayo.setFromCamera(ndc, camara);
      const hit = rayo.intersectObject(esfera)[0];
      if (hit) seguir(hit.point.clone().normalize());
    });
    function ajustar() {
      const w = marco.clientWidth, h = marco.clientHeight, rc = marco.getBoundingClientRect();
      renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * (rc.width / w || 1)));
      renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix();
      renderer.getDrawingBufferSize(res);
    }
    ajustar();
    return { renderer, escena, camara, controles, capa, linea, materiales, ajustar, lienzo,
      destruir() { controles.dispose(); renderer.dispose(); renderer.forceContextLoss(); lienzo.remove(); } };
  }
  function capaGlobo(frac) {
    if (!tres) return;
    const { capa, linea } = tres;
    capa.children.forEach(o => { o.geometry.dispose(); o.material.dispose(); });
    capa.clear();
    const punto = (v, color) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), new THREE.MeshBasicMaterial({ color })); m.position.copy(v).multiplyScalar(1.004); capa.add(m); };
    const conLinea = (pts, color) => capa.add(linea(pts, color, 4, 1.004, false));
    if (esProy && frac > 0) {
      const pts = geodesica(BOGOTA, MADRID), n = Math.max(1, Math.round((pts.length - 1) * frac));
      conLinea(pts.slice(0, n + 1), MAGENTA); punto(BOGOTA, MAGENTA); if (frac >= 1) punto(MADRID, MAGENTA);
    }
    for (const par of pares) { const pts = geodesica(par[0], par[1]), n = Math.max(1, Math.round((pts.length - 1) * avance(par))); conLinea(pts.slice(0, n + 1), 0x2f6fd0); }
    for (const p of puntos) punto(p, p === pendiente ? 0xe2701b : 0x2f6fd0);
    if (siluetaC) { const s = siluetaEn(siluetaC); capa.add(linea(s.concat([s[0]]), 0xb0179a, 3, 1.006, false)); }
    if (marcoC) { const E = marcoEn(marcoC); capa.add(linea([].concat(...E.map((a, i) => geodesica(a, E[(i + 1) % 4], 24))), 0x2c7a2a, 3, 1.006, false)); }
  }

  let frac = 0;
  // cuánto va dibujada la geodésica de un par (0,9 s desde que se eligió)
  const avance = par => suave(lim((performance.now() - par.t0) / 900));
  const animando = () => pares.some(par => avance(par) < 1);
  // los triángulos: tres puntos unidos dos a dos por geodésicas; sus ángulos (entre las tangentes) y la suma
  function triangulos() {
    const une = (a, b) => pares.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    const out = [];
    for (let i = 0; i < puntos.length; i++) for (let j = i + 1; j < puntos.length; j++) for (let k = j + 1; k < puntos.length; k++) {
      const [A, B, C] = [puntos[i], puntos[j], puntos[k]];
      if (une(A, B) && une(B, C) && une(C, A)) out.push([A, B, C]);
    }
    return out;
  }
  const angulo = (A, B, C) => {                    // el ángulo en A entre las geodésicas hacia B y hacia C
    const tB = B.clone().addScaledVector(A, -A.dot(B)).normalize(), tC = C.clone().addScaledVector(A, -A.dot(C)).normalize();
    return Math.acos(Math.max(-1, Math.min(1, tB.dot(tC)))) / RAD;
  };
  const cajaTri = sl.querySelector('.gd-tri');
  let etiquetasAng = [];
  function ponerTriangulos() {
    const tris = triangulos().filter(tr => !pares.some(par => avance(par) < 1 && tr.includes(par[0]) && tr.includes(par[1])));
    if (cajaTri) cajaTri.innerHTML = tris.map(([A, B, C]) => {
      const a = angulo(A, B, C), b = angulo(B, C, A), c = angulo(C, A, B);
      return `<p>${a.toFixed(0)}° + ${b.toFixed(0)}° + ${c.toFixed(0)}° = <b>${(a + b + c).toFixed(0)}°</b> <span class="dim">(más de 180°)</span></p>`;
    }).join('');
    // en el globo, el valor de cada ángulo cerca de su vértice, hacia adentro del triángulo
    etiquetasAng.forEach(e => e.remove()); etiquetasAng = [];
    if (!tres) return;
    for (const [A, B, C] of tris) for (const [X, Y, Z] of [[A, B, C], [B, C, A], [C, A, B]]) {
      const e = document.createElement('span'); e.className = 'gd-ang'; e.textContent = angulo(X, Y, Z).toFixed(0) + '°';
      e.userData = X.clone().multiplyScalar(0.82).add(X.clone().add(Y).add(Z).normalize().multiplyScalar(0.18)).normalize();
      marco.append(e); etiquetasAng.push(e);
    }
  }
  function moverEtiquetas() {
    if (!tres) return;
    const w = marco.clientWidth, h = marco.clientHeight, ojo = tres.camara.position.clone().normalize();
    for (const e of etiquetasAng) {
      const v = e.userData.clone().project(tres.camara);
      e.style.left = ((v.x + 1) / 2 * w) + 'px'; e.style.top = ((1 - v.y) / 2 * h) + 'px';
      e.style.display = e.userData.dot(ojo) > 0.1 ? '' : 'none';
    }
  }
  function redibujar() {
    if (cx && mapaFondo) {
      cx.clearRect(0, 0, W, H); cx.drawImage(mapaFondo, 0, 0);
      if (frac > 0) { dibujarCurvaMapa(geodesica(BOGOTA, MADRID), frac, '#e01fbf'); puntoMapa(BOGOTA, '#e01fbf'); if (frac >= 1) puntoMapa(MADRID, '#e01fbf'); }
      for (const par of pares) dibujarCurvaMapa(geodesica(par[0], par[1]), avance(par), '#2f6fd0');
      for (const p of puntos) puntoMapa(p, p === pendiente ? '#e2701b' : '#2f6fd0');
      if (siluetaC) poligonoMapa(siluetaEn(siluetaC), 'rgba(224, 31, 191, 0.35)', '#b0179a');
      if (marcoC) marcoMapa(marcoC);
    }
    capaGlobo(frac);
    ponerTriangulos();
  }
  if (mapa) {
    mapa.addEventListener('pointermove', ev => {
      const r = mapa.getBoundingClientRect(), [x, y] = dePix((ev.clientX - r.left) / r.width * W, (ev.clientY - r.top) / r.height * H);
      const ll = P.vuelta(x, y);
      if (ll && P.ida(ll[0], ll[1])) seguir(aVector(ll[0], ll[1]));
    });
    mapa.addEventListener('click', ev => {
      ev.stopPropagation();
      const r = mapa.getBoundingClientRect(), [x, y] = dePix((ev.clientX - r.left) / r.width * W, (ev.clientY - r.top) / r.height * H);
      const ll = P.vuelta(x, y);
      if (ll && P.ida(ll[0], ll[1])) elegir(aVector(ll[0], ll[1]));
    });
  }
  // para revisar: ?puntos=lat,lon|lat,lon|… elige esos puntos en orden (como clics), ya dibujados
  {
    const m = /[?&]puntos=([-\d.,|]+)/.exec(location.search);
    if (m) for (const q of m[1].split('|')) { const [la, lo] = q.split(',').map(Number); elegir(aVector(la * RAD, lo * RAD)); }
    pares.forEach(par => { par.t0 = -1e9; });
  }
  const borrar = sl.querySelector('.gd-borrar');
  if (borrar) borrar.addEventListener('click', ev => { ev.stopPropagation(); puntos.length = 0; pares.length = 0; pendiente = null; redibujar(); });

  // los pasos (paso 1: la geodésica de Bogotá a Madrid se dibuja poco a poco)
  let paso = -1, desde = 0, corriendo = false;
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  function revisar() {
    let b = 0;
    pasos.forEach(e => { if (e.classList.contains('on')) b = Math.max(b, +e.dataset.b); });
    if (b === paso) return;
    const anima = b === paso + 1 && sl.classList.contains('active');
    paso = b; desde = anima ? performance.now() : -1e9;
    if (esProy) {
      if (paso >= 2 && !siluetaC) siluetaC = C_COL.clone();
      if (paso < 2) siluetaC = null;
      if (paso >= 3 && conMarco && !marcoC) marcoC = aVector(40 * RAD, -30 * RAD);
      if (paso < 3) marcoC = null;
      redibujar();
    }
  }
  const cuadro = () => {
    if (!corriendo) return;
    revisar();
    const s = congelado ? +congelado[1] : (performance.now() - desde) / 1000;
    const f = 0;                                   // (ya no va la geodésica de Bogotá a Madrid)
    if (f !== frac || animando() || (pares.length && pares.some(par => !par.listo && avance(par) >= 1 && (par.listo = true)))) { frac = f; redibujar(); }
    moverEtiquetas();
    if (tres) { tres.controles.update(); tres.renderer.render(tres.escena, tres.camara); }
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) {
      if (!corriendo) { corriendo = true; if (!tres) { tres = crearGlobo(); redibujar(); } prepararMapa(); requestAnimationFrame(cuadro); }
    } else if (corriendo) { corriendo = false; if (tres) { tres.destruir(); tres = null; } }
  };
  window.addEventListener('resize', () => { if (tres) tres.ajustar(); });
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.geo-esfera, .slide.proy'), lamina);
