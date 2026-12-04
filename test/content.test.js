import test from 'node:test';
import assert from 'node:assert/strict';
import * as content from '../js/content.js';
import { audienceKey } from '../js/plan.js';

test('dismissal summaries and child instructions agree with supervised pickup, not play', () => {
  for (const lang of ['en', 'hi']) for (const status of ['green', 'amber', 'red', 'unknown']) {
    const block = { id: 'dismissal', kind: 'dismissal', status, start: '15:30', end: '15:50' };
    const summary = content.summaryLine([block], lang);
    assert.ok(summary.includes(content.decisionFor(block, lang)));
    const child = content.kidDecisionFor(block, lang);
    assert.ok(child.length > 0);
    assert.doesNotMatch(summary + child, /light.*play|20 minutes|हल्का खेल|20 मिनट/i);
    if (status === 'red') assert.match(child, lang === 'en' ? /inside.*teacher/i : /अंदर.*टीचर/);
  }
});

test('ordinary play periods keep their child decisions and grouped summaries', () => {
  const block = { id: 'pe', kind: 'pe', status: 'amber' };
  for (const lang of ['en', 'hi']) assert.equal(content.kidDecisionFor(block, lang), content.KID_DEC.amber[lang]);
  assert.match(content.summaryLine([block], 'en'), /Light outdoor play only.*PE \/ sports period/);
});

test('historical exported notices retain snapshot timestamp and timezone', () => {
  const ctx = { dateLabel: 'Mon 30 Nov 2026', status: 'green', blocks: [], cached: true,
    fresh: { fetchedLabel: '2026-11-30T10:00:00.000Z', timezone: 'Asia/Kolkata', stale: false } };
  for (const lang of ['en', 'hi']) {
    const notice = content.parentNotice(ctx, lang);
    assert.match(notice, /2026-11-30T10:00:00.000Z/);
    assert.match(notice, /Asia\/Kolkata/);
    assert.match(notice, lang === 'en' ? /^\*\*\* HISTORICAL SAMPLE/ : /^\*\*\* ऐतिहासिक नमूना/);
  }
});

test('R3: dismissal-only change never claims play moved (headline, notice, kids) in EN and HI', () => {
  const play = (status) => ['assembly', 'recess', 'lunch', 'pe'].map((id) => ({ id, kind: id === 'pe' ? 'pe' : id === 'assembly' ? 'assembly' : 'recess', status: 'green', start: '09:00', end: '09:20' }));
  for (const dis of ['amber', 'red', 'unknown']) {
    const blocks = [...play(), { id: 'dismissal', kind: 'dismissal', status: dis, start: '15:30', end: '15:50' }];
    assert.equal(audienceKey(blocks), 'pickup');
    for (const lang of ['en', 'hi']) {
      const notice = content.parentNotice({ dateLabel: 'Wed 2 Dec 2026', status: dis, blocks, cached: false }, lang);
      assert.doesNotMatch(notice, /moved indoors|limited|सीमित|अंदर होंगी|Some or all/);
      assert.match(notice, lang === 'en' ? /can go ahead as scheduled/ : /निर्धारित अनुसार/);
      const kid = content.KID[audienceKey(blocks)];
      assert.doesNotMatch(kid.title[lang] + kid.text[lang], /inside|indoors|गंभीर|अंदर|gentl|आराम/);
      const v = content.DAY_VERDICT[audienceKey(blocks)];
      assert.doesNotMatch(v[lang], /indoor|Limit|सीमित|अंदर/);
    }
  }
  // genuine play changes still win over a dismissal-only message
  const mixed = [...play().slice(0, 3), { id: 'pe', kind: 'pe', status: 'red', start: '14:00', end: '14:45' }, { id: 'dismissal', kind: 'dismissal', status: 'red', start: '15:30', end: '15:50' }];
  assert.equal(audienceKey(mixed), 'red');
  assert.equal(audienceKey([...play(), { id: 'dismissal', kind: 'dismissal', status: 'green' }]), 'green');
  assert.equal(audienceKey([...play().slice(0, 3), { id: 'pe', kind: 'pe', status: 'unknown' }]), 'unknown');
  assert.equal(audienceKey([]), 'unknown');
});

test('whyLine explains each colour with both sub-indices, the higher driver and the mode cut-off', async () => {
  const { whyLine } = await import('../js/content.js');
  const { buildHours, hoursForDate, evaluateBlock } = await import('../js/plan.js');
  const time = Array.from({ length: 24 }, (_, i) => `2026-11-30T${String(i).padStart(2, '0')}:00`);
  const mk = (pm25, pm10) => hoursForDate(buildHours({ time, pm2_5: time.map(() => pm25), pm10: time.map(() => pm10) }), '2026-11-30');
  const block = { id: 'recess', start: '10:30', minutes: 20, kind: 'recess' };
  const red = evaluateBlock(mk(150, 200), block, 'standard');
  assert.equal(red.status, 'red');
  const en = whyLine(red, 'standard', 'en');
  assert.match(en, /^Why red: at 10:00 .*PM2\.5 average is about 150 µg\/m³ \(index 323\).*PM10 about 200 µg\/m³ \(index 167\)/);
  assert.match(en, /PM2\.5 index 323, is above the red line of 200 \(Standard\)/);
  assert.match(whyLine(red, 'standard', 'hi'), /लाल क्यों: .*सूचकांक 323.*लाल सीमा 200/);
  const amber = evaluateBlock(mk(20, 140), block, 'cautious');
  assert.equal(amber.status, 'amber');
  assert.match(whyLine(amber, 'cautious', 'en'), /PM10 index \d+, is above the green limit of 50 but not above 150 \(Cautious\)/);
  const green = evaluateBlock(mk(10, 20), block, 'standard');
  assert.match(whyLine(green, 'standard', 'en'), /^Why green: .*within the green limit of 100/);
  const unknown = evaluateBlock(mk(10, 20).filter((x) => x.hour !== 10), block, 'standard');
  assert.equal(unknown.status, 'unknown');
  assert.match(whyLine(unknown, 'standard', 'en'), /no usable forecast for 10:00; an hour with missing data never counts as green/);
});

test('4DEC betterSlotLine and fallbackNote state the arithmetic and reason, EN + HI', () => {
  const slot = { start: '15:00', end: '15:20', status: 'amber', peakNaqi: 120 };
  assert.equal(content.betterSlotLine(slot, 'en'), 'Better slot this day: 15:00–15:20 would be Amber (worst hour index 120). Moving it changes this period on every day shown.');
  assert.match(content.betterSlotLine(slot, 'hi'), /सभी दिनों/);
  assert.match(content.betterSlotLine(slot, 'hi'), /15:00–15:20/);
  assert.match(content.betterSlotLine(slot, 'hi'), /पीला/);
  assert.match(content.betterSlotLine(slot, 'hi'), /120/);
  assert.match(content.fallbackNote({ reason: 'timeout', seconds: 8 }), /did not respond within 8 seconds/);
  assert.match(content.fallbackNote({ reason: 'unavailable' }), /could not be reached or sent unusable data/);
  assert.equal(content.fallbackNote(undefined), '');
});
