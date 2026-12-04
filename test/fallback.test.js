import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPlace, LIVE_TIMEOUT_MS } from '../js/data.js';
// Separate file: data.js memoizes the snapshot per process.

// 4 Dec: a preset that falls back to the saved sample must say why (timeout vs unreachable).
test('4DEC: live timeout falls back to the saved sample and records the reason', async (t) => {
  const snap = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/snapshots.json', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (String(url).includes('air-quality-api')) {
      const err = new Error('aborted'); err.name = 'AbortError'; throw err;
    }
    return { ok: true, json: async () => snap };
  });
  const r = await loadPlace({ id: 'delhi', lat: 28.6, lon: 77.2 });
  assert.equal(r.source, 'cached');
  assert.deepEqual(r.fallback, { reason: 'timeout', seconds: LIVE_TIMEOUT_MS / 1000 });
});

test('4DEC: live HTTP failure falls back with reason "unavailable"; explicit sample mode has no fallback reason', async (t) => {
  const snap = JSON.parse((await import('node:fs')).readFileSync(new URL('../data/snapshots.json', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async (url) => (String(url).includes('air-quality-api')
    ? { ok: false, status: 503, json: async () => ({}) }
    : { ok: true, json: async () => snap }));
  const r = await loadPlace({ id: 'delhi', lat: 28.6, lon: 77.2 });
  assert.equal(r.fallback.reason, 'unavailable');
  const forced = await loadPlace({ id: 'delhi', lat: 28.6, lon: 77.2 }, { forceCached: true });
  assert.equal(forced.fallback, undefined);
});
