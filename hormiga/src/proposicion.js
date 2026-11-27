// Proposición I.1: la demostración a la izquierda (un párrafo por paso, en la plantilla) y la construcción con regla y
// compás a la derecha. Cada paso anima lo suyo: el compás traza los círculos, la regla las rectas CA y CB, y luego se
// colorean los lados que la demostración va igualando.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, padre) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (padre) padre.append(e); return e; };
const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));

const R = 210;
const A = [255, 340], B = [255 + R, 340], C = [255 + R / 2, 340 - R * Math.sqrt(3) / 2], D = [255 - R, 340], E = [255 + 2 * R, 340];
const NARANJA = '#e2701b', MAGENTA = '#e01fbf', AZUL = '#2f6fd0', TINTA = '#1b1b1b';
const DUR = [0.8, 0.8, 2.2, 2.2, 2.4, 0.8, 0.8, 1.0, 1.0];

function lamina(sl) {
  const svg = sl.querySelector('.pr-svg');
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));
  svg.setAttribute('viewBox', '0 0 720 600');
  const capaTri = el('g', {}, svg);
  const capa = el('g', { fill: 'none', 'stroke-linecap': 'round' }, svg);
  const capaHerr = el('g', {}, svg), capaLetras = el('g', {}, svg);

  const trazo = (tag, at) => { const e = el(tag, Object.assign({ pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, at), capa); return e; };
  const tri = el('polygon', { points: [A, B, C].map(p => p.join(',')).join(' '), fill: 'rgba(243, 210, 122, 0.6)', opacity: 0 }, capaTri);
  const circA = trazo('circle', { cx: A[0], cy: A[1], r: R, stroke: '#8a8a8a', 'stroke-width': 2 });
  const circB = trazo('circle', { cx: B[0], cy: B[1], r: R, stroke: '#8a8a8a', 'stroke-width': 2 });
  const ab = el('line', { x1: A[0], y1: A[1], x2: B[0], y2: B[1], stroke: TINTA, 'stroke-width': 4, 'stroke-linecap': 'round' }, capa);
  const ca = trazo('line', { x1: C[0], y1: C[1], x2: A[0], y2: A[1], stroke: TINTA, 'stroke-width': 4 });
  const cb = trazo('line', { x1: C[0], y1: C[1], x2: B[0], y2: B[1], stroke: TINTA, 'stroke-width': 4 });
  // las marcas de lados iguales (una rayita en el medio de cada lado)
  const marca = (P, Q) => {
    const mx = (P[0] + Q[0]) / 2, my = (P[1] + Q[1]) / 2, L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), nx = -(Q[1] - P[1]) / L * 12, ny = (Q[0] - P[0]) / L * 12;
    return el('line', { x1: mx - nx, y1: my - ny, x2: mx + nx, y2: my + ny, stroke: AZUL, 'stroke-width': 4, opacity: 0 }, capa);
  };
  const marcas = [marca(A, B), marca(C, A), marca(C, B)];
  const letra = (P, t, dx, dy) => { const e = el('text', { x: P[0] + dx, y: P[1] + dy, 'font-size': 30, 'font-style': 'italic', 'font-family': 'LM Roman, Georgia, serif', fill: TINTA, 'text-anchor': 'middle', stroke: '#fff', 'stroke-width': 5, 'paint-order': 'stroke' }, capaLetras); e.textContent = t; return e; };
  const lA = letra(A, 'A', -16, 30), lB = letra(B, 'B', 16, 30), lC = letra(C, 'C', 0, -16), lD = letra(D, 'D', -22, 10), lE = letra(E, 'E', 22, 10);
  const puntoC = el('circle', { cx: C[0], cy: C[1], r: 6, fill: TINTA }, capaLetras);
  for (const P of [A, B]) el('circle', { cx: P[0], cy: P[1], r: 6, fill: TINTA }, capaLetras);

  // la regla y el compás
  const regla = el('rect', { height: 26, rx: 3, fill: 'rgba(47, 111, 208, 0.12)', stroke: 'rgba(47, 111, 208, 0.6)', 'stroke-width': 1.5, opacity: 0 }, capaHerr);
  const compas = el('g', { opacity: 0, 'stroke-linecap': 'round' }, capaHerr);
  const pata1 = el('line', { stroke: '#7a5a2a', 'stroke-width': 5 }, compas), pata2 = el('line', { stroke: '#7a5a2a', 'stroke-width': 5 }, compas);
  const bisagra = el('circle', { r: 9, fill: '#7a5a2a' }, compas), punta = el('circle', { r: 4, fill: '#e2701b' }, compas), lapiz = el('circle', { r: 5, fill: TINTA }, compas);
  function ponerCompas(c, ang, u) {
    const px = c[0] + R * Math.cos(ang), py = c[1] + R * Math.sin(ang);
    const mx = (c[0] + px) / 2, my = (c[1] + py) / 2, bx = mx - 40, by = my - 90;
    pata1.setAttribute('x1', bx); pata1.setAttribute('y1', by); pata1.setAttribute('x2', c[0]); pata1.setAttribute('y2', c[1]);
    pata2.setAttribute('x1', bx); pata2.setAttribute('y1', by); pata2.setAttribute('x2', px); pata2.setAttribute('y2', py);
    bisagra.setAttribute('cx', bx); bisagra.setAttribute('cy', by);
    punta.setAttribute('cx', c[0]); punta.setAttribute('cy', c[1]); lapiz.setAttribute('cx', px); lapiz.setAttribute('cy', py);
    compas.setAttribute('opacity', u);
  }
  function ponerRegla(P, Q, u) {
    const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]), ang = Math.atan2(Q[1] - P[1], Q[0] - P[0]) * 180 / Math.PI;
    regla.setAttribute('width', L + 80); regla.setAttribute('x', -40); regla.setAttribute('y', -26);
    regla.setAttribute('transform', `translate(${P[0]} ${P[1]}) rotate(${ang})`);
    regla.setAttribute('opacity', u);
  }
  const color = (e, c) => e.setAttribute('stroke', c);

  // el estado de la figura en el paso k, a la fracción t de su animación
  function dibujar(k, t) {
    const hecho = j => (k > j ? 1 : k === j ? t : 0);
    const dash = (e, u) => e.setAttribute('stroke-dashoffset', String(1 - suave(lim(u))));
    dash(circA, hecho(2)); dash(circB, hecho(3));
    // en el paso 4: primero CA y luego CB
    const t4 = hecho(4);
    dash(ca, t4 * 2); dash(cb, t4 * 2 - 1);
    for (const [e, j] of [[lD, 2], [lE, 3], [lC, 4], [puntoC, 4]]) e.setAttribute('opacity', lim(hecho(j) * 3));
    // los instrumentos solo mientras trabajan
    compas.setAttribute('opacity', 0); regla.setAttribute('opacity', 0);
    const entra = u => Math.min(lim(u * 8), lim((1 - u) * 8));
    if (k === 2 && t < 1) ponerCompas(A, 2 * Math.PI * suave(t), entra(t));
    if (k === 3 && t < 1) ponerCompas(B, 2 * Math.PI * suave(t), entra(t));
    if (k === 4 && t < 1) { const u = t < 0.5 ? t * 2 : t * 2 - 1; ponerRegla(C, t < 0.5 ? A : B, entra(u)); }
    // los colores de la demostración
    color(ab, TINTA); color(ca, TINTA); color(cb, TINTA);
    if (k === 5) { color(ab, NARANJA); color(ca, NARANJA); }
    if (k === 6) { color(ab, MAGENTA); color(cb, MAGENTA); }
    if (k >= 7) { color(ab, AZUL); color(ca, AZUL); color(cb, AZUL); }
    marcas.forEach(m => m.setAttribute('opacity', hecho(7)));
    tri.setAttribute('opacity', hecho(8));
  }

  let paso = -1, desde = 0;
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  function revisar() {
    let b = 0;
    pasos.forEach(e => { if (e.classList.contains('on')) b = Math.max(b, +e.dataset.b); });
    if (b === paso) return;
    const anima = b === paso + 1 && sl.classList.contains('active');
    paso = b; desde = anima ? performance.now() : -1e9;
  }
  let corriendo = false;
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

Array.prototype.forEach.call(document.querySelectorAll('.slide.pr'), lamina);
