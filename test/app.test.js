import test from 'node:test';
import assert from 'node:assert/strict';
import { createDOM } from './helpers/dom.js';

test('actual app handlers preserve export freshness and location context (DOM substitute)', async (t) => {
  const dom = createDOM();
  const start = Date.parse('2026-12-02T04:40:00Z'); // 10:10 Kolkata.
  let now = start;
  let clipboard = '';
  let interval;
  const time = Array.from({ length: 48 }, (_, i) => `2026-12-0${2 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
  const fixture = { timezone: 'Asia/Kolkata', current: { time: '2026-12-02T09:45' },
    hourly: { time, pm2_5: time.map(() => 70), pm10: time.map(() => 80) } };
  const replaceGlobal = (key, value) => {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else delete globalThis[key];
    });
  };
  // fetchLive also constructs a Date without arguments; keep its UTC timestamp deterministic.
  const RealDate = Date;
  replaceGlobal('Date', class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  });
  replaceGlobal('document', dom.document);
  replaceGlobal('window', dom.window);
  replaceGlobal('location', { search: '' });
  replaceGlobal('navigator', { clipboard: { writeText: async (text) => { clipboard = text; } } });
  t.mock.method(globalThis, 'setInterval', (fn) => { interval = fn; return 1; });
  t.mock.method(globalThis, 'setTimeout', () => 1);
  t.mock.method(globalThis, 'clearTimeout', () => {});
  let resolveFeed;
  t.mock.method(globalThis, 'fetch', () => new Promise((resolve) => { resolveFeed = () => resolve({ ok: true, json: async () => fixture }); }));
  await import('../js/app.js');
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

  await t.test('slow initial load keeps controls guarded and school text', async () => {
    assert.ok(dom.get('modes').children.every((b) => b.disabled));
    dom.get('school').value = 'Early Bird School';
    await dom.get('school').dispatch('input');
    resolveFeed();
    await settle();
    assert.equal(dom.get('plan').hidden, false);
    assert.match(dom.get('noticeEn').textContent, /Early Bird School/);
    assert.match(dom.get('noticeEn').textContent, /2026-12-02T04:40:00.000Z/);
    assert.match(dom.get('strip').children.find((c) => c.className.includes(' now')).textContent, /10h/);
  });

  await t.test('dismissal child instructions and summary use pickup wording', () => {
    assert.match(dom.get('hero').textContent, /Dismissal and walk home: Supervised pickup/);
    assert.match(dom.get('kids').textContent, /wait with your teacher/);
  });

  await t.test('copy recalculates both language warnings between interval ticks', async () => {
    now = start + 30 * 60000 + 1;
    assert.doesNotMatch(dom.get('noticeEn').textContent, /OUT OF DATE/);
    for (const copy of dom.copies) {
      await copy.dispatch('click');
      assert.equal(clipboard, dom.get(copy.dataset.copy).textContent);
      assert.match(clipboard, copy.dataset.copy === 'noticeEn' ? /^\*\*\* FORECAST MAY BE OUT OF DATE/ : /^\*\*\* पूर्वानुमान पुराना/);
      assert.match(clipboard, /2026-12-02T04:40:00.000Z/);
    }
  });

  await t.test('native beforeprint handler updates stale notices without a timer tick', async () => {
    now = start;
    await dom.get('school').dispatch('input');
    assert.doesNotMatch(dom.get('noticeEn').textContent, /OUT OF DATE/);
    now = start + 30 * 60000 + 1;
    await dom.window.dispatch('beforeprint');
    assert.match(dom.get('noticeEn').textContent, /^\*\*\* FORECAST MAY BE OUT OF DATE/);
    assert.match(dom.get('noticeHi').textContent, /^\*\*\* पूर्वानुमान पुराना/);
  });

  await t.test('registered clock callback updates hour and midnight labels', () => {
    now = start + 55 * 60000;
    interval();
    assert.match(dom.get('strip').children.find((c) => c.className.includes(' now')).textContent, /11h/);
    now = Date.parse('2026-12-02T18:35:00Z');
    interval();
    assert.match(dom.get('days').children[0].textContent, /\(past\)/);
    assert.match(dom.get('days').children[1].textContent, /^Today, Thu 3 Dec 2026/);
    assert.equal(dom.get('strip').children.some((c) => c.className.includes(' now')), false);
  });

  await t.test('R3: place change clears notices and exposes no previous plan to print (loading, failure)', async () => {
    now = start;
    assert.notEqual(dom.get('noticeEn').textContent, '');
    globalThis.fetch = () => new Promise(() => {}); // second place never answers
    const pending = dom.get('presets').children[1].dispatch('click');
    await settle();
    assert.equal(dom.get('plan').hidden, true);
    assert.equal(dom.get('noticeEn').textContent, '');
    assert.equal(dom.get('noticeHi').textContent, '');
    assert.equal(dom.get('kids').textContent, '');
    assert.equal(dom.get('printNone').hidden, false);
    now = start + 45 * 60000; // past the stale boundary, before any tick
    await dom.window.dispatch('beforeprint');
    assert.equal(dom.get('noticeEn').textContent, '');
    // total failure (live and cached) keeps everything empty and shows the error
    globalThis.fetch = () => Promise.reject(new Error('down'));
    await dom.get('presets').children[0].dispatch('click');
    await settle();
    assert.equal(dom.get('plan').hidden, true);
    assert.equal(dom.get('noticeEn').textContent, '');
    assert.equal(dom.get('kids').textContent, '');
    assert.equal(dom.get('printNone').hidden, false);
    assert.match(dom.get('banner').textContent, /Could not load/);
    await dom.window.dispatch('beforeprint');
    assert.equal(dom.get('noticeHi').textContent, '');
    void pending;
  });
});
