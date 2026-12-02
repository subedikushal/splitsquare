import Link from 'next/link';
import type { Metadata } from 'next';
import { GroupDot } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { requireUser, userToday } from '@/lib/auth';
import { Invitations } from '@/components/invitations';
import { groupsForUser, invitationsFor, type GroupSummary } from '@/lib/data/groups';
import { balanceWords, signedMoney } from '@/lib/format';

export const metadata: Metadata = { title: 'Groups' };

function GroupCard({ g }: { g: GroupSummary }) {
  return (
    <Link href={`/groups/${g.id}`} className="card flex items-center gap-3 active:bg-surface-2">
      <GroupDot color={g.color} name={g.name} size="lg" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{g.name}</span>
        <span className="text-[13px] text-muted">
          {g.memberCount} {g.memberCount === 1 ? 'person' : 'people'}
        </span>
      </span>
      <span className={`text-[15px] font-semibold tabular-nums ${g.myBalance > 0 ? 'text-good' : g.myBalance < 0 ? 'text-bad' : 'text-muted'}`}>
        <span aria-hidden>{signedMoney(g.myBalance, g.currency)}</span>
        <span className="sr-only">{balanceWords(g.myBalance, g.currency)}</span>
      </span>
    </Link>
  );
}

export default async function GroupsPage() {
  const [user, today] = await Promise.all([requireUser(), userToday()]);
  const [groups, invites] = await Promise.all([groupsForUser(user.id, today), invitationsFor(user.id, user.email)]);
  const current = groups.filter((g) => !g.archived);
  const archived = groups.filter((g) => g.archived);
  return (
    <>
      <PageHeader
        title="Groups"
        action={
          <Link href="/groups/new" className="btn-primary h-9 px-4 text-[14px]">
            New group
          </Link>
        }
      />
      <div className="mb-5 empty:hidden">
        <Invitations invites={invites} />
      </div>
      {groups.length === 0 ? (
        <div className="card py-10 text-center">
          <p className="font-medium">Split costs with friends</p>
          <p className="mx-auto mt-1 max-w-64 text-[14px] text-ink-2">Make a group for a trip or a shared flat, then send friends the invite link or QR code.</p>
          <Link href="/groups/new" className="btn-primary mt-5">
            Create a group
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {current.map((g) => (
            <li key={g.id}>
              <GroupCard g={g} />
            </li>
          ))}
        </ul>
      )}
      {archived.length ? (
        <details className="mt-6">
          <summary className="eyebrow cursor-pointer px-1">Archived ({archived.length})</summary>
          <ul className="mt-2 space-y-3 opacity-80">
            {archived.map((g) => (
              <li key={g.id}>
                <GroupCard g={g} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
