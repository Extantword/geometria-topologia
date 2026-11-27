// K_n encajado en una superficie de género g ≥ 1 «honesta»: una placa redondeada con g agujeros
// (para g = 1, un toro de revolución).
//
// La placa es {(x, y, z) : (x, y) ∈ Ω, |z| ≤ alto(x, y)}, con Ω = disco unidad menos g discos (p_c, R_c).
// El alto es w en el centro y baja como un cuarto de círculo de radio w en un collar de ancho w junto a cada
// borde; así la cara de arriba y la de abajo se juntan con tangente vertical en el borde exterior y en cada agujero.
//
// Construcción:
//   1. Los g ciclos de corte (encaje.js) dejan una esfera con 2g agujeros L_c, R_c.
//   2. Una curva (el «borde exterior») separa los agujeros L de los R: queda la cara de arriba A (con los L)
//      y la de abajo B (con los R), cada una un disco con g agujeros.
//   3. Cada cara se dibuja con Tutte: los cruces con el borde exterior van al círculo unidad con los mismos
//      ángulos en A y en B, y los centros de los agujeros se fijan en p_c (los mismos en A y en B).
//      Después se relaja sin crear cruces.
//   4. Cada centro se infla hasta el círculo del agujero (homeomorfismo del disco perforado sobre un anillo).
//   5. Abajo, en un anillo alrededor de cada agujero, se giran los ángulos (otro homeomorfismo) para que cada
//      arista salga por abajo justo donde entró por arriba; las que cruzan bajan por la pared del agujero.
//   6. Todo se sube a la superficie, un poco afuera en la dirección normal.
import { buscarCiclos, mapaCortado, resolver, cruzan, dSeg, azar, caras } from './encaje.js';

/* ---------- la forma ---------- */
export function forma(g) {
  if (g === 1) return { huecos: [{ p: [0, 0], R: 0.32 }], w: 0.34, D: [0.95] };
  if (g === 2) return { huecos: [{ p: [-0.45, 0], R: 0.24 }, { p: [0.45, 0], R: 0.24 }], w: 0.15, D: [0.43, 0.43] };
  const rad = g === 3 ? 0.48 : 0.5, huecos = [];
  for (let c = 0; c < g; c++) {
    const t = Math.PI / 2 + 2 * Math.PI * c / g;
    huecos.push({ p: [rad * Math.cos(t), rad * Math.sin(t)], R: g === 3 ? 0.2 : 0.17 });
  }
  const sep = 2 * rad * Math.sin(Math.PI / g);
  return { huecos, w: g === 3 ? 0.12 : 0.11, D: huecos.map(() => Math.min(0.48 * sep, 0.47)) };
}

/* ---------- 2. el borde exterior ---------- */
function partir(mapa, rnd) {
  const N = mapa.nodos.length;
  const vec = Array.from({ length: N }, () => []);
  mapa.aristas.forEach(e => { vec[e.a].push(e.b); vec[e.b].push(e.a); });
  const ladoDe = new Array(N).fill(-1);            // 0: arriba (A), 1: abajo (B)
  mapa.huecos.forEach(h => {
    [h.hL, ...h.L].forEach(a => { ladoDe[a] = 0; });
    [h.hR, ...h.R].forEach(a => { ladoDe[a] = 1; });
  });
  // BFS desde los dos lados a la vez, con desempates al azar
  let frente = ladoDe.map((l, a) => (l >= 0 ? a : -1)).filter(a => a >= 0);
  while (frente.length) {
    frente.sort(() => rnd() - 0.5);
    const sig = [];
    for (const a of frente) for (const b of vec[a].slice().sort(() => rnd() - 0.5)) {
      if (ladoDe[b] >= 0) continue;
      ladoDe[b] = ladoDe[a]; sig.push(b);
    }
    frente = sig;
  }
  // los pedazos de un lado sin agujeros se pasan al otro
  const fijos = new Set(mapa.huecos.flatMap(h => [h.hL, h.hR, ...h.L, ...h.R]));
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    const comp = new Array(N).fill(-1);
    let k = 0;
    for (let a = 0; a < N; a++) {
      if (comp[a] >= 0) continue;
      const pila = [a]; comp[a] = k;
      while (pila.length) { const x = pila.pop(); for (const y of vec[x]) if (comp[y] < 0 && ladoDe[y] === ladoDe[x]) { comp[y] = k; pila.push(y); } }
      k++;
    }
    const conFijos = new Set([...fijos].map(a => comp[a]));
    let cambio = false;
    for (let a = 0; a < N; a++) if (!conFijos.has(comp[a])) { ladoDe[a] = 1 - ladoDe[a]; cambio = true; }
    const porLado = [new Set(), new Set()];
    for (let a = 0; a < N; a++) porLado[ladoDe[a]].add(comp[a]);
    if (!cambio) return porLado[0].size === 1 && porLado[1].size === 1 ? ladoDe : null;
  }
  return null;
}

// el orden de las aristas cortadas a lo largo del borde (recorriendo las caras: cada una tiene 0 o 2)
function ordenBorde(mapa, ladoDe) {
  const ext = new Map();                            // clave → [a, b]
  mapa.aristas.forEach(e => { ext.set(e.k, [e.a, e.b]); });
  const corta = k => { const [a, b] = ext.get(k); return ladoDe[a] !== ladoDe[b]; };
  const ocur = new Map();                           // clave → [[cara, posición], …]
  mapa.carasK.forEach((ks, f) => ks.forEach((k, i) => { if (corta(k)) { if (!ocur.has(k)) ocur.set(k, []); ocur.get(k).push([f, i]); } }));
  for (const ks of mapa.carasK) if (ks.filter(corta).length !== 0 && ks.filter(corta).length !== 2) return null;
  if (!ocur.size) return null;
  const k0 = ocur.keys().next().value, orden = [k0];
  let k = k0, [f, i] = ocur.get(k0)[1];
  for (let paso = 0; paso < ocur.size + 2; paso++) {
    const ks = mapa.carasK[f];
    const j = ks.findIndex((x, t) => t !== i && corta(x));
    const k2 = ks[j];
    if (k2 === k0) break;
    orden.push(k2);
    const otra = ocur.get(k2).find(([f2, i2]) => !(f2 === f && i2 === j));
    [f, i] = otra; k = k2;
  }
  return orden.length === ocur.size && orden.length >= 3 ? orden.map(k => ({ k, ext: ext.get(k) })) : null;
}

/* ---------- 3. el dibujo de una cara ---------- */
// nodos de la cara: los del mapa que quedan de ese lado y un punto por cada cruce con el borde
function cara(mapa, ladoDe, lado, borde) {
  const id = new Map(), nodos = [];
  mapa.nodos.forEach((nd, a) => { if (ladoDe[a] === lado) { id.set(a, nodos.length); nodos.push({ ...nd, orig: a }); } });
  const bordeIds = borde.map((b, i) => { id.set('r' + i, nodos.length); nodos.push({ tipo: 'borde', i }); return nodos.length - 1; });
  const aristas = [];
  mapa.aristas.forEach(e => {
    if (ladoDe[e.a] === lado && ladoDe[e.b] === lado) aristas.push({ a: id.get(e.a), b: id.get(e.b), k: e.k });
  });
  borde.forEach((b, i) => {
    const [x, y] = b.ext, adentro = ladoDe[x] === lado ? x : y;
    aristas.push({ a: id.get(adentro), b: bordeIds[i], k: 'c' + b.k });
    aristas.push({ a: bordeIds[i], b: bordeIds[(i + 1) % borde.length], k: 'o' + i });
  });
  // rotaciones (para triangular las caras antes de Tutte): las del mapa, con las aristas que cruzan el borde
  // cambiadas por la que va a su punto del borde; en un punto del borde, una de las dos orientaciones posibles
  const lados = new Map(mapa.aristas.map(e => [e.k, [e.a, e.b]]));
  const rot = nodos.map(nd => nd.tipo === 'borde' ? null : mapa.rotN[nd.orig].map(k => {
    const [x, y] = lados.get(k);
    return ladoDe[x] === lado && ladoDe[y] === lado ? k : 'c' + k;
  }));
  const m = borde.length;
  let mejorT = null;
  for (const sentido of [0, 1]) {
    bordeIds.forEach((a, i) => {
      const r = ['c' + borde[i].k, 'o' + i, 'o' + ((i - 1 + m) % m)];
      rot[a] = sentido ? [r[0], r[2], r[1]] : r;
    });
    const t = trazarCaras(rot);
    if (t && nodos.length - aristas.length + t.length === 2) { mejorT = t; break; }
  }
  // un nodo auxiliar en cada cara (salvo la exterior, la del borde), unido a todas sus esquinas
  const extra = [];
  if (mejorT) mejorT.forEach(f => {
    if (f.claves.every(k => k[0] === 'o')) return;
    const d = nodos.length + extra.length;
    extra.push(f.nodos.map(a => ({ a: d, b: a, k: 'aux' })));
  });
  return { nodos, aristas, id, bordeIds, auxiliares: extra };
}

function trazarCaras(rot) {
  const ex = new Map();
  rot.forEach((r, a) => r.forEach((k, j) => { if (!ex.has(k)) ex.set(k, []); ex.get(k).push([a, j]); }));
  for (const v of ex.values()) if (v.length !== 2) return null;
  const otro = (a, j) => { const v = ex.get(rot[a][j]); return v[0][0] === a && v[0][1] === j ? v[1] : v[0]; };
  const vista = rot.map(r => r.map(() => false)), caras = [];
  rot.forEach((r, a) => r.forEach((_, j) => {
    if (vista[a][j]) return;
    const f = { nodos: [], claves: [] };
    let x = a, y = j;
    while (!vista[x][y]) {
      vista[x][y] = true; f.nodos.push(x); f.claves.push(rot[x][y]);
      const [b, jb] = otro(x, y);
      x = b; y = (jb - 1 + rot[b].length) % rot[b].length;
    }
    caras.push(f);
  }));
  return caras;
}

function tutte(c0, fijos) {
  // con las caras trianguladas por los nodos auxiliares (que después se descartan)
  const nAux = c0.auxiliares.length;
  const c = { nodos: c0.nodos.concat(c0.auxiliares.map(() => ({ tipo: 'aux' }))), aristas: c0.aristas.concat(...c0.auxiliares) };
  const N = c.nodos.length, pos = new Array(N), libres = [], idx = new Map();
  for (let a = 0; a < N; a++) if (fijos.has(a)) pos[a] = fijos.get(a); else { idx.set(a, libres.length); libres.push(a); }
  const m = libres.length;
  const A = Array.from({ length: m }, () => new Float64Array(m)), bx = new Array(m).fill(0), by = new Array(m).fill(0);
  for (const e of c.aristas) {
    const w = e.k[0] === 's' ? 0.35 : 1;
    for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) {
      if (fijos.has(p)) continue;
      const i = idx.get(p);
      A[i][i] += w;
      if (fijos.has(q)) { bx[i] += w * pos[q][0]; by[i] += w * pos[q][1]; } else A[i][idx.get(q)] -= w;
    }
  }
  const A2 = A.map(r => Float64Array.from(r)), xs = resolver(A, bx), ys = resolver(A2, by);
  libres.forEach((a, i) => { pos[a] = [xs[i], ys[i]]; });
  return pos.slice(0, N - nAux);
}

function sinCruces(aristas, pos) {
  for (let i = 0; i < aristas.length; i++) for (let j = i + 1; j < aristas.length; j++) {
    const e = aristas[i], f = aristas[j];
    if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
    if (cruzan(pos[e.a], pos[e.b], pos[f.a], pos[f.b])) return false;
  }
  for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++)
    if (Math.hypot(pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]) < 1e-5) return false;
  return true;
}
function holgura(aristas, pos) {
  let m = Infinity;
  pos.forEach((p, a) => { for (const e of aristas) if (e.a !== a && e.b !== a && e.k[0] !== 'o' && e.k[0] !== 'b') m = Math.min(m, dSeg(p, pos[e.a], pos[e.b])); });
  return m;
}

// relajación: todos a la vez, cada uno a lo más ¼ de su holgura; el borde y los centros quedan fijos
function relajar(c, pos, fijos, iters, objetivos = new Map()) {
  const N = pos.length;
  const A = c.aristas.filter(e => e.k[0] !== 'b' && e.k[0] !== 'o');
  const vec = Array.from({ length: N }, () => []);
  A.forEach((e, i) => { vec[e.a].push(i); vec[e.b].push(i); });
  const tipo = a => c.nodos[a].tipo;
  const esCentro = a => tipo(a) === 'hL' || tipo(a) === 'hR';
  const radio = a => (esCentro(a) ? 2.4 : tipo(a) === 'v' ? 1.4 : 0.7);
  const L0 = Math.sqrt(Math.PI / N) * 0.9;
  const cerca = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-18;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    const q = [a[0] + t * dx, a[1] + t * dy];
    return [Math.hypot(p[0] - q[0], p[1] - q[1]), q];
  };
  for (let it = 0; it < iters; it++) {
    const paso = L0 * (0.15 * (1 - it / iters) + 0.004);
    const holg = pos.map(([x, y]) => Math.max(0, 1 - Math.hypot(x, y)) + 1e-9);
    const F = pos.map(() => [0, 0]);
    for (let q = 0; q < N; q++) for (const e of A) {
      if (e.a === q || e.b === q) continue;
      const [d, pt] = cerca(pos[q], pos[e.a], pos[e.b]);
      if (d < holg[q]) holg[q] = d;
      if (d < holg[e.a]) holg[e.a] = d;
      if (d < holg[e.b]) holg[e.b] = d;
      const alcance = esCentro(q) ? 2.5 * L0 : 0.8 * L0;
      if (d < alcance) {
        const k = (esCentro(q) ? 1.2 : 0.15) * L0 * L0 / ((d + 0.01 * L0) ** 2) / (d + 1e-12);
        F[q][0] += k * (pos[q][0] - pt[0]); F[q][1] += k * (pos[q][1] - pt[1]);
      }
    }
    for (let a = 0; a < N; a++) {
      const [x, y] = pos[a];
      for (let b = a + 1; b < N; b++) {
        const dx = x - pos[b][0], dy = y - pos[b][1], d2 = dx * dx + dy * dy + 1e-18, d = Math.sqrt(d2);
        const k = radio(a) * radio(b) * L0 * L0 / d2;
        F[a][0] += k * dx; F[a][1] += k * dy; F[b][0] -= k * dx; F[b][1] -= k * dy;
        if (d < holg[a]) holg[a] = d;
        if (d < holg[b]) holg[b] = d;
      }
      for (const ei of vec[a]) {
        const e = A[ei], b = e.a === a ? e.b : e.a;
        const dx = pos[b][0] - x, dy = pos[b][1] - y;
        const k = Math.hypot(dx, dy) / ((radio(a) + radio(b)) * 0.5 * L0);
        F[a][0] += k * dx; F[a][1] += k * dy;
      }
      const r = Math.hypot(x, y) + 1e-12, h = Math.max(1e-6, 1 - r);
      const kb = 0.5 * L0 * L0 / (h * h);
      F[a][0] -= kb * x / r; F[a][1] -= kb * y / r;
      if (objetivos.has(a)) {             // el centro va hacia el lugar de su agujero
        const o = objetivos.get(a), k = 40 * Math.min(1, it / (0.3 * iters));
        F[a][0] += k * (o[0] - x) / L0; F[a][1] += k * (o[1] - y) / L0;
      }
    }
    for (let a = 0; a < N; a++) {
      if (fijos.has(a)) continue;
      const fm = Math.hypot(F[a][0], F[a][1]);
      if (fm < 1e-12) continue;
      const s = Math.min(0.24 * holg[a], paso);
      pos[a] = [pos[a][0] + s * F[a][0] / fm, pos[a][1] + s * F[a][1] / fm];
    }
  }
}

/* ---------- 4–6. inflar, girar, subir ---------- */
const TAU = 2 * Math.PI;
// homeomorfismo lineal a trozos de la circunferencia (desde[i] ↦ hacia[i]); devuelve el desplazamiento f(a) − a,
// que es periódico (sin saltos de 2π)
function mapaCirculo(desde, hacia) {
  const k = desde.length;
  return a => {
    let x = ((a - desde[0]) % TAU + TAU) % TAU + desde[0];
    let i = k - 1;
    for (let j = 0; j < k - 1; j++) if (x >= desde[j] && x < desde[j + 1]) { i = j; break; }
    const a0 = desde[i], a1 = i + 1 < k ? desde[i + 1] : desde[0] + TAU;
    const b0 = hacia[i], b1 = i + 1 < k ? hacia[i + 1] : hacia[0] + TAU;
    return b0 + (b1 - b0) * (x - a0) / (a1 - a0) - x;
  };
}

// refina una poligonal del plano hasta que sus imágenes por F queden a menos de «umbral» una de otra
// (cerca de un centro que se infla, dos muestras vecinas pueden ir a lados opuestos del agujero).
// Devuelve los puntos originales y sus imágenes. Los extremos marcados como «centro» no se refinan.
function refinar(orig, F, umbral, esCentro) {
  const o = [orig[0]], im = [F(orig[0])];
  for (let i = 1; i < orig.length; i++) {
    const pila = [[orig[i - 1], im[im.length - 1], orig[i], F(orig[i]), 0]];
    if (esCentro(orig[i - 1]) || esCentro(orig[i])) { o.push(orig[i]); im.push(pila[0][3]); continue; }
    // en orden: se procesa la mitad izquierda antes que la derecha
    const salida = [];
    const rec = (a, fa, b, fb, prof) => {
      if (prof < 22 && Math.hypot(fa[0] - fb[0], fa[1] - fb[1]) > umbral) {
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], fm = F(m);
        rec(a, fa, m, fm, prof + 1);
        rec(m, fm, b, fb, prof + 1);
      } else salida.push([b, fb]);
    };
    const [a, fa, b, fb] = pila[0];
    rec(a, fa, b, fb, 0);
    for (const [q, fq] of salida) { o.push(q); im.push(fq); }
  }
  return { o, im };
}

export function encajarEnPretzel(rot, { semilla = 7, intentos = 200, iteraciones = 1200 } = {}) {
  const n = rot.length, E = n * (n - 1) / 2, g = (2 - n + E - caras(rot).lista.length) / 2;
  const fm = forma(g), rnd = azar(semilla);
  let mejor = null;
  for (let t = 0; t < intentos && !(mejor && t > 40); t++) {
    const ciclos = buscarCiclos(rot, g, rnd);
    if (!ciclos) continue;
    const mapa = mapaCortado(rot, ciclos);
    const ladoDe = partir(mapa, rnd);
    if (!ladoDe) continue;
    const borde = ordenBorde(mapa, ladoDe);
    if (!borde) continue;
    const caraA = cara(mapa, ladoDe, 0, borde), caraB = cara(mapa, ladoDe, 1, borde);
    // qué agujero va en qué lugar, y el giro del borde respecto de los agujeros
    const giro = rnd() * TAU, m = borde.length;
    const fijar = (c, lado) => {
      const f = new Map();
      c.bordeIds.forEach((a, i) => { const th = giro + TAU * i / m; f.set(a, [Math.cos(th), Math.sin(th)]); });
      return f;
    };
    const fA = fijar(caraA, 0), fB = fijar(caraB, 1);
    const pA = tutte(caraA, fA), pB = tutte(caraB, fB);
    if (!sinCruces(caraA.aristas, pA) || !sinCruces(caraB.aristas, pB)) continue;
    const h = Math.min(holgura(caraA.aristas, pA), holgura(caraB.aristas, pB));
    if (!mejor || h > mejor.h) mejor = { h, mapa, ladoDe, borde, caraA, caraB, pA, pB, fA, fB };
  }
  if (!mejor) throw new Error('no se encontró un dibujo de las dos caras');
  const { mapa, ladoDe, borde, caraA, caraB, pA, pB, fA, fB } = mejor;
  // qué agujero va en qué lugar (y con qué rotación de la forma): lo más cerca de donde Tutte dejó los centros
  const centrosA = mapa.huecos.map(h => pA[caraA.id.get(h.hL)]), centrosB = mapa.huecos.map(h => pB[caraB.id.get(h.hR)]);
  const perms = (k => { const out = []; const rec = (a, r) => { if (!r.length) out.push(a); r.forEach((x, i) => rec([...a, x], r.filter((_, j) => j !== i))); }; rec([], [...Array(k).keys()]); return out; })(g);
  let mejorAsig = null;
  for (const perm of perms) for (let j = 0; j < 72; j++) {
    const phi = TAU * j / 72, cs = Math.cos(phi), sn = Math.sin(phi);
    const obj = perm.map(k => { const [x, y] = fm.huecos[k].p; return [cs * x - sn * y, sn * x + cs * y]; });
    let costo = 0;
    obj.forEach((o, c) => { costo += (o[0] - centrosA[c][0]) ** 2 + (o[1] - centrosA[c][1]) ** 2 + (o[0] - centrosB[c][0]) ** 2 + (o[1] - centrosB[c][1]) ** 2; });
    if (!mejorAsig || costo < mejorAsig.costo) mejorAsig = { costo, perm, obj };
  }
  const { perm, obj } = mejorAsig;
  const objA = new Map(mapa.huecos.map((h, c) => [caraA.id.get(h.hL), obj[c]]));
  const objB = new Map(mapa.huecos.map((h, c) => [caraB.id.get(h.hR), obj[c]]));
  relajar(caraA, pA, fA, iteraciones, objA);
  relajar(caraB, pB, fB, iteraciones, objB);
  const sinInternas = c => c.aristas.filter(e => e.k[0] !== 'b' && e.k[0] !== 'o');
  if (!sinCruces(sinInternas(caraA), pA) || !sinCruces(sinInternas(caraB), pB)) throw new Error('la relajación creó cruces');

  // agujero de cada ciclo
  const H = mapa.huecos.map((_, c) => ({ p: obj[c], R: fm.huecos[perm[c]].R, D: fm.D[perm[c]] }));
  // lo que falte para que cada centro quede justo en su agujero: «movimientos de dedo» (homeomorfismos del disco
  // que trasladan un punto y dejan fijo todo lo que está lejos), aplicados a cada muestra, no solo a los nodos
  const centrosOrigA = [...objA.keys()].map(a => pA[a].slice()), centrosOrigB = [...objB.keys()].map(a => pB[a].slice());
  const dedos = [[], []];
  [[caraA, pA, objA, 0], [caraB, pB, objB, 1]].forEach(([c, pos, objs, lado]) => {
    const actual = new Map([...objs.keys()].map(a => [a, pos[a].slice()]));   // dónde va quedando cada centro
    for (const [a, o] of objs) {
      let q = actual.get(a).slice();
      for (let paso = 0; paso < 400; paso++) {
        const dx = o[0] - q[0], dy = o[1] - q[1], d = Math.hypot(dx, dy);
        if (d < 1e-9) break;
        // radio: lejos de los otros centros y del borde
        let rho = 1 - Math.hypot(q[0], q[1]);
        for (const [b] of objs) if (b !== a) { const qb = actual.get(b); rho = Math.min(rho, Math.hypot(qb[0] - q[0], qb[1] - q[1]) - 0.02); }
        rho *= 0.9;
        if (rho <= 0) throw new Error('no hay espacio para mover un centro');
        const mov = Math.min(d, rho / 1.7), k = mov / d;
        dedos[lado].push({ q: q.slice(), v: [dx * k, dy * k], rho });
        q = [q[0] + dx * k, q[1] + dy * k];
      }
      actual.set(a, q);
    }
  });
  const dedo = (x, lado) => {
    for (const { q, v, rho } of dedos[lado]) {
      const t = Math.hypot(x[0] - q[0], x[1] - q[1]) / rho;
      if (t >= 1) continue;
      const b = (1 - t * t) ** 2;
      x = [x[0] + v[0] * b, x[1] + v[1] * b];
    }
    return x;
  };
  const inflar = q => {
    for (const h of H) {
      const dx = q[0] - h.p[0], dy = q[1] - h.p[1], d = Math.hypot(dx, dy);
      if (d >= h.D || d < 1e-12) continue;
      const r = h.R + d * (h.D - h.R) / h.D;
      return [h.p[0] + dx / d * r, h.p[1] + dy / d * r];
    }
    return q;
  };

  // recorridos en el plano: tramos por cara; un tramo termina en el borde exterior o en un agujero
  const P = [pA, pB], C = [caraA, caraB];
  const enCara = a => [ladoDe[a], C[ladoDe[a]].id.get(a)];
  const cruceBorde = new Map(borde.map((b, i) => [b.k, i]));
  const muestras = (p, q, paso = 0.006) => {
    const k = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / paso)), out = [];
    for (let i = 0; i <= k; i++) out.push([p[0] + (q[0] - p[0]) * i / k, p[1] + (q[1] - p[1]) * i / k]);
    return out;
  };
  const aristaDe = new Map(mapa.aristas.map(e => [e.a + '_' + e.b, e.k]).concat(mapa.aristas.map(e => [e.b + '_' + e.a, e.k])));
  const recorridos = [];
  const llegadas = H.map(() => [[], []]);          // por agujero y cara: { r, tramo, ángulo }
  for (let u = 0; u < n; u++) for (let v = u + 1; v < n; v++) {
    const x = mapa.corte.get(u + '_' + v);
    let camino, c = -1;
    if (!x) camino = [u, v];
    else {
      c = x.c;
      const h = mapa.huecos[c], { L, R } = { L: h.L[x.i], R: h.R[x.i] };
      camino = u === x.h ? [u, L, h.hL, h.hR, R, v] : [u, R, h.hR, h.hL, L, v];
    }
    const tramos = [];
    let actual = null;
    const empezar = lado => { actual = { lado, pts: [] }; tramos.push(actual); };
    for (let s = 0; s + 1 < camino.length; s++) {
      const a = camino[s], b = camino[s + 1];
      const ta = mapa.nodos[a].tipo, tb = mapa.nodos[b].tipo;
      if ((ta === 'hL' || ta === 'hR') && (tb === 'hL' || tb === 'hR')) { actual = null; continue; }   // el salto por el agujero
      const [la, ia] = enCara(a), [lb, ib] = enCara(b);
      if (!actual) empezar(la);
      if (la === lb) { actual.pts.push(...muestras(P[la][ia], P[lb][ib]).slice(actual.pts.length ? 1 : 0)); continue; }
      // cruza el borde exterior
      const i = cruceBorde.get(aristaDe.get(a + '_' + b));
      const pa = P[la][C[la].id.get('r' + i)], pb = P[lb][C[lb].id.get('r' + i)];
      actual.pts.push(...muestras(P[la][ia], pa).slice(actual.pts.length ? 1 : 0));
      empezar(lb);
      actual.pts.push(...muestras(pb, P[lb][ib]));
    }
    // inflar; los tramos que terminan o empiezan en un centro llegan al círculo del agujero
    for (const tr of tramos) {
      const lado = tr.lado;
      // los centros (antes de los dedos) de esta cara: un extremo que es un centro no se refina
      const esCentro = q => (lado === 0 ? centrosOrigA : centrosOrigB).some(c => Math.hypot(q[0] - c[0], q[1] - c[1]) < 1e-12);
      const r = refinar(tr.pts, q => inflar(dedo(q, lado)), 0.006, esCentro);
      tr.orig = r.o; tr.pts = r.im;
    }
    if (c >= 0) {
      const h = H[c];
      const alCirculo = (pts, alFinal) => {
        const q = alFinal ? pts[pts.length - 2] : pts[1];
        const a = Math.atan2(q[1] - h.p[1], q[0] - h.p[0]), punto = [h.p[0] + h.R * Math.cos(a), h.p[1] + h.R * Math.sin(a)];
        if (alFinal) pts[pts.length - 1] = punto; else pts[0] = punto;
        return a;
      };
      // el tramo que llega al agujero: tantos tramos antes como cruces del borde exterior antes del salto
      const iSalto = camino.findIndex((a, j) => j + 1 < camino.length && mapa.nodos[a].tipo[0] === 'h' && mapa.nodos[camino[j + 1]].tipo[0] === 'h');
      let antes = 0;
      for (let s = 0; s < iSalto; s++) { const [la] = enCara(camino[s]), [lb] = enCara(camino[s + 1]); if (la !== lb) antes++; }
      const trA = tramos[antes], trB = tramos[antes + 1];
      const aA = alCirculo(trA.pts, true), aB = alCirculo(trB.pts, false);
      llegadas[c][trA.lado].push({ ang: aA, tr: trA, fin: true, par: null });
      llegadas[c][trB.lado].push({ ang: aB, tr: trB, fin: false, par: null });
      const ultA = llegadas[c][trA.lado][llegadas[c][trA.lado].length - 1], ultB = llegadas[c][trB.lado][llegadas[c][trB.lado].length - 1];
      ultA.par = ultB; ultB.par = ultA;
    }
    recorridos.push({ u, v, asa: c, tramos });
  }

  // 5. el giro: cada arista debe cruzar el agujero por el mismo ángulo arriba y abajo. Arriba no se toca; abajo,
  // en el anillo [R, D] de cada agujero, los ángulos se llevan poco a poco a los de arriba (un homeomorfismo del
  // anillo que deja fijo su borde exterior)
  const giros = [];
  H.forEach((h, c) => {
    const arriba = llegadas[c][0];
    if (!arriba.length) return;
    arriba.sort((p, q) => p.ang - q.ang);
    const aT = arriba.map(l => l.ang), aB = arriba.map(l => l.par.ang);
    for (let i = 1; i < aB.length; i++) while (aB[i] <= aB[i - 1]) aB[i] += TAU;
    if (aB[aB.length - 1] - aB[0] >= TAU) throw new Error('el orden arriba y abajo del agujero ' + c + ' no coincide');
    const media = aB.reduce((s, b, i) => s + b - aT[i], 0) / aB.length;
    const ajuste = -TAU * Math.round(media / TAU);
    giros.push({ h, f: mapaCirculo(aB.map(b => b + ajuste), aT) });
  });
  const girar = (q, lado) => {
    if (lado === 0) return q;
    for (const { h, f } of giros) {
      const dx = q[0] - h.p[0], dy = q[1] - h.p[1], d = Math.hypot(dx, dy), s = d - h.R, tau = h.D - h.R;
      if (s < -1e-9 || s >= tau) continue;
      const a = Math.atan2(dy, dx), k = 1 - Math.max(0, s) / tau, a2 = a + k * f(a);
      return [h.p[0] + d * Math.cos(a2), h.p[1] + d * Math.sin(a2)];
    }
    return q;
  };

  // 6. a la superficie
  const w = fm.w;
  const subir = (q, lado, eps) => {
    let s = 1 - Math.hypot(q[0], q[1]), dir = [-q[0], -q[1]];       // dir: hacia donde crece s
    for (const h of H) {
      const dx = q[0] - h.p[0], dy = q[1] - h.p[1], sh = Math.hypot(dx, dy) - h.R;
      if (sh < s) { s = sh; dir = [dx, dy]; }
    }
    const dm = Math.hypot(dir[0], dir[1]) || 1;
    dir = [dir[0] / dm, dir[1] / dm];
    s = Math.max(0, s);
    const sg = lado === 0 ? 1 : -1;
    if (s >= w) return [q[0], q[1], sg * (w + eps)];
    const psi = Math.acos(1 - s / w), z = w * Math.sin(psi);
    // normal: −dir·cos ψ + ẑ·sen ψ
    return [q[0] - eps * Math.cos(psi) * dir[0], q[1] - eps * Math.cos(psi) * dir[1], sg * (z + eps * Math.sin(psi))];
  };
  const eps = 0.006;
  const aristas = recorridos.map(r => ({
    u: r.u, v: r.v, asa: r.asa,
    tramos: r.tramos.map(tr => {
      // el giro también puede separar muestras vecinas: se refina con los puntos originales
      const out = [subir(girar(tr.pts[0], tr.lado), tr.lado, eps)];
      for (let i = 1; i < tr.pts.length; i++) {
        const F = q => girar(inflar(dedo(q, tr.lado)), tr.lado);
        const g0 = girar(tr.pts[i - 1], tr.lado), g1 = girar(tr.pts[i], tr.lado);
        const extremo = i === 1 || i === tr.pts.length - 1;
        if (!extremo && Math.hypot(g1[0] - g0[0], g1[1] - g0[1]) > 0.006) {
          const r2 = refinar([tr.orig[i - 1], tr.orig[i]], F, 0.006, () => false);
          for (let j = 1; j < r2.im.length; j++) out.push(subir(r2.im[j], tr.lado, eps));
        } else out.push(subir(g1, tr.lado, eps));
      }
      return out;
    }),
  }));
  // ninguna arista puede saltar: puntos consecutivos (también entre tramos) cerca uno del otro
  for (const a of aristas) {
    const pts = a.tramos.flat();
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      if (d > 0.08) throw new Error(`la arista ${a.u}–${a.v} salta ${d.toFixed(3)} en el punto ${i}`);
    }
  }
  const vertices = [...Array(n).keys()].map(u => {
    const [l, i] = enCara(u);
    return subir(girar(inflar(dedo(P[l][i], l)), l), l, eps);
  });
  return { n, g, superficie: { tipo: 'placa', w, huecos: H.map(h => ({ p: h.p, R: h.R })) }, vertices, asas: [], aristas };
}
