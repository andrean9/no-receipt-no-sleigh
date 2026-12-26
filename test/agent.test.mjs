import { test } from 'node:test';
import assert from 'node:assert';
import { verdict, hashEntry } from '../agent.mjs';

test('full receipt knits a patch', () => {
  assert.equal(verdict({ commit_openable: true, ci_green: true, demo_live: true }).verdict, 'PATCH_KNITTED');
});
test('any missing receipt is coal, named', () => {
  const v = verdict({ commit_openable: true, ci_green: false, demo_live: false });
  assert.equal(v.verdict, 'COAL');
  assert.match(v.reason, /CI not green/);
  assert.match(v.reason, /demo not live/);
});
test('hash ignores entry_hash field', () => {
  assert.equal(hashEntry({ a: 1, entry_hash: 'x' }), hashEntry({ a: 1, entry_hash: 'y' }));
});
