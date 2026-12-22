// Internet: the path to a server, its number and its name, and the traps on the way.
import * as THREE from 'three';
import * as world from '../engine/world.js';
import * as stage from '../engine/stage.js';
import { t } from '../engine/i18n.js';
import { desk, box, group, at, row, sign, wire } from '../models/shapes.js';
import { phone, THINGS, PHONE_SCALE } from '../models/devices.js';

const bounce = (object) => {
  const base = object.scale.x;
  world.animate(0.5, (k) => object.scale.setScalar(base * (1 + 0.12 * Math.sin(k * Math.PI))), () => object.scale.setScalar(base));
};

function server() {
  return group(box(2.2, 4, 1.8, 'dark', 0, 2, 0),
    ...row(6, 0.55, (y) => group(box(1.9, 0.4, 0.05, 'black', 0, 2 + y, 0.92), box(0.14, 0.1, 0.04, 'trace', 0.7, 2 + y, 0.96), box(0.14, 0.1, 0.04, 'trace', 0.45, 2 + y, 0.96))));
}

// A small envelope that travels through the given points.
function message() {
  const object = group(box(0.9, 0.55, 0.1, 'yellow'), box(0.6, 0.05, 0.12, 'black', 0, 0.08, 0));
  object.visible = false;
  world.add(object);
  return (points, seconds = 1.2) => {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    object.visible = true;
    world.animate(seconds, (k) => object.position.copy(curve.getPoint(k)));
  };
}

export function network() {
  world.add(desk(19, 8));
  const hand = phone(t('screens.hi'), 160);
  hand.scale.setScalar(PHONE_SCALE * 1.6);
  world.item('phone', at(hand, -7, 0, 0.5), { name: t('net.names.phone') });
  const box1 = THINGS.router();
  world.item('router', at(box1, -3, 0, 0), { name: t('net.names.router') });
  const line = wire([[-1.9, 0.15, 0], [0, 0.15, 0.9], [2, 0.15, -0.6], [4.6, 0.15, 0]], 'blue', 0.14);
  world.item('cable', group(line), { name: t('net.names.cable') });
  world.item('server', at(server(), 6, 0, 0), { name: t('net.names.server') });
  const send = message();
  stage.frame({ target: [-0.3, 1.6, 0], width: 16.5, height: 6, elevation: 0.45 });
  const paths = {
    phone: [[-7, 2, 0.5], [-5, 2.4, 0.3], [-3, 1.2, 0]],
    router: [[-3, 1.2, 0], [-2.5, 0.6, 0], [-1.9, 0.5, 0]],
    cable: [[-1.9, 0.5, 0], [0, 0.5, 0.9], [2, 0.5, -0.6], [4.6, 0.5, 0]],
    server: [[6, 2, 1.2], [2, 3, 0], [-3, 2.5, 0], [-7, 2, 0.6]],
  };
  return { react: (id) => { bounce(world.get(id).object); send(paths[id], id === 'server' ? 2 : 1.2); } };
}

export function address() {
  world.add(desk(19, 9));
  const hand = phone(t('screens.site'), 76);
  hand.scale.setScalar(PHONE_SCALE * 2);
  world.item('phone', at(hand, -6, 0, 1), { name: t('net.names.phone') });
  const book = group(box(3.6, 2.6, 0.4, 'green', 0, 1.3, 0), at(sign(3.3, 2.3, t('screens.book'), { size: 58 }), 0, 1.3, 0.22));
  world.item('book', at(book, -0.5, 0, -1), { name: t('net.names.book') });
  const machine = server();
  machine.add(at(sign(2.6, 0.7, ['203.0.113.7'], { size: 78 }), 0, 4.45, 0));
  world.item('server', at(machine, 5.4, 0, 0), { name: t('net.names.server') });
  const send = message();
  stage.frame({ target: [-0.3, 2, 0], width: 15, height: 7, elevation: 0.55 });
  return {
    react: (id) => {
      bounce(world.get(id).object);
      // Ask the book for the number, then go to the server with it.
      if (id === 'phone') send([[-6, 2.5, 1], [-0.5, 2.2, -1], [-3, 3, 0], [2, 3.5, 0], [5.4, 3, 1.2]], 3);
      if (id === 'book') send([[-6, 2.5, 1], [-3, 2.5, 0], [-0.5, 1.6, -1]]);
    },
  };
}

export function danger() {
  world.add(desk(14, 8));
  const hand = phone([]);
  hand.userData.screen.visible = false;
  const style = { size: 62, background: '#1e1533' };
  const screen = at(sign(1.7, 3.3, ['…'], style), 0, 1.85, 0.14);
  hand.add(screen);
  hand.scale.setScalar(1.2);
  world.add(at(hand, -1.6, 0, 0));
  const bubble = (color, mark) => group(box(1.6, 1.1, 0.4, color, 0, 0.7, 0), at(sign(1.4, 0.9, [mark], { size: 230, background: '#15151a' }), 0, 0.7, 0.22));
  [['prize', 'yellow', '★', 1.2], ['password', 'red', '•••', 3.2], ['stranger', 'steel', '?', 5.2]].forEach(([id, color, mark, x]) => {
    world.item(id, at(bubble(color, mark), x - 0.4, 0, 0.6), { name: t(`net.names.${id}`) });
  });
  stage.frame({ target: [1.2, 1.8, 0], width: 10, height: 5.5, elevation: 0.35 });
  const shown = { prize: t('screens.prize'), password: t('screens.password'), stranger: t('screens.stranger') };
  return {
    react: (id) => {
      screen.userData.write(shown[id]);
      bounce(world.get(id).object);
    },
  };
}
