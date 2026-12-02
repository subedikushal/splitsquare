/**
 * SplitSquare: expense-splitting engine.
 *
 * All money is held as integer minor units (cents) so totals always add up exactly.
 * Splits use largest-remainder allocation: each share is rounded down, then the leftover
 * cents go to the largest fractional remainders (ties go to the earlier entry).
 */

// ---------- branded primitives ----------

declare const centsBrand: unique symbol;
declare const memberIdBrand: unique symbol;

/** A whole number of minor currency units (for example cents). */
export type Cents = number & { readonly [centsBrand]: true };
/** A member's stable identifier. */
export type MemberId = string & { readonly [memberIdBrand]: true };

export class SplitError extends Error {
  override readonly name = 'SplitError';
}

/** Checks that a number is a safe integer and marks it as cents. */
export function cents(value: number): Cents {
  if (!Number.isSafeInteger(value)) throw new SplitError(`${value} is not a whole number of cents.`);
  // -0 and 0 must compare and print the same.
  return (value === 0 ? 0 : value) as Cents;
}

export function memberId(value: string): MemberId {
  if (value.length === 0) throw new SplitError('A member id cannot be empty.');
  return value as MemberId;
}

export const ZERO: Cents = cents(0);

// ---------- domain types ----------

export type TransactionType = 'expense' | 'income' | 'transfer';
export type SplitMode = 'even' | 'shares' | 'amounts';

export interface Payment {
  readonly memberId: MemberId;
  readonly amount: Cents;
}

export interface EvenShare {
  readonly memberId: MemberId;
}

export interface WeightedShare {
  readonly memberId: MemberId;
  /** Decimal string with up to 6 decimals, for example "1" or "0.5". */
  readonly weight: string;
}

export type Split =
  | { readonly mode: 'even'; readonly members: readonly EvenShare[] }
  | { readonly mode: 'shares'; readonly members: readonly WeightedShare[] }
  | { readonly mode: 'amounts'; readonly members: readonly Payment[] };

export interface Transaction {
  readonly id: string;
  readonly type: TransactionType;
  readonly purpose: string;
  /** Calendar date, YYYY-MM-DD. */
  readonly date: string;
  /** Three-letter currency code of `total` and `paidBy`. */
  readonly currency: string;
  /** Decimal string: 1 unit of `currency` = `rate` units of the group currency. */
  readonly rate: string;
  readonly total: Cents;
  /** Expense: who paid. Income: who received. Transfer: the sender. */
  readonly paidBy: readonly Payment[];
  /** Who it was for. Transfer: the single recipient, split by amount. */
  readonly split: Split;
}

export interface Debt {
  readonly from: MemberId;
  readonly to: MemberId;
  readonly amount: Cents;
}

export interface ResolvedTransaction {
  readonly groupTotal: Cents;
  readonly payers: readonly Payment[];
  readonly beneficiaries: readonly Payment[];
}

export type Balances = ReadonlyMap<MemberId, Cents>;

// ---------- parsing and formatting ----------

const WEIGHT_SCALE = 1_000_000n; // weights keep up to 6 decimal places

/** Parse a decimal string like "12.5" or "12,50" into cents. */
export function parseAmount(input: string): Cents {
  const s = input.trim().replace(/\s/g, '').replace(',', '.');
  const match = /^(\d+)(?:\.(\d{0,2}))?$/.exec(s);
  if (!match) throw new SplitError(`"${input}" isn't a valid amount. Use a number with up to 2 decimals.`);
  const whole = match[1] ?? '0';
  const frac = (match[2] ?? '').padEnd(2, '0');
  const value = Number(whole) * 100 + Number(frac);
  if (!Number.isSafeInteger(value)) throw new SplitError(`"${input}" is too large.`);
  return cents(value);
}

/** Parse a share weight like "1", "0.5" or "2.25" into a scaled bigint. */
export function parseWeight(input: string): bigint {
  const s = input.trim().replace(',', '.');
  const match = /^(\d+)(?:\.(\d{0,6}))?$/.exec(s);
  if (!match) throw new SplitError(`"${input}" isn't a valid share. Use a number like 1, 2 or 0.5.`);
  const whole = match[1] ?? '0';
  const frac = (match[2] ?? '').padEnd(6, '0');
  return BigInt(whole) * WEIGHT_SCALE + BigInt(frac);
}

/** Parse an exchange rate (1 unit of the transaction currency = rate group units). */
export function parseRate(input: string): number {
  const s = input.trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(s) || Number(s) <= 0) {
    throw new SplitError(`"${input}" isn't a valid exchange rate. Use a number above 0.`);
  }
  return Number(s);
}

export function formatAmount(amount: Cents, currency?: string): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const whole = Math.floor(abs / 100).toLocaleString('en-US');
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}${currency ? ' ' + currency : ''}`;
}

/** Cents as a plain input string, for example 1250 -> "12.50". */
export function toDecimalString(amount: Cents): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

// ---------- allocation ----------

/**
 * Split a non-negative total into parts proportional to bigint weights.
 * The parts always sum to the total exactly. If every weight is zero, every part is zero.
 */
export function allocate(total: Cents, weights: readonly bigint[]): Cents[] {
  if (total < 0) throw new SplitError('Only amounts of 0 or more can be split.');
  for (const w of weights) if (w < 0n) throw new SplitError('Shares cannot be negative.');
  const sum = weights.reduce((a, b) => a + b, 0n);
  if (sum === 0n) return weights.map(() => ZERO);
  const t = BigInt(total);
  const parts = weights.map((w) => (t * w) / sum);
  const order = weights
    .map((w, i) => ({ i, rem: (t * w) % sum }))
    .sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  let left = t - parts.reduce((a, b) => a + b, 0n);
  for (const { i } of order) {
    if (left === 0n) break;
    parts[i] = (parts[i] ?? 0n) + 1n;
    left -= 1n;
  }
  return parts.map((p) => cents(Number(p)));
}

// ---------- transactions ----------

function splitTotal(split: Split): Cents | null {
  return split.mode === 'amounts' ? cents(split.members.reduce((a, m) => a + m.amount, 0)) : null;
}

/** Throws a SplitError with a readable message if the transaction can't be applied to this group. */
export function validateTransaction(tx: Transaction, memberIds: readonly MemberId[]): void {
  const known = new Set<MemberId>(memberIds);
  if (tx.total <= 0) throw new SplitError('The amount must be more than 0.');
  if (tx.paidBy.length === 0) throw new SplitError(tx.type === 'income' ? 'Choose who received it.' : 'Choose who paid.');
  for (const p of tx.paidBy) if (p.amount < 0) throw new SplitError('Payer amounts cannot be negative.');
  const paid = cents(tx.paidBy.reduce((a, p) => a + p.amount, 0));
  if (paid !== tx.total) {
    throw new SplitError(`The payers add up to ${formatAmount(paid)}, but the total is ${formatAmount(tx.total)}.`);
  }
  if (tx.split.members.length === 0) throw new SplitError('Choose at least one person it was for.');
  const everyone: readonly MemberId[] = [...tx.paidBy.map((p) => p.memberId), ...tx.split.members.map((m) => m.memberId)];
  if (everyone.some((id) => !known.has(id))) throw new SplitError('That entry names someone who is not in the group.');

  switch (tx.split.mode) {
    case 'amounts': {
      if (tx.split.members.some((m) => m.amount < 0)) throw new SplitError('Split amounts cannot be negative.');
      const s = splitTotal(tx.split) ?? ZERO;
      if (s !== tx.total) {
        throw new SplitError(`The split amounts add up to ${formatAmount(s)}, but the total is ${formatAmount(tx.total)}.`);
      }
      break;
    }
    case 'shares': {
      const s = tx.split.members.reduce((a, m) => a + parseWeight(m.weight), 0n);
      if (s === 0n) throw new SplitError('At least one share must be more than 0.');
      break;
    }
    case 'even':
      break;
  }
  if (tx.type === 'transfer') {
    const to = tx.split.members[0];
    if (tx.split.mode !== 'amounts' || tx.split.members.length !== 1 || tx.paidBy.length !== 1 || !to) {
      throw new SplitError('A transfer goes from one person to one person.');
    }
    if (to.memberId === tx.paidBy[0]?.memberId) throw new SplitError('A transfer needs two different people.');
  }
  parseRate(tx.rate);
}

/** Convert a transaction into group-currency cents for each payer and each beneficiary. */
export function resolveTransaction(tx: Transaction): ResolvedTransaction {
  const groupTotal = cents(Math.round(tx.total * parseRate(tx.rate)));
  const paid = allocate(groupTotal, tx.paidBy.map((p) => BigInt(p.amount)));
  const weights: bigint[] =
    tx.split.mode === 'amounts'
      ? tx.split.members.map((m) => BigInt(m.amount))
      : tx.split.mode === 'shares'
        ? tx.split.members.map((m) => parseWeight(m.weight))
        : tx.split.members.map(() => 1n);
  const owed = allocate(groupTotal, weights);
  return {
    groupTotal,
    payers: tx.paidBy.map((p, i) => ({ memberId: p.memberId, amount: paid[i] ?? ZERO })),
    beneficiaries: tx.split.members.map((m, i) => ({ memberId: m.memberId, amount: owed[i] ?? ZERO })),
  };
}

// ---------- balances ----------

function addTo(map: Map<MemberId, Cents>, id: MemberId, delta: number): void {
  map.set(id, cents((map.get(id) ?? 0) + delta));
}

/** Net balance per member in group cents: positive means the group owes them money. */
export function balances(memberIds: readonly MemberId[], transactions: readonly Transaction[]): Balances {
  const bal = new Map<MemberId, Cents>(memberIds.map((id) => [id, ZERO]));
  for (const tx of transactions) {
    const r = resolveTransaction(tx);
    const sign = tx.type === 'income' ? -1 : 1;
    for (const p of r.payers) addTo(bal, p.memberId, sign * p.amount);
    for (const b of r.beneficiaries) addTo(bal, b.memberId, -sign * b.amount);
  }
  return bal;
}

/** Total each member's share of expenses came to, in group cents. */
export function spending(memberIds: readonly MemberId[], transactions: readonly Transaction[]): Balances {
  const spent = new Map<MemberId, Cents>(memberIds.map((id) => [id, ZERO]));
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    for (const b of resolveTransaction(tx).beneficiaries) addTo(spent, b.memberId, b.amount);
  }
  return spent;
}

// ---------- debts ----------

type Rank = ReadonlyMap<MemberId, number>;
const rankOf = (memberIds: readonly MemberId[]): Rank => new Map(memberIds.map((id, i) => [id, i]));
const rank = (order: Rank, id: MemberId): number => order.get(id) ?? Number.MAX_SAFE_INTEGER;

function sortDebts(list: Debt[], order: Rank): Debt[] {
  return list.sort(
    (a, b) => b.amount - a.amount || rank(order, a.from) - rank(order, b.from) || rank(order, a.to) - rank(order, b.to),
  );
}

/**
 * Splits each share between the payers in proportion to what they paid, so that row i adds up to
 * shares[i] and column j adds up to paid[j], both exactly. Rounding each row on its own can leave a
 * payer a few cents over or under, so those cents are moved between payers within a row afterwards.
 */
export function splitBetweenPayers(shares: readonly Cents[], paid: readonly Cents[]): Cents[][] {
  const weights = paid.map((p) => BigInt(p));
  const grid: number[][] = shares.map((s) => allocate(s, weights).map((v) => v as number));
  const off = paid.map((p, j) => grid.reduce((sum, row) => sum + (row[j] ?? 0), 0) - p);
  for (let over = 0; over < off.length; over++) {
    for (let under = 0; under < off.length && (off[over] ?? 0) > 0; under++) {
      for (let i = 0; i < grid.length && (off[over] ?? 0) > 0 && (off[under] ?? 0) < 0; i++) {
        const row = grid[i];
        if (!row) continue;
        const move = Math.min(row[over] ?? 0, off[over] ?? 0, -(off[under] ?? 0));
        if (move <= 0) continue;
        row[over] = (row[over] ?? 0) - move;
        row[under] = (row[under] ?? 0) + move;
        off[over] = (off[over] ?? 0) - move;
        off[under] = (off[under] ?? 0) + move;
      }
    }
  }
  return grid.map((row) => row.map((v) => cents(v)));
}

/**
 * Direct debts (minimization off): each person pays back exactly the people who paid for them,
 * netted per pair.
 */
export function directDebts(memberIds: readonly MemberId[], transactions: readonly Transaction[]): Debt[] {
  const owed = new Map<MemberId, Map<MemberId, number>>();
  const add = (from: MemberId, to: MemberId, v: Cents): void => {
    if (from === to || v === 0) return;
    const row = owed.get(from) ?? new Map<MemberId, number>();
    row.set(to, (row.get(to) ?? 0) + v);
    owed.set(from, row);
  };
  for (const tx of transactions) {
    const r = resolveTransaction(tx);
    const grid = splitBetweenPayers(
      r.beneficiaries.map((b) => b.amount),
      r.payers.map((p) => p.amount),
    );
    r.beneficiaries.forEach((b, i) => {
      r.payers.forEach((p, j) => {
        const part = grid[i]?.[j] ?? ZERO;
        if (tx.type === 'income') add(p.memberId, b.memberId, part);
        else add(b.memberId, p.memberId, part);
      });
    });
  }
  const order = rankOf(memberIds);
  const out: Debt[] = [];
  const ids = [...new Set<MemberId>([...memberIds, ...owed.keys()])];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      if (a === undefined || b === undefined) continue;
      const net = (owed.get(a)?.get(b) ?? 0) - (owed.get(b)?.get(a) ?? 0);
      if (net > 0) out.push({ from: a, to: b, amount: cents(net) });
      else if (net < 0) out.push({ from: b, to: a, amount: cents(-net) });
    }
  }
  return sortDebts(out, order);
}

interface Entry {
  readonly id: MemberId;
  readonly amount: Cents;
}

/** Settle one zero-sum set of balances greedily: the largest debtor pays the largest creditor. */
function settleGreedy(entries: readonly Entry[], order: Rank): Debt[] {
  const debtors = entries.filter((e) => e.amount < 0).map((e) => ({ id: e.id, left: -e.amount }));
  const creditors = entries.filter((e) => e.amount > 0).map((e) => ({ id: e.id, left: e.amount as number }));
  const byLeft = (x: { id: MemberId; left: number }, y: { id: MemberId; left: number }): number =>
    y.left - x.left || rank(order, x.id) - rank(order, y.id);
  const out: Debt[] = [];
  for (;;) {
    debtors.sort(byLeft);
    creditors.sort(byLeft);
    const d = debtors[0];
    const c = creditors[0];
    if (!d || !c) break;
    const amount = Math.min(d.left, c.left);
    out.push({ from: d.id, to: c.id, amount: cents(amount) });
    d.left -= amount;
    c.left -= amount;
    if (d.left === 0) debtors.shift();
    if (c.left === 0) creditors.shift();
  }
  return out;
}

/** Most people with a non-zero balance the exact solver handles (2^18 subsets stays fast). */
export const EXACT_LIMIT = 18;

/**
 * Minimized debts: the fewest payments that settle every balance.
 *
 * With n people who have a non-zero balance, splitting them into k groups whose balances each sum
 * to zero needs n - k payments, so the fewest payments come from the most zero-sum groups.
 * Up to EXACT_LIMIT people this finds that maximum exactly with a subset DP, then settles each
 * group greedily. Above it, it settles everyone greedily (at most n - 1 payments).
 */
export function minimizedDebts(memberIds: readonly MemberId[], bal: Balances): Debt[] {
  const order = rankOf(memberIds);
  const entries: Entry[] = memberIds
    .map((id) => ({ id, amount: bal.get(id) ?? ZERO }))
    .filter((e) => e.amount !== 0);
  const n = entries.length;
  if (n === 0) return [];
  const drift = entries.reduce((a, e) => a + e.amount, 0);
  if (drift !== 0) throw new SplitError('Balances must add up to zero.');
  if (n > EXACT_LIMIT) return sortDebts(settleGreedy(entries, order), order);

  const size = 1 << n;
  const sum = new Float64Array(size); // exact: cent totals stay well inside 2^53
  const best = new Int8Array(size); // most zero-sum prefixes reachable for each subset
  const at = (arr: Float64Array | Int8Array, i: number): number => arr[i] ?? 0;
  const bitIndex = (bit: number): number => 31 - Math.clz32(bit);

  for (let mask = 1; mask < size; mask++) {
    const low = mask & -mask;
    sum[mask] = at(sum, mask ^ low) + (entries[bitIndex(low)]?.amount ?? 0);
    let top = 0;
    for (let m = mask; m !== 0; m &= m - 1) top = Math.max(top, at(best, mask ^ (m & -m)));
    best[mask] = top + (at(sum, mask) === 0 ? 1 : 0);
  }

  // Rebuild an ordering of people whose running total hits zero best[full] times.
  const sequence: number[] = [];
  for (let mask = size - 1; mask !== 0; ) {
    const need = at(best, mask) - (at(sum, mask) === 0 ? 1 : 0);
    let chosen = 0;
    for (let m = mask; m !== 0; m &= m - 1) {
      const bit = m & -m;
      if (at(best, mask ^ bit) === need) {
        chosen = bit;
        break;
      }
    }
    sequence.push(bitIndex(chosen));
    mask ^= chosen;
  }
  sequence.reverse();

  const out: Debt[] = [];
  let group: Entry[] = [];
  let running = 0;
  for (const index of sequence) {
    const entry = entries[index];
    if (!entry) continue;
    group.push(entry);
    running += entry.amount;
    if (running === 0) {
      out.push(...settleGreedy(group, order));
      group = [];
    }
  }
  return sortDebts(out, order);
}

/** Debts for a group, following its "minimize payments" setting. */
export function debts(memberIds: readonly MemberId[], transactions: readonly Transaction[], minimize: boolean): Debt[] {
  return minimize ? minimizedDebts(memberIds, balances(memberIds, transactions)) : directDebts(memberIds, transactions);
}

/** The member who owes the most, so should pay for the next thing. */
export function whoShouldPayNext(memberIds: readonly MemberId[], bal: Balances): MemberId | null {
  let next: Entry | null = null;
  for (const id of memberIds) {
    const amount = bal.get(id) ?? ZERO;
    if (next === null || amount < next.amount) next = { id, amount };
  }
  return next !== null && next.amount < 0 ? next.id : null;
}
