// El disco de Poincaré: geodésicas con clics (arcos perpendiculares al borde, o diámetros), triángulos, sus ángulos y
// la suma. La geodésica de a a b: con φ(z) = (z − a)/(1 − ā z), que lleva a al centro, es φ⁻¹ del segmento de 0 a φ(b).
// El modelo es conforme: el ángulo en a entre las geodésicas hacia b y hacia c es el ángulo entre φ(b) y φ(c).
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, padre) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (padre) padre.append(e); return e; };
const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));
// los complejos como [re, im]
const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const conj = a => [a[0], -a[1]];
const phi = (a, z) => div([z[0] - a[0], z[1] - a[1]], [1 - mul(conj(a), z)[0], -mul(conj(a), z)[1]]);
const phiInv = (a, w) => div([w[0] + a[0], w[1] + a[1]], [1 + mul(conj(a), w)[0], mul(conj(a), w)[1]]);
function geodesica(a, b, n = 120) {
  const w = phi(a, b);
  return Array.from({ length: n + 1 }, (_, i) => phiInv(a, [w[0] * i / n, w[1] * i / n]));
}
const angulo = (a, b, c) => {
  const u = phi(a, b), v = phi(a, c);
  return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v)))) * 180 / Math.PI;
};

function lamina(sl) {
  const svg = sl.querySelector('.pc-svg'), res = sl.querySelector('.pc-res');
  const RR = 400, C = 420;                                   // radio y centro en el viewBox de 840 × 840
  svg.setAttribute('viewBox', '0 0 840 840');
  const aPix = z => [C + RR * z[0], C - RR * z[1]];
  el('circle', { cx: C, cy: C, r: RR, fill: '#f4f7fc', stroke: '#8a8a8a', 'stroke-width': 4 }, svg);
  const capaEj = el('g', { fill: 'none', stroke: '#9aa6b8', 'stroke-width': 2.5, 'stroke-linecap': 'round' }, svg);
  const capa = el('g', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const capaPts = el('g', {}, svg);
  const linea = (pts, padre, at) => el('polyline', Object.assign({ points: pts.map(z => aPix(z).join(',')).join(' ') }, at), padre);

  // unas geodésicas de ejemplo, como en el pizarrón (se van con «Borrar»): entre dos puntos del borde (ángulos en
  // grados), el arco de la circunferencia ortogonal al borde, de centro (p + q)/(1 + p·q) y radio tan(θ/2); si son
  // opuestos, el diámetro
  const ejemplos = [[160, -15], [182, -8], [80, -50], [212, 268], [52, -75], [22, -20], [140, 125], [102, 18], [235, 330]];
  for (const [g1, g2] of ejemplos) {
    const p1 = [Math.cos(g1 * Math.PI / 180), Math.sin(g1 * Math.PI / 180)], p2 = [Math.cos(g2 * Math.PI / 180), Math.sin(g2 * Math.PI / 180)];
    const c = p1[0] * p2[0] + p1[1] * p2[1];
    let pts;
    if (Math.abs(1 + c) < 1e-6) pts = [p1, p2];
    else {
      // el centro y el radio de la circunferencia ortogonal; el arco va por el lado que queda dentro del disco
      const cc = [(p1[0] + p2[0]) / (1 + c), (p1[1] + p2[1]) / (1 + c)], r = Math.sqrt((1 - c) / (1 + c));
      const a1 = Math.atan2(p1[1] - cc[1], p1[0] - cc[0]);
      let da = Math.atan2(p2[1] - cc[1], p2[0] - cc[0]) - a1;
      while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
      const medio = [cc[0] + r * Math.cos(a1 + da / 2), cc[1] + r * Math.sin(a1 + da / 2)];
      if (Math.hypot(...medio) > 1) da -= Math.sign(da) * 2 * Math.PI;
      pts = Array.from({ length: 121 }, (_, k) => [cc[0] + r * Math.cos(a1 + da * k / 120), cc[1] + r * Math.sin(a1 + da * k / 120)]);
    }
    const d = 'M' + pts.map(q => aPix(q).join(' ')).join('L');
    el('path', { d, pathLength: 1, 'stroke-dasharray': '1 1', 'stroke-dashoffset': 1, class: 'pc-ej' }, capaEj);
  }

  const puntos = [], pares = [];
  let pendiente = null;
  function redibujar() {
    capa.innerHTML = ''; capaPts.innerHTML = '';
    const ahora = performance.now();
    for (const par of pares) {
      const u = suave(lim((ahora - par.t0) / 900)), pts = geodesica(par[0], par[1]), n = Math.max(1, Math.round(120 * u));
      linea(pts.slice(0, n + 1), capa, { stroke: '#2f6fd0', 'stroke-width': 4 });
    }
    // los triángulos ya dibujados: los ángulos en cada vértice y la suma
    const une = (a, b) => pares.some(par => ((par[0] === a && par[1] === b) || (par[0] === b && par[1] === a)) && ahora - par.t0 > 900);
    const textos = [];
    for (let i = 0; i < puntos.length; i++) for (let j = i + 1; j < puntos.length; j++) for (let k = j + 1; k < puntos.length; k++) {
      const [A, B, Cc] = [puntos[i], puntos[j], puntos[k]];
      if (!(une(A, B) && une(B, Cc) && une(Cc, A))) continue;
      const angs = [[A, B, Cc], [B, Cc, A], [Cc, A, B]].map(([X, Y, Z]) => [X, Y, Z, angulo(X, Y, Z)]);
      const suma = angs.reduce((s, x) => s + x[3], 0);
      textos.push(`${angs.map(x => x[3].toFixed(0) + '°').join(' + ')} = <b>${suma.toFixed(0)}°</b> <span class="dim">(menos de 180°)</span>`);
      for (const [X, Y, Z, a] of angs) {
        // la etiqueta, un poco hacia adentro del ángulo (en la bisectriz, llevada de vuelta desde el centro)
        const u = phi(X, Y), v = phi(X, Z), nu = Math.hypot(...u), nv = Math.hypot(...v);
        const bis = [u[0] / nu + v[0] / nv, u[1] / nu + v[1] / nv], nb = Math.hypot(...bis) || 1;
        const q = aPix(phiInv(X, [bis[0] / nb * 0.12, bis[1] / nb * 0.12]));
        const t = el('text', { x: q[0], y: q[1], 'font-size': 26, 'font-weight': 'bold', fill: '#e2701b', 'text-anchor': 'middle', 'dominant-baseline': 'middle', stroke: '#fff', 'stroke-width': 5, 'paint-order': 'stroke', 'font-family': 'LM Roman, Georgia, serif' }, capaPts);
        t.textContent = a.toFixed(0) + '°';
      }
    }
    for (const p of puntos) { const [x, y] = aPix(p); el('circle', { cx: x, cy: y, r: 8, fill: p === pendiente ? '#e2701b' : '#1d3b63', stroke: '#fff', 'stroke-width': 2 }, capaPts); }
    res.innerHTML = textos.map(x => `<p>${x}</p>`).join('');
  }
  function elegir(z) {
    const cerca = puntos.find(p => Math.hypot(...aPix(p).map((x, i) => x - aPix(z)[i])) < 14);
    const p = cerca || z;
    if (!cerca) puntos.push(p);
    if (!pendiente) pendiente = p;
    else if (pendiente !== p) { const par = [pendiente, p]; par.t0 = performance.now(); pares.push(par); pendiente = null; }
    redibujar();
  }
  svg.addEventListener('click', ev => {
    ev.stopPropagation();
    const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * 840, y = (ev.clientY - r.top) / r.height * 840;
    const z = [(x - C) / RR, (C - y) / RR];
    if (Math.hypot(...z) < 0.985) elegir(z);
  });
  sl.querySelector('.pc-borrar').addEventListener('click', ev => {
    ev.stopPropagation(); puntos.length = 0; pares.length = 0; pendiente = null; capaEj.innerHTML = ''; redibujar();
  });
  // para revisar: ?disco=x,y|x,y|… elige esos puntos en orden, ya dibujados
  {
    const m = /[?&]disco=([-\d.,|]+)/.exec(location.search);
    if (m) { for (const q of m[1].split('|')) elegir(q.split(',').map(Number)); pares.forEach(par => { par.t0 = -1e9; }); redibujar(); }
  }

  // las geodésicas de ejemplo se dibujan al entrar; las nuevas, con animación
  let corriendo = false, desde = 0;
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  const cuadro = () => {
    if (!corriendo) return;
    const s = congelado ? +congelado[1] : (performance.now() - desde) / 1000;
    Array.prototype.forEach.call(capaEj.querySelectorAll('.pc-ej'), (e, k) => e.setAttribute('stroke-dashoffset', String(1 - suave(lim((s - 0.3 - k * 0.25) / 0.9)))));
    if (pares.some(par => performance.now() - par.t0 < 1000)) redibujar();
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; desde = performance.now(); requestAnimationFrame(cuadro); } }
    else corriendo = false;
  };
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.poincare'), lamina);
