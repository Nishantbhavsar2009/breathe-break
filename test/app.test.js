import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SCHEDULE } from '../js/plan.js';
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

  await t.test('R4: the sample needs its same-origin file; total network failure shows no usable plan', async () => {
    const requests = [];
    globalThis.fetch = async (url) => { requests.push(String(url)); throw new Error('network disconnected'); };
    await dom.get('demoBtn').dispatch('click');
    await settle();
    assert.deepEqual(requests, ['./data/snapshots.json']);
    assert.equal(dom.get('plan').hidden, true);
    assert.equal(dom.get('noticeEn').textContent, '');
    assert.equal(dom.get('noticeHi').textContent, '');
    assert.equal(dom.get('printNone').hidden, false);
    assert.match(dom.get('banner').textContent, /Could not load/);
  });

  const inputs = () => dom.get('blocks').children.slice(0, 5).map((card) =>
    card.children.find((el) => el.className === 'time').children.find((el) => el.tagName === 'INPUT'));
  const editPE = async (value) => {
    const input = inputs()[3];
    input.value = value;
    await input.dispatch('change');
  };
  await t.test('R4: demo entry resets exploratory mode, all times, day and panel while retaining school/language', async () => {
    const snapshot = JSON.parse(readFileSync(new URL('../data/snapshots.json', import.meta.url), 'utf8'));
    globalThis.fetch = async (url) => ({ ok: true, json: async () =>
      String(url) === './data/snapshots.json' ? snapshot : fixture });
    await dom.get('cachedBtn').dispatch('click'); // return to live after the failed demo
    await settle();
    await dom.get('modes').dispatch('click', { target: dom.get('modes').children[1] });
    for (const input of inputs()) { input.value = '08:30'; await input.dispatch('change'); }
    await dom.get('days').children[1].dispatch('click');
    await dom.get('tab-kids').dispatch('click');
    await dom.get('kidLang').dispatch('click', { target: dom.get('kidLang').children[1] });
    const school = dom.get('school').value;
    await dom.get('demoBtn').dispatch('click');
    await settle();
    assert.deepEqual(inputs().map((el) => el.value), DEFAULT_SCHEDULE.map((b) => b.start));
    assert.deepEqual(dom.get('modes').children.map((b) => b.getAttribute('aria-pressed')), ['true', 'false']);
    assert.match(dom.get('ttHead').textContent, /Mon 30 Nov 2026/);
    assert.equal(dom.get('tab-notice').getAttribute('aria-selected'), 'true');
    assert.equal(dom.get('pane-notice').hidden, false);
    assert.equal(dom.get('pane-kids').hidden, true);
    assert.equal(dom.get('school').value, school);
    assert.equal(dom.get('kidLang').children[1].getAttribute('aria-pressed'), 'true');
    assert.match(dom.get('noticeEn').textContent, /^\*\*\* HISTORICAL SAMPLE/);
    assert.match(dom.get('noticeHi').textContent, /^\*\*\* ऐतिहासिक नमूना/);
    assert.match(dom.get('blocks').children[3].textContent, /index 137/);
    assert.equal(dom.get('blocks').children[3].className, 'block amber');
    await editPE('08:30');
    assert.equal(dom.get('blocks').children[3].className, 'block red');
    assert.match(dom.get('blocks').children[3].textContent, /index 361/);
    const redEn = dom.get('noticeEn').textContent;
    const redHi = dom.get('noticeHi').textContent;
    await editPE('14:00');
    assert.equal(dom.get('blocks').children[3].className, 'block amber');
    assert.notEqual(dom.get('noticeEn').textContent, redEn);
    assert.notEqual(dom.get('noticeHi').textContent, redHi);
  });

  await t.test('R4: ordinary city/source changes preserve teacher mode and timetable; repeated demo resets', async () => {
    await editPE('08:30');
    await dom.get('modes').dispatch('click', { target: dom.get('modes').children[1] });
    await dom.get('presets').children[1].dispatch('click');
    await settle();
    assert.equal(dom.get('demoBtn').getAttribute('aria-pressed'), 'false');
    assert.equal(inputs()[3].value, '08:30');
    assert.equal(dom.get('modes').children[1].getAttribute('aria-pressed'), 'true');
    await dom.get('cachedBtn').dispatch('click'); // ordinary return to live
    await settle();
    assert.equal(inputs()[3].value, '08:30');
    assert.equal(dom.get('modes').children[1].getAttribute('aria-pressed'), 'true');
    await dom.get('demoBtn').dispatch('click');
    await settle();
    assert.equal(inputs()[3].value, '14:00');
    assert.equal(dom.get('modes').children[0].getAttribute('aria-pressed'), 'true');
    assert.match(dom.get('ttHead').textContent, /Mon 30 Nov 2026/);
  });

  await t.test('R4: a late live response cannot replace a newly selected historical demo', async () => {
    let finishLive;
    globalThis.fetch = () => new Promise((resolve) => {
      finishLive = () => resolve({ ok: true, json: async () => fixture });
    });
    await dom.get('cachedBtn').dispatch('click'); // pending return-to-live request
    await settle();
    assert.equal(dom.get('plan').hidden, true);
    await dom.get('demoBtn').dispatch('click'); // saved sample is already in memory
    await settle();
    assert.equal(dom.get('plan').hidden, false);
    const notice = dom.get('noticeEn').textContent;
    finishLive();
    await settle();
    assert.equal(dom.get('noticeEn').textContent, notice);
    assert.match(notice, /^\*\*\* HISTORICAL SAMPLE/);
    assert.match(dom.get('ttHead').textContent, /Mon 30 Nov 2026/);
    assert.equal(dom.get('demoBtn').getAttribute('aria-pressed'), 'true');
  });

  // R5: geocoding responses can arrive out of order; only the latest query may render.
  const geo = (name, admin1) => ({ ok: true, json: async () => ({ results: [{ name, admin1, country: 'India', latitude: 1, longitude: 2 }] }) });
  const deferredFetch = () => {
    const pending = new Map();
    globalThis.fetch = (url) => new Promise((resolve, reject) => {
      pending.set(new URL(String(url)).searchParams.get('name'), { resolve, reject });
    });
    return pending;
  };
  const search = (query) => { dom.get('q').value = query; return dom.get('searchForm').dispatch('submit'); };
  const results = () => dom.get('results').textContent;

  await t.test('R5: a late older search response cannot replace results for a newer query', async () => {
    const pending = deferredFetch();
    const older = search('Delhi');
    const newer = search('Mumbai');
    await settle();
    pending.get('Mumbai').resolve(geo('Mumbai', 'Maharashtra'));
    await newer;
    assert.equal(results(), 'Mumbai, Maharashtra, India');
    pending.get('Delhi').resolve(geo('Delhi', 'Delhi'));
    await older;
    await settle();
    assert.equal(dom.get('q').value, 'Mumbai');
    assert.equal(results(), 'Mumbai, Maharashtra, India');
  });

  await t.test('R5: a late older search failure cannot replace results for a newer query', async () => {
    const pending = deferredFetch();
    const older = search('Delhi');
    const newer = search('Mumbai');
    await settle();
    pending.get('Mumbai').resolve(geo('Mumbai', 'Maharashtra'));
    await newer;
    pending.get('Delhi').reject(new Error('network down'));
    await older;
    await settle();
    assert.equal(results(), 'Mumbai, Maharashtra, India');
    assert.doesNotMatch(results(), /unavailable/);
  });
});
