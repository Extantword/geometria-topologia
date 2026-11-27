// dibujo plano (después de relajar) a SVG, para revisar:  node herramientas/svg.mjs n salida.svg
import fs from 'node:fs';
import { encajar } from '../src/encaje.js';
const datos = JSON.parse(fs.readFileSync(new URL('../slides_src/datos/rotaciones.json', import.meta.url)));
const n = +process.argv[2], t0 = performance.now(), r = encajar(datos[n].rot, { semilla: 7 });
const P = p => [(p[0] * 380 + 400).toFixed(1), (-p[1] * 380 + 400).toFixed(1)];
let s = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" style="background:#fff"><circle cx="400" cy="400" r="380" fill="none" stroke="#ccc"/>`;
for (const e of r.mapa.aristas) {
  if (e.k[0] === 'b') continue;
  const [x1, y1] = P(r.pos[e.a]), [x2, y2] = P(r.pos[e.b]);
  const col = { e: '#222', x: '#2f6fd0', s: '#aaa' }[e.k[0]];
  s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.5"/>`;
}
r.mapa.nodos.forEach((nd, a) => { const [x, y] = P(r.pos[a]);
  s += nd.tipo === 'v' ? `<circle cx="${x}" cy="${y}" r="7" fill="#e2701b"/><text x="${x}" y="${+y-10}" font-size="13">${nd.v}</text>` : `<circle cx="${x}" cy="${y}" r="${nd.tipo[0]==='h'?5:2.5}" fill="${nd.tipo[0]==='h'?'#3d9a3a':'#2f6fd0'}"/>`; });
fs.writeFileSync(process.argv[3], s + '</svg>');
console.log(`K${n}: ${(performance.now() - t0).toFixed(0)} ms`);
