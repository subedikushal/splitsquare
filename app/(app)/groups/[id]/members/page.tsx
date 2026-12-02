import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AddMemberForm, ConfirmButton, CopyLink, ResendInviteButton } from '@/components/forms';
import { cancelInvite } from '@/lib/actions/groups';
import { Avatar, GroupTabs } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { requireUser, userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';
import { dayLabel, money, signedMoney } from '@/lib/format';
import { permissionLabel } from '@/lib/group-config';

export const metadata: Metadata = { title: 'People' };

export default async function GroupMembers({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, today] = await Promise.all([params, requireUser(), userToday()]);
  const g = await groupForUser(id, user.id, today);
  if (!g) notFound();
  return (
    <div>
      <PageHeader title={g.name} back="/groups" />
      <GroupTabs id={g.id} active="members" />
      <ul className="card divide-y divide-line p-0">
        {g.members.map((m) => {
          const b = g.balances.get(m.id) ?? 0;
          const notes = [
            m.userId ? permissionLabel(m.permission) : m.email ? `Invited · ${m.email}` : 'No email yet',
            m.weight !== '1' ? `share ${m.weight}` : '',
            m.active ? '' : 'left the group',
          ].filter(Boolean);
          return (
            <li key={m.id}>
              <Link href={`/groups/${g.id}/members/${m.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2">
                <Avatar member={m} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {m.name}
                    {m.id === g.me.id ? <span className="font-normal text-muted"> (you)</span> : null}
                  </span>
                  <span className="block truncate text-[12px] text-muted">
                    Spent {money(g.spent.get(m.id) ?? 0, g.currency)} · {notes.join(' · ')}
                  </span>
                </span>
                <span className={`text-[14px] font-medium tabular-nums ${b > 0 ? 'text-good' : b < 0 ? 'text-bad' : 'text-muted'}`}>{signedMoney(b, g.currency)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 px-1 text-[12px] text-muted">Plus means the group owes them; minus means they owe the group.</p>
      {g.invites.length ? (
        <section className="mt-5">
          <h2 className="eyebrow mb-2 px-1">Waiting to accept · {g.invites.length}</h2>
          <ul className="card divide-y divide-line p-0">
            {g.invites.map((i) => (
              <li key={i.id} className="flex items-center gap-2 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{i.email}</span>
                  <span className="block text-[12px] text-muted">Invited {dayLabel(i.at.toISOString().slice(0, 10))} · not in balances yet</span>
                </span>
                {g.canEdit ? (
                  <>
                    <ResendInviteButton groupId={g.id} inviteId={i.id} />
                    <form action={cancelInvite}>
                      <input type="hidden" name="groupId" value={g.id} />
                      <input type="hidden" name="inviteId" value={i.id} />
                      <ConfirmButton className="h-9 px-2 text-[13px] font-medium text-bad" confirmLabel="Cancel it?">
                        Cancel
                      </ConfirmButton>
                    </form>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {g.canEdit ? (
        <div className="mt-5 space-y-3">
          {g.members.some((m) => !m.userId && !m.email && m.active) ? (
            <p className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">Some people have no email yet. Tap them to add one, so they get updates and can join.</p>
          ) : null}
          <AddMemberForm groupId={g.id} />
          {g.inviteActive ? (
            <CopyLink path={`/join/${g.inviteCode}`} />
          ) : (
            <p className="px-1 text-[13px] text-muted">The invite link is off. An owner can turn it on in Settings.</p>
          )}
        </div>
      ) : null}
    </div>
  );
}
