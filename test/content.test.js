import test from 'node:test';
import assert from 'node:assert/strict';
import * as content from '../js/content.js';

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
