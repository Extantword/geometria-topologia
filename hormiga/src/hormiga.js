// Una hormiga en el dominio fundamental de varias superficies: el toro, la botella de Klein, la cinta de Möbius,
// el plano proyectivo y el cilindro. Todas salen del cuadrado [-½, ½]² con coordenadas (a, b); cambia cómo se pegan
// sus lados.
//
// Lámina del toro: aparece el toro, luego la hormiga encima; se corta y se abre (cilindro → cuadrado) y la cámara se
// pone encima de la hormiga; ahí camina y, al salir por un lado, entra por el opuesto.
// Las demás láminas empiezan en el cuadrado: cambian las flechas de los pegados, la hormiga repite sus caminatas con
// los nuevos pegados, la cámara se aleja mientras se forma la superficie y luego se vuelve a cortar.
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

const R = 1, r = 0.42;
const S = 2 * Math.PI * r;                   // lado del cuadrado: el largo del tubo (el círculo grande se encoge hasta S)
const AZUL = '#2f6fd0', MAGENTA = '#e01fbf', NARANJA = '#e2701b', GRIS = '#3d3d3d';
const suave = t => t * t * (3 - 2 * t);
const lerp = (x, y, t) => x + (y - x) * t;
const lim = t => Math.min(1, Math.max(0, t));
const fase = (t, a, b) => suave(lim((t - a) / (b - a)));

/* ---------- los pegados ---------- */
// Cada lado lleva lo que sale por él de vuelta al cuadrado con g = [sa, sb, ta, tb]: (a, b) ↦ (sa·a + ta, sb·b + tb).
// null = ese lado es borde. R, L, T, B: derecha, izquierda, arriba, abajo.
const inv = g => g && [g[0], g[1], -g[2] * g[0], -g[3] * g[1]];
const pegados = (gR, gT) => ({ R: gR, L: inv(gR), T: gT, B: inv(gT) });
const ESPACIOS = {
  toro: pegados([1, 1, -1, 0], [1, 1, 0, -1]),
  klein: pegados([1, 1, -1, 0], [-1, 1, 0, -1]),          // arriba y abajo al revés
  mobius: pegados(null, [-1, 1, 0, -1]),                  // izquierda y derecha son borde; arriba y abajo al revés
  proyectivo: pegados([1, -1, -1, 0], [-1, 1, 0, -1]),     // los dos pares al revés
  cilindro: pegados(null, [1, 1, 0, -1]),                 // izquierda y derecha son borde
};
const componer = (g2, g1) => g1 && g2 && [g2[0] * g1[0], g2[1] * g1[1], g2[0] * g1[2] + g2[2], g2[1] * g1[3] + g2[3]];
// los mapas que llevan a una pieza que se sale del cuadrado (por un lado o por una esquina) a donde reaparece
function mapasCopias(P) {
  const lista = [[1, 1, 0, 0], P.R, P.L, P.T, P.B];
  for (const x of ['R', 'L']) for (const y of ['T', 'B']) lista.push(componer(P[y], P[x]), componer(P[x], P[y]));
  const vistos = new Set();
  return lista.filter(g => g && !vistos.has(g.join()) && vistos.add(g.join()));
}
// una pose (a, b, rumbo, reflejada) llevada por g
const llevar = (g, [a, b, h, m]) => [g[0] * a + g[2], g[1] * b + g[3], Math.atan2(g[1] * Math.sin(h), g[0] * Math.cos(h)), m !== (g[0] * g[1] < 0)];

// camina en línea recta una distancia L desde la pose; al llegar a un lado se pega (o se detiene si es borde)
function trazar(P, pose, L) {
  let [a, b, h, m] = pose, falta = L;
  const tramos = [], eps = 1e-9;
  for (let vuelta = 0; vuelta < 60 && falta > eps; vuelta++) {
    // primero, si está sobre un lado y va hacia afuera, se pega (en una esquina, dos veces)
    let parar = false;
    for (let k = 0; k < 4; k++) {
      const c = Math.cos(h), s = Math.sin(h);
      const lado = a >= 0.5 - eps && c > eps ? 'R' : a <= -0.5 + eps && c < -eps ? 'L' : b >= 0.5 - eps && s > eps ? 'T' : b <= -0.5 + eps && s < -eps ? 'B' : null;
      if (!lado) break;
      if (!P[lado]) { parar = true; break; }
      [a, b, h, m] = llevar(P[lado], [a, b, h, m]);
    }
    if (parar) break;
    const c = Math.cos(h), s = Math.sin(h);
    let t = falta;
    if (c > eps) t = Math.min(t, (0.5 - a) / c);
    if (c < -eps) t = Math.min(t, (-0.5 - a) / c);
    if (s > eps) t = Math.min(t, (0.5 - b) / s);
    if (s < -eps) t = Math.min(t, (-0.5 - b) / s);
    t = Math.max(0, t);
    tramos.push({ a0: a, b0: b, a1: a + t * c, b1: b + t * s, h, m, largo: t });
    a += t * c; b += t * s; falta -= t;
  }
  return { tramos, fin: [a, b, h, m] };
}
// las caminatas de una lámina, una tras otra: cada una gira hacia un rumbo (o hacia la esquina de arriba a la derecha)
// y anda una distancia
function ruta(P, inicio, caminatas) {
  let pose = inicio.slice();
  return caminatas.map(c => {
    const h1 = c.esquina ? Math.atan2(0.5 - pose[1], 0.5 - pose[0]) : c.h;
    const L = c.esquina ? Math.hypot(0.5 - pose[0], 0.5 - pose[1]) + c.extra : c.L;
    const dh = Math.atan2(Math.sin(h1 - pose[2]), Math.cos(h1 - pose[2]));
    const desde = pose.slice();
    const { tramos, fin } = trazar(P, [pose[0], pose[1], pose[2] + dh, pose[3]], L);
    pose = fin;
    return { desde, giro: dh, tramos, largo: tramos.reduce((x, tr) => x + tr.largo, 0) };
  });
}
function poseEn(cam, d) {
  for (const tr of cam.tramos) {
    if (d <= tr.largo || tr === cam.tramos[cam.tramos.length - 1]) {
      const u = tr.largo ? lim(d / tr.largo) : 1;
      return [lerp(tr.a0, tr.a1, u), lerp(tr.b0, tr.b1, u), tr.h, tr.m];
    }
    d -= tr.largo;
  }
  return cam.desde.slice();
}
// estado de una caminata en t ∈ [0, 1]: primero gira, luego anda (arranca y frena sin saltos)
function enCaminata(cam, t) {
  const giro = Math.abs(cam.giro) > 1e-6 ? 0.22 : 0;
  const tg = suave(lim(t / Math.max(giro, 1e-6))), tc = lim((t - giro) / (1 - giro));
  const tw = tc < 0.08 ? 0 : tc > 0.92 ? 1 : (tc - 0.08) / 0.84;
  const d = (tw * tw * (3 - 2 * tw) * 0.25 + tw * 0.75) * cam.largo;
  const pose = tw > 0 ? poseEn(cam, d) : [cam.desde[0], cam.desde[1], cam.desde[2] + cam.giro * tg, cam.desde[3]];
  const rastro = [];
  let falta = d;
  for (const tr of cam.tramos) {
    if (falta <= 0) break;
    const u = tr.largo ? lim(falta / tr.largo) : 1;
    rastro.push([[tr.a0, tr.b0], [lerp(tr.a0, tr.a1, u), lerp(tr.b0, tr.b1, u)]]);
    falta -= tr.largo;
  }
  return { pose, d, rastro, andando: tc > 0 && tc < 1 };
}
const rastroCompleto = cam => cam.tramos.map(tr => [[tr.a0, tr.b0], [tr.a1, tr.b1]]);

/* ---------- las superficies ---------- */
// toro: abre ∈ [0, 2] (0 = toro, 1 = cilindro, 2 = cuadrado). La tira se dobla a lo largo de a (el círculo grande) con
// curvatura ku y a lo largo de b (el tubo) con curvatura kv; la hormiga empieza en (0, 0), arriba, que no se mueve.
function superficieToro(abre) {
  const t1 = suave(lim(abre)), t2 = suave(lim(abre - 1));
  const Lu = lerp(2 * Math.PI * R, S, t1), ku = (1 - t1) * 2 * Math.PI / Lu;
  const kv = (1 - t2) / r;
  return (a, b, p) => {
    const su = a * Lu, sv = b * S;
    let rho, y;
    if (kv > 1e-6) { rho = R + Math.sin(kv * sv) / kv; y = r - 2 * Math.sin(kv * sv / 2) ** 2 / kv; }
    else { rho = R + sv; y = r; }
    if (ku > 1e-6) { const rad = rho - R + 1 / ku; p.set(R - 1 / ku + rad * Math.cos(ku * su), y, rad * Math.sin(ku * su)); }
    else p.set(rho, y, su);
    return p;
  };
}
// el cuadrado plano: (a, b) ↦ (R + b·S, r, a·S) (b hacia arriba en la pantalla, a hacia la derecha)
const plano = (a, b, p) => p.set(R + b * S, r, a * S);

// la botella de Klein clásica (la «botella» de la parametrización de Wikipedia, u ∈ [0, π]): un tubo alrededor de la
// curva plana C(u), con D(u) la dirección (no unitaria) del corte en el plano de la curva y rb(u) su ancho fuera de él:
// punto = C(u) + cos v·D(u) + sin v·rb(u)·ẑ. Al final, (u = 0, v) se pega con (u = π, π − v): al revés.
function botella(u) {
  const c = Math.cos(u), s = Math.sin(u), c2 = c * c, c4 = c2 * c2, c6 = c4 * c2;
  return {
    C: [-(2 / 15) * c * (-30 * s + 90 * c4 * s - 60 * c6 * s), 4 * s * s],
    D: [-(2 / 15) * c * (3 + 5 * c * s), -(1 / 15) * s * (3 - 3 * c2 - 48 * c4 + 48 * c6 + 5 * c * s - 5 * c2 * c * s - 80 * c4 * c * s + 80 * c6 * c * s)],
    r: (2 / 15) * (3 + 5 * c * s),
  };
}
// el plano de la curva va al plano xy del mundo con la tangente en u = π/2 (el centro del cuadrado) hacia +x
const KK = 1.05, KU0 = Math.PI / 2;
const KLEIN = (() => {
  const h = 1e-5, a = botella(KU0 - h).C, b = botella(KU0 + h).C;
  const T = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(T[0], T[1]); T[0] /= L; T[1] /= L;
  let N = [-T[1], T[0]];
  const D0 = botella(KU0).D;
  if (-(D0[0] * N[0] + D0[1] * N[1]) < 0) N = [-N[0], -N[1]];        // que −D quede hacia +y, como en el cilindro
  const M = v => [v[0] * T[0] + v[1] * T[1], v[0] * N[0] + v[1] * N[1]];
  // el ángulo de −M·D(u), continuo en u y cerca de π/2 en el centro
  const n = 2000, ang = new Float64Array(n + 1), k0 = n / 2;
  const crudo = k => { const d = M(botella(Math.PI * k / n).D); return Math.atan2(-d[1], -d[0]); };
  ang[k0] = crudo(k0); while (ang[k0] - Math.PI / 2 > Math.PI) ang[k0] -= 2 * Math.PI; while (ang[k0] - Math.PI / 2 < -Math.PI) ang[k0] += 2 * Math.PI;
  for (const paso of [1, -1]) for (let k = k0 + paso; k >= 0 && k <= n; k += paso) {
    let x = crudo(k); while (x - ang[k - paso] > Math.PI) x -= 2 * Math.PI; while (x - ang[k - paso] < -Math.PI) x += 2 * Math.PI; ang[k] = x;
  }
  const angulo = u => { const x = u / Math.PI * n, k = Math.min(n - 1, Math.floor(x)); return ang[k] + (ang[k + 1] - ang[k]) * (x - k); };
  return { M, C0: botella(KU0).C, angulo, arriba: [T[1], N[1]] };
})();
function formaKlein(s) {
  // 1: se enrolla a lo largo de a (pega izquierda con derecha): un cilindro con eje en x; 2: el cilindro se vuelve botella
  const s1 = suave(lim(2 * s)), s2 = suave(lim(2 * s - 1));
  const ka = s1 * 2 * Math.PI / S;
  return (a, b, p) => {
    if (s2 <= 0) {
      const sa = a * S;
      if (ka < 1e-6) return p.set(R + b * S, r, sa);
      return p.set(R + b * S, r - 2 * Math.sin(ka * sa / 2) ** 2 / ka, Math.sin(ka * sa) / ka);
    }
    const u = Math.PI * (b + 0.5), phi = 2 * Math.PI * a, B = botella(u);
    const dC = KLEIN.M([B.C[0] - KLEIN.C0[0], B.C[1] - KLEIN.C0[1]]);
    const cx = lerp(R + b * S, R + KK * dC[0], s2), cy = lerp(0, KK * dC[1], s2);
    const A = lerp(r, KK * Math.hypot(B.D[0], B.D[1]), s2), Bz = lerp(r, KK * B.r, s2);
    const al = lerp(Math.PI / 2, KLEIN.angulo(u), s2), psi = phi + s2 * Math.PI / 2;
    return p.set(cx + A * Math.cos(psi) * Math.cos(al), cy + A * Math.cos(psi) * Math.sin(al), Bz * Math.sin(psi));
  };
}
// cilindro: se enrolla a lo largo de b (pega arriba con abajo); el eje queda en z
function formaCilindro(s) {
  const kv = suave(lim(s)) / r;
  return (a, b, p) => {
    const sv = b * S;
    if (kv < 1e-6) return p.set(R + sv, r, a * S);
    return p.set(R + Math.sin(kv * sv) / kv, r - 2 * Math.sin(kv * sv / 2) ** 2 / kv, a * S);
  };
}
// cinta de Möbius: la línea del medio (a = 0) se dobla en un círculo y el ancho gira media vuelta en todo el recorrido
function formaMobius(s) {
  const t = suave(lim(s));
  const L = lerp(S, 2 * Math.PI * 0.95, t), Wd = lerp(S, 1.0, t), k = t * 2 * Math.PI / L;
  return (a, b, p) => {
    const sb = b * L, psi = t * Math.PI * b;
    let cx, cy, nx, ny;
    if (k < 1e-6) { cx = R + sb; cy = r; nx = 0; ny = 1; }
    else { cx = R + Math.sin(k * sb) / k; cy = r - 2 * Math.sin(k * sb / 2) ** 2 / k; nx = Math.sin(k * sb); ny = Math.cos(k * sb); }
    const w = a * Wd;
    return p.set(cx + w * Math.sin(psi) * nx, cy + w * Math.sin(psi) * ny, w * Math.cos(psi));
  };
}
// plano proyectivo: el cuadrado → el disco (en el plano) → la superficie de Boy (Bryant–Kusner, como en triqui)
function boyCrudo(a, b) {
  const x = 2 * a - 1, y = 2 * b - 1;
  const X = x * Math.sqrt(1 - y * y / 2), Y = y * Math.sqrt(1 - x * x / 2);
  const mul = ([p1, q1], [p2, q2]) => [p1 * p2 - q1 * q2, p1 * q2 + q1 * p2];
  const div = ([p1, q1], [p2, q2]) => { const d = p2 * p2 + q2 * q2; return [(p1 * p2 + q1 * q2) / d, (q1 * p2 - p1 * q2) / d]; };
  const w = [X, Y], w3 = mul(mul(w, w), w), w4 = mul(w3, w), w6 = mul(w3, w3);
  const den = [w6[0] + Math.sqrt(5) * w3[0] - 1, w6[1] + Math.sqrt(5) * w3[1]];
  const g1 = -1.5 * div(mul(w, [1 - w4[0], -w4[1]]), den)[1];
  const g2 = -1.5 * div(mul(w, [1 + w4[0], w4[1]]), den)[0];
  const g3 = div([1 + w6[0], w6[1]], den)[1] - 0.5;
  const g = g1 * g1 + g2 * g2 + g3 * g3;
  return new THREE.Vector3(g1 / g, g3 / g, g2 / g);
}
// Boy puesta de modo que su centro coincida con el del cuadrado: las derivadas en a y en b van a z y a x, la normal a y
const BOY = (() => {
  const d = 1e-4, c0 = boyCrudo(0.5, 0.5);
  const ea = boyCrudo(0.5 + d, 0.5).sub(boyCrudo(0.5 - d, 0.5)).normalize();
  const eb = boyCrudo(0.5, 0.5 + d).sub(boyCrudo(0.5, 0.5 - d));
  eb.addScaledVector(ea, -eb.dot(ea)).normalize();
  return { c0, ea, eb, n: new THREE.Vector3().crossVectors(ea, eb), K: 1.6 };
})();
function formaProyectivo(s) {
  const s1 = suave(lim(2 * s)), s2 = suave(lim(2 * s - 1));
  const v = new THREE.Vector3();
  return (a, b, p) => {
    const x = 2 * a, y = 2 * b;
    const X = x * Math.sqrt(1 - y * y / 2), Y = y * Math.sqrt(1 - x * x / 2);
    const ax = lerp(a, X / 2, s1), bx = lerp(b, Y / 2, s1);
    p.set(R + bx * S, r, ax * S);
    if (s2 > 0) {
      v.copy(boyCrudo(a + 0.5, b + 0.5)).sub(BOY.c0).multiplyScalar(BOY.K);
      p.lerp(new THREE.Vector3(R + v.dot(BOY.eb), r + v.dot(BOY.n), v.dot(BOY.ea)), s2);
    }
    return p;
  };
}
const FORMAS = { klein: formaKlein, cilindro: formaCilindro, mobius: formaMobius, proyectivo: formaProyectivo };

/* ---------- la textura: el cuadrado con su cuadrícula, el tapete, el rastro y los lados pegados ---------- */
const W = 1024;
let ctx = null;                                             // el lienzo que se está pintando
const aTex = (a, b) => [(a + 0.5) * W, (0.5 - b) * W];

function flecha(x, y, ang, color, n, esc = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(esc, esc); ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * 34;
    ctx.beginPath(); ctx.moveTo(dx + 20, 0); ctx.lineTo(dx - 16, -18); ctx.lineTo(dx - 8, 0); ctx.lineTo(dx - 16, 18); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// un tapete sin simetría izquierda–derecha: rayas en diagonal (/), dos cachemires que se curvan hacia el mismo lado,
// flecos solo a la izquierda y un triángulo en una esquina. Va en el centro del cuadrado; medidas en fracciones del lado.
const ALFOMBRA = { ancho: 0.42, alto: 0.27 };
function cachemir(x, y, s, ang) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 40);
  ctx.bezierCurveTo(-38, 40, -44, -8, -14, -26);
  ctx.bezierCurveTo(6, -38, 30, -46, 34, -70);       // la punta se curva hacia la derecha
  ctx.bezierCurveTo(46, -40, 40, 40, 0, 40);
  ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#1f3a68'; ctx.stroke();
  ctx.beginPath(); ctx.arc(2, 12, 14, 0, 2 * Math.PI); ctx.fillStyle = '#1f3a68'; ctx.fill();
  ctx.beginPath(); ctx.arc(6, 8, 6, 0, 2 * Math.PI); ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.restore();
}
function alfombra(cx, cy) {
  const w = ALFOMBRA.ancho * W, h = ALFOMBRA.alto * W;
  ctx.save(); ctx.translate(cx, cy);
  // flecos a la izquierda
  ctx.strokeStyle = '#efe6cf'; ctx.lineWidth = 4;
  for (let y = -h / 2 + 6; y <= h / 2 - 6; y += 11) { ctx.beginPath(); ctx.moveTo(-w / 2, y); ctx.lineTo(-w / 2 - 20, y + 4); ctx.stroke(); }
  ctx.fillStyle = '#9e2a2b'; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = '#e0a42f'; ctx.fillRect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24);
  ctx.fillStyle = '#9e2a2b'; ctx.fillRect(-w / 2 + 22, -h / 2 + 22, w - 44, h - 44);
  // rayas en diagonal, todas inclinadas igual
  ctx.save(); ctx.beginPath(); ctx.rect(-w / 2 + 22, -h / 2 + 22, w - 44, h - 44); ctx.clip();
  ctx.strokeStyle = '#c4473a'; ctx.lineWidth = 12;
  for (let x = -w - h; x < w + h; x += 34) { ctx.beginPath(); ctx.moveTo(x, h / 2); ctx.lineTo(x + h, -h / 2); ctx.stroke(); }
  ctx.restore();
  // «¡BIENVENIDO!»: leído al revés se nota cuando un pegado lo refleja
  ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 7; ctx.strokeStyle = '#5e1414'; ctx.strokeText('¡BIENVENIDO!', 0, 4, w - 70);
  ctx.fillStyle = '#f6d58a'; ctx.fillText('¡BIENVENIDO!', 0, 4, w - 70);
  // un triángulo en la esquina de arriba a la derecha
  ctx.fillStyle = '#1f3a68'; ctx.beginPath(); ctx.moveTo(w / 2 - 22, -h / 2 + 22); ctx.lineTo(w / 2 - 70, -h / 2 + 22); ctx.lineTo(w / 2 - 22, -h / 2 + 70); ctx.fill();
  ctx.restore();
}

/* ---------- la hormiga: mira hacia +x, el suelo es y = 0 ---------- */
// cuatro planos que recortan la hormiga al cuadrado cuando está plano (sus copias entran por el lado opuesto)
const planos = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e3), new THREE.Plane(new THREE.Vector3(-1, 0, 0), 1e3),
  new THREE.Plane(new THREE.Vector3(0, 0, 1), 1e3), new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e3)];
const matHormiga = new THREE.MeshStandardMaterial({ color: 0x3b2116, roughness: 0.45, metalness: 0.1, clippingPlanes: planos });
const matOjo = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.2, clippingPlanes: planos });
// la hormiga es roja de un lado (z > 0 en su marco) y azul del otro: así se ve cuándo un pegado la refleja
const matRojo = new THREE.MeshStandardMaterial({ color: 0xc0332b, roughness: 0.45, metalness: 0.1, clippingPlanes: planos });
const matAzul = new THREE.MeshStandardMaterial({ color: 0x2b5fc0, roughness: 0.45, metalness: 0.1, clippingPlanes: planos });
const matLado = s => (s > 0 ? matRojo : matAzul);

function palo(desde, hasta, grosor, mat) {
  const d = new THREE.Vector3().subVectors(hasta, desde);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(grosor, grosor * 0.8, d.length(), 6), mat);
  m.position.copy(desde).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

function hacerHormiga() {
  const g = new THREE.Group();
  // cada parte del cuerpo, en dos mitades: la de z > 0 roja y la de z < 0 azul (los ojos, negros)
  const bola = (rx, ry, rz, x, y, mat = null) => {
    const mitades = mat ? [[mat, 0, 2 * Math.PI]] : [[matRojo, 0, Math.PI], [matAzul, Math.PI, Math.PI]];
    let m;
    for (const [mt, f0, df] of mitades) {
      m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14, f0, df), mt);
      m.scale.set(rx, ry, rz); m.position.set(x, y, 0); g.add(m);
    }
    return m;
  };
  const alto = 0.07;
  bola(0.085, 0.06, 0.06, -0.12, alto + 0.01);          // abdomen
  bola(0.02, 0.02, 0.02, -0.035, alto);                 // cintura
  bola(0.05, 0.032, 0.032, 0.01, alto);                 // tórax
  bola(0.042, 0.036, 0.04, 0.085, alto + 0.008);        // cabeza
  for (const s of [-1, 1]) {
    const ojo = bola(0.011, 0.011, 0.011, 0.105, alto + 0.022, matOjo); ojo.position.z = s * 0.026;
    // antenas
    const base = new THREE.Vector3(0.115, alto + 0.03, s * 0.015), codo = new THREE.Vector3(0.15, alto + 0.08, s * 0.04);
    g.add(palo(base, codo, 0.004, matLado(s)), palo(codo, new THREE.Vector3(0.2, alto + 0.07, s * 0.07), 0.004, matLado(s)));
  }
  // patas: tres por lado; cada una en un grupo que gira en su base al caminar
  const patas = [];
  [-0.03, 0.01, 0.045].forEach((x, i) => {
    for (const s of [-1, 1]) {
      const pg = new THREE.Group(); pg.position.set(x, alto, s * 0.02);
      const abre = [-0.06, 0, 0.06][i];
      const rod = new THREE.Vector3(abre * 0.6, 0.035, s * 0.06), pie = new THREE.Vector3(abre * 1.4, -alto, s * 0.11);
      pg.add(palo(new THREE.Vector3(), rod, 0.006, matLado(s)), palo(rod, pie, 0.005, matLado(s)));
      pg.userData.fase = (i % 2 === 0) === (s > 0) ? 0 : Math.PI;   // trípodes alternos
      g.add(pg); patas.push(pg);
    }
  });
  g.userData.patas = patas;
  return g;
}

// una botella de aguardiente acostada: mira hacia +x (el pico), el suelo es y = 0
const matVidrio = new THREE.MeshPhysicalMaterial({ color: 0xdff1f5, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.38,
  clearcoat: 1, side: THREE.DoubleSide, depthWrite: false, clippingPlanes: planos });
const matTrago = new THREE.MeshStandardMaterial({ color: 0xcfe6f0, roughness: 0.1, transparent: true, opacity: 0.55, clippingPlanes: planos });
const matTapa = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.35, metalness: 0.3, clippingPlanes: planos });
function texturaEtiqueta() {
  // el ancho del lienzo da la vuelta a la botella; el alto va a lo largo de ella (arriba = hacia el pico)
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#f7f4ec'; x.fillRect(0, 0, 1024, 512);
  x.fillStyle = '#c8102e'; x.fillRect(0, 0, 1024, 40); x.fillRect(0, 472, 1024, 40);
  x.fillStyle = '#1f4e9c'; x.fillRect(0, 44, 1024, 12); x.fillRect(0, 456, 1024, 12);
  x.save(); x.translate(512, 256); x.rotate(-Math.PI / 2);   // el texto corre a lo largo de la botella
  x.fillStyle = '#1f4e9c'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'bold 72px Georgia, serif'; x.fillText('AGUARDIENTE', 0, -30, 380);
  x.fillStyle = '#c8102e'; x.font = 'italic 40px Georgia, serif'; x.fillText('de la casa', 0, 40, 380);
  x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
let etiqueta = null;
function hacerBotella() {
  const g = new THREE.Group(), cuerpo = new THREE.Group();
  const rc = 0.1, rcue = 0.034;
  // perfil (radio, altura) a lo largo del eje y; luego se acuesta
  const perfil = [[0, 0], [rc * 0.8, 0], [rc, 0.02], [rc, 0.4], [rc * 0.92, 0.45], [rc * 0.55, 0.52], [rcue, 0.57], [rcue, 0.68], [rcue * 1.12, 0.69]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  cuerpo.add(new THREE.Mesh(new THREE.LatheGeometry(perfil, 40), matVidrio));
  const liquido = perfil.slice(0, 6).map(v => new THREE.Vector2(Math.max(0, v.x - 0.01), Math.min(v.y, 0.44) + 0.005));
  cuerpo.add(new THREE.Mesh(new THREE.LatheGeometry(liquido, 32), matTrago));
  const tapa = new THREE.Mesh(new THREE.CylinderGeometry(rcue * 1.25, rcue * 1.25, 0.07, 24), matTapa);
  tapa.position.y = 0.71; cuerpo.add(tapa);
  etiqueta = etiqueta || texturaEtiqueta();
  const matEtiqueta = new THREE.MeshStandardMaterial({ map: etiqueta, roughness: 0.6, clippingPlanes: planos });
  // el centro de la etiqueta (u = ½) queda hacia arriba una vez acostada
  const et = new THREE.Mesh(new THREE.CylinderGeometry(rc * 1.01, rc * 1.01, 0.34, 40, 1, true, Math.PI / 2), matEtiqueta);
  et.position.y = 0.215; cuerpo.add(et);
  cuerpo.rotation.z = -Math.PI / 2;                 // el eje y pasa a +x
  cuerpo.position.set(-0.36, rc, 0);                // centrada, apoyada en el suelo
  g.add(cuerpo);
  return g;
}


// los cuatro lados: color, número de flechas y hacia dónde apuntan (en el toro)
const LADOS = {
  L: { color: AZUL, n: 1, ang: -Math.PI / 2 }, R: { color: AZUL, n: 1, ang: -Math.PI / 2 },
  T: { color: MAGENTA, n: 2, ang: 0 }, B: { color: MAGENTA, n: 2, ang: 0 },
};
const bordesToro = () => ({ L: { giro: 0, esc: 1, borde: 0 }, R: { giro: 0, esc: 1, borde: 0 }, T: { giro: 0, esc: 1, borde: 0 }, B: { giro: 0, esc: 1, borde: 0 } });

// tramos: el rastro (segmentos en el cuadrado); cb, ca: cuánto va de los cortes azul y magenta; bordes: el estado de
// cada lado (giro de sus flechas, su tamaño y cuánto se ha vuelto borde)
function pintarTextura({ tramos, cb = 1, ca = 1, bordes, objetos = 1 }) {
  ctx.fillStyle = '#f6f1e4'; ctx.fillRect(0, 0, W, W);
  ctx.strokeStyle = '#ddd3bd'; ctx.lineWidth = 3;
  for (let i = 1; i < 8; i++) {
    ctx.beginPath(); ctx.moveTo(i * W / 8, 0); ctx.lineTo(i * W / 8, W); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i * W / 8); ctx.lineTo(W, i * W / 8); ctx.stroke();
  }
  if (objetos > 0) { ctx.globalAlpha = objetos; alfombra(W / 2, W / 2); ctx.globalAlpha = 1; }
  ctx.save(); ctx.strokeStyle = NARANJA; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.setLineDash([2, 22]);
  for (const [[a0, b0], [a1, b1]] of tramos) {
    const [x0, y0] = aTex(a0, b0), [x1, y1] = aTex(a1, b1);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  ctx.restore();
  // los lados: cada corte crece desde el medio de su lado (en el toro, el azul da la vuelta al tubo y el magenta al
  // círculo grande); un lado que se vuelve borde pasa a gris y pierde sus flechas
  const g = 14;
  const barra = (lado, frac, ancho) => {
    const f = frac * W, o = (W - f) / 2;
    if (lado === 'L') ctx.fillRect(0, o, ancho, f);
    if (lado === 'R') ctx.fillRect(W - ancho, o, ancho, f);
    if (lado === 'T') ctx.fillRect(o, 0, f, ancho);
    if (lado === 'B') ctx.fillRect(o, W - ancho, f, ancho);
  };
  for (const k of ['L', 'R', 'T', 'B']) {
    const L = LADOS[k], est = bordes[k], frac = k === 'L' || k === 'R' ? cb : ca;
    if (frac <= 0) continue;
    ctx.fillStyle = L.color; barra(k, frac, g);
    if (est.borde > 0) { ctx.globalAlpha = est.borde; ctx.fillStyle = GRIS; barra(k, frac, 22); ctx.globalAlpha = 1; }
    if (frac < 1 || est.borde >= 1) continue;
    const d = g / 2 + 22 * est.esc;
    const [x, y] = k === 'L' ? [d, W / 2] : k === 'R' ? [W - d, W / 2] : k === 'T' ? [W / 2, d] : [W / 2, W - d];
    ctx.globalAlpha = 1 - est.borde;
    flecha(x, y, L.ang + est.giro, L.color, L.n, est.esc);
    ctx.globalAlpha = 1;
  }
}
function hacerPintor() {
  const lienzo = document.createElement('canvas');
  lienzo.width = lienzo.height = W;
  const propio = lienzo.getContext('2d');
  const tex = new THREE.CanvasTexture(lienzo);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { tex, pintar(opc) { ctx = propio; pintarTextura(opc); tex.needsUpdate = true; } };
}

/* ---------- las láminas ---------- */
// lo que cambia de una lámina a otra: el espacio, la animación de las flechas, de dónde arranca la hormiga, sus
// caminatas y desde dónde se mira la superficie formada
const PRIMERAS = [{ h: 0, L: 0.8 }, { h: Math.PI / 2, L: 0.8 }, { esquina: true, extra: 0.12 }];
const CON_BORDE = [{ h: 0, L: 0.36 }, { h: Math.PI / 2, L: 1 }, { h: Math.PI / 2, L: 1 }];
const CONFIG = {
  toro: { inicio: [0, 0, 0, false], caminatas: PRIMERAS },
  klein: { flechas: { crecen: 'TB', giran: 'T', borde: '' }, inicio: [0, 0, 0, false], caminatas: PRIMERAS, vista: [0.15, 0.5, 1] },
  mobius: { flechas: { crecen: 'TB', giran: 'T', borde: 'LR' }, inicio: [0, 0, 0, false], caminatas: CON_BORDE, vista: [0.1, 0.75, 1] },
  proyectivo: { flechas: { crecen: 'TBLR', giran: 'TR', borde: '' }, inicio: [0, 0.2, 0, false], caminatas: PRIMERAS, vista: [0.35, 1, 0.75] },
  cilindro: { flechas: { crecen: '', giran: '', borde: 'LR' }, inicio: [0, 0, 0, false], caminatas: CON_BORDE, vista: [0.1, 1, 0.8] },
};
function bordesEn(fl, t) {
  const out = {};
  for (const k of ['L', 'R', 'T', 'B']) out[k] = {
    esc: fl.crecen.includes(k) ? 1 + 1.3 * (fase(t, 0, 0.3) - fase(t, 0.7, 1)) : 1,
    giro: fl.giran.includes(k) ? Math.PI * fase(t, 0.3, 0.7) : 0,
    borde: fl.borde.includes(k) ? fase(t, 0.15, 0.6) : 0,
  };
  return out;
}

// la cámara del toro: blanco (0 = centro del toro, 1 = la hormiga), elevación vista desde el blanco y arriba (0 = de
// lado con perspectiva, 1 = encima y casi ortográfica)
const ELEV0 = Math.atan2(3.15, 4.5), ELEV_BAJA = -1.0, ELEV_LADO = 0.5;
const M_DUR = 32.5, M_ACERCA = 2.5 / M_DUR;
const DURACION = {
  toro: [1.0, 0.9, 9.0, 2.6, 3.6, 4.2, 5.2, 2.5, M_DUR, 2.0],
  otro: [0.6, 3.4, 3.6, 4.2, 5.2, 1.0, 8.0, 7.0, M_DUR, 2.0],
};
// el mosaico (último paso): la hormiga va al centro del dominio mientras la cámara se acerca (2,5 s); luego la cámara se
// aleja durante 20 s y los bordes del dominio se desvanecen
const alCentro = ([a, b, h, m], u) => [lerp(a, 0, u), lerp(b, 0, u), h, m];
function enMosaico(e, t) {
  const u = suave(lim(t / M_ACERCA)), f = lim((t - M_ACERCA) / 0.12);
  // al alejarse, sin los bordes del dominio ni el rastro
  return Object.assign(e, { mosaico: t, pose: alCentro(e.pose, u), cb: 1 - f, ca: 1 - f, rastro: t > M_ACERCA ? [] : e.rastro });
}
// paso 9: la cámara se acerca un 50 % sobre el mosaico (2 s) y la hormiga se mueve con el teclado; todas las copias
// la siguen
const enMosaicoLibre = (e, t) => Object.assign(e, { mosaico: 1, zoom9: t, cb: 0, ca: 0, rastro: [] });
function estadoToro(cfg, paso, t) {
  const e = { toro: 1, hormiga: 1, blanco: 1, elev: ELEV_LADO, arriba: 1, abre: 2, cb: 1, ca: 1, bordes: bordesToro(),
    pose: cfg.inicio, d: 0, andando: false, rastro: [], objetos: paso <= 2 ? 0 : paso === 3 ? suave(lim((t - 0.3) / 0.7)) : 1 };
  const deLado = { blanco: 0, elev: ELEV0, arriba: 0, abre: 0, cb: 0, ca: 0 };
  if (paso <= 0) return Object.assign(e, deLado, { toro: suave(t), hormiga: 0 });
  if (paso === 1) return Object.assign(e, deLado, { hormiga: suave(t) });
  if (paso === 2) {
    // corte azul → se abre el círculo grande (queda un cilindro; la cámara baja para ver su lado de abajo) →
    // corte magenta → se abre el tubo mientras la cámara vuelve a subir
    const baja = fase(t, 0.16, 0.42), sube = fase(t, 0.62, 0.95);
    return Object.assign(e, {
      cb: lim(t / 0.14), abre: fase(t, 0.16, 0.42) + fase(t, 0.62, 0.95), ca: lim((t - 0.45) / 0.14),
      blanco: baja, arriba: 0, elev: lerp(lerp(ELEV0, ELEV_BAJA, baja), ELEV_LADO, sube),
    });
  }
  if (paso === 3) return Object.assign(e, { arriba: t });
  if (paso >= 9) return enMosaicoLibre(Object.assign(e, libre(cfg)), t);
  if (paso >= 8) return enMosaico(Object.assign(e, libre(cfg)), t);
  if (paso >= 7) {
    Object.assign(e, libre(cfg));
    if (!cfg.libre.movida) { const fin = enCaminata(cfg.ruta[cfg.ruta.length - 1], 1).pose; e.pose = alCentro(fin, suave(t)); e.andando = t > 0 && t < 1; }
    return e;
  }
  return Object.assign(e, caminando(cfg, paso - 4, t));
}
// la caminata k en t, con el rastro de las anteriores
function caminando(cfg, k, t) {
  const cams = cfg.ruta, n = Math.min(k, cams.length - 1);
  const c = enCaminata(cams[n], k > n ? 1 : t);
  const rastro = [];
  for (let i = 0; i < n; i++) rastro.push(...rastroCompleto(cams[i]));
  rastro.push(...c.rastro);
  let d = c.d;
  for (let i = 0; i < n; i++) d += cams[i].largo;
  return { pose: c.pose, d, andando: c.andando && k === n, rastro };
}
// el estado cuando la hormiga va con el teclado: la ruta entera y, después, lo andado a mano (cfg.libre)
function libre(cfg) {
  const L = cfg.libre, base = caminando(cfg, 99, 1);
  if (!L.pose) return base;
  return { pose: L.pose, d: base.d + L.d, andando: L.andando, rastro: base.rastro.concat(L.rastro) };
}
function estadoOtro(cfg, paso, t) {
  const e = { toro: 1, hormiga: 1, forma: 0, lejos: 0, cb: 1, ca: 1, bordes: bordesEn(cfg.flechas, 1),
    pose: cfg.inicio, d: 0, andando: false, rastro: [] };
  if (paso <= 0) return Object.assign(e, { bordes: bordesToro() });
  if (paso === 1) return Object.assign(e, { bordes: bordesEn(cfg.flechas, t) });
  if (paso <= 4) return Object.assign(e, caminando(cfg, paso - 2, t));
  Object.assign(e, libre(cfg));
  // 5: la hormiga se mueve con el teclado; 6: nos alejamos y se forma la superficie (se sigue pudiendo mover);
  // 7: se vuelve a cortar y regresamos al cuadrado
  if (paso === 5) return e;
  if (paso === 6) return Object.assign(e, { lejos: fase(t, 0, 0.4), forma: lim((t - 0.15) / 0.85) });
  if (paso >= 9) return enMosaicoLibre(e, t);
  if (paso >= 8) return enMosaico(Object.assign(e, { pose: alCentro(e.pose, 1) }), t);
  return Object.assign(e, { forma: 1 - lim(t / 0.8), lejos: 1 - fase(t, 0.6, 1), pose: alCentro(e.pose, fase(t, 0, 0.35)), andando: t > 0 && t < 0.35 });
}

/* ---------- la lámina ---------- */
function lamina(sl) {
  const espacio = sl.dataset.espacio || 'toro', esToro = espacio === 'toro';
  const P = ESPACIOS[espacio], cfg = CONFIG[espacio], mapas = mapasCopias(P);
  cfg.ruta = ruta(P, cfg.inicio, cfg.caminatas);
  cfg.libre = { pose: null, rastro: [], d: 0, andando: false, movida: false };
  const PASO_LIBRE = esToro ? 7 : 5;
  const estado = esToro ? estadoToro : estadoOtro, durac = DURACION[esToro ? 'toro' : 'otro'];
  const superficieDe = e => (esToro ? superficieToro(e.abre) : e.forma > 0 ? FORMAS[espacio](e.forma) : plano);
  const esPlano = e => (esToro ? e.abre >= 2 : e.forma <= 0);

  const lienzo = sl.querySelector('.hm-3d'), nota = sl.querySelector('.hm-nota');
  const titulo = sl.querySelector('.hm-titulo');
  const pasos = Array.prototype.slice.call(sl.querySelectorAll('[data-b]'));

  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setClearColor(0xffffff, 0);
  renderer.localClippingEnabled = true;
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 100);
  escena.add(camara);
  escena.add(new THREE.HemisphereLight(0xffffff, 0xd9d4c8, 1.6));
  const luz = new THREE.DirectionalLight(0xffffff, 1.4);
  luz.position.set(-2, 3, 4); camara.add(luz);

  // la malla: los vértices se recalculan cuando cambia la forma
  const NU = 160, NV = 140;
  const geo = new THREE.PlaneGeometry(1, 1, NU, NV);   // el orden de los vértices: filas de b (de arriba abajo), columnas de a
  const pintor = hacerPintor();
  const matSup = new THREE.MeshStandardMaterial({ map: pintor.tex, side: THREE.DoubleSide, roughness: 0.75, transparent: true });
  const sup = new THREE.Mesh(geo, matSup);
  // todo lo que se gira con el ratón cuando la superficie está formada
  const raiz = new THREE.Group(); escena.add(raiz);
  raiz.add(sup);
  const p = new THREE.Vector3();
  let formaHecha = '';
  function doblar(e) {
    const clave = esToro ? e.abre : e.forma;
    if (clave === formaHecha) return;
    formaHecha = clave;
    const f = superficieDe(e), pos = geo.attributes.position;
    for (let i = 0; i <= NV; i++) for (let j = 0; j <= NU; j++) {
      f(j / NU - 0.5, 0.5 - i / NV, p);
      pos.setXYZ(i * (NU + 1) + j, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  }

  // la hormiga, la botella y sus copias (las de los lados y las esquinas, solo cuando está plano)
  const copias = hacer => mapas.map((g, k) => {
    const o = hacer(); o.matrixAutoUpdate = false; o.userData.g = g; o.userData.propia = k === 0; raiz.add(o); return o;
  });
  const hormigas = copias(hacerHormiga), botellas = copias(hacerBotella);
  const BOTELLA = [0, -0.33, Math.PI / 2 - 0.25, false];   // donde no pasa ninguna caminata
  const ea = new THREE.Vector3(), eb = new THREE.Vector3(), n = new THREE.Vector3(), fw = new THREE.Vector3(), lado = new THREE.Vector3(), q = new THREE.Vector3();
  const esc = new THREE.Vector3();
  function ponerObjeto(o, f, [a, b, ang, espejo], escala) {
    const d = 1e-4;
    f(a, b, p);
    ea.copy(f(a + d, b, q)).sub(f(a - d, b, n)).normalize();
    eb.copy(f(a, b + d, q)).sub(f(a, b - d, n)).normalize();
    n.crossVectors(ea, eb).normalize();
    fw.copy(ea).multiplyScalar(Math.cos(ang)).addScaledVector(eb, Math.sin(ang)).normalize();
    lado.crossVectors(fw, n);
    if (espejo) lado.negate();                       // una copia reflejada (por un pegado al revés)
    o.matrix.makeBasis(fw, n, lado).scale(esc.setScalar(escala)).setPosition(p);
    o.matrixWorldNeedsUpdate = true;
  }

  // la cámara
  const T1 = new THREE.Vector3(R, r, -250 * S / 860), U1 = new THREE.Vector3(1, 0, 0), ARRIBA = new THREE.Vector3(0, 1, 0);   // el cuadrado, 250 px a la derecha del centro
  const FOV0 = 35, FOV1 = 8, ALTO1 = S * 900 / 860;      // encima: el cuadrado ocupa 860 de los 900 px de alto
  const ALTO_M = 15 * S;                                  // el mosaico final: unas 15 copias de alto (cientos en pantalla)
  const tmpT = new THREE.Vector3(), dir = new THREE.Vector3(), up = new THREE.Vector3();
  function situar(T, d, u, fov, alto) {
    const dist = alto / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
    camara.position.copy(T).addScaledVector(d, dist);
    camara.up.copy(u);
    camara.lookAt(T);
    if (camara.fov !== fov || camara.userData.dist !== dist) { camara.fov = fov; camara.near = dist / 20; camara.far = dist * 4; camara.userData.dist = dist; camara.updateProjectionMatrix(); }
  }
  // toro: de lado y un poco arriba → justo encima de la hormiga (arriba en la pantalla = hacia afuera del toro).
  // Encima casi no hay perspectiva (campo estrecho, cámara lejos): así la hormiga recortada en un borde empalma con su
  // copia del otro lado.
  const C0 = new THREE.Vector3(-4.4, 3.0, 0), T0 = new THREE.Vector3(0.1, -0.15, 0), U0 = new THREE.Vector3(0, 1, 0);
  const ALTO0 = 2 * C0.distanceTo(T0) * Math.tan(THREE.MathUtils.degToRad(FOV0 / 2));
  function camaraToro(e) {
    const s = suave(e.arriba);
    tmpT.lerpVectors(T0, T1, e.blanco);
    const ang = lerp(e.elev, Math.PI / 2 + 1e-4, s);      // por un arco alrededor del blanco: de lado a encima
    dir.set(-Math.cos(ang), Math.sin(ang), 0);
    const m = e.mosaico || 0;
    if (e.zoom9 !== undefined) tmpT.copy(TM); else if (m > 0) centroMosaico(tmpT, m);
    situar(tmpT, dir, up.lerpVectors(U0, U1, s).normalize(), lerp(FOV0, FOV1, s), m > 0 ? alejar(lerp(ALTO0, ALTO1, s), m) * zoom9(e) : lerp(ALTO0, ALTO1, s));
  }
  const TM = new THREE.Vector3(R, r, 0);                 // el mosaico, centrado en el dominio
  const UM = new THREE.Vector3(0, 0, -1);                // la franja (cilindro y Möbius) de lado a lado: b hacia la derecha
  // el mosaico: primero se acerca hasta que la hormiga llena la pantalla (15 % del tiempo) y luego se aleja despacio
  const ALTO_H = 0.5, hormigaEn = new THREE.Vector3();
  const logLerp = (a, b, u) => Math.exp(lerp(Math.log(a), Math.log(b), u));
  const alejar = (alto, m) => (m < M_ACERCA ? logLerp(alto, ALTO_H, suave(m / M_ACERCA)) : logLerp(ALTO_H, ALTO_M, suave((m - M_ACERCA) / (1 - M_ACERCA))));
  const zoom9 = e => (e.zoom9 === undefined ? 1 : lerp(1, 0.5, suave(e.zoom9)));
  const centroMosaico = (T, m) => T.lerp(hormigaEn, suave(lim(m / M_ACERCA)));

  // el mosaico del final: copias del dominio por toda la pantalla. El dominio se dibuja desde arriba en una textura
  // (con la hormiga, la botella y el rastro) y cada copia es un cuadrado con esa textura, llevado por su pegado
  // (reflejado si toca). En el cilindro y la cinta de Möbius solo hay copias hacia arriba y hacia abajo.
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { colorSpace: THREE.SRGBColorSpace });
  const camRT = new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 0.1, 20);
  camRT.position.set(R, r + 5, 0); camRT.up.set(1, 0, 0); camRT.lookAt(R, r, 0);
  escena.add(camRT);
  const mosaico = new THREE.Group(); escena.add(mosaico);
  let matBordes = null;
  {
    const geoCopia = new THREE.PlaneGeometry(S, S);
    geoCopia.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
    const matCopia = new THREE.MeshBasicMaterial({ map: rt.texture, side: THREE.DoubleSide });
    const conBorde = !P.R;
    // el pegado de la copia (i, j): i copias a la derecha, j hacia arriba
    const mapa = (i, j) => {
      const sa = (espacio === 'klein' || espacio === 'mobius' || espacio === 'proyectivo') && j % 2 ? -1 : 1;
      const sb = espacio === 'proyectivo' && i % 2 ? -1 : 1;
      return [sa, sb, i, j];
    };
    const NI = 15, NJ = conBorde ? 16 : 9;
    for (let i = -NI; i <= NI; i++) for (let j = -NJ; j <= NJ; j++) {
      if (conBorde && i !== 0) continue;
      const [sa, sb, ta, tb] = mapa(i, j), c = new THREE.Mesh(geoCopia, matCopia);
      c.position.set(R + S * tb, i === 0 && j === 0 ? r + 0.002 : r - 0.002, S * ta); c.scale.set(sb, 1, sa);
      mosaico.add(c);
    }
  }
  mosaico.visible = false;

  // las demás: de encima del cuadrado → lejos, mirando la superficie formada entera
  let lejos = null;
  if (!esToro) {
    // centrada en la superficie formada, con margen para lo que crece a mitad de camino (el cilindro de la botella)
    const esfera = s => {
      const caja = new THREE.Box3(), f = FORMAS[espacio](s);
      for (let i = 0; i <= 60; i++) for (let j = 0; j <= 60; j++) caja.expandByPoint(f(j / 60 - 0.5, i / 60 - 0.5, p));
      return caja.getBoundingSphere(new THREE.Sphere());
    };
    const fin = esfera(1), medio = esfera(0.5);
    const alto = Math.max(2.4 * fin.radius, 2.5 * (medio.radius + medio.center.distanceTo(fin.center)));
    const arriba = espacio === 'klein' ? new THREE.Vector3(KLEIN.arriba[0], KLEIN.arriba[1], 0).normalize() : U1;   // la botella, de pie
    lejos = { T: fin.center, d: new THREE.Vector3(...cfg.vista).normalize(), alto, arriba };
  }
  function camaraOtro(e) {
    const s = suave(e.lejos);
    tmpT.lerpVectors(T1, lejos.T, s);
    dir.lerpVectors(ARRIBA, lejos.d, s).normalize();
    const m = e.mosaico || 0;
    if (e.zoom9 !== undefined) tmpT.copy(TM); else if (m > 0) centroMosaico(tmpT, m);
    up.lerpVectors(U1, lejos.arriba, s).normalize();
    if (!P.R) up.lerp(UM, suave(lim((m - M_ACERCA) / (1 - M_ACERCA)))).normalize();             // la franja del cilindro y de Möbius, de lado a lado de la pantalla
    situar(tmpT, dir, up, lerp(FOV1, FOV0, s), m > 0 ? alejar(lerp(ALTO1, lejos.alto, s), m) * zoom9(e) : lerp(ALTO1, lejos.alto, s));
  }

  let pintado = '';
  function aplicar(e) {
    mosaico.visible = (e.mosaico || 0) > M_ACERCA;   // las copias, solo al empezar a alejarse
    if (titulo) titulo.style.opacity = 1 - lim((e.mosaico || 0) * 40);   // el título se va al empezar el mosaico
    doblar(e);
    matSup.opacity = e.toro; sup.visible = e.toro > 0.001;
    sup.scale.setScalar(lerp(0.9, 1, e.toro));
    plano(e.pose[0], e.pose[1], hormigaEn);
    (esToro ? camaraToro : camaraOtro)(e);
    const llano = esPlano(e);
    for (const pl of planos) pl.constant = llano ? S / 2 : 1e3;
    planos[0].constant = llano ? -(R - S / 2) : 1e3; planos[1].constant = llano ? R + S / 2 : 1e3;
    const f = superficieDe(e);
    for (const h of hormigas) {
      h.visible = e.hormiga > 0.001 && (llano || h.userData.propia);
      if (!h.visible) continue;
      ponerObjeto(h, f, llevar(h.userData.g, e.pose), 1.25 * e.hormiga);
      for (const pg of h.userData.patas) {
        const fs = e.d * S * 35 + pg.userData.fase;
        pg.rotation.y = e.andando ? 0.35 * Math.sin(fs) : pg.rotation.y * 0.85;
        pg.rotation.x = e.andando ? 0.12 * Math.max(0, Math.cos(fs)) * Math.sign(pg.position.z) : 0;
      }
    }
    for (const o of botellas) {
      const vis = e.objetos === undefined ? 1 : e.objetos;
      o.visible = sup.visible && vis > 0.01 && (llano || o.userData.propia);
      if (o.visible) ponerObjeto(o, f, llevar(o.userData.g, BOTELLA), sup.scale.x * vis);
    }
    const opc = { tramos: e.rastro, cb: e.cb, ca: e.ca, bordes: e.bordes, objetos: e.objetos === undefined ? 1 : Math.round(e.objetos * 20) / 20 };
    const clave = JSON.stringify(opc);
    if (clave !== pintado) { pintado = clave; pintor.pintar(opc); }
  }

  // el paso actual: el mayor data-b encendido; si se avanza uno, se anima; si no, se salta
  let paso = -1, desde = 0, notaActual = null;
  function pasoActual() {
    let b = 0;
    pasos.forEach(el => { if (el.classList.contains('on')) b = Math.max(b, +el.dataset.b); });
    return b;
  }
  function revisar() {
    const b = pasoActual();
    if (b === paso) return;
    const anima = b === paso + 1 && sl.classList.contains('active');
    paso = b; desde = anima ? performance.now() : -1e9;
    const texto = pasos.find(el => +el.dataset.b === b).dataset.nota || '';
    if (texto !== notaActual) {
      notaActual = texto;
      nota.classList.add('fuera');
      setTimeout(() => { if (notaActual === texto) { nota.textContent = texto; nota.classList.remove('fuera'); } }, anima ? 380 : 0);
    }
  }
  const mo = new MutationObserver(revisar);
  pasos.forEach(el => mo.observe(el, { attributes: true, attributeFilter: ['class'] }));

  // para revisar: ?t=1.5 congela el reloj del paso en ese segundo
  const congelado = /[?&]t=([\d.]+)/.exec(location.search);
  function ajustar() {
    const rc = lienzo.getBoundingClientRect();
    renderer.setPixelRatio(Math.min(3, (window.devicePixelRatio || 1) * (rc.width / lienzo.clientWidth || 1)));
    renderer.setSize(lienzo.clientWidth, lienzo.clientHeight, false);
    camara.aspect = lienzo.clientWidth / lienzo.clientHeight; camara.updateProjectionMatrix();
    if (matBordes) renderer.getDrawingBufferSize(matBordes.resolution);
  }
  let corriendo = false;
  // la hormiga con el teclado: W avanza, S retrocede, A y D giran (a su izquierda y a su derecha)
  const teclas = new Set();
  const nuestra = ev => sl.classList.contains('active') && paso >= PASO_LIBRE && paso !== 8 && 'wasd'.includes(ev.key.toLowerCase()) && ev.key.length === 1;
  document.addEventListener('keydown', ev => { if (nuestra(ev)) { ev.preventDefault(); ev.stopPropagation(); teclas.add(ev.key.toLowerCase()); } }, true);
  document.addEventListener('keyup', ev => teclas.delete(ev.key.toLowerCase()), true);
  window.addEventListener('blur', () => teclas.clear());
  let antes = performance.now();
  function moverConTeclado() {
    const ahora = performance.now(), dt = Math.min(0.05, (ahora - antes) / 1000); antes = ahora;
    const L = cfg.libre;
    if (paso < PASO_LIBRE) { L.pose = null; L.rastro = []; L.d = 0; L.andando = false; L.movida = false; return; }
    if (esToro && paso === PASO_LIBRE && ahora - desde < 2500 && !L.movida) { L.pose = null; return; }
    if (paso === 8) return;
    if (paso >= 9 && !L.en9 && L.pose) { L.pose = alCentro(L.pose, 1); L.en9 = true; }
    if (paso < 9) L.en9 = false;
    if (!L.pose) {
      const fin = cfg.ruta[cfg.ruta.length - 1]; L.pose = enCaminata(fin, 1).pose.slice();
      if (esToro) L.pose = alCentro(L.pose, 1);
      // para revisar: ?mover=0.7 hace que la hormiga avance esa distancia al llegar a este paso
      const m = /[?&]mover=([\d.]+)/.exec(location.search);
      if (m) { const { tramos, fin: f } = trazar(P, L.pose, +m[1]); tramos.forEach(tr => L.rastro.push([[tr.a0, tr.b0], [tr.a1, tr.b1]])); L.pose = f; L.d = +m[1]; }
    }
    const giro = (teclas.has('a') ? 1 : 0) - (teclas.has('d') ? 1 : 0), marcha = (teclas.has('w') ? 1 : 0) - (teclas.has('s') ? 1 : 0);
    if (giro) L.pose[2] += giro * 2.2 * dt * (L.pose[3] ? -1 : 1);   // si va reflejada, su izquierda es la derecha del mapa
    L.andando = marcha !== 0;
    if (giro || marcha) L.movida = true;
    if (!marcha) return;
    const atras = marcha < 0, ida = [L.pose[0], L.pose[1], L.pose[2] + (atras ? Math.PI : 0), L.pose[3]];
    const { tramos, fin } = trazar(P, ida, 0.28 * dt);
    if (atras) fin[2] -= Math.PI;
    for (const tr of tramos) {
      const ult = L.rastro[L.rastro.length - 1];
      if (ult && Math.abs(ult[1][0] - tr.a0) < 1e-9 && Math.abs(ult[1][1] - tr.b0) < 1e-9 && Math.abs(ult.h - tr.h) < 1e-9) ult[1] = [tr.a1, tr.b1];
      else { const s = [[tr.a0, tr.b0], [tr.a1, tr.b1]]; s.h = tr.h; L.rastro.push(s); }
    }
    if (L.rastro.length > 800) L.rastro.splice(0, L.rastro.length - 800);
    L.pose = fin; L.d += 0.28 * dt;
  }
  // girar la superficie formada con el ratón (alrededor de su centro); al cortarla vuelve sola a su lugar
  const giro = new THREE.Quaternion(), qa = new THREE.Quaternion(), ejeX = new THREE.Vector3(), ejeY = new THREE.Vector3();
  let arrastre = null;
  if (!esToro) {
    lienzo.classList.add('interactivo');
    lienzo.addEventListener('pointerdown', ev => { if (paso === 6) { arrastre = [ev.clientX, ev.clientY]; lienzo.setPointerCapture(ev.pointerId); } });
    lienzo.addEventListener('pointermove', ev => {
      if (!arrastre) return;
      const dx = ev.clientX - arrastre[0], dy = ev.clientY - arrastre[1]; arrastre = [ev.clientX, ev.clientY];
      ejeY.copy(camara.up).normalize(); ejeX.setFromMatrixColumn(camara.matrixWorld, 0).normalize();
      giro.premultiply(qa.setFromAxisAngle(ejeY, dx * 0.008)).premultiply(qa.setFromAxisAngle(ejeX, dy * 0.008));
    });
    lienzo.addEventListener('pointerup', () => { arrastre = null; });
    lienzo.addEventListener('click', ev => ev.stopPropagation());
  }
  function ponerGiro() {
    if (esToro) return;
    if (paso !== 6) giro.slerp(qa.identity(), paso === 7 ? 0.08 : 1);
    const T = lejos.T;
    raiz.quaternion.copy(giro);
    raiz.position.copy(T).sub(T.clone().applyQuaternion(giro));
  }
  const cuadro = () => {
    if (!corriendo) return;
    revisar();
    moverConTeclado();
    ponerGiro();
    const seg = congelado ? +congelado[1] : (performance.now() - desde) / 1000;
    aplicar(estado(cfg, paso, lim(seg / durac[Math.max(0, Math.min(paso, durac.length - 1))])));
    if (mosaico.visible) {                       // primero el dominio, desde arriba, a la textura de las copias
      mosaico.visible = false;
      renderer.setRenderTarget(rt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(escena, camRT);
      renderer.setRenderTarget(null); renderer.setClearColor(0xffffff, 0);
      mosaico.visible = true;
    }
    renderer.render(escena, camara);
    requestAnimationFrame(cuadro);
  };
  const activa = () => {
    if (sl.classList.contains('active')) { if (!corriendo) { corriendo = true; ajustar(); requestAnimationFrame(cuadro); } }
    else corriendo = false;
  };
  window.addEventListener('resize', () => { if (corriendo) ajustar(); });
  new MutationObserver(activa).observe(sl, { attributes: true, attributeFilter: ['class'] });
  revisar();
  activa();
}

Array.prototype.forEach.call(document.querySelectorAll('.slide.hm'), lamina);
