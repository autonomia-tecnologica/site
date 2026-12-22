// The whole course as one straight line of states. Each state expects exactly one
// action; nothing else moves forward. Pure data, so tests can walk it.
//
// kind: read   card with a button
//       touch  tap the thing that is pointed at
//       place  take the part to the blinking spot
//       close  button that shuts the case and stands it up
//       power  press the power button
//       build  assemble everything again without hints
//       ask    a question; only the right answer moves on
import { INSIDE, OUTSIDE, FIRST_ENDS } from './rules.js';

export const COURSES = [
  { id: 'maquina', lessons: ['tudo', 'oque', 'phone', 'tablet', 'laptop', 'desktop'] },
  { id: 'montar', lessons: ['dentro', 'fora', 'ligar', 'desafio'] },
  { id: 'sistema', lessons: ['so', 'quais', 'nocelular', 'nocomputador', 'winlinux'] },
  { id: 'internet', lessons: ['rede', 'enderecos', 'perigos'] },
  { id: 'logica', lessons: ['ligado', 'jogo', 'ou', 'nao', 'e', 'fim'] },
];

const read = (title, text, button = 'ui.next') => ({ kind: 'read', title, text, button });
const thing = (key, button) => read(`${key}.name`, `${key}.text`, button);
const intro = (base) => read(`${base}.title`, `${base}.intro`);
const touch = (target, text = 'ui.touch') => ({ kind: 'touch', target, title: 'ui.yourTurn', text });
const place = (part) => ({ kind: 'place', target: part, title: 'ui.yourTurn', text: `parts.${part}.task` });

// Introduce a scene, then each thing: touch it, read about it.
const visit = (base, ids, last = 'ui.next') => [
  intro(base),
  ...ids.flatMap((id, i) => [touch(id), thing(`${base}.${id}`, i === ids.length - 1 ? last : 'ui.next')]),
];
// One of the four computers: pick it on the desk, see it, come back.
const device = (id, spots, last) => [
  { scene: 'computers', steps: [touch(id)] },
  { scene: id, steps: visit(`machine.${id}`, spots, last) },
];

const ask = (base, id, answer, options) => ({
  kind: 'ask', title: `${base}.${id}.name`, text: `${base}.${id}.text`, wrong: `${base}.${id}.wrong`,
  answer, options,
});
const LAMP = ['ui.lampOn', 'ui.lampOff'];
// Intro, then a script of [thing to touch, what to read after it].
const script = (base, moves, ...rest) => [
  intro(base),
  ...moves.flatMap(([target, id]) => [touch(target), thing(`${base}.${id}`)]),
  ...rest,
];
const one = (scene, steps) => [{ scene, steps }];

const LESSONS = {
  tudo: [{ scene: 'everything', steps: visit('machine.everything', ['microwave', 'tv', 'router', 'game', 'card', 'watch']) }],
  oque: [{ scene: 'what', steps: visit('machine.what', ['input', 'process', 'keep', 'output']) }],
  phone: [
    { scene: 'computers', steps: [intro('machine.hub')] },
    ...device('phone', ['screen', 'power', 'volume', 'camera', 'port', 'closed', 'history'], 'ui.back'),
  ],
  tablet: device('tablet', ['screen', 'camera', 'port', 'closed'], 'ui.back'),
  laptop: device('laptop', ['lid', 'keys', 'pad', 'memory', 'storage', 'soldered'], 'ui.back'),
  desktop: device('desktop', ['monitor', 'keyboard', 'mouse', 'tower'], 'ui.next'),
  dentro: [{
    scene: 'build',
    steps: [
      read('build.intro.name', 'build.intro.text', 'ui.start'),
      ...INSIDE.flatMap((id) => [place(id), thing(`parts.${id}`)]),
      { kind: 'close', title: 'build.close.name', text: 'build.close.text', button: 'build.closeButton' },
    ],
  }],
  fora: [{ scene: 'build', steps: OUTSIDE.flatMap((id) => (FIRST_ENDS.includes(id) ? [place(id)] : [place(id), thing(`parts.${id}`)])) }],
  ligar: [{ scene: 'build', steps: [{ kind: 'power', title: 'build.ready.name', text: 'build.ready.text' }, thing('build.done')] }],
  desafio: [{
    scene: 'build',
    steps: [
      { kind: 'build', title: 'build.challenge.name', text: 'build.challenge.text' },
      thing('build.end'),
    ],
  }],
  so: one('layers', visit('os.what', ['parts', 'system', 'apps'])),
  quais: one('systems', visit('os.four', ['android', 'ios', 'windows', 'linux'])),
  nocelular: one('phoneUse', visit('os.phone', ['call', 'agenda', 'photo'])),
  nocomputador: one('pcUse', [...visit('os.pc', ['write', 'folders', 'windows']), thing('os.pc.keyboard')]),
  winlinux: one('compare', [
    ...script('os.winlinux', [['windows', 'windows'], ['linux', 'linux'], ['program', 'program'], ['translator', 'translator'], ['handheld', 'handheld']]),
    ask('os.winlinux', 'question', 1, ['os.winlinux.yes', 'os.winlinux.no']),
  ]),
  rede: one('network', visit('net.how', ['phone', 'router', 'cable', 'server'])),
  enderecos: one('address', [
    ...script('net.address', [['server', 'ip'], ['book', 'dns'], ['phone', 'visit']]),
    ask('net.address', 'question', 0, ['net.address.dnsName', 'net.address.routerName']),
  ]),
  perigos: one('danger', [
    ...visit('net.danger', ['prize', 'password', 'stranger']),
    thing('net.danger.care'),
    ask('net.danger', 'question', 1, ['net.danger.click', 'net.danger.tell']),
  ]),
  ligado: one('house', script('logic.switch', [['switch', 'on'], ['switch', 'off']])),
  jogo: one('craft', script('logic.craft', [['block', 'block'], ['dust', 'dust'], ['leverA', 'lever']])),
  ou: one('orGate', script('logic.or', [['leverA', 'a'], ['leverB', 'both'], ['leverA', 'b'], ['leverB', 'none']],
    ask('logic.or', 'question', 0, LAMP))),
  nao: one('notGate', script('logic.not', [['leverA', 'on'], ['leverA', 'off']],
    ask('logic.not', 'question', 1, LAMP))),
  e: one('andGate', script('logic.and', [['leverA', 'a'], ['leverB', 'both'], ['leverA', 'b']],
    thing('logic.and.torches'), ask('logic.and', 'question', 1, LAMP))),
  fim: one('gates', [...script('logic.end', [['chip', 'chip'], ['sign', 'python']]), read('logic.end.bye', 'logic.end.byeText', 'ui.again')]),
};

// Numbers come from the order above: course 1, lessons 1.1, 1.2...
export const STEPS = COURSES.flatMap((course, c) => course.lessons.flatMap((lesson, l) => (
  LESSONS[lesson].flatMap(({ scene, steps }) => steps.map((step) => (
    { ...step, scene, lesson, course: course.id, courseNumber: c + 1, number: `${c + 1}.${l + 1}` }
  )))
)));
