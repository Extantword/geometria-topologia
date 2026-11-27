// Los círculos máximos de la figura «ninguna paralela»: la misma geometría para el dibujo plano (proyección de
// frente de la mitad visible de la esfera) y para la escena 3D que sale de él. Esfera unitaria, y hacia arriba, la
// vista desde +z.
//  · ℓ: un meridiano (λ = −40°), que se ve como un arco abombado a la izquierda entre los polos.
//  · m: el meridiano por P (λ = 35°); P en el ecuador, el punto de m más a la derecha. ℓ y m se cortan en los polos.
//  · otro círculo máximo por P y por un punto Q de ℓ: corta a ℓ en Q (y en el opuesto, que no se ve).
const rad = g => g * Math.PI / 180;
const meridianoEn = (lam, fi) => [Math.cos(fi) * Math.sin(lam), Math.sin(fi), Math.cos(fi) * Math.cos(lam)];
export const LAM_L = rad(-40), LAM_M = rad(35);
export const P = meridianoEn(LAM_M, 0), Q = meridianoEn(LAM_L, rad(52)), N = [0, 1, 0], S = [0, -1, 0];
const norma = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// un círculo máximo dado por dos de sus puntos (u, v ortonormales en su plano), n + 1 puntos
function circulo(u, v, n = 360) {
  return Array.from({ length: n + 1 }, (_, i) => { const t = 2 * Math.PI * i / n; return u.map((x, k) => Math.cos(t) * x + Math.sin(t) * v[k]); });
}
export const ELL = circulo(meridianoEn(LAM_L, 0), N);
export const EME = circulo(P, N);
export const INCL = (() => { const nn = norma(cruz(P, Q)); return circulo(P, norma(cruz(nn, P))); })();
// la proyección de frente de lo visible (z ≥ 0): una lista de polilíneas en coordenadas de pantalla
export function proyectar(pts, cx, cy, R) {
  const trozos = [];
  let actual = null;
  for (const p of pts) {
    if (p[2] < -1e-9) { actual = null; continue; }
    if (!actual) { actual = []; trozos.push(actual); }
    actual.push([cx + R * p[0], cy - R * p[1]]);
  }
  return trozos.filter(t => t.length > 1);
}
export const aPantalla = (p, cx, cy, R) => [cx + R * p[0], cy - R * p[1]];
