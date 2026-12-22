// Which function draws each scene named in the course.
import * as machine from './machine.js';
import { buildScene } from './build.js';
import * as system from './system.js';
import * as internet from './internet.js';
import * as redstone from './redstone.js';

export const SCENES = {
  everything: machine.everything,
  what: machine.what,
  computers: machine.computers,
  phone: machine.phoneScene,
  tablet: machine.tabletScene,
  laptop: machine.laptopScene,
  desktop: machine.desktopScene,
  build: buildScene,
  layers: system.layers,
  systems: system.systems,
  phoneUse: system.phoneUse,
  pcUse: system.pcUse,
  compare: system.compare,
  network: internet.network,
  address: internet.address,
  danger: internet.danger,
  house: redstone.house,
  craft: redstone.craft,
  orGate: redstone.orGate,
  notGate: redstone.notGate,
  andGate: redstone.andGate,
  gates: redstone.gates,
};
