import test from 'node:test';
import assert from 'node:assert/strict';
import { createDOM } from './helpers/dom.js';

// 4 Dec review: a "Move to HH:MM" button must not move a period into the past after the clock
// moves on, and an unusable timezone must disable suggestions on live data (no past guard).
test('better-slot button with a fake clock and a bad timezone (DOM substitute)', async (t) => {
  const dom = createDOM();
  const start = Date.parse('2026-12-02T04:31:00Z'); // 10:01 Kolkata
  let now = start;
  let interval;
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-0${2 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  // Clean air 09:00-11:59, smoggy otherwise. With the 3-hour trailing mean only 11:00 is green
  // (10:00 is amber), so red PE (14:00) can move to 11:00-11:45 or, nearer 14:00, 11:15-12:00.
  const level = (t) => (+t.slice(11, 13) >= 9 && +t.slice(11, 13) <= 11 ? 10 : 200);
  let timezone = 'Asia/Kolkata';
  const fixture = () => ({ timezone, current: { time: '2026-12-02T10:00' },
    hourly: { time, pm2_5: time.map(level), pm10: time.map(level) } });
  const replaceGlobal = (key, value) => {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  };
  const RealDate = Date;
  replaceGlobal('Date', class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  });
  replaceGlobal('document', dom.document);
  replaceGlobal('window', dom.window);
  replaceGlobal('location', { search: '' });
  replaceGlobal('navigator', { clipboard: { writeText: async () => {} } });
  t.mock.method(globalThis, 'setInterval', (fn) => { interval = fn; return 1; });
  t.mock.method(globalThis, 'setTimeout', () => 1);
  t.mock.method(globalThis, 'clearTimeout', () => {});
  t.mock.method(globalThis, 'fetch', async () => ({ ok: true, json: async () => fixture() }));
  await import('../js/app.js');
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const find = (el, pred) => (pred(el) ? el : (el.children ?? []).map((c) => find(c, pred)).find(Boolean));
  const moveButton = (id) => find(dom.get('blocks'), (el) => el.dataset?.move === id);
  const peStart = () => find(dom.get('blocks').children[3], (el) => el.tagName === 'INPUT').value;
  await settle();

  await t.test('at 10:01 red PE is offered 11:15', () => {
    assert.equal(dom.get('plan').hidden, false);
    assert.equal(moveButton('pe')?.textContent, 'Move to 11:15');
  });

  await t.test('a stale button (clock now 11:20, no tick yet) refuses and re-renders', async () => {
    const stale = moveButton('pe');
    now = start + 79 * 60000; // 11:20
    await stale.dispatch('click');
    assert.equal(peStart(), '14:00');
    assert.match(dom.get('announce').textContent, /no longer available/);
    assert.notEqual(moveButton('pe')?.textContent, 'Move to 11:15');
  });

  await t.test('the clock tick refreshes suggestions within the hour (quarter-hour signature)', async () => {
    now = start;
    interval();
    assert.equal(moveButton('pe')?.textContent, 'Move to 11:15');
    now = start + 44 * 60000; // 10:45: 11:00 and 11:15 are still ahead
    interval();
    assert.equal(moveButton('pe')?.textContent, 'Move to 11:15');
    now = start + 75 * 60000; // 11:16: 11:15 has passed; tick alone must drop it
    interval();
    assert.notEqual(moveButton('pe')?.textContent, 'Move to 11:15');
  });

  await t.test('a valid move is applied and announced as applying to all days', async () => {
    now = start;
    interval();
    await moveButton('pe').dispatch('click');
    assert.equal(peStart(), '11:15');
    assert.match(dom.get('announce').textContent, /PE \/ sports period moved to 11:15 on every day shown: Green/);
  });

  await t.test('live data with an unusable timezone gets no suggestions at all', async () => {
    timezone = 'Not/A_Zone';
    await dom.get('presets').children[1].dispatch('click');
    await settle();
    assert.equal(dom.get('plan').hidden, false);
    assert.equal(['assembly', 'recess', 'lunch', 'pe'].some((id) => moveButton(id)), false);
  });
});
