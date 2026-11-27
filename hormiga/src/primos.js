// Elementos IX.20: hay más números primos que cualquier cantidad propuesta. Sin pasos: una animación con regla y
// compás, al estilo de Euclides (los números son segmentos), con el texto apareciendo a su tiempo (data-t en segundos).
// Ejemplo: A = 2, B = 3, C = 5; ED = 30 es el menor número que miden los tres; EF = ED + DF = 31.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, padre) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (padre) padre.append(e); return e; };
const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
const TINTA = '#1b1b1b', NARANJA = '#e2701b', MAGENTA = '#e01fbf', AZUL = '#2f6fd0', VERDE = '#3d9a3a', ROJO = '#d33f33';
const U = 22, X0 = 24, Y_ED = 300, Y_G = 520;
const texto = (padre, at, t) => { const e = el('text', Object.assign({ 'font-family': 'LM Roman, Georgia, serif', fill: TINTA, stroke: '#fff', 'stroke-width': 5, 'paint-order': 'stroke' }, at), padre); e.textContent = t; return e; };

function lamina(sl) {
  const svg = sl.querySelector('.pp-svg');
  svg.setAttribute('viewBox', '0 0 760 600');
  const parrafos = Array.prototype.slice.call(sl.querySelectorAll('[data-t]'));
  const capa = el('g', { 'stroke-linecap': 'round', fill: 'none' }, svg), capaHerr = el('g', {}, svg);

  // la línea de tiempo: cada cosa sabe dibujarse en su fracción u ∈ [0, 1]
  const tl = [];
  const linea = (x1, y1, x2, y2, color, ancho, t0, dur) => {
    const e = el('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': ancho, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1 }, capa);
    tl.push({ t0, dur, f: u => e.setAttribute('stroke-dashoffset', 1 - suave(u)), regla: [x1, y1, x2, y2] });
    return e;
  };
  const aparece = (e, t0, dur = 0.4) => { e.setAttribute('opacity', 0); tl.push({ t0, dur, f: u => e.setAttribute('opacity', u) }); return e; };
  // un salto del compás: patas en x0 y x1 (sobre la recta y), deja una marca en x1
  const salto = (x0, x1, y, color, arriba, t0, dur) => {
    const r = Math.abs(x1 - x0), s = arriba ? -1 : 1, g = 0.28;
    const marca = el('path', { d: `M${x0 + r * Math.cos(g)} ${y + s * r * Math.sin(g)}A${r} ${r} 0 0 ${arriba ? 1 : 0} ${x0 + r * Math.cos(g)} ${y - s * r * Math.sin(g)}`, stroke: color, 'stroke-width': 2.2, opacity: 0 }, capa);
    const tic = el('line', { x1: x1, y1: y - 9, x2: x1, y2: y + 9, stroke: color, 'stroke-width': 3, opacity: 0 }, capa);
    tl.push({ t0, dur, f: u => { marca.setAttribute('opacity', u > 0.5 ? 1 : 0); tic.setAttribute('opacity', u > 0.5 ? 1 : 0); }, compas: [x0, x1, y, arriba] });
  };

  // A, B, C
  const fila = [['A', 2, NARANJA, 70], ['B', 3, MAGENTA, 120], ['C', 5, AZUL, 170]];
  fila.forEach(([n, k, c, y], i) => {
    linea(X0 + 30, y, X0 + 30 + k * U, y, c, 6, 0.3 + i * 0.9, 0.8);
    aparece(texto(svg, { x: X0, y: y + 9, 'font-size': 28, 'font-style': 'italic', fill: c }, n), 0.3 + i * 0.9);
    aparece(texto(svg, { x: X0 + 40 + k * U, y: y + 8, 'font-size': 22, fill: '#7a7a7a' }, `= ${k}`), 0.6 + i * 0.9);
  });
  // ED = 30
  const E = X0, D = X0 + 30 * U, F = D + U;
  linea(E, Y_ED, D, Y_ED, TINTA, 6, 3.3, 1.2);
  aparece(texto(svg, { x: E - 6, y: Y_ED + 40, 'font-size': 28, 'font-style': 'italic' }, 'E'), 3.3);
  aparece(texto(svg, { x: D - 24, y: Y_ED + 40, 'font-size': 28, 'font-style': 'italic' }, 'D'), 4.3);
  // A, B y C miden a ED
  let t = 4.8;
  for (const [, k, c, , arriba] of [['A', 2, NARANJA, 0, true], ['B', 3, MAGENTA, 0, false], ['C', 5, AZUL, 0, true]]) {
    const n = 30 / k, dur = Math.min(0.3, 3.2 / n);
    for (let i = 0; i < n; i++) salto(E + i * k * U, E + (i + 1) * k * U, Y_ED, c, arriba, t + i * dur, dur);
    t += n * dur + 0.3;
  }
  aparece(texto(svg, { x: (E + D) / 2, y: Y_ED - 70, 'font-size': 24, 'text-anchor': 'middle', fill: '#555' }, 'ED = 30: el menor número que miden A, B y C'), 4.8);
  // la unidad DF
  linea(D, Y_ED, F, Y_ED, VERDE, 6, t + 0.2, 0.6);
  aparece(texto(svg, { x: F + 2, y: Y_ED + 40, 'font-size': 28, 'font-style': 'italic' }, 'F'), t + 0.6);
  aparece(texto(svg, { x: D + 2, y: Y_ED - 22, 'font-size': 20, fill: VERDE }, '1'), t + 0.6);
  const tUnidad = t;
  const llave = el('path', { d: `M${E} ${Y_ED + 58}q0 12 12 12H${(E + F) / 2 - 12}q12 0 12 12q0 -12 12 -12H${F - 12}q12 0 12 -12`, stroke: '#555', 'stroke-width': 2 }, capa);
  aparece(llave, tUnidad + 1.2);
  aparece(texto(svg, { x: (E + F) / 2, y: Y_ED + 112, 'font-size': 26, 'text-anchor': 'middle' }, 'EF = 31'), tUnidad + 1.2);
  // si G (un primo que mide a EF) fuera A: mide a ED, pero sobra la unidad DF
  const tG = tUnidad + 6.5;
  aparece(texto(svg, { x: E, y: Y_G - 30, 'font-size': 24, fill: '#555' }, '¿Y si el primo G que mide a EF fuera A?'), tG - 0.6);
  linea(E, Y_G, F, Y_G, '#9a9a9a', 3, tG - 0.6, 0.6);
  for (let i = 0; i < 15; i++) salto(E + i * 2 * U, E + (i + 1) * 2 * U, Y_G, NARANJA, true, tG + i * 0.18, 0.18);
  const sobra = el('line', { x1: D, y1: Y_G, x2: F, y2: Y_G, stroke: ROJO, 'stroke-width': 7 }, capa);
  aparece(sobra, tG + 15 * 0.18 + 0.2);
  aparece(texto(svg, { x: F, y: Y_G + 44, 'font-size': 22, 'text-anchor': 'end', fill: ROJO }, 'mediría a la unidad DF: absurdo'), tG + 15 * 0.18 + 0.4);
  const FIN = tG + 15 * 0.18 + 1;

  // los instrumentos
  const regla = el('rect', { height: 22, rx: 3, fill: 'rgba(47, 111, 208, 0.12)', stroke: 'rgba(47, 111, 208, 0.6)', 'stroke-width': 1.5, opacity: 0 }, capaHerr);
  const compas = el('g', { opacity: 0, 'stroke-linecap': 'round' }, capaHerr);
  const pata1 = el('line', { stroke: '#7a5a2a', 'stroke-width': 4 }, compas), pata2 = el('line', { stroke: '#7a5a2a', 'stroke-width': 4 }, compas);
  const bisagra = el('circle', { r: 7, fill: '#7a5a2a' }, compas);

  function dibujar(s) {
    let herr = null;
    for (const it of tl) {
      const u = lim((s - it.t0) / it.dur);
      it.f(u);
      if (s >= it.t0 && s < it.t0 + it.dur) herr = it;
    }
    regla.setAttribute('opacity', 0); compas.setAttribute('opacity', 0);
    if (herr && herr.regla) {
      const [x1, y1, x2, y2] = herr.regla, L = Math.hypot(x2 - x1, y2 - y1);
      regla.setAttribute('x', -20); regla.setAttribute('y', -30); regla.setAttribute('width', L + 40);
      regla.setAttribute('transform', `translate(${x1} ${y1}) rotate(${Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI})`);
      regla.setAttribute('opacity', 1);
    }
    if (herr && herr.compas) {
      const [x0, x1, y, arriba] = herr.compas, h = Math.max(30, (x1 - x0) * 0.9) * (arriba ? -1 : 1);
      const bx = (x0 + x1) / 2, by = y + h;
      pata1.setAttribute('x1', bx); pata1.setAttribute('y1', by); pata1.setAttribute('x2', x0); pata1.setAttribute('y2', y);
      pata2.setAttribute('x1', bx); pata2.setAttribute('y1', by); pata2.setAttribute('x2', x1); pata2.setAttribute('y2', y);
      bisagra.setAttribute('cx', bx); bisagra.setAttribute('cy', by);
      compas.setAttribute('opacity', 1);
    }
    parrafos.forEach(p => { p.style.opacity = s >= +p.dataset.t ? 1 : 0; });
  }

  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  let inicio = 0, corriendo = false;
  const cuadro = () => {
    if (!corriendo) return;
    const s = congelado ? +congelado[1] : (performance.now() - inicio) / 1000;
    dibujar(s);
    if (s < FIN + 1) requestAnimationFrame(cuadro); else corriendo = false;
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; inicio = performance.now() + 300; dibujar(0); requestAnimationFrame(cuadro); } }
    else { corriendo = false; dibujar(0); }
  };
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  // los tiempos de los párrafos que dependen de la animación
  parrafos.forEach(p => { if (p.dataset.t === 'unidad') p.dataset.t = String(tUnidad); if (p.dataset.t === 'g') p.dataset.t = String(tG - 1.2); if (p.dataset.t === 'fin') p.dataset.t = String(FIN - 0.5); if (p.dataset.t === 'caso1') p.dataset.t = String(tUnidad + 2.5); });
  dibujar(0);
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.primos'), lamina);
