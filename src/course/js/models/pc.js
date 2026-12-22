// Inside of a desktop. Each part is a group of layers so it can be opened up.
// Coordinates: the case lies on its side, open face up (+y).
import { t } from '../engine/i18n.js';
import { box, cylinder, ring, group, at, row, plate } from './shapes.js';

function fan(radius, x, y, z) {
  const rotor = group(cylinder(radius * 0.28, 0.14, 'purple'));
  for (let i = 0; i < 7; i++) {
    const blade = box(radius * 0.66, 0.04, radius * 0.3, 'lilac', radius * 0.55, 0, 0);
    blade.rotation.x = 0.35;
    const pivot = group(blade);
    pivot.rotation.y = (i / 7) * Math.PI * 2;
    rotor.add(pivot);
  }
  rotor.userData.spin = true;
  return group(at(rotor, x, y, z), ring(radius, 0.05, 'black', x, y, z));
}

const flat = (mesh, x, y, z) => {
  mesh.rotation.x = -Math.PI / 2;
  return at(mesh, x, y, z);
};

function board() {
  return [
    group(box(6.2, 0.14, 5.4, 'board'), ...row(8, 0.6, (z) => box(5.4, 0.01, 0.03, 'trace', 0, 0.075, z))),
    group(
      // processor socket, heat sinks and capacitors around it
      box(1.3, 0.08, 1.3, 'steel', -0.6, 0.11, -1.1), box(0.2, 0.02, 0.2, 'gold', -1.11, 0.16, -1.61),
      box(1.3, 0.3, 0.3, 'dark', -0.6, 0.22, -2.2), box(0.3, 0.3, 1.3, 'dark', -1.7, 0.22, -1.1),
      ...row(6, 0.22, (x) => cylinder(0.08, 0.22, 'silver', x - 0.6, 0.18, -2.55)),
      // memory slots
      ...[1.0, 1.4].map((x) => box(0.24, 0.14, 2.5, x === 1.0 ? 'black' : 'dark', x, 0.14, -1.0)),
      box(0.34, 0.16, 0.12, 'lilac', 1.0, 0.15, -0.67),
      // long slots, storage slot, chipset
      box(3.8, 0.14, 0.28, 'black', -0.4, 0.14, 1.0), box(3.8, 0.1, 0.2, 'dark', -0.4, 0.12, 2.3),
      box(0.14, 0.1, 0.55, 'black', -2.0, 0.12, 1.75), box(0.9, 0.18, 0.9, 'dark', 2.0, 0.16, 1.7),
      box(0.45, 0.16, 0.95, 'white', 2.7, 0.15, 0.2),
    ),
    group(
      // rear ports
      box(0.5, 0.55, 2.4, 'steel', -2.95, 0.34, -1.3),
      ...[[-2.1, 'blue'], [-1.6, 'blue'], [-1.1, 'black'], [-0.6, 'red']].map(([z, c]) => box(0.08, 0.2, 0.34, c, -3.22, 0.34, z)),
    ),
  ];
}

const BUILD = {
  board,
  cpu: () => [
    group(...row(6, 0.17, (x) => box(0.08, 0.04, 0.9, 'gold', x, 0.02))),
    group(box(1.1, 0.08, 1.1, 'green', 0, 0.08), box(0.18, 0.02, 0.18, 'gold', -0.42, 0.13, -0.42)),
    group(box(0.4, 0.06, 0.4, 'dark', 0, 0.15)),
    group(box(0.36, 0.03, 0.36, 'white', 0, 0.19)),
    group(box(0.78, 0.1, 0.78, 'silver', 0, 0.25), box(0.9, 0.04, 0.4, 'silver', 0, 0.22)),
  ],
  cooler: () => [
    group(box(0.8, 0.12, 0.8, 'copper', 0, 0.06)),
    group(...row(4, 0.3, (x) => cylinder(0.06, 0.8, 'copper', x, 0.5))),
    group(...row(9, 0.07, (y) => box(1.4, 0.03, 1.4, 'silver', 0, y + 0.6))),
    fan(0.62, 0, 1.05, 0),
  ],
  // The notch sits off center, so the stick only fits one way.
  ram: () => [
    group(box(0.14, 0.14, 1.3, 'gold', 0, 0.07, -0.5), box(0.14, 0.14, 0.65, 'gold', 0, 0.07, 0.825)),
    group(box(0.1, 0.6, 2.3, 'green', 0, 0.44)),
    group(...row(5, 0.42, (z) => box(0.1, 0.3, 0.3, 'black', 0.08, 0.46, z))),
    group(box(0.06, 0.46, 2.3, 'purple', 0.16, 0.5), box(0.06, 0.46, 2.3, 'purple', -0.08, 0.5),
      ...row(6, 0.38, (z) => box(0.3, 0.14, 0.2, 'purple', 0.04, 0.78, z))),
  ],
  ssd: () => [
    group(box(0.12, 0.07, 0.5, 'gold', -0.95, 0.06)),
    group(box(1.9, 0.06, 0.55, 'black', 0.05, 0.08)),
    group(box(0.45, 0.08, 0.4, 'dark', -0.45, 0.15), box(0.55, 0.08, 0.42, 'dark', 0.2, 0.15), box(0.4, 0.08, 0.42, 'dark', 0.75, 0.15)),
    group(flat(plate(1.4, 0.4, [t('screens.ssd')], { background: '#7c3aed', size: 80 }), 0.2, 0.205, 0)),
  ],
  gpu: () => [
    group(box(1.9, 0.18, 0.12, 'gold', -0.5, 0.09)),
    group(box(3.6, 0.9, 0.1, 'green', 0, 0.63), box(0.08, 1.2, 0.8, 'silver', -1.86, 0.66, 0.25),
      box(0.1, 0.18, 0.4, 'black', -1.92, 0.9, 0.25), box(0.1, 0.18, 0.4, 'black', -1.92, 0.5, 0.25)),
    group(box(0.7, 0.6, 0.12, 'dark', 0, 0.63, 0.1), ...row(2, 1.2, (x) => box(0.35, 0.5, 0.1, 'black', x, 0.63, 0.1))),
    group(...row(16, 0.2, (x) => box(0.07, 0.8, 0.25, 'silver', x, 0.65, 0.28))),
    group(box(3.6, 0.95, 0.1, 'dark', 0, 0.65, 0.46), box(3.6, 0.1, 0.12, 'purple', 0, 1.14, 0.46),
      ...row(2, 1.7, (x) => {
        const f = fan(0.4, 0, 0, 0);
        f.rotation.x = Math.PI / 2;
        return at(f, x, 0.63, 0.56);
      })),
  ],
  psu: () => [
    group(box(2.2, 0.1, 2.0, 'dark', 0, 0.05)),
    group(box(1.9, 0.06, 1.7, 'green', 0, 0.16), box(0.6, 0.45, 0.6, 'yellow', -0.4, 0.42, -0.3),
      ...row(3, 0.45, (x) => cylinder(0.17, 0.5, 'black', x + 0.2, 0.44, 0.45))),
    // walls, mains socket and switch on the back face
    group(box(2.2, 0.8, 0.08, 'dark', 0, 0.5, -0.98), box(2.2, 0.8, 0.08, 'dark', 0, 0.5, 0.98), box(0.08, 0.8, 1.9, 'dark', -1.08, 0.5, 0),
      box(0.08, 0.8, 1.9, 'dark', 1.08, 0.5, 0), box(0.06, 0.34, 0.5, 'black', 1.14, 0.45, -0.4), box(0.1, 0.2, 0.3, 'red', 1.14, 0.45, 0.4),
      flat(plate(1.9, 0.5, [t('screens.psu')], { background: '#facc15', color: '#15151a', size: 62 }), 0, 0.55, 1.03)),
    fan(0.75, 0, 0.8, 0),
    group(box(2.2, 0.06, 0.2, 'dark', 0, 0.93, -0.9), box(2.2, 0.06, 0.2, 'dark', 0, 0.93, 0.9), box(0.2, 0.06, 1.6, 'dark', -1.0, 0.93, 0),
      box(0.2, 0.06, 1.6, 'dark', 1.0, 0.93, 0), ring(0.6, 0.025, 'silver', 0, 0.96, 0), ring(0.35, 0.025, 'silver', 0, 0.96, 0),
      box(1.7, 0.03, 0.04, 'silver', 0, 0.96, 0), box(0.04, 0.03, 1.7, 'silver', 0, 0.96, 0)),
  ],
  cable: () => [
    group(...row(6, 0.13, (z) => box(0.08, 0.2, 0.08, 'gold', 0, 0.1, z))),
    group(box(0.34, 0.34, 0.9, 'white', 0, 0.37)),
    group(...row(6, 0.13, (z, i) => cylinder(0.045, 0.6, ['yellow', 'red', 'black', 'yellow', 'red', 'black'][i], 0, 0.84, z))),
  ],
};

export function buildPart(id) {
  const layers = BUILD[id]();
  const part = group(...layers);
  part.userData.layers = layers;
  return part;
}

/** Empty tower lying on its side. */
export function buildCase() {
  return group(
    box(10.4, 0.2, 6.6, 'skin', 0, -0.25, 0),
    box(10.4, 1.5, 0.16, 'dark', 0, 0.5, -3.3), box(10.4, 1.5, 0.16, 'dark', 0, 0.5, 3.3),
    box(0.16, 1.5, 6.6, 'dark', -5.2, 0.5, 0), box(0.16, 1.5, 6.6, 'dark', 5.2, 0.5, 0),
    // power supply bay, front drive cage, standoffs
    box(2.6, 0.06, 2.4, 'black', 3.8, -0.12, 1.8), box(2.4, 0.5, 2.2, 'steel', 3.8, 0.12, -1.8),
    ...[-4.2, 1.2].flatMap((x) => [-2.3, 2.3].map((z) => cylinder(0.1, 0.12, 'gold', x, -0.11, z))),
  );
}

/** Glass side panel with the case fans seen through it. */
export function buildLid() {
  const glass = box(10.4, 0.08, 6.6, 'lilac', 0, 1.3, 0);
  Object.assign(glass.material, { transparent: true, opacity: 0.16, depthWrite: false });
  return group(glass, box(10.4, 0.1, 0.25, 'dark', 0, 1.3, -3.2), box(10.4, 0.1, 0.25, 'dark', 0, 1.3, 3.2),
    box(0.25, 0.1, 6.6, 'dark', -5.1, 1.3, 0), box(0.25, 0.1, 6.6, 'dark', 5.1, 1.3, 0));
}
