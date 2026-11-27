"""Arma ../slides.html a partir de la plantilla.

    python3 slides_src/build.py

Como en las láminas de MCMC hamiltoniano: incrusta las fuentes (fonts.css, anton.css, math.css) y los módulos de src/
empaquetados con rolldown ({{JS:nombre}} → src/nombre.js con three.js adentro), para que la presentación sea un solo archivo.
"""
import re
import subprocess
import tempfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
SALIDA = RAIZ / 'slides.html'


def datos(nombre):
    # los datos de las láminas de K_n viven en su propia presentación
    for d in [AQUI / 'datos', RAIZ.parent / 'kn-superficies' / 'slides_src' / 'datos']:
        if (d / f'{nombre}.json').exists():
            return (d / f'{nombre}.json').read_text(encoding='utf-8')
    raise FileNotFoundError(nombre)


def imagen(nombre):
    import base64
    return 'data:image/jpeg;base64,' + base64.b64encode((AQUI / 'img' / f'{nombre}.jpg').read_bytes()).decode()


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
    plantilla = re.sub(r'\{\{IMG:([\w-]+)\}\}', lambda m: imagen(m.group(1)), plantilla)
    plantilla = re.sub(r'\{\{JS:([\w-]+)\}\}', lambda m: modulo(m.group(1)), plantilla)
    SALIDA.write_text(plantilla, encoding='utf-8')
    print(f'{SALIDA.name}: {SALIDA.stat().st_size / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
