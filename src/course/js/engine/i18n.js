// The build writes the language of the page and the matching text file.
export const LANG = document.documentElement.lang;
const strings = await (await fetch(`i18n/${LANG}.json`)).json();

/** Looks up a dotted key; {name} placeholders are filled from values. */
export function t(key, values = {}) {
  const raw = key.split('.').reduce((node, k) => node?.[k], strings) ?? key;
  if (typeof raw !== 'string') return raw;
  return raw.replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);
}

export const has = (key) => t(key) !== key;
