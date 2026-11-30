import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHours, statusFor, evaluateBlock, evaluateSchedule, greenWindows, planSummary, validateHourly, worst, DEFAULT_SCHEDULE, hoursForDate } from '../js/plan.js';
import { parentNotice, summaryLine, BLOCK_NAMES, DECISIONS } from '../js/content.js';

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

test('green windows', () => {
  const hours = buildHours(mk((h) => (h >= 11 && h < 14 ? 150 : 10), (h) => (h >= 11 && h < 14 ? 170 : 12)), 1);
  assert.deepEqual(greenWindows(hours, 'standard'), [{ from: 7, to: 11 }, { from: 14, to: 17 }]);
});

test('missing data yields unknown, not a crash', () => {
  const d = mk(() => null, () => null);
  const hours = buildHours(d);
  const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  assert.ok(blocks.every((b) => b.status === 'unknown'));
  assert.equal(planSummary(blocks).status, 'unknown');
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
  assert.ok(/HISTORICAL SAMPLE/.test(parentNotice({ ...ctx, cached: true }, 'en')));
  for (const s of ['green', 'amber', 'red', 'unknown']) assert.ok(DECISIONS[s].en && DECISIONS[s].hi);
});

// ---- Regression tests for the Codex review (MUST FIX 1-3, 6) ----
const sched = (extra = []) => [...DEFAULT_SCHEDULE, ...extra];

test('MUST FIX 1: summary follows the scheduled periods, incl. a late edited PE slot', () => {
  // clean until 17:00, then dirty. Default PE (14:00) is green; edited PE at 17:30 is red.
  const hours = buildHours(mk((h) => (h >= 17 ? 200 : 10), (h) => (h >= 17 ? 220 : 12)), 1);
  const edited = DEFAULT_SCHEDULE.map((b) => (b.id === 'pe' ? { ...b, start: '17:30' } : b));
  const blocks = evaluateSchedule(hours, edited, 'standard');
  const sum = planSummary(blocks);
  assert.equal(blocks.find((b) => b.id === 'pe').status, 'red');
  assert.equal(sum.status, 'red'); // hero can no longer say green while a card is red
  assert.equal(sum.counts.red, 1);
});

test('MUST FIX 1: mixed plan -> notice, summary line and statuses agree (EN + HI)', () => {
  // amber only 14:00-15:00 (PE + the 14:45 end), rest red
  const hours = buildHours(mk((h) => (h === 14 ? 70 : 200), (h) => (h === 14 ? 80 : 220)), 1);
  const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  const sum = planSummary(blocks);
  assert.equal(sum.status, 'red');
  const ctx = { school: '', dateLabel: 'Mon 30 Nov 2026', status: sum.status, aqi: 100, categoryEn: 'Satisfactory', categoryHi: 'संतोषजनक', pm25: 70, blocks, cached: false };
  for (const lang of ['en', 'hi']) {
    const n = parentNotice(ctx, lang);
    for (const b of blocks) assert.ok(n.includes(`${BLOCK_NAMES[b.id][lang]} (${b.start}–${b.end}): ${DECISIONS[b.status][lang]}`), `${lang} ${b.id}`);
    assert.ok(n.includes(summaryLine(blocks, lang)));
  }
  // The old contradiction: "PE will be held indoors" while PE is amber.
  assert.ok(!/Recess and PE will be held indoors/.test(parentNotice(ctx, 'en')));
  assert.match(DECISIONS.amber.en, /then indoors for the rest/);
});

test('MUST FIX 2: missing coverage never yields green', () => {
  // (a) missing overlapped hour
  let d = mk(() => 10); d.pm2_5[13] = null;
  let hours = buildHours(d, 1);
  const lunch = evaluateBlock(hours, { id: 'lunch', start: '12:30', minutes: 40, kind: 'recess' }, 'standard');
  assert.equal(lunch.status, 'unknown'); assert.deepEqual(lunch.missingHours, [13]); assert.ok(lunch.incomplete);
  // (b) omitted timestamp
  d = mk(() => 10);
  for (const k of ['time', 'pm2_5', 'pm10', 'us_aqi']) d[k].splice(13, 1);
  hours = buildHours(d, 1);
  assert.equal(evaluateBlock(hours, { id: 'lunch', start: '12:30', minutes: 40, kind: 'recess' }, 'standard').status, 'unknown');
  // (c) missing pollutant -> unknown hour
  d = mk(() => 10); d.pm10[10] = null;
  hours = buildHours(d, 1);
  assert.equal(hours.find((x) => x.hour === 10).naqi, null);
  assert.equal(evaluateBlock(hours, { id: 'recess', start: '10:30', minutes: 20, kind: 'recess' }, 'standard').status, 'unknown');
  // (d) consecutive missing readings are not smoothed into measured values
  d = mk(() => 10); d.pm2_5[5] = null; d.pm2_5[6] = null;
  hours = buildHours(d, 3);
  assert.equal(hours.find((x) => x.hour === 5).naqi, null);
  assert.equal(hours.find((x) => x.hour === 6).naqi, null);
  // (e) unequal arrays / empty / bad timestamps rejected
  assert.throws(() => validateHourly({ time: ['2026-12-01T00:00'], pm2_5: [1, 2], pm10: [1] }));
  assert.throws(() => validateHourly({ time: [], pm2_5: [], pm10: [] }));
  assert.throws(() => validateHourly({ time: ['nope'], pm2_5: [1], pm10: [1] }));
  assert.throws(() => buildHours({ time: ['2026-12-01T00:00'], pm2_5: [1], pm10: [] }));
  // unknown outranks amber, red outranks unknown
  assert.equal(worst(['green', 'amber', 'unknown']), 'unknown');
  assert.equal(worst(['unknown', 'red']), 'red');
  // whole-day gap: summary cannot be green
  const none = buildHours(mk(() => null, () => null));
  assert.equal(planSummary(evaluateSchedule(none, DEFAULT_SCHEDULE, 'standard')).status, 'unknown');
});

test('MUST FIX 3: output never claims official AQI or WHO multiple', () => {
  const hours = buildHours(mk(() => 200, () => 220));
  const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  const ctx = { school: 'S', dateLabel: 'Tue 1 Dec 2026', status: 'red', aqi: 301, categoryEn: 'Very Poor', categoryHi: 'बहुत खराब', pm25: 200, blocks, cached: false };
  const en = parentNotice(ctx, 'en'); const hi = parentNotice(ctx, 'hi');
  assert.ok(!/NAQI/.test(en + hi));
  assert.match(en, /indicative/i); assert.match(en, /not a school sensor and not the official AQI/);
  assert.match(hi, /आधिकारिक AQI/);
  assert.match(en, /teachers should review/);
});

test('MUST FIX 6: notices name the selected date; cached notice is marked historical', () => {
  const hours = buildHours(mk(() => 10));
  const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  const ctx = { school: '', dateLabel: 'Tue 1 Dec 2026', status: 'green', aqi: 20, categoryEn: 'Good', categoryHi: 'अच्छी', pm25: 10, blocks, cached: false };
  const en = parentNotice(ctx, 'en'); const hi = parentNotice(ctx, 'hi');
  assert.match(en, /Plan for Tue 1 Dec 2026:/); assert.match(hi, /Tue 1 Dec 2026 की योजना:/);
  assert.ok(!/Today's plan|आज की योजना/.test(en + hi));
  const c = parentNotice({ ...ctx, cached: true }, 'en');
  assert.ok(c.startsWith('*** HISTORICAL SAMPLE: NOT FOR CURRENT DECISIONS ***'));
  assert.match(parentNotice({ ...ctx, cached: true }, 'hi'), /ऐतिहासिक नमूना/);
});
