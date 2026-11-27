// Ajustes de rendimiento para las escenas de 3-dimensional.space.
// servir-https.py inyecta este módulo en cada escena, justo después del importmap, así que corre
// antes que el código de la escena y comparte con ella los módulos "three" y "3ds".
// Sin await de nivel superior: así la escena no arranca antes de que estos parches estén puestos.
// La calidad se elige en el menú (localStorage "calidad") o con ?calidad=minima|baja|media|alta|original.

import * as THREE from 'three';
import * as T from '3ds';

const PRESETS = {
  //          resolución en gafas   pixel ratio en PC  pasos de rayo  distancia  umbral
  minima:   { xrScale: 0.35, pixelRatio: 0.5,  maxSteps: 32,  maxDist: 12, threshold: 0.002 },
  baja:     { xrScale: 0.5,  pixelRatio: 0.75, maxSteps: 50,  maxDist: 20, threshold: 0.001 },
  media:    { xrScale: 0.7,  pixelRatio: 1.0,  maxSteps: 80,  maxDist: 30, threshold: 0.0005 },
  alta:     { xrScale: 1.0,  pixelRatio: 2.0,  maxSteps: 100, maxDist: 50, threshold: 0.0001 },
};

let level = new URLSearchParams(location.search).get('calidad');
if (!level) { try { level = localStorage.getItem('calidad'); } catch (e) { /* sin almacenamiento */ } }
if (!(level in PRESETS) && level !== 'original') level = 'media';
const P = PRESETS[level];

if (P) {
  // 1. Sin MSAA: en un trazador de rayos a pantalla completa el antialiasing multiplica el coste por pixel.
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (type === 'webgl2' || type === 'webgl') attrs = { ...(attrs || {}), antialias: false };
    return getContext.call(this, type, attrs);
  };

  // 2. Menos pixeles: en PC limita el pixel ratio; en las gafas baja la resolución del framebuffer XR
  //    y activa el renderizado foveado (el Quest dibuja la periferia a menor resolución).
  const setPixelRatio = THREE.WebGLRenderer.prototype.setPixelRatio;
  THREE.WebGLRenderer.prototype.setPixelRatio = function (value) {
    setPixelRatio.call(this, Math.min(value, P.pixelRatio));
    if (this.xr && !this.__perf) {
      this.__perf = true;
      this.xr.setFramebufferScaleFactor(P.xrScale);
      if (this.xr.setFoveation) this.xr.setFoveation(1);
    }
  };

  // 3. Rayos más cortos: menos pasos de ray marching y menor distancia máxima.
  //    En VR cada ojo usa una copia ("fakeCameras"), así que se ajustan también.
  {
    const limit = (cam) => {
      if (!cam || cam.__perf) return;
      cam.__perf = true;
      const apply = (c) => {
        if ('maxSteps' in c) c.maxSteps = Math.min(c.maxSteps, P.maxSteps);
        if ('maxDist' in c) c.maxDist = Math.min(c.maxDist, P.maxDist);
        if ('threshold' in c) c.threshold = Math.max(c.threshold, P.threshold);
      };
      apply(cam);
      if (cam.fakeCameras) for (const k in cam.fakeCameras) apply(cam.fakeCameras[k]);
    };
    for (const name of ['VRRenderer', 'BasicRenderer', 'Renderer']) {
      const R = T[name];
      if (!R || !R.prototype || R.prototype.__perf) continue;
      R.prototype.__perf = true;
      const build = R.prototype.build;
      if (build) R.prototype.build = function (...a) { limit(this.camera); return build.apply(this, a); };
      const render = R.prototype.render;
      if (render) R.prototype.render = function (...a) { limit(this.camera); return render.apply(this, a); };
    }
  }
  console.info(`[perf-vr] calidad ${level}`, P);
}
