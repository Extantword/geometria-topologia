// El 3-toro (y, con data-espacio="klein", Klein × S¹: la pared de adelante y la de atrás se pegan reflejadas,
// (x, y, z) ~ (−x, y, z + lado), así que al cruzarlas la nave y la Tierra salen reflejadas).
// El 3-toro: un cuarto cúbico con la Tierra y una nave espacial, con las paredes opuestas pegadas.
//  0: el cuarto desde afuera (se gira arrastrando).
//  1–3: se ilumina un par de paredes opuestas y la nave sale por una y entra por la otra (x, luego y, luego z).
//  4: la cámara pasa a la nave; se pilota con el teclado. Al cruzar una pared se reaparece por la de enfrente.
//  5: las paredes se desvanecen: infinitas naves e infinitas Tierras. Estamos dentro del 3-toro.
// La nave y la Tierra se dibujan con copias en la red de cubos (InstancedMesh); mientras las paredes están cerradas,
// todo se recorta al cubo, así que la parte que sale por una pared es la copia que entra por la de enfrente.
// El contexto WebGL se crea solo mientras la lámina se ve.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// la niebla según la distancia real a la cámara (no la profundidad en la dirección de la vista): así tapa por igual el
// borde de la red en todas las direcciones, y al cruzar una pared no asoma ninguna copia (solo esta lámina usa niebla)
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n\tvFogDepth = length( mvPosition.xyz );\n#endif';
const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const LC = 4, H = LC / 2, RED = 6, RED_LEJOS = 28;   // copias con geometría hasta RED; más allá, puntos hasta RED_LEJOS                  // lado del cubo; copias de −RED a RED en cada eje
const FONDO = 0x070b18;
const EJES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
const COLORES = [0x2f6fd0, 0xe01fbf, 0xe2701b];
// las copias reflejadas: con S = diag(−1, 1, 1), S·R(q)·S = R(q*), q* = (qx, −qy, −qz, qw)
const conjS = q => new THREE.Quaternion(q.x, -q.y, -q.z, q.w);
// lleva una pose (pos, q, e: si está reflejada) al cubo; en Klein, cada vuelta en z la refleja
function envolver(pose, klein) {
  const v = pose.pos;
  for (const c of ['x', 'y']) v[c] = ((((v[c] + H) % LC) + LC) % LC) - H;
  const n = Math.floor((v.z + H) / LC);
  v.z -= n * LC;
  if (klein && n % 2) { v.x = -v.x; pose.q.copy(conjS(pose.q)); pose.e = !pose.e; }
}
// una geometría reflejada en x (con el orden de los triángulos corregido, para que la luz siga bien)
function reflejada(geo) {
  const g = geo.clone().applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1));
  const idx = g.index.array;
  for (let i = 0; i < idx.length; i += 3) { const a = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = a; }
  g.index.needsUpdate = true;
  return g;
}
const DUR = [1, 6, 6, 6, 2.2, 16];

function lamina(sl) {
  const klein = sl.dataset.espacio === 'klein', gracias = sl.dataset.modo === 'gracias';
  const marco = sl.querySelector('.tt-3d');
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  const tierraSrc = () => document.getElementById('img-tierra').src;
  let tres = null;

  function crear() {
    const lienzo = document.createElement('canvas'); lienzo.style.cssText = 'width:100%;height:100%;display:block';
    marco.append(lienzo);
    const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true });
    renderer.setClearColor(FONDO, 1);
    renderer.localClippingEnabled = true;
    const escena = new THREE.Scene();
    const camara = new THREE.PerspectiveCamera(70, 16 / 9, 0.02, 200);
    escena.add(camara, new THREE.AmbientLight(0xffffff, 1.0));
    const sol = new THREE.DirectionalLight(0xffffff, 2.2); sol.position.set(0, 4, 3);   // sin componente en x: la luz no cambia al reflejar x (Klein × S¹) escena.add(sol);

    // el recorte al cubo
    const planos = [];
    for (const e of EJES) planos.push(new THREE.Plane(e.clone().negate(), H), new THREE.Plane(e.clone(), H));
    const conRecorte = m => { m.clippingPlanes = planos; return m; };

    // las copias: la Tierra y las piezas de la nave, una instancia por cubo de la red
    // Las copias en la GPU: cada InstancedMesh tiene como matrices de instancia solo las traslaciones de la red (fijas)
    // y un uniforme uObj con la matriz del objeto, que se aplica antes; así el trabajo por cuadro no depende de cuántas
    // copias haya. En Klein, la copia (i, j, k) con k impar es T(o)·S·M = T(o)·(S M S)·(S geo): va en otro InstancedMesh
    // con la geometría reflejada y la matriz S M S. Un uniforme uFrente hace crecer las copias desde el cuarto (paso 5).
    const pares = [[], []];           // pares[k impar][i] = traslación
    for (let i = -RED; i <= RED; i++) for (let j = -RED; j <= RED; j++) for (let k = -RED; k <= RED; k++)
      pares[klein && k % 2 !== 0 ? 1 : 0].push(new THREE.Vector3(i, j, k).multiplyScalar(LC));
    const frente = { value: 1e9 }, yoOculto = { value: 0 };
    const sinOcultar = { value: 0 };
    const conCopias = (m, uObj, esNave) => {
      m.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, { uObj, uFrente: frente, uYo: esNave ? yoOculto : sinOcultar });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uObj;\nuniform float uFrente;\nuniform float uYo;\nfloat escCopia;')
          .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
            objectNormal = mat3(uObj) * objectNormal;`)
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float dC = length(instanceMatrix[3].xyz);
            escCopia = dC < 0.01 ? 1.0 - uYo : smoothstep(0.0, 1.0, (uFrente - dC) / ${(1.5 * LC).toFixed(1)});
            transformed = (uObj * vec4(transformed * escCopia, 1.0)).xyz;`);
      };
      m.customProgramCacheKey = () => 'copias' + (esNave ? 'n' : 't');
      return m;
    };
    const texT = new THREE.TextureLoader().load(tierraSrc()); texT.colorSpace = THREE.SRGBColorSpace;
    // cada objeto: dos InstancedMesh (copias pares e impares), cada uno con su uniforme uObj; geos = [normal, reflejada]
    const objeto = (geo, crearMat, esNave = true) => {
      const geos = [geo, reflejada(geo)];
      return [0, 1].map(par => {
        if (!pares[par].length) return null;
        const uObj = { value: new THREE.Matrix4() };
        const m = new THREE.InstancedMesh(geos[par], conRecorte(conCopias(crearMat(), uObj, esNave)), pares[par].length);
        pares[par].forEach((o, i) => m.setMatrixAt(i, new THREE.Matrix4().makeTranslation(o)));
        m.frustumCulled = false; m.userData = { uObj, geos, par };
        escena.add(m); return m;
      }).filter(Boolean);
    };
    const tierra = objeto(new THREE.SphereGeometry(0.6, 20, 14), () => new THREE.MeshStandardMaterial({ map: texT, roughness: 0.85 }), false);
    // la nave, con la punta hacia −z (como mira la cámara); el ala izquierda roja y la derecha azul
    const piezas = [];
    const parte = (geo, color, extra = {}) => piezas.push(objeto(geo, () => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.4, metalness: 0.3 }, extra))));
    parte(new THREE.ConeGeometry(0.09, 0.42, 8).rotateX(-Math.PI / 2), 0xf2f2f2);
    parte(new THREE.CylinderGeometry(0.09, 0.075, 0.26, 8).rotateX(-Math.PI / 2).translate(0, 0, 0.33), 0xd8dde6);
    parte(new THREE.BoxGeometry(0.3, 0.02, 0.16).translate(-0.15, 0, 0.3), 0xd33f33);
    parte(new THREE.BoxGeometry(0.3, 0.02, 0.16).translate(0.15, 0, 0.3), 0x2f6fd0);
    parte(new THREE.BoxGeometry(0.02, 0.16, 0.13).translate(0, 0.09, 0.4), 0xf2f2f2);
    parte(new THREE.SphereGeometry(0.06, 8, 6).translate(0, 0, 0.47), 0xffb347, { emissive: 0xff8a1a, emissiveIntensity: 1.5 });

    // las copias lejanas: puntos con la imagen de una Tierra (y de una nave), con su tamaño real; se ven igual que las
    // esferas a esa distancia y cuestan casi nada, así que puede haber cientos de miles
    const sprite = dibujar => { const c = document.createElement('canvas'); c.width = c.height = 64; dibujar(c.getContext('2d')); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; };
    const spTierra = sprite(g => {
      g.save(); g.beginPath(); g.arc(32, 32, 31, 0, 2 * Math.PI); g.clip();
      const img = document.getElementById('img-tierra');
      if (img && img.complete) g.drawImage(img, img.naturalWidth * 0.35, 0, img.naturalWidth * 0.3, img.naturalHeight, 0, 0, 64, 64);
      else { g.fillStyle = '#2c4a3a'; g.fillRect(0, 0, 64, 64); }
      const sombra = g.createRadialGradient(24, 22, 4, 32, 32, 34); sombra.addColorStop(0, 'rgba(0,0,0,0)'); sombra.addColorStop(1, 'rgba(0,0,0,0.75)');
      g.fillStyle = sombra; g.fillRect(0, 0, 64, 64); g.restore();
    });
    const spNave = sprite(g => { g.fillStyle = '#e8ecf3'; g.beginPath(); g.ellipse(32, 32, 30, 10, 0, 0, 2 * Math.PI); g.fill(); g.fillStyle = '#ffb347'; g.beginPath(); g.arc(50, 32, 8, 0, 2 * Math.PI); g.fill(); });
    const lejos = [[], []];
    for (let i = -RED_LEJOS; i <= RED_LEJOS; i++) for (let j = -RED_LEJOS; j <= RED_LEJOS; j++) for (let k = -RED_LEJOS; k <= RED_LEJOS; k++) {
      if (Math.max(Math.abs(i), Math.abs(j), Math.abs(k)) <= RED) continue;
      lejos[klein && k % 2 !== 0 ? 1 : 0].push(i * LC, j * LC, k * LC);
    }
    const crecerPuntos = m => {
      m.onBeforeCompile = sh => {
        sh.uniforms.uFrente = frente;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFrente;')
          .replace('#include <logdepthbuf_vertex>', `gl_PointSize *= smoothstep(0.0, 1.0, (uFrente - length(position)) / ${(1.5 * LC).toFixed(1)});
            #include <logdepthbuf_vertex>`);
      };
      return m;
    };
    const puntos = { tierra: [], nave: [] };
    lejos.forEach((pos, par) => {
      if (!pos.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      const pt = new THREE.Points(g, conRecorte(crecerPuntos(new THREE.PointsMaterial({ map: spTierra, size: 1.2, alphaTest: 0.5 }))));
      const pn = new THREE.Points(g, conRecorte(crecerPuntos(new THREE.PointsMaterial({ map: spNave, size: 0.45, alphaTest: 0.5 }))));
      pt.frustumCulled = pn.frustumCulled = false; pn.userData.par = par;
      escena.add(pt, pn); puntos.tierra.push(pt); puntos.nave.push(pn);
    });

    // las paredes: una cuadrícula translúcida; cada par opuesto se ilumina con su color
    const tex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 512;
      const g = c.getContext('2d'); g.fillStyle = '#55617a'; g.fillRect(0, 0, 512, 512);
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
      for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 512); g.moveTo(0, i * 64); g.lineTo(512, i * 64); g.stroke(); }
      g.lineWidth = 10; g.strokeRect(0, 0, 512, 512);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    // el agujero que se abre en el centro de cada pared (paso 5): radio en unidades de la pared, con un borde brillante
    const agujero = { value: 0 };
    const conAgujero = m => {
      m.onBeforeCompile = sh => {
        sh.uniforms.uAgujero = agujero;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAgUv;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAgUv = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAgUv;\nuniform float uAgujero;')
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            float dAg = length(vAgUv - 0.5) * ${LC.toFixed(1)};
            if (uAgujero > 0.0 && dAg < uAgujero) discard;
            if (uAgujero > 0.0 && dAg < uAgujero + 0.05) gl_FragColor = vec4(1.0, 0.95, 0.8, 1.0);`);
      };
      return m;
    };
    const paredes = [];
    EJES.forEach((e, k) => {
      for (const s of [1, -1]) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(LC, LC), conAgujero(new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, color: 0xc9d3e6, fog: false })));
        m.position.copy(e).multiplyScalar(s * H);
        m.lookAt(0, 0, 0);
        m.userData.par = k; escena.add(m); paredes.push(m);
      }
    });
    const aristas = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(LC, LC, LC)), new THREE.LineBasicMaterial({ color: 0xcfd8ea, transparent: true }));
    escena.add(aristas);

    const controles = new OrbitControls(camara, lienzo);
    controles.enableDamping = true; controles.enablePan = false; controles.autoRotate = true; controles.autoRotateSpeed = 0.4;
    controles.minDistance = 1.2; controles.maxDistance = 1.85;     // siempre adentro del cuarto (medio lado: 2)
    camara.position.set(1.1, 0.6, 1.4);
    lienzo.addEventListener('click', ev => ev.stopPropagation());
    function ajustar() {
      const rc = marco.getBoundingClientRect(), w = marco.clientWidth, h = marco.clientHeight;
      renderer.setPixelRatio(Math.min(2, (window.devicePixelRatio || 1) * (rc.width / w || 1)));
      renderer.setSize(w, h, false); camara.aspect = w / h; camara.updateProjectionMatrix();
    }
    ajustar();
    return { agujero, frente, yoOculto, renderer, escena, camara, controles, tierra, piezas, paredes, aristas, planos, ajustar,
      puntos, materiales: [...tierra, ...piezas.flat(), ...puntos.tierra, ...puntos.nave].map(m => m.material),
      destruir() { controles.dispose(); renderer.dispose(); renderer.forceContextLoss(); lienzo.remove(); } };
  }

  /* ----- la nave ----- */
  const nave = { pos: new THREE.Vector3(-1.3, 0.5, 0.9), q: new THREE.Quaternion(), e: false };
  const HACIA = v => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), v);
  const REPOSO = { pos: new THREE.Vector3(-1.3, 0.5, 0.9), q: HACIA(new THREE.Vector3(1, 0, 0)) };
  // los vuelos de los pasos 1–3: a lo largo del eje, desplazada para no chocar con la Tierra; recorre un lado entero
  const DESVIO = [new THREE.Vector3(0, 1.1, 0.5), new THREE.Vector3(1.1, 0, 0.5), new THREE.Vector3(0.5, 1.1, 0)];
  function vuelo(k, t) {
    const u = lim((t - 0.1) / 0.8), avance = (u < 0.15 ? u * u / 0.3 : u > 0.85 ? 1 - (1 - u) * (1 - u) / 0.3 : u - 0.075) / 0.85;
    const e = EJES[k];
    nave.pos.copy(DESVIO[k]).addScaledVector(e, -0.6 * H + LC * avance);
    nave.q.copy(HACIA(e)); nave.e = false;
    envolver(nave, klein);
  }
  // pilotar (pasos 4 y 5): W avanza, S frena (y retrocede), A y D giran, Q y E suben y bajan la nariz
  const teclas = new Set();
  const nuestra = ev => sl.classList.contains('active') && paso >= 4 && ev.key.length === 1 && 'wasdqe'.includes(ev.key.toLowerCase());
  document.addEventListener('keydown', ev => { if (nuestra(ev)) { ev.preventDefault(); ev.stopPropagation(); teclas.add(ev.key.toLowerCase()); } }, true);
  document.addEventListener('keyup', ev => teclas.delete(ev.key.toLowerCase()), true);
  window.addEventListener('blur', () => teclas.clear());
  const qa = new THREE.Quaternion(), ejeY = new THREE.Vector3(0, 1, 0), ejeX = new THREE.Vector3(1, 0, 0), adelante = new THREE.Vector3();
  let velGiro = 0, velCabeceo = 0;
  function pilotar(dt) {
    if (gracias) { teclas.clear(); teclas.add('w'); }   // la lámina final: solo avanza, sin girar
    const giro = (teclas.has('a') ? 1 : 0) - (teclas.has('d') ? 1 : 0), cabeceo = (teclas.has('q') ? 1 : 0) - (teclas.has('e') ? 1 : 0);
    const marcha = (teclas.has('w') ? 1 : 0) - (teclas.has('s') ? 1 : 0);
    // con las paredes abiertas (paso 5), los giros van a la mitad de la velocidad; además, la velocidad de giro no salta:
    // se acerca poco a poco a la que piden las teclas, así que los giros empiezan y terminan suaves
    const lento = paso >= 5 ? 0.5 : 1, k = 1 - Math.exp(-dt / 0.18);
    velGiro += (giro * 1.4 * lento - velGiro) * k; velCabeceo += (cabeceo * 1.1 * lento - velCabeceo) * k;
    // con la vista reflejada (nave.e), girar a la izquierda en pantalla es girar a la derecha en el mundo
    if (Math.abs(velGiro) > 1e-4) nave.q.multiply(qa.setFromAxisAngle(ejeY, (nave.e ? -1 : 1) * velGiro * dt));
    if (Math.abs(velCabeceo) > 1e-4) nave.q.multiply(qa.setFromAxisAngle(ejeX, velCabeceo * dt));
    nave.q.normalize();
    if (marcha) { adelante.set(0, 0, -1).applyQuaternion(nave.q); nave.pos.addScaledVector(adelante, marcha * 1.4 * dt); envolver(nave, klein); }
  }

  /* ----- cada cuadro ----- */
  const mat = new THREE.Matrix4(), base = new THREE.Matrix4(), uno = new THREE.Vector3(1, 1, 1), giroT = new THREE.Quaternion(), qT = new THREE.Quaternion();
  const ojoAfuera = new THREE.Vector3(), qAfuera = new THREE.Quaternion();
  let recorte = true;
  function dibujar(paso, s, dt) {
    const T = tres, t = lim(s / DUR[Math.min(paso, DUR.length - 1)]);
    // la nave
    if (paso === 0) { nave.pos.copy(REPOSO.pos); nave.q.copy(REPOSO.q); nave.e = false; }
    else if (paso <= 3) vuelo(paso - 1, t);
    else if (paso >= 4 && !nave.piloto) { nave.pos.set(-1.55, 0.55, 1.8); nave.q.copy(HACIA(new THREE.Vector3(0.75, -0.25, -0.9).normalize())); nave.e = false; nave.piloto = true; }
    if (paso < 4) nave.piloto = false;
    if (paso >= 4 && (paso > 4 || t >= 1)) pilotar(dt);
    // las copias: solo los uniformes (la matriz del objeto para las copias pares e impares, y la geometría que toca)
    giroT.setFromAxisAngle(ejeY, performance.now() / 1000 * 0.15);
    T.yoOculto.value = paso >= 4 && (paso > 4 || t > 0.6) ? 1 : 0;
    T.frente.value = 1e9;                         // todas las copias ya están ahí cuando las paredes se abren
    const S = new THREE.Matrix4().makeScale(-1, 1, 1);
    for (const m of T.tierra) {
      const M = mat.makeRotationFromQuaternion(giroT);
      m.userData.uObj.value.copy(m.userData.par ? S.clone().multiply(M).multiply(S) : M);
    }
    const Mn = mat.compose(nave.pos, nave.q, uno);
    for (const pn of T.puntos.nave) { pn.position.copy(nave.pos); if (pn.userData.par) pn.position.x = -pn.position.x; }
    for (const p of T.piezas) for (const m of p) {
      // la nave reflejada (nave.e) usa la otra geometría; en las copias impares, al revés
      const g = m.userData.geos[(m.userData.par ? 1 : 0) ^ (nave.e ? 1 : 0)];
      if (m.geometry !== g) m.geometry = g;
      m.userData.uObj.value.copy(m.userData.par ? S.clone().multiply(Mn).multiply(S) : Mn);
    }
    // las paredes: el par del paso se ilumina; las de pasos anteriores quedan teñidas
    const abre = paso >= 5 ? t : 0;
    for (const w of T.paredes) {
      const k = w.userData.par, encendida = paso === k + 1, vista = paso > k + 1;
      const pulso = encendida ? 0.5 + 0.25 * Math.sin(performance.now() / 180) : 0;
      w.material.color.set(encendida || vista ? COLORES[k] : 0xc9d3e6);
      if (encendida) w.material.color.lerp(new THREE.Color(0xffffff), pulso * 0.6);

    }
    // las paredes se abren con un agujero que empieza diminuto y crece hasta pasar las esquinas
    T.agujero.value = paso >= 5 ? 0.02 + abre * abre * (H * 1.5) : 0;
    T.aristas.material.opacity = 1 - lim((abre - 0.8) / 0.2);
    // el recorte al cubo, mientras las paredes estén cerradas
    const quiero = paso < 5;
    if (quiero !== recorte) { recorte = quiero; T.materiales.forEach(m => { m.clippingPlanes = quiero ? T.planos : []; m.needsUpdate = true; }); }
    T.escena.fog = paso >= 5 ? new THREE.Fog(FONDO, lerpN(300, 30, abre), lerpN(400, RED_LEJOS * LC - H - 4, abre)) : null;
    // la cámara: afuera (con el ratón) o en la nave
    T.controles.enabled = paso < 4; T.controles.autoRotate = paso < 4;
    if (paso < 4) { T.controles.update(); ojoAfuera.copy(T.camara.position); qAfuera.copy(T.camara.quaternion); }
    else {
      const u = paso === 4 ? suave(lim(t / 0.9)) : 1;
      T.camara.position.lerpVectors(ojoAfuera, nave.pos, u);
      T.camara.quaternion.slerpQuaternions(qAfuera, nave.q, u);
    }
    // si la nave va reflejada, el piloto también: la vista se refleja (así cruzar es continuo y lo que estaba a la
    // izquierda sigue a la izquierda; la Tierra de este cuarto se ve, para él, reflejada)
    T.renderer.domElement.style.transform = paso >= 4 && nave.e ? 'scaleX(-1)' : '';
    T.renderer.render(T.escena, T.camara);
  }
  const lerpN = (a, b, u) => a + (b - a) * u;

  let paso = -1, desde = 0, corriendo = false, antes = 0;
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
    const ahora = performance.now(), dt = Math.min(0.05, (ahora - antes) / 1000); antes = ahora;
    if (gracias) dibujar(5, 1e9, dt);                // la lámina final: paredes abiertas y piloto automático
    else dibujar(paso, congelado ? +congelado[1] : (ahora - desde) / 1000, dt);
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; if (!tres) { tres = crear(); recorte = true; } antes = performance.now(); requestAnimationFrame(cuadro); } }
    else if (corriendo) { corriendo = false; if (tres) { tres.destruir(); tres = null; } }
  };
  window.addEventListener('resize', () => { if (tres) tres.ajustar(); });
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.tretoro'), lamina);
