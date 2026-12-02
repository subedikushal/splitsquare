import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { JoinForm } from '@/components/forms';
import { PageHeader } from '@/components/page-header';
import { requireUser } from '@/lib/auth';
import { groupByInvite } from '@/lib/data/groups';

export const metadata: Metadata = { title: 'Join group' };

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const [{ code }, user] = await Promise.all([params, requireUser()]);
  const group = /^[\w-]{6,20}$/.test(code) ? await groupByInvite(code) : null;
  if (!group) {
    return (
      <>
        <PageHeader title="Invite not found" back="/groups" />
        <p className="card text-ink-2">This invite link is not valid any more. Ask your friend to send it again.</p>
      </>
    );
  }
  if (group.members.some((m) => m.userId === user.id)) redirect(`/groups/${group.id}`);
  // Invited with this email: joining matches them to that invite, so there is nothing to choose.
  const invited = user.email !== null && group.members.some((m) => m.userId === null && m.email === user.email);
  // Older groups may have people added by name only; someone joining can take over one of those.
  const open = invited ? [] : group.members.filter((m) => m.userId === null && m.active && m.email === null).map((m) => ({ id: m.id, name: m.name }));
  const count = group.members.filter((m) => !m.pending).length;
  return (
    <>
      <PageHeader title={`Join ${group.name}`} />
      <p className="mb-5 text-ink-2">
        {count} {count === 1 ? 'person' : 'people'} · amounts in {group.currency}
      </p>
      {invited ? <p className="mb-4 text-ink-2">You were invited with your email. You’ll show up as {user.name}; change that anytime in your profile.</p> : null}
      <JoinForm code={code} open={open} myName={user.name} />
    </>
  );
}
