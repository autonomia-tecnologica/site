// Pulsing glow around the one thing the person has to touch now. It is drawn
// behind the object (or around flat screens), so the object stays fully visible.
import * as THREE from 'three';

const GROW = 0.2;
const glow = new THREE.MeshBasicMaterial({ color: 0xffe14d, side: THREE.BackSide, transparent: true, depthWrite: false });
const edge = new THREE.MeshBasicMaterial({ color: 0xffe14d, transparent: true });
let shells = [];

function shell(geometry, material, parent) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.raycast = () => {};
  parent.add(mesh);
  shells.push(mesh);
  return mesh;
}

export function aura(object) {
  for (const old of shells) old.removeFromParent();
  shells = [];
  if (!object) return;
  const meshes = [];
  object.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const mesh of meshes) {
    mesh.geometry.computeBoundingBox();
    const bounds = mesh.geometry.boundingBox;
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    if (mesh.geometry.type === 'PlaneGeometry') {
      for (const side of [-1, 1]) {
        shell(new THREE.BoxGeometry(size.x + GROW, GROW / 2, 0.02), edge, mesh).position.set(0, side * (size.y / 2 + GROW / 4), 0.01);
        shell(new THREE.BoxGeometry(GROW / 2, size.y, 0.02), edge, mesh).position.set(side * (size.x / 2 + GROW / 4), 0, 0.01);
      }
      continue;
    }
    const grown = shell(mesh.geometry, glow, mesh);
    grown.scale.set(...['x', 'y', 'z'].map((axis) => (size[axis] + GROW) / Math.max(size[axis], 0.05)));
    grown.position.copy(center).multiply(new THREE.Vector3(1, 1, 1).sub(grown.scale));
  }
}

export function pulse(time) {
  const wave = 0.5 + 0.5 * Math.sin(time * 5);
  glow.opacity = 0.35 + 0.55 * wave;
  edge.opacity = 0.45 + 0.55 * wave;
}
