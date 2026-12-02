import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, change, daysInMonth, insights, monthRange, totals, type EntryLite } from './analytics.ts';

const e = (kind: EntryLite['kind'], amount: number, date: string, category = 'other'): EntryLite => ({ kind, amount, date, category });

test('month arithmetic crosses years', () => {
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.equal(addMonths('2026-11', 2), '2027-01');
  assert.deepEqual(monthRange('2026-02-14', 3), ['2025-12', '2026-01', '2026-02']);
  assert.equal(daysInMonth('2028-02'), 29);
});

test('totals and savings rate', () => {
  assert.deepEqual(totals([e('income', 10000, '2026-11-01'), e('expense', 2500, '2026-11-02')]), { income: 10000, expense: 2500, net: 7500, savingsRate: 0.75 });
  assert.equal(totals([e('expense', 100, '2026-11-01')]).savingsRate, null);
});

test('insights split the range from the previous period and ignore the future', () => {
  const data = [
    e('income', 50000, '2026-11-01', 'salary'),
    e('expense', 1000, '2026-11-03', 'food'),
    e('expense', 3000, '2026-11-10', 'housing'),
    e('expense', 999, '2026-11-29', 'food'), // after "today"
    e('expense', 2000, '2026-10-05', 'food'),
    e('income', 40000, '2026-10-01', 'salary'),
    e('expense', 7777, '2026-08-01', 'travel'), // outside both periods
  ];
  const r = insights(data, '2026-11-20', 1);
  assert.deepEqual(r.months, ['2026-11']);
  assert.equal(r.totals.expense, 4000);
  assert.equal(r.previousTotals.expense, 2000);
  assert.deepEqual(
    r.expenseByCategory.map((c) => [c.id, c.amount]),
    [
      ['housing', 3000],
      ['food', 1000],
    ],
  );
  assert.equal(r.expenseByCategory[0]?.share, 0.75);
  assert.equal(r.thisMonth.spent, 4000);
  assert.equal(r.thisMonth.previousSpentSameDay, 2000);
  assert.equal(r.cumulative[2]?.current, 1000);
  assert.equal(r.cumulative[20]?.current, null);
  assert.equal(r.cumulative[30]?.previous, 2000);
});

test('monthly series has one point per month, empty months included', () => {
  const r = insights([e('expense', 500, '2026-09-15')], '2026-11-30', 3);
  assert.deepEqual(
    r.monthly.map((m) => m.expense),
    [500, 0, 0],
  );
  assert.equal(r.avgMonthlyExpense, 167);
});

test('change is relative and undefined from zero', () => {
  assert.equal(change(150, 100), 0.5);
  assert.equal(change(5, 0), null);
});

test('spending per card or account, with entries without a card under an empty id', () => {
  const card = (amount: number, accountId: string | null): EntryLite => ({ kind: 'expense', amount, date: '2026-11-05', category: 'food', accountId });
  const r = insights([card(3000, 'amex'), card(1000, 'amex'), card(2000, null), card(500, 'debit'), { ...card(9000, 'amex'), kind: 'income' }], '2026-11-20', 1);
  assert.deepEqual(
    r.expenseByAccount.map((s) => [s.id, s.amount]),
    [
      ['amex', 4000],
      ['', 2000],
      ['debit', 500],
    ],
  );
  assert.equal(
    r.expenseByAccount.reduce((a, s) => a + s.share, 0),
    1,
  );
});
