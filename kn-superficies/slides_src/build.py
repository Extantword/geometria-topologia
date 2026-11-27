"""Arma ../slides.html a partir de la plantilla.

    python3 slides_src/build.py

Como en las láminas de MCMC hamiltoniano: incrusta las fuentes (fonts.css, anton.css, math.css), los datos de datos/
({{JSON:nombre}} → datos/nombre.json) y además los módulos de src/ empaquetados con rolldown ({{JS:nombre}} → src/nombre.js
con three.js adentro), para que la presentación sea un solo archivo.

Los encajes se precalculan aparte:
    node herramientas/buscar_rotaciones.mjs 3 12   # sistemas de rotación de género mínimo → datos/rotaciones.json
    node herramientas/precalcular.mjs              # esfera con asas y recorridos → datos/encajes.json
"""
import re
import subprocess
import tempfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
SALIDA = RAIZ / 'slides.html'


def datos(nombre):
    return (AQUI / 'datos' / f'{nombre}.json').read_text(encoding='utf-8')


def modulo(nombre):
    with tempfile.TemporaryDirectory() as tmp:
        salida = Path(tmp) / f'{nombre}.js'
        subprocess.run(['npx', 'rolldown', str(RAIZ / 'src' / f'{nombre}.js'), '--format', 'iife', '--minify',
                        '--file', str(salida)], cwd=RAIZ, check=True, capture_output=True)
        js = salida.read_text(encoding='utf-8')
    return js.replace('</script', '<\\/script')


def main():
    plantilla = (AQUI / 'plantilla.html').read_text(encoding='utf-8')
    plantilla = plantilla.replace('{{FUENTES}}', (AQUI / 'fonts.css').read_text(encoding='utf-8')
                                  + (AQUI / 'anton.css').read_text(encoding='utf-8')
                                  + (AQUI / 'math.css').read_text(encoding='utf-8'))
    plantilla = re.sub(r'\{\{JSON:([\w-]+)\}\}', lambda m: datos(m.group(1)), plantilla)
    plantilla = re.sub(r'\{\{JS:([\w-]+)\}\}', lambda m: modulo(m.group(1)), plantilla)
    SALIDA.write_text(plantilla, encoding='utf-8')
    print(f'{SALIDA.name}: {SALIDA.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
