import 'server-only';
import { and, asc, eq } from 'drizzle-orm';
import { db, schema } from '../db';
import type { Account } from '../accounts';

/** The user's cards and accounts: credit cards first, then by name. */
export async function accountsFor(userId: string): Promise<Account[]> {
  const rows = await db
    .select({ id: schema.accounts.id, name: schema.accounts.name, kind: schema.accounts.kind })
    .from(schema.accounts)
    .where(eq(schema.accounts.userId, userId))
    .orderBy(asc(schema.accounts.createdAt));
  const order = ['credit', 'debit', 'bank', 'wallet', 'cash'];
  return rows.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
}

export async function accountById(userId: string, id: string): Promise<Account | null> {
  const [row] = await db
    .select({ id: schema.accounts.id, name: schema.accounts.name, kind: schema.accounts.kind })
    .from(schema.accounts)
    .where(and(eq(schema.accounts.id, id), eq(schema.accounts.userId, userId)))
    .limit(1);
  return row ?? null;
}
