// Portada «Geometría»: las letras se construyen con regla y compás. Cada letra es una lista de segmentos (regla) y
// arcos de circunferencia (compás), en unidades donde las mayúsculas miden 10 de alto (y hacia arriba). Cada trazo:
// aparece el instrumento, deja su construcción en gris (la recta prolongada o la circunferencia entera) y la tinta
// recorre el trazo.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, padre) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (padre) padre.append(e); return e; };
const suave = t => t * t * (3 - 2 * t);
const lim = t => Math.min(1, Math.max(0, t));

// ['l', x0, y0, x1, y1] o ['a', cx, cy, r, ángulo inicial, ángulo final] (grados, contra reloj si crece)
const LETRAS = [
  { ancho: 10, trazos: [['a', 5, 5, 5, 40, 360], ['l', 10, 5, 5.5, 5]] },                                         // G
  { ancho: 7, trazos: [['l', 0, 0, 0, 10], ['l', 0, 10, 7, 10], ['l', 0, 5, 5.5, 5], ['l', 0, 0, 7, 0]] },          // E
  { ancho: 10, trazos: [['a', 5, 5, 5, 90, 450]] },                                                                // O
  { ancho: 10, trazos: [['l', 0, 0, 0, 10], ['l', 0, 10, 5, 3.5], ['l', 5, 3.5, 10, 10], ['l', 10, 10, 10, 0]] },  // M
  { ancho: 7, trazos: [['l', 0, 0, 0, 10], ['l', 0, 10, 7, 10], ['l', 0, 5, 5.5, 5], ['l', 0, 0, 7, 0]] },          // E
  { ancho: 8, trazos: [['l', 0, 10, 8, 10], ['l', 4, 10, 4, 0]] },                                                 // T
  { ancho: 8, trazos: [['l', 0, 0, 0, 10], ['l', 0, 10, 4.5, 10], ['a', 4.5, 7.5, 2.5, 90, -90], ['l', 4.5, 5, 0, 5], ['l', 4, 5, 8, 0]] },   // R
  { ancho: 2, trazos: [['l', 1, 0, 1, 10], ['l', 0.8, 11.2, 2.8, 13.4]] },                                         // Í
  { ancho: 10, trazos: [['l', 0, 0, 5, 10], ['l', 5, 10, 10, 0], ['l', 2, 4, 8, 4]] },                             // A
];
const HUECO = 3;

function lamina(sl) {
  const svg = sl.querySelector('.geo-svg');
  // todos los trazos en orden, ya corridos a su lugar; y = −y para el SVG
  const trazos = [];
  let x0 = 0;
  LETRAS.forEach((L, li) => {
    for (const t of L.trazos) { const q = t[0] === 'l' ? ['l', t[1] + x0, -t[2], t[3] + x0, -t[4]] : ['a', t[1] + x0, -t[2], t[3], t[4], t[5]]; q.letra = li; trazos.push(q); }
    x0 += L.ancho + HUECO;
  });
  const ancho = x0 - HUECO;
  svg.setAttribute('viewBox', `${-3} ${-16} ${ancho + 6} 21`);

  const capaCons = el('g', { fill: 'none', stroke: '#b3b3b3', 'stroke-width': 0.1 }, svg);
  const capaTinta = el('g', { fill: 'none', stroke: '#1b1b1b', 'stroke-width': 0.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, svg);
  const capaHerr = el('g', {}, svg);

  // cada trazo: su construcción, su tinta y cuánto dura
  const piezas = trazos.map(t => {
    let cons, tinta, largo;
    if (t[0] === 'l') {
      const [, a, b, c, d] = t, dx = c - a, dy = d - b, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, e = 1.6;
      cons = el('line', { x1: a - ux * e, y1: b - uy * e, x2: c + ux * e, y2: d + uy * e }, capaCons);
      tinta = el('line', { x1: a, y1: b, x2: c, y2: d }, capaTinta);
      largo = L;
    } else {
      const [, cx, cy, r, g0, g1] = t;
      cons = el('circle', { cx, cy, r }, capaCons);
      // el arco como polilínea (y hacia abajo: el ángulo va con signo cambiado)
      const n = 64, pts = [];
      for (let i = 0; i <= n; i++) { const g = (g0 + (g1 - g0) * i / n) * Math.PI / 180; pts.push(`${cx + r * Math.cos(g)},${cy - r * Math.sin(g)}`); }
      tinta = el('polyline', { points: pts.join(' ') }, capaTinta);
      largo = Math.abs(g1 - g0) * Math.PI / 180 * r;
    }
    tinta.setAttribute('pathLength', 1);
    tinta.style.strokeDasharray = '1 1';
    return { t, cons, tinta, dur: (t[0] === 'l' ? 0.45 : 0.7) + largo * 0.06 };
  });
  // todas las letras a la vez: cada una lleva su propia secuencia de trazos
  let total = 0;
  const reloj = LETRAS.map(() => 0);
  for (const p of piezas) { p.desde = reloj[p.t.letra]; reloj[p.t.letra] += p.dur + 0.15; total = Math.max(total, reloj[p.t.letra]); }

  // los instrumentos de cada letra: una regla (rectángulo translúcido a lo largo del segmento) y un compás (dos patas
  // y la bisagra)
  function instrumentos() {
    const regla = el('g', { opacity: 0 }, capaHerr);
    const reglaCuerpo = el('rect', { x: 0, y: -0.9, width: 1, height: 0.9, fill: 'rgba(47, 111, 208, 0.12)', stroke: 'rgba(47, 111, 208, 0.55)', 'stroke-width': 0.06 }, regla);
    const marcas = el('g', { stroke: 'rgba(47, 111, 208, 0.5)', 'stroke-width': 0.04 }, regla);
    const compas = el('g', { opacity: 0, fill: 'none', 'stroke-linecap': 'round' }, capaHerr);
    const pata1 = el('line', { stroke: '#7a5a2a', 'stroke-width': 0.22 }, compas);
    const pata2 = el('line', { stroke: '#7a5a2a', 'stroke-width': 0.22 }, compas);
    const bisagra = el('circle', { r: 0.45, fill: '#7a5a2a' }, compas);
    const centro = el('circle', { r: 0.18, fill: '#e2701b' }, compas);
    const lapiz = el('circle', { r: 0.2, fill: '#1b1b1b' }, compas);
    return {
      ocultar() { regla.setAttribute('opacity', 0); compas.setAttribute('opacity', 0); },
      ponerRegla(t, u) {
        const [, a, b, c, d] = t, L = Math.hypot(c - a, d - b), ang = Math.atan2(d - b, c - a) * 180 / Math.PI, e = 2.2;
        regla.setAttribute('transform', `translate(${a} ${b}) rotate(${ang}) translate(${-e} 0)`);
        reglaCuerpo.setAttribute('width', L + 2 * e);
        if (!marcas.childNodes.length || marcas.dataset.L !== String(L)) {
          marcas.innerHTML = ''; marcas.dataset.L = String(L);
          for (let k = 0; k <= L + 2 * e; k += 0.5) el('line', { x1: k, y1: -0.9, x2: k, y2: k % 2 === 0 ? -0.45 : -0.65 }, marcas);
        }
        regla.setAttribute('opacity', u);
      },
      ponerCompas(t, ang, u) {
        const [, cx, cy, r] = t, g = ang * Math.PI / 180;
        const px = cx + r * Math.cos(g), py = cy - r * Math.sin(g);
        // la bisagra, por encima del punto medio (en la vista desde arriba el compás se ve como una V)
        const mx = (cx + px) / 2, my = (cy + py) / 2, h = Math.max(1.6, r * 0.7);
        const nx = -(py - cy) / r, ny = (px - cx) / r;
        const bx = mx + nx * h * 0.35, by = my + ny * h * 0.35 - h * 0.6;
        pata1.setAttribute('x1', bx); pata1.setAttribute('y1', by); pata1.setAttribute('x2', cx); pata1.setAttribute('y2', cy);
        pata2.setAttribute('x1', bx); pata2.setAttribute('y1', by); pata2.setAttribute('x2', px); pata2.setAttribute('y2', py);
        bisagra.setAttribute('cx', bx); bisagra.setAttribute('cy', by);
        centro.setAttribute('cx', cx); centro.setAttribute('cy', cy);
        lapiz.setAttribute('cx', px); lapiz.setAttribute('cy', py);
        compas.setAttribute('opacity', u);
      },
    };
  }
  const herr = LETRAS.map(instrumentos);

  // el tiempo s (segundos desde que se ve la lámina) da todo el dibujo
  function dibujar(s) {
    const activa = LETRAS.map(() => null);
    for (const p of piezas) {
      const u = (s - p.desde) / p.dur;
      // la construcción aparece un poco antes que la tinta y al final queda tenue
      p.cons.setAttribute('opacity', lim((s - p.desde + 0.1) / 0.2) * (s > total + 0.5 ? 1 - 0.6 * lim((s - total - 0.5) / 1.5) : 1));
      p.tinta.style.strokeDashoffset = String(1 - suave(lim(u)));
      if (u > -0.05 && u < 1.1) activa[p.t.letra] = { p, u: lim(u) };
    }
    activa.forEach((a, li) => {
      const H = herr[li];
      H.ocultar();
      if (!a) return;
      const { p, u } = a, entra = lim((s - p.desde + 0.05) / 0.12), sale = 1 - lim((s - p.desde - p.dur) / 0.12);
      if (p.t[0] === 'l') H.ponerRegla(p.t, Math.min(entra, sale));
      else H.ponerCompas(p.t, p.t[4] + (p.t[5] - p.t[4]) * suave(u), Math.min(entra, sale));
    });
  }

  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  let inicio = 0, corriendo = false;
  const cuadro = () => {
    if (!corriendo) return;
    const s = congelado ? +congelado[1] : (performance.now() - inicio) / 1000;
    dibujar(s);
    if (s < total + 3) requestAnimationFrame(cuadro); else corriendo = false;
  };
  const activa = () => {
    if (sl.classList.contains('active')) {
      if (!corriendo) { corriendo = true; inicio = performance.now() + 350; dibujar(0); requestAnimationFrame(cuadro); }
    } else { corriendo = false; dibujar(0); }
  };
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  dibujar(0);
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.geo'), lamina);
