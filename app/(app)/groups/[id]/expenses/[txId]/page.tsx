import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmButton } from '@/components/forms';
import { TxRow, whoFn } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { ReceiptViewer } from '@/components/receipt-viewer';
import { TxForm } from '@/components/tx-form';
import { deleteGroupTransaction } from '@/lib/actions/groups';
import { requireUser, userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';
import { describeRule } from '@/lib/recurrence';
import { toTxInitial, txFormProps } from '@/lib/view/tx-form-props';

export const metadata: Metadata = { title: 'Entry' };

export default async function EditGroupEntry({ params }: { params: Promise<{ id: string; txId: string }> }) {
  const [{ id, txId }, user, today] = await Promise.all([params, requireUser(), userToday()]);
  const group = await groupForUser(id, user.id, today);
  const v = group?.transactions.find((t) => t.tx.id === txId);
  if (!group || !v) notFound();
  const rec = v.recurrenceId ? group.recurrences.find((r) => r.id === v.recurrenceId) : undefined;
  const title = v.tx.type === 'transfer' ? 'Transfer' : v.tx.type === 'income' ? 'Income' : 'Expense';

  if (!group.canEdit) {
    return (
      <>
        <PageHeader title={title} back={`/groups/${group.id}/transactions`} />
        <ul className="card p-0">
          <li>
            <TxRow g={group} v={v} who={whoFn(group)} />
          </li>
        </ul>
        {v.receiptId ? <ReceiptViewer src={`/api/receipts/${v.receiptId}`} className="mt-4" /> : null}
      </>
    );
  }

  const { members, rates } = await txFormProps(group);
  return (
    <>
      <PageHeader title={`Edit ${title.toLowerCase()}`} back={`/groups/${group.id}`} />
      {rec ? (
        <p className="mb-4 rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">
          Made by a repeating entry ({describeRule(rec.rule, rec.startDate)}). Changes here affect only this one. Stop the repeat in Settings.
        </p>
      ) : null}
      <TxForm groupId={group.id} groupCurrency={group.currency} members={members} me={group.me.id} today={today} rates={rates} initial={toTxInitial(v)} />
      <form action={deleteGroupTransaction} className="mt-3">
        <input type="hidden" name="groupId" value={group.id} />
        <input type="hidden" name="id" value={v.tx.id} />
        <ConfirmButton className="btn w-full text-bad" confirmLabel="Tap again to delete">
          Delete
        </ConfirmButton>
      </form>
    </>
  );
}
