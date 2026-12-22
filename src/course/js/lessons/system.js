// Operating systems: what one does, the four best known, and Windows next to Linux.
import * as THREE from 'three';
import * as world from '../engine/world.js';
import * as stage from '../engine/stage.js';
import { t } from '../engine/i18n.js';
import { desk, box, cylinder, group, at, sign } from '../models/shapes.js';
import { phone, monitor, keyboard, mouse, PHONE_SCALE } from '../models/devices.js';

const bounce = (object) => {
  const base = object.scale.x;
  world.animate(0.5, (k) => object.scale.setScalar(base * (1 + 0.12 * Math.sin(k * Math.PI))), () => object.scale.setScalar(base));
};
const reactBounce = { react: (id) => bounce(world.get(id).object) };

export function layers() {
  world.add(desk(12, 8));
  const slab = (color, words, y) => group(box(6, 0.8, 3, color, 0, y, 0), at(sign(5.6, 0.7, [words], { size: 42, background: '#15151a' }), 0, y, 1.52));
  world.item('parts', slab('steel', t('os.what.parts.name'), 0.45), { name: '' });
  world.item('system', slab('purple', t('os.what.system.name'), 2.0), { name: '' });
  world.item('apps', slab('lilac', t('os.what.apps.name'), 3.55), { name: '' });
  stage.frame({ target: [0, 2, 0], width: 8, height: 5.5, elevation: 0.12 });
  return reactBounce;
}

export function systems() {
  world.add(desk(20, 9));
  const handset = (words) => {
    const object = phone([words], 90);
    object.scale.setScalar(0.8);
    return object;
  };
  const pc = (words) => {
    const screen = monitor([words], 76);
    screen.userData.picture.visible = true;
    return group(screen, at(keyboard(), 0, 0, 2));
  };
  const tall = stage.isTall();
  const places = tall
    ? { android: [-2.6, 2.4], ios: [2.6, 2.4], windows: [-2.6, -2.4], linux: [2.6, -2.4] }
    : { android: [-7.4, 0], ios: [-4.8, 0], windows: [0, -0.4], linux: [6, -0.4] };
  const make = { android: handset, ios: handset, windows: pc, linux: pc };
  for (const [id, [x, z]] of Object.entries(places)) {
    const object = make[id](t(`os.four.${id}.name`));
    if (make[id] === pc) object.scale.setScalar(tall ? 0.7 : 0.8);
    world.item(id, at(object, x, 0, z), { name: t(`os.four.${id}.name`) });
  }
  stage.frame(tall ? { target: [0, 1.4, 0], width: 11, height: 10, elevation: 0.7 } : { target: [0, 1.6, 0], width: 18, height: 6, elevation: 0.35 });
  return reactBounce;
}

// Screens that change with what was touched.
function uses(spots, screen, idle) {
  return {
    react: (id) => {
      screen.userData.write(spots[id]);
      bounce(world.get(id).object);
    },
    enter: (step) => { if (step.title.endsWith('.title')) screen.userData.write(idle); },
  };
}

export function phoneUse() {
  world.add(desk(12, 8));
  const body = phone([]);
  body.userData.screen.visible = false;
  const style = { size: 60, background: '#1e1533' };
  const screen = at(sign(1.7, 3.3, ['…'], style), 0, 1.85, 0.14);
  body.add(screen);
  body.scale.setScalar(1.2);
  world.add(at(body, -1, 0, 0));
  const icon = (color, mark) => group(box(1.3, 1.3, 0.3, color, 0, 0.65, 0), at(sign(1.1, 1.1, [mark], { size: 260, background: '#15151a' }), 0, 0.65, 0.16));
  [['call', 'green', '✆', 3.4], ['agenda', 'blue', '31', 1.8], ['photo', 'red', '◉', 0.2]].forEach(([id, color, mark, y]) => {
    world.item(id, at(icon(color, mark), 2.4, y, 0), { name: t(`os.phone.${id}.name`) });
  });
  stage.frame({ target: [0.4, 2.5, 0], width: 8, height: 6, elevation: 0.2 });
  return uses({ call: t('screens.call'), agenda: t('screens.agenda'), photo: t('screens.photo') }, screen, ['…']);
}

export function pcUse() {
  world.add(desk(15, 9));
  const screenBody = monitor([], 40);
  screenBody.userData.picture.visible = false;
  const style = { size: 30, background: '#1e1533' };
  const screen = at(sign(6.2, 3.4, ['…'], style), 0, 2.85, 0.14);
  screenBody.add(screen);
  world.add(at(screenBody, 0, 0, -1.4), at(mouse(), 3.4, 0, 1.4));
  world.item('write', at(keyboard(), 0, 0, 1.4), { name: t('os.pc.write.name') });
  world.item('folders', at(group(box(2, 1.3, 0.3, 'yellow', 0, 0.65, 0), box(0.8, 0.3, 0.3, 'yellow', -0.6, 1.4, 0)), -5.2, 0, 0), { name: t('os.pc.folders.name') });
  world.item('windows', at(group(box(1.8, 1.3, 0.12, 'lilac', 0, 0.75, -0.3), box(1.8, 1.3, 0.12, 'purple', 0.4, 0.65, 0.2)), 5, 0, 0), { name: t('os.pc.windows.name') });
  stage.frame({ target: [0, 1.8, 0], width: 13, height: 6.5, elevation: 0.4 });
  return uses({ write: t('screens.write'), folders: t('screens.folders'), windows: t('screens.windows') }, screen, ['…']);
}

export function compare() {
  world.add(desk(19, 11));
  const pc = (words) => {
    const screen = monitor([words], 76);
    screen.userData.picture.visible = true;
    return group(screen);
  };
  for (const [id, x] of [['windows', -4.6], ['linux', 4.6]]) {
    const object = pc(t(`os.four.${id}.name`));
    object.scale.setScalar(0.8);
    world.item(id, at(object, x, 0, -2), { name: t(`os.four.${id}.name`) });
  }
  const program = group(box(1.3, 1.3, 1.3, 'blue', 0, 0.65, 0), at(sign(1.2, 0.5, [t('screens.game')], { size: 150 }), 0, 0.65, 0.66));
  const home = [-4.6, 0, 1.6];
  world.item('program', at(program, ...home), { name: t('os.winlinux.program.name') });
  world.item('translator', at(group(box(1.8, 0.9, 1.6, 'purple', 0, 0.45, 0), at(sign(1.7, 0.6, [t('screens.translator')], { size: 120 }), 0, 0.5, 0.82)), 0, 0, 1.6), { name: t('os.winlinux.translator.name') });
  const deck = group(box(3.6, 0.35, 1.5, 'dark', 0, 0.2, 0), at(sign(2.1, 1.1, ['▶'], { size: 170 }), 0, 0.39, 0),
    ...[-1.45, 1.45].map((x) => cylinder(0.22, 0.18, 'black', x, 0.45, -0.2)));
  deck.children[1].rotation.x = -Math.PI / 2;
  world.item('handheld', at(deck, 4.6, 0, 3), { name: t('os.winlinux.handheld.name') });
  stage.frame({ target: [0, 1, 0.4], width: 15, height: 8, elevation: 0.65 });
  const slide = (from, to, seconds, done) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    world.animate(seconds, (k) => {
      program.position.lerpVectors(a, b, k);
      program.position.y += Math.sin(k * Math.PI) * 1.5;
    }, done);
  };
  return {
    react: (id) => {
      // Alone the program bounces back; through the translator it gets there.
      if (id === 'program') slide(home, [3, 0, 1.6], 0.8, () => slide([3, 0, 1.6], home, 0.8));
      else if (id === 'translator') slide(home, [0, 0.9, 1.6], 0.7, () => slide([0, 0.9, 1.6], [4.6, 0, 0.6], 0.9));
      else bounce(world.get(id).object);
    },
  };
}
