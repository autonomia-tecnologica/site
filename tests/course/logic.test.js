import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CIRCUITS } from '../../src/course/js/lessons/logic.js';
import { STEPS } from '../../src/course/js/lessons/course.js';

const table = (kind) => [[false, false], [false, true], [true, false], [true, true]].map(([a, b]) => CIRCUITS[kind](a, b).lamp);

test('each redstone circuit follows its truth table', () => {
  assert.deepEqual(table('orGate'), [false, true, true, true]);
  assert.deepEqual(table('andGate'), [false, false, false, true]);
  assert.equal(CIRCUITS.notGate(false).lamp, true);
  assert.equal(CIRCUITS.notGate(true).lamp, false);
});

// The text read after each touch must match what the lamp is doing.
test('the logic lessons say what the lamp shows', () => {
  const expected = { orGate: [true, true, true, false], andGate: [false, true, false], notGate: [false, true] };
  for (const [scene, lamps] of Object.entries(expected)) {
    const inputs = { leverA: false, leverB: false };
    const seen = STEPS.filter((s) => s.scene === scene && s.kind === 'touch').map((s) => {
      inputs[s.target] = !inputs[s.target];
      return CIRCUITS[scene](inputs.leverA, inputs.leverB).lamp;
    });
    assert.deepEqual(seen, lamps, scene);
  }
});
