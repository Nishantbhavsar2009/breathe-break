import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSnapshots } from '../js/data.js';

test('R3: a transient snapshot failure can be retried (rejection is not memoized)', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    if (calls === 1) throw new Error('transient');
    return { ok: true, json: async () => ({ cities: {} }) };
  });
  await assert.rejects(loadSnapshots());
  assert.deepEqual(await loadSnapshots(), { cities: {} });
  assert.equal(calls, 2);
  await loadSnapshots(); // success is cached
  assert.equal(calls, 2);
});
