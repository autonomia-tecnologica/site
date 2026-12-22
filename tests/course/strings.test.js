// Everything a person reads lives in i18n/, so another language is only another file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../src/course/js/', import.meta.url);

test('no Portuguese text inside the scripts', () => {
  const found = [];
  for (const file of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js'))) {
    const code = readFileSync(new URL(file, root), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [literal] of code.matchAll(/'[^'\n]*'|`[^`]*`/g)) {
      // Accents, or two words in a row, mean a sentence for people.
      if (/[áàâãéêíóôõúç]/i.test(literal) || /^'\p{Lu}\p{Ll}+ \p{Ll}+/u.test(literal)) found.push(`${file}: ${literal}`);
    }
  }
  assert.deepEqual(found, []);
});
