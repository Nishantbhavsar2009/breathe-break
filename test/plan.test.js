import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHours, statusFor, evaluateBlock, evaluateSchedule, greenWindows, daySummary, DEFAULT_SCHEDULE, hoursForDate } from '../js/plan.js';
import { parentNotice, BLOCK_NAMES, DECISIONS } from '../js/content.js';

const mk = (pm25Fn, pm10Fn = (h) => pm25Fn(h) * 1.2) => {
  const time = [], pm2_5 = [], pm10 = [], us_aqi = [];
  for (let h = 0; h < 24; h++) {
    time.push(`2026-12-01T${String(h).padStart(2, '0')}:00`);
    pm2_5.push(pm25Fn(h)); pm10.push(pm10Fn(h)); us_aqi.push(50);
  }
  return { time, pm2_5, pm10, us_aqi };
};

test('statusFor thresholds, both modes', () => {
  assert.equal(statusFor(100), 'green');
  assert.equal(statusFor(101), 'amber');
  assert.equal(statusFor(200), 'amber');
  assert.equal(statusFor(201), 'red');
  assert.equal(statusFor(60, 'cautious'), 'amber');
  assert.equal(statusFor(50, 'cautious'), 'green');
  assert.equal(statusFor(151, 'cautious'), 'red');
  assert.equal(statusFor(null), 'unknown');
});

test('a clean day is all green; a smoggy day is all red', () => {
  const clean = buildHours(mk(() => 10));
  assert.ok(evaluateSchedule(clean, DEFAULT_SCHEDULE, 'standard').every((b) => b.status === 'green'));
  const smog = buildHours(mk(() => 200, () => 220));
  assert.ok(evaluateSchedule(smog, DEFAULT_SCHEDULE, 'standard').every((b) => b.status === 'red'));
});

test('block takes the worst overlapped hour (lunch 12:30-13:10 touches hour 13)', () => {
  // dirty only at 13:00 (window=1 so no smoothing)
  const hours = buildHours(mk((h) => (h === 13 ? 200 : 10), (h) => (h === 13 ? 220 : 12)), 1);
  const lunch = evaluateBlock(hours, { id: 'lunch', start: '12:30', minutes: 40, kind: 'recess' }, 'standard');
  assert.equal(lunch.status, 'red');
  assert.deepEqual(lunch.hours, [12, 13]);
  const recess = evaluateBlock(hours, { id: 'recess', start: '10:30', minutes: 20, kind: 'recess' }, 'standard');
  assert.equal(recess.status, 'green');
  assert.equal(recess.end, '10:50');
});

test('block ending exactly on the hour does not touch the next hour', () => {
  const hours = buildHours(mk((h) => (h === 11 ? 200 : 10), (h) => (h === 11 ? 220 : 12)), 1);
  const b = evaluateBlock(hours, { id: 'recess', start: '10:40', minutes: 20, kind: 'recess' }, 'standard');
  assert.deepEqual(b.hours, [10]);
  assert.equal(b.status, 'green');
});

test('green windows and summary', () => {
  const hours = buildHours(mk((h) => (h >= 11 && h < 14 ? 150 : 10), (h) => (h >= 11 && h < 14 ? 170 : 12)), 1);
  assert.deepEqual(greenWindows(hours, 'standard'), [{ from: 7, to: 11 }, { from: 14, to: 17 }]);
  const s = daySummary(hours, 'standard');
  assert.equal(s.status, 'red');
  assert.equal(s.greenHours, 7);
});

test('missing data yields unknown, not a crash', () => {
  const d = mk(() => null, () => null);
  const hours = buildHours(d);
  const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  assert.ok(blocks.every((b) => b.status === 'unknown'));
  assert.equal(daySummary(hours, 'standard'), null);
});

test('hoursForDate filters', () => {
  const hours = buildHours(mk(() => 10));
  assert.equal(hoursForDate(hours, '2026-12-01').length, 24);
  assert.equal(hoursForDate(hours, '2026-12-02').length, 0);
});

test('parent notice exists in English and Hindi and contains plan lines', () => {
  const hours = buildHours(mk(() => 200, () => 220));
  const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  const ctx = { school: 'Test School', dateLabel: 'Tue 1 Dec', status: 'red', aqi: 301, categoryEn: 'Very Poor', categoryHi: 'बहुत खराब', pm25: 200, blocks, cached: false };
  const en = parentNotice(ctx, 'en');
  const hi = parentNotice(ctx, 'hi');
  assert.match(en, /Test School/);
  assert.match(en, /Move indoors/);
  assert.match(hi, /अंदर/);
  assert.match(hi, /बहुत खराब/);
  assert.match(hi, /Test School/);
  for (const b of blocks) {
    assert.ok(en.includes(BLOCK_NAMES[b.id].en));
    assert.ok(hi.includes(BLOCK_NAMES[b.id].hi));
  }
  assert.ok(!/undefined|NaN/.test(en + hi));
  assert.ok(/saved older data/.test(parentNotice({ ...ctx, cached: true }, 'en')));
  for (const s of ['green', 'amber', 'red', 'unknown']) assert.ok(DECISIONS[s].en && DECISIONS[s].hi);
});
