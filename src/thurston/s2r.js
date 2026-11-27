import { createProductScene } from './product.js';
// S² × ℝ: floors tiled by the 12 pentagons of the dodecahedron {5,3}.
createProductScene({ kappa: 1, p: 5, q: 3, radius: Infinity, floors: 11, floorHeight: 0.9, scale: 2.5, title: 'pentágonos' });
