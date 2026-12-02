import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeRule, dueDates, nextAfter, occurrence } from './recurrence.ts';

test('monthly on the same day clamps to short months', () => {
  const r = { every: 'month', on: 'day' } as const;
  assert.deepEqual([0, 1, 2, 3].map((k) => occurrence(r, '2026-01-31', k)), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  assert.equal(nextAfter(r, '2026-01-31', '2026-02-28'), '2026-03-31');
});

test('monthly on the nth weekday, and the last weekday', () => {
  const r = { every: 'month', on: 'weekday' } as const;
  // 2026-11-10 is the second Tuesday of November 2026.
  assert.equal(occurrence(r, '2026-11-10', 1), '2026-12-08');
  assert.equal(occurrence(r, '2026-11-10', 2), '2027-01-12');
  // 2026-11-24 is the fourth Tuesday; 2026-10-30 is the fifth Friday, so it repeats on the last Friday.
  assert.equal(occurrence(r, '2026-11-24', 1), '2026-12-22');
  assert.equal(occurrence(r, '2026-10-30', 1), '2026-11-27');
  assert.equal(occurrence(r, '2026-10-30', 3), '2027-01-29');
  assert.equal(describeRule(r, '2026-10-30'), 'Monthly on the last Friday');
  assert.equal(describeRule(r, '2026-11-10'), 'Monthly on the second Tuesday');
});

test('last day of month and yearly with leap days', () => {
  assert.equal(occurrence({ every: 'month', on: 'last' }, '2026-01-15', 1), '2026-02-28');
  assert.equal(occurrence({ every: 'year' }, '2028-02-29', 1), '2029-02-28');
  assert.equal(occurrence({ every: 'year' }, '2028-02-29', 4), '2032-02-29');
});

test('due dates run from the next unpaid occurrence up to today', () => {
  const r = { every: 'month', on: 'day' } as const;
  assert.deepEqual(dueDates(r, '2026-08-05', '2026-09-05', '2026-11-30'), ['2026-09-05', '2026-10-05', '2026-11-05']);
  assert.deepEqual(dueDates(r, '2026-08-05', '2026-12-05', '2026-11-30'), []);
});
