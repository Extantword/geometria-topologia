import * as THREE from 'three';

// Flat closed 3-manifolds as quotients R^3 / G of a cube of side L.
// The cube of the universal cover with integer index (i, j, k) is the image of the
// fundamental domain [-L/2, L/2]^3 under   p -> center(i,j,k) + linear(i,j,k) * p.
// linear() is the part that the group element applies when you cross faces.
export const SPACES = [
  {
    id: 'torus',
    name: '3-toro  T³',
    desc: 'Pegando caras opuestas del cubo por traslaciones. Todas las copias son idénticas.',
    linear: () => [1, 1, 1],
  },
  {
    id: 'klein',
    name: 'Botella de Klein × S¹',
    desc: 'Al cruzar en la dirección x, el espacio se refleja en y (glide reflection). No orientable: el triedro rojo-verde-azul cambia de mano.',
    linear: (i) => [1, i % 2 === 0 ? 1 : -1, 1],
  },
  {
    id: 'halfturn',
    name: 'Espacio de media vuelta',
    desc: 'Al cruzar en la dirección x, el espacio gira 180° alrededor del eje x. Orientable, pero las copias aparecen giradas.',
    linear: (i) => (i % 2 === 0 ? [1, 1, 1] : [1, -1, -1]),
  },
];

export function cellMatrix(space, i, j, k, L, target = new THREE.Matrix4()) {
  const [sx, sy, sz] = space.linear(i, j, k);
  return target.set(
    sx, 0, 0, i * L,
    0, sy, 0, j * L,
    0, 0, sz, k * L,
    0, 0, 0, 1,
  );
}
