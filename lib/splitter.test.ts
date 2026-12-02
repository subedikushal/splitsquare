import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './splitter.ts';
import { cents, memberId, type Balances, type Debt, type MemberId, type Transaction } from './splitter.ts';

const id = (s: string): MemberId => memberId(s);
const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(id) as [MemberId, MemberId, MemberId, MemberId];
const ids: readonly MemberId[] = [a, b, c, d];

function expense(payer: MemberId, total: number, forWhom: readonly MemberId[], extra: Partial<Transaction> = {}): Transaction {
  return {
    id: 'tx',
    type: 'expense',
    purpose: '',
    date: '2026-11-30',
    currency: 'EUR',
    rate: '1',
    total: cents(total),
    paidBy: [{ memberId: payer, amount: cents(total) }],
    split: { mode: 'even', members: forWhom.map((m) => ({ memberId: m })) },
    ...extra,
  };
}
const sumOf = (m: Balances): number => [...m.values()].reduce((x, y) => x + y, 0);
function applyDebts(bal: Balances, list: readonly Debt[]): Map<MemberId, number> {
  const out = new Map<MemberId, number>(bal);
  for (const debt of list) {
    out.set(debt.from, (out.get(debt.from) ?? 0) + debt.amount);
    out.set(debt.to, (out.get(debt.to) ?? 0) - debt.amount);
  }
  return out;
}
const balanceMap = (entries: readonly [string, number][]): Balances => new Map(entries.map(([k, v]) => [id(k), cents(v)]));

test('parseAmount handles dots and commas and rejects junk', () => {
  assert.equal(S.parseAmount('12'), 1200);
  assert.equal(S.parseAmount('12.5'), 1250);
  assert.equal(S.parseAmount('12,05'), 1205);
  assert.equal(S.parseAmount(' 0.99 '), 99);
  for (const bad of ['1.234', '-3', 'abc', '']) assert.throws(() => S.parseAmount(bad), S.SplitError);
});

test('cents rejects fractions and normalizes -0', () => {
  assert.throws(() => cents(1.5), S.SplitError);
  assert.ok(Object.is(cents(-0), 0));
});

test('allocate always sums to the total and gives leftover cents to the largest remainders', () => {
  assert.deepEqual(S.allocate(cents(1000), [1n, 1n, 1n]), [334, 333, 333]);
  assert.deepEqual(S.allocate(cents(100), [1n, 2n]), [33, 67]);
  assert.deepEqual(S.allocate(cents(5), [0n, 0n]), [0, 0]);
  for (let t = 0; t < 500; t += 7) {
    const parts = S.allocate(cents(t), [3n, 5n, 7n, 11n]);
    assert.equal(parts.reduce((x, y) => x + y, 0), t);
  }
});

test('shares split by weight: amount x weight / total weight', () => {
  const tx = expense(a, 9000, [], { split: { mode: 'shares', members: [{ memberId: a, weight: '1' }, { memberId: b, weight: '2' }] } });
  assert.deepEqual(S.resolveTransaction(tx).beneficiaries.map((x) => x.amount), [3000, 6000]);
});

test('balances always sum to zero, including odd cents and other currencies', () => {
  const txs = [expense(a, 1000, [a, b, c]), expense(b, 777, ids), expense(c, 5000, [a, d], { currency: 'CZK', rate: '0.0397' })];
  assert.equal(sumOf(S.balances(ids, txs)), 0);
});

test('income is the mirror of an expense', () => {
  const bal = S.balances([a, b, c], [expense(a, 3000, [a, b, c], { type: 'income' })]);
  assert.deepEqual([...bal.values()], [-2000, 1000, 1000]);
});

test('a transfer moves money from sender to recipient', () => {
  const transfer = expense(b, 500, [], { type: 'transfer', split: { mode: 'amounts', members: [{ memberId: a, amount: cents(500) }] } });
  assert.deepEqual([...S.balances([a, b], [expense(a, 1000, [a, b]), transfer]).values()], [0, 0]);
});

test('direct debts pay back exactly who paid for you', () => {
  const txs = [expense(a, 3000, [a, b, c]), expense(b, 3000, [a, b, c])];
  assert.deepEqual(S.directDebts([a, b, c], txs), [
    { from: c, to: a, amount: 1000 },
    { from: c, to: b, amount: 1000 },
  ]);
});

test('minimizing turns a payment chain into one payment', () => {
  const txs = [expense(b, 1000, [a]), expense(c, 1000, [b])];
  assert.deepEqual(S.minimizedDebts([a, b, c], S.balances([a, b, c], txs)), [{ from: a, to: c, amount: 1000 }]);
  assert.equal(S.directDebts([a, b, c], txs).length, 2);
});

test('minimizing finds zero-sum subgroups that greedy matching misses', () => {
  // Balances +6 +4 +3 -7 -6. Greedy (largest debtor to largest creditor) needs 4 payments:
  //   -7 -> +6, then -6 -> +4, -2 -> +3, -1 -> +3.
  // Splitting into zero-sum groups {+6,-6} and {+4,+3,-7} needs only 1 + 2 = 3.
  const members = ['p', 'q', 'r', 's', 't'].map(id);
  const out = S.minimizedDebts(members, balanceMap([['p', 600], ['q', 400], ['r', 300], ['s', -700], ['t', -600]]));
  assert.equal(out.length, 3);
  assert.deepEqual(out.find((x) => x.from === id('t')), { from: id('t'), to: id('p'), amount: 600 });
});

test('minimized debts never exceed n - 1 payments and always settle everyone', () => {
  let seed = 42;
  const rand = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let round = 0; round < 200; round++) {
    const n = 2 + Math.floor(rand() * 9);
    const members = Array.from({ length: n }, (_, i) => id('m' + i));
    const values = members.map(() => Math.round((rand() - 0.5) * 20) * 100);
    values[0] = (values[0] ?? 0) - values.reduce((x, y) => x + y, 0);
    const bal = new Map(members.map((m, i) => [m, cents(values[i] ?? 0)]));
    const out = S.minimizedDebts(members, bal);
    const nonzero = values.filter((v) => v !== 0).length;
    assert.ok(out.length <= Math.max(0, nonzero - 1), `round ${round}: ${out.length} payments for ${nonzero} people`);
    for (const debt of out) assert.ok(debt.amount > 0);
    for (const v of applyDebts(bal, out).values()) assert.equal(v, 0);
  }
});

test('large groups fall back to greedy and still settle', () => {
  const members = Array.from({ length: 25 }, (_, i) => id('m' + i));
  const values = members.map((_, i) => (i % 2 ? 1 : -1) * (i + 1) * 100);
  values[0] = (values[0] ?? 0) - values.reduce((x, y) => x + y, 0);
  const bal = new Map(members.map((m, i) => [m, cents(values[i] ?? 0)]));
  const out = S.minimizedDebts(members, bal);
  for (const v of applyDebts(bal, out).values()) assert.equal(v, 0);
  assert.ok(out.length <= 24);
});

test('unbalanced input is rejected', () => {
  assert.throws(() => S.minimizedDebts([a, b], balanceMap([['a', 100], ['b', -50]])), /add up to zero/);
});

test('validation explains what is wrong', () => {
  assert.throws(() => S.validateTransaction(expense(a, 1000, [a], { paidBy: [{ memberId: a, amount: cents(900) }] }), ids), /payers add up/);
  assert.throws(() => S.validateTransaction(expense(a, 1000, []), ids), /at least one person/);
  assert.throws(() => S.validateTransaction(expense(id('z'), 1000, [a]), ids), /not in the group/);
  const selfTransfer = expense(a, 500, [], { type: 'transfer', split: { mode: 'amounts', members: [{ memberId: a, amount: cents(500) }] } });
  assert.throws(() => S.validateTransaction(selfTransfer, ids), /two different people/);
});

test('who should pay next is the biggest debtor', () => {
  assert.equal(S.whoShouldPayNext(ids, S.balances(ids, [expense(a, 4000, ids)])), b);
});
