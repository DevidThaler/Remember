import assert from 'node:assert/strict';
import { due } from './index.mjs';
const now = Date.now();
const r = [{ at: now - 1000 }, { at: now + 60000 }, { at: now - 2 * 864e5 }, { at: now - 5, sent: true }];
assert.deepEqual(due(r, now), [r[0]]);
console.log('server ok');
