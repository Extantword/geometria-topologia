// Triqui de 5 × 5 en el toro, en la botella de Klein y en el plano proyectivo.
// El tablero es el cuadrado [0,1]² con los bordes pegados:
//   · toro:        (0, b) ~ (1, b),      (a, 0) ~ (a, 1)
//   · Klein:       (0, b) ~ (1, b),      (a, 0) ~ (1 − a, 1)   (arriba y abajo se pegan al revés)
//   · proyectivo:  (0, b) ~ (1, 1 − b),  (a, 0) ~ (1 − a, 1)   (los dos pares al revés)
// Ese mismo cuadrado es la textura de la superficie (coordenadas UV = (a, b)), así que lo que se dibuja en el tablero
// aparece en su lugar en la superficie, y un clic en la superficie da la casilla por sus coordenadas UV.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ParametricGeometry } from 'three/examples/jsm/geometries/ParametricGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const N = 5, K = 3;                         // tablero de N × N; gana quien haga K en línea
const AZUL = '#2f6fd0', MAGENTA = '#e01fbf', TINTA = '#1b1b1b', ORO = '#f3d27a', SUAVE = '#e8eefb';
const mod = (a, m) => ((a % m) + m) % m;

/* ---------- las reglas ---------- */
// cómo se pega cada par de lados: ¿se invierte al cruzar arriba/abajo (vert) o izquierda/derecha (horiz)?
// borde: izquierda y derecha no se pegan (son borde), como en el cilindro y la cinta de Möbius
const PEGADOS = { toro: { vert: false, horiz: false }, klein: { vert: true, horiz: false }, proyectivo: { vert: true, horiz: true },
  cilindro: { vert: false, horiz: false, borde: true }, mobius: { vert: true, horiz: false, borde: true } };
// el plano se llena con las imágenes del tablero por los pegados: cruzar arriba o abajo es (c, r) ↦ (c', r ± N),
// con c' = N − 1 − c si ese par va al revés; cruzar a los lados es (c, r) ↦ (c ± N, r'), con r' = N − 1 − r si va al revés.
// Esta función lleva cualquier casilla del plano a la del tablero que le corresponde.
function casillaReal(c, r, pg) {
  if (pg.borde && (c < 0 || c >= N)) return null;            // más allá del borde no hay casillas
  for (let paso = 0; paso < 1000 && (r < 0 || r >= N || c < 0 || c >= N); paso++) {
    if (r < 0 || r >= N) { r += r < 0 ? N : -N; if (pg.vert) c = N - 1 - c; }
    else { c += c < 0 ? N : -N; if (pg.horiz) r = N - 1 - r; }
  }
  return [c, r];
}
// todas las líneas de K casillas: rectas en ese plano (filas, columnas y diagonales), llevadas al tablero.
// En el plano proyectivo las esquinas son puntos cónicos (ángulo total π): una diagonal que pasa por una esquina
// vuelve sobre sus casillas, y como no tiene K casillas distintas no cuenta.
function lineas(pg) {
  const vistas = new Set(), out = [];
  for (let c0 = 1 - K; c0 < N + K - 1; c0++) for (let r0 = 1 - K; r0 < N + K - 1; r0++)
    for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      const celdas = [];
      for (let i = 0; i < K; i++) { const cr = casillaReal(c0 + i * dc, r0 + i * dr, pg); celdas.push(cr ? cr[1] * N + cr[0] : -1); }
      if (celdas.includes(-1) || new Set(celdas).size !== K) continue;
      const clave = celdas.slice().sort((x, y) => x - y).join(',');
      if (vistas.has(clave)) continue;
      vistas.add(clave); out.push(celdas);
    }
  return out;
}

/* ---------- las superficies (u, v) ∈ [0,1]² ---------- */
function toro(u, v, p) {
  const R = 1, r = 0.42, t = 2 * Math.PI * u, f = 2 * Math.PI * v - Math.PI / 2;   // la fila del medio, arriba
  p.set((R + r * Math.cos(f)) * Math.cos(t), (R + r * Math.cos(f)) * Math.sin(t), r * Math.sin(f));
}
// la botella de Klein de los ejemplos de three.js (ParametricFunctions.klein), con el primer parámetro corrido ¼:
// así el pegado (a, 0) ~ (½ − a, 1) de esa parametrización queda (a, 0) ~ (1 − a, 1), que lleva centros de casilla
// a centros de casilla (columna c ↦ N − 1 − c)
function klein(a, b, p) {
  const v = 2 * Math.PI * (a + 0.25), u = 2 * Math.PI * b;
  let x, z;
  if (u < Math.PI) {
    x = 3 * Math.cos(u) * (1 + Math.sin(u)) + 2 * (1 - Math.cos(u) / 2) * Math.cos(u) * Math.cos(v);
    z = -8 * Math.sin(u) - 2 * (1 - Math.cos(u) / 2) * Math.sin(u) * Math.cos(v);
  } else {
    x = 3 * Math.cos(u) * (1 + Math.sin(u)) + 2 * (1 - Math.cos(u) / 2) * Math.cos(v + Math.PI);
    z = -8 * Math.sin(u);
  }
  const y = -2 * (1 - Math.cos(u) / 2) * Math.sin(v);
  p.set(x / 7, z / 7 + 0.35, y / 7);           // de pie y centrada
}

// el plano proyectivo: el cuadrado va al disco unidad (respetando la simetría central, que en el borde es justo el
// pegado de los lados), y el disco a la superficie de Boy con la parametrización de Bryant–Kusner, que da el mismo
// punto a w y a −w cuando |w| = 1
function boy(a, b, p) {
  const x = 2 * a - 1, y = 2 * b - 1;
  const X = x * Math.sqrt(1 - y * y / 2), Y = y * Math.sqrt(1 - x * x / 2);   // cuadrado → disco
  const mul = ([p1, q1], [p2, q2]) => [p1 * p2 - q1 * q2, p1 * q2 + q1 * p2];
  const div = ([p1, q1], [p2, q2]) => { const d = p2 * p2 + q2 * q2; return [(p1 * p2 + q1 * q2) / d, (q1 * p2 - p1 * q2) / d]; };
  const w = [X, Y], w3 = mul(mul(w, w), w), w4 = mul(w3, w), w6 = mul(w3, w3);
  const den = [w6[0] + Math.sqrt(5) * w3[0] - 1, w6[1] + Math.sqrt(5) * w3[1]];
  const g1 = -1.5 * div(mul(w, [1 - w4[0], -w4[1]]), den)[1];
  const g2 = -1.5 * div(mul(w, [1 + w4[0], w4[1]]), den)[0];
  const g3 = div([1 + w6[0], w6[1]], den)[1] - 0.5;
  const g = g1 * g1 + g2 * g2 + g3 * g3;
  p.set(g1 / g, g3 / g, g2 / g);
}

// cilindro: se enrolla a lo largo de las filas (arriba con abajo); el eje es horizontal
function cilindro(u, v, p) {
  const t = 2 * Math.PI * v - Math.PI / 2;     // la fila del medio, al frente
  p.set((u - 0.5) * 2.2, 0.62 * Math.sin(t), -0.62 * Math.cos(t));
}
// cinta de Möbius: arriba y abajo se pegan al revés (columna c ↦ N − 1 − c)
function mobius(u, v, p) {
  const t = 2 * Math.PI * v, w = (u - 0.5) * 0.95, rho = 1 + w * Math.cos(t / 2);
  p.set(rho * Math.cos(t), w * Math.sin(t / 2), rho * Math.sin(t));
}
const SUPERFICIES = { toro: [toro, 200, 90], klein: [klein, 160, 220], proyectivo: [boy, 220, 220], cilindro: [cilindro, 120, 120], mobius: [mobius, 60, 200] };

/* ---------- una lámina ---------- */
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };

function lamina(sl) {
  const tipo = sl.dataset.superficie, PG = PEGADOS[tipo];
  const esKlein = tipo === 'klein', esProyectivo = tipo === 'proyectivo';
  const deCristal = esKlein || esProyectivo;      // las que se cortan a sí mismas en ℝ³ van de cristal
  const LINEAS = lineas(PG);
  const svg = sl.querySelector('.tq-tablero'), lienzo = sl.querySelector('.tq-3d');
  const estadoEl = sl.querySelector('.tq-estado');
  let tablero, turno, final, sobre = -1;

  /* textura: el tablero tal cual */
  const tex = document.createElement('canvas');
  tex.width = tex.height = 1000;
  const g = tex.getContext('2d');
  const textura = new THREE.CanvasTexture(tex);
  textura.colorSpace = THREE.SRGBColorSpace;
  textura.anisotropy = 8;

  function dibujarMarca(ctx, marca, x, y, s, ancho) {
    ctx.lineWidth = ancho; ctx.lineCap = 'round';
    if (marca === 'X') {
      ctx.strokeStyle = AZUL; ctx.beginPath();
      ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.stroke();
    } else if (marca === 'O') {
      ctx.strokeStyle = MAGENTA; ctx.beginPath(); ctx.arc(x, y, s, 0, 2 * Math.PI); ctx.stroke();
    }
  }
  function pintarTextura() {
    const L = tex.width / N;
    // en las superficies de cristal el fondo es casi transparente; las marcas y la cuadrícula, opacas
    g.clearRect(0, 0, tex.width, tex.height);
    g.fillStyle = deCristal ? 'rgba(190, 220, 250, 0.24)' : '#f2efe8'; g.fillRect(0, 0, tex.width, tex.height);
    for (let i = 0; i < N * N; i++) {
      const c = i % N, r = Math.floor(i / N);
      const fondo = final && final.celdas && final.celdas.includes(i) ? (deCristal ? 'rgba(243, 210, 122, 0.75)' : ORO)
        : i === sobre && !tablero[i] && !final ? (deCristal ? 'rgba(160, 190, 240, 0.45)' : SUAVE) : null;
      if (fondo) { g.fillStyle = fondo; g.fillRect(c * L, r * L, L, L); }
      dibujarMarca(g, tablero[i], (c + 0.5) * L, (r + 0.5) * L, L * 0.28, L * 0.08);
    }
    g.strokeStyle = deCristal ? 'rgba(27, 27, 27, 0.75)' : TINTA; g.lineWidth = 6;
    for (let k = 0; k <= N; k++) {               // en los bordes, media línea a cada lado del pegado
      g.beginPath(); g.moveTo(k * L, 0); g.lineTo(k * L, tex.height); g.stroke();
      g.beginPath(); g.moveTo(0, k * L); g.lineTo(tex.width, k * L); g.stroke();
    }
    textura.needsUpdate = true;
  }

  /* el tablero: una ventana sobre el plano cubierto de copias del tablero (en Klein y en el plano proyectivo, las
     copias de arriba/abajo o de los lados van reflejadas). En el centro hay un marco fijo de N × N con las flechas de
     los pegados: el dominio fundamental. El plano se arrastra por debajo del marco (cualquier cuadrado así es un
     dominio fundamental); con la rueda o con + y − se acerca o se aleja. Se juega con clic en cualquier copia.
     Doble clic: volver al tablero original. */
  let VISTA = N + 0.7;                           // casillas a lo ancho de la ventana (el zoom)
  const VMIN = N + 0.7, VMAX = 4 * N;
  let M0 = (VISTA - N) / 2;                      // esquina del marco fijo
  let ox = M0, oy = M0;                          // dónde queda la casilla (0, 0) del tablero original
  svg.style.touchAction = 'none';
  function pintarTablero() {
    svg.setAttribute('viewBox', `0 0 ${VISTA} ${VISTA}`);
    svg.innerHTML = '';
    const plano = el('g', {});
    const c0 = Math.floor(-ox) - 1, c1 = Math.ceil(VISTA - ox) + 1, r0 = Math.floor(-oy) - 1, r1 = Math.ceil(VISTA - oy) + 1;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const real = casillaReal(c, r, PG);
      if (!real) continue;                       // del otro lado del borde no hay nada
      const [cr, rr] = real, i = rr * N + cr, x = c + ox, y = r + oy;
      const gana = final && final.celdas && final.celdas.includes(i);
      const fondo = gana ? ORO : i === sobre && !tablero[i] && !final ? SUAVE : '#fff';
      plano.append(el('rect', { x, y, width: 1, height: 1, fill: fondo, stroke: TINTA, 'stroke-width': 0.03 }));
      const m = tablero[i];
      if (m === 'X') plano.append(el('path', { d: `M${x + 0.25} ${y + 0.25}L${x + 0.75} ${y + 0.75}M${x + 0.75} ${y + 0.25}L${x + 0.25} ${y + 0.75}`, stroke: AZUL, 'stroke-width': 0.09, 'stroke-linecap': 'round' }));
      if (m === 'O') plano.append(el('circle', { cx: x + 0.5, cy: y + 0.5, r: 0.26, fill: 'none', stroke: MAGENTA, 'stroke-width': 0.09 }));
    }
    // los bordes de las copias del tablero original (líneas grises)
    for (let k = Math.floor(c0 / N); k <= Math.ceil(c1 / N); k++) if (!PG.borde || k === 0 || k === 1) plano.append(el('line', { x1: k * N + ox, y1: -1, x2: k * N + ox, y2: VISTA + 1, stroke: '#9a9a9a', 'stroke-width': 0.05 }));
    for (let k = Math.floor(r0 / N); k <= Math.ceil(r1 / N); k++) plano.append(el('line', { x1: -1, y1: k * N + oy, x2: VISTA + 1, y2: k * N + oy, stroke: '#9a9a9a', 'stroke-width': 0.05 }));
    // el marco fijo, con las flechas de los pegados
    const marco = el('g', { 'pointer-events': 'none' });
    marco.append(el('rect', { x: M0, y: M0, width: N, height: N, fill: 'none', stroke: TINTA, 'stroke-width': 0.07 }));
    const flecha = (x, y, ang, doble) => {
      const t = el('g', { transform: `translate(${x + M0} ${y + M0}) rotate(${ang})` });
      const punta = dx => el('path', { d: `M${dx - 0.16} -0.14L${dx} 0L${dx - 0.16} 0.14`, fill: 'none', stroke: TINTA, 'stroke-width': 0.07, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      t.append(punta(0.08));
      if (doble) t.append(punta(-0.1));
      marco.append(t);
    };
    if (PG.borde) {                              // izquierda y derecha: borde (línea gruesa, sin flechas)
      for (const x of [0, N]) marco.append(el('line', { x1: x + M0, y1: M0, x2: x + M0, y2: M0 + N, stroke: TINTA, 'stroke-width': 0.2 }));
    } else { flecha(0, N / 2, -90, false); flecha(N, N / 2, PG.horiz ? 90 : -90, false); }   // izquierda y derecha: igual o al revés
    flecha(N / 2, 0, 0, true);                                                      // arriba: hacia la derecha
    flecha(N / 2, N, PG.vert ? 180 : 0, true);                                      // abajo: igual o al revés
    svg.append(plano, marco);
  }
  // el zoom deja quieto el marco: el plano se corre lo mismo que la esquina del marco
  function zoom(f) {
    const nueva = Math.min(VMAX, Math.max(VMIN, VISTA * f)), M1 = (nueva - N) / 2;
    ox += M1 - M0; oy += M1 - M0; VISTA = nueva; M0 = M1;
    pintarTablero();
  }
  svg.addEventListener('wheel', ev => { ev.preventDefault(); ev.stopPropagation(); zoom(Math.exp(ev.deltaY * 0.0015)); }, { passive: false });
  Array.prototype.forEach.call(sl.querySelectorAll('.tq-zoom button'), b => b.addEventListener('click', ev => { ev.stopPropagation(); zoom(b.dataset.z === '+' ? 1 / 1.35 : 1.35); }));
  // arrastrar mueve el tablero; un clic sin arrastrar juega en la casilla (de cualquier copia)
  const enUnidades = ev => { const r = svg.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * VISTA, (ev.clientY - r.top) / r.height * VISTA]; };
  const casillaDe = ev => {
    const [x, y] = enUnidades(ev);
    const real = casillaReal(Math.floor(x - ox), Math.floor(y - oy), PG);
    return real ? real[1] * N + real[0] : -1;
  };
  let arrastre = null;
  svg.addEventListener('pointerdown', ev => {
    arrastre = { x: ev.clientX, y: ev.clientY, u: enUnidades(ev), ox, oy, movio: false };
    svg.setPointerCapture(ev.pointerId);
  });
  svg.addEventListener('pointermove', ev => {
    if (!arrastre) { marcarSobre(casillaDe(ev)); return; }
    if (Math.hypot(ev.clientX - arrastre.x, ev.clientY - arrastre.y) > 4) arrastre.movio = true;
    if (!arrastre.movio) return;
    const [x, y] = enUnidades(ev);
    ox = PG.borde ? arrastre.ox : arrastre.ox + x - arrastre.u[0]; oy = arrastre.oy + y - arrastre.u[1];
    svg.style.cursor = 'grabbing';
    pintarTablero();
  });
  svg.addEventListener('pointerup', ev => {
    if (arrastre && !arrastre.movio) jugar(casillaDe(ev));
    else if (arrastre) {                         // al soltar, el marco queda justo sobre casillas enteras
      ox = M0 + Math.round(ox - M0); oy = M0 + Math.round(oy - M0);
      pintarTablero();
    }
    arrastre = null; svg.style.cursor = '';
  });
  svg.addEventListener('pointerleave', () => { if (!arrastre) marcarSobre(-1); });
  svg.addEventListener('click', ev => ev.stopPropagation());
  svg.addEventListener('dblclick', ev => { ev.stopPropagation(); ox = oy = M0; pintarTablero(); });

  function marcarSobre(i) {
    if (i === sobre) return;
    sobre = i; pintarTablero(); pintarTextura();
  }
  function pintarEstado() {
    const m = x => `<span class="${x.toLowerCase()}">${x}</span>`;
    estadoEl.innerHTML = !final ? `Turno de ${m(turno)}` : final.empate ? 'Empate' : `¡Gana ${m(final.marca)}!`;
  }
  function pintar() { pintarTablero(); pintarTextura(); pintarEstado(); }

  function jugar(i) {
    if (i < 0 || final || tablero[i]) return;
    tablero[i] = turno;
    const linea = LINEAS.find(l => l.every(j => tablero[j] === turno));
    if (linea) final = { marca: turno, celdas: linea };
    else if (tablero.every(x => x)) final = { empate: true };
    turno = turno === 'X' ? 'O' : 'X';
    pintar();
  }
  function nueva() { tablero = new Array(N * N).fill(''); turno = 'X'; final = null; pintar(); }
  sl.querySelector('.tq-otra').addEventListener('click', ev => { ev.stopPropagation(); nueva(); });

  /* la escena */
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setClearColor(0xffffff, 0);
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  escena.add(camara);
  escena.add(new THREE.HemisphereLight(0xffffff, 0xd9d4c8, 1.7));
  const luz = new THREE.DirectionalLight(0xffffff, 1.3);
  luz.position.set(-3, 4, 6); camara.add(luz);
  const geo = new ParametricGeometry(...SUPERFICIES[tipo]);
  let malla;
  if (!deCristal) {
    malla = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: textura, side: THREE.DoubleSide, roughness: 0.8 }));
    malla.rotation.x = -1.0;
    escena.add(malla);
  } else {
    // cristal: reflejos de un cuarto (RoomEnvironment), casi sin rugosidad, con barniz; transparente.
    // Primero las caras de atrás y luego las de adelante, para que la transparencia se ordene bien.
    const pmrem = new THREE.PMREMGenerator(renderer);
    escena.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const cristal = lado => new THREE.MeshPhysicalMaterial({
      map: textura, color: 0xf4f9ff, side: lado, transparent: true, depthWrite: false,
      roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, ior: 1.5,
      specularIntensity: 1, envMapIntensity: 2.2, opacity: 1,
      iridescence: 0.55, iridescenceIOR: 1.35, iridescenceThicknessRange: [200, 600],   // el brillo de colores del cristal
    });
    const atras = new THREE.Mesh(geo, cristal(THREE.BackSide)); atras.renderOrder = 0;
    malla = new THREE.Mesh(geo, cristal(THREE.FrontSide)); malla.renderOrder = 1;
    escena.add(atras, malla);
    malla.userData.ambas = [atras, malla];
  }
  geo.computeBoundingSphere();
  const radio = geo.boundingSphere.radius;
  // la cámara mira al centro de la figura (la botella no está centrada en el origen)
  const centro = geo.boundingSphere.center.clone().applyMatrix4(new THREE.Matrix4().makeRotationX(malla.rotation.x));
  camara.position.set(0, 0.25, 1).setLength(radio / Math.sin(THREE.MathUtils.degToRad(15)) * (deCristal ? 1.12 : 1.02)).add(centro);
  const controles = new OrbitControls(camara, lienzo);
  controles.target.copy(centro);
  controles.enableDamping = true; controles.enablePan = false;
  controles.autoRotate = true; controles.autoRotateSpeed = 0.6;
  controles.addEventListener('start', () => { controles.autoRotate = false; });

  // clic en la superficie: la casilla sale de las coordenadas UV
  const rayo = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const casillaEn = ev => {
    const r = lienzo.getBoundingClientRect();
    ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    rayo.setFromCamera(ndc, camara);
    const hit = rayo.intersectObjects(malla.userData.ambas || [malla])[0];
    if (!hit || !hit.uv) return -1;
    const c = Math.min(N - 1, Math.floor(hit.uv.x * N)), r2 = Math.min(N - 1, Math.floor((1 - hit.uv.y) * N));
    return r2 * N + c;
  };
  let abajo = null;
  lienzo.addEventListener('pointerdown', ev => { abajo = [ev.clientX, ev.clientY]; });
  lienzo.addEventListener('pointerup', ev => {
    if (abajo && Math.hypot(ev.clientX - abajo[0], ev.clientY - abajo[1]) < 5) { const i = casillaEn(ev); if (i >= 0) jugar(i); }
    abajo = null;
  });
  lienzo.addEventListener('pointermove', ev => { if (!abajo) marcarSobre(casillaEn(ev)); });
  lienzo.addEventListener('pointerleave', () => marcarSobre(-1));
  lienzo.addEventListener('click', ev => ev.stopPropagation());

  function ajustar() {
    const r = lienzo.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * (r.width / lienzo.clientWidth || 1)));
    renderer.setSize(lienzo.clientWidth, lienzo.clientHeight, false);
    camara.aspect = lienzo.clientWidth / lienzo.clientHeight; camara.updateProjectionMatrix();
  }
  let corriendo = false;
  const cuadro = () => { if (!corriendo) return; controles.update(); renderer.render(escena, camara); requestAnimationFrame(cuadro); };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; ajustar(); requestAnimationFrame(cuadro); } }
    else corriendo = false;
  };
  window.addEventListener('resize', () => { if (corriendo) ajustar(); });
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });

  nueva();
  activa();
  return { jugar };
}

const laminas = Array.prototype.map.call(document.querySelectorAll('.slide.tq'), lamina);
// para revisar: ?jugadas=0,6,12,… juega esas casillas en cada lámina
{
  const m = /[?&]jugadas=([\d,]+)/.exec(location.search);
  if (m) laminas.forEach(l => m[1].split(',').forEach(i => l.jugar(+i)));
}
