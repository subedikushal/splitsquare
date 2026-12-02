import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GroupTabs } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { requireUser, userTimeZone, userToday } from '@/lib/auth';
import { groupForUser, groupHistory } from '@/lib/data/groups';
import { money, monthLabel } from '@/lib/format';

export const metadata: Metadata = { title: 'History' };

export default async function GroupHistory({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, today, tz] = await Promise.all([params, requireUser(), userToday(), userTimeZone()]);
  const g = await groupForUser(id, user.id, today);
  if (!g) notFound();
  const changes = await groupHistory(g.id);

  // Monthly totals of expenses, newest month first.
  const months = new Map<string, { spent: number; count: number }>();
  for (const v of g.transactions) {
    if (v.tx.type !== 'expense' || v.future) continue;
    const m = v.tx.date.slice(0, 7);
    const row = months.get(m) ?? { spent: 0, count: 0 };
    months.set(m, { spent: row.spent + v.groupTotal, count: row.count + 1 });
  }
  const monthRows = [...months].sort((a, b) => b[0].localeCompare(a[0]));
  const max = Math.max(1, ...monthRows.map(([, r]) => r.spent));

  const byMonth = new Map<string, typeof changes>();
  for (const c of changes) {
    const key = c.at.toISOString().slice(0, 7);
    byMonth.set(key, [...(byMonth.get(key) ?? []), c]);
  }
  const time = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) });

  return (
    <div>
      <PageHeader title={g.name} back="/groups" />
      <GroupTabs id={g.id} active="history" />
      <div className="space-y-6">
        <section>
          <h2 className="eyebrow mb-2 px-1">Spent each month</h2>
          {monthRows.length === 0 ? (
            <p className="card text-center text-[14px] text-ink-2">No expenses yet.</p>
          ) : (
            <table className="card w-full border-separate border-spacing-y-1 text-[14px]">
              <caption className="sr-only">Group expenses per month</caption>
              <tbody>
                {monthRows.map(([m, r]) => (
                  <tr key={m}>
                    <th scope="row" className="w-20 text-left font-normal text-ink-2">
                      {monthLabel(m, true)}
                    </th>
                    <td className="px-2">
                      <span className="block h-2 rounded-full bg-[var(--expense-mark)]" style={{ width: `${Math.max(2, (r.spent / max) * 100)}%` }} aria-hidden />
                    </td>
                    <td className="w-28 text-right font-medium tabular-nums">{money(r.spent, g.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section>
          <h2 className="eyebrow mb-2 px-1">Changes</h2>
          {changes.length === 0 ? (
            <p className="card text-center text-[14px] text-ink-2">Nothing has changed yet.</p>
          ) : (
            <div className="space-y-4">
              {[...byMonth].map(([m, list]) => (
                <div key={m}>
                  <h3 className="mb-1 px-1 text-[12px] font-medium text-muted">{monthLabel(m, true)}</h3>
                  <ul className="card divide-y divide-line p-0">
                    {list.map((c) => (
                      <li key={c.id} className="px-4 py-3 text-[14px]">
                        <span className="font-medium">{c.by.split(' ')[0]}</span> {c.summary}
                        <span className="block text-[12px] text-muted">{time.format(c.at)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
