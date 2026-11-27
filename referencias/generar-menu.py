#!/usr/bin/env python3
"""Genera escenas.html: un menú con todas las escenas de 3-dimensional-space/examples.

Busca cada carpeta con index.html, lee su <title> y su miniatura, la agrupa por geometría
y marca las que son para gafas (las que usan thurstonVR o dicen VR en el título).
Uso:  python3 generar-menu.py
"""
import html, os, re, json

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.join(here, '3-dimensional-space', 'examples')

GROUPS = [
    ('euc', 'Euclídeo E³ (toro, Klein, Hantzsche–Wendt…)'),
    ('sph', 'Esférico S³'),
    ('hyp', 'Hiperbólico H³'),
    ('s2e', 'S² × E'),
    ('h2e', 'H² × E'),
    ('nil', 'Nil'),
    ('sol', 'Sol'),
    ('sl2', 'SL(2, ℝ) universal'),
    ('basics', 'Básicos de la biblioteca'),
]
group_names = dict(GROUPS)

scenes = []
for dirpath, dirnames, filenames in os.walk(root):
    dirnames[:] = sorted(d for d in dirnames if d not in ('library', 'css', 'images', 'jsm'))
    if 'index.html' not in filenames or dirpath == root:
        continue
    rel = os.path.relpath(dirpath, root).replace(os.sep, '/')
    with open(os.path.join(dirpath, 'index.html'), encoding='utf-8', errors='replace') as f:
        src = f.read()
    m = re.search(r'<title>(.*?)</title>', src, re.S | re.I)
    title = html.unescape(m.group(1).strip()) if m else rel
    vr = 'thurstonVR' in src or bool(re.search(r'\bVR\b', title))
    thumb = next((t for t in ('thumbnail.png', 'thumbnail.jpg') if t in filenames), None)
    top = rel.split('/')[0]
    scenes.append({
        'path': rel + '/index.html',
        'title': title,
        'vr': vr,
        'thumb': rel + '/' + thumb if thumb else None,
        'group': top if top in group_names else 'otros',
    })

# results of probar-escenas.py, when available
status_file = os.path.join(here, 'escenas-estado.json')
status = json.load(open(status_file, encoding='utf-8')) if os.path.exists(status_file) else {}
for s in scenes:
    s['ok'] = status.get(s['path'], {}).get('estado', 'ok') == 'ok'

order = [g for g, _ in GROUPS] + ['otros']
group_names['otros'] = 'Otros (videos, experimentos, trazado de rayos)'
scenes.sort(key=lambda s: (order.index(s['group']), not s['vr'], s['title'].lower()))

page = '''<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Escenas · 3-dimensional.space</title>
<style>
  :root { --bg: #ffffff; --ink: #151a24; --muted: #687284; --line: #e2e6ed; --card: #f5f7fa; --accent: #2950d4; --vr: #c2338a; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.4 system-ui, sans-serif; padding: 20px max(16px, 3vw) 40px; }
  header { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: center; margin-bottom: 8px; }
  h1 { margin: 0; font-size: 1.5rem; }
  .bar { display: flex; gap: 8px; flex-wrap: wrap; }
  .bar button { font: inherit; font-size: 15px; padding: 8px 14px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; }
  .bar button[aria-pressed="true"] { background: var(--accent); color: #fff; border-color: var(--accent); }
  input[type="search"] { font: inherit; padding: 8px 12px; border-radius: 8px; border: 1px solid var(--line); min-width: 220px; }
  h2 { font-size: 1.05rem; margin: 26px 0 10px; color: var(--muted); font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; }
  a.card { display: grid; grid-template-rows: auto 1fr; text-decoration: none; color: inherit; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--card); }
  a.card:hover, a.card:focus-visible { border-color: var(--accent); outline: 2px solid var(--accent); }
  .thumb { aspect-ratio: 16 / 10; background: #dde3ec center / cover no-repeat; }
  .meta { padding: 9px 11px; display: grid; gap: 4px; }
  .title { font-size: 15px; font-weight: 500; }
  .path { font-size: 12px; color: var(--muted); font-family: ui-monospace, monospace; overflow-wrap: anywhere; }
  .broken { justify-self: start; font-size: 12px; font-weight: 600; color: #fff; background: #8a93a3; padding: 1px 8px; border-radius: 99px; }
  a.card.is-broken { opacity: 0.6; }
  .vr { justify-self: start; font-size: 12px; font-weight: 600; color: #fff; background: var(--vr); padding: 1px 8px; border-radius: 99px; }
  .count { color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<header>
  <h1>Escenas</h1>
  <div class="bar">
    <button id="only-vr" aria-pressed="false">Solo para gafas (VR)</button>
    <button id="hide-broken" aria-pressed="true">Ocultar las que no cargan</button>
  </div>
  <div class="bar" role="group" aria-label="Calidad">
    <span class="count">Calidad:</span>
    <button data-q="minima">Mínima</button><button data-q="baja">Baja</button><button data-q="media">Media</button><button data-q="alta">Alta</button><button data-q="original">Original</button>
  </div>
  <input type="search" id="q" placeholder="Buscar (torus, klein, hyp…)" aria-label="Buscar escena">
  <span class="count" id="count"></span>
</header>
<main id="list"></main>
<script>
const SCENES = __SCENES__;
const GROUPS = __GROUPS__;
let onlyVR = false, hideBroken = true;
function render() {
  const q = document.getElementById('q').value.trim().toLowerCase();
  const list = document.getElementById('list');
  list.textContent = '';
  let shown = 0;
  for (const [g, name] of GROUPS) {
    const items = SCENES.filter(s => s.group === g && (!onlyVR || s.vr) && (!hideBroken || s.ok) &&
      (!q || (s.title + ' ' + s.path).toLowerCase().includes(q)));
    if (!items.length) continue;
    const h = document.createElement('h2'); h.textContent = `${name} · ${items.length}`; list.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'grid';
    for (const s of items) {
      const a = document.createElement('a'); a.className = 'card'; a.href = s.path;
      const t = document.createElement('div'); t.className = 'thumb';
      if (s.thumb) t.style.backgroundImage = `url("${s.thumb}")`;
      const m = document.createElement('div'); m.className = 'meta';
      m.innerHTML = '<span class="title"></span><span class="path"></span>';
      m.querySelector('.title').textContent = s.title;
      m.querySelector('.path').textContent = s.path.replace('/index.html', '');
      if (s.vr) { const b = document.createElement('span'); b.className = 'vr'; b.textContent = 'VR'; m.prepend(b); }
      if (!s.ok) { a.classList.add('is-broken'); const b = document.createElement('span'); b.className = 'broken'; b.textContent = 'no carga'; m.prepend(b); }
      a.append(t, m); grid.appendChild(a); shown++;
    }
    list.appendChild(grid);
  }
  document.getElementById('count').textContent = `${shown} de ${SCENES.length} escenas`;
}
const btn = document.getElementById('only-vr');
btn.addEventListener('click', () => { onlyVR = !onlyVR; btn.setAttribute('aria-pressed', onlyVR); render(); });
document.getElementById('q').addEventListener('input', render);
const hb = document.getElementById('hide-broken');
hb.addEventListener('click', () => { hideBroken = !hideBroken; hb.setAttribute('aria-pressed', hideBroken); render(); });
// quality used by perf-vr.js in every scene (same origin, so localStorage is shared)
let quality = 'media';
try { quality = localStorage.getItem('calidad') || 'media'; } catch (e) {}
const qButtons = document.querySelectorAll('[data-q]');
const showQ = () => qButtons.forEach(b => b.setAttribute('aria-pressed', b.dataset.q === quality));
qButtons.forEach(b => b.addEventListener('click', () => {
  quality = b.dataset.q; showQ();
  try { localStorage.setItem('calidad', quality); } catch (e) {}
}));
showQ();
render();
</script>
</body>
</html>
'''
page = page.replace('__SCENES__', json.dumps(scenes, ensure_ascii=False))
page = page.replace('__GROUPS__', json.dumps([[g, group_names[g]] for g in order], ensure_ascii=False))
out = os.path.join(root, 'escenas.html')
with open(out, 'w', encoding='utf-8') as f:
    f.write(page)
print(f'{len(scenes)} escenas ({sum(s["vr"] for s in scenes)} VR, {sum(not s["ok"] for s in scenes)} marcadas sin cargar) -> {out}')
