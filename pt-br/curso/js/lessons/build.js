// Put a whole desktop together on a desk: inside the case first, then around it.
// While learning, only the part of the current state moves; in the final build all do.
import * as THREE from 'three';
import * as world from '../engine/world.js';
import * as stage from '../engine/stage.js';
import * as ui from '../engine/ui.js';
import { t } from '../engine/i18n.js';
import * as store from '../engine/store.js';
import { createRope } from '../engine/rope.js';
import { desk, wire, group, at, box } from '../models/shapes.js';
import { buildPart, buildCase, buildLid } from '../models/pc.js';
import { monitor, keyboard, mouse, videoPlug, powerPlug, wallPlug, TOWER } from '../models/devices.js';
import { INSIDE, OUTSIDE, ORDER, placementError, firstMissing } from './rules.js';

const ROTATABLE = new Set(['cpu', 'ram']);
const CASE_AT = [0, 0.36, -0.6];
// Inside parts are placed in case coordinates, outside parts on the desk.
const SLOTS = {
  board: [-1.6, -0.02, 0], cpu: [-2.2, 0.12, -1.1], cooler: [-2.2, 0.42, -1.1], ram: [-0.6, 0.15, -1.0],
  ssd: [-2.5, 0.12, 1.75], gpu: [-2.0, 0.15, 1.0], psu: [3.8, -0.1, 1.8], cable: [1.1, 0.15, 0.2],
  monitor: [-2.6, 0, -2.6], keyboard: [-2.6, 0, 1.0], mouse: [1.2, 0, 1.0],
  // Ports. On a real tower they are at the back; here they face the learner.
  videoScreen: [0.9, 1.5, -2.45], videoTower: [3.6, 3.4, 1.15], cordTower: [4.2, 0.6, 1.15], cordWall: [8.5, 0.45, -1.25],
};
const TRAY = {
  board: [-4.4, 0.1, 5.0], cpu: [-0.6, 0, 4.6], cooler: [1.2, 0, 4.6], ram: [3.0, 0, 4.6],
  ssd: [-0.4, 0, 6.2], gpu: [2.4, 0, 6.2], psu: [5.4, 0, 4.2], cable: [5.0, 0, 6.0],
  monitor: [-6.5, 0, 4.0], keyboard: [-1.6, 0, 4.8], mouse: [1.6, 0, 4.6],
  videoScreen: [2.8, 0, 3.8], videoTower: [5.6, 0, 3.8], cordTower: [3.2, 0, 6.2], cordWall: [6.8, 0, 6.2],
};
// Screens held upright get the loose parts in rows, so names do not pile up.
const TRAY_TALL = {
  board: [-3.6, 0.1, 5.2], cpu: [-0.4, 0, 4.4], cooler: [2.0, 0, 4.4], ram: [4.4, 0, 4.4],
  ssd: [0.2, 0, 7.0], gpu: [-2.6, 0, 9.6], psu: [4.0, 0, 7.0], cable: [2.6, 0, 9.6],
  monitor: [-2.6, 0, 5.2], keyboard: [-2.2, 0, 8.4], mouse: [2.0, 0, 8.4],
  videoScreen: [1.6, 0, 4.8], videoTower: [4.6, 0, 4.8], cordTower: [1.6, 0, 6.6], cordWall: [4.6, 0, 6.6],
};
const TOWER_AT = [4.6, TOWER.height, -1.0];

export function buildScene(past) {
  const placed = new Set(past.filter((s) => s.kind === 'place').map((s) => s.target));
  let closed = past.some((s) => s.kind === 'close');
  let powered = past.some((s) => s.kind === 'power');
  let free = false; // final build, no hints
  let target = null; // the part of the current state
  let finish = null;
  let errors = store.read('erros', 0);
  let selected = null;
  const turned = new Set(ROTATABLE);

  world.add(at(desk(19, 19), 0, 0, 3));
  const tower = group(buildCase());
  world.add(tower);
  const lid = buildLid();
  tower.add(lid);

  const objects = {};
  const ghosts = {};
  const make = (id) => {
    if (id === 'monitor') return monitor();
    if (id === 'keyboard') return keyboard();
    if (id === 'mouse') return mouse();
    if (id.startsWith('video')) return videoPlug();
    if (id === 'cordTower') return powerPlug();
    if (id === 'cordWall') return wallPlug();
    return buildPart(id);
  };
  for (const id of ORDER) {
    objects[id] = make(id);
    ghosts[id] = world.ghost(make(id));
    world.item(id, objects[id], {
      name: t(`parts.${id}.short`), drag: true,
      rotate: ROTATABLE.has(id) ? () => rotate(id) : null,
    });
  }

  // The cable inside the case is short and fixed; the ones outside are ropes.
  const inner = wire([[3.0, 0.5, 1.6], [2.2, 1.5, 1.0], [1.1, 1.0, 0.2]], 'yellow', 0.1);
  tower.add(inner);
  const behind = (object, dy, dz) => object.position.clone().add(new THREE.Vector3(0, dy, dz));
  const port = (x, y, z) => new THREE.Vector3(x, y, z);
  const ropes = [
    { rope: createRope('black', 8), ends: () => [behind(objects.videoScreen, 0.16, 0.3), behind(objects.videoTower, 0.16, 0.3)], shown: () => closed },
    { rope: createRope('dark', 6.6, 0.12), ends: () => [behind(objects.cordTower, 0.21, 0.3), behind(objects.cordWall, 0.22, 0.27)], shown: () => closed },
    { rope: createRope('dark', 7, 0.06), ends: () => [behind(objects.keyboard, 0.15, -0.85), port(3.2, 2.4, 0.95)], shown: () => placed.has('keyboard') },
    { rope: createRope('dark', 6, 0.06), ends: () => [behind(objects.mouse, 0.2, -0.65), port(3.2, 1.9, 0.95)], shown: () => placed.has('mouse') },
  ];
  world.add(...ropes.map(({ rope }) => rope.mesh));
  const socket = at(group(box(0.9, 1.1, 0.3, 'white', 0, 0.55, 0), box(0.12, 0.12, 0.1, 'black', -0.18, 0.55, 0.16), box(0.12, 0.12, 0.1, 'black', 0.18, 0.55, 0.16)), 8.5, 0, -1.6);
  world.add(socket);
  const led = box(0.3, 0.3, 0.3, 0x333333, -4.6, 1.3, 2.9);
  tower.add(led);

  const isInside = (id) => INSIDE.includes(id);
  function standing() {
    tower.quaternion.copy(TOWER.standing);
    tower.scale.copy(TOWER.scale);
    tower.position.set(...TOWER_AT);
    lid.visible = true;
  }
  function lying() {
    tower.quaternion.identity();
    tower.scale.setScalar(1);
    tower.position.set(...CASE_AT);
    lid.visible = false;
  }

  function layout() {
    const phase = closed ? OUTSIDE : INSIDE;
    for (const id of ORDER) {
      const object = objects[id];
      const installed = placed.has(id);
      (installed && isInside(id) ? tower : tower.parent).add(object);
      object.visible = installed || phase.includes(id);
      object.position.set(...(installed ? SLOTS[id] : (stage.isTall() ? TRAY_TALL : TRAY)[id]));
      // The loose board is shown smaller so it does not cover the other parts.
      object.scale.setScalar(id === 'board' && !installed ? 0.6 : 1);
      object.rotation.set(0, !installed && turned.has(id) ? Math.PI : 0, 0);
      // On the table the memory lies flat, so the notch can be seen.
      if (id === 'ram' && !installed) {
        object.rotation.z = -Math.PI / 2;
        object.position.x += turned.has(id) ? 0.4 : -0.4;
      }
      const entry = world.get(id);
      const movable = !installed && (free || id === target);
      entry.draggable = movable;
      entry.quiet = installed;
      entry.tag.querySelector('button')?.toggleAttribute('hidden', !movable);
      const ghost = ghosts[id];
      (isInside(id) ? tower : tower.parent).add(ghost);
      ghost.position.set(...SLOTS[id]);
    }
    // The fitted cooler covers the processor, and the plugs sit behind the tower.
    if (placed.has('cooler')) objects.cpu.visible = false;
    inner.visible = placed.has('cable');
    for (const { rope, shown } of ropes) {
      if (rope.mesh.visible && !shown()) rope.release();
      rope.mesh.visible = shown();
    }
    showGhost();
  }

  function showGhost() {
    for (const id of ORDER) ghosts[id].visible = !free && id === target && !placed.has(id);
  }

  function view() {
    const [inside, outside] = stage.isTall()
      ? [{ target: [0.3, 0, 3.0], width: 12, height: 14, elevation: 1.1 }, { target: [0.3, 1, 3.0], width: 13, height: 13, elevation: 0.8 }]
      : [{ target: [0.4, 0, 2.0], width: 16, height: 11.5, elevation: 0.95 }, { target: [0, 1.6, 0.8], width: 18, height: 10, elevation: 0.5 }];
    stage.frame(closed ? outside : inside);
  }

  // The case is closed, stands up and moves to its corner of the desk.
  function close() {
    closed = true;
    lid.visible = true;
    const from = { p: tower.position.clone(), q: tower.quaternion.clone(), s: tower.scale.clone() };
    world.animate(1.4, (k) => {
      tower.position.lerpVectors(from.p, new THREE.Vector3(...TOWER_AT), k);
      tower.position.y += Math.sin(k * Math.PI) * 3;
      tower.quaternion.slerpQuaternions(from.q, TOWER.standing, k);
      tower.scale.lerpVectors(from.s, TOWER.scale, k);
    }, () => { standing(); layout(); });
    layout();
    view();
  }

  function rotate(id) {
    if (placed.has(id) || !(free || id === target)) return;
    if (!turned.delete(id)) turned.add(id);
    selected = id;
    layout();
  }

  // Closest free slot to the pointer on screen, so the camera angle does not matter.
  function slotAt(event) {
    const reach = Math.max(55, innerHeight * 0.09);
    let best = null;
    for (const id of closed ? OUTSIDE : INSIDE) {
      if (placed.has(id) || !(free || id === target)) continue;
      const spot = new THREE.Box3().setFromObject(ghosts[id]).getCenter(new THREE.Vector3());
      const screen = stage.toScreen(spot);
      const distance = Math.hypot(screen.x - event.clientX, screen.y - event.clientY);
      const score = id === selected ? distance - 40 : distance;
      const limit = id === 'monitor' || id === 'board' ? reach * 2 : reach;
      if (distance < limit && (!best || score < best.score)) best = { id, score };
    }
    return best?.id ?? null;
  }

  function place(id, slot) {
    const error = placementError(id, slot, turned.has(id), placed);
    if (error) {
      errors += 1;
      ui.toast(t(`build.errors.${error}`));
      return layout();
    }
    placed.add(id);
    selected = null;
    ui.hush();
    if (!free) return finish();
    freeCard();
    layout();
  }

  // Final build: the card only offers to close the case once the inside is done.
  function freeCard() {
    const ready = !closed && INSIDE.every((id) => placed.has(id));
    ui.card({
      title: t(ready ? 'build.close.name' : 'build.challenge.name'),
      text: t(ready ? 'build.close.text' : 'build.challenge.text'),
      actions: ready ? [{ label: t('build.closeButton'), main: true, run: () => { close(); freeCard(); } }] : [],
    });
  }

  function drop(id, event) {
    const slot = slotAt(event);
    if (slot) return place(id, slot);
    if (!free) ui.toast(t('build.toBlink'));
    layout();
  }

  function tap(id, event) {
    const slot = slotAt(event);
    const movable = (part) => part && !placed.has(part) && (free || part === target);
    if (movable(selected) && slot && id !== selected) return place(selected, slot);
    if (movable(id)) {
      selected = id;
      ui.toast(t('ui.inHand'));
    }
  }

  function turnOn() {
    powered = true;
    for (const { rope } of ropes) rope.frozen = true;
    led.material.color.set(0x4ade80);
    objects.monitor.userData.picture.visible = true;
  }

  function pressPower() {
    if (free) {
      const missing = firstMissing(placed, closed ? ORDER : INSIDE);
      if (missing) return ui.toast(t(`build.off.${missing}`));
      if (!closed) return ui.toast(t('build.closeFirst'));
      store.write('erros', errors);
    }
    turnOn();
    finish();
  }

  function enter(step, next) {
    finish = next;
    target = step.kind === 'place' ? step.target : null;
    free = step.kind === 'build';
    if (free) {
      placed.clear();
      errors = 0;
      closed = false;
      powered = false;
      led.material.color.set(0x333333);
      objects.monitor.userData.picture.visible = false;
      for (const { rope } of ropes) rope.release();
      lying();
      view();
      freeCard();
    }
    if (step.kind === 'power' || free) ui.footer({ label: t('ui.power'), run: pressPower });
    selected = target;
    layout();
    // The arrow shows which part to pick up.
    world.point(target);
  }

  (closed ? standing : lying)();
  if (powered) {
    led.material.color.set(0x4ade80);
    objects.monitor.userData.picture.visible = true;
  }
  view();
  // Arriving with the computer already on: cables resting and stiff.
  let settle = powered;

  return {
    enter,
    tap,
    drop,
    close,
    grab: (id) => { selected = id; },
    resize() { layout(); view(); },
    values: () => ({ errors }),
    update(time, delta) {
      for (const { rope, ends, shown } of ropes) {
        if (!shown()) continue;
        if (settle) rope.settle(...ends());
        else rope.update(...ends(), delta);
      }
      settle = false;
      if (powered) tower.traverse((o) => { if (o.userData.spin) o.rotateY(0.25); });
    },
    slot: (id) => stage.toScreen(new THREE.Box3().setFromObject(ghosts[id]).getCenter(new THREE.Vector3())),
    missing: () => ORDER.filter((id) => !placed.has(id) && (closed ? OUTSIDE : INSIDE).includes(id)),
  };
}
