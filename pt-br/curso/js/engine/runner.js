// Moves through the states of the course, one at a time, always forward.
import { t } from './i18n.js';
import * as world from './world.js';
import * as ui from './ui.js';
import * as store from './store.js';

export function createRunner(steps, scenes, onStep) {
  let index = 0;
  let name = null;
  let scene = null;

  const next = () => go((index + 1) % steps.length);

  function tap(id, event) {
    const step = steps[index];
    if (step.kind !== 'touch') return scene.tap?.(id, event);
    if (id === step.target) {
      scene.react?.(id);
      next();
    } else if (id) {
      ui.toast(t('ui.notThat'));
    }
  }

  function go(to) {
    const jumped = to !== index + 1;
    index = Math.max(0, Math.min(steps.length - 1, to));
    const step = steps[index];
    store.write('passo', index);
    ui.hush();
    ui.footer(null);
    world.point(null);
    if (jumped || step.scene !== name) {
      name = step.scene;
      world.reset({
        tap,
        drop: (id, event) => scene.drop?.(id, event),
        grab: (id) => scene.grab?.(id),
        cancel: () => scene.resize?.(),
        rotateLabel: t('ui.rotate'),
      });
      scene = scenes[name](steps.slice(0, index).filter((s) => s.scene === name));
    }
    const values = scene.values?.() ?? {};
    const actions = ['read', 'close'].includes(step.kind)
      ? [{ label: t(step.button), main: true, run: () => { if (step.kind === 'close') scene.close(); next(); } }]
      : (step.options ?? []).map((key, i) => ({
        label: t(key),
        option: i,
        run: () => (i === step.answer ? next() : ui.toast(t(step.wrong))),
      }));
    ui.card({
      step: t('ui.progress', { n: index + 1, total: steps.length }),
      title: t(step.title, values),
      text: t(step.text, values),
      actions,
      key: step.text,
    });
    if (step.kind === 'touch') world.point(step.target);
    scene.enter?.(step, next);
    onStep(step);
  }

  return {
    go,
    update: (time, delta) => scene?.update?.(time, delta),
    resize: () => scene?.resize?.(),
    current: () => ({ index, ...steps[index] }),
    slot: (id) => scene.slot(id),
    missing: () => scene.missing(),
  };
}
