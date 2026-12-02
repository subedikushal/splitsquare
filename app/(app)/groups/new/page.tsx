import type { Metadata } from 'next';
import { NewGroupForm } from '@/components/forms';
import { PageHeader } from '@/components/page-header';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'New group' };

export default async function NewGroupPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader title="New group" back="/groups" />
      <NewGroupForm currency={user.currency} />
    </>
  );
}
