// "The machine": what a computer is and which one the person knows, all in 3D.
import * as THREE from 'three';
import * as world from '../engine/world.js';
import * as stage from '../engine/stage.js';
import { t } from '../engine/i18n.js';
import { desk, box, cylinder, group, at, plate, wire } from '../models/shapes.js';
import { buildPart } from '../models/pc.js';
import { phone, tablet, PHONE_SCALE, laptop, desktop, keyboard, monitor, chip, THINGS } from '../models/devices.js';

const pulse = (object) => {
  const base = object.scale.x;
  world.animate(0.5, (k) => object.scale.setScalar(base * (1 + 0.15 * Math.sin(k * Math.PI))), () => object.scale.setScalar(base));
};

// ---------- everything is a computer ----------
export function everything() {
  // [x, z, size, chip]: a 32 inch TV is far bigger than a bank card, and so is its chip here.
  const places = {
    microwave: [-6.2, -1.8, 1.8, 1.8], tv: [0.6, -2.6, 2.2, 2.6], router: [7, -1.8, 1, 1.1],
    game: [-3.6, 2.4, 1, 0.85], card: [0.4, 2.6, 0.55, 0.3], watch: [3.8, 2.4, 0.55, 0.45],
  };
  world.add(desk(19, 10));
  const chips = {};
  for (const [id, [x, z, size, chipSize]] of Object.entries(places)) {
    const thing = at(THINGS[id](), x, 0, z);
    thing.scale.setScalar(size);
    world.item(id, thing, { name: t(`machine.everything.${id}.name`) });
    chips[id] = at(chip(), x, 0, z);
    chips[id].scale.setScalar(chipSize);
    chips[id].visible = false;
    world.add(chips[id]);
  }
  const react = (id) => {
    pulse(world.get(id).object);
    chips[id].visible = true;
    const top = new THREE.Box3().setFromObject(world.get(id).object).max.y + 0.9;
    world.animate(0.8, (k) => { chips[id].position.y = top * k; chips[id].rotation.y = k * Math.PI * 2; });
  };
  stage.frame({ target: [0.4, 1.2, 0], width: 18, height: 9, elevation: 0.55 });
  return { react };
}

// ---------- what a computer does: in, work, keep, out ----------
export function what() {
  const places = { input: [-6, 1], process: [-1.8, 0], keep: [1.8, 0], output: [6, -0.6] };
  world.add(desk(18, 9));
  const cpu = at(buildPart('cpu'), 0, 0.1, 0);
  const memory = at(buildPart('ram'), 0, 0.1, 0);
  const screen = monitor();
  screen.scale.setScalar(0.9);
  const keys = keyboard();
  const objects = { input: keys, process: cpu, keep: group(memory), output: screen };
  for (const id of Object.keys(places)) {
    objects[id].position.set(places[id][0], 0, places[id][1]);
    world.item(id, objects[id], { name: t(`machine.what.${id}.name`) });
  }
  world.add(wire([[-4, 0.1, 1], [-3, 0.1, 0.2], [-1.8, 0.1, 0]], 'lilac'), wire([[-0.6, 0.1, 0], [1.6, 0.1, 0]], 'lilac'),
    wire([[1.8, 0.1, -1.4], [3.4, 0.1, -1.8], [5.4, 0.1, -0.8]], 'lilac'));
  // The message "oi" travels from where it is to the part touched.
  const message = group(box(1.0, 0.6, 0.1, 'yellow'), at(plate(0.9, 0.5, t('screens.hi'), { background: '#facc15', color: '#15151a', size: 180 }), 0, 0, 0.06));
  message.visible = false;
  world.add(message);
  const react = (id) => {
    pulse(objects[id]);
    const from = message.visible ? message.position.clone() : new THREE.Vector3(places.input[0], 1.2, places.input[1]);
    const height = id === 'output' ? 3.6 : 1.8;
    const to = new THREE.Vector3(places[id][0], height, places[id][1]);
    message.visible = true;
    world.animate(0.8, (k) => message.position.lerpVectors(from, to, k));
  };
  stage.frame({ target: [0, 1, 0], width: 17, height: 7, elevation: 0.6 });
  return { react };
}

// ---------- the four computers ----------
export function computers() {
  const tall = stage.isTall();
  world.add(desk(22, 10));
  const places = tall
    ? { desktop: [0, -2.4], laptop: [-2.6, 2.6], tablet: [1.4, 2.6], phone: [4.2, 2.6] }
    : { desktop: [5, -0.4], laptop: [-2.3, 0.4], tablet: [-6.5, 0.4], phone: [-9.1, 0.6] };
  // Each screen shows only the name of the device.
  const small = phone([t('machine.devices.phone.name')], 96);
  small.scale.setScalar(PHONE_SCALE);
  const objects = { desktop: desktop([t('machine.devices.desktop.name')], 56), laptop: laptop(), tablet: tablet(), phone: small };
  for (const [id, object] of Object.entries(objects)) {
    object.position.set(places[id][0], 0, places[id][1]);
    world.item(id, object, { name: t(`machine.devices.${id}.name`) });
  }
  stage.frame(tall
    ? { target: [0.3, 1.2, 0.4], width: 11.5, height: 11, elevation: 0.6 }
    : { target: [0.7, 1.4, 0], width: 22.5, height: 7, elevation: 0.45 });
  return {};
}

// ---------- phone ----------
export function phoneScene() {
  world.add(desk(12, 8));
  const body = phone();
  const big = group(body);
  big.position.y = 0.4;
  world.add(big);
  const spot = (id, object) => {
    big.add(object);
    const entry = world.item(id, object, { name: t(`machine.phone.${id}.name`) });
    big.add(entry.object);
  };
  const screen = body.userData.screen;
  spot('screen', screen);
  spot('power', box(0.14, 0.6, 0.18, 'silver', 1.04, 2.2, 0));
  spot('volume', box(0.14, 1.0, 0.18, 'silver', -1.04, 2.7, 0));
  spot('camera', group(cylinder(0.13, 0.05, 'blue', 0, 0, 0)));
  const camera = world.get('camera').object;
  camera.position.set(0.55, 3.6, 0.14);
  camera.rotation.x = Math.PI / 2;
  spot('port', box(0.5, 0.14, 0.2, 'silver', 0, 0.02, 0));
  world.item('closed', at(group(box(1.4, 0.2, 2.4, 'dark', 0, 0.1, 0), box(1.1, 0.06, 1.3, 'blue', 0, 0.23, 0.4), box(1.1, 0.06, 0.7, 'board', 0, 0.23, -0.7)), 4, 0, 1), { name: t('machine.phone.closed.name') });
  world.get('closed').object.scale.setScalar(1.5);
  world.item('history', at(group(box(1.1, 2.4, 0.5, 'steel', 0, 1.2, 0), box(0.8, 0.5, 0.05, 'trace', 0, 1.9, 0.27), box(0.15, 0.8, 0.15, 'black', 0.4, 2.8, 0),
    ...[0, 1, 2, 3].flatMap((r) => [-0.3, 0, 0.3].map((x) => box(0.22, 0.18, 0.08, 'white', x, 1.35 - r * 0.3, 0.27)))), -4, 0, 1), { name: t('machine.phone.history.name') });
  world.get('history').object.scale.setScalar(1.15);
  const react = {
    screen: () => { screen.material.color.set(0x8855ff); world.animate(0.6, () => {}, () => screen.material.color.set(0xffffff)); },
    power: () => { screen.visible = !screen.visible; world.get('screen').object.visible = screen.visible; },
    volume: () => pulse(big),
    camera: () => { screen.material.color.set(0x000000); world.animate(0.25, () => {}, () => screen.material.color.set(0xffffff)); },
    port: () => pulse(world.get('port').object),
    closed: () => pulse(world.get('closed').object),
    history: () => pulse(world.get('history').object),
  };
  stage.frame({ target: [0, 2.2, 0], width: 12, height: 5.5, elevation: 0.3 });
  return {
    react: (id) => react[id](),
    // The screen stays off only while the power button is being explained.
    enter: (step) => { if (step.kind === 'touch') screen.visible = true; },
  };
}

// ---------- tablet ----------
export function tabletScene() {
  world.add(desk(12, 8));
  const slate = tablet();
  const hand = phone();
  hand.scale.setScalar(PHONE_SCALE);
  world.add(at(slate, -0.4, 0, 0), at(hand, -3.2, 0, 0.4));
  const spot = (id, object, parent) => {
    world.item(id, object, { name: t(`machine.tablet.${id}.name`) });
    parent?.add(object);
  };
  const screen = slate.userData.screen;
  spot('screen', screen, slate);
  spot('camera', at(cylinder(0.06, 0.03, 'blue'), -1.41, 1.02, 0.08), slate);
  world.get('camera').object.rotation.x = Math.PI / 2;
  spot('port', at(box(0.1, 0.24, 0.08, 'silver'), 1.5, 1.02, 0), slate);
  spot('closed', at(group(box(2.95, 0.12, 2.05, 'dark', 0, 0.06, 0), box(2.3, 0.04, 1.1, 'blue', 0, 0.14, 0.3), box(1.4, 0.04, 0.5, 'board', 0, 0.14, -0.6)), 3.4, 0, 0.6));
  const react = (id) => {
    if (id !== 'screen') return pulse(world.get(id).object);
    screen.material.color.set(0x8855ff);
    world.animate(0.6, () => {}, () => screen.material.color.set(0xffffff));
  };
  stage.frame({ target: [0, 1.1, 0], width: 9.5, height: 4, elevation: 0.35 });
  return { react };
}

// ---------- notebook ----------
export function laptopScene() {
  world.add(desk(15, 9));
  const body = laptop();
  body.position.set(-2.6, 0, 0);
  const lid = body.children.at(-1);
  const pad = body.children.at(-2);
  const keys = group(...body.children.slice(1, -2));
  body.add(keys);
  world.add(body);
  for (const [id, object] of [['lid', lid], ['keys', keys], ['pad', pad]]) {
    world.item(id, object, { name: t(`machine.laptop.${id}.name`) });
    body.add(object);
  }
  // The same notebook seen from below, with the cover off.
  world.add(at(box(4.2, 0.2, 2.9, 'silver'), 2.6, 0.1, 0));
  world.item('soldered', at(group(box(2.4, 0.1, 1.8, 'board'), box(0.7, 0.2, 0.7, 'silver', -0.4, 0.1, 0), box(0.4, 0.14, 0.4, 'black', 0.5, 0.1, 0.3)), 1.8, 0.24, -0.5), { name: t('machine.laptop.soldered.name') });
  world.get('soldered').object.scale.setScalar(0.75);
  const ram = buildPart('ram');
  ram.rotation.z = -Math.PI / 2;
  ram.scale.setScalar(0.4);
  world.item('memory', at(group(ram), 3.7, 0.3, -0.2), { name: t('machine.laptop.memory.name') });
  const drive = at(buildPart('ssd'), 2.6, 0.22, 0.8);
  drive.scale.setScalar(0.5);
  world.item('storage', drive, { name: t('machine.laptop.storage.name') });
  stage.frame({ target: [0.1, 0.8, 0], width: 10.5, height: 5.5, elevation: 0.8 });
  return { react: (id) => pulse(world.get(id).object) };
}

// ---------- desktop ----------
export function desktopScene() {
  world.add(desk(15, 8));
  const whole = desktop();
  for (const id of ['monitor', 'keyboard', 'mouse', 'tower']) {
    const object = whole.children[0];
    whole.remove(object);
    world.item(id, object, { name: t(`machine.desktop.${id}.name`) });
  }
  stage.frame({ target: [0.4, 2, 0], width: 14, height: 8, elevation: 0.35 });
  return { react: (id) => pulse(world.get(id).object) };
}
