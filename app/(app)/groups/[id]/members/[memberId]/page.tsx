import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConfirmButton, MemberForm } from '@/components/forms';
import { Avatar } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { removeMember } from '@/lib/actions/groups';
import { requireUser, userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';

export const metadata: Metadata = { title: 'Person' };

export default async function MemberPage({ params }: { params: Promise<{ id: string; memberId: string }> }) {
  const [{ id, memberId }, user, today] = await Promise.all([params, requireUser(), userToday()]);
  const g = await groupForUser(id, user.id, today);
  const m = g?.members.find((x) => x.id === memberId);
  if (!g || !m) notFound();
  const self = m.id === g.me.id;
  const used = g.transactions.some((t) => t.tx.paidBy.some((p) => p.memberId === m.id) || t.tx.split.members.some((s) => s.memberId === m.id));
  const canRemove = g.canEdit && !m.userId && !used;
  return (
    <>
      <PageHeader title={self ? 'You' : m.name} back={`/groups/${g.id}/members`} />
      <div className="mb-5 flex items-center gap-3">
        <Avatar member={m} size={9} />
        <p className="text-[14px] text-ink-2">
          {m.userId
            ? `${m.name}${self ? ' (you)' : ''} · joined`
            : m.email
              ? `Invited at ${m.email}. They join by signing in with that email.`
              : 'Has not joined yet, and has no email. Add one below.'}
        </p>
      </div>
      <MemberForm
        groupId={g.id}
        canEdit={self || g.canEdit}
        canSetPermission={g.isOwner && !self}
        member={{
          id: m.id,
          name: m.name,
          weight: m.weight,
          active: m.active,
          permission: m.permission,
          joined: Boolean(m.userId),
          isMe: self,
          email: m.email,
        }}
      />
      {canRemove ? (
        <form action={removeMember} className="mt-3">
          <input type="hidden" name="groupId" value={g.id} />
          <input type="hidden" name="memberId" value={m.id} />
          <ConfirmButton className="btn w-full text-bad" confirmLabel="Tap again to remove">
            Remove from group
          </ConfirmButton>
        </form>
      ) : null}
    </>
  );
}
