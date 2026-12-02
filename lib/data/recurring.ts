import 'server-only';
import { and, eq, isNotNull, lte } from 'drizzle-orm';
import { db, schema } from '../db';
import { dueDates, nextAfter } from '../recurrence';

type Recurrence = typeof schema.recurrences.$inferSelect;

/**
 * Creates every occurrence that is due up to `today` and moves each series forward.
 * Safe to call often: a series only advances when its rows were written.
 */
export async function runDueRecurrences(filter: { groupId: string } | { userId: string } | 'all', today: string): Promise<number> {
  const where =
    filter === 'all'
      ? lte(schema.recurrences.nextDate, today)
      : 'groupId' in filter
        ? and(eq(schema.recurrences.groupId, filter.groupId), lte(schema.recurrences.nextDate, today))
        : and(eq(schema.recurrences.userId, filter.userId), isNotNull(schema.recurrences.userId), lte(schema.recurrences.nextDate, today));
  const due = await db.select().from(schema.recurrences).where(where);
  let created = 0;
  for (const r of due) created += await advance(r, today);
  return created;
}

async function advance(r: Recurrence, today: string): Promise<number> {
  const dates = dueDates(r.rule, r.startDate, r.nextDate, today);
  if (dates.length === 0) return 0;
  const last = dates.at(-1) ?? r.nextDate;
  const next = nextAfter(r.rule, r.startDate, last);
  // Claim the dates first so two runs never create the same rows twice.
  const claimed = await db
    .update(schema.recurrences)
    .set({ nextDate: next })
    .where(and(eq(schema.recurrences.id, r.id), eq(schema.recurrences.nextDate, r.nextDate)))
    .returning({ id: schema.recurrences.id });
  if (claimed.length === 0) return 0;
  const t = r.template;
  if (r.groupId) {
    await db.insert(schema.groupTransactions).values(
      dates.map((date) => ({
        groupId: r.groupId as string,
        type: t['type'] as 'expense' | 'income' | 'transfer',
        purpose: String(t['purpose'] ?? ''),
        date,
        total: Number(t['total']),
        currency: String(t['currency']),
        rate: String(t['rate'] ?? '1'),
        category: (t['category'] as string | null) ?? null,
        paidBy: t['paidBy'] as typeof schema.groupTransactions.$inferInsert.paidBy,
        split: t['split'] as typeof schema.groupTransactions.$inferInsert.split,
        items: (t['items'] as typeof schema.groupTransactions.$inferInsert.items) ?? null,
        recurrenceId: r.id,
        createdBy: r.createdBy,
      })),
    );
  } else if (r.userId) {
    await db.insert(schema.entries).values(
      dates.map((date) => ({
        userId: r.userId as string,
        kind: t['kind'] as 'expense' | 'income',
        amount: Number(t['amount']),
        currency: String(t['currency']),
        category: String(t['category']),
        note: String(t['note'] ?? ''),
        date,
        recurrenceId: r.id,
        accountId: typeof t['accountId'] === 'string' ? t['accountId'] : null,
      })),
    );
  }
  return dates.length;
}
