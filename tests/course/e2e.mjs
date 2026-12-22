// Takes the whole course in headless Chromium the way a learner would, one state at a time.
// Usage: node tests/course/e2e.mjs <output dir> [WxH] [course address]   (needs `npm run dev` running)
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';

const out = process.argv[2];
const BASE = process.argv[4] ?? 'http://127.0.0.1:8000/pt-br/curso/';
const [W, H] = (process.argv[3] ?? '1366x768').split('x').map(Number);
const chrome = spawn('chromium', ['--headless=new', `--user-data-dir=${mkdtempSync(`${out}/prof-`)}`, '--password-store=basic',
  '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-port=9337', 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => chrome.kill());
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let target;
for (let i = 0; i < 50 && !target; i++) {
  await sleep(200);
  try { target = (await (await fetch('http://127.0.0.1:9337/json')).json()).find((p) => p.type === 'page'); } catch {}
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => { ws.onopen = r; });
let n = 0;
let failures = 0;
const waiting = new Map();
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) waiting.get(m.id)(m);
  else if (m.method === 'Runtime.exceptionThrown') { failures++; console.log('EXCEPTION', m.params.exceptionDetails.exception?.description); }
  else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') { failures++; console.log('LOG', m.params.entry.text, m.params.entry.url); }
};
const send = (method, params = {}) => new Promise((r) => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.result.value;
const shot = async (name) => writeFileSync(`${out}/${name}-${W}.png`, Buffer.from((await send('Page.captureScreenshot')).result.data, 'base64'));
const mouse = (type, p, buttons) => send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons, clickCount: 1 });
const tap = async (p) => { await mouse('mousePressed', p, 1); await mouse('mouseReleased', p, 0); await sleep(500); };
const drag = async (a, b) => {
  await mouse('mousePressed', a, 1);
  for (let i = 1; i <= 6; i++) await mouse('mouseMoved', { x: a.x + ((b.x - a.x) * i) / 6, y: a.y + ((b.y - a.y) * i) / 6 }, 1);
  await mouse('mouseReleased', b, 0);
  await sleep(500);
};
const click = async (label) => {
  const ok = await ev(`(() => { const b = [...document.querySelectorAll('button')].find((e) => e.textContent === ${JSON.stringify(label)} && e.getClientRects().length); b?.click(); return !!b; })()`);
  if (!ok) { failures++; console.log('no button', label); }
  await sleep(600);
};
await send('Runtime.enable');
await send('Log.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `${BASE}?test` });
await sleep(3500);

const state = () => ev('curso.state()');
const check = (ok, what) => { if (!ok) { failures++; console.log('failed:', what); } };
const press = (selector) => ev(`document.querySelector('${selector}').click()`);
const moved = async (from, what) => {
  await sleep(350);
  const now = (await state()).index;
  if (now === from) { console.log('stuck at', from, what, await ev(`document.querySelector('#toast').textContent`)); throw new Error('stuck'); }
};
const fit = async (id) => {
  if (id === 'cpu' || id === 'ram') await ev(`[...document.querySelectorAll('.tag button')].find((b) => !b.hidden && b.parentElement.firstChild.textContent === ${JSON.stringify(id === 'cpu' ? 'Processador' : 'Memória')})?.click()`);
  await drag(await ev(`curso.item('${id}')`), await ev(`curso.slot('${id}')`));
};

check(await ev(`document.querySelector('#menu').hidden`), 'the learner must not see the guide');
const seen = new Set();
let previous = null;
const kinds = {};
for (;;) {
  const s = await state();
  if (!seen.has(s.number)) { seen.add(s.number); await shot(`aula-${s.number}`); }
  kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
  if (['videoTower', 'cordWall'].includes(s.target) && s.kind === 'place') await shot(`cabo-${s.target}`);
  if (s.kind === 'touch' && ['tv', 'phone', 'mouse'].includes(s.target)) await shot(`brilho-${s.target}`);
  if (s.title === 'logic.end.bye') break;
  if (s.lesson !== previous?.lesson && previous) await shot(`saida-${previous.number}`);
  previous = s;
  if (s.kind === 'ask') {
    await press(`#actions button[data-option="${1 - s.answer}"]`);
    check((await state()).index === s.index, `wrong answer moved on at ${s.index}`);
    await press(`#actions button[data-option="${s.answer}"]`);
  } else if (s.kind === 'read' || s.kind === 'close') {
    if (/^(os|net|logic)\./.test(s.title)) { await sleep(900); await shot(`ver-${s.number}-${s.index}`); }
    await press('#actions button.main');
    if (s.kind === 'close') await sleep(1800);
  } else if (s.kind === 'touch') {
    // Nothing but the pointed thing moves the course forward.
    await ev(`document.querySelector('#where').click()`);
    check((await state()).index === s.index, `skipped ${s.index}`);
    await sleep(150);
    await tap(await ev(`curso.item('${s.target}')`));
  } else if (s.kind === 'place') {
    await fit(s.target);
  } else if (s.kind === 'power') {
    await press('#footer');
  } else {
    await press('#footer');
    check((await state()).index === s.index, 'empty case turned on');
    for (let todo = await ev('curso.missing()'); todo.length; todo = await ev('curso.missing()')) await fit(todo[0]);
    await press('#actions button.main');
    await sleep(1800);
    for (let todo = await ev('curso.missing()'); todo.length; todo = await ev('curso.missing()')) await fit(todo[0]);
    await press('#footer');
  }
  await moved(s.index, `${s.number} ${s.kind} ${s.target ?? ''}`);
}
await shot('fim');
console.log('lessons', [...seen].join(' '), JSON.stringify(kinds));

// Reloading keeps the place; the evaluator gets the guide.
await send('Page.navigate', { url: `${BASE}?test&avaliar` });
await sleep(3000);
check((await state()).title === 'logic.end.bye', 'progress after reload');
await press('#menu');
await shot('guia');
await ev(`[...document.querySelectorAll('#guide button')].find((b) => b.textContent.startsWith('2.2')).click()`);
await sleep(800);
check((await state()).number === '2.2', 'guide jump');

console.log(failures ? `FAILURES ${failures}` : 'OK');
ws.close();
chrome.kill();
process.exit(failures ? 1 : 0);
