// El quinto postulado y el axioma de Playfair, animados.
//  · Quinto: dos rectas cortadas por una transversal, con α + β < 180° del lado derecho. Paso 1: se prolongan hasta
//    cortarse. Paso 2: β crece y α + β se acerca a 180°; el corte se va cada vez más lejos.
//  · Playfair: una recta ℓ y un punto P fuera de ella. Paso 1: una recta gira alrededor de P; su corte Q con ℓ se
//    aleja hasta que se vuelve paralela. Paso 2: cualquier otro giro vuelve a cortar a ℓ: la paralela es única.
import { ELL, EME, INCL, P as PC, Q as QC, N, S, proyectar, aPantalla } from './circulos.js';
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, padre) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (padre) padre.append(e); return e; };
const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const rad = g => g * Math.PI / 180;
const TINTA = '#1b1b1b', AZUL = '#2f6fd0', NARANJA = '#e2701b', MAGENTA = '#e01fbf', ROJO = '#d33f33';
const texto = (padre, at, t) => { const e = el('text', Object.assign({ 'font-family': 'LM Roman, Georgia, serif', fill: TINTA, stroke: '#fff', 'stroke-width': 5, 'paint-order': 'stroke' }, at), padre); e.textContent = t; return e; };

// el reloj de los pasos de una lámina (como en las demás): llama a dibujar(paso, segundos desde que empezó)
function reloj(sl, dibujar) {
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  let paso = -1, desde = 0, corriendo = false;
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
    dibujar(paso, congelado ? +congelado[1] : (performance.now() - desde) / 1000);
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; requestAnimationFrame(cuadro); } }
    else corriendo = false;
  };
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  revisar(); dibujar(Math.max(0, paso), 1e9);
  activa();
}

// el corte de las rectas P + s·u y Q + t·v (devuelve s)
function corte(P, u, Q, v) {
  const den = u[0] * v[1] - u[1] * v[0];
  if (Math.abs(den) < 1e-12) return Infinity;
  return ((Q[0] - P[0]) * v[1] - (Q[1] - P[1]) * v[0]) / den;
}
// arco de ángulo con centro C, radio r, entre los ángulos g0 y g1 (grados, en la pantalla: y hacia abajo)
function arco(C, r, g0, g1) {
  const p0 = [C[0] + r * Math.cos(rad(g0)), C[1] + r * Math.sin(rad(g0))], p1 = [C[0] + r * Math.cos(rad(g1)), C[1] + r * Math.sin(rad(g1))];
  return `M${C[0]} ${C[1]}L${p0[0]} ${p0[1]}A${r} ${r} 0 ${Math.abs(g1 - g0) > 180 ? 1 : 0} ${g1 > g0 ? 1 : 0} ${p1[0]} ${p1[1]}Z`;
}

/* ---------- el quinto postulado ---------- */
function quinto(sl) {
  const svg = sl.querySelector('.par-svg');
  svg.setAttribute('viewBox', '0 0 820 600');
  const A = [170, 170], B = [240, 420];
  const dT = Math.atan2(B[1] - A[1], B[0] - A[0]) * 180 / Math.PI;     // la transversal, de A hacia B
  const TH1 = 18, TH2_0 = -18;                                         // las direcciones de las dos rectas
  const alfa = dT - TH1;
  const TH2_1 = TH1 - 0.6;                                             // β casi 180° − α (paralela sería TH2 = TH1)
  const capa = el('g', { fill: 'none', 'stroke-linecap': 'round' }, svg);
  const angA = el('path', { fill: 'rgba(226, 112, 27, 0.25)', stroke: NARANJA, 'stroke-width': 2 }, capa);
  const angB = el('path', { fill: 'rgba(224, 31, 191, 0.2)', stroke: MAGENTA, 'stroke-width': 2 }, capa);
  const trans = el('line', { stroke: '#8a8a8a', 'stroke-width': 3 }, capa);
  const l1 = el('line', { stroke: TINTA, 'stroke-width': 4 }, capa), l2 = el('line', { stroke: TINTA, 'stroke-width': 4 }, capa);
  const P = el('circle', { r: 8, fill: ROJO, opacity: 0 }, svg);
  const lA = texto(svg, { 'font-size': 30, 'font-style': 'italic', fill: NARANJA }, 'α'), lB = texto(svg, { 'font-size': 30, 'font-style': 'italic', fill: MAGENTA }, 'β');
  const suma = texto(svg, { x: 410, y: 560, 'font-size': 34, 'text-anchor': 'middle' }, '');
  const lejos = texto(svg, { x: 800, y: 40, 'font-size': 26, 'text-anchor': 'end', fill: ROJO }, '');
  // trans: más allá de A y de B
  const ext = 80, dt = [Math.cos(rad(dT)), Math.sin(rad(dT))];
  trans.setAttribute('x1', A[0] - dt[0] * ext); trans.setAttribute('y1', A[1] - dt[1] * ext);
  trans.setAttribute('x2', B[0] + dt[0] * ext); trans.setAttribute('y2', B[1] + dt[1] * ext);

  reloj(sl, (paso, s) => {
    const th2 = paso >= 2 ? TH2_0 + (TH2_1 - TH2_0) * suave(lim(s / 5)) : TH2_0;
    const beta = th2 - (dT - 180);
    const u1 = [Math.cos(rad(TH1)), Math.sin(rad(TH1))], u2 = [Math.cos(rad(th2)), Math.sin(rad(th2))];
    const sc = corte(A, u1, B, u2), X = [A[0] + sc * u1[0], A[1] + sc * u1[1]];
    // largo de las rectas: en el paso 0, un pedazo; en el 1, crecen hasta el corte; en el 2, hasta el corte o el borde
    const largo0 = 260, tope = Math.min(sc, 4000);
    const L = paso === 0 ? largo0 : paso === 1 ? largo0 + (tope - largo0) * suave(lim(s / 2.5)) : tope;
    const t2 = corte(B, u2, A, u1), L2 = paso === 0 ? largo0 : Math.max(largo0, Math.min(L * (t2 / sc), 4000));
    l1.setAttribute('x1', A[0] - u1[0] * 70); l1.setAttribute('y1', A[1] - u1[1] * 70);
    l1.setAttribute('x2', A[0] + u1[0] * L); l1.setAttribute('y2', A[1] + u1[1] * L);
    l2.setAttribute('x1', B[0] - u2[0] * 70); l2.setAttribute('y1', B[1] - u2[1] * 70);
    l2.setAttribute('x2', B[0] + u2[0] * L2); l2.setAttribute('y2', B[1] + u2[1] * L2);
    angA.setAttribute('d', arco(A, 48, TH1, dT)); angB.setAttribute('d', arco(B, 48, dT - 180, th2));
    const mA = rad((TH1 + dT) / 2), mB = rad((th2 + dT - 180) / 2);
    lA.setAttribute('x', A[0] + 72 * Math.cos(mA) - 8); lA.setAttribute('y', A[1] + 72 * Math.sin(mA) + 10);
    lB.setAttribute('x', B[0] + 72 * Math.cos(mB) - 8); lB.setAttribute('y', B[1] + 72 * Math.sin(mB) + 10);
    const llego = paso >= 1 && (paso >= 2 || s > 2.5);
    const visible = X[0] < 820 && X[1] > 0 && X[1] < 600;
    P.setAttribute('cx', X[0]); P.setAttribute('cy', X[1]); P.setAttribute('opacity', llego && visible ? 1 : 0);
    suma.textContent = `α + β = ${(alfa + beta).toFixed(1).replace('.', ',')}° < 180°`;
    lejos.textContent = llego && !visible ? `se cortan muy lejos, a ${Math.round(sc / Math.hypot(B[0] - A[0], B[1] - A[1]))} veces AB →` : '';
  });
}

/* ---------- el axioma de Playfair: la recta ℓ, un punto P fuera de ella y la paralela por P (rectas verticales) ---------- */
function playfair(sl) {
  const svg = sl.querySelector('.par-svg');
  svg.setAttribute('viewBox', '0 0 820 600');
  const X = 260, P = [580, 300];
  const capa = el('g', { fill: 'none', 'stroke-linecap': 'round' }, svg);
  const recta = (x, color) => el('line', { x1: x, y1: 10, x2: x, y2: 590, stroke: color, 'stroke-width': 4, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, capa);
  const l = recta(X, TINTA), par = recta(P[0], AZUL);
  const lL = texto(svg, { x: X - 40, y: 570, 'font-size': 34, 'font-style': 'italic' }, 'ℓ');
  const punto = el('circle', { cx: P[0], cy: P[1], r: 9, fill: TINTA }, svg);
  const lP = texto(svg, { x: P[0] + 18, y: P[1] - 14, 'font-size': 34, 'font-style': 'italic' }, 'P');
  reloj(sl, (paso, s) => {
    const dibujo = (e, u) => e.setAttribute('stroke-dashoffset', String(1 - suave(lim(u))));
    dibujo(l, paso === 0 ? s / 1.2 : 1);
    lL.setAttribute('opacity', paso === 0 ? lim(s - 0.8) : 1);
    const vP = paso === 1 ? lim(s * 3) : paso > 1 ? 1 : 0;
    punto.setAttribute('opacity', vP); lP.setAttribute('opacity', vP);
    punto.setAttribute('r', 9 * (paso === 1 ? 0.4 + 0.6 * suave(lim(s * 3)) : 1));
    dibujo(par, paso === 2 ? s / 1.4 : paso > 2 ? 1 : 0);
  });
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.quinto'), quinto);
Array.prototype.forEach.call(document.querySelectorAll('.slide.playfair'), playfair);

/* ---------- las dos negaciones de Playfair: ninguna paralela (esfera) e infinitas (disco de Poincaré) ---------- */
function negaciones(sl) {
  const [izq, der] = sl.querySelectorAll('.neg-svg');
  for (const s of [izq, der]) s.setAttribute('viewBox', '0 0 560 440');
  const trazos = [];
  const trazar = (e, t0, dur) => { e.setAttribute('pathLength', 1); e.setAttribute('stroke-dasharray', '1 1'); trazos.push({ e, t0, dur }); return e; };
  const puntos = [];
  const aparecer = (e, t0) => { puntos.push({ e, t0 }); return e; };

  // las dos figuras en el plano, con «rectas» curvas por un punto P. Una curva con extremos A y B que pasa por P en
  // su mitad es la cuadrática con control 2P − (A + B)/2.
  const P = [390, 220];
  const cuad = (A, B, Q) => [2 * Q[0] - (A[0] + B[0]) / 2, 2 * Q[1] - (A[1] + B[1]) / 2];
  const enCuad = (A, C, B, t) => [(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * C[0] + t * t * B[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * C[1] + t * t * B[1]];
  const camino = (g, A, C, B, color, ancho = 3.5) => el('path', { d: `M${A[0]} ${A[1]}Q${C[0]} ${C[1]} ${B[0]} ${B[1]}`, stroke: color, 'stroke-width': ancho }, g);
  // izquierda: la proyección de frente de círculos máximos de una esfera (src/circulos.js): ℓ y dos curvas por P que la
  // cortan; en el paso 3 esta figura se agranda y resulta estar en una esfera
  {
    const g = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, izq);
    const CX = 280, CY = 220, RR = 205;
    const polilinea = (pts, color, ancho) => proyectar(pts, CX, CY, RR).map(tr => el('polyline', { points: tr.map(q => q.join(',')).join(' '), stroke: color, 'stroke-width': ancho }, g));
    polilinea(ELL, TINTA, 4).forEach(e => trazar(e, 0, 1));
    const [lx, ly] = aPantalla(ELL[340], CX, CY, RR);
    texto(izq, { x: lx - 34, y: ly + 10, 'font-size': 30, 'font-style': 'italic' }, 'ℓ');
    [EME, INCL].forEach((c, k) => polilinea(c, NARANJA, 3.5).forEach(e => trazar(e, 1.8 + k * 0.7, 1.2)));
    for (const [Q, t0] of [[N, 3.0], [S, 3.0], [QC, 3.7]]) { const [x, y] = aPantalla(Q, CX, CY, RR); aparecer(el('circle', { cx: x, cy: y, r: 6, fill: NARANJA }, izq), t0); }
    const [px, py] = aPantalla(PC, CX, CY, RR);
    aparecer(el('circle', { cx: px, cy: py, r: 7, fill: TINTA }, izq), 1.4);
    aparecer(texto(izq, { x: px + 14, y: py - 12, 'font-size': 30, 'font-style': 'italic' }, 'P'), 1.4);
  }
  // derecha: ℓ recta; tres curvas por P que se abren alejándose de ℓ y nunca la tocan
  {
    const g = el('g', { fill: 'none', 'stroke-linecap': 'round' }, der), LX = 170;
    trazar(el('line', { x1: LX, y1: 0, x2: LX, y2: 440, stroke: TINTA, 'stroke-width': 4 }, g), 0, 1);
    texto(der, { x: LX - 36, y: 425, 'font-size': 30, 'font-style': 'italic' }, 'ℓ');
    [[[560, -30], [560, 470]], [[490, -30], [620, 470]], [[620, -30], [490, 470]]].forEach(([A, B], k) => trazar(camino(g, A, cuad(A, B, P), B, AZUL), 1.8 + k * 0.6, 1.1));
  }
  aparecer(el('circle', { cx: P[0], cy: P[1], r: 7, fill: TINTA }, der), 1.4);
  aparecer(texto(der, { x: P[0] + 14, y: P[1] - 12, 'font-size': 30, 'font-style': 'italic' }, 'P'), 1.4);

  reloj(sl, (paso, s) => {
    const t = paso >= 2 ? (paso === 2 ? s : 1e9) : -1;   // las curvas se dibujan en el paso 2 (después de los títulos)
    for (const { e, t0, dur } of trazos) e.setAttribute('stroke-dashoffset', String(1 - suave(lim((t - t0) / dur))));
    for (const { e, t0 } of puntos) e.setAttribute('opacity', t >= t0 ? 1 : 0);
  });
}
Array.prototype.forEach.call(document.querySelectorAll('.slide.negaciones'), negaciones);
