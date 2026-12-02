/** Randomised checks on big groups: every split mode, currency and entry type, against invariants that must always hold. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as S from './splitter.ts';
import { cents, memberId, type Balances, type Debt, type MemberId, type Transaction } from './splitter.ts';

/** Small seeded PRNG so a failure can be replayed. */
function rng(seed: number) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = <T>(xs: readonly T[]): T => xs[int(0, xs.length - 1)] as T;
  const some = <T>(xs: readonly T[], min = 1): T[] => {
    const out = xs.filter(() => next() < 0.6);
    while (out.length < min) {
      const x = pick(xs);
      if (!out.includes(x)) out.push(x);
    }
    return out;
  };
  return { next, int, pick, some };
}

/** Splits `total` into `n` positive-or-zero parts that add up exactly. */
function parts(r: ReturnType<typeof rng>, total: number, n: number): number[] {
  const weights = Array.from({ length: n }, () => r.int(1, 100));
  const sum = weights.reduce((a, b) => a + b, 0);
  const out = weights.map((w) => Math.floor((total * w) / sum));
  out[0] = (out[0] ?? 0) + total - out.reduce((a, b) => a + b, 0);
  return out;
}

function randomTx(r: ReturnType<typeof rng>, ids: readonly MemberId[], i: number): Transaction {
  const type = r.pick(['expense', 'expense', 'expense', 'income', 'transfer'] as const);
  const total = r.int(1, 500_000);
  const [currency, rate] = r.pick([['USD', '1'], ['EUR', '1.08'], ['JPY', '0.0067'], ['NPR', '0.0075'], ['GBP', '1.27']] as const);
  const base = { id: `t${i}`, purpose: '', date: '2026-11-30', currency, rate, total: cents(total) };
  if (type === 'transfer') {
    const [from, to] = r.some(ids, 2) as [MemberId, MemberId];
    return { ...base, type, paidBy: [{ memberId: from, amount: cents(total) }], split: { mode: 'amounts', members: [{ memberId: to, amount: cents(total) }] } };
  }
  const payers = r.some(ids).slice(0, r.int(1, 3));
  const paid = parts(r, total, payers.length);
  const paidBy = payers.map((m, k) => ({ memberId: m, amount: cents(paid[k] ?? 0) })).filter((p) => p.amount > 0);
  const who = r.some(ids);
  const mode = r.pick(['even', 'shares', 'amounts'] as const);
  const split =
    mode === 'even'
      ? { mode, members: who.map((m) => ({ memberId: m })) }
      : mode === 'shares'
        ? { mode, members: who.map((m) => ({ memberId: m, weight: r.pick(['1', '2', '0.5', '1.25', '3']) })) }
        : (() => {
            const a = parts(r, total, who.length);
            return { mode, members: who.map((m, k) => ({ memberId: m, amount: cents(a[k] ?? 0) })) };
          })();
  return { ...base, type, paidBy, split };
}

const sumOf = (m: Balances): number => [...m.values()].reduce((x, y) => x + y, 0);
function settled(bal: Balances, list: readonly Debt[]): boolean {
  const out = new Map<MemberId, number>(bal);
  for (const d of list) {
    out.set(d.from, (out.get(d.from) ?? 0) + d.amount);
    out.set(d.to, (out.get(d.to) ?? 0) - d.amount);
  }
  return [...out.values()].every((v) => v === 0);
}

test('random big groups: money always adds up and settling clears everyone', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = rng(seed);
    const ids = Array.from({ length: r.int(2, 30) }, (_, i) => memberId(`m${i}`));
    const txs = Array.from({ length: r.int(1, 300) }, (_, i) => randomTx(r, ids, i));
    const ctx = `seed ${seed}, ${ids.length} people, ${txs.length} entries`;

    for (const tx of txs) {
      S.validateTransaction(tx, ids);
      const res = S.resolveTransaction(tx);
      const payers = res.payers.reduce((a, p) => a + p.amount, 0);
      const benefit = res.beneficiaries.reduce((a, p) => a + p.amount, 0);
      assert.equal(payers, res.groupTotal, `${ctx}: payers add up (${tx.id})`);
      assert.equal(benefit, res.groupTotal, `${ctx}: shares add up (${tx.id})`);
      for (const p of [...res.payers, ...res.beneficiaries]) assert.ok(Number.isInteger(p.amount), `${ctx}: whole cents`);
    }

    const bal = S.balances(ids, txs);
    assert.equal(sumOf(bal), 0, `${ctx}: balances sum to zero`);

    const direct = S.debts(ids, txs, false);
    const minimal = S.debts(ids, txs, true);
    for (const [which, list] of [['direct', direct], ['fewest', minimal]] as const) {
      assert.ok(settled(bal, list), `${ctx}: paying the ${which} debts settles everyone`);
      for (const d of list) {
        assert.ok(d.amount > 0, `${ctx}: no zero or negative payments`);
        assert.notEqual(d.from, d.to, `${ctx}: nobody pays themselves`);
      }
    }
    const owing = [...bal.values()].filter((v) => v !== 0).length;
    assert.ok(minimal.length <= Math.max(0, owing - 1), `${ctx}: at most n − 1 payments (${minimal.length} for ${owing})`);
    assert.ok(minimal.length <= direct.length, `${ctx}: minimising never adds payments`);
  }
});

test('big groups stay fast: 30 people, 2,000 entries, worst-case exact minimising', () => {
  const r = rng(42);
  const ids = Array.from({ length: 30 }, (_, i) => memberId(`m${i}`));
  const txs = Array.from({ length: 2000 }, (_, i) => randomTx(r, ids, i));
  let t = performance.now();
  const bal = S.balances(ids, txs);
  S.debts(ids, txs, false);
  S.debts(ids, txs, true);
  const big = performance.now() - t;
  assert.ok(big < 1500, `30 people × 2,000 entries took ${big.toFixed(0)} ms`);
  assert.equal(sumOf(bal), 0);

  // 18 people with nonzero balances is the largest case the exact search handles.
  const ids18 = ids.slice(0, S.EXACT_LIMIT);
  const amounts = parts(r, 1_000_000, S.EXACT_LIMIT / 2);
  const owed = parts(r, 1_000_000, S.EXACT_LIMIT / 2);
  const bal18 = new Map<MemberId, S.Cents>(ids18.map((m, i) => [m, cents(i % 2 ? -(owed[(i - 1) / 2] ?? 0) : (amounts[i / 2] ?? 0))]));
  t = performance.now();
  const list = S.minimizedDebts(ids18, bal18);
  const exact = performance.now() - t;
  assert.ok(settled(bal18, list));
  assert.ok(exact < 3000, `exact minimising for 18 people took ${exact.toFixed(0)} ms`);
});

test('splitting shares between several payers adds up exactly both ways', () => {
  for (let seed = 1; seed <= 2000; seed++) {
    const r = rng(seed);
    const total = r.int(1, 1_000_000);
    const shares = parts(r, total, r.int(1, 30)).map(cents);
    const paid = parts(r, total, r.int(1, 6)).map(cents);
    const grid = S.splitBetweenPayers(shares, paid);
    grid.forEach((row, i) => assert.equal(row.reduce((a, b) => a + b, 0), shares[i], `seed ${seed}: row ${i}`));
    paid.forEach((p, j) => assert.equal(grid.reduce((a, row) => a + (row[j] ?? 0), 0), p, `seed ${seed}: payer ${j}`));
    for (const row of grid) for (const v of row) assert.ok(v >= 0, `seed ${seed}: no negative parts`);
  }
});
