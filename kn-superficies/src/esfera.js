// Del dibujo plano (encaje.js) a una esfera con g asas en R³.
//   · el disco del dibujo va a la esfera unidad con la proyección azimutal de área constante (el centro al polo sur,
//     el borde a un círculo cerca del polo norte); las aristas son las imágenes de los segmentos, así que no se cruzan
//   · cada agujero es un círculo alrededor de su centro, con radio menor que su holgura
//   · cada asa es un tubo sobre una curva en el plano de los dos centros y el origen: sale radial de A,
//     sigue el círculo máximo a altura 1 + H y entra radial en B
//   · las aristas cortadas siguen por el tubo; el orden cíclico en un extremo es el inverso del otro
//     (eso lo exige la orientación) y el ángulo se interpola linealmente, así que no se cruzan adentro.
import { encajar } from './encaje.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => mul(a, 1 / (norm(a) || 1));
const ang = (a, b) => Math.atan2(norm(cross(a, b)), dot(a, b));
function slerp(a, b, t) {
  const w = ang(a, b);
  if (w < 1e-9) return a.slice();
  const s = Math.sin(w);
  return add(mul(a, Math.sin((1 - t) * w) / s), mul(b, Math.sin(t * w) / s));
}

/* ---------- del disco a la esfera ---------- */
const TMAX = 0.9 * Math.PI, S2 = Math.sin(TMAX / 2);
function aEsfera([x, y]) {
  const r = Math.hypot(x, y);
  if (r < 1e-12) return [0, 0, -1];
  const t = 2 * Math.asin(Math.min(1, r * S2));
  return [Math.sin(t) * x / r, Math.sin(t) * y / r, -Math.cos(t)];
}
function escalaMinima([x, y]) {    // el menor factor de estiramiento de la proyección en ese punto
  const r = Math.hypot(x, y), u = r * S2;
  const radial = 2 * S2 / Math.sqrt(Math.max(1e-9, 1 - u * u));
  const tang = r < 1e-9 ? 2 * S2 : Math.sin(2 * Math.asin(Math.min(1, u))) / r;
  return Math.min(radial, tang);
}
function segmento(p, q, paso = 0.008) {       // muestras del segmento p–q del disco
  const m = Math.max(2, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / paso));
  const out = [];
  for (let i = 0; i <= m; i++) out.push([p[0] + (q[0] - p[0]) * i / m, p[1] + (q[1] - p[1]) * i / m]);
  return out;
}
function dSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-18;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}


/* ---------- centrar con una transformación de Möbius ----------
   Dilatación con eje v: en coordenadas estereográficas desde −v es w ↦ λw. Con λ > 1 los puntos se alejan de v. */
function dilatar(x, v, lam) {
  const s = dot(x, v), perp = sub(x, mul(v, s));
  const w = mul(perp, lam / (1 + s + 1e-15)), w2 = dot(w, w);
  return add(mul(w, 2 / (1 + w2)), mul(v, (1 - w2) / (1 + w2)));
}
function centrado(puntos) {        // la composición de dilataciones que lleva el centroide cerca del origen
  const pasos = [];
  let Q = puntos.map(p => p.slice());
  for (let it = 0; it < 200; it++) {
    const c = mul(Q.reduce(add, [0, 0, 0]), 1 / Q.length), m = norm(c);
    if (m < 0.01) break;
    const v = mul(c, 1 / m), lam = 1 + 0.6 * m;
    pasos.push([v, lam]);
    Q = Q.map(q => dilatar(q, v, lam));
  }
  return x => pasos.reduce((q, [v, lam]) => dilatar(q, v, lam), x);
}

/* ---------- el asa ---------- */
const suave = t => t * t * t * (t * (6 * t - 15) + 10);
function centroAsa(A, B, H, m) {
  const pts = [];
  for (let i = 0; i <= m; i++) {
    const s = i / m;
    const sig = suave(Math.min(1, Math.max(0, (s - 0.12) / 0.76)));
    pts.push(mul(slerp(A, B, sig), 1 + H * Math.pow(Math.sin(Math.PI * s), 0.8)));
  }
  return pts;
}
function marco(pts, N) {           // T y B2 = T × N en cada muestra
  return pts.map((p, i) => {
    const T = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    return { T, B2: unit(cross(T, N)) };
  });
}

/* ---------- todo junto ---------- */
export function encajarEnEsfera(rot, { semilla = 7, M = 90 } = {}) {
  const { mapa, pos, g, n } = encajar(rot, { semilla });
  let semillaR = semilla * 7919 + 1;
  const rnd = () => { semillaR = (semillaR * 16807) % 2147483647; return semillaR / 2147483647; };
  // al disco → esfera le sigue un centrado de Möbius (con los vértices de K_n)
  const P0 = pos.map(aEsfera);
  const mob = centrado(P0.filter((_, a) => mapa.nodos[a].tipo === 'v'));
  const P = P0.map(mob);
  const enEsfera = q => mob(aEsfera(q));
  const segs = mapa.aristas.filter(e => e.k[0] !== 'b');

  // agujeros: cada centro se infla hasta un disco. Lo que está a distancia angular d < D del centro pasa a
  // R0 + d·(D − R0)/D (un homeomorfismo del disco perforado sobre el anillo [R0, D]: no crea cruces), así que los
  // brazos terminan justo en el círculo de radio R0, que es el pie del asa.
  const centros = mapa.huecos.flatMap(h => [h.hL, h.hR]);
  const D = new Map(), R0 = new Map();
  centros.forEach(c => {
    let m = 1.2;
    centros.forEach(o => { if (o !== c) m = Math.min(m, ang(P[c], P[o])); });
    D.set(c, 0.45 * m);
    R0.set(c, Math.min(0.16, 0.42 * 0.45 * m));
  });
  const inflar = p => {
    for (const c of centros) {
      const d = ang(p, P[c]), Dc = D.get(c);
      if (d >= Dc || d < 1e-12) continue;
      return slerp(P[c], p, (R0.get(c) + d * (Dc - R0.get(c)) / Dc) / d);
    }
    return p;
  };
  const huecos = mapa.huecos.map(h => ({ ...h, rL: R0.get(h.hL), rR: R0.get(h.hR) }));
  const Pv = P.slice(0, n).map(inflar);

  // asas: altura y choques entre ellas
  const asas = huecos.map(h => {
    const A = P[h.hL], B = P[h.hR];
    return { A, B, rA: Math.sin(h.rL), rB: Math.sin(h.rR), th: ang(A, B), N: unit(cross(A, B)) };
  });
  const choques = Hs => {
    const tubos = asas.map((a, c) => centroAsa(a.A, a.B, Hs[c], 40));
    let m = 0;
    for (let c = 0; c < asas.length; c++) for (let d = c + 1; d < asas.length; d++) {
      const lim = Math.max(asas[c].rA, asas[c].rB) + Math.max(asas[d].rA, asas[d].rB) + 0.03;
      for (const p of tubos[c]) for (const q of tubos[d]) if (norm(sub(p, q)) < lim) m++;
    }
    return m;
  };
  const base = asas.map(a => Math.max(0.16 + 0.14 * a.th, 3 * Math.max(a.rA, a.rB)));   // asas bajas, pegadas a la esfera
  let mejorH = base, mejorC = choques(base);
  for (let t = 0; t < 500 && mejorC > 0; t++) {
    const rango = [...asas.keys()].sort(() => rnd() - 0.5);
    const Hs = base.map((b, c) => b + 0.22 * rango.indexOf(c) * (1 + t / 100));
    const ch = choques(Hs);
    if (ch < mejorC) { mejorC = ch; mejorH = Hs; }
  }
  asas.forEach((a, c) => { a.H = mejorH[c]; a.centro = centroAsa(a.A, a.B, a.H, M); a.marco = marco(a.centro, a.N); });

  // recorrido de cada arista de K_n
  const hasta = (pts, C, rho) => {     // pts va hacia el centro C: se infla y se termina en el círculo de radio rho
    const out = pts.slice(0, -1).map(inflar);
    const ultimo = out[out.length - 1];
    out.push(slerp(C, ultimo, rho / ang(C, ultimo)));
    return out;
  };
  const porArista = new Map();
  mapa.nodos.forEach((nd, a) => { if (nd.tipo === 'L') porArista.set(nd.c + '_' + nd.i, { L: a, R: huecos[nd.c].R[nd.i] }); });
  const recorridos = [], cruces = asas.map(() => []);
  for (let u = 0; u < n; u++) for (let v = u + 1; v < n; v++) {
    const x = mapa.corte.get(u + '_' + v);
    if (!x) { recorridos.push({ u, v, asa: -1, tramos: [segmento(pos[u], pos[v]).map(enEsfera).map(inflar)] }); continue; }
    const c = x.c, h = huecos[c], a = asas[c];
    const { L, R } = porArista.get(c + '_' + x.i);
    const uEsL = u === x.h;                        // la cabeza del dardo cortado queda del lado L
    const [nu, nv] = uEsL ? [L, R] : [R, L];
    const [cu, cv] = uEsL ? [h.hL, h.hR] : [h.hR, h.hL];
    const [ru, rv] = uEsL ? [h.rL, h.rR] : [h.rR, h.rL];
    const ida = hasta([...segmento(pos[u], pos[nu]), ...segmento(pos[nu], pos[cu]).slice(1)].map(enEsfera), P[cu], ru);
    const vuelta = hasta([...segmento(pos[v], pos[nv]), ...segmento(pos[nv], pos[cv]).slice(1)].map(enEsfera), P[cv], rv).reverse();
    const pA = uEsL ? ida[ida.length - 1] : vuelta[0], pB = uEsL ? vuelta[0] : ida[ida.length - 1];
    const angulo = (pp, C, s) => {
      const off = sub(pp, mul(C, dot(pp, C)));
      return Math.atan2(dot(off, a.marco[s].B2), dot(off, a.N));
    };
    const rec = { u, v, asa: c, haciaB: uEsL, ida, vuelta, fA: angulo(pA, a.A, 0), fB: angulo(pB, a.B, a.centro.length - 1) };
    cruces[c].push(rec);
    recorridos.push(rec);
  }
  // por asa: el orden en A y en B debe ser el mismo (cíclicamente); se desenrolla φB y se interpola
  cruces.forEach((lista, c) => {
    const a = asas[c], dos = 2 * Math.PI;
    lista.sort((p, q) => p.fA - q.fA);
    const fb = lista.map(r => r.fB);
    for (let i = 1; i < fb.length; i++) while (fb[i] <= fb[i - 1]) fb[i] += dos;
    if (fb.length && fb[fb.length - 1] - fb[0] >= dos) throw new Error('el orden en los extremos del asa ' + c + ' no coincide');
    const media = fb.reduce((s, x, i) => s + x - lista[i].fA, 0) / (fb.length || 1);
    const ajuste = -dos * Math.round(media / dos);    // el giro total más chico
    lista.forEach((r, i) => {
      const f0 = r.fA, f1 = fb[i] + ajuste, m = a.centro.length - 1, pts = [];
      for (let s = 0; s <= m; s++) {
        const t = s / m, phi = f0 + (f1 - f0) * t, rr = (a.rA + (a.rB - a.rA) * t) * 1.06;
        pts.push(add(a.centro[s], add(mul(a.N, rr * Math.cos(phi)), mul(a.marco[s].B2, rr * Math.sin(phi)))));
      }
      r.tramos = [r.ida, r.haciaB ? pts : pts.slice().reverse(), r.vuelta];
      delete r.ida; delete r.vuelta;
    });
  });

  return {
    n, g, choques: mejorC,
    vertices: Pv,
    asas: asas.map(a => ({ centro: a.centro, rA: a.rA, rB: a.rB, N: a.N })),
    aristas: recorridos.map(r => ({ u: r.u, v: r.v, asa: r.asa, tramos: r.tramos })),
  };
}
