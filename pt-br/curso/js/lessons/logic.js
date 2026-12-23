// What each redstone circuit does, apart from how it is drawn.
export const CIRCUITS = {
  craft: (a) => ({ wireA: a, lamp: a }),
  orGate: (a, b) => ({ wireA: a, wireB: b, out: a || b, lamp: a || b }),
  // A torch turns off when its block gets power.
  notGate: (a) => ({ wireA: a, torch: !a, out: !a, lamp: !a }),
  // Three torches: the middle one only lights when both side torches are off.
  andGate: (a, b) => {
    const torchA = !a;
    const torchB = !b;
    const middle = torchA || torchB;
    return { wireA: a, wireB: b, torchA, torchB, middle, torch: !middle, out: !middle, lamp: !middle };
  },
};
