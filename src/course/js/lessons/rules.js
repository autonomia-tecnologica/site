// Assembly rules, free of any 3D or DOM code so they can be tested on their own.
export const INSIDE = ['board', 'cpu', 'cooler', 'ram', 'ssd', 'gpu', 'psu', 'cable'];
// Each cable has two ends, connected one at a time; the wall goes last.
export const OUTSIDE = ['monitor', 'videoScreen', 'videoTower', 'keyboard', 'mouse', 'cordTower', 'cordWall'];
export const FIRST_ENDS = ['videoScreen', 'cordTower'];
export const ORDER = [...INSIDE, ...OUTSIDE];

// Order in which the power button reports what is missing.
const POWER_CHECK = ['cordWall', 'cordTower', 'psu', 'cable', 'board', 'cpu', 'cooler', 'ram', 'ssd', 'gpu', 'monitor', 'videoScreen', 'videoTower', 'keyboard', 'mouse'];

// Parts that only fit one way, and the hint shown when turned around.
const ORIENTED = { cpu: 'cpuWrong', ram: 'ramWrong' };
const REQUIRES = {
  cpu: [['board', 'needBoard']],
  cooler: [['cpu', 'needCpu']],
  ram: [['board', 'needBoard']],
  ssd: [['board', 'needBoard']],
  gpu: [['board', 'needBoard']],
  cable: [['psu', 'needPsu'], ['board', 'needBoard']],
  videoScreen: [['monitor', 'needMonitor']],
  cordTower: [['psu', 'needPsu']],
};

/** Returns null when the part fits, or the message key that explains why not. */
export function placementError(part, slot, turned, placed) {
  // Dropping the cooler on the empty processor socket is the same mistake.
  if (part === 'cooler' && slot === 'cpu') return 'needCpu';
  if (slot !== part) return 'wrongPlace';
  const missing = REQUIRES[part]?.find(([need]) => !placed.has(need));
  if (missing) return missing[1];
  return turned && ORIENTED[part] ? ORIENTED[part] : null;
}

/** First missing part among those of the given list, or null when it turns on. */
export function firstMissing(placed, parts = ORDER) {
  return POWER_CHECK.find((id) => parts.includes(id) && !placed.has(id)) ?? null;
}

export const nextStep = (placed, parts = ORDER) => parts.find((id) => !placed.has(id)) ?? null;
