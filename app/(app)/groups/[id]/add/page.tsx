import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { TxForm } from '@/components/tx-form';
import { requireUser, userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';
import type { TxType } from '@/lib/group-config';
import { txFormProps } from '@/lib/view/tx-form-props';

export const metadata: Metadata = { title: 'Add' };

export default async function AddGroupEntry({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [{ id }, sp, user, today] = await Promise.all([params, searchParams, requireUser(), userToday()]);
  const group = await groupForUser(id, user.id, today);
  if (!group) notFound();
  if (!group.canEdit) redirect(`/groups/${group.id}`);
  const t = sp['type'];
  const type: TxType = t === 'income' || t === 'transfer' ? t : 'expense';
  const { members, rates } = await txFormProps(group);
  return (
    <>
      <PageHeader title={`New entry · ${group.name}`} back={sp['from'] === 'add' ? `/add${type === 'income' ? '?kind=income' : ''}` : `/groups/${group.id}`} />
      <TxForm groupId={group.id} groupCurrency={group.currency} members={members} me={group.me.id} today={today} rates={rates} defaultType={type} />
    </>
  );
}
