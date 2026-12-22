// No word of the trade may show up before the course has explained it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STEPS } from '../../src/course/js/lessons/course.js';

const read = (path) => readFileSync(new URL(`../../${path.startsWith('i18n/') ? path : `src/course/${path}`}`, import.meta.url), 'utf8');
const strings = JSON.parse(read('../../i18n/course/pt_BR.json'));

// word -> the text that explains it. A new word of the trade goes here.
const TERMS = {
  chip: 'machine.everything.intro',
  programa: 'machine.what.process',
  processador: 'machine.what.process',
  'memória': 'machine.what.keep',
  soldad: 'machine.laptop.soldered',
  armazenamento: 'machine.laptop.storage',
  'sistema operacional': 'os.what.intro',
  aplicativo: 'os.what.apps',
  arquivo: 'os.pc.folders',
  servidor: 'net.how.server',
  IP: 'net.address.ip',
  DNS: 'net.address.dns',
  golpe: 'net.danger.prize',
  senha: 'net.danger.password',
  Minecraft: 'logic.craft.intro',
  redstone: 'logic.craft.intro',
  tocha: 'logic.not.intro',
  alavanca: 'logic.craft.lever',
  Python: 'logic.end.python',
  Proton: 'os.winlinux.translator',
  gabinete: 'machine.desktop.intro',
  desktop: 'machine.desktop.intro',
  monitor: 'machine.desktop.monitor',
  'placa-mãe': 'parts.board.name',
  SSD: 'parts.ssd.name',
  'placa de vídeo': 'parts.gpu.name',
  fonte: 'parts.psu.name',
};

const lookup = (key) => key.split('.').reduce((node, k) => node?.[k], strings);
const flatten = (node) => (typeof node === 'string' ? node
  : Object.entries(node).filter(([k]) => k !== 'short').map(([, v]) => flatten(v)).join(' '));
// What each state puts on screen, in study order; feedback messages come last.
const screens = [
  ...STEPS.map((step) => [step.title, step.text, ...(step.options ?? []), ...(step.wrong ? [step.wrong] : [])]),
  ['build.errors', 'build.off', 'build.toBlink', 'build.closeFirst'],
];
const textOf = (key) => {
  const node = lookup(key);
  assert.ok(node !== undefined, `missing text ${key}`);
  return flatten(node);
};

test('words are explained before they are used', () => {
  const problems = [];
  for (const [word, definedAt] of Object.entries(TERMS)) {
    const at = screens.findIndex((keys) => keys.some((key) => key === definedAt || key.startsWith(`${definedAt}.`)));
    const pattern = new RegExp(`(?<![\\p{L}])${word}${word.length < 4 ? '(?![\\p{L}])' : ''}`, 'iu');
    assert.ok(at >= 0, `${definedAt} is never shown`);
    if (!screens[at].some((key) => pattern.test(textOf(key)))) problems.push(`"${word}" is not in ${definedAt}`);
    screens.slice(0, at).flat().forEach((key) => {
      if (pattern.test(textOf(key))) problems.push(`"${word}" in ${key} before ${definedAt}`);
    });
  }
  assert.deepEqual(problems, []);
});

test('the course is one line that always moves forward', () => {
  const numbers = STEPS.map((step) => step.number);
  const order = [...new Set(numbers)];
  assert.deepEqual(numbers, order.flatMap((n) => numbers.filter((other) => other === n)));
  for (const step of STEPS) {
    assert.ok(['read', 'touch', 'place', 'close', 'power', 'build', 'ask'].includes(step.kind), step.kind);
    if (step.kind === 'ask') {
      assert.ok(step.options[step.answer] && lookup(step.wrong));
      step.options.forEach((key) => assert.ok(lookup(key), key));
    }
    if (step.kind === 'read') assert.ok(lookup(step.button), step.button);
    assert.ok(textOf(step.title) && textOf(step.text));
  }
});
