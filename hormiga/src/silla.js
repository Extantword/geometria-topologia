// Curvatura negativa: un pedazo de paraboloide hiperbólico con un triángulo; en un punto, sus dos curvaturas
// principales (k₁ > 0, k₂ < 0) y K = k₁·k₂ < 0. Luego se extiende con curvatura constante K = −1 (la superficie de
// Kuen, cuyo paraboloide osculador en el punto elegido es justo ese) y empieza a cortarse a sí misma: en ℝ³ no cabe
// entera (teorema de Hilbert).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const suave = t => t * t * (3 - 2 * t);
const lerp = (x, y, t) => x + (y - x) * t;
const lim = t => Math.min(1, Math.max(0, t));
const fase = (t, a, b) => suave(lim((t - a) / (b - a)));

/* ---------- la superficie de Kuen (K = −1) ---------- */
function kuen(s, t, p = new THREE.Vector3()) {
  const d = 1 + s * s * Math.sin(t) ** 2;
  return p.set(2 * (Math.cos(s) + s * Math.sin(s)) * Math.sin(t) / d,
    Math.log(Math.tan(t / 2)) + 2 * Math.cos(t) / d,
    2 * (Math.sin(s) - s * Math.cos(s)) * Math.sin(t) / d);
}
const S0 = 2.45, T0 = 1.4;                                   // el punto elegido: ahí k₁ = −k₂ = 1
const DOM = { s: [-4.5, 4.5], t: [0.12, Math.PI - 0.12] };    // hasta dónde se extiende

// el marco en el punto: las direcciones principales (por ajuste del paraboloide osculador) y la normal
const MARCO = (() => {
  const h = 1e-4, K0 = kuen(S0, T0);
  const es = kuen(S0 + h, T0).sub(kuen(S0 - h, T0)).multiplyScalar(1 / (2 * h));
  const et = kuen(S0, T0 + h).sub(kuen(S0, T0 - h)).multiplyScalar(1 / (2 * h));
  const n = new THREE.Vector3().crossVectors(es, et).normalize();
  const u1 = es.clone().normalize(), u2 = new THREE.Vector3().crossVectors(n, u1);
  // ζ = (A ξ² + 2B ξη + C η²)/2 por mínimos cuadrados con puntos cercanos
  let m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
  const e = 0.02;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    const q = kuen(S0 + i * e / es.length(), T0 + j * e / et.length()).sub(K0);
    const x = q.dot(u1), y = q.dot(u2), z = q.dot(n), f = [x * x / 2, x * y, y * y / 2];
    for (let a = 0; a < 3; a++) { v[a] += f[a] * z; for (let b = 0; b < 3; b++) m[a][b] += f[a] * f[b]; }
  }
  const det3 = M => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  const D = det3(m), sol = [0, 1, 2].map(k => det3(m.map((fila, a) => fila.map((x, b) => (b === k ? v[a] : x)))) / D);
  const [A, B, C] = sol;
  // valores y vectores propios de [[A, B], [B, C]]
  const tr = (A + C) / 2, raiz = Math.hypot((A - C) / 2, B);
  const k1 = tr + raiz, k2 = tr - raiz;
  const ang = 0.5 * Math.atan2(2 * B, A - C);
  const d1 = u1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(u2, Math.sin(ang));
  const d2 = new THREE.Vector3().crossVectors(n, d1);
  return { K0, d1, d2, n, k1, k2, ls: es.length(), lt: et.length() };
})();
// del espacio a la escena: d1 (k₁ > 0) → z, d2 (k₂ < 0) → x, n → y; el punto, en el origen
const aEscena = (q, out = new THREE.Vector3()) => {
  const w = q.clone().sub(MARCO.K0);
  return out.set(w.dot(MARCO.d2), w.dot(MARCO.n), w.dot(MARCO.d1));
};

/* ---------- texturas ---------- */
function texturaSilla(L) {
  // el cuadrado [-L, L]² de (x, z) con una cuadrícula suave
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#a9cdf2'; g.fillRect(0, 0, 1024, 1024);
  g.strokeStyle = 'rgba(40, 80, 140, 0.25)'; g.lineWidth = 3;
  for (let i = 1; i < 10; i++) { g.beginPath(); g.moveTo(i * 102.4, 0); g.lineTo(i * 102.4, 1024); g.moveTo(0, i * 102.4); g.lineTo(1024, i * 102.4); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function texturaRejilla() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#a9cdf2'; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(40, 80, 140, 0.45)'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
// el triángulo en (x, z): lados que se curvan hacia el centro (como un triángulo geodésico en la silla)
const L = 0.9;
const VERT = [[-0.5, -0.45], [0.55, -0.3], [-0.05, 0.55]];
const TRIANGULO = [];
for (let k = 0; k < 3; k++) {
  const A = VERT[k], B = VERT[(k + 1) % 3];
  const cx = (VERT[0][0] + VERT[1][0] + VERT[2][0]) / 3, cz = (VERT[0][1] + VERT[1][1] + VERT[2][1]) / 3;
  for (let i = 0; i < 24; i++) {
    const u = i / 24, mx = lerp(A[0], B[0], u), mz = lerp(A[1], B[1], u);
    const b = 0.32 * 4 * u * (1 - u);
    TRIANGULO.push([lerp(mx, cx, b), lerp(mz, cz, b)]);
  }
}

/* ---------- la lámina ---------- */
function lamina(sl) {
  const lienzo = sl.querySelector('.sl-3d'), nota = sl.querySelector('.hm-nota');
  const etL = sl.querySelector('.sl-l'), etP = sl.querySelector('.sl-p');
  const et1 = sl.querySelector('.sl-k1'), et2 = sl.querySelector('.sl-k2'), formula = sl.querySelector('.sl-formula');
  formula.style.transition = 'opacity .5s';
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));

  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setClearColor(0xffffff, 0);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 200);
  escena.add(camara);
  escena.add(new THREE.HemisphereLight(0xffffff, 0xc9d4e0, 1.5));
  const luz = new THREE.DirectionalLight(0xffffff, 1.3); luz.position.set(-2, 3, 4); camara.add(luz);

  // translúcidas: primero las caras de atrás, luego las de adelante
  const cristal = (map, lado, orden) => {
    const m = new THREE.MeshStandardMaterial({ map, side: lado, transparent: true, opacity: 0.8, roughness: 0.5, depthWrite: false });
    return [m, orden];
  };
  const dosCaras = (geo, map) => {
    const g = new THREE.Group();
    for (const [lado, orden] of [[THREE.BackSide, 0], [THREE.FrontSide, 1]]) {
      const [m] = cristal(map, lado); const mesh = new THREE.Mesh(geo, m); mesh.renderOrder = orden; g.add(mesh);
    }
    g.userData.mats = g.children.map(x => x.material);
    return g;
  };

  // el paraboloide osculador: y = (k₁ z² + k₂ x²)/2 sobre [-L, L]²
  const geoSilla = new THREE.PlaneGeometry(2 * L, 2 * L, 80, 80);
  geoSilla.rotateX(-Math.PI / 2);                    // al plano xz (u → x, v → −z)
  {
    const pos = geoSilla.attributes.position, uv = geoSilla.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      pos.setY(i, (MARCO.k1 * z * z + MARCO.k2 * x * x) / 2);
      uv.setXY(i, x / L / 2 + 0.5, z / L / 2 + 0.5);
    }
    geoSilla.computeVertexNormals();
  }
  const silla = dosCaras(geoSilla, texturaSilla(L));
  escena.add(silla);

  // las dos secciones normales y el punto
  const tubo = (f, color) => {
    const curva = new THREE.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => f(lerp(-L * 1.05, L * 1.05, i / 40))));
    return new THREE.Mesh(new THREE.TubeGeometry(curva, 80, 0.016, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
  };
  const sec1 = tubo(z => new THREE.Vector3(0, MARCO.k1 * z * z / 2 + 0.008, z), 0xe2701b);   // k₁ > 0
  const sec2 = tubo(x => new THREE.Vector3(x, MARCO.k2 * x * x / 2 + 0.008, 0), 0xb0179a);   // k₂ < 0
  const punto = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 14), new THREE.MeshStandardMaterial({ color: 0x1b1b1b }));
  escena.add(sec1, sec2, punto);
  // el primer paso: desde arriba, una recta ℓ y varias curvas por P que no la cortan (infinitas paralelas); al alejarse
  // la cámara, resultan estar sobre la silla. En el plano (x, z): ℓ es x = −0,55 L; las curvas, cuadráticas por P que
  // se abren alejándose de ℓ. Se levantan a la superficie y = (k₁ z² + k₂ x²)/2.
  const alto = (x, z) => (MARCO.k1 * z * z + MARCO.k2 * x * x) / 2 + 0.012;
  const sobreSilla = pts2 => pts2.map(([x, z]) => new THREE.Vector3(x, alto(x, z), z));
  const PP = [0.42 * L, 0];
  const cuadratica = (A, B, n = 60) => { const C = [2 * PP[0] - (A[0] + B[0]) / 2, 2 * PP[1] - (A[1] + B[1]) / 2];
    return Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [(1 - u) ** 2 * A[0] + 2 * u * (1 - u) * C[0] + u * u * B[0], (1 - u) ** 2 * A[1] + 2 * u * (1 - u) * C[1] + u * u * B[1]]; }); };
  const rectas = new THREE.Group(); escena.add(rectas);
  const tuboCurva = (pts2, color, grosor) => {
    const c = new THREE.CatmullRomCurve3(sobreSilla(pts2));
    rectas.add(new THREE.Mesh(new THREE.TubeGeometry(c, 120, grosor, 8), new THREE.MeshBasicMaterial({ color, transparent: true })));
  };
  tuboCurva(Array.from({ length: 41 }, (_, i) => [-0.55 * L, lerp(-L, L, i / 40)]), 0x1b1b1b, 0.012);
  for (const [A, B] of [[[L, -L], [L, L]], [[0.8 * L, -L], [L, 0.75 * L]], [[L, -0.75 * L], [0.8 * L, L]]]) tuboCurva(cuadratica(A, B), 0x2f6fd0, 0.01);
  const puntoP = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14), new THREE.MeshBasicMaterial({ color: 0x1b1b1b, transparent: true }));
  puntoP.position.copy(sobreSilla([PP])[0]); rectas.add(puntoP);
  const fin1 = new THREE.Vector3(0, MARCO.k1 * L * L / 2, L * 1.05), fin2 = new THREE.Vector3(L * 1.05, MARCO.k2 * L * L / 2, 0);

  // la superficie de Kuen: un dominio que crece desde el punto hasta DOM
  const NS = 220, NT = 160;
  const geoK = new THREE.PlaneGeometry(1, 1, NS, NT);
  const kuenMalla = dosCaras(geoK, texturaRejilla());
  escena.add(kuenMalla);
  const ds = L / MARCO.ls, dt = L / MARCO.lt, p = new THREE.Vector3(), q = new THREE.Vector3();
  let crecido = -1;
  function crecer(g) {
    if (g === crecido) return;
    crecido = g;
    const s0 = lerp(Math.max(S0 - ds, DOM.s[0]), DOM.s[0], g), s1 = lerp(Math.min(S0 + ds, DOM.s[1]), DOM.s[1], g);
    const t0 = lerp(Math.max(T0 - dt, DOM.t[0]), DOM.t[0], g), t1 = lerp(Math.min(T0 + dt, DOM.t[1]), DOM.t[1], g);
    const pos = geoK.attributes.position, uv = geoK.attributes.uv;
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NS; j++) {
      const s = lerp(s0, s1, j / NS), t = lerp(t0, t1, i / NT), k = i * (NS + 1) + j;
      aEscena(kuen(s, t, q), p);
      pos.setXYZ(k, p.x, p.y, p.z);
      uv.setXY(k, (s - S0) / 0.35, (t - T0) / 0.12);   // la rejilla va pegada a la superficie
    }
    pos.needsUpdate = true; uv.needsUpdate = true;
    geoK.computeVertexNormals(); geoK.computeBoundingSphere();
  }

  const controles = new OrbitControls(camara, lienzo);
  controles.enableDamping = true; controles.enablePan = false;
  controles.autoRotate = true; controles.autoRotateSpeed = 0.5;
  camara.position.set(1.4, 1.5, 2.2);
  const DIR_LADO = new THREE.Vector3(1.4, 1.5, 2.2).normalize();
  lienzo.addEventListener('click', ev => ev.stopPropagation());

  /* ----- geodésicas en la silla (paso 2): pares de puntos con clics; si tres puntos quedan unidos dos a dos, sus
     ángulos y la suma (menos de 180°). La geodésica se calcula acortando una cuerda: cada punto interior va al
     punto medio de sus vecinos (en 3D) y se devuelve a la superficie; converge a la curva más corta. ----- */
  const altoS = (x, z) => (MARCO.k1 * z * z + MARCO.k2 * x * x) / 2;
  const enSilla = (x, z) => new THREE.Vector3(x, altoS(x, z), z);
  // la energía discreta Σ|P(i+1) − P(i)|² se minimiza en (x, z) por Gauss–Seidel: cada punto se corre con
  // (JᵀJ)⁻¹Jᵀ(P(i−1) + P(i+1) − 2P(i))/2, J = ∂P/∂(x, z) (el paso de Gauss–Newton, ya en el plano tangente)
  function geodesicaSilla(a, b, n = 40) {
    const X = Array.from({ length: n + 1 }, (_, i) => a.x + (b.x - a.x) * i / n), Z = Array.from({ length: n + 1 }, (_, i) => a.z + (b.z - a.z) * i / n);
    for (let it = 0; it < 4000; it++) {
      let cambio = 0;
      for (let i = 1; i < n; i++) {
        const x = X[i], z = Z[i], y = altoS(x, z);
        const r = [X[i - 1] + X[i + 1] - 2 * x, altoS(X[i - 1], Z[i - 1]) + altoS(X[i + 1], Z[i + 1]) - 2 * y, Z[i - 1] + Z[i + 1] - 2 * z];
        const jx = [1, MARCO.k2 * x, 0], jz = [0, MARCO.k1 * z, 1];
        const a11 = 1 + jx[1] * jx[1], a12 = jx[1] * jz[1], a22 = 1 + jz[1] * jz[1];
        const g1 = r[0] + jx[1] * r[1], g2 = jz[1] * r[1] + r[2], det = a11 * a22 - a12 * a12;
        const dx = 0.5 * (a22 * g1 - a12 * g2) / det, dz = 0.5 * (a11 * g2 - a12 * g1) / det;
        X[i] += dx; Z[i] += dz; cambio = Math.max(cambio, Math.abs(dx) + Math.abs(dz));
      }
      if (cambio < 1e-9) break;
    }
    return X.map((x, i) => enSilla(x, Z[i]));
  }
  const capaGeo = new THREE.Group(); escena.add(capaGeo);
  const puntosG = [], paresG = [];
  let pendienteG = null;
  const matPunto = c => new THREE.MeshBasicMaterial({ color: c });
  const resultado = sl.querySelector('.sl-res');
  const angulo3 = (A, B, C) => {                    // el ángulo en A entre las geodésicas hacia B y hacia C
    const n = new THREE.Vector3(-MARCO.k2 * A.x, 1, -MARCO.k1 * A.z).normalize();
    const dir = Q => { const g = geodesicaSilla(A, Q); return g[1].clone().sub(g[0]).projectOnPlane(n).normalize(); };
    return Math.acos(Math.max(-1, Math.min(1, dir(B).dot(dir(C))))) * 180 / Math.PI;
  };
  let etiquetasG = [];
  function redibujarG() {
    capaGeo.children.forEach(o => { o.geometry.dispose(); }); capaGeo.clear();
    etiquetasG.forEach(e => e.remove()); etiquetasG = [];
    const ahora = performance.now();
    for (const par of paresG) {
      const u = suave(lim((ahora - par.t0) / 900)), n = Math.max(1, Math.round((par.pts.length - 1) * u));
      const c = new THREE.CatmullRomCurve3(par.pts.slice(0, n + 1).map(v => v.clone().add(new THREE.Vector3(0, 0.008, 0))));
      capaGeo.add(new THREE.Mesh(new THREE.TubeGeometry(c, 4 * n, 0.011, 8), matPunto(0x2f6fd0)));
    }
    for (const q of puntosG) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), matPunto(q === pendienteG ? 0xe2701b : 0x1d3b63)); m.position.copy(q); capaGeo.add(m); }
    // los triángulos ya dibujados
    const une = (a, b) => paresG.some(par => ((par.a === a && par.b === b) || (par.a === b && par.b === a)) && ahora - par.t0 > 900);
    const textos = [];
    for (let i = 0; i < puntosG.length; i++) for (let j = i + 1; j < puntosG.length; j++) for (let k = j + 1; k < puntosG.length; k++) {
      const [A, B, C] = [puntosG[i], puntosG[j], puntosG[k]];
      if (!(une(A, B) && une(B, C) && une(C, A))) continue;
      const angs = [[A, B, C], [B, C, A], [C, A, B]].map(([X, Y, Z]) => [X, Y, Z, angulo3(X, Y, Z)]);
      const suma = angs.reduce((s, x) => s + x[3], 0);
      textos.push(`${angs.map(x => x[3].toFixed(0) + '°').join(' + ')} = <b>${suma.toFixed(0)}°</b> <span class="dim">(menos de 180°)</span>`);
      for (const [X, Y, Z, a] of angs) {
        const e = document.createElement('span'); e.className = 'sl-ang'; e.textContent = a.toFixed(0) + '°';
        e.punto = X.clone().multiplyScalar(0.8).add(Y.clone().add(Z).multiplyScalar(0.1)); sl.append(e); etiquetasG.push(e);
      }
    }
    if (resultado) resultado.innerHTML = textos.map(x => `<p>${x}</p>`).join('');
  }
  function moverEtiquetasG() {
    for (const e of etiquetasG) {
      const v = e.punto.clone().project(camara);
      e.style.left = ((v.x + 1) / 2 * 1600) + 'px'; e.style.top = ((1 - v.y) / 2 * 900) + 'px';
    }
  }
  function elegirG(v) {
    const cerca = puntosG.find(q => q.distanceTo(v) < 0.06);
    const q = cerca || v;
    if (!cerca) puntosG.push(q);
    if (!pendienteG) pendienteG = q;
    else if (pendienteG !== q) { paresG.push({ a: pendienteG, b: q, pts: geodesicaSilla(pendienteG, q), t0: performance.now() }); pendienteG = null; }
    redibujarG();
  }
  const rayo = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let abajo = null;
  lienzo.addEventListener('pointerdown', ev => { abajo = [ev.clientX, ev.clientY]; });
  lienzo.addEventListener('pointerup', ev => {
    if (paso === 2 && abajo && Math.hypot(ev.clientX - abajo[0], ev.clientY - abajo[1]) < 5) {
      const r = lienzo.getBoundingClientRect();
      ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      rayo.setFromCamera(ndc, camara);
      const hit = rayo.intersectObjects(silla.children)[0];
      if (hit) elegirG(enSilla(hit.point.x, hit.point.z));
    }
    abajo = null;
  });
  const borrarG = sl.querySelector('.sl-borrar');
  if (borrarG) borrarG.addEventListener('click', ev => { ev.stopPropagation(); puntosG.length = 0; paresG.length = 0; pendienteG = null; redibujarG(); });
  // para revisar: ?silla=x,z|x,z|… (en unidades de L) elige esos puntos en orden, ya dibujados
  {
    const m = /[?&]silla=([-\d.,|]+)/.exec(location.search);
    if (m) { for (const q of m[1].split('|')) { const [x, z] = q.split(',').map(Number); elegirG(enSilla(x * L, z * L)); } paresG.forEach(par => { par.t0 = -1e9; }); redibujarG(); }
  }

  // el estado de cada paso
  const DUR = [1.0, 3.0, 1.0, 1.2, 1.0, 5.0, 7.0];
  function estado(paso, t) {
    const e = { silla: 1, secciones: 0, kuen: 0, crece: 0, rectas: 1, arriba: 0 };
    if (paso <= 0) return Object.assign(e, { silla: 0, arriba: 1 });
    if (paso === 1) return Object.assign(e, { silla: fase(t, 0.35, 1), arriba: 1 - fase(t, 0, 0.85) });
    if (paso === 2) return Object.assign(e, { rectas: 1 - suave(t), juego: 1 });
    paso -= 2;
    if (paso <= 2) return Object.assign(e, { rectas: paso === 1 ? 1 - suave(t) : paso === 2 ? 0 : 1, secciones: paso === 1 ? suave(t) : paso === 2 ? 1 : 0 });
    Object.assign(e, { rectas: 0 });
    if (paso === 3) return Object.assign(e, { silla: 1 - fase(t, 0, 0.35), secciones: 1 - fase(t, 0, 0.25), kuen: fase(t, 0, 0.35), crece: 0.3 * fase(t, 0.35, 1) });
    return Object.assign(e, { silla: 0, kuen: 1, crece: lerp(0.3, 1, fase(t, 0, 1)) });
  }
  const vista = new THREE.Vector3();
  const RADIO0 = 1.05 * L * Math.SQRT2;
  function aplicar(e) {
    for (const m of silla.userData.mats) m.opacity = 0.8 * e.silla;
    silla.visible = e.silla > 0.01;
    crecer(e.crece);
    for (const m of kuenMalla.userData.mats) m.opacity = 0.8 * e.kuen;
    kuenMalla.visible = e.kuen > 0.01;
    for (const o of [sec1, sec2, punto]) { o.visible = e.secciones > 0.01; o.scale.setScalar(Math.max(0.001, e.secciones)); }
    // la cámara se aleja lo justo para ver lo que hay (la dirección la da el giro)
    const bs = geoK.boundingSphere, k = kuenMalla.visible ? e.kuen : 0;
    const radioVista = lerp(RADIO0, Math.max(RADIO0, bs.radius), k);
    const dir = camara.position.clone().sub(controles.target).normalize();
    controles.target.copy(vista.set(0, 0, 0).lerp(bs.center, k));
    camara.position.copy(controles.target).addScaledVector(dir, radioVista / Math.sin(THREE.MathUtils.degToRad(15)));
    formula.style.opacity = paso >= 4 ? 0 : '';
    rectas.visible = e.rectas > 0.01;
    rectas.children.forEach(o => { o.material.opacity = e.rectas; });
    // desde arriba (pasos 0 y 1): la cámara mira hacia abajo; luego la mueve el giro
    controles.enabled = e.arriba <= 0; controles.autoRotate = e.arriba <= 0 && !e.juego;
    capaGeo.visible = !!e.juego;
    if (resultado) resultado.style.display = e.juego ? '' : 'none';
    if (borrarG) borrarG.style.display = e.juego ? '' : 'none';
    etiquetasG.forEach(x => { x.style.display = e.juego ? '' : 'none'; });
    if (e.juego) { if (paresG.some(par => performance.now() - par.t0 < 1000)) redibujarG(); moverEtiquetasG(); }
    if (e.arriba > 0) {
      const u = suave(e.arriba), d = camara.position.distanceTo(controles.target);
      const dir = DIR_LADO.clone().lerp(new THREE.Vector3(0, 1, 0), u).normalize();
      camara.position.copy(controles.target).addScaledVector(dir, d * (1 - 0.15 * u));
      camara.up.set(0, 1, 0).lerp(new THREE.Vector3(1, 0, 0), u).normalize();
      camara.lookAt(controles.target);
    } else camara.up.set(0, 1, 0);
    for (const [el, q] of [[etL, sobreSilla([[-0.55 * L, -0.9 * L]])[0]], [etP, puntoP.position]]) {
      const v = q.clone().project(camara);
      el.style.left = ((v.x + 1) / 2 * 1600 + 14) + 'px'; el.style.top = ((1 - v.y) / 2 * 900 - 10) + 'px';
      el.style.opacity = e.rectas * (1 - lim(1 - e.arriba * 1.5));
    }
    // las etiquetas de k₁ y k₂, en la punta de cada sección
    for (const [el, fin, arriba] of [[et1, fin1, true], [et2, fin2, false]]) {
      // de las dos puntas de la curva: k₁ en la que quede más arriba en la pantalla, k₂ en la de más abajo
      const v = fin.clone().project(camara), w = fin.clone().negate().setY(fin.y).project(camara);
      if ((w.y > v.y) === arriba) v.copy(w);
      el.style.left = ((v.x + 1) / 2 * 1600) + 'px'; el.style.top = ((1 - v.y) / 2 * 900) + 'px';
      el.style.opacity = e.secciones;
    }
  }

  let paso = -1, desde = 0, notaActual = null;
  function revisar() {
    let b = 0;
    pasos.forEach(el => { if (el.classList.contains('on')) b = Math.max(b, +el.dataset.b); });
    if (b === paso) return;
    const anima = b === paso + 1 && sl.classList.contains('active');
    paso = b; desde = anima ? performance.now() : -1e9;
    const texto = pasos.find(el => +el.dataset.b === b && el.dataset.nota !== undefined);
    const nuevo = texto ? texto.dataset.nota : '';
    if (nuevo !== notaActual) {
      notaActual = nuevo;
      nota.classList.add('fuera');
      setTimeout(() => { if (notaActual === nuevo) { nota.textContent = nuevo; nota.classList.remove('fuera'); } }, anima ? 380 : 0);
    }
  }
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  function ajustar() {
    const rc = lienzo.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * (rc.width / lienzo.clientWidth || 1)));
    renderer.setSize(lienzo.clientWidth, lienzo.clientHeight, false);
    camara.aspect = lienzo.clientWidth / lienzo.clientHeight; camara.updateProjectionMatrix();
  }
  let corriendo = false;
  const cuadro = () => {
    if (!corriendo) return;
    revisar();
    const seg = congelado ? +congelado[1] : (performance.now() - desde) / 1000;
    aplicar(estado(paso, lim(seg / DUR[Math.min(paso, DUR.length - 1)])));
    if (controles.enabled) controles.update();
    renderer.render(escena, camara);
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; ajustar(); requestAnimationFrame(cuadro); } }
    else corriendo = false;
  };
  window.addEventListener('resize', () => { if (corriendo) ajustar(); });
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.silla'), lamina);
