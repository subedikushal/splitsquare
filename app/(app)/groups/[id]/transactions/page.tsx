import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { GroupTabs, TxRow, whoFn } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { requireUser, userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';
import { money } from '@/lib/format';
import { GROUP_CATEGORIES } from '@/lib/group-config';
import { filterParams, filterTransactions, hasFilters, readFilters } from '@/lib/view/filters';

export const metadata: Metadata = { title: 'Entries' };

/** Rows per page; "Show more" adds this many again. Big groups stay quick to load. */
const PAGE = 50;

export default async function GroupTransactions({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp, user, today] = await Promise.all([params, searchParams, requireUser(), userToday()]);
  const g = await groupForUser(id, user.id, today);
  if (!g) notFound();
  const f = readFilters(sp);
  const list = filterTransactions(g, f);
  const who = whoFn(g);
  const expenses = list.filter((v) => v.tx.type === 'expense' && !v.future).reduce((a, v) => a + v.groupTotal, 0);
  const qs = filterParams(f);
  const filtered = hasFilters(f);
  const shownParam = Number(Array.isArray(sp['show']) ? sp['show'][0] : sp['show']);
  const shown = Number.isInteger(shownParam) && shownParam > PAGE ? Math.min(shownParam, list.length) : PAGE;
  const moreHref = `/groups/${g.id}/transactions?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(qs)), show: String(shown + PAGE) }).toString()}`;

  return (
    <div>
      <PageHeader title={g.name} back="/groups" />
      <GroupTabs id={g.id} active="transactions" />

      <form className="card mb-4 space-y-3" role="search">
        <input type="search" name="q" defaultValue={f.q} className="input" placeholder="Search description, person or amount" aria-label="Search" />
        <details open={filtered && !f.q}>
          <summary className="cursor-pointer text-[13px] font-medium text-ink-2">Filters</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label>
              <span className="label">Type</span>
              <select name="type" defaultValue={f.type} className="input appearance-none">
                <option value="">All</option>
                <option value="expense">Expenses</option>
                <option value="income">Incomes</option>
                <option value="transfer">Transfers</option>
              </select>
            </label>
            <label>
              <span className="label">Person</span>
              <select name="member" defaultValue={f.member} className="input appearance-none">
                <option value="">Anyone</option>
                {g.members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2">
              <span className="label">Category</span>
              <select name="category" defaultValue={f.category} className="input appearance-none">
                <option value="">Any</option>
                {GROUP_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.icon} {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="label">From</span>
              <input type="date" name="from" defaultValue={f.from} className="input" />
            </label>
            <label>
              <span className="label">To</span>
              <input type="date" name="to" defaultValue={f.to} className="input" />
            </label>
          </div>
        </details>
        <div className="flex gap-2">
          <button className="btn-primary flex-1">Search</button>
          {filtered ? (
            <Link href={`/groups/${g.id}/transactions`} className="btn-ghost px-4">
              Clear
            </Link>
          ) : null}
        </div>
      </form>

      <div className="mb-2 flex items-center justify-between px-1 text-[13px]">
        <span className="text-ink-2">
          {list.length} {list.length === 1 ? 'entry' : 'entries'}
          {expenses ? ` · ${money(expenses, g.currency)} spent` : ''}
        </span>
        <span className="flex gap-3 font-medium">
          <a href={`/api/groups/${g.id}/export?format=csv${qs ? `&${qs}` : ''}`} className="text-ink-2" download>
            CSV
          </a>
          <a href={`/api/groups/${g.id}/export?format=xlsx${qs ? `&${qs}` : ''}`} className="text-ink-2" download>
            Excel
          </a>
        </span>
      </div>
      {list.length === 0 ? (
        <p className="card text-center text-[14px] text-ink-2">{filtered ? 'Nothing matches.' : 'No entries yet.'}</p>
      ) : (
        <>
          <ul className="card divide-y divide-line p-0">
            {list.slice(0, shown).map((v) => (
              <li key={v.tx.id}>
                <TxRow g={g} v={v} who={who} />
              </li>
            ))}
          </ul>
          {list.length > shown ? (
            <Link href={moreHref} scroll={false} className="btn-ghost mt-3 w-full">
              Show more ({list.length - shown} left)
            </Link>
          ) : null}
        </>
      )}
    </div>
  );
}
