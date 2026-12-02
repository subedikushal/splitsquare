import Link from 'next/link';
import type { Metadata } from 'next';
import { Invitations } from '@/components/invitations';
import { PageHeader } from '@/components/page-header';
import { requireUser } from '@/lib/auth';
import { invitationsFor } from '@/lib/data/groups';

export const metadata: Metadata = { title: 'Invitations' };

export default async function InvitesPage() {
  const user = await requireUser();
  const invites = await invitationsFor(user.id, user.email);
  return (
    <div className="space-y-5">
      <PageHeader title="Invitations" back="/groups" />
      {invites.length ? (
        <>
          <p className="text-[14px] text-ink-2">You’re only added to a group once you accept. Until then you’re not in its balances.</p>
          <Invitations invites={invites} title="Waiting for you" />
        </>
      ) : (
        <div className="card text-center text-ink-2">
          <p className="font-medium text-ink">No invitations right now</p>
          <p className="mt-1 text-[14px]">Invites sent to {user.email ?? 'your email'} show up here. If a friend used another email, ask them to invite this one.</p>
          <Link href="/groups" className="btn-ghost mt-3 inline-flex h-9 px-4 text-[14px]">
            Go to groups
          </Link>
        </div>
      )}
    </div>
  );
}
