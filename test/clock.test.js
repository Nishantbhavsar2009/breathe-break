import test from 'node:test';
import assert from 'node:assert/strict';
import { localNow, relativeDay, tickSignature } from '../js/clock.js';

test('location clock uses timezone and real time, independent of API sampling lag', () => {
  const now = Date.parse('2026-12-02T04:30:00Z');
  const result = { source: 'live', timezone: 'Asia/Kolkata', fetchedAtMs: now - 2000, current: { time: '2026-12-02T09:45' } };
  assert.deepEqual(localNow(result, now), { date: '2026-12-02', hour: 10, minute: 0 });
  assert.deepEqual(localNow({ ...result, current: undefined }, now), localNow(result, now));
  assert.equal(relativeDay(result, '2026-12-02', now), 'Today');
  assert.notEqual(tickSignature(result, now), tickSignature(result, now + 3600000));
});

test('location clock crosses midnight and daylight saving using the actual zone', () => {
  const india = { source: 'live', timezone: 'Asia/Kolkata' };
  assert.deepEqual(localNow(india, Date.parse('2026-12-02T18:30:00Z')), { date: '2026-12-03', hour: 0, minute: 0 });
  assert.equal(relativeDay(india, '2026-12-02', Date.parse('2026-12-02T18:30:00Z')), 'Past');
  const ny = { timezone: 'America/New_York' };
  assert.equal(localNow(ny, Date.parse('2026-03-08T06:59:00Z')).hour, 1);
  assert.equal(localNow(ny, Date.parse('2026-03-08T07:00:00Z')).hour, 3);
  assert.equal(localNow({ timezone: 'invalid' }, Date.now()), null);
  assert.equal(localNow({}, Date.now()), null);
  assert.equal(localNow(india, NaN), null);
});

test('4DEC: live signature changes each quarter hour (better-slot suggestions depend on minutes)', () => {
  const live = { source: 'live', timezone: 'Asia/Kolkata', fetchedAtMs: Date.parse('2026-12-02T04:31:00Z') };
  const at = (hhmmUtc) => Date.parse(`2026-12-02T${hhmmUtc}:00Z`);
  assert.equal(tickSignature(live, at('04:31')), tickSignature(live, at('04:44'))); // 10:01 and 10:14
  assert.notEqual(tickSignature(live, at('04:44')), tickSignature(live, at('04:46'))); // 10:14 -> 10:16
  const cached = { source: 'cached', timezone: 'Asia/Kolkata' };
  assert.equal(tickSignature(cached, at('04:31')), tickSignature(cached, at('04:46')));
});
