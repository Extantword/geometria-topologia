#!/usr/bin/env python3
"""Abre cada escena en Chrome sin ventana y anota cuáles se ven y cuáles salen vacías o con error.

Usa la calidad "original" (sin perf-vr.js), así que mide la escena tal como viene.
Necesita servir-https.py corriendo en el puerto 8443. Escribe escenas-estado.json, que
generar-menu.py usa para marcar las escenas que no cargan.
Uso:  python3 probar-escenas.py [hilos]
"""
import concurrent.futures as cf, json, os, re, subprocess, sys, tempfile
from PIL import Image, ImageStat

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '3-dimensional-space', 'examples')
workers = int(sys.argv[1]) if len(sys.argv) > 1 else 6
out_dir = tempfile.mkdtemp(prefix='escenas-')

pages = []
for dirpath, dirnames, filenames in os.walk(root):
    dirnames[:] = sorted(d for d in dirnames if d not in ('library', 'css', 'images', 'jsm'))
    if 'index.html' in filenames and dirpath != root:
        pages.append(os.path.relpath(dirpath, root).replace(os.sep, '/') + '/index.html')

def probe(rel):
    shot = os.path.join(out_dir, rel.replace('/', '_') + '.png')
    url = f'https://127.0.0.1:8443/{rel}?calidad=original'
    try:
        p = subprocess.run(
            ['google-chrome', '--headless=new', '--ignore-certificate-errors', '--use-angle=swiftshader',
             '--enable-unsafe-swiftshader', '--window-size=800,500', '--virtual-time-budget=8000',
             '--enable-logging=stderr', '--v=0', f'--screenshot={shot}', url],
            capture_output=True, text=True, timeout=120)
        log = p.stderr
    except subprocess.TimeoutExpired:
        return rel, {'estado': 'timeout'}
    errors = sorted(set(re.findall(r'(Uncaught [^"]{0,160}|ERROR: \d+:\d+:[^"]{0,120})', log)))[:3]
    if not os.path.exists(shot):
        return rel, {'estado': 'sin captura', 'errores': errors}
    img = Image.open(shot).convert('L')
    w, h = img.size
    center = img.crop((int(w * 0.1), int(h * 0.12), int(w * 0.9), int(h * 0.9)))  # skip stats and GUI panels
    std = ImageStat.Stat(center).stddev[0]
    estado = 'ok' if std > 4 else 'vacía'
    if errors and estado != 'ok':
        estado = 'error'
    return rel, {'estado': estado, 'contraste': round(std, 1), 'errores': errors}

results = {}
with cf.ThreadPoolExecutor(workers) as ex:
    for i, (rel, r) in enumerate(ex.map(probe, pages), 1):
        results[rel] = r
        print(f'[{i}/{len(pages)}] {r["estado"]:<10} {rel}', flush=True)

with open(os.path.join(here, 'escenas-estado.json'), 'w', encoding='utf-8') as f:
    json.dump(results, f, ensure_ascii=False, indent=1)
counts = {}
for r in results.values():
    counts[r['estado']] = counts.get(r['estado'], 0) + 1
print('resumen:', counts, '| capturas en', out_dir)
