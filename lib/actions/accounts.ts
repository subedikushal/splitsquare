'use server';

import { and, eq, sql } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { ACCOUNT_NAME_MAX, isAccountKind, looksLikeNumber } from '../accounts';
import { requireUser } from '../auth';
import { db, schema } from '../db';
import type { FormState } from '../form-state';
import { fail, fields, uuid } from './shared';

const accountSchema = z.object({
  id: z.union([z.literal(''), uuid]),
  name: z
    .string()
    .trim()
    .min(1, 'Give it a nickname.')
    .max(ACCOUNT_NAME_MAX, `Keep the nickname under ${ACCOUNT_NAME_MAX} characters.`)
    .refine((n) => !looksLikeNumber(n), 'Use a nickname, not the card or account number. The last 4 digits are fine.'),
  kind: z.string().refine(isAccountKind, 'Pick what kind it is.'),
});

export async function saveAccount(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = accountSchema.safeParse(fields(form));
  if (!parsed.success) return fail(parsed.error);
  const { id, name, kind } = parsed.data;
  if (!isAccountKind(kind)) return { error: 'Pick what kind it is.' };
  if (id) {
    const updated = await db
      .update(schema.accounts)
      .set({ name, kind })
      .where(and(eq(schema.accounts.id, id), eq(schema.accounts.userId, user.id)))
      .returning({ id: schema.accounts.id });
    if (updated.length === 0) return { error: 'That card no longer exists.' };
    revalidatePath('/', 'layout');
    return { ok: 'Saved.' };
  }
  await db.insert(schema.accounts).values({ userId: user.id, name, kind });
  revalidatePath('/', 'layout');
  return { ok: `Added ${name}.` };
}

/** Removes a card. Its entries stay, without a card; repeating entries stop using it. */
export async function deleteAccount(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = uuid.safeParse(form.get('id'));
  if (id.success) {
    await db.delete(schema.accounts).where(and(eq(schema.accounts.id, id.data), eq(schema.accounts.userId, user.id)));
    await db
      .update(schema.recurrences)
      .set({ template: sql`${schema.recurrences.template} - 'accountId'` })
      .where(and(eq(schema.recurrences.userId, user.id), sql`${schema.recurrences.template}->>'accountId' = ${id.data}`));
  }
  revalidatePath('/', 'layout');
  redirect('/profile#cards');
}
