// Curvatura positiva: en un punto de la esfera, las dos curvaturas principales (las dos secciones normales son
// círculos máximos, que se doblan hacia el mismo lado: k₁ > 0 y k₂ > 0) y K = k₁·k₂ > 0. Como la lámina de la silla.
// El contexto WebGL se crea solo mientras la lámina se ve (hay un límite de contextos por página).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const P = new THREE.Vector3(0, 1, 0);              // el punto: el polo norte (arriba)

function lamina(sl) {
  const marco = sl.querySelector('.ce-3d');
  const et1 = sl.querySelector('.sl-k1'), et2 = sl.querySelector('.sl-k2');
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  let tres = null;

  function crear() {
    const lienzo = document.createElement('canvas'); lienzo.style.cssText = 'width:100%;height:100%;display:block;cursor:grab';
    marco.append(lienzo);
    const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
    renderer.setClearColor(0xffffff, 0);
    const escena = new THREE.Scene(), camara = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 50);
    escena.add(camara, new THREE.HemisphereLight(0xffffff, 0xc9d4e0, 1.5));
    const luz = new THREE.DirectionalLight(0xffffff, 1.3); luz.position.set(-2, 3, 4); camara.add(luz);
    const esfera = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.MeshStandardMaterial({ color: 0xa9cdf2, roughness: 0.5, transparent: true, opacity: 0.8 }));
    escena.add(esfera);
    // las dos secciones normales por P: dos círculos máximos perpendiculares (en los planos xy y zy)
    const tubo = (f, color) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 129 }, (_, i) => f(2 * Math.PI * i / 128)), true), 256, 0.016, 8),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
    const sec1 = tubo(a => new THREE.Vector3(0, Math.cos(a), Math.sin(a)).multiplyScalar(1.006), 0xe2701b);
    const sec2 = tubo(a => new THREE.Vector3(Math.sin(a), Math.cos(a), 0).multiplyScalar(1.006), 0xb0179a);
    const punto = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 14), new THREE.MeshStandardMaterial({ color: 0x1b1b1b }));
    punto.position.copy(P).multiplyScalar(1.01);
    escena.add(sec1, sec2, punto);
    const controles = new OrbitControls(camara, lienzo);
    controles.enableDamping = true; controles.enablePan = false; controles.autoRotate = true; controles.autoRotateSpeed = 0.5;
    camara.position.set(2.6, 2.4, 3.6);
    lienzo.addEventListener('click', ev => ev.stopPropagation());
    function ajustar() {
      const rc = marco.getBoundingClientRect(), w = marco.clientWidth, h = marco.clientHeight;
      renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * (rc.width / w || 1)));
      renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix();
    }
    ajustar();
    return { renderer, escena, camara, controles, secciones: [sec1, sec2, punto], ajustar,
      destruir() { controles.dispose(); renderer.dispose(); renderer.forceContextLoss(); lienzo.remove(); } };
  }

  let paso = -1, desde = 0, corriendo = false;
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  function revisar() {
    let b = 0;
    pasos.forEach(e => { if (e.classList.contains('on')) b = Math.max(b, +e.dataset.b); });
    if (b === paso) return;
    const anima = b === paso + 1 && sl.classList.contains('active');
    paso = b; desde = anima ? performance.now() : -1e9;
  }
  const cuadro = () => {
    if (!corriendo) return;
    revisar();
    const s = congelado ? +congelado[1] : (performance.now() - desde) / 1000;
    const sec = paso >= 2 ? 1 : paso === 1 ? suave(lim(s / 1.2)) : 0;
    tres.secciones.forEach(o => { o.visible = sec > 0.01; o.scale.setScalar(Math.max(0.001, sec)); });
    tres.controles.update();
    // las etiquetas, en la punta de cada sección que quede más a la vista (a 60° del polo)
    for (const [el, pts] of [[et1, [new THREE.Vector3(0, 0.5, 0.866), new THREE.Vector3(0, 0.5, -0.866)]], [et2, [new THREE.Vector3(0.866, 0.5, 0), new THREE.Vector3(-0.866, 0.5, 0)]]]) {
      const ojo = tres.camara.position.clone().normalize(), q = pts[0].dot(ojo) > pts[1].dot(ojo) ? pts[0] : pts[1];
      const v = q.clone().multiplyScalar(1.02).project(tres.camara), r = marco.getBoundingClientRect(), st = sl.getBoundingClientRect(), e = st.width / 1600 || 1;
      el.style.left = ((r.left - st.left) / e + (v.x + 1) / 2 * marco.clientWidth) + 'px';
      el.style.top = ((r.top - st.top) / e + (1 - v.y) / 2 * marco.clientHeight) + 'px';
      el.style.opacity = sec;
    }
    tres.renderer.render(tres.escena, tres.camara);
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; if (!tres) tres = crear(); requestAnimationFrame(cuadro); } }
    else if (corriendo) { corriendo = false; if (tres) { tres.destruir(); tres = null; } }
  };
  window.addEventListener('resize', () => { if (tres) tres.ajustar(); });
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.curv-esfera'), lamina);
