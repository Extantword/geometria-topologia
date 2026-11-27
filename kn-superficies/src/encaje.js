// Encaje de K_n en una esfera con g asas, a partir de un sistema de rotación de género g.
//
// 1. Caras del encaje (convención: la cara de un dardo u→v queda a su izquierda; el siguiente dardo es
//    v → (predecesor de u en la rotación de v), con las rotaciones en sentido antihorario).
// 2. g ciclos duales disjuntos (sucesiones de caras f_0 … f_{k−1}; se cruza de f_i a f_{i+1} por la arista e_i)
//    tales que la superficie cortada por ellos sea una esfera con 2g agujeros.
// 3. El mapa plano que resulta: cada arista cortada se parte en dos medias aristas que terminan en los bordes
//    de dos agujeros (L: a la izquierda de quien recorre el ciclo, R: a la derecha). En cada agujero va un
//    centro unido a sus puntos de borde, para que el dibujo de Tutte lo deje en forma de estrella.
// 4. Dibujo de Tutte: una cara sin cortes en el círculo unidad y cada nodo interior en el baricentro de sus vecinos.
// 5. Se comprueba que el dibujo no tenga cruces.

export const genero = n => (n < 3 ? 0 : Math.max(0, Math.ceil((n - 3) * (n - 4) / 12)));

export function azar(semilla) {
  let s = semilla >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/* ---------- 1. caras ---------- */
export function caras(rot) {
  const n = rot.length, pos = rot.map(r => { const p = new Map(); r.forEach((v, i) => p.set(v, i)); return p; });
  const caraDe = new Map(), lista = [];
  const clave = (u, v) => u * n + v;
  for (let u = 0; u < n; u++) for (const v of rot[u]) {
    if (caraDe.has(clave(u, v))) continue;
    const f = lista.length, dardos = [];
    let x = u, y = v;
    while (!caraDe.has(clave(x, y))) {
      caraDe.set(clave(x, y), f); dardos.push([x, y]);
      const r = rot[y], z = r[(pos[y].get(x) - 1 + r.length) % r.length];
      x = y; y = z;
    }
    lista.push(dardos);
  }
  return { lista, cara: (u, v) => caraDe.get(clave(u, v)) };
}

/* ---------- 3. el mapa plano después de cortar ---------- */
// ciclos: [{ dardos: [[t,h], …] }]  — el dardo i tiene a f_i a su izquierda; su cabeza h queda del lado L.
export function mapaCortado(rot, ciclos) {
  const n = rot.length;
  const nodos = [];               // {tipo, …}
  const rotN = [];                // rotación de cada nodo: claves de arista
  const nuevo = (info) => { nodos.push(info); rotN.push([]); return nodos.length - 1; };
  for (let u = 0; u < n; u++) nuevo({ tipo: 'v', v: u });

  const corte = new Map();        // 'a_b' (a<b) → {c, i}
  const ar = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
  const huecos = [];
  ciclos.forEach((ci, c) => {
    const k = ci.dardos.length;
    const L = [], R = [];
    for (let i = 0; i < k; i++) {
      const [t, h] = ci.dardos[i];
      corte.set(ar(t, h), { c, i, t, h });
      L.push(nuevo({ tipo: 'L', c, i, v: h }));
      R.push(nuevo({ tipo: 'R', c, i, v: t }));
    }
    const hL = nuevo({ tipo: 'hL', c }), hR = nuevo({ tipo: 'hR', c });
    for (let i = 0; i < k; i++) {
      const sig = `${c}_${i}`, ant = `${c}_${(i - 1 + k) % k}`;
      // L(i), antihorario: borde hacia adelante, la cabeza, borde hacia atrás, el centro
      rotN[L[i]] = ['bL' + sig, 'x' + sig + 'L', 'bL' + ant, 'sL' + sig];
      // R(i), antihorario: borde hacia adelante, el centro, borde hacia atrás, la cola
      rotN[R[i]] = ['bR' + sig, 'sR' + sig, 'bR' + ant, 'x' + sig + 'R'];
    }
    for (let i = k - 1; i >= 0; i--) rotN[hL].push('sL' + c + '_' + i);
    for (let i = 0; i < k; i++) rotN[hR].push('sR' + c + '_' + i);
    huecos.push({ L, R, hL, hR, k });
  });
  for (let u = 0; u < n; u++) for (const v of rot[u]) {
    const x = corte.get(ar(u, v));
    if (!x) rotN[u].push('e' + ar(u, v));
    else rotN[u].push('x' + x.c + '_' + x.i + (u === x.h ? 'L' : 'R'));
  }

  // medias aristas
  const extremos = new Map();     // clave → [[nodo, posición], …]
  rotN.forEach((r, a) => r.forEach((k, j) => { if (!extremos.has(k)) extremos.set(k, []); extremos.get(k).push([a, j]); }));
  const aristas = [];
  for (const [k, ex] of extremos) {
    if (ex.length !== 2) throw new Error('arista mal formada ' + k);
    aristas.push({ k, a: ex[0][0], b: ex[1][0] });
  }
  // caras del mapa plano
  const otro = (a, j) => { const ex = extremos.get(rotN[a][j]); return ex[0][0] === a && ex[0][1] === j ? ex[1] : ex[0]; };
  const vista = rotN.map(r => r.map(() => false));
  const carasN = [], carasK = [];
  rotN.forEach((r, a) => r.forEach((_, j) => {
    if (vista[a][j]) return;
    const ciclo = [], claves = [];
    let x = a, y = j;
    while (!vista[x][y]) {
      vista[x][y] = true; ciclo.push(x); claves.push(rotN[x][y]);
      const [b, jb] = otro(x, y);
      x = b; y = (jb - 1 + rotN[b].length) % rotN[b].length;
    }
    carasN.push(ciclo); carasK.push(claves);
  }));
  // ¿conexo?
  const padre = nodos.map((_, i) => i);
  const raiz = i => (padre[i] === i ? i : (padre[i] = raiz(padre[i])));
  aristas.forEach(e => { padre[raiz(e.a)] = raiz(e.b); });
  const conexo = nodos.every((_, i) => raiz(i) === raiz(0));
  const chi = nodos.length - aristas.length + carasN.length;
  return { nodos, aristas, caras: carasN, carasK, rotN, huecos, corte, conexo, chi, n };
}

/* ---------- 2. los ciclos de corte ---------- */
export function buscarCiclos(rot, g, rnd) {
  const { lista, cara } = caras(rot);
  const n = rot.length;
  // grafo dual: aristas (u<v) entre cara(u,v) y cara(v,u)
  const duales = [];
  for (let u = 0; u < n; u++) for (const v of rot[u]) if (u < v) {
    const f = cara(u, v), h = cara(v, u);
    if (f !== h) duales.push({ u, v, f, h });
  }
  const ady = lista.map(() => []);
  duales.forEach((d, i) => { ady[d.f].push(i); ady[d.h].push(i); });

  const ciclos = [], usadas = new Set();
  for (let c = 0; c < g; c++) {
    let hecho = false;
    const orden = duales.map((_, i) => i).sort(() => rnd() - 0.5);
    for (const e0 of orden) {
      const d0 = duales[e0];
      if (usadas.has(d0.f) || usadas.has(d0.h)) continue;
      // camino más corto de d0.h a d0.f por caras libres, sin usar e0  (BFS con desempate al azar)
      const prev = new Map([[d0.h, -1]]), cola = [d0.h];
      while (cola.length && !prev.has(d0.f)) {
        const f = cola.shift();
        const vec = ady[f].slice().sort(() => rnd() - 0.5);
        for (const ei of vec) {
          if (ei === e0) continue;
          const d = duales[ei], o = d.f === f ? d.h : d.f;
          if (o === f || usadas.has(o) || prev.has(o)) continue;
          prev.set(o, ei); cola.push(o);
        }
      }
      if (!prev.has(d0.f)) continue;
      // caras f_0 = d0.f, f_1 = d0.h, …, de vuelta a d0.f
      const camino = [];            // aristas desde d0.h hasta d0.f
      for (let f = d0.f; f !== d0.h; ) { const ei = prev.get(f); camino.unshift(ei); const d = duales[ei]; f = d.f === f ? d.h : d.f; }
      const aristasCiclo = [e0, ...camino];
      const carasCiclo = [d0.f];
      const dardos = [];
      let f = d0.f;
      for (const ei of aristasCiclo) {
        const d = duales[ei];
        // el dardo de la arista cuya cara izquierda es f
        const dardo = cara(d.u, d.v) === f ? [d.u, d.v] : [d.v, d.u];
        dardos.push(dardo);
        f = d.f === f ? d.h : d.f;
        carasCiclo.push(f);
      }
      carasCiclo.pop();
      const prueba = mapaCortado(rot, [...ciclos, { dardos }]);
      if (!prueba.conexo || prueba.chi !== 2 - 2 * (g - c - 1)) continue;
      ciclos.push({ dardos, caras: carasCiclo });
      carasCiclo.forEach(x => usadas.add(x));
      hecho = true;
      break;
    }
    if (!hecho) return null;
  }
  return ciclos;
}

/* ---------- 4. Tutte ---------- */
export function resolver(A, b) {           // eliminación gaussiana (matriz densa pequeña)
  const m = b.length;
  for (let i = 0; i < m; i++) {
    let p = i;
    for (let r = i + 1; r < m; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
    for (let r = i + 1; r < m; r++) {
      const q = A[r][i] / A[i][i];
      if (!q) continue;
      for (let c = i; c < m; c++) A[r][c] -= q * A[i][c];
      b[r] -= q * b[i];
    }
  }
  const x = new Array(m).fill(0);
  for (let i = m - 1; i >= 0; i--) {
    let s = b[i];
    for (let c = i + 1; c < m; c++) s -= A[i][c] * x[c];
    x[i] = s / A[i][i];
  }
  return x;
}

function tutte(mapa, exterior, pesoRadio) {
  const N = mapa.nodos.length, pos = new Array(N);
  const fijo = new Array(N).fill(false);
  exterior.forEach((a, i) => {
    const t = -2 * Math.PI * i / exterior.length + Math.PI / 2;
    pos[a] = [Math.cos(t), Math.sin(t)]; fijo[a] = true;
  });
  const libres = [], idx = new Map();
  for (let a = 0; a < N; a++) if (!fijo[a]) { idx.set(a, libres.length); libres.push(a); }
  const m = libres.length;
  const A = Array.from({ length: m }, () => new Float64Array(m));
  const bx = new Array(m).fill(0), by = new Array(m).fill(0);
  for (const e of mapa.aristas) {
    const w = e.k[0] === 's' ? pesoRadio : 1;
    for (const [p, q] of [[e.a, e.b], [e.b, e.a]]) {
      if (fijo[p]) continue;
      const i = idx.get(p);
      A[i][i] += w;
      if (fijo[q]) { bx[i] += w * pos[q][0]; by[i] += w * pos[q][1]; }
      else A[i][idx.get(q)] -= w;
    }
  }
  const A2 = A.map(r => Float64Array.from(r));
  const xs = resolver(A, bx), ys = resolver(A2, by);
  libres.forEach((a, i) => { pos[a] = [xs[i], ys[i]]; });
  return pos;
}


/* ---------- 4b. relajación en el disco ----------
   Sin las aristas virtuales del borde de los agujeros (cada agujero queda como una estrella: el centro y sus brazos).
   Todos los nodos se mueven a la vez; cada uno avanza a lo más ¼ de su holgura (distancia a la arista, al nodo o al
   borde del disco más cercano que podría cruzar), así que no aparecen cruces y los rasgos diminutos crecen rápido. */
function relajar(mapa, pos, iters) {
  const N = pos.length;
  const A = mapa.aristas.filter(e => e.k[0] !== 'b');
  const vec = Array.from({ length: N }, () => []);
  A.forEach((e, i) => { vec[e.a].push(i); vec[e.b].push(i); });
  const tipo = a => mapa.nodos[a].tipo;
  const esCentro = a => tipo(a) === 'hL' || tipo(a) === 'hR';
  const radio = a => (esCentro(a) ? 2.4 : tipo(a) === 'v' ? 1.4 : 0.7);
  const L0 = Math.sqrt(Math.PI / N) * 0.9;
  const pareja = new Map();
  mapa.huecos.forEach(h => { pareja.set(h.hL, h.hR); pareja.set(h.hR, h.hL); });
  const cerca = (p, a, b) => {      // [distancia, punto más cercano] de p al segmento a–b
    const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-18;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    const q = [a[0] + t * dx, a[1] + t * dy];
    return [Math.hypot(p[0] - q[0], p[1] - q[1]), q];
  };
  for (let it = 0; it < iters; it++) {
    const paso = L0 * (0.15 * (1 - it / iters) + 0.004);
    const holg = pos.map(([x, y]) => 1 - Math.hypot(x, y));
    const F = pos.map(() => [0, 0]);
    for (let c = 0; c < N; c++) for (const e of A) {
      if (e.a === c || e.b === c) continue;
      const [d, q] = cerca(pos[c], pos[e.a], pos[e.b]);
      if (d < holg[c]) holg[c] = d;
      if (d < holg[e.a]) holg[e.a] = d;
      if (d < holg[e.b]) holg[e.b] = d;
      const alcance = esCentro(c) ? 2.5 * L0 : 0.8 * L0;
      if (d < alcance) {              // la arista empuja al nodo (a los centros de los agujeros, mucho más)
        const k = (esCentro(c) ? 1.2 : 0.15) * L0 * L0 / ((d + 0.01 * L0) * (d + 0.01 * L0)) / (d + 1e-12);
        F[c][0] += k * (pos[c][0] - q[0]); F[c][1] += k * (pos[c][1] - q[1]);
      }
    }
    for (let a = 0; a < N; a++) {
      const [x, y] = pos[a];
      for (let b = a + 1; b < N; b++) {    // repulsión (como Fruchterman–Reingold)
        const dx = x - pos[b][0], dy = y - pos[b][1], d2 = dx * dx + dy * dy + 1e-18, d = Math.sqrt(d2);
        const k = radio(a) * radio(b) * L0 * L0 / d2;
        F[a][0] += k * dx; F[a][1] += k * dy; F[b][0] -= k * dx; F[b][1] -= k * dy;
        if (d < holg[a]) holg[a] = d;
        if (d < holg[b]) holg[b] = d;
      }
      for (const ei of vec[a]) {          // resortes
        const e = A[ei], b = e.a === a ? e.b : e.a;
        const dx = pos[b][0] - x, dy = pos[b][1] - y, d = Math.hypot(dx, dy) + 1e-18;
        const k = d / ((radio(a) + radio(b)) * 0.5 * L0);
        F[a][0] += k * dx; F[a][1] += k * dy;
      }
      if (pareja.has(a)) {                // los dos extremos de un asa se buscan
        const b = pareja.get(a), dx = pos[b][0] - x, dy = pos[b][1] - y, d = Math.hypot(dx, dy) + 1e-18;
        const k = 0.6 * Math.max(0, d - 2.5 * L0) / L0 / d;
        F[a][0] += k * dx; F[a][1] += k * dy;
      }
      const r = Math.hypot(x, y) + 1e-12, h = Math.max(1e-6, 1 - r);   // el borde del disco empuja hacia adentro
      const kb = 0.5 * L0 * L0 / (h * h);
      F[a][0] -= kb * x / r; F[a][1] -= kb * y / r;
    }
    for (let a = 0; a < N; a++) {
      const fm = Math.hypot(F[a][0], F[a][1]);
      if (fm < 1e-12) continue;
      const s = Math.min(0.24 * holg[a], paso);
      pos[a] = [pos[a][0] + s * F[a][0] / fm, pos[a][1] + s * F[a][1] / fm];
    }
  }
  return pos;
}

/* ---------- 5. cruces ---------- */
export function dSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function cruzan(p1, p2, q1, q2) {
  const o = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = o(q1, q2, p1), d2 = o(q1, q2, p2), d3 = o(p1, p2, q1), d4 = o(p1, p2, q2);
  return d1 * d2 < 0 && d3 * d4 < 0;
}
function sinCruces(mapa, pos, sinBordes = false) {
  const A = sinBordes ? mapa.aristas.filter(e => e.k[0] !== 'b') : mapa.aristas;
  for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
    const e = A[i], f = A[j];
    if (e.a === f.a || e.a === f.b || e.b === f.a || e.b === f.b) continue;
    if (cruzan(pos[e.a], pos[e.b], pos[f.a], pos[f.b])) return false;
  }
  // nodos que no coincidan
  for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++)
    if (Math.hypot(pos[a][0] - pos[b][0], pos[a][1] - pos[b][1]) < 1e-4) return false;
  return true;
}

// la calidad del dibujo: la menor distancia entre un nodo y una arista que no lo toca (más grande es mejor)
function holgura(mapa, pos) {
  let m = Infinity;
  mapa.nodos.forEach((nd, a) => {
    if (nd.tipo === 'hL' || nd.tipo === 'hR') return;
    for (const e of mapa.aristas) {
      if (e.a === a || e.b === a || e.k[0] === 's' || e.k[0] === 'b') continue;
      m = Math.min(m, dSeg(pos[a], pos[e.a], pos[e.b]));
    }
  });
  return m;
}

/* ---------- todo junto ---------- */
// Devuelve el dibujo plano: posiciones de los nodos, los agujeros y, por cada arista de K_n, su recorrido.
export function encajar(rot, { semilla = 1, intentos = 60, pesoRadio = 0.35, iteraciones = 1500 } = {}) {
  const n = rot.length;
  const E = n * (n - 1) / 2, F = caras(rot).lista.length;
  const g = (2 - n + E - F) / 2;
  const rnd = azar(semilla);
  let mejor = null;
  for (let t = 0; t < intentos; t++) {
    const ciclos = g ? buscarCiclos(rot, g, rnd) : [];
    if (!ciclos) continue;
    const mapa = mapaCortado(rot, ciclos);
    if (!mapa.conexo || mapa.chi !== 2) throw new Error('el corte no dio una esfera (χ = ' + mapa.chi + ')');
    // caras exteriores candidatas: sin cortes (solo vértices de K_n)
    const exts = mapa.caras.filter(f => f.every(a => mapa.nodos[a].tipo === 'v'));
    for (const ext of exts.sort(() => rnd() - 0.5).slice(0, 6)) {
      const pos = tutte(mapa, ext, pesoRadio);
      if (!sinCruces(mapa, pos)) continue;
      const h = holgura(mapa, pos);
      if (!mejor || h > mejor.h) mejor = { h, mapa, pos, ciclos, ext };
    }
    if (!g && mejor) break;
  }
  if (!mejor) throw new Error('no se encontró un dibujo sin cruces');
  mejor.pos = mejor.pos.map(([x, y]) => [0.92 * x, 0.92 * y]);   // que la cara exterior no quede pegada al borde
  relajar(mejor.mapa, mejor.pos, iteraciones);
  if (!sinCruces(mejor.mapa, mejor.pos, true)) throw new Error('la relajación creó cruces');
  mejor.h = holgura(mejor.mapa, mejor.pos);
  return { ...mejor, g, n };
}
