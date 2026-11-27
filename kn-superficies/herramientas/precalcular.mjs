// Precalcula los encajes (esfera para g = 0; placa con g agujeros para g ≥ 1):  node herramientas/precalcular.mjs [n …]
//   lee slides_src/datos/rotaciones.json, escribe slides_src/datos/encajes.json
import fs from 'node:fs';
import { encajarEnEsfera } from '../src/esfera.js';
import { encajarEnPretzel } from '../src/pretzel.js';
import { genero } from '../src/encaje.js';
const dir = new URL('../slides_src/datos/', import.meta.url);
const rot = JSON.parse(fs.readFileSync(new URL('rotaciones.json', dir)));
const archivo = new URL('encajes.json', dir);
const res = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo)) : {};
const pedidos = process.argv.slice(2).map(Number);
const r4 = x => Math.round(x * 1e4) / 1e4;
const redondear = o => Array.isArray(o) ? o.map(redondear) : typeof o === 'number' ? r4(o) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, redondear(v)])) : o;
for (const n of Object.keys(rot).map(Number).sort((a, b) => a - b)) {
  if (pedidos.length && !pedidos.includes(n)) continue;
  if (!rot[n].ok) { console.log(`K${n}: sin encaje de género mínimo todavía`); continue; }
  let ok = false;
  for (let semilla = 7; semilla < 30 && !ok; semilla += 3) {
    const t0 = performance.now();
    try {
      const e = genero(n) === 0 ? encajarEnEsfera(rot[n].rot, { semilla }) : encajarEnPretzel(rot[n].rot, { semilla });
      console.log(`K${n}: género ${e.g}, ${(performance.now() - t0).toFixed(0)} ms (semilla ${semilla})`);
      res[n] = redondear(e); ok = true;
    } catch (err) { console.log(`K${n} semilla ${semilla}: ${err.message}`); }
  }
  fs.writeFileSync(archivo, JSON.stringify(res));
}
console.log((fs.statSync(archivo).size / 1e3).toFixed(0), 'kB');
