// Un juego al estilo de Euclidea: con regla y compás, construir un triángulo equilátero sobre el segmento AB.
// Herramientas: segmento (Post. 1), recta (Post. 2) y circunferencia (Post. 3). Los cortes entre objetos aparecen
// solos como puntos; un clic cerca de un punto lo toma, uno lejos crea un punto libre.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, at, padre) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (padre) padre.append(e); return e; };
const ANCHO = 1000, ALTO = 640, IMAN = 16, EPS = 0.75;
const LETRAS = 'CDEFGHIJKLMNOPQRSTUVWXYZ';

// cortes entre dos objetos ({tipo: 'seg' | 'recta' | 'circ', a, b} con a, b puntos {x, y})
function enObjeto(o, p) {
  if (o.tipo === 'circ') return true;
  if (o.tipo === 'recta') return true;
  const dx = o.b.x - o.a.x, dy = o.b.y - o.a.y, t = ((p.x - o.a.x) * dx + (p.y - o.a.y) * dy) / (dx * dx + dy * dy);
  return t > -1e-6 && t < 1 + 1e-6;
}
function cortes(o1, o2) {
  let pts = [];
  const radio = o => Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y);
  if (o1.tipo !== 'circ' && o2.tipo !== 'circ') {
    const d1x = o1.b.x - o1.a.x, d1y = o1.b.y - o1.a.y, d2x = o2.b.x - o2.a.x, d2y = o2.b.y - o2.a.y;
    const den = d1x * d2y - d1y * d2x;
    if (Math.abs(den) < 1e-9) return [];
    const t = ((o2.a.x - o1.a.x) * d2y - (o2.a.y - o1.a.y) * d2x) / den;
    pts = [{ x: o1.a.x + t * d1x, y: o1.a.y + t * d1y }];
  } else if (o1.tipo === 'circ' && o2.tipo === 'circ') {
    const r1 = radio(o1), r2 = radio(o2), dx = o2.a.x - o1.a.x, dy = o2.a.y - o1.a.y, d = Math.hypot(dx, dy);
    if (d < 1e-9 || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return [];
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const mx = o1.a.x + a * dx / d, my = o1.a.y + a * dy / d;
    pts = [{ x: mx + h * dy / d, y: my - h * dx / d }, { x: mx - h * dy / d, y: my + h * dx / d }];
  } else {
    const c = o1.tipo === 'circ' ? o1 : o2, l = o1.tipo === 'circ' ? o2 : o1, r = radio(c);
    const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, fx = l.a.x - c.a.x, fy = l.a.y - c.a.y;
    const A = dx * dx + dy * dy, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - r * r, disc = B * B - 4 * A * C;
    if (disc < 0) return [];
    for (const s of [-1, 1]) { const t = (-B + s * Math.sqrt(disc)) / (2 * A); pts.push({ x: l.a.x + t * dx, y: l.a.y + t * dy }); }
  }
  return pts.filter(p => enObjeto(o1, p) && enObjeto(o2, p));
}
// ¿está el punto sobre el objeto (y dentro del segmento)?
function sobre(o, p) {
  if (o.tipo === 'circ') return Math.abs(Math.hypot(p.x - o.a.x, p.y - o.a.y) - Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y)) < EPS;
  const dx = o.b.x - o.a.x, dy = o.b.y - o.a.y, L = Math.hypot(dx, dy);
  return Math.abs((p.x - o.a.x) * dy - (p.y - o.a.y) * dx) / L < EPS && enObjeto(o, p);
}

function lamina(sl) {
  const svg = sl.querySelector('.eu-tablero'), estado = sl.querySelector('.eu-estado');
  const botones = Array.prototype.slice.call(sl.querySelectorAll('.eu-herr'));
  svg.setAttribute('viewBox', `0 0 ${ANCHO} ${ALTO}`);
  const capaTri = el('g', {}, svg), capaObj = el('g', { fill: 'none', 'stroke-linecap': 'round' }, svg);
  const capaVista = el('g', { fill: 'none', stroke: '#2f6fd0', 'stroke-width': 2, 'stroke-dasharray': '6 6', 'pointer-events': 'none' }, svg);
  const capaPts = el('g', {}, svg);

  const A = { x: 390, y: 400, nombre: 'A', dado: true }, B = { x: 610, y: 400, nombre: 'B', dado: true };
  let jugadas, herramienta = 'seg', primero = null, raton = null, listo = null;
  function reiniciar() { jugadas = []; primero = null; listo = null; pintar(); }

  // los puntos: A, B, los libres de cada jugada y todos los cortes; los cortes guardan su nombre por posición
  let nombres = [];
  function objetos() { return jugadas.map(j => j.obj); }
  function puntos() {
    const pts = [A, B];
    const yaEsta = p => pts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.5);
    for (const j of jugadas) for (const p of j.libres) if (!yaEsta(p)) pts.push(p);
    const objs = objetos();
    for (let i = 0; i < objs.length; i++) for (let k = 0; k < i; k++)
      for (const p of cortes(objs[i], objs[k])) {
        if (p.x < -50 || p.x > ANCHO + 50 || p.y < -50 || p.y > ALTO + 50 || yaEsta(p)) continue;
        // el mismo nombre que tenía si ya existía; si no, la siguiente letra
        const viejo = nombres.find(n => Math.hypot(n.x - p.x, n.y - p.y) < 0.5);
        p.nombre = viejo ? viejo.nombre : LETRAS[nombres.length % LETRAS.length];
        if (!viejo) nombres.push({ x: p.x, y: p.y, nombre: p.nombre });
        pts.push(p);
      }
    return pts;
  }
  const masCerca = (pts, q) => {
    let mejor = null, dm = IMAN;
    for (const p of pts) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < dm) { dm = d; mejor = p; } }
    return mejor;
  };

  function dibujarObjeto(o, capa, at) {
    if (o.tipo === 'circ') return el('circle', Object.assign({ cx: o.a.x, cy: o.a.y, r: Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y) }, at), capa);
    let { a, b } = o;
    if (o.tipo === 'recta') {
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy), k = 3000 / L;
      a = { x: a.x - dx * k, y: a.y - dy * k }; b = { x: b.x + dx * k, y: b.y + dy * k };
    }
    return el('line', Object.assign({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }, at), capa);
  }

  function comprobar(pts) {
    const AB = Math.hypot(B.x - A.x, B.y - A.y), objs = objetos();
    for (const C of pts) {
      if (C.dado) continue;
      if (Math.abs(Math.hypot(C.x - A.x, C.y - A.y) - AB) > EPS || Math.abs(Math.hypot(C.x - B.x, C.y - B.y) - AB) > EPS) continue;
      const une = (P, Q) => objs.some(o => o.tipo !== 'circ' && sobre(o, P) && sobre(o, Q));
      if (une(A, C) && une(B, C)) return C;
    }
    return null;
  }

  function pintar() {
    capaTri.innerHTML = ''; capaObj.innerHTML = ''; capaVista.innerHTML = ''; capaPts.innerHTML = '';
    const pts = puntos();
    listo = comprobar(pts);
    if (listo) el('polygon', { points: `${A.x},${A.y} ${B.x},${B.y} ${listo.x},${listo.y}`, fill: 'rgba(243, 210, 122, 0.55)' }, capaTri);
    // el segmento dado
    el('line', { x1: A.x, y1: A.y, x2: B.x, y2: B.y, stroke: '#1b1b1b', 'stroke-width': 4, 'stroke-linecap': 'round' }, capaObj);
    for (const o of objetos()) dibujarObjeto(o, capaObj, { stroke: o.tipo === 'circ' ? '#c0479f' : '#2f6fd0', 'stroke-width': 2.5 });
    // lo que se está trazando
    if (primero && raton) {
      const q = masCerca(pts, raton) || raton;
      if (Math.hypot(q.x - primero.x, q.y - primero.y) > 1) dibujarObjeto({ tipo: herramienta, a: primero, b: q }, capaVista, {});
    }
    const cerca = raton ? masCerca(pts, raton) : null;
    for (const p of pts) {
      const grande = p === cerca || p === primero;
      el('circle', { cx: p.x, cy: p.y, r: grande ? 8 : p.dado ? 6 : 5, fill: p === primero ? '#2f6fd0' : p.dado ? '#1b1b1b' : '#555', stroke: '#fff', 'stroke-width': 1.5 }, capaPts);
      if (p.nombre) {
        const t = el('text', { x: p.x + 10, y: p.y - 10, 'font-size': 24, 'font-style': 'italic', fill: '#1b1b1b', 'font-family': 'LM Roman, Georgia, serif', stroke: '#fff', 'stroke-width': 4, 'paint-order': 'stroke' }, capaPts);
        t.textContent = p.nombre;
      }
    }
    const n = jugadas.length;
    estado.innerHTML = listo
      ? `¡Listo! El triángulo <i>AB${listo.nombre}</i> es equilátero. (${n} jugada${n === 1 ? '' : 's'}; se puede con 4.)`
      : `Jugadas: ${n}`;
    estado.classList.toggle('listo', !!listo);
    botones.forEach(b => b.classList.toggle('activo', b.dataset.herr === herramienta));
  }

  const enTablero = ev => {
    const r = svg.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / r.width * ANCHO, y: (ev.clientY - r.top) / r.height * ALTO };
  };
  svg.addEventListener('pointermove', ev => { raton = enTablero(ev); pintar(); });
  svg.addEventListener('pointerleave', () => { raton = null; pintar(); });
  svg.addEventListener('click', ev => {
    ev.stopPropagation();
    const q = enTablero(ev), pts = puntos(), p = masCerca(pts, q);
    const punto = p || { x: q.x, y: q.y, libre: true };
    if (!primero) { primero = punto; pintar(); return; }
    if (Math.hypot(punto.x - primero.x, punto.y - primero.y) < 1) { primero = null; pintar(); return; }   // otro clic en el mismo: cancela
    const libres = [primero, punto].filter(x => x.libre);
    jugadas.push({ obj: { tipo: herramienta, a: primero, b: punto }, libres });
    primero = null;
    pintar();
  });
  botones.forEach(b => b.addEventListener('click', ev => {
    ev.stopPropagation();
    if (b.dataset.herr) { herramienta = b.dataset.herr; primero = null; }
    if (b.dataset.accion === 'deshacer') { jugadas.pop(); primero = null; }
    if (b.dataset.accion === 'reiniciar') { jugadas = []; nombres = []; primero = null; }
    pintar();
  }));
  // para revisar: ?euclidea=circ:A:B,circ:B:A,seg:A:C,seg:B:C (los puntos por nombre)
  reiniciar();
  const m = /[?&]euclidea=([\w:,]+)/.exec(location.search);
  if (m) for (const j of m[1].split(',')) {
    const [tipo, p, q] = j.split(':'), pts = puntos(), buscar = n => pts.find(x => x.nombre === n);
    if (buscar(p) && buscar(q)) jugadas.push({ obj: { tipo, a: buscar(p), b: buscar(q) }, libres: [] });
  }
  pintar();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.eu'), lamina);
