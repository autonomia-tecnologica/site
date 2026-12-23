// Primitives shared by every model.
import * as THREE from 'three';

export const COLORS = {
  gold: 0xf5c542, silver: 0xc9ced6, steel: 0x8b92a0, dark: 0x2b2b33, black: 0x15151a, white: 0xe9e9ee,
  green: 0x1f7a4d, board: 0x14503a, trace: 0x3fae7c, purple: 0x7c3aed, lilac: 0xc4b5fd, copper: 0xc7743b,
  yellow: 0xfacc15, red: 0xdc2626, blue: 0x2563eb, wood: 0x9a6b43, woodDark: 0x6b4527, skin: 0x444a5a,
};

export function material(color) {
  return new THREE.MeshStandardMaterial({ color: COLORS[color] ?? color, roughness: 0.55, metalness: 0.2 });
}

export function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
  mesh.position.set(x, y, z);
  return mesh;
}

export function cylinder(radius, height, color, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 28), material(color));
  mesh.position.set(x, y, z);
  return mesh;
}

export function ring(radius, thickness, color, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 8, 36), material(color));
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

export function group(...objects) {
  const g = new THREE.Group();
  g.add(...objects);
  return g;
}

export function at(object, x, y, z) {
  object.position.set(x, y, z);
  return object;
}

export function row(count, step, make) {
  return Array.from({ length: count }, (_, i) => make((i - (count - 1) / 2) * step, i));
}

export function wire(points, color, radius = 0.07) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 40, radius, 8), material(color));
}

/** Flat plate with text drawn on it: stickers and screens. */
export function plate(w, h, lines, { background = '#1e1533', color = '#f4f1fb', size = 64 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = Math.round((512 * h) / w);
  const draw = canvas.getContext('2d');
  draw.fillStyle = background;
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.fillStyle = color;
  draw.font = `bold ${size}px system-ui, sans-serif`;
  // Shrink the letters until the longest line fits the plate.
  const widest = Math.max(1, ...lines.map((line) => draw.measureText(line).width));
  const fitted = Math.min(size, Math.floor((size * canvas.width * 0.94) / widest));
  draw.font = `bold ${fitted}px system-ui, sans-serif`;
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';
  lines.forEach((line, i) => draw.fillText(line, canvas.width / 2, canvas.height / 2 + (i - (lines.length - 1) / 2) * fitted * 1.25));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: texture }));
}

/** Desk whose top surface is at y = 0. */
export function desk(width, depth) {
  return group(
    box(width, 0.3, depth, 'wood', 0, -0.15, 0),
    box(width, 0.12, 0.2, 'woodDark', 0, -0.3, depth / 2),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.5, 4, 0.5, 'woodDark', sx * (width / 2 - 0.5), -2.3, sz * (depth / 2 - 0.5)))),
  );
}

/** A plate whose words can change: screens and signs. */
export function sign(w, h, lines, options) {
  const mesh = plate(w, h, lines, options);
  let shown = JSON.stringify(lines);
  mesh.userData.write = (next, style = options) => {
    if (JSON.stringify(next) === shown) return;
    shown = JSON.stringify(next);
    mesh.material.map.dispose();
    mesh.material.map = plate(w, h, next, style).material.map;
  };
  return mesh;
}
