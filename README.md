# Geometría y topología

Presentación de geometría (de Euclides a las geometrías no euclídeas) y topología (superficies, pegados, 3-variedades planas y las ocho geometrías de Thurston), más simulaciones de 3-variedades para realidad virtual (Meta Quest, WebXR + three.js + Vite).

**Presentación:** <https://extantword.github.io/geometria-topologia/>

- `hormiga/slides.html`: la presentación completa (`python3 hormiga/slides_src/build.py` la arma).
- `kn-superficies/`, `triqui/`: láminas incluidas en la presentación.
- `npm install && npm run dev`: servidor HTTPS en la red local (puerto 5173) para las escenas de VR y el menú de Thurston; `npm run presentar` abre la presentación servida por Vite.
- `referencias/`: scripts auxiliares; los proyectos de terceros (3-dimensional.space, non-euclidean_VR) no se incluyen.
