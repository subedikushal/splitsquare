import 'server-only';
import { and, desc, eq, gte, isNotNull, max, min } from 'drizzle-orm';
import { db, schema } from '../db';
import type { EntryKind } from '../categories';

export interface Entry {
  readonly id: string;
  readonly kind: EntryKind;
  readonly amount: number;
  readonly currency: string;
  readonly category: string;
  readonly note: string;
  readonly date: string;
  readonly accountId: string | null;
}

const columns = {
  id: schema.entries.id,
  kind: schema.entries.kind,
  amount: schema.entries.amount,
  currency: schema.entries.currency,
  category: schema.entries.category,
  note: schema.entries.note,
  date: schema.entries.date,
  accountId: schema.entries.accountId,
};

/** Entries in the given currency from `fromDate` on, newest first. */
export async function entriesSince(userId: string, currency: string, fromDate: string): Promise<Entry[]> {
  return db
    .select(columns)
    .from(schema.entries)
    .where(and(eq(schema.entries.userId, userId), eq(schema.entries.currency, currency), gte(schema.entries.date, fromDate)))
    .orderBy(desc(schema.entries.date), desc(schema.entries.createdAt));
}

export async function recentEntries(userId: string, limit: number): Promise<Entry[]> {
  return db.select(columns).from(schema.entries).where(eq(schema.entries.userId, userId)).orderBy(desc(schema.entries.date), desc(schema.entries.createdAt)).limit(limit);
}

/** Entries paid with or into one card or account, in the given currency, newest first. */
export async function entriesForAccount(userId: string, accountId: string, limit: number): Promise<Entry[]> {
  return db
    .select(columns)
    .from(schema.entries)
    .where(and(eq(schema.entries.userId, userId), eq(schema.entries.accountId, accountId)))
    .orderBy(desc(schema.entries.date), desc(schema.entries.createdAt))
    .limit(limit);
}

export async function entryById(userId: string, id: string): Promise<Entry | null> {
  const [row] = await db
    .select(columns)
    .from(schema.entries)
    .where(and(eq(schema.entries.id, id), eq(schema.entries.userId, userId)))
    .limit(1);
  return row ?? null;
}

/** Date of the user's earliest entry in this currency, or null when there are none. */
export async function firstEntryDate(userId: string, currency: string): Promise<string | null> {
  const [row] = await db
    .select({ first: min(schema.entries.date) })
    .from(schema.entries)
    .where(and(eq(schema.entries.userId, userId), eq(schema.entries.currency, currency)));
  return row?.first ?? null;
}

export interface PersonalRecurrence {
  readonly id: string;
  readonly rule: import('../db/schema').RepeatRule;
  readonly startDate: string;
  readonly nextDate: string;
  readonly kind: string;
  readonly amount: number;
  readonly currency: string;
  readonly category: string;
  readonly note: string;
}

/** The user's own repeating entries. */
export async function personalRecurrences(userId: string): Promise<PersonalRecurrence[]> {
  const rows = await db.select().from(schema.recurrences).where(eq(schema.recurrences.userId, userId)).orderBy(schema.recurrences.nextDate);
  return rows.map((r) => ({
    id: r.id,
    rule: r.rule,
    startDate: r.startDate,
    nextDate: r.nextDate,
    kind: String(r.template['kind'] ?? 'expense'),
    amount: Number(r.template['amount'] ?? 0),
    currency: String(r.template['currency'] ?? 'USD'),
    category: String(r.template['category'] ?? ''),
    note: String(r.template['note'] ?? ''),
  }));
}

export async function profile(userId: string): Promise<{ email: string | null; emailNotify: boolean }> {
  const [row] = await db.select({ email: schema.users.email, emailNotify: schema.users.emailNotify }).from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  return { email: row?.email ?? null, emailNotify: row?.emailNotify ?? true };
}

/** The cards used most recently on entries, newest first. */
export async function recentAccountIds(userId: string, limit = 3): Promise<string[]> {
  const last = max(schema.entries.createdAt);
  const rows = await db
    .select({ id: schema.entries.accountId, last })
    .from(schema.entries)
    .where(and(eq(schema.entries.userId, userId), isNotNull(schema.entries.accountId)))
    .groupBy(schema.entries.accountId)
    .orderBy(desc(last))
    .limit(limit);
  return rows.map((r) => r.id).filter((id): id is string => id !== null);
}
