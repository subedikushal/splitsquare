import Link from 'next/link';
import type { Metadata } from 'next';
import { EntryForm } from '@/components/entry-form';
import { GroupDot } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { requireUser, userToday } from '@/lib/auth';
import { accountsFor } from '@/lib/data/accounts';
import { recentAccountIds } from '@/lib/data/personal';
import { groupsForUser } from '@/lib/data/groups';
import { currencySymbol } from '@/lib/format';

export const metadata: Metadata = { title: 'Add' };

export default async function AddPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [user, today, params] = await Promise.all([requireUser(), userToday(), searchParams]);
  const kind = params['kind'] === 'income' ? 'income' : 'expense';
  const [allGroups, accounts, recent] = await Promise.all([groupsForUser(user.id, today), accountsFor(user.id), recentAccountIds(user.id)]);
  const groups = allGroups.filter((g) => !g.archived);
  return (
    <>
      <PageHeader title="New entry" back="/home" />
      {groups.length ? (
        <nav aria-label="Add to a group" className="-mx-4 mb-5 overflow-x-auto px-4">
          <ul className="flex w-max gap-2">
            <li className="self-center pr-1 text-[13px] text-muted">Shared?</li>
            {groups.map((g) => (
              <li key={g.id}>
                <Link
                  href={`/groups/${g.id}/add?from=add${kind === 'income' ? '&type=income' : ''}`}
                  className="flex items-center gap-2 rounded-full bg-surface-2 py-1 pr-3.5 pl-1 text-[13px] font-medium"
                >
                  <GroupDot color={g.color} name={g.name} />
                  {g.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <EntryForm
        key={kind}
        currencySymbol={currencySymbol(user.currency)}
        accounts={accounts}
        recentAccountIds={recent}
        initial={{ id: '', kind, amount: null, category: kind === 'income' ? 'salary' : 'food', note: '', date: today, accountId: null }}
      />
    </>
  );
}
