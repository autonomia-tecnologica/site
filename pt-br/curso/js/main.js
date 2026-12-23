// Boot. The learner goes straight through; "?avaliar" adds a guide to jump to any lesson.
import { t } from './engine/i18n.js';
import * as stage from './engine/stage.js';
import * as world from './engine/world.js';
import * as store from './engine/store.js';
import { createRunner } from './engine/runner.js';
import { STEPS, COURSES } from './lessons/course.js';
import { SCENES } from './lessons/scenes.js';

const $ = (id) => document.getElementById(id);
for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
const query = new URLSearchParams(location.search);
const evaluating = query.has('avaliar');
$('menu').hidden = !evaluating;

const label = (step) => `${step.number} ${t(`courses.${step.course}.parts.${step.lesson}`)}`;
const firstOf = (lesson) => STEPS.findIndex((step) => step.lesson === lesson);

function drawGuide(current) {
  const nodes = COURSES.flatMap((course) => {
    const title = document.createElement('h2');
    const lessons = course.lessons.map((lesson) => STEPS[firstOf(lesson)]);
    title.textContent = `${lessons[0].courseNumber}. ${t(`courses.${course.id}.name`)}`;
    return [title, ...lessons.map((step) => {
      const button = document.createElement('button');
      button.textContent = label(step);
      if (step.lesson === current.lesson) button.ariaCurrent = 'step';
      button.onclick = () => { $('guide').hidden = true; runner.go(firstOf(step.lesson)); };
      return button;
    })];
  });
  $('guide').replaceChildren(...nodes);
}

const runner = createRunner(STEPS, SCENES, (step) => {
  $('where').textContent = label(step);
  if (evaluating) drawGuide(step);
});

$('menu').onclick = () => { $('guide').hidden = !$('guide').hidden; };
$('names').onclick = () => {
  world.setNames(!world.showNames);
  $('names').setAttribute('aria-pressed', world.showNames);
};
$('reset').onclick = () => {
  store.clear();
  runner.go(0);
};
addEventListener('resize', () => runner.resize());

stage.start((time, delta) => {
  runner.update(time, delta);
  world.update(time, delta);
});
runner.go(store.read('passo', 0));

// Test hook: lets an automated check follow the course like a learner.
if (query.has('test')) {
  globalThis.curso = {
    state: () => runner.current(),
    item: (id) => world.screenOf(id),
    slot: (id) => runner.slot(id),
    missing: () => runner.missing(),
  };
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
