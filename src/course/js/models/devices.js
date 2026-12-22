// Things on the desk: peripherals, whole computers and everyday objects.
// Scale for whole objects: 1 unit is about 8.5 cm (a 24 inch monitor is 6.5 wide).
import * as THREE from 'three';
import { t } from '../engine/i18n.js';
import { box, cylinder, ring, group, at, row, plate, wire } from './shapes.js';
import { buildCase, buildLid, buildPart } from './pc.js';

export function monitor(words = t('screens.hello'), size = 44) {
  const screen = at(plate(6.2, 3.4, []), 0, 2.85, 0.12);
  screen.material = new THREE.MeshBasicMaterial({ color: 0x08080c });
  const picture = at(plate(6.2, 3.4, words, { background: '#4c1d95', size }), 0, 2.85, 0.13);
  picture.visible = false;
  const body = group(box(6.5, 3.7, 0.2, 'black', 0, 2.85, 0), screen, picture,
    box(0.4, 1.1, 0.25, 'dark', 0, 0.6, -0.1), box(2.4, 0.12, 1.4, 'dark', 0, 0.06, 0));
  body.userData.picture = picture;
  return body;
}

export function keyboard() {
  return group(box(4.8, 0.2, 1.7, 'dark', 0, 0.1, 0),
    ...row(4, 0.34, (z, r) => group(...row(12, 0.37, (x) => box(0.3, 0.14, 0.27, r === 0 ? 'lilac' : 'white', x, 0.24, z)))),
    box(1.8, 0.14, 0.2, 'white', 0, 0.24, 0.72));
}

// Rounded body, two separate buttons at the front and the wheel between them.
export function mouse() {
  const dome = (radius, color, phi, phiLength, theta) => new THREE.Mesh(
    new THREE.SphereGeometry(radius, 24, 16, phi, phiLength, 0, theta),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, side: THREE.DoubleSide }));
  const half = Math.PI / 2;
  const top = group(
    dome(0.5, 0x2b2b33, 0, Math.PI * 2, half),
    dome(0.515, 0xd6d2ea, Math.PI + 0.07, half - 0.14, half * 0.82),
    dome(0.515, 0xd6d2ea, Math.PI + half + 0.07, half - 0.14, half * 0.82),
  );
  top.scale.set(0.95, 0.85, 1.35);
  top.position.y = 0.08;
  const wheel = group(cylinder(0.13, 0.11, 'lilac'), ...[-0.03, 0.03].map((y) => ring(0.132, 0.012, 'purple', 0, y, 0)));
  wheel.rotation.z = half;
  wheel.position.set(0, 0.46, -0.36);
  return group(top, cylinder(0.47, 0.08, 'black', 0, 0.04, 0), wheel);
}

// The ends of the cables; the cable itself is a rope drawn by the lesson.
export function videoPlug() {
  return group(box(0.55, 0.32, 0.6, 'black', 0, 0.16, 0), box(0.4, 0.14, 0.3, 'silver', 0, 0.16, -0.42), box(0.57, 0.06, 0.12, 'blue', 0, 0.3, 0.14));
}

export function powerPlug() {
  return group(box(0.55, 0.42, 0.6, 'dark', 0, 0.21, 0), ...[-0.13, 0.13].map((x) => box(0.09, 0.18, 0.26, 'black', x, 0.21, -0.38)));
}

export function wallPlug() {
  return group(box(0.6, 0.45, 0.55, 'white', 0, 0.22, 0), ...[-0.15, 0.15].map((x) => box(0.09, 0.09, 0.36, 'gold', x, 0.22, -0.42)));
}

// Tower standing up: case X points down, the open face points to the viewer.
const STAND = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
export const TOWER = { scale: new THREE.Vector3(0.55, 1.4, 0.55), standing: STAND, height: 5.2 * 0.55 };

export function tower() {
  const inside = group(buildCase(), ...[
    ['board', -1, 0], ['cooler', -1.6, -1.1], ['ram', 0, -1.0], ['gpu', -1.4, 1.0], ['psu', 3.8, 1.8],
  ].map(([id, x, z]) => at(buildPart(id), x, id === 'board' ? -0.05 : id === 'psu' ? -0.1 : 0.1, z)), buildLid());
  inside.quaternion.copy(STAND);
  inside.scale.copy(TOWER.scale);
  return group(at(inside, 0, TOWER.height + 0.1, 0));
}

export function desktop(words, size) {
  const screen = monitor(words, size);
  screen.userData.picture.visible = true;
  return group(at(screen, -1.5, 0, -1), at(keyboard(), -1.5, 0, 1.6), at(mouse(), 1.9, 0, 1.6), at(tower(), 4.4, 0, -0.8));
}

export function laptop() {
  const lid = group(box(4.2, 2.8, 0.14, 'silver', 0, 1.4, 0), at(plate(3.9, 2.5, [t('screens.laptop')], { background: '#4c1d95' }), 0, 1.4, 0.08));
  lid.position.set(0, 0.22, -1.4);
  lid.rotation.x = -0.18;
  return group(box(4.2, 0.22, 2.9, 'silver', 0, 0.11, 0),
    ...row(5, 0.3, (z) => group(...row(11, 0.34, (x) => box(0.28, 0.04, 0.24, 'dark', x, 0.24, z - 0.5)))),
    box(1.3, 0.02, 0.75, 'steel', 0, 0.23, 0.9), lid);
}

export function phone(words = ['12:00'], size = 96) {
  const screen = at(plate(1.7, 3.3, words, { background: '#4c1d95', size }), 0, 1.85, 0.13);
  const body = group(box(1.95, 3.7, 0.22, 'black', 0, 1.85, 0), screen, box(0.5, 0.09, 0.02, 'dark', 0, 3.6, 0.12));
  body.userData.screen = screen;
  return body;
}

/** About 25 x 17 cm. */
export function tablet() {
  const screen = at(plate(2.7, 1.8, [t('screens.tablet')], { background: '#4c1d95', size: 72 }), 0, 1.02, 0.07);
  const body = group(box(2.95, 2.05, 0.12, 'black', 0, 1.02, 0), screen);
  body.userData.screen = screen;
  return body;
}

// Real height of the phone model (15 cm) in desk units.
export const PHONE_SCALE = 0.48;

/** Everyday things, each with the chip that makes it a computer. */
export const THINGS = {
  microwave: () => group(box(3, 1.8, 1.8, 'white', 0, 0.9, 0), box(1.9, 1.3, 0.05, 'black', -0.4, 0.9, 0.92),
    at(plate(0.7, 0.35, ['0:30'], { background: '#062', size: 190 }), 1.05, 1.4, 0.92), ...row(3, 0.3, (y) => box(0.5, 0.18, 0.05, 'steel', 1.05, 0.7 + y, 0.92))),
  tv: () => group(box(3.6, 2.1, 0.18, 'black', 0, 1.35, 0), at(plate(3.35, 1.85, [t('screens.tv')], { background: '#2563eb' }), 0, 1.35, 0.1),
    box(1.6, 0.12, 0.8, 'dark', 0, 0.06, 0), box(0.2, 0.3, 0.2, 'dark', 0, 0.2, 0)),
  router: () => group(box(2.2, 0.4, 1.3, 'dark', 0, 0.2, 0), ...[-0.9, 0.9].map((x) => box(0.1, 1.4, 0.1, 'black', x, 1.0, -0.5)),
    ...row(4, 0.3, (x) => box(0.1, 0.08, 0.04, 'trace', x, 0.22, 0.66))),
  game: () => group(box(2.2, 0.35, 1.2, 'purple', 0, 0.2, 0), at(plate(1.0, 0.7, ['▶'], { size: 200 }), 0, 0.39, 0),
    ...[-0.8, 0.8].map((x) => cylinder(0.16, 0.14, 'black', x, 0.43, 0))),
  card: () => group(box(1.9, 0.08, 1.2, 'blue', 0, 0.05, 0), box(0.38, 0.03, 0.3, 'gold', -0.5, 0.1, 0)),
  watch: () => group(ring(0.55, 0.14, 'black', 0, 0.16, 0), box(0.8, 0.22, 0.9, 'black', 0, 0.16, 0),
    box(0.66, 0.03, 0.76, 'purple', 0, 0.29, 0)),
};

/** Small glowing chip that rises out of an object. */
export function chip() {
  return group(box(0.6, 0.14, 0.6, 'gold', 0, 0, 0), box(0.4, 0.06, 0.4, 'black', 0, 0.1, 0),
    ...[-0.36, 0.36].flatMap((x) => row(4, 0.14, (z) => box(0.12, 0.04, 0.06, 'silver', x, 0, z))));
}
