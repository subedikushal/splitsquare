import Link from 'next/link';
import type { Account } from '@/lib/accounts';
import { categoryOf } from '@/lib/categories';
import type { Entry } from '@/lib/data/personal';
import { dayLabel, money } from '@/lib/format';

/** Entries grouped by day. `accounts` names the card on each entry; leave it out when every entry is on the same card. */
export function EntryList({ entries, today, accounts = [] }: { entries: readonly Entry[]; today: string; accounts?: readonly Account[] }) {
  const cardName = new Map(accounts.map((a) => [a.id, a.name]));
  const byDay = new Map<string, Entry[]>();
  for (const e of entries) byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]);
  return (
    <div className="space-y-5">
      {[...byDay.entries()].map(([day, list]) => (
        <section key={day}>
          <h3 className="eyebrow mb-2 px-1">{day === today ? 'Today' : dayLabel(day)}</h3>
          <ul className="card divide-y divide-line p-0">
            {list.map((e) => {
              const c = categoryOf(e.kind, e.category);
              const card = e.accountId ? cardName.get(e.accountId) : undefined;
              const subtitle = [e.note ? c.label : '', card ?? ''].filter(Boolean).join(' · ');
              return (
                <li key={e.id}>
                  <Link href={`/entries/${e.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2">
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-[18px]" aria-hidden>
                      {c.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.note || c.label}</span>
                      {subtitle ? <span className="block truncate text-[13px] text-muted">{subtitle}</span> : null}
                    </span>
                    <span className={`font-medium tabular-nums ${e.kind === 'income' ? 'text-income' : 'text-expense'}`}>
                      {e.kind === 'income' ? '+' : '−'}
                      {money(e.amount, e.currency)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
