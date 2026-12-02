'use server';

import { randomBytes } from 'node:crypto';
import { and, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUser, userToday, type AppUser } from '../auth';
import { db, schema } from '../db';
import type { StoredItem, StoredPayment, StoredSplit } from '../db/schema';
import { groupForUser, membership, UUID, type GroupView } from '../data/groups';
import type { FormState } from '../form-state';
import { money } from '../format';
import { GROUP_CATEGORIES, isGroupColor } from '../group-config';
import { isEmail, nameFromEmail, normalizeEmail, parseEmails, reminderEmail, uniqueName } from '../email-content';
import { sendEmails } from '../email';
import { groupLink, notifyAdded, notifyGroupChange } from '../notify';
import { pushTo } from '../push';
import { rateBetween, usdRates } from '../rates';
import { nextAfter, ruleFromKey } from '../recurrence';
import { allocate, cents, memberId, parseAmount, parseRate, parseWeight, SplitError, validateTransaction, type Transaction } from '../splitter';
import { amount, currency, date, fail, fields, repeat, text, uuid } from './shared';

const READ = 10;
const WRITE = 20;
const OWNER = 30;

const newInviteCode = (): string => randomBytes(9).toString('base64url');

/** Signs in, loads the group and checks the user's permission in it. Redirects when not allowed. */
async function requireGroup(groupId: unknown, need: number): Promise<{ user: AppUser; view: GroupView; today: string }> {
  const user = await requireUser();
  const id = uuid.safeParse(groupId);
  if (!id.success) redirect('/groups');
  const today = await userToday();
  const view = await groupForUser(id.data, user.id, today);
  if (!view) redirect('/groups');
  if (view.me.permission < need) redirect(`/groups/${view.id}`);
  return { user, view, today };
}

/** Writes a history line and notifies the other people in the group. */
async function record(view: GroupView, user: AppUser, action: string, summary: string, notify = true): Promise<void> {
  await db.insert(schema.groupChanges).values({ groupId: view.id, userId: user.id, action, summary });
  if (notify) notifyGroupChange(view, user.id, summary);
}

const emailField = z
  .string()
  .transform(normalizeEmail)
  .refine((e) => e.length > 0, 'Enter their email, so they get updates.')
  .refine(isEmail, 'Enter a valid email, like sam@example.com.');

/** App users with these emails, by lower-case email. */
async function usersByEmail(emails: readonly string[]): Promise<Map<string, { id: string; name: string }>> {
  if (emails.length === 0) return new Map();
  const rows = await db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email })
    .from(schema.users)
    .where(inArray(sql`lower(${schema.users.email})`, [...emails]));
  return new Map(rows.filter((r) => r.email).map((r) => [r.email!.toLowerCase(), { id: r.id, name: r.name }]));
}

/** The people behind these emails: app users by their own name, everyone else by a name made from the email. */
async function invitees(emails: readonly string[], taken: Iterable<string>): Promise<{ name: string; email: string; userId: string | null }[]> {
  const known = await usersByEmail(emails);
  const names = [...taken];
  return emails.map((email) => {
    const user = known.get(email);
    const name = uniqueName(user?.name.slice(0, 40) || nameFromEmail(email), names);
    names.push(name);
    return { name, email, userId: user?.id ?? null };
  });
}

function done(groupId: string, to?: string): never {
  revalidatePath('/', 'layout');
  redirect(to ?? `/groups/${groupId}`);
}

// ---------- groups ----------

const groupSchema = z.object({
  name: text(60, 'The name').min(1, 'Give the group a name.'),
  currency,
  color: z.string().refine(isGroupColor, 'Pick a colour.').default('slate'),
  emails: text(5000, 'The list of emails'),
});

export async function createGroup(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = groupSchema.safeParse(fields(form));
  if (!parsed.success) return fail(parsed.error);
  const { name, currency: cur, color } = parsed.data;
  const { emails: listed, invalid } = parseEmails(parsed.data.emails);
  if (invalid.length) return { error: `“${invalid[0]}” isn’t an email address. Fix or remove it.` };
  const emails = listed.filter((e) => e !== user.email);
  if (emails.length > 49) return { error: 'A group can have at most 50 people.' };

  const code = newInviteCode();
  const [group] = await db.insert(schema.groups).values({ name, currency: cur, color, inviteCode: code, createdBy: user.id }).returning({ id: schema.groups.id });
  if (!group) return { error: 'Could not create the group.' };
  const added = await invitees(emails, [user.name]);
  await db.insert(schema.groupMembers).values([
    { groupId: group.id, name: user.name.slice(0, 40), userId: user.id, permission: OWNER, email: user.email },
    // Invitations: they join the group only when they accept.
    ...added.map((p) => ({ groupId: group.id, name: p.name, email: p.email, pending: true, invitedBy: user.id })),
  ]);
  await db.insert(schema.groupChanges).values({ groupId: group.id, userId: user.id, action: 'group', summary: `created the group “${name}”` });
  notifyAdded({ id: group.id, name, inviteCode: code, inviteActive: true }, user.name, added);
  done(group.id);
}

export async function updateGroup(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const parsed = z
    .object({
      name: text(60, 'The name').min(1, 'Give the group a name.'),
      color: z.string().refine(isGroupColor, 'Pick a colour.'),
      currency,
    })
    .safeParse(fields(form));
  if (!parsed.success) return fail(parsed.error);
  const { name, color, currency: cur } = parsed.data;
  await db.update(schema.groups).set({ name, color, currency: cur }).where(eq(schema.groups.id, view.id));
  if (cur !== view.currency) {
    // Re-express every entry's rate in the new group currency so balances keep their value.
    const factor = parseRate(rateBetween(await usdRates(), view.currency, cur));
    for (const t of view.transactions) {
      const rate = t.tx.currency === cur ? '1' : String(Number((parseRate(t.tx.rate) * factor).toPrecision(8)));
      await db.update(schema.groupTransactions).set({ rate }).where(eq(schema.groupTransactions.id, t.tx.id));
    }
  }
  await record(view, user, 'group', `updated the group settings`, false);
  revalidatePath('/', 'layout');
  return { ok: 'Saved.' };
}

export async function updateSharing(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), OWNER);
  const parsed = z
    .object({ inviteActive: z.enum(['on', 'off']).default('off'), defaultPermission: z.coerce.number().refine((n) => n === READ || n === WRITE) })
    .safeParse({ ...fields(form), inviteActive: form.get('inviteActive') === 'on' ? 'on' : 'off' });
  if (!parsed.success) return { error: 'Please check the sharing settings.' };
  await db
    .update(schema.groups)
    .set({ inviteActive: parsed.data.inviteActive === 'on', defaultPermission: parsed.data.defaultPermission })
    .where(eq(schema.groups.id, view.id));
  if (form.get('newLink') === '1') await db.update(schema.groups).set({ inviteCode: newInviteCode() }).where(eq(schema.groups.id, view.id));
  await record(view, user, 'group', 'changed how people can join', false);
  revalidatePath(`/groups/${view.id}`, 'layout');
  return { ok: 'Saved.' };
}

export async function setMinimize(form: FormData): Promise<void> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const minimize = form.get('minimize') === 'on';
  await db.update(schema.groups).set({ minimize }).where(eq(schema.groups.id, view.id));
  await record(view, user, 'group', `turned ${minimize ? 'on' : 'off'} “fewest payments”`, false);
  revalidatePath(`/groups/${view.id}`, 'layout');
}

export async function setArchived(form: FormData): Promise<void> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const archive = form.get('archive') === '1';
  await db
    .update(schema.groups)
    .set({ archivedAt: archive ? new Date() : null })
    .where(eq(schema.groups.id, view.id));
  await record(view, user, 'group', archive ? 'archived the group' : 'restored the group', false);
  done(view.id, archive ? '/groups' : `/groups/${view.id}`);
}

/** Leave a group. Your name stays on past expenses, so you can only leave once you are settled. */
export async function leaveGroup(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), READ);
  if ((view.balances.get(view.me.id) ?? 0) !== 0) return { error: 'Settle up first: your balance in this group is not zero.' };
  const others = view.members.filter((m) => m.userId !== null && m.userId !== user.id);
  if (others.length === 0) return { error: 'You are the only one here. Delete the group instead.' };
  if (view.isOwner && !others.some((m) => m.permission >= OWNER)) {
    // Hand ownership to the next person so the group is never left without an owner.
    const heir = others[0];
    if (heir) await db.update(schema.groupMembers).set({ permission: OWNER }).where(eq(schema.groupMembers.id, heir.id));
  }
  // Forget their email too, so someone who left gets no more updates.
  await db
    .update(schema.groupMembers)
    .set({ userId: null, permission: WRITE, email: null })
    .where(and(eq(schema.groupMembers.id, view.me.id), eq(schema.groupMembers.groupId, view.id)));
  await record(view, user, 'member', 'left the group');
  done(view.id, '/groups');
}

/** Delete a group with all its expenses. Owners can, and anyone once the creator has left. */
export async function deleteGroup(_: FormState, form: FormData): Promise<FormState> {
  const { view } = await requireGroup(form.get('groupId'), WRITE);
  if (!view.canDelete) return { error: 'Only an owner can delete the group.' };
  await db.delete(schema.groups).where(eq(schema.groups.id, view.id));
  done(view.id, '/groups');
}

export async function joinGroup(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const code = z
    .string()
    .regex(/^[\w-]{6,20}$/)
    .safeParse(form.get('code'));
  if (!code.success) return { error: 'This invite link is not valid.' };
  const [group] = await db.select().from(schema.groups).where(eq(schema.groups.inviteCode, code.data)).limit(1);
  if (!group || !group.inviteActive) return { error: 'This invite link is not valid any more.' };
  if (await membership(group.id, user.id)) redirect(`/groups/${group.id}`);

  // Someone added this person's email: that is who they are, whatever they picked.
  const [match] = user.email
    ? await db
        .select({ id: schema.groupMembers.id })
        .from(schema.groupMembers)
        .where(and(eq(schema.groupMembers.groupId, group.id), eq(schema.groupMembers.email, user.email), isNull(schema.groupMembers.userId)))
        .limit(1)
    : [];
  const claim = match?.id ?? String(form.get('claim') ?? 'new');
  if (match) {
    await db.update(schema.groupMembers).set({ pending: false }).where(eq(schema.groupMembers.id, match.id));
  }
  if (claim === 'new') {
    const others = await db.select({ name: schema.groupMembers.name }).from(schema.groupMembers).where(eq(schema.groupMembers.groupId, group.id));
    const clash = user.email
      ? await db
          .select({ id: schema.groupMembers.id })
          .from(schema.groupMembers)
          .where(and(eq(schema.groupMembers.groupId, group.id), eq(schema.groupMembers.email, user.email)))
          .limit(1)
      : [];
    await db.insert(schema.groupMembers).values({
      groupId: group.id,
      name: uniqueName(
        user.name.slice(0, 40),
        others.map((o) => o.name),
      ),
      userId: user.id,
      permission: group.defaultPermission,
      email: clash.length ? null : user.email,
    });
  } else {
    if (!UUID.test(claim)) return { error: 'Pick who you are.' };
    const claimed = await db
      .update(schema.groupMembers)
      .set({ userId: user.id, permission: group.defaultPermission, active: true })
      .where(
        and(
          eq(schema.groupMembers.id, claim),
          eq(schema.groupMembers.groupId, group.id),
          isNull(schema.groupMembers.userId),
          // A name added with someone else's email is theirs to claim, not this person's.
          user.email ? sql`(${schema.groupMembers.email} is null or ${schema.groupMembers.email} = ${user.email})` : isNull(schema.groupMembers.email),
        ),
      )
      .returning({ id: schema.groupMembers.id });
    if (claimed.length === 0) return { error: 'That name was added for someone else’s email, or someone already took it. Pick another.' };
  }
  const today = await userToday();
  const view = await groupForUser(group.id, user.id, today);
  if (view) await record(view, user, 'member', 'joined the group');
  done(group.id);
}

// ---------- members ----------

export async function addMember(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const parsed = z.object({ email: emailField }).safeParse(fields(form));
  if (!parsed.success) return fail(parsed.error);
  const { email } = parsed.data;
  if (view.members.length + view.invites.length >= 50) return { error: 'A group can have at most 50 people, counting invites.' };
  const same = view.members.find((m) => m.email === email);
  if (same) return { error: same.userId === user.id ? 'That’s your own email.' : `${same.name} is already in the group with that email.` };
  if (view.invites.some((i) => i.email === email)) return { error: `${email} is already invited. You can resend the invite below.` };
  const [person] = await invitees(
    [email],
    view.members.map((m) => m.name),
  );
  if (!person) return { error: 'Could not invite them.' };
  if (person.userId && view.members.some((m) => m.userId === person.userId)) return { error: 'That person is already in the group.' };
  await db.insert(schema.groupMembers).values({ groupId: view.id, name: person.name, email, pending: true, invitedBy: user.id, permission: view.defaultPermission });
  await record(view, user, 'member', `invited ${email}`, false);
  notifyAdded(view, view.me.name, [person]);
  revalidatePath(`/groups/${view.id}`, 'layout');
  return { ok: `Invited ${email}. They’ll show up in the group once they accept.` };
}

/** Takes back an invitation that has not been accepted. */
export async function cancelInvite(form: FormData): Promise<void> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const invite = view.invites.find((i) => i.id === form.get('inviteId'));
  if (invite) {
    await db.delete(schema.groupMembers).where(and(eq(schema.groupMembers.id, invite.id), eq(schema.groupMembers.pending, true)));
    await record(view, user, 'member', `cancelled the invite to ${invite.email}`, false);
  }
  revalidatePath(`/groups/${view.id}`, 'layout');
}

/** Sends the invitation email again. */
export async function resendInvite(_: FormState, form: FormData): Promise<FormState> {
  const { view } = await requireGroup(form.get('groupId'), WRITE);
  const invite = view.invites.find((i) => i.id === form.get('inviteId'));
  if (!invite) return { error: 'That invite is gone. They may have accepted it.' };
  const userId = (await usersByEmail([invite.email])).get(invite.email)?.id ?? null;
  notifyAdded(view, view.me.name, [{ name: invite.email, email: invite.email, userId }]);
  return { ok: 'Sent again.' };
}

/** The signed-in person accepts an invitation sent to their email, and joins the group. */
export async function acceptInvite(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = uuid.safeParse(form.get('inviteId'));
  if (!id.success || !user.email) redirect('/invites');
  const [row] = await db
    .select({ id: schema.groupMembers.id, groupId: schema.groupMembers.groupId, pending: schema.groupMembers.pending })
    .from(schema.groupMembers)
    .where(and(eq(schema.groupMembers.id, id.data), eq(schema.groupMembers.email, user.email), isNull(schema.groupMembers.userId)))
    .limit(1);
  if (!row) redirect('/invites');
  if (await membership(row.groupId, user.id)) {
    // Already in through another way: the invitation is not needed.
    if (row.pending) await db.delete(schema.groupMembers).where(eq(schema.groupMembers.id, row.id));
    done(row.groupId);
  }
  const [group] = await db.select({ defaultPermission: schema.groups.defaultPermission }).from(schema.groups).where(eq(schema.groups.id, row.groupId)).limit(1);
  await db
    .update(schema.groupMembers)
    .set({ userId: user.id, pending: false, active: true, ...(row.pending ? { name: user.name.slice(0, 40), permission: group?.defaultPermission ?? WRITE } : {}) })
    .where(and(eq(schema.groupMembers.id, row.id), isNull(schema.groupMembers.userId)));
  const view = await groupForUser(row.groupId, user.id, await userToday());
  if (view) await record(view, user, 'member', 'joined the group');
  done(row.groupId);
}

/** The signed-in person turns down an invitation sent to their email. */
export async function declineInvite(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = uuid.safeParse(form.get('inviteId'));
  if (id.success && user.email) {
    const gone = await db
      .delete(schema.groupMembers)
      .where(and(eq(schema.groupMembers.id, id.data), eq(schema.groupMembers.email, user.email), isNull(schema.groupMembers.userId), eq(schema.groupMembers.pending, true)))
      .returning({ groupId: schema.groupMembers.groupId });
    if (gone[0]) await db.insert(schema.groupChanges).values({ groupId: gone[0].groupId, userId: user.id, action: 'member', summary: 'declined the invite' });
  }
  revalidatePath('/', 'layout');
  redirect('/invites');
}

export async function updateMember(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), READ);
  const parsed = z
    .object({
      memberId: uuid,
      name: text(40, 'The name').optional(),
      weight: z.string().trim(),
      email: z.string().optional(),
      permission: z.coerce.number().optional(),
    })
    .safeParse(fields(form));
  if (!parsed.success) return fail(parsed.error);
  const { memberId: mid, name, weight, permission } = parsed.data;
  const target = view.members.find((m) => m.id === mid);
  if (!target) return { error: 'That person is no longer in the group.' };
  const self = target.id === view.me.id;
  if (!self && !view.canEdit) return { error: 'You can only view this group.' };
  try {
    if (parseWeight(weight) === 0n) return { error: 'The default share must be more than 0.' };
  } catch (e) {
    return { error: e instanceof SplitError ? e.message : 'Invalid share.' };
  }
  // People who joined use the name from their own profile; others go by what the group calls them.
  const label = target.userId ? target.name : name || target.name;
  if (!target.userId && view.members.some((m) => m.id !== mid && m.name.toLowerCase() === label.toLowerCase())) return { error: 'Someone in the group already has that name.' };
  const active = form.get('active') === 'on';
  if (!active && (view.balances.get(target.id) ?? 0) !== 0) return { error: `${target.name} still has a balance. Settle up before turning them off.` };

  const set: Partial<typeof schema.groupMembers.$inferInsert> = { weight, active };
  if (!target.userId) set.name = label;
  // People who have not joined are reached by email, so they must have one.
  let invite: { name: string; email: string; userId: string | null } | null = null;
  if (!target.userId) {
    const email = emailField.safeParse(parsed.data.email ?? '');
    if (!email.success) return fail(email.error);
    const other = view.members.find((m) => m.id !== mid && m.email === email.data);
    if (other) return { error: `${other.name} already has that email.` };
    if (view.invites.some((i) => i.email === email.data)) return { error: 'That email has a pending invite in this group.' };
    if (email.data !== target.email) {
      const userId = (await usersByEmail([email.data])).get(email.data)?.id ?? null;
      if (userId && view.members.some((m) => m.userId === userId)) return { error: 'That email belongs to someone already in the group.' };
      // They take this place when they accept; nobody is added without saying yes.
      set.email = email.data;
      invite = { name: label, email: email.data, userId };
    }
  }
  if (permission !== undefined && view.isOwner && target.userId && !self && [READ, WRITE, OWNER].includes(permission)) set.permission = permission;
  await db
    .update(schema.groupMembers)
    .set(set)
    .where(and(eq(schema.groupMembers.id, mid), eq(schema.groupMembers.groupId, view.id)));
  await record(view, user, 'member', self ? 'updated their details' : `updated ${label}`, false);
  if (invite) notifyAdded(view, view.me.name, [invite]);
  revalidatePath(`/groups/${view.id}`, 'layout');
  redirect(`/groups/${view.id}/members`);
}

export async function removeMember(form: FormData): Promise<void> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const mid = String(form.get('memberId') ?? '');
  const target = view.members.find((m) => m.id === mid);
  const used = view.transactions.some((t) => t.tx.paidBy.some((p) => p.memberId === mid) || t.tx.split.members.some((s) => s.memberId === mid));
  if (target && !target.userId && !used) {
    await db.delete(schema.groupMembers).where(and(eq(schema.groupMembers.id, target.id), eq(schema.groupMembers.groupId, view.id)));
    await record(view, user, 'member', `removed ${target.name}`);
  }
  done(view.id, `/groups/${view.id}/members`);
}

// ---------- transactions ----------

const money2 = z.string();
const payloadSchema = z.object({
  id: z.union([z.literal(''), uuid]).default(''),
  type: z.enum(['expense', 'income', 'transfer']),
  purpose: text(80, 'The description'),
  date,
  currency,
  rate: z.string(),
  category: z.string().nullable(),
  total: amount,
  payers: z
    .array(z.object({ memberId: uuid, amount: money2 }))
    .min(1, 'Choose who paid.')
    .max(50),
  split: z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('even'), members: z.array(uuid).max(50) }),
    z.object({ mode: z.literal('shares'), members: z.array(z.object({ memberId: uuid, weight: z.string() })).max(50) }),
    z.object({ mode: z.literal('amounts'), members: z.array(z.object({ memberId: uuid, amount: money2 })).max(50) }),
    z.object({
      mode: z.literal('items'),
      items: z
        .array(z.object({ name: text(60, 'An item name'), amount: money2, forWhom: z.array(uuid).max(50) }))
        .min(1)
        .max(100),
    }),
  ]),
  repeat: repeat.default('none'),
  removeReceipt: z.boolean().default(false),
});

function cents0(s: string): number {
  return s.trim() === '' ? 0 : parseAmount(s);
}

export async function saveTransaction(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get('payload') ?? ''));
  } catch {
    return { error: 'Something went wrong. Reload and try again.' };
  }
  const parsed = payloadSchema.safeParse(raw);
  if (!parsed.success) return fail(parsed.error);
  const p = parsed.data;
  if (p.type !== 'transfer' && !p.purpose) return { error: 'Say what it was for.' };
  if (p.category !== null && !GROUP_CATEGORIES.some((c) => c.id === p.category)) return { error: 'Pick a category.' };

  let paidBy: StoredPayment[];
  let split: StoredSplit;
  let items: StoredItem[] | null = null;
  let total = p.total as number;
  try {
    paidBy =
      p.payers.length === 1 && p.payers[0]
        ? [{ memberId: p.payers[0].memberId, amount: total }]
        : p.payers.map((x) => ({ memberId: x.memberId, amount: cents0(x.amount) })).filter((x) => x.amount > 0);
    switch (p.split.mode) {
      case 'even':
        split = { mode: 'even', members: p.split.members.map((m) => ({ memberId: m })) };
        break;
      case 'shares':
        split = { mode: 'shares', members: p.split.members.filter((m) => parseWeight(m.weight) > 0n) };
        break;
      case 'amounts':
        split = { mode: 'amounts', members: p.split.members.map((m) => ({ memberId: m.memberId, amount: cents0(m.amount) })).filter((m) => m.amount > 0) };
        break;
      case 'items': {
        // Each line is split evenly between its people; the totals per person become an amounts split.
        const per = new Map<string, number>();
        items = [];
        for (const it of p.split.items) {
          const value = cents0(it.amount);
          if (value <= 0) continue;
          if (it.forWhom.length === 0) return { error: `Choose who “${it.name || 'an item'}” was for.` };
          items.push({ name: it.name, amount: value, forWhom: it.forWhom });
          allocate(
            cents(value),
            it.forWhom.map(() => 1n),
          ).forEach((share, i) => {
            const who = it.forWhom[i];
            if (who) per.set(who, (per.get(who) ?? 0) + share);
          });
        }
        total = items.reduce((a, i) => a + i.amount, 0);
        if (p.payers.length === 1 && p.payers[0]) paidBy = [{ memberId: p.payers[0].memberId, amount: total }];
        split = { mode: 'amounts', members: [...per].map(([memberId, amount]) => ({ memberId, amount })) };
        break;
      }
    }
    parseRate(p.rate);
  } catch (e) {
    return { error: e instanceof SplitError ? e.message : 'Please check the amounts.' };
  }
  const rate = p.currency === view.currency ? '1' : p.rate;
  const engine: Transaction = {
    id: p.id || 'new',
    type: p.type,
    purpose: p.purpose,
    date: p.date,
    currency: p.currency,
    rate,
    total: cents(total),
    paidBy: paidBy.map((x) => ({ memberId: memberId(x.memberId), amount: cents(x.amount) })),
    split:
      split.mode === 'even'
        ? { mode: 'even', members: split.members.map((m) => ({ memberId: memberId(m.memberId) })) }
        : split.mode === 'shares'
          ? { mode: 'shares', members: split.members.map((m) => ({ memberId: memberId(m.memberId), weight: m.weight })) }
          : { mode: 'amounts', members: split.members.map((m) => ({ memberId: memberId(m.memberId), amount: cents(m.amount) })) },
  };
  try {
    validateTransaction(
      engine,
      view.members.map((m) => m.id),
    );
  } catch (e) {
    return { error: e instanceof SplitError ? e.message : 'Please check the form.' };
  }

  // Receipt photo: resized in the browser, so a few hundred KB at most.
  let receiptId: string | null | undefined;
  const file = form.get('receipt');
  if (file instanceof File && file.size > 0) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 900_000) return { error: 'The receipt photo must be a JPEG, PNG or WebP under 900 KB.' };
    const [r] = await db
      .insert(schema.receipts)
      .values({ groupId: view.id, mime: file.type, data: Buffer.from(await file.arrayBuffer()), createdBy: user.id })
      .returning({ id: schema.receipts.id });
    receiptId = r?.id ?? null;
  } else if (p.removeReceipt) {
    receiptId = null;
  }

  const row = {
    type: p.type,
    purpose: p.type === 'transfer' && !p.purpose ? 'Payment' : p.purpose,
    date: p.date,
    total,
    currency: p.currency,
    rate,
    category: p.type === 'transfer' ? null : p.category,
    paidBy,
    split,
    items,
  };
  const label = `${p.purpose || 'a payment'} (${money(total, p.currency)})`;
  if (p.id) {
    const old = view.transactions.find((t) => t.tx.id === p.id);
    if (!old) return { error: 'That entry no longer exists.' };
    await db
      .update(schema.groupTransactions)
      .set({ ...row, ...(receiptId !== undefined ? { receiptId } : {}) })
      .where(and(eq(schema.groupTransactions.id, p.id), eq(schema.groupTransactions.groupId, view.id)));
    if (receiptId !== undefined && old.receiptId) await db.delete(schema.receipts).where(eq(schema.receipts.id, old.receiptId));
    await record(view, user, 'edit', `edited ${label}`);
  } else {
    const rule = ruleFromKey(p.repeat);
    let recurrenceId: string | null = null;
    if (rule) {
      const [rec] = await db
        .insert(schema.recurrences)
        .values({ groupId: view.id, rule, startDate: p.date, nextDate: nextAfter(rule, p.date, p.date), template: { ...row }, createdBy: user.id })
        .returning({ id: schema.recurrences.id });
      recurrenceId = rec?.id ?? null;
    }
    await db.insert(schema.groupTransactions).values({ groupId: view.id, ...row, receiptId: receiptId ?? null, recurrenceId, createdBy: user.id });
    await record(view, user, 'add', `added ${p.type === 'expense' ? '' : p.type === 'income' ? 'income ' : ''}${label}`);
  }
  done(view.id);
}

export async function deleteGroupTransaction(form: FormData): Promise<void> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const id = uuid.safeParse(form.get('id'));
  const old = id.success ? view.transactions.find((t) => t.tx.id === id.data) : undefined;
  if (old) {
    await db.delete(schema.groupTransactions).where(and(eq(schema.groupTransactions.id, old.tx.id), eq(schema.groupTransactions.groupId, view.id)));
    if (old.receiptId) await db.delete(schema.receipts).where(eq(schema.receipts.id, old.receiptId));
    await record(view, user, 'delete', `deleted ${old.tx.purpose || 'a payment'} (${money(old.tx.total, old.tx.currency)})`);
  }
  done(view.id);
}

/** Stops a repeating transaction. What was already created stays. */
export async function stopRecurrence(form: FormData): Promise<void> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const id = uuid.safeParse(form.get('id'));
  const rec = id.success ? view.recurrences.find((r) => r.id === id.data) : undefined;
  if (rec) {
    await db.delete(schema.recurrences).where(and(eq(schema.recurrences.id, rec.id), eq(schema.recurrences.groupId, view.id)));
    await record(view, user, 'edit', `stopped repeating ${rec.purpose}`, false);
  }
  done(view.id, `/groups/${view.id}/settings`);
}

/** Sets one exchange rate for every entry in a currency (editing rates in bulk). */
export async function saveRates(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), WRITE);
  const updates: [string, string][] = [];
  for (const [k, v] of form.entries()) {
    if (!k.startsWith('rate_') || typeof v !== 'string') continue;
    const cur = k.slice(5);
    if (cur === view.currency || !currency.safeParse(cur).success) continue;
    try {
      parseRate(v);
    } catch (e) {
      return { error: `${cur}: ${e instanceof SplitError ? e.message : 'invalid rate'}` };
    }
    updates.push([cur, v.trim().replace(',', '.')]);
  }
  for (const [cur, rate] of updates) {
    await db
      .update(schema.groupTransactions)
      .set({ rate })
      .where(and(eq(schema.groupTransactions.groupId, view.id), eq(schema.groupTransactions.currency, cur)));
  }
  if (updates.length) await record(view, user, 'edit', `changed exchange rates (${updates.map(([c]) => c).join(', ')})`, false);
  revalidatePath(`/groups/${view.id}`, 'layout');
  return { ok: 'Rates saved.' };
}

// ---------- settling up ----------

export async function recordPayment(form: FormData): Promise<void> {
  const { user, view, today } = await requireGroup(form.get('groupId'), WRITE);
  const parsed = z.object({ from: uuid, to: uuid, amount: z.coerce.number().int().positive() }).safeParse(fields(form));
  const debt = parsed.success ? view.debts.find((d) => d.from === parsed.data.from && d.to === parsed.data.to && d.amount === parsed.data.amount) : undefined;
  if (debt) await insertPayments(view, user, today, [debt]);
  done(view.id);
}

/** Records every suggested payment at once. */
export async function settleAll(form: FormData): Promise<void> {
  const { user, view, today } = await requireGroup(form.get('groupId'), WRITE);
  if (view.debts.length) await insertPayments(view, user, today, view.debts);
  done(view.id);
}

async function insertPayments(view: GroupView, user: AppUser, today: string, list: GroupView['debts']): Promise<void> {
  const name = (id: string) => view.members.find((m) => m.id === id)?.name ?? 'Someone';
  await db.insert(schema.groupTransactions).values(
    list.map((d) => ({
      groupId: view.id,
      type: 'transfer' as const,
      purpose: 'Payment',
      date: today,
      total: d.amount,
      currency: view.currency,
      rate: '1',
      paidBy: [{ memberId: d.from, amount: d.amount }],
      split: { mode: 'amounts' as const, members: [{ memberId: d.to, amount: d.amount }] },
      createdBy: user.id,
    })),
  );
  const summary =
    list.length === 1 && list[0]
      ? `recorded that ${name(list[0].from)} paid ${name(list[0].to)} ${money(list[0].amount, view.currency)}`
      : `settled all debts (${list.length} payments)`;
  await record(view, user, 'settle', summary);
}

/** Sends a reminder to someone who owes the current user. At most once a day per person. */
export async function remind(_: FormState, form: FormData): Promise<FormState> {
  const { user, view } = await requireGroup(form.get('groupId'), READ);
  const from = String(form.get('from') ?? '');
  const debt = view.debts.find((d) => d.from === from && d.to === view.me.id);
  const debtor = view.members.find((m) => m.id === from);
  if (!debt || !debtor) return { error: 'They do not owe you anything now.' };
  if (!debtor.userId && !debtor.email) return { error: `${debtor.name} has no email yet. Add it under People, or share the reminder instead.` };
  const since = new Date(Date.now() - 20 * 60 * 60 * 1000);
  const recent = await db
    .select({ id: schema.groupChanges.id })
    .from(schema.groupChanges)
    .where(
      and(
        eq(schema.groupChanges.groupId, view.id),
        eq(schema.groupChanges.userId, user.id),
        eq(schema.groupChanges.action, `remind:${from}`),
        gte(schema.groupChanges.createdAt, since),
      ),
    )
    .limit(1);
  if (recent.length) return { error: `You already reminded ${debtor.name} today.` };
  await db.insert(schema.groupChanges).values({ groupId: view.id, userId: user.id, action: `remind:${from}`, summary: `reminded ${debtor.name} to pay` });
  if (debtor.userId) {
    await pushTo([debtor.userId], {
      title: `${view.name}: reminder`,
      body: `${view.me.name} asks you to pay ${money(debt.amount, view.currency)}.`,
      url: `/groups/${view.id}`,
    });
  }
  if (debtor.email && debtor.emailNotify) {
    await sendEmails([
      reminderEmail({
        to: debtor.email,
        group: view.name,
        actor: view.me.name,
        amount: money(debt.amount, view.currency),
        url: groupLink(view, Boolean(debtor.userId)),
      }),
    ]);
  }
  return { ok: `Reminder sent to ${debtor.name}.` };
}
