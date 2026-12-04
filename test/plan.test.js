import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHours, statusFor, evaluateBlock, evaluateSchedule, greenWindows, planSummary, validateHourly, worst, DEFAULT_SCHEDULE, hoursForDate } from '../js/plan.js';
import { parentNotice, summaryLine, decisionFor, BLOCK_NAMES, DECISIONS, KID, KID_SAMPLE, KID_FACTS } from '../js/content.js';
import { localNow, isStale, relativeDay, tickSignature, STALE_MS } from '../js/clock.js';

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
    for (const b of blocks) assert.ok(n.includes(`${BLOCK_NAMES[b.id][lang]} (${b.start}–${b.end}): ${decisionFor(b, lang)}`), `${lang} ${b.id}`);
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
  assert.ok(!/Today's plan|आज/.test(en + hi));
  const c = parentNotice({ ...ctx, cached: true }, 'en');
  assert.ok(c.startsWith('*** HISTORICAL SAMPLE: NOT FOR CURRENT DECISIONS ***'));
  assert.match(parentNotice({ ...ctx, cached: true }, 'hi'), /ऐतिहासिक नमूना/);
});

// ---- Round 2 regressions ----
test('R2 MUST FIX 1: no notice or kids copy calls the selected date "today" (all statuses, EN + HI, cached and live)', () => {
  const states = { green: 10, amber: 70, red: 200, unknown: null };
  for (const [st, v] of Object.entries(states)) {
    const hours = buildHours(mk(() => v, () => (v === null ? null : v * 1.1)));
    const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
    const sum = planSummary(blocks);
    assert.equal(sum.status, st);
    for (const cached of [false, true]) {
      const ctx = { school: '', dateLabel: 'Wed 2 Dec 2026', status: sum.status, aqi: 100, categoryEn: 'Moderate', categoryHi: 'मध्यम', pm25: v ?? 0, blocks, cached, fresh: cached ? null : { fetchedLabel: '10:00 AM', timezone: 'Asia/Kolkata', stale: false } };
      for (const lang of ['en', 'hi']) {
        const text = parentNotice(ctx, lang);
        assert.ok(!/\btoday\b|आज/i.test(text), `${lang}/${st}/${cached}: ${text}`);
      }
    }
    for (const lang of ['en', 'hi']) {
      const kid = KID[sum.status];
      assert.ok(!/\btoday\b|आज/i.test(kid.title[lang] + kid.text[lang] + KID_SAMPLE[lang]), `kid ${lang}/${st}`);
    }
  }
  for (const f of KID_FACTS) assert.ok(!/\btoday\b|आज/i.test(f.q.en + f.a.en + f.q.hi + f.a.hi));
});

test('averaging policy permits disclosed startup windows and one earlier gap, requiring current data', () => {
  const data = mk(() => 30, () => 40);
  data.pm2_5[0] = null;
  const hours = buildHours(data);
  assert.equal(hours[0].naqi, null);
  assert.equal(hours[1].pm25, 30); // One current sample of two available at series start.
  assert.equal(hours[2].pm25, 30); // Two valid samples of a full three-hour window.
  const gaps = mk(() => 30, () => 40);
  gaps.pm2_5[8] = null;
  gaps.pm2_5[9] = null;
  const incomplete = buildHours(gaps);
  assert.equal(incomplete[9].naqi, null); // Current value is required.
  assert.equal(incomplete[10].naqi, null); // Only one of three is valid.
  assert.equal(incomplete[11].pm25, 30); // Two of three are sufficient again.
});

test('supplied historical Delhi demo has a reproducible PE edit and bilingual notice change', () => {
  const snapshot = JSON.parse(readFileSync(new URL('../data/snapshots.json', import.meta.url), 'utf8'));
  const hours = hoursForDate(buildHours(snapshot.cities.delhi.hourly), '2026-11-30');
  const before = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  assert.deepEqual(before.map((b) => b.status), ['red', 'red', 'red', 'amber', 'amber']);
  const edited = DEFAULT_SCHEDULE.map((b) => b.id === 'pe' ? { ...b, start: '08:30' } : b);
  const after = evaluateSchedule(hours, edited, 'standard');
  assert.equal(after.find((b) => b.id === 'pe').status, 'red');
  const ctx = { dateLabel: 'Mon 30 Nov 2026', cached: true, status: 'red', fresh: { fetchedLabel: snapshot.generatedAt, timezone: 'Asia/Kolkata', stale: false } };
  for (const lang of ['en', 'hi']) {
    const oldNotice = parentNotice({ ...ctx, blocks: before }, lang);
    const newNotice = parentNotice({ ...ctx, blocks: after }, lang);
    assert.notEqual(oldNotice, newNotice);
    const pe = after.find((b) => b.id === 'pe');
    assert.ok(newNotice.split('\n').includes(`• ${BLOCK_NAMES.pe[lang]} (08:30–09:15): ${decisionFor(pe, lang)}`));
    assert.match(newNotice, /2026-11-30T18:46:29.118Z/);
    assert.match(newNotice, lang === 'en' ? /^\*\*\* HISTORICAL SAMPLE/ : /^\*\*\* ऐतिहासिक नमूना/);
  }
});

test('R2 MUST FIX 2: running clock, staleness and notice export warning', () => {
  const fetchedAtMs = Date.parse('2026-12-01T04:40:00Z');
  const res = { source: 'live', timezone: 'Asia/Kolkata', fetchedAtMs, current: { time: '2026-12-01T10:10' } };
  assert.deepEqual(localNow(res, fetchedAtMs), { date: '2026-12-01', hour: 10, minute: 10 });
  assert.equal(localNow(res, fetchedAtMs + 45 * 60000).hour, 10); // 10:55
  assert.equal(localNow(res, fetchedAtMs + 50 * 60000).hour, 11); // 11:00 crossing
  assert.equal(localNow(res, fetchedAtMs + 14 * 3600000).date, '2026-12-02'); // midnight crossing
  assert.equal(isStale(res, fetchedAtMs + STALE_MS), false);
  assert.equal(isStale(res, fetchedAtMs + STALE_MS + 1), true);
  assert.equal(isStale({ ...res, source: 'cached' }, 1e12), false);
  assert.equal(relativeDay(res, '2026-12-01', fetchedAtMs), 'Today');
  assert.equal(relativeDay(res, '2026-12-02', fetchedAtMs), 'Tomorrow');
  assert.equal(relativeDay(res, '2026-12-02', fetchedAtMs + 14 * 3600000), 'Today');
  assert.equal(relativeDay(res, '2026-12-01', fetchedAtMs + 14 * 3600000), 'Past');
  assert.equal(relativeDay({ ...res, source: 'cached' }, '2026-12-01', fetchedAtMs), null);
  assert.equal(localNow({ source: 'live', fetchedAtMs: 1, current: {} }, 5), null);
  assert.notEqual(tickSignature(res, fetchedAtMs), tickSignature(res, fetchedAtMs + 50 * 60000)); // hour change
  assert.notEqual(tickSignature(res, fetchedAtMs), tickSignature(res, fetchedAtMs + STALE_MS + 1)); // stale change
  assert.equal(tickSignature(res, fetchedAtMs), tickSignature(res, fetchedAtMs + 60000)); // nothing changed
  const hours = buildHours(mk(() => 10));
  const blocks = evaluateSchedule(hours, DEFAULT_SCHEDULE, 'standard');
  const base = { school: '', dateLabel: 'Tue 1 Dec 2026', status: 'green', aqi: 20, categoryEn: 'Good', categoryHi: 'अच्छी', pm25: 10, blocks, cached: false };
  const fresh = parentNotice({ ...base, fresh: { fetchedLabel: '10:10 AM', timezone: 'Asia/Kolkata', stale: false } }, 'en');
  assert.match(fresh, /Forecast source: live, fetched 10:10 AM .* Asia\/Kolkata/);
  assert.ok(!/OUT OF DATE/.test(fresh));
  for (const lang of ['en', 'hi']) {
    const stale = parentNotice({ ...base, fresh: { fetchedLabel: '10:10 AM', timezone: 'Asia/Kolkata', stale: true } }, lang);
    assert.match(stale, lang === 'en' ? /^\*\*\* FORECAST MAY BE OUT OF DATE/ : /^\*\*\* पूर्वानुमान पुराना/);
    assert.match(stale, /10:10 AM/);
  }
});

test('R2 MUST FIX 3: invalid concentrations never produce a supported green', () => {
  // negative PM2.5 with a clean PM10
  let d = mk(() => 10); d.pm2_5[10] = -100;
  let hours = buildHours(d, 1);
  assert.equal(hours.find((x) => x.hour === 10).naqi, null);
  assert.equal(evaluateBlock(hours, { id: 'recess', start: '10:30', minutes: 20, kind: 'recess' }, 'standard').status, 'unknown');
  // negative PM10 with a clean PM2.5
  d = mk(() => 10); d.pm10[10] = -5;
  hours = buildHours(d, 1);
  assert.equal(hours.find((x) => x.hour === 10).naqi, null);
  // a negative outlier inside an otherwise high 3-hour window must not drag the mean down
  d = mk(() => 200, () => 220); d.pm2_5[11] = -400;
  hours = buildHours(d, 3);
  const h12 = hours.find((x) => x.hour === 12);
  assert.equal(h12.pm25, 200); // mean of the two valid values only
  assert.equal(statusFor(h12.naqi), 'red');
  // current hour negative -> unknown even if window neighbours are fine
  assert.equal(hours.find((x) => x.hour === 11).naqi, null);
  // non-numeric strings and NaN are treated as missing
  d = mk(() => 10); d.pm2_5[9] = 'abc'; d.pm10[8] = NaN;
  hours = buildHours(d, 1);
  assert.equal(hours.find((x) => x.hour === 9).naqi, null);
  assert.equal(hours.find((x) => x.hour === 8).naqi, null);
  // preserved: null / omitted cases still unknown
  d = mk(() => 10); d.pm2_5[13] = null;
  assert.equal(buildHours(d, 1).find((x) => x.hour === 13).naqi, null);
});

test('R2 SHOULD FIX: timestamp validation and dismissal wording', () => {
  const ok = { time: ['2026-12-01T00:00', '2026-12-01T01:00'], pm2_5: [1, 1], pm10: [1, 1] };
  assert.doesNotThrow(() => validateHourly(ok));
  for (const bad of [['2026-12-01T00:30', '2026-12-01T01:30'], ['2026-13-01T00:00', '2026-13-01T01:00'], ['2026-02-30T00:00', '2026-02-30T01:00'], ['2026-12-01T01:00', '2026-12-01T00:00'], ['2026-12-01T00:00', '2026-12-01T00:00'], ['2026-12-01T24:00', '2026-12-02T01:00']]) {
    assert.throws(() => validateHourly({ time: bad, pm2_5: [1, 1], pm10: [1, 1] }), bad.join());
  }
  const dis = { id: 'dismissal', kind: 'dismissal', start: '15:30', end: '15:50' };
  for (const st of ['green', 'amber', 'red', 'unknown']) for (const l of ['en', 'hi']) assert.ok(decisionFor({ ...dis, status: st }, l));
  assert.match(decisionFor({ ...dis, status: 'red' }, 'en'), /school decides transport/);
  assert.match(decisionFor({ ...dis, status: 'amber' }, 'en'), /Supervised pickup/);
  assert.equal(decisionFor({ id: 'pe', kind: 'pe', status: 'red' }, 'en'), DECISIONS.red.en);
});

// 4 Dec: "better slot" suggestion. Arithmetic only: uses the same thresholds as the cards.
import { betterSlot } from '../js/plan.js';
const dayFrom = (byHour) => Array.from({ length: 24 }, (_, hour) => ({ hour, naqi: byHour(hour) }));
const SCHED = DEFAULT_SCHEDULE.map((b) => ({ ...b }));
const blockOf = (day, id, sched = SCHED) => evaluateBlock(day, sched.find((b) => b.id === id), 'standard');

test('4DEC betterSlot: red PE gets the lowest-index free slot that improves its colour', () => {
  // red all day except 09:00 (amber 150) and 11:00 (green 80)
  const day = dayFrom((h) => (h === 11 ? 80 : h === 9 ? 150 : 300));
  const pe = blockOf(day, 'pe');
  assert.equal(pe.status, 'red');
  const s = betterSlot(day, pe, SCHED, 'standard');
  assert.deepEqual({ start: s.start, end: s.end, status: s.status, peakNaqi: s.peakNaqi }, { start: '11:15', end: '12:00', status: 'green', peakNaqi: 80 }); // 11:15 ties 11:00 on index, is closer to 14:00
});

test('4DEC betterSlot: never overlaps another period and never ends after 16:00', () => {
  // 12:00 is green but lunch (12:30) leaves no 45-minute gap; 16:00 is green but too late; 09:00 is amber.
  const day = dayFrom((h) => (h === 12 || h === 16 ? 40 : h === 9 ? 150 : 300));
  const s = betterSlot(day, blockOf(day, 'pe'), SCHED, 'standard');
  assert.equal(s.start, '09:15'); // 09:15-10:00 stays inside the amber hour
  assert.equal(s.status, 'amber');
  const toM = (x) => +x.slice(0, 2) * 60 + +x.slice(3);
  for (const o of SCHED.filter((b) => b.id !== 'pe')) {
    assert.ok(toM(s.end) <= toM(o.start) || toM(s.start) >= toM(o.start) + o.minutes, `overlaps ${o.id}`);
  }
});

test('4DEC betterSlot: no suggestion when nothing improves, for green periods, assembly or dismissal', () => {
  const allRed = dayFrom(() => 300);
  assert.equal(betterSlot(allRed, blockOf(allRed, 'pe'), SCHED, 'standard'), null);
  const clean = dayFrom(() => 40);
  assert.equal(betterSlot(clean, blockOf(clean, 'pe'), SCHED, 'standard'), null);
  const mixed = dayFrom((h) => (h === 11 ? 40 : 300));
  assert.equal(betterSlot(mixed, blockOf(mixed, 'assembly'), SCHED, 'standard'), null);
  assert.equal(betterSlot(mixed, blockOf(mixed, 'dismissal'), SCHED, 'standard'), null);
});

test('4DEC betterSlot: missing forecast hours never count as an improvement', () => {
  const day = dayFrom((h) => (h === 11 ? null : 300));
  assert.equal(betterSlot(day, blockOf(day, 'pe'), SCHED, 'standard'), null);
});

test('4DEC betterSlot: respects notBefore (no suggestions in the past) and the Cautious thresholds', () => {
  const day = dayFrom((h) => (h === 9 ? 40 : h === 11 ? 120 : 300));
  const pe = blockOf(day, 'pe');
  assert.equal(betterSlot(day, pe, SCHED, 'standard').start, '09:15');
  assert.equal(betterSlot(day, pe, SCHED, 'standard', { notBefore: '09:20' }).start, '11:15');
  // Cautious: 120 is amber (<=150); still better than red
  const c = betterSlot(day, evaluateBlock(day, SCHED.find((b) => b.id === 'pe'), 'cautious'), SCHED, 'cautious', { notBefore: '09:20' });
  assert.equal(c.status, 'amber');
});

test('4DEC betterSlot: ties on index go to the start closest to the current one', () => {
  const day = dayFrom((h) => (h === 9 || h === 11 ? 80 : 300));
  // 09:15 and 11:15 both give index 80; 11:15 is nearer the current 14:00 start
  assert.equal(betterSlot(day, blockOf(day, 'pe'), SCHED, 'standard').start, '11:15');
});

test('4DEC betterSlot: saved Delhi demo sample suggests a real amber slot for red short recess', async () => {
  const { readFileSync } = await import('node:fs');
  const snap = JSON.parse(readFileSync(new URL('../data/snapshots.json', import.meta.url)));
  const hours = buildHours(snap.cities.delhi.hourly);
  const day = hoursForDate(hours, hours[0].date);
  const recess = evaluateBlock(day, SCHED.find((b) => b.id === 'recess'), 'standard');
  assert.equal(recess.status, 'red');
  const s = betterSlot(day, recess, SCHED, 'standard');
  assert.equal(s.status, 'amber');
  assert.equal(evaluateBlock(day, { ...SCHED.find((b) => b.id === 'recess'), start: s.start }, 'standard').peakNaqi, s.peakNaqi);
});

test('4DEC betterSlot: never before assembly ends or after dismissal starts', () => {
  // only 07:00 is green: before assembly (08:00-08:20) ends, so no suggestion
  const early = dayFrom((h) => (h === 7 ? 40 : 300));
  assert.equal(betterSlot(early, blockOf(early, 'recess'), SCHED, 'standard'), null);
  // dismissal moved to 15:00; 15:xx is green but after dismissal starts, so no suggestion
  const sched = SCHED.map((b) => (b.id === 'dismissal' ? { ...b, start: '15:00' } : b));
  const late = dayFrom((h) => (h === 15 ? 40 : 300));
  assert.equal(betterSlot(late, blockOf(late, 'recess', sched), sched, 'standard'), null);
  // 08:30 is the first start after assembly ends at 08:20 (15-minute grid)
  const eight = dayFrom((h) => (h === 8 ? 40 : 300));
  assert.equal(betterSlot(eight, blockOf(eight, 'recess'), SCHED, 'standard').start, '08:30');
});
