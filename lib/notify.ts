import 'server-only';
import { after } from 'next/server';
import type { GroupMember, GroupView } from './data/groups';
import { addedToGroupEmail, groupChangeEmail, type EmailMessage } from './email-content';
import { sendEmails } from './email';
import { pushTo } from './push';
import { SITE_URL } from './site';

interface GroupRef {
  readonly id: string;
  readonly name: string;
  readonly inviteCode: string;
  readonly inviteActive: boolean;
}

/** Where a link in an email should go: the group for people who joined, the invite for everyone else. */
export function groupLink(g: GroupRef, joined: boolean): string {
  if (joined) return `${SITE_URL}/groups/${g.id}`;
  return g.inviteActive ? `${SITE_URL}/join/${g.inviteCode}` : SITE_URL;
}

/**
 * Tells everyone else in the group what changed: a pop-up notification on their devices and an email.
 * Runs after the response, so saving never waits for it. People who left the group are skipped.
 */
export function notifyGroupChange(view: GroupView, actorUserId: string, summary: string): void {
  const actor = view.me.name;
  const others = view.members.filter((m) => m.userId !== actorUserId && m.active);
  after(async () => {
    const userIds = others.map((m) => m.userId).filter((u): u is string => u !== null);
    const emails = others
      .filter((m): m is GroupMember & { email: string } => m.email !== null && m.emailNotify)
      .map((m) => groupChangeEmail({ to: m.email, group: view.name, actor, summary, url: groupLink(view, Boolean(m.userId)), joined: Boolean(m.userId) }));
    await Promise.all([pushTo(userIds, { title: view.name, body: `${actor} ${summary}`, url: `/groups/${view.id}` }), sendEmails(emails)]);
  });
}

/** Welcomes people who were just added: an email to each, and a notification for those who already use the app. */
/** Invitation email and push for people invited to a group. */
export function notifyAdded(group: GroupRef, actor: string, people: readonly { name: string; email: string; userId: string | null }[]): void {
  if (people.length === 0) return;
  after(async () => {
    const emails: EmailMessage[] = people.map((p) => addedToGroupEmail({ to: p.email, group: group.name, actor, url: `${SITE_URL}/invites`, joined: Boolean(p.userId) }));
    const userIds = people.map((p) => p.userId).filter((u): u is string => u !== null);
    await Promise.all([pushTo(userIds, { title: group.name, body: `${actor} invited you to the group`, url: '/invites' }), sendEmails(emails)]);
  });
}
