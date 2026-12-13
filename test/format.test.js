import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLevel, formatChange } from '../src/services/format.js';

test('formatLevel shows a dash for missing levels', () => {
  assert.equal(formatLevel(null), '—');
  assert.equal(formatLevel(undefined), '—');
  assert.equal(formatLevel('300-303'), '₹300-303');
  assert.equal(formatLevel(0), '₹0');
});

test('formatChange gives signed percent vs previous close', () => {
  assert.equal(formatChange(305, 295.8), '+3.11%');
  assert.equal(formatChange(219.29, 221.4), '-0.95%');
  assert.equal(formatChange(100, null), '');
});
