import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { ORDER, FIRST_ENDS, placementError, firstMissing, nextStep } from '../../src/course/js/lessons/rules.js';

const root = new URL('../../src/course/', import.meta.url);
const strings = JSON.parse(readFileSync(new URL('../../i18n/course/pt_BR.json', root)));

test('wrong slot, wrong side and wrong order are explained', () => {
  const board = new Set(['board']);
  assert.equal(placementError('gpu', 'ram', false, board), 'wrongPlace');
  assert.equal(placementError('cpu', 'cpu', false, new Set()), 'needBoard');
  assert.equal(placementError('cpu', 'cpu', true, board), 'cpuWrong');
  assert.equal(placementError('ram', 'ram', true, board), 'ramWrong');
  assert.equal(placementError('cooler', 'cpu', false, board), 'needCpu');
  assert.equal(placementError('videoScreen', 'videoScreen', false, board), 'needMonitor');
});

test('following the steps fits every part and the computer turns on', () => {
  const placed = new Set();
  for (let id = nextStep(placed); id; id = nextStep(placed)) {
    assert.equal(placementError(id, id, false, placed), null, id);
    assert.ok(strings.build.off[firstMissing(placed)]);
    placed.add(id);
  }
  assert.equal(placed.size, ORDER.length);
  assert.equal(firstMissing(placed), null);
});

test('every part has its texts', () => {
  for (const id of ORDER) {
    // The first end of a cable is explained together with the second one.
    for (const field of FIRST_ENDS.includes(id) ? ['short', 'task'] : ['short', 'name', 'text', 'task']) assert.ok(strings.parts[id]?.[field], `${id}.${field}`);
  }
});

test('the offline list has every script', () => {
  const worker = readFileSync(new URL('sw.js', root), 'utf8');
  for (const file of readdirSync(new URL('js', root), { recursive: true }).filter((f) => f.endsWith('.js'))) {
    assert.ok(worker.includes(`'js/${file}'`), file);
  }
});
