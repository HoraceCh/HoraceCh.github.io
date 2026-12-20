import assert from 'node:assert/strict';
import test from 'node:test';
import { settleResultCount } from '../../src/scripts/searchResultCount.ts';

test('count settles quickly first, reaches the exact target, and never overshoots', () => {
  assert.deepEqual([0, .25, .5, .75, 1, 2].map(t => settleResultCount(0, 12, t)), [0, 7, 11, 12, 12, 12]);
  assert.deepEqual([-1, .25, .5, 1].map(t => settleResultCount(12, 0, t)), [12, 5, 2, 0]);
  assert.equal(settleResultCount(8, 8, .5), 8);
});
