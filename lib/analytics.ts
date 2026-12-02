/** Pure income and expense analytics over personal entries. No database or DOM. */
import type { EntryKind } from './categories';

export interface EntryLite {
  readonly kind: EntryKind;
  readonly amount: number;
  readonly category: string;
  readonly date: string;
  /** Card or account it was paid with; null or missing when not set. */
  readonly accountId?: string | null;
}

export interface Totals {
  readonly income: number;
  readonly expense: number;
  readonly net: number;
  /** Share of income kept, 0..1 (can be negative). Null when there was no income. */
  readonly savingsRate: number | null;
}

export interface MonthPoint {
  readonly month: string;
  readonly income: number;
  readonly expense: number;
  readonly net: number;
}

export interface CategorySlice {
  readonly id: string;
  readonly amount: number;
  readonly share: number;
}

export interface CumulativePoint {
  readonly day: number;
  readonly current: number | null;
  readonly previous: number | null;
}

export interface Insights {
  readonly months: readonly string[];
  readonly totals: Totals;
  readonly previousTotals: Totals;
  readonly avgMonthlyExpense: number;
  readonly monthly: readonly MonthPoint[];
  readonly expenseByCategory: readonly CategorySlice[];
  readonly incomeByCategory: readonly CategorySlice[];
  /** Spending per card or account; the id is '' for entries without one. */
  readonly expenseByAccount: readonly CategorySlice[];
  readonly cumulative: readonly CumulativePoint[];
  readonly thisMonth: { readonly month: string; readonly previousMonth: string; readonly spent: number; readonly previousSpentSameDay: number };
}

/** "2026-11" plus n months. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const index = (y ?? 0) * 12 + ((m ?? 1) - 1) + n;
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y ?? 2000, m ?? 1, 0)).getUTCDate();
}

/** The last `count` months ending with the month of `today`, oldest first. */
export function monthRange(today: string, count: number): string[] {
  const end = today.slice(0, 7);
  return Array.from({ length: count }, (_, i) => addMonths(end, i - count + 1));
}

export function totals(entries: readonly EntryLite[]): Totals {
  let income = 0;
  let expense = 0;
  for (const e of entries) {
    if (e.kind === 'income') income += e.amount;
    else expense += e.amount;
  }
  const net = income - expense;
  return { income, expense, net, savingsRate: income > 0 ? net / income : null };
}

function byCategory(entries: readonly EntryLite[], kind: EntryKind, key: (e: EntryLite) => string = (e) => e.category): CategorySlice[] {
  const sums = new Map<string, number>();
  for (const e of entries) if (e.kind === kind) sums.set(key(e), (sums.get(key(e)) ?? 0) + e.amount);
  const all = [...sums.values()].reduce((a, b) => a + b, 0);
  return [...sums.entries()].map(([id, amount]) => ({ id, amount, share: all > 0 ? amount / all : 0 })).sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));
}

/**
 * Analytics for the `count` months ending this month, compared with the `count` months before.
 * `entries` may hold more than that; anything outside the two periods is ignored.
 */
export function insights(entries: readonly EntryLite[], today: string, count: number): Insights {
  const months = monthRange(today, count);
  const first = months[0] ?? today.slice(0, 7);
  const previousMonths = new Set(monthRange(addMonths(first, -1) + '-01', count));
  const inRange = new Set(months);
  const current = entries.filter((e) => inRange.has(e.date.slice(0, 7)) && e.date <= today);
  const previous = entries.filter((e) => previousMonths.has(e.date.slice(0, 7)));

  const monthly = months.map((month) => {
    const t = totals(current.filter((e) => e.date.startsWith(month)));
    return { month, income: t.income, expense: t.expense, net: t.net };
  });

  const thisMonth = today.slice(0, 7);
  const lastMonth = addMonths(thisMonth, -1);
  const todayDay = Number(today.slice(8, 10));
  const daily = (month: string): number[] => {
    const out = Array.from<number>({ length: daysInMonth(month) }).fill(0);
    for (const e of entries) {
      if (e.kind !== 'expense' || !e.date.startsWith(month) || e.date > today) continue;
      const i = Number(e.date.slice(8, 10)) - 1;
      out[i] = (out[i] ?? 0) + e.amount;
    }
    let run = 0;
    return out.map((v) => (run += v));
  };
  const cur = daily(thisMonth);
  const prev = daily(lastMonth);
  const cumulative = Array.from({ length: 31 }, (_, i) => ({
    day: i + 1,
    current: i < todayDay ? (cur[i] ?? null) : null,
    previous: prev[i] ?? null,
  }));

  const t = totals(current);
  return {
    months,
    totals: t,
    previousTotals: totals(previous),
    avgMonthlyExpense: Math.round(t.expense / months.length),
    monthly,
    expenseByCategory: byCategory(current, 'expense'),
    incomeByCategory: byCategory(current, 'income'),
    expenseByAccount: byCategory(current, 'expense', (e) => e.accountId ?? ''),
    cumulative,
    thisMonth: {
      month: thisMonth,
      previousMonth: lastMonth,
      spent: cur[todayDay - 1] ?? 0,
      previousSpentSameDay: prev[Math.min(todayDay, prev.length) - 1] ?? 0,
    },
  };
}

/** Relative change from `before` to `after`, or null when there is nothing to compare with. */
export function change(after: number, before: number): number | null {
  if (before === 0) return null;
  return (after - before) / Math.abs(before);
}
