// Block world in our own drawing, to show how redstone circuits work.
import * as THREE from 'three';
import { box, cylinder, group, at } from './shapes.js';

/** Sets a mesh glowing (or not) in the given color. */
export function glow(object, on, lit, dark) {
  object.traverse((o) => {
    if (!o.isMesh || !o.userData.signal) return;
    o.material.color.set(on ? lit : dark);
    o.material.emissive.set(on ? lit : 0x000000);
    o.material.emissiveIntensity = on ? 0.6 : 0;
  });
}
const signal = (mesh) => {
  mesh.userData.signal = true;
  return mesh;
};

export const block = (color = 0x8a8f99) => group(box(0.98, 0.98, 0.98, color, 0, 0.49, 0));

export function ground(width, depth) {
  const tiles = [];
  for (let x = 0; x < width; x++) {
    for (let z = 0; z < depth; z++) {
      tiles.push(box(0.98, 0.5, 0.98, (x + z) % 2 ? 0x5f9e4a : 0x6aab53, x - (width - 1) / 2, -0.25, z - (depth - 1) / 2));
    }
  }
  return group(...tiles);
}

/** Line of red powder through the given [x, z] cells, at height y. */
export function dust(cells, y = 0.03) {
  return group(...cells.flatMap(([x, z], i) => {
    const pieces = [signal(box(0.34, 0.05, 0.34, 0x5a1010, x, y, z))];
    const next = cells[i + 1];
    if (next) {
      const [nx, nz] = next;
      pieces.push(signal(box(Math.abs(nx - x) || 0.18, 0.04, Math.abs(nz - z) || 0.18, 0x5a1010, (x + nx) / 2, y, (z + nz) / 2)));
    }
    return pieces;
  }));
}

export function lever() {
  const handle = group(box(0.14, 0.75, 0.14, 0x9a6b43, 0, 0.36, 0), box(0.2, 0.2, 0.2, 0xd9d9e0, 0, 0.75, 0));
  handle.position.y = 0.18;
  handle.rotation.z = 0.7;
  const object = group(box(0.7, 0.2, 0.5, 0x6b6f78, 0, 0.1, 0), handle);
  object.userData.set = (on) => { handle.rotation.z = on ? -0.7 : 0.7; };
  return object;
}

export function torch() {
  return group(box(0.16, 0.5, 0.16, 0x9a6b43, 0, 0.25, 0), signal(box(0.26, 0.26, 0.26, 0x5a1010, 0, 0.6, 0)));
}

export function lamp() {
  const core = signal(box(0.9, 0.9, 0.9, 0x5b4636, 0, 0.5, 0));
  const frame = [-0.48, 0.48].flatMap((x) => [-0.48, 0.48].map((z) => box(0.1, 1.02, 0.1, 0x3a2b20, x, 0.51, z)));
  return group(core, ...frame, at(box(1.06, 0.08, 1.06, 0x3a2b20), 0, 1.02, 0));
}

export function bulb() {
  const glass = signal(new THREE.Mesh(new THREE.SphereGeometry(0.8, 24, 16), new THREE.MeshStandardMaterial({ color: 0x6b6b78 })));
  glass.position.y = 0.8;
  return group(glass, cylinder(0.35, 0.5, 'steel', 0, 0, 0));
}
