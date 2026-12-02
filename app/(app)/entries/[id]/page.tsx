import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { EntryForm } from '@/components/entry-form';
import { ConfirmButton } from '@/components/forms';
import { PageHeader } from '@/components/page-header';
import { deleteEntry } from '@/lib/actions/personal';
import { requireUser } from '@/lib/auth';
import { UUID } from '@/lib/data/groups';
import { accountsFor } from '@/lib/data/accounts';
import { entryById, recentAccountIds } from '@/lib/data/personal';
import { currencySymbol } from '@/lib/format';

export const metadata: Metadata = { title: 'Edit entry' };

export default async function EntryPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireUser()]);
  const entry = UUID.test(id) ? await entryById(user.id, id) : null;
  if (!entry) notFound();
  const [accounts, recent] = await Promise.all([accountsFor(user.id), recentAccountIds(user.id)]);
  return (
    <>
      <PageHeader title="Edit entry" back="/home" />
      <EntryForm currencySymbol={currencySymbol(entry.currency)} initial={entry} accounts={accounts} recentAccountIds={recent} />
      <form action={deleteEntry} className="mt-3">
        <input type="hidden" name="id" value={entry.id} />
        <ConfirmButton className="btn w-full text-bad" confirmLabel="Tap again to delete">
          Delete entry
        </ConfirmButton>
      </form>
    </>
  );
}
