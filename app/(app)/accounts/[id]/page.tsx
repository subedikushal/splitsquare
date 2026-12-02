import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AccountForm } from '@/components/account-form';
import { EntryList } from '@/components/entry-list';
import { ConfirmButton } from '@/components/forms';
import { PageHeader } from '@/components/page-header';
import { accountKind, isCredit } from '@/lib/accounts';
import { deleteAccount } from '@/lib/actions/accounts';
import { requireUser, userToday } from '@/lib/auth';
import { UUID } from '@/lib/data/groups';
import { accountById } from '@/lib/data/accounts';
import { entriesForAccount } from '@/lib/data/personal';
import { money, monthLabel } from '@/lib/format';

export const metadata: Metadata = { title: 'Card' };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, today] = await Promise.all([params, requireUser(), userToday()]);
  const account = UUID.test(id) ? await accountById(user.id, id) : null;
  if (!account) notFound();
  const entries = await entriesForAccount(user.id, account.id, 100);
  const month = today.slice(0, 7);
  const thisMonth = entries.filter((e) => e.date.startsWith(month) && e.date <= today && e.currency === user.currency);
  const spent = thisMonth.filter((e) => e.kind === 'expense').reduce((a, e) => a + e.amount, 0);
  const received = thisMonth.filter((e) => e.kind === 'income').reduce((a, e) => a + e.amount, 0);
  const k = accountKind(account.kind);

  return (
    <div className="space-y-6">
      <PageHeader title={account.name} back="/profile" />

      <section className="card">
        <p className="text-[13px] text-ink-2">
          {isCredit(account) ? 'Charged' : 'Spent'} in {monthLabel(month, true)}
        </p>
        <p className="mt-1 text-[36px] leading-none font-semibold tracking-tight text-expense tabular-nums">{money(spent, user.currency)}</p>
        <p className="mt-2 text-[13px] text-muted">
          {k.icon} {k.label}
          {received ? ` · ${money(received, user.currency)} paid in` : ''}
        </p>
      </section>

      <section>
        <h2 className="eyebrow mb-2 px-1">Entries</h2>
        {entries.length ? (
          <EntryList entries={entries} today={today} />
        ) : (
          <p className="card text-center text-[14px] text-ink-2">
            Nothing on this {isCredit(account) || account.kind === 'debit' ? 'card' : 'account'} yet. Pick it when you add an expense.
          </p>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Edit</h2>
        <AccountForm key={`${account.name}-${account.kind}`} account={account} />
      </section>

      <form action={deleteAccount}>
        <input type="hidden" name="id" value={account.id} />
        <ConfirmButton className="btn w-full text-bad" confirmLabel="Tap again: entries stay, without a card">
          Remove {account.name}
        </ConfirmButton>
      </form>
    </div>
  );
}
