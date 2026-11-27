// Busca, para cada n, un sistema de rotación de K_n con el número máximo de caras
// F = E − V + 2 − 2γ,  γ = ⌈(n−3)(n−4)/12⌉  (Ringel–Youngs).  Recocido simulado sobre las rotaciones.
//   node herramientas/buscar_rotaciones.mjs 3 12  →  slides_src/datos/rotaciones.json
import fs from 'node:fs';
const [a = 3, b = 12] = process.argv.slice(2).map(Number);
const salida = new URL('../slides_src/datos/rotaciones.json', import.meta.url);
const previo = fs.existsSync(salida) ? JSON.parse(fs.readFileSync(salida)) : {};

const genero = n => n < 3 ? 0 : Math.max(0, Math.ceil((n - 3) * (n - 4) / 12));

function caras(n, rot, pos) {
  // dardo (u→v): siguiente = (v → predecesor de u en rot[v])
  const visto = new Uint8Array(n * n); let F = 0;
  for (let u = 0; u < n; u++) for (const v of rot[u]) {
    if (visto[u * n + v]) continue; F++;
    let x = u, y = v;
    while (!visto[x * n + y]) {
      visto[x * n + y] = 1;
      const r = rot[y], i = pos[y][x];
      const z = r[(i - 1 + r.length) % r.length];
      x = y; y = z;
    }
  }
  return F;
}

function buscar(n, limiteMs) {
  const E = n * (n - 1) / 2, meta = E - n + 2 - 2 * genero(n);
  const t0 = Date.now();
  let mejor = null, mejorF = -1;
  while (Date.now() - t0 < limiteMs) {
    const rot = [], pos = [];
    for (let u = 0; u < n; u++) {
      const r = []; for (let v = 0; v < n; v++) if (v !== u) r.push(v);
      for (let i = r.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [r[i], r[j]] = [r[j], r[i]]; }
      rot.push(r); pos.push(new Int32Array(n));
      r.forEach((v, i) => pos[u][v] = i);
    }
    let F = caras(n, rot, pos), T = 1.2;
    if (F > mejorF) { mejorF = F; mejor = rot.map(x => x.slice()); }
    const pasos = 400000 * n;
    for (let it = 0; it < pasos && F < meta; it++) {
      const u = Math.random() * n | 0, r = rot[u], d = r.length;
      const i = Math.random() * d | 0, j = Math.random() * d | 0;
      if (i === j) continue;
      [r[i], r[j]] = [r[j], r[i]]; pos[u][r[i]] = i; pos[u][r[j]] = j;
      const F2 = caras(n, rot, pos);
      if (F2 >= F || Math.random() < Math.exp((F2 - F) / T)) F = F2;
      else { [r[i], r[j]] = [r[j], r[i]]; pos[u][r[i]] = i; pos[u][r[j]] = j; }
      T = Math.max(0.05, T * 0.99999);
      if (F > mejorF) { mejorF = F; mejor = rot.map(x => x.slice()); }
    }
    if (mejorF >= meta) break;
  }
  return { F: mejorF, meta, rot: mejor };
}

const res = { ...previo };
for (let n = a; n <= b; n++) {
  if (res[n] && res[n].ok) { console.log(n, 'ya está'); continue; }
  const r = buscar(n, n <= 9 ? 60000 : 900000);
  const g = (n * (n - 1) / 2 - n + 2 - r.F) / 2;
  console.log(`K${n}: F=${r.F} (meta ${r.meta}), género ${g} (γ=${genero(n)})`);
  res[n] = { n, genero: g, ok: r.F === r.meta, rot: r.rot };
  fs.writeFileSync(salida, JSON.stringify(res));
}
