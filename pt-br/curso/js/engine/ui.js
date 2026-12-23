// Card, message box, narration and footer button: the only DOM the lessons touch.
import { t, has, LANG } from './i18n.js';

const $ = (id) => document.getElementById(id);
let spoken = { key: null, text: '' };
let timer;

export function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(() => $('toast').classList.remove('show'), 5000);
}
export const hush = () => $('toast').classList.remove('show');

/** actions: [{ label, run, main }] */
export function card({ step = '', title, text, actions = [], key = null }) {
  $('step').textContent = step;
  $('card-title').textContent = title;
  $('card-text').textContent = text;
  const buttons = actions.map(({ label, run, main, option }) => {
    const button = document.createElement('button');
    if (option !== undefined) button.dataset.option = option;
    button.textContent = label;
    button.className = main ? 'main' : '';
    button.onclick = run;
    return button;
  });
  const listen = document.createElement('button');
  listen.textContent = t('ui.listen');
  listen.onclick = narrate;
  $('actions').replaceChildren(listen, ...buttons);
  spoken = { key, text: `${title}. ${text}` };
}

/** Card for a text stored as <key>.name / <key>.text. */
export function say(key, extra = {}) {
  card({ title: t(`${key}.name`), text: has(`${key}.text`) ? t(`${key}.text`) : '', key, ...extra });
}

export function footer(button) {
  $('footer').hidden = !button;
  if (!button) return;
  $('footer').textContent = button.label;
  $('footer').onclick = button.run;
}

const voice = () => globalThis.speechSynthesis?.getVoices().find((v) => v.lang.startsWith('pt'));

// Recorded narration wins; the browser voice covers what is not recorded yet.
function narrate() {
  const fallback = () => {
    const chosen = voice();
    if (!chosen) return toast(t('ui.noAudio'));
    speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(spoken.text);
    speech.voice = chosen;
    speech.lang = chosen.lang;
    speechSynthesis.speak(speech);
  };
  if (!spoken.key) return fallback();
  new Audio(`audio/${LANG}/${spoken.key}.opus`).play().catch(fallback);
}
