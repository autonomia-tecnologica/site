// Logic: a house switch first, then the same idea in a block world.
import * as world from '../engine/world.js';
import * as stage from '../engine/stage.js';
import { t } from '../engine/i18n.js';
import { desk, box, group, at, sign } from '../models/shapes.js';
import { block, ground, dust, lever, torch, lamp, bulb, glow } from '../models/blocks.js';
import { buildPart } from '../models/pc.js';
import { CIRCUITS } from './logic.js';

const RED = [0xff2a2a, 0x5a1010];
const name = (id) => t(`logic.names.${id}`);
const words = (on) => t(on ? 'logic.on' : 'logic.off');
// How many times the person has flipped something in this scene so far.
const flips = (past, id) => past.filter((s) => s.kind === 'touch' && s.target === id).length % 2 === 1;

export function house(past) {
  let on = flips(past, 'switch');
  world.add(desk(12, 8));
  const rocker = box(0.5, 0.8, 0.2, 'purple', 0, 1.1, 0.22);
  world.item('switch', at(group(box(1.2, 1.9, 0.3, 'white', 0, 1.1, 0), rocker), -2.5, 0, 0.5), { name: name('switch') });
  const light = at(bulb(), 2.2, 0.3, 0);
  world.item('light', light, { name: name('light') });
  const lit = () => `${name('light')} ${words(on)}`;
  const state = at(sign(5, 0.9, [lit()], { size: 56 }), 0, 3.4, -1);
  world.add(state);
  const show = () => {
    glow(light, on, 0xffe27a, 0x6b6b78);
    rocker.rotation.x = on ? -0.3 : 0.3;
    state.userData.write([lit()]);
  };
  show();
  stage.frame({ target: [0, 1.6, 0], width: 9, height: 5.5, elevation: 0.3 });
  return { react: () => { on = !on; show(); } };
}

/** A circuit on the grass: levers on the left, lamp on the right. */
function circuit(kind, past) {
  const compute = CIRCUITS[kind];
  const two = compute.length === 2;
  const inputs = { leverA: flips(past, 'leverA'), leverB: flips(past, 'leverB') };
  world.add(ground(10, 7));
  const wires = {};
  const torches = {};
  const zA = two ? (kind === 'orGate' ? -2 : -1) : 0;
  const zB = -zA;
  const levers = { leverA: at(lever(), -3.5, 0, zA) };
  if (two) levers.leverB = at(lever(), -3.5, 0, zB);
  const bulbAt = at(lamp(), 3.5, 0, 0);
  const addWire = (id, cells, y) => {
    wires[id] = dust(cells, y);
    world.add(wires[id]);
  };
  const addTorch = (id, x, y, z) => {
    torches[id] = at(torch(), x, y, z);
    world.add(torches[id]);
  };
  if (kind === 'craft') addWire('wireA', [[-3.1, 0], [-2.5, 0], [-1.5, 0], [-0.5, 0], [0.5, 0], [1.5, 0], [3, 0]]);
  if (kind === 'orGate') {
    addWire('wireA', [[-3.1, -2], [-2.5, -2], [-1.5, -2], [-0.5, -2], [-0.5, -1], [-0.5, 0]]);
    addWire('wireB', [[-3.1, 2], [-2.5, 2], [-1.5, 2], [-0.5, 2], [-0.5, 1], [-0.5, 0]]);
    addWire('out', [[-0.5, 0], [0.5, 0], [1.5, 0], [3, 0]], 0.04);
  }
  if (kind === 'notGate') {
    addWire('wireA', [[-3.1, 0], [-2.5, 0], [-1.5, 0], [-1.05, 0]]);
    world.add(at(block(), -0.5, 0, 0));
    addTorch('torch', 0.25, 0.3, 0);
    addWire('out', [[0.5, 0], [1.5, 0], [3, 0]]);
  }
  if (kind === 'andGate') {
    addWire('wireA', [[-3.1, -1], [-2.5, -1], [-1.5, -1], [-1.05, -1]]);
    addWire('wireB', [[-3.1, 1], [-2.5, 1], [-1.5, 1], [-1.05, 1]]);
    for (const z of [-1, 0, 1]) world.add(at(block(), -0.5, 0, z));
    addTorch('torchA', -0.5, 1, -1);
    addTorch('torchB', -0.5, 1, 1);
    addWire('middle', [[-0.5, 0]], 1.03);
    addTorch('torch', 0.25, 0.3, 0);
    addWire('out', [[0.5, 0], [1.5, 0], [3, 0]]);
  }
  for (const [id, object] of Object.entries(levers)) world.item(id, object, { name: name(two ? id : 'lever') });
  world.item('lamp', bulbAt, { name: name('lamp') });
  if (kind === 'craft') {
    world.item('block', at(block(), 0.5, 0, -2.2), { name: name('block') });
    world.item('dust', wires.wireA, { name: name('dust') });
  }
  const board = at(sign(8, 0.8, [''], { size: 28 }), 0, 1.7, -3.2);
  world.add(board);

  function show() {
    const out = compute(inputs.leverA, inputs.leverB);
    for (const [id, object] of Object.entries(levers)) object.userData.set(inputs[id]);
    for (const [id, object] of Object.entries(wires)) glow(object, out[id], ...RED);
    for (const [id, object] of Object.entries(torches)) glow(object, out[id], 0xff5533, 0x5a1010);
    glow(bulbAt, out.lamp, 0xffd45e, 0x5b4636);
    const left = two ? `A ${words(inputs.leverA)}   B ${words(inputs.leverB)}` : `${name('lever')} ${words(inputs.leverA)}`;
    board.userData.write([`${left}   →   ${name('lamp')} ${words(out.lamp)}`]);
  }
  show();
  stage.frame({ target: [0, 0.6, -0.3], width: 11, height: 8.5, elevation: 0.85 });
  return {
    react: (id) => {
      if (id in inputs) inputs[id] = !inputs[id];
      show();
    },
  };
}

export const craft = (past) => circuit('craft', past);
export const orGate = (past) => circuit('orGate', past);
export const notGate = (past) => circuit('notGate', past);
export const andGate = (past) => circuit('andGate', past);

export function gates() {
  world.add(desk(14, 8));
  const cpu = at(buildPart('cpu'), -3, 0.1, 0);
  cpu.scale.setScalar(2.6);
  world.item('chip', cpu, { name: name('chip') });
  world.item('sign', at(group(box(5.2, 2.4, 0.2, 'black', 0, 1.6, 0),
    at(sign(5, 2.2, t('screens.rule'), { size: 40 }), 0, 1.6, 0.12), box(0.3, 0.5, 0.3, 'dark', 0, 0.2, 0)), 2.5, 0, 0), { name: name('rule') });
  stage.frame({ target: [0, 1, 0], width: 12, height: 6, elevation: 0.5 });
  return {};
}
