import 'server-only';
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import type { RepeatRule, StoredItem, StoredSplit } from '../db/schema';
import { balances, cents, debts, memberId, resolveTransaction, spending, type Balances, type Debt, type MemberId, type Split, type Transaction } from '../splitter';
import { runDueRecurrences } from './recurring';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface GroupMember {
  readonly id: MemberId;
  readonly name: string;
  readonly userId: string | null;
  readonly imageUrl: string | null;
  /** Seed of the generated avatar they picked, if any. */
  readonly avatar: string | null;
  readonly weight: string;
  readonly active: boolean;
  readonly permission: number;
  /** Where updates go: the email they were added with, or their account's. Null for people added before emails were required. */
  readonly email: string | null;
  /** False when a person who joined turned group emails off. */
  readonly emailNotify: boolean;
}

export interface TxView {
  readonly tx: Transaction;
  /** Total converted to the group currency. */
  readonly groupTotal: number;
  readonly category: string | null;
  readonly receiptId: string | null;
  readonly items: readonly StoredItem[] | null;
  readonly recurrenceId: string | null;
  /** Dated after today: shown as upcoming and left out of balances until then. */
  readonly future: boolean;
}

export interface RecurrenceView {
  readonly id: string;
  readonly rule: RepeatRule;
  readonly startDate: string;
  readonly nextDate: string;
  readonly purpose: string;
  readonly total: number;
  readonly currency: string;
}

export interface GroupView {
  readonly id: string;
  readonly name: string;
  readonly currency: string;
  readonly color: string;
  readonly minimize: boolean;
  readonly inviteCode: string;
  readonly inviteActive: boolean;
  readonly defaultPermission: number;
  readonly archived: boolean;
  readonly createdBy: string;
  readonly canDelete: boolean;
  readonly canEdit: boolean;
  readonly isOwner: boolean;
  readonly me: GroupMember;
  readonly members: readonly GroupMember[];
  readonly transactions: readonly TxView[];
  readonly balances: Balances;
  readonly spent: Balances;
  readonly debts: readonly Debt[];
  readonly recurrences: readonly RecurrenceView[];
  /** People invited by email who have not accepted yet. They are not in `members`. */
  readonly invites: readonly PendingInvite[];
}

export interface PendingInvite {
  readonly id: string;
  readonly email: string;
  readonly at: Date;
}

function toSplit(stored: StoredSplit): Split {
  switch (stored.mode) {
    case 'even':
      return { mode: 'even', members: stored.members.map((m) => ({ memberId: memberId(m.memberId) })) };
    case 'shares':
      return { mode: 'shares', members: stored.members.map((m) => ({ memberId: memberId(m.memberId), weight: m.weight })) };
    case 'amounts':
      return { mode: 'amounts', members: stored.members.map((m) => ({ memberId: memberId(m.memberId), amount: cents(m.amount) })) };
  }
}

type TxRow = typeof schema.groupTransactions.$inferSelect;
export function toTransaction(row: Pick<TxRow, 'id' | 'type' | 'purpose' | 'date' | 'total' | 'currency' | 'rate' | 'paidBy' | 'split'>): Transaction {
  return {
    id: row.id,
    type: row.type,
    purpose: row.purpose,
    date: row.date,
    currency: row.currency,
    rate: row.rate,
    total: cents(row.total),
    paidBy: row.paidBy.map((p) => ({ memberId: memberId(p.memberId), amount: cents(p.amount) })),
    split: toSplit(row.split),
  };
}

const memberColumns = {
  id: schema.groupMembers.id,
  groupId: schema.groupMembers.groupId,
  // People who joined go by the name in their own profile.
  name: sql<string>`coalesce(${schema.users.name}, ${schema.groupMembers.name})`,
  userId: schema.groupMembers.userId,
  weight: schema.groupMembers.weight,
  active: schema.groupMembers.active,
  permission: schema.groupMembers.permission,
  createdAt: schema.groupMembers.createdAt,
  imageUrl: schema.users.imageUrl,
  avatar: schema.users.avatar,
  email: schema.groupMembers.email,
  userEmail: schema.users.email,
  emailNotify: schema.users.emailNotify,
  pending: schema.groupMembers.pending,
};

/** The group with everything needed to show it, or null if the user is not a member. */
export async function groupForUser(groupId: string, userId: string, today: string): Promise<GroupView | null> {
  if (!UUID.test(groupId)) return null;
  const mine = await membership(groupId, userId);
  if (!mine) return null;
  await runDueRecurrences({ groupId }, today);
  const [group, allMembers, txRows, recRows] = await db.batch([
    db.select().from(schema.groups).where(eq(schema.groups.id, groupId)).limit(1),
    db
      .select(memberColumns)
      .from(schema.groupMembers)
      .leftJoin(schema.users, eq(schema.users.id, schema.groupMembers.userId))
      .where(eq(schema.groupMembers.groupId, groupId))
      .orderBy(asc(schema.groupMembers.createdAt)),
    db
      .select()
      .from(schema.groupTransactions)
      .where(eq(schema.groupTransactions.groupId, groupId))
      .orderBy(desc(schema.groupTransactions.date), desc(schema.groupTransactions.createdAt)),
    db.select().from(schema.recurrences).where(eq(schema.recurrences.groupId, groupId)).orderBy(asc(schema.recurrences.nextDate)),
  ]);
  const g = group[0];
  // Invitations are not members until accepted.
  const members = allMembers.filter((m) => !m.pending);
  const meRow = members.find((m) => m.userId === userId);
  if (!g || !meRow) return null;

  const list: GroupMember[] = members.map((m) => ({
    id: memberId(m.id),
    name: m.name,
    userId: m.userId,
    imageUrl: m.imageUrl ?? null,
    avatar: m.avatar ?? null,
    weight: m.weight,
    active: m.active,
    permission: m.permission,
    email: m.email ?? m.userEmail?.toLowerCase() ?? null,
    emailNotify: m.userId ? (m.emailNotify ?? true) : true,
  }));
  const me = list.find((m) => m.userId === userId) ?? list[0];
  if (!me) return null;
  const ids = list.map((m) => m.id);
  const views: TxView[] = txRows.map((r) => {
    const tx = toTransaction(r);
    return {
      tx,
      groupTotal: resolveTransaction(tx).groupTotal,
      category: r.category,
      receiptId: r.receiptId,
      items: r.items,
      recurrenceId: r.recurrenceId,
      future: r.date > today,
    };
  });
  const counted = views.filter((v) => !v.future).map((v) => v.tx);
  const creatorHere = list.some((m) => m.userId === g.createdBy);
  return {
    id: g.id,
    name: g.name,
    currency: g.currency,
    color: g.color,
    minimize: g.minimize,
    inviteCode: g.inviteCode,
    inviteActive: g.inviteActive,
    defaultPermission: g.defaultPermission,
    archived: g.archivedAt !== null,
    createdBy: g.createdBy,
    isOwner: me.permission >= 30,
    canEdit: me.permission >= 20,
    canDelete: me.permission >= 30 || g.createdBy === userId || !creatorHere,
    me,
    members: list,
    transactions: views,
    balances: balances(ids, counted),
    spent: spending(ids, counted),
    debts: debts(ids, counted, g.minimize),
    recurrences: recRows.map((r) => ({
      id: r.id,
      rule: r.rule,
      startDate: r.startDate,
      nextDate: r.nextDate,
      purpose: String(r.template['purpose'] ?? ''),
      total: Number(r.template['total'] ?? 0),
      currency: String(r.template['currency'] ?? g.currency),
    })),
    invites: allMembers.filter((m) => m.pending && m.email).map((m) => ({ id: m.id, email: m.email!, at: m.createdAt })),
  };
}

export interface GroupSummary {
  readonly id: string;
  readonly name: string;
  readonly currency: string;
  readonly color: string;
  readonly archived: boolean;
  readonly memberCount: number;
  readonly myBalance: number;
}

/** Every group the user belongs to, with their own balance in each. */
export async function groupsForUser(userId: string, today: string): Promise<GroupSummary[]> {
  const mine = await db.select({ groupId: schema.groupMembers.groupId, memberId: schema.groupMembers.id }).from(schema.groupMembers).where(eq(schema.groupMembers.userId, userId));
  if (mine.length === 0) return [];
  const groupIds = mine.map((m) => m.groupId);
  const [groups, members, txRows] = await db.batch([
    db.select().from(schema.groups).where(inArray(schema.groups.id, groupIds)).orderBy(desc(schema.groups.createdAt)),
    db
      .select({ id: schema.groupMembers.id, groupId: schema.groupMembers.groupId })
      .from(schema.groupMembers)
      .where(and(inArray(schema.groupMembers.groupId, groupIds), eq(schema.groupMembers.pending, false))),
    db.select().from(schema.groupTransactions).where(inArray(schema.groupTransactions.groupId, groupIds)),
  ]);
  return groups.map((g) => {
    const ids = members.filter((m) => m.groupId === g.id).map((m) => memberId(m.id));
    const txs = txRows.filter((t) => t.groupId === g.id && t.date <= today).map(toTransaction);
    const me = mine.find((m) => m.groupId === g.id);
    const bal = balances(ids, txs);
    return {
      id: g.id,
      name: g.name,
      currency: g.currency,
      color: g.color,
      archived: g.archivedAt !== null,
      memberCount: ids.length,
      myBalance: me ? (bal.get(memberId(me.memberId)) ?? 0) : 0,
    };
  });
}

export async function groupByInvite(code: string) {
  const [g] = await db.select().from(schema.groups).where(eq(schema.groups.inviteCode, code)).limit(1);
  if (!g || !g.inviteActive) return null;
  const members = await db
    .select({
      id: schema.groupMembers.id,
      name: schema.groupMembers.name,
      userId: schema.groupMembers.userId,
      active: schema.groupMembers.active,
      email: schema.groupMembers.email,
      pending: schema.groupMembers.pending,
    })
    .from(schema.groupMembers)
    .where(eq(schema.groupMembers.groupId, g.id))
    .orderBy(asc(schema.groupMembers.createdAt));
  return { id: g.id, name: g.name, currency: g.currency, color: g.color, members };
}

/** The member row of this user in this group, or null. Used to authorize every group read and write. */
export async function membership(groupId: string, userId: string) {
  if (!UUID.test(groupId)) return null;
  const [row] = await db
    .select({ memberId: schema.groupMembers.id, permission: schema.groupMembers.permission })
    .from(schema.groupMembers)
    .where(and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.userId, userId)))
    .limit(1);
  return row ?? null;
}

export interface ChangeView {
  readonly id: string;
  readonly action: string;
  readonly summary: string;
  readonly by: string;
  readonly at: Date;
}

export async function groupHistory(groupId: string, limit = 300): Promise<ChangeView[]> {
  const rows = await db
    .select({ id: schema.groupChanges.id, action: schema.groupChanges.action, summary: schema.groupChanges.summary, at: schema.groupChanges.createdAt, by: schema.users.name })
    .from(schema.groupChanges)
    .leftJoin(schema.users, eq(schema.users.id, schema.groupChanges.userId))
    .where(eq(schema.groupChanges.groupId, groupId))
    .orderBy(desc(schema.groupChanges.createdAt))
    .limit(limit);
  return rows.map((r) => ({ ...r, by: r.by ?? 'Someone' }));
}

export interface ActivityView extends ChangeView {
  readonly groupId: string;
  readonly groupName: string;
  readonly mine: boolean;
}

/** The latest changes across all the user's groups, newest first. */
export async function recentGroupActivity(userId: string, limit = 8): Promise<ActivityView[]> {
  const mine = db.select({ groupId: schema.groupMembers.groupId }).from(schema.groupMembers).where(eq(schema.groupMembers.userId, userId));
  const rows = await db
    .select({
      id: schema.groupChanges.id,
      action: schema.groupChanges.action,
      summary: schema.groupChanges.summary,
      at: schema.groupChanges.createdAt,
      by: schema.users.name,
      byId: schema.groupChanges.userId,
      groupId: schema.groups.id,
      groupName: schema.groups.name,
    })
    .from(schema.groupChanges)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.groupChanges.groupId))
    .leftJoin(schema.users, eq(schema.users.id, schema.groupChanges.userId))
    .where(inArray(schema.groupChanges.groupId, mine))
    .orderBy(desc(schema.groupChanges.createdAt))
    .limit(limit);
  return rows.map(({ byId, ...r }) => ({ ...r, by: r.by ?? 'Someone', mine: byId === userId }));
}

export interface InvitationView {
  readonly id: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly groupColor: string;
  readonly from: string | null;
  readonly memberCount: number;
  readonly at: Date;
}

/** Invitations waiting for this email to accept: in groups the user is not in yet. */
export async function invitationsFor(userId: string, email: string | null): Promise<InvitationView[]> {
  if (!email) return [];
  const rows = await db
    .select({
      id: schema.groupMembers.id,
      groupId: schema.groups.id,
      groupName: schema.groups.name,
      groupColor: schema.groups.color,
      from: schema.users.name,
      at: schema.groupMembers.createdAt,
      memberCount: sql<number>`(select count(*)::int from ${schema.groupMembers} m where m.group_id = ${schema.groups.id} and not m.pending)`,
    })
    .from(schema.groupMembers)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.groupMembers.groupId))
    .leftJoin(schema.users, eq(schema.users.id, schema.groupMembers.invitedBy))
    .where(
      and(
        eq(schema.groupMembers.email, email),
        isNull(schema.groupMembers.userId),
        sql`not exists (select 1 from ${schema.groupMembers} m where m.group_id = ${schema.groups.id} and m.user_id = ${userId})`,
      ),
    )
    .orderBy(desc(schema.groupMembers.createdAt));
  return rows;
}
