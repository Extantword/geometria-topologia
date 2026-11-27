// Los Elementos completos (la edición de Fitzpatrick, 545 páginas) como páginas sobre un plano. La cámara empieza
// encima de la página de la Proposición 1 y se aleja hasta ver el libro entero. Las páginas vienen en un mosaico
// (32 × 18 miniaturas de 96 × 124 px); la de la Proposición 1, además, en alta resolución.
import * as THREE from 'three';

const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const N = 545, COLS = 32, FILAS = 18, PW = 1, PH = 124 / 96, HUECO = 0.12, PROP1 = 7;
const pos = k => [(k % COLS) * (PW + HUECO) + Math.floor((k % COLS) / 2) * 0.15, -Math.floor(k / COLS) * (PH + HUECO)];
const ANCHO_T = COLS * (PW + HUECO) + COLS / 2 * 0.15, ALTO_T = FILAS * (PH + HUECO);

function lamina(sl) {
  const lienzo = sl.querySelector('.lb-3d'), nota = sl.querySelector('.hm-nota');
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setClearColor(0xffffff, 0);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 400);

  // todas las páginas en un solo mesh: un cuadrilátero por página, con su pedazo del mosaico; detrás, un borde gris
  const carga = new THREE.TextureLoader();
  const tex = carga.load(sl.dataset.paginas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const texP1 = carga.load(sl.dataset.prop1); texP1.colorSpace = THREE.SRGBColorSpace; texP1.anisotropy = 8;
  function quads(margen, conUV) {
    const P = [], U = [], I = [];
    for (let k = 0; k < N; k++) {
      const [x, y] = pos(k), v = P.length / 3;
      P.push(x - margen, y - PH - margen, 0, x + PW + margen, y - PH - margen, 0, x + PW + margen, y + margen, 0, x - margen, y + margen, 0);
      if (conUV) {
        const c = k % COLS, f = Math.floor(k / COLS), u0 = c / COLS, u1 = (c + 1) / COLS, v1 = 1 - f / FILAS, v0 = 1 - (f + 1) / FILAS;
        U.push(u0, v0, u1, v0, u1, v1, u0, v1);
      }
      I.push(v, v + 1, v + 2, v, v + 2, v + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    if (conUV) g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    return g;
  }
  const bordes = new THREE.Mesh(quads(0.02, false), new THREE.MeshBasicMaterial({ color: 0xc9c9c9 }));
  bordes.position.z = -0.001;
  const paginas = new THREE.Mesh(quads(0, true), new THREE.MeshBasicMaterial({ map: tex }));
  const [px, py] = pos(PROP1);
  const prop1 = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: texP1, transparent: true }));
  prop1.position.set(px + PW / 2, py - PH / 2, 0.001);
  escena.add(bordes, paginas, prop1);

  // la cámara: de encima de la Proposición 1 (la página llena la pantalla) a una vista inclinada del libro entero
  const fov = THREE.MathUtils.degToRad(30);
  const ini = { T: new THREE.Vector3(px + PW / 2, py - PH / 2, 0), d: PH * 1.08 / (2 * Math.tan(fov / 2)), incl: 0 };
  const fin = { T: new THREE.Vector3(ANCHO_T / 2, -ALTO_T / 2 - 1.5, 0), d: ALTO_T * 1.18 / (2 * Math.tan(fov / 2)), incl: 0.5 };
  function ponerCamara(s) {
    const u = suave(s);
    const T = ini.T.clone().lerp(fin.T, u);
    const d = Math.exp(Math.log(ini.d) + (Math.log(fin.d) - Math.log(ini.d)) * u);   // el alejamiento, a ritmo constante
    const incl = fin.incl * suave(lim((s - 0.3) / 0.7));
    camara.position.set(T.x, T.y - d * Math.sin(incl), d * Math.cos(incl));
    camara.up.set(0, 1, 0);
    camara.lookAt(T);
    prop1.material.opacity = 1 - lim((s - 0.4) / 0.3);    // de lejos basta la miniatura
  }

  let paso = -1, desde = 0, notaActual = null;
  function revisar() {
    let b = 0;
    pasos.forEach(e => { if (e.classList.contains('on')) b = Math.max(b, +e.dataset.b); });
    if (b === paso) return;
    const anima = b === paso + 1 && sl.classList.contains('active');
    paso = b; desde = anima ? performance.now() : -1e9;
    const texto = (pasos.find(e => +e.dataset.b === b && e.dataset.nota !== undefined) || {}).dataset;
    const nuevo = texto ? texto.nota : '';
    if (nuevo !== notaActual) {
      notaActual = nuevo; nota.classList.add('fuera');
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
    const s = congelado ? +congelado[1] : (performance.now() - desde) / 1000;
    ponerCamara(paso >= 1 ? lim(s / 9) : 0);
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

Array.prototype.forEach.call(document.querySelectorAll('.slide.lb'), lamina);
