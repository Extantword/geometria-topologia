// El cuadrilátero de Saccheri, paso a paso: el segmento AB (regla); las perpendiculares iguales AD y BC (regla y
// compás); el segmento DC; luego los tres casos para los ángulos de arriba: rectos, obtusos (la cima se ve abombada)
// y agudos (la cima se ve hundida).
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, padre) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (padre) padre.append(e); return e; };
const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const TINTA = '#1b1b1b', VERDE = '#3d9a3a', ROJO = '#d33f33', AZUL = '#2f6fd0', NARANJA = '#e2701b';
const A = [150, 480], B = [570, 480], D = [150, 190], C = [570, 190];
const DUR = [1.2, 3.2, 1.6, 1.0, 1.4, 1.4, 1.0];
const texto = (padre, at, t) => { const e = el('text', Object.assign({ 'font-family': 'LM Roman, Georgia, serif', fill: TINTA, stroke: '#fff', 'stroke-width': 5, 'paint-order': 'stroke' }, at), padre); e.textContent = t; return e; };

function lamina(sl) {
  const svg = sl.querySelector('.sa-svg');
  svg.setAttribute('viewBox', '0 0 720 600');
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  const capa = el('g', { fill: 'none', 'stroke-linecap': 'round' }, svg), capaHerr = el('g', {}, svg), capaL = el('g', {}, svg);
  const trazo = (P, Q, color, ancho) => el('line', { x1: P[0], y1: P[1], x2: Q[0], y2: Q[1], stroke: color, 'stroke-width': ancho, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, capa);
  const ab = trazo(A, B, TINTA, 5), ad = trazo(A, D, TINTA, 5), bc = trazo(B, C, TINTA, 5), dc = trazo(D, C, TINTA, 5);
  // ángulos rectos abajo y las marcas de AD = BC
  const recto = (P, sx, sy, color) => el('path', { d: `M${P[0] + sx * 26} ${P[1]}v${sy * 26}h${-sx * 26}`, stroke: color, 'stroke-width': 2.5 }, capa);
  const rA = recto(A, 1, -1, '#7a7a7a'), rB = recto(B, -1, -1, '#7a7a7a');
  const tic = P => el('line', { x1: P[0] - 12, y1: P[1], x2: P[0] + 12, y2: P[1], stroke: NARANJA, 'stroke-width': 3.5 }, capa);
  const tics = [tic([A[0], (A[1] + D[1]) / 2]), tic([B[0], (B[1] + C[1]) / 2])];
  // la marca del compás: un arco por D y otro por C
  const arcoComp = (P, Q) => { const r = Math.hypot(Q[0] - P[0], Q[1] - P[1]); return el('path', { d: `M${Q[0] - r * Math.sin(0.25)} ${P[1] - r * Math.cos(0.25)}A${r} ${r} 0 0 1 ${Q[0] + r * Math.sin(0.25)} ${P[1] - r * Math.cos(0.25)}`, stroke: '#9a9a9a', 'stroke-width': 1.8 }, capa); };
  const arcD = arcoComp(A, D), arcC = arcoComp(B, C);
  // los ángulos de arriba
  const angulo = (P, sx, color) => el('path', { d: `M${P[0]} ${P[1] + 34}A34 34 0 0 ${sx > 0 ? 0 : 1} ${P[0] + sx * 34} ${P[1]}`, stroke: color, 'stroke-width': 3 }, capa);
  const angD = angulo(D, 1, NARANJA), angC = angulo(C, -1, NARANJA);
  const qD = texto(capaL, { x: D[0] + 40, y: D[1] + 50, 'font-size': 30, fill: NARANJA }, '?'), qC = texto(capaL, { x: C[0] - 58, y: C[1] + 50, 'font-size': 30, fill: NARANJA }, '?');
  // los tres casos: la cima recta con ángulos rectos, abombada (obtusos) o hundida (agudos)
  const rD = recto([D[0], D[1]], 1, 1, VERDE), rC = recto([C[0], C[1]], -1, 1, VERDE);
  const curva = (dy, color) => el('path', { d: `M${D[0]} ${D[1]}Q${(D[0] + C[0]) / 2} ${D[1] + dy} ${C[0]} ${C[1]}`, stroke: color, 'stroke-width': 5, 'stroke-dasharray': '12 9' }, capa);
  const obt = curva(-150, ROJO), agu = curva(130, AZUL);
  const caso = texto(capaL, { x: 360, y: 80, 'font-size': 30, 'text-anchor': 'middle' }, '');
  for (const [P, n, dx, dy] of [[A, 'A', -30, 30], [B, 'B', 14, 30], [C, 'C', 14, -10], [D, 'D', -32, -10]]) {
    const t = texto(capaL, { x: P[0] + dx, y: P[1] + dy, 'font-size': 32, 'font-style': 'italic' }, n);
    t.dataset.letra = n;
  }
  const letras = Array.prototype.slice.call(capaL.querySelectorAll('[data-letra]'));

  // regla y compás
  const regla = el('rect', { height: 24, rx: 3, fill: 'rgba(47, 111, 208, 0.12)', stroke: 'rgba(47, 111, 208, 0.6)', 'stroke-width': 1.5, opacity: 0 }, capaHerr);
  const compas = el('g', { opacity: 0, 'stroke-linecap': 'round' }, capaHerr);
  const p1 = el('line', { stroke: '#7a5a2a', 'stroke-width': 5 }, compas), p2 = el('line', { stroke: '#7a5a2a', 'stroke-width': 5 }, compas), bis = el('circle', { r: 8, fill: '#7a5a2a' }, compas);
  const ponerRegla = (P, Q, u) => {
    const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
    regla.setAttribute('x', -30); regla.setAttribute('y', -28); regla.setAttribute('width', L + 60);
    regla.setAttribute('transform', `translate(${P[0]} ${P[1]}) rotate(${Math.atan2(Q[1] - P[1], Q[0] - P[0]) * 180 / Math.PI})`);
    regla.setAttribute('opacity', u);
  };
  const ponerCompas = (P, Q, u) => {
    const bx = (P[0] + Q[0]) / 2 + 70, by = (P[1] + Q[1]) / 2;
    p1.setAttribute('x1', bx); p1.setAttribute('y1', by); p1.setAttribute('x2', P[0]); p1.setAttribute('y2', P[1]);
    p2.setAttribute('x1', bx); p2.setAttribute('y1', by); p2.setAttribute('x2', Q[0]); p2.setAttribute('y2', Q[1]);
    bis.setAttribute('cx', bx); bis.setAttribute('cy', by);
    compas.setAttribute('opacity', u);
  };

  function dibujar(k, t) {
    const hecho = j => (k > j ? 1 : k === j ? t : 0);
    const dash = (e, u) => e.setAttribute('stroke-dashoffset', String(1 - suave(lim(u))));
    const op = (e, u) => e.setAttribute('opacity', lim(u));
    dash(ab, hecho(0));
    // paso 1: AD (regla), el compás pasa la medida, BC (regla)
    const t1 = hecho(1);
    dash(ad, t1 / 0.3); op(rA, t1 / 0.1); op(arcD, (t1 - 0.3) * 8); op(arcC, (t1 - 0.6) * 8); dash(bc, (t1 - 0.65) / 0.3); op(rB, (t1 - 0.65) * 10);
    tics.forEach(m => op(m, (t1 - 0.95) * 20));
    dash(dc, hecho(2));
    // los ángulos de arriba: aparecen con «?» en el paso 2; desde el 3, uno de los tres casos a la vez
    const enCaso = k >= 3;
    op(angD, enCaso ? 0 : (hecho(2) - 0.6) * 3); op(angC, enCaso ? 0 : (hecho(2) - 0.6) * 3);
    op(qD, enCaso ? 0 : (hecho(2) - 0.6) * 3); op(qC, enCaso ? 0 : (hecho(2) - 0.6) * 3);
    op(rD, k === 3 ? t * 2 : 0); op(rC, k === 3 ? t * 2 : 0);
    op(obt, k === 4 ? t * 2 : 0); op(agu, k === 5 ? t * 2 : k > 5 ? 1 : 0);
    dc.setAttribute('opacity', k >= 4 ? 0.25 : 1);
    caso.textContent = k === 3 ? 'Rectos: vale el quinto postulado' : k === 4 ? 'Obtusos: contradicción' : k >= 5 ? 'Agudos: no logró refutarlo' : '';
    caso.setAttribute('fill', k === 3 ? VERDE : k === 4 ? ROJO : AZUL);
    letras.forEach(e => op(e, e.dataset.letra === 'A' || e.dataset.letra === 'B' ? hecho(0) * 3 : e.dataset.letra === 'D' ? (t1 - 0.25) * 8 : (t1 - 0.9) * 8));
    // los instrumentos mientras trabajan
    regla.setAttribute('opacity', 0); compas.setAttribute('opacity', 0);
    const entra = (u, a, b) => (u > a && u < b ? Math.min(1, (u - a) * 12, (b - u) * 12) : 0);
    if (k === 0 && t < 1) ponerRegla(A, B, entra(t, 0, 1));
    if (k === 1 && t < 1) {
      if (t < 0.3) ponerRegla(A, D, entra(t, 0, 0.3));
      else if (t < 0.65) ponerCompas(A, t < 0.48 ? D : [B[0], D[1]], entra(t, 0.3, 0.65));
      else ponerRegla(B, C, entra(t, 0.65, 0.95));
    }
    if (k === 2 && t < 1) ponerRegla(D, C, entra(t, 0, 1));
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
    dibujar(paso, lim(s / DUR[Math.min(paso, DUR.length - 1)]));
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; requestAnimationFrame(cuadro); } }
    else corriendo = false;
  };
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  revisar(); dibujar(Math.max(0, paso), 1);
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.saccheri'), lamina);
