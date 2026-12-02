import Link from 'next/link';
import type { Metadata } from 'next';
import { Legend, MonthlyChart, PaceChart } from '@/components/charts';
import { PageHeader } from '@/components/page-header';
import { addMonths, change, insights, type CategorySlice } from '@/lib/analytics';
import { requireUser, userToday } from '@/lib/auth';
import { runDueRecurrences } from '@/lib/data/recurring';
import { accountKind, type Account } from '@/lib/accounts';
import { categoryOf, type EntryKind } from '@/lib/categories';
import { accountsFor } from '@/lib/data/accounts';
import { entriesSince, firstEntryDate } from '@/lib/data/personal';
import { money, monthLabel } from '@/lib/format';

export const metadata: Metadata = { title: 'Insights' };

const RANGES = [
  { months: 1, label: 'Month' },
  { months: 3, label: '3M' },
  { months: 6, label: '6M' },
  { months: 12, label: '1Y' },
] as const;

function Delta({ now, before, label, show }: { now: number; before: number; label: string; show: boolean }) {
  const c = change(now, before);
  if (!show || c === null) return <p className="mt-1 text-[12px] text-muted">Not enough history to compare</p>;
  const pct = Math.round(Math.abs(c) * 100);
  return (
    <p className="mt-1 text-[12px] text-muted">
      {c === 0 ? 'Same as' : `${c > 0 ? '▲' : '▼'} ${pct}% vs`} {label}
    </p>
  );
}

function Tile({ label, value, tone = '', children }: { label: string; value: string; tone?: string; children?: React.ReactNode }) {
  return (
    <div className="card">
      <p className="text-[13px] text-ink-2">{label}</p>
      <p className={`mt-1 text-[22px] leading-tight font-semibold tracking-tight tabular-nums ${tone}`}>{value}</p>
      {children}
    </div>
  );
}

type Describe = (id: string) => { readonly label: string; readonly icon: string };

function CategoryBars({ slices, kind, currency, color, describe }: { slices: readonly CategorySlice[]; kind: EntryKind; currency: string; color: string; describe?: Describe }) {
  if (slices.length === 0) return <p className="py-6 text-center text-[14px] text-muted">Nothing here for this period.</p>;
  const max = slices[0]?.amount ?? 1;
  return (
    <ul className="space-y-3">
      {slices.map((s) => {
        const c = describe ? describe(s.id) : categoryOf(kind, s.id);
        return (
          <li key={s.id} title={`${c.label}: ${money(s.amount, currency)} (${Math.round(s.share * 100)}%)`}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-[14px]">
              <span className="truncate">
                <span aria-hidden className="mr-1.5 inline-block w-5 text-center">
                  {c.icon}
                </span>
                {c.label}
              </span>
              <span className="shrink-0 tabular-nums">
                <span className="font-medium">{money(s.amount, currency)}</span>
                <span className="ml-1.5 text-[12px] text-muted">{Math.round(s.share * 100)}%</span>
              </span>
            </div>
            <div className="h-2 rounded-full bg-surface-2">
              <div
                className="h-2 rounded-full"
                style={{
                  width: `${Math.max(2, (s.amount / max) * 100)}%`,
                  background: color,
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default async function InsightsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, today, params] = await Promise.all([requireUser(), userToday(), searchParams]);
  await runDueRecurrences({ userId: user.id }, today);
  const months = RANGES.find((r) => String(r.months) === params['months'])?.months ?? 6;
  const from = addMonths(addMonths(today.slice(0, 7), -(months - 1)), -months) + '-01';
  const [entries, first, accounts] = await Promise.all([entriesSince(user.id, user.currency, from), firstEntryDate(user.id, user.currency), accountsFor(user.id)]);
  const r = insights(entries, today, months);
  const byId = new Map<string, Account>(accounts.map((a) => [a.id, a]));
  const describeAccount: Describe = (id) => {
    const a = byId.get(id);
    return a ? { label: a.name, icon: accountKind(a.kind).icon } : { label: 'No card set', icon: '·' };
  };
  const hasPace = r.cumulative.some((d) => (d.current ?? 0) > 0 || (d.previous ?? 0) > 0);
  const cur = user.currency;
  const period = months === 1 ? 'last month' : `previous ${months} months`;
  const monthly = r.monthly.map((m) => ({
    label: monthLabel(m.month),
    fullLabel: monthLabel(m.month, true),
    income: m.income,
    expense: m.expense,
  }));
  const rate = r.totals.savingsRate;
  // Compare only when the user's data covers the whole previous period.
  const compare = first !== null && first.slice(0, 7) <= from.slice(0, 7);

  return (
    <div className="space-y-5">
      <PageHeader title="Insights" />

      <section className="card">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">This month so far</h2>
          {hasPace ? (
            <Legend
              items={[
                {
                  label: monthLabel(r.thisMonth.month),
                  color: 'var(--expense-mark)',
                },
                {
                  label: monthLabel(r.thisMonth.previousMonth),
                  color: 'var(--ghost)',
                  dashed: true,
                },
              ]}
            />
          ) : null}
        </div>
        {hasPace ? (
          <PaceChart data={r.cumulative} currency={cur} currentLabel={monthLabel(r.thisMonth.month)} previousLabel={monthLabel(r.thisMonth.previousMonth)} />
        ) : (
          <p className="py-6 text-center text-[14px] text-muted">No spending this month or last month yet.</p>
        )}
      </section>

      <nav className="seg" aria-label="Period">
        {RANGES.map((x) => (
          <Link key={x.months} href={`/insights?months=${x.months}`} className="seg-item" aria-current={x.months === months ? 'page' : undefined} replace scroll={false}>
            {x.label}
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-3">
        <Tile label="Income" value={money(r.totals.income, cur)} tone="text-income">
          <Delta now={r.totals.income} before={r.previousTotals.income} label={period} show={compare} />
        </Tile>
        <Tile label="Spent" value={money(r.totals.expense, cur)} tone="text-expense">
          <Delta now={r.totals.expense} before={r.previousTotals.expense} label={period} show={compare} />
        </Tile>
        <Tile label="Left over" value={money(r.totals.net, cur)} tone={r.totals.net < 0 ? 'text-expense' : ''}>
          <Delta now={r.totals.net} before={r.previousTotals.net} label={period} show={compare} />
        </Tile>
        <Tile label="Savings rate" value={rate === null ? '—' : `${Math.round(rate * 100)}%`}>
          <p className="mt-1 text-[12px] text-muted">{months > 1 ? `Avg spend ${money(r.avgMonthlyExpense, cur)}/mo` : 'Of income kept'}</p>
        </Tile>
      </div>

      {months > 1 ? (
        <section className="card">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Income and spending</h2>
            <Legend
              items={[
                { label: 'Income', color: 'var(--income-mark)' },
                { label: 'Spent', color: 'var(--expense-mark)' },
              ]}
            />
          </div>
          <MonthlyChart data={monthly} currency={cur} />
          <details className="mt-3 text-[13px]">
            <summary className="cursor-pointer text-ink-2">Show as table</summary>
            <table className="mt-2 w-full tabular-nums">
              <thead className="text-left text-muted">
                <tr>
                  <th className="py-1 font-medium">Month</th>
                  <th className="py-1 text-right font-medium">Income</th>
                  <th className="py-1 text-right font-medium">Spent</th>
                  <th className="py-1 text-right font-medium">Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {monthly.map((m) => (
                  <tr key={m.fullLabel}>
                    <td className="py-1.5">{m.fullLabel}</td>
                    <td className="py-1.5 text-right">{money(m.income, cur)}</td>
                    <td className="py-1.5 text-right">{money(m.expense, cur)}</td>
                    <td className="py-1.5 text-right">{money(m.income - m.expense, cur)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
      ) : null}

      <section className="card">
        <h2 className="mb-4 font-semibold">Where it went</h2>
        <CategoryBars slices={r.expenseByCategory} kind="expense" currency={cur} color="var(--expense-mark)" />
      </section>

      {accounts.length ? (
        <section className="card">
          <h2 className="mb-4 font-semibold">Paid with</h2>
          <CategoryBars slices={r.expenseByAccount} kind="expense" currency={cur} color="var(--expense-mark)" describe={describeAccount} />
        </section>
      ) : null}

      <section className="card">
        <h2 className="mb-4 font-semibold">Where it came from</h2>
        <CategoryBars slices={r.incomeByCategory} kind="income" currency={cur} color="var(--income-mark)" />
      </section>
    </div>
  );
}
