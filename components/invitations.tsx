import { GroupDot } from '@/components/group-ui';
import { acceptInvite, declineInvite } from '@/lib/actions/groups';
import type { InvitationView } from '@/lib/data/groups';

/** Group invitations sent to the signed-in person's email, each with Accept and Decline. */
export function Invitations({ invites, title = 'Invitations' }: { invites: readonly InvitationView[]; title?: string }) {
  if (invites.length === 0) return null;
  return (
    <section aria-labelledby="invitations-title">
      <h2 id="invitations-title" className="eyebrow mb-2 px-1">
        {title}
      </h2>
      <ul className="space-y-2">
        {invites.map((i) => (
          <li key={i.id} className="card space-y-3">
            <div className="flex items-center gap-3">
              <GroupDot color={i.groupColor} name={i.groupName} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{i.groupName}</span>
                <span className="block truncate text-[13px] text-muted">
                  {i.from ? `${i.from} invited you` : 'You’re invited'} · {i.memberCount} {i.memberCount === 1 ? 'person' : 'people'}
                </span>
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <form action={declineInvite}>
                <input type="hidden" name="inviteId" value={i.id} />
                <button className="btn-ghost h-10 w-full text-[14px]">Decline</button>
              </form>
              <form action={acceptInvite}>
                <input type="hidden" name="inviteId" value={i.id} />
                <button className="btn-primary h-10 w-full text-[14px]">Accept</button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
