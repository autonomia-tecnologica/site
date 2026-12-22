// Progress stays on the device; no account, no tracking.
const KEY = 'curso-ti';

function all() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}

export const read = (name, fallback) => all()[name] ?? fallback;
export const write = (name, value) => localStorage.setItem(KEY, JSON.stringify({ ...all(), [name]: value }));
export const clear = () => localStorage.removeItem(KEY);
