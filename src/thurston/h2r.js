import { createProductScene } from './product.js';
// H² × ℝ: floors tiled by right-angled pentagons {5,4}, four around each vertex.
createProductScene({ kappa: -1, p: 5, q: 4, radius: 4.5, floors: 9, floorHeight: 0.9, scale: 2.5, title: 'pentágonos' });
