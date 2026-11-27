import fs from 'node:fs';
import { encajar, genero } from '../src/encaje.js';
const datos = JSON.parse(fs.readFileSync(new URL('../slides_src/datos/rotaciones.json', import.meta.url)));
for (const n of Object.keys(datos).map(Number).sort((a,b)=>a-b)) {
  const d = datos[n]; if (!d.ok) { console.log(n, 'sin encaje óptimo'); continue; }
  const t0 = performance.now();
  try {
    const r = encajar(d.rot, { semilla: 7 });
    console.log(`K${n}: g=${r.g} (γ=${genero(n)}) nodos=${r.mapa.nodos.length} holgura=${r.h.toFixed(4)} ciclos=${r.ciclos.map(c=>c.dardos.length)} ${(performance.now()-t0).toFixed(0)}ms`);
  } catch (e) { console.log(n, 'ERROR', e.message); }
}
