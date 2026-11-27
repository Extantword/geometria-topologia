// En la lámina de las negaciones de Playfair, dos pasos más, que salen exactamente de la figura «ninguna paralela»:
//  (3) las columnas se van y esa figura se desliza y crece hasta el centro; al llegar, se cambia (sin que se note) por
//      la escena 3D vista de frente, que la dibuja igual (src/circulos.js: son círculos máximos de una esfera);
//  (4) la cámara gira y aparece la esfera: ℓ y las curvas por P son círculos máximos, y todos se cortan.
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { ELL, EME, INCL, P, Q, N, S } from './circulos.js';

const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const RADIO_PX = 380;                    // el radio de la esfera en pantalla cuando la figura llega al centro
const FIG = { ancho: 500, vb: 560, R: 205 };   // el SVG de la figura: ancho en pantalla, viewBox y radio en él

function lamina(sl) {
  const lienzo = sl.querySelector('.ng-3d'), nota = sl.querySelector('.ng-nota');
  const figura = sl.querySelector('.ng-col.izq .neg-svg');
  const otros = Array.prototype.slice.call(sl.querySelectorAll('.ng-arriba, .ng-col.der, .ng-col.izq h3, .ng-col.izq p'));
  const k = RADIO_PX / (FIG.R * FIG.ancho / FIG.vb);       // cuánto crece la figura
  const etiquetas = [['ℓ', ELL[340], [-34, 10]], ['P', P, [14, -12]]].map(([t, p, d]) => {
    const e = document.createElement('span'); e.className = 'ng-et'; e.textContent = t; e.style.display = 'none'; sl.append(e);
    return { e, p: new THREE.Vector3(...p), d };
  });
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setClearColor(0xffffff, 0);
  const escena = new THREE.Scene();
  // ortográfica: de frente reproduce la proyección del dibujo plano
  const camara = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  escena.add(camara);
  escena.add(new THREE.HemisphereLight(0xffffff, 0xd0d6e0, 1.6));
  const luz = new THREE.DirectionalLight(0xffffff, 1.1); luz.position.set(-2, 3, 4); camara.add(luz);

  const esfera = new THREE.Mesh(new THREE.SphereGeometry(0.995, 96, 64), new THREE.MeshStandardMaterial({ color: 0xe9eef7, roughness: 0.7, transparent: true, opacity: 0 }));
  escena.add(esfera);
  const res = new THREE.Vector2(1, 1);
  const curva = (pts, color, ancho, r = 1.003) => {
    const g = new LineGeometry(); g.setPositions(pts.flatMap(p => [p[0] * r, p[1] * r, p[2] * r]));
    const m = new LineMaterial({ color, linewidth: ancho, transparent: true }); m.resolution = res;
    const l = new Line2(g, m); l.computeLineDistances(); escena.add(l); return l;
  };
  // los grosores (en píxeles) y los puntos, iguales a los del dibujo agrandado
  const zoom = RADIO_PX / FIG.R;            // píxeles por unidad del viewBox, ya agrandado
  curva(ELL, 0x1b1b1b, 4 * zoom); curva(EME, 0xe2701b, 3.5 * zoom); curva(INCL, 0xe2701b, 3.5 * zoom);
  const punto = (p, color, rpx) => { const m = new THREE.Mesh(new THREE.SphereGeometry(rpx / FIG.R, 20, 14), new THREE.MeshBasicMaterial({ color })); m.position.set(...p).multiplyScalar(1.006); escena.add(m); return m; };
  for (const q of [N, S, Q]) punto(q, 0xe2701b, 6);
  punto(P, 0x1b1b1b, 7);
  // la rejilla tenue de la esfera (aparece al girar)
  const rejilla = [];
  const circ = (f, n = 120) => Array.from({ length: n + 1 }, (_, i) => f(2 * Math.PI * i / n));
  for (const lat of [-60, -30, 0, 30, 60]) { const a = lat * Math.PI / 180; rejilla.push(curva(circ(t => [Math.cos(a) * Math.cos(t), Math.sin(a), Math.cos(a) * Math.sin(t)]), 0xb8c2d2, 1.2, 1.001)); }
  for (let lon = 0; lon < 180; lon += 30) { const a = lon * Math.PI / 180; rejilla.push(curva(circ(t => [Math.cos(t) * Math.sin(a), Math.sin(t), Math.cos(t) * Math.cos(a)]), 0xb8c2d2, 1.2, 1.001)); }
  rejilla.forEach(l => { l.material.opacity = 0; });

  // la cámara: de frente (como el dibujo) → girada, un poco desde arriba y de lado, algo más lejos
  const dir0 = new THREE.Vector3(0, 0, 1), dir1 = new THREE.Vector3(-0.55, 0.45, 0.7).normalize();
  function ponerCamara(s) {
    const u = suave(s), w = lienzo.clientWidth || 1600, h = lienzo.clientHeight || 900;
    const mitadAlto = (h / 2) / RADIO_PX * (1 + 0.3 * u), mitadAncho = mitadAlto * w / h;
    camara.left = -mitadAncho; camara.right = mitadAncho; camara.top = mitadAlto; camara.bottom = -mitadAlto;
    camara.position.copy(dir0).lerp(dir1, u).normalize().multiplyScalar(5);
    camara.up.set(0, 1, 0); camara.lookAt(0, 0, 0); camara.updateProjectionMatrix(); camara.updateMatrixWorld();
    esfera.material.opacity = 0.9 * lim((s - 0.05) / 0.4);
    rejilla.forEach(l => { l.material.opacity = lim((s - 0.2) / 0.4); });
    // las etiquetas, sobre la proyección (se van al girar)
    for (const { e, p, d } of etiquetas) {
      const v = p.clone().project(camara);
      e.style.left = ((v.x + 1) / 2 * 1600 + d[0] * zoom) + 'px'; e.style.top = ((1 - v.y) / 2 * 900 + d[1] * zoom) + 'px';
      e.style.opacity = 1 - lim(s * 4);
    }
  }
  // el dibujo plano: de su lugar al centro de la lámina, agrandado hasta que su esfera mida RADIO_PX
  let base = null;
  function moverFigura(u) {
    if (u <= 0) { figura.style.transform = ''; base = null; return; }
    if (!base) {                                   // su centro sin transformar, en píxeles de la lámina (1600 × 900)
      const st = sl.getBoundingClientRect(), r = figura.getBoundingClientRect(), esc = st.width / 1600 || 1;
      base = [(r.left + r.width / 2 - st.left) / esc, (r.top + r.height / 2 - st.top) / esc];
    }
    const v = suave(u);
    figura.style.transformOrigin = '50% 50%';
    figura.style.transform = `translate(${(800 - base[0]) * v}px, ${(450 - base[1]) * v}px) scale(${1 + (k - 1) * v})`;
  }

  let paso = -1, desde = 0, corriendo = false, notaActual = null;
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  function revisar() {
    let b = 0;
    pasos.forEach(e => { if (e.classList.contains('on')) b = Math.max(b, +e.dataset.b); });
    if (b === paso) return;
    const anima = b === paso + 1 && sl.classList.contains('active');
    paso = b; desde = anima ? performance.now() : -1e9;
    const e = pasos.find(x => +x.dataset.b === b && x.dataset.nota !== undefined);
    const nuevo = e ? e.dataset.nota : '';
    if (nuevo !== notaActual) {
      notaActual = nuevo; nota.classList.add('fuera');
      setTimeout(() => { if (notaActual === nuevo) { nota.textContent = nuevo; nota.classList.remove('fuera'); } }, anima ? 380 : 0);
    }
  }
  function ajustar() {
    const rc = lienzo.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * (rc.width / lienzo.clientWidth || 1)));
    renderer.setSize(lienzo.clientWidth, lienzo.clientHeight, false);
    renderer.getDrawingBufferSize(res);
  }
  const cuadro = () => {
    if (!corriendo) return;
    revisar();
    const s = congelado ? +congelado[1] : (performance.now() - desde) / 1000;
    // paso 3: lo demás se va y la figura viaja al centro (1,2 s); al llegar, la escena 3D toma su lugar
    const viaje = paso === 3 ? lim(s / 1.2) : paso > 3 ? 1 : 0;
    otros.forEach(c => { c.style.transition = 'opacity .5s'; c.style.opacity = paso >= 3 ? 0 : ''; });
    moverFigura(viaje);
    const en3d = paso >= 4 || (paso === 3 && viaje >= 1);
    figura.style.visibility = en3d ? 'hidden' : '';
    lienzo.style.opacity = en3d ? 1 : 0;
    etiquetas.forEach(({ e }) => { e.style.display = en3d ? '' : 'none'; });
    if (en3d) {
      ponerCamara(paso >= 4 ? lim(s / 5) : 0);
      renderer.render(escena, camara);
    }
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

Array.prototype.forEach.call(document.querySelectorAll('.slide.negaciones'), lamina);
