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
