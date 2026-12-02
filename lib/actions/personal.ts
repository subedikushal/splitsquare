'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { requireUser } from '../auth';
import { isAvatarSeed } from '../avatar';
import { categoriesFor } from '../categories';
import { db, schema } from '../db';
import type { FormState } from '../form-state';
import { testEmail } from '../email-content';
import { sendEmails } from '../email';
import { nextAfter, ruleFromKey } from '../recurrence';
import { SITE_URL } from '../site';
import { amount, currency, date, fail, fields, repeat, text, uuid } from './shared';

const entrySchema = z.object({
  id: z.union([z.literal(''), uuid]),
  kind: z.enum(['expense', 'income']),
  amount,
  category: z.string(),
  note: text(200, 'The note'),
  date,
  repeat: repeat.default('none'),
  accountId: z.union([z.literal(''), uuid]).default(''),
});

export async function saveEntry(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = entrySchema.safeParse(fields(form));
  if (!parsed.success) return fail(parsed.error);
  const { id, kind, amount: value, category, note, date: day, repeat: repeatKey } = parsed.data;
  if (!categoriesFor(kind).some((c) => c.id === category)) return { error: 'Pick a category.' };
  let accountId: string | null = null;
  if (parsed.data.accountId) {
    const [own] = await db
      .select({ id: schema.accounts.id })
      .from(schema.accounts)
      .where(and(eq(schema.accounts.id, parsed.data.accountId), eq(schema.accounts.userId, user.id)))
      .limit(1);
    if (!own) return { error: 'That card no longer exists. Pick another.' };
    accountId = own.id;
  }

  if (id) {
    const updated = await db
      .update(schema.entries)
      .set({ kind, amount: value, category, note, date: day, accountId })
      .where(and(eq(schema.entries.id, id), eq(schema.entries.userId, user.id)))
      .returning({ id: schema.entries.id });
    if (updated.length === 0) return { error: 'That entry no longer exists.' };
  } else {
    const rule = ruleFromKey(repeatKey);
    let recurrenceId: string | null = null;
    if (rule) {
      const [rec] = await db
        .insert(schema.recurrences)
        .values({
          userId: user.id,
          rule,
          startDate: day,
          nextDate: nextAfter(rule, day, day),
          template: { kind, amount: value, currency: user.currency, category, note, ...(accountId ? { accountId } : {}) },
          createdBy: user.id,
        })
        .returning({ id: schema.recurrences.id });
      recurrenceId = rec?.id ?? null;
    }
    await db.insert(schema.entries).values({ userId: user.id, kind, amount: value, currency: user.currency, category, note, date: day, recurrenceId, accountId });
  }
  revalidatePath('/', 'layout');
  redirect('/home');
}

export async function deleteEntry(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = uuid.safeParse(form.get('id'));
  if (id.success) await db.delete(schema.entries).where(and(eq(schema.entries.id, id.data), eq(schema.entries.userId, user.id)));
  revalidatePath('/', 'layout');
  redirect('/home');
}

/** Stops a personal repeating entry. Entries already created stay. */
export async function stopPersonalRecurrence(form: FormData): Promise<void> {
  const user = await requireUser();
  const id = uuid.safeParse(form.get('id'));
  if (id.success) await db.delete(schema.recurrences).where(and(eq(schema.recurrences.id, id.data), eq(schema.recurrences.userId, user.id)));
  revalidatePath('/settings');
}

export async function setCurrency(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = currency.safeParse(form.get('currency'));
  if (!parsed.success) return fail(parsed.error);
  await db.update(schema.users).set({ currency: parsed.data }).where(eq(schema.users.id, user.id));
  revalidatePath('/', 'layout');
  return { ok: 'Saved.' };
}

/** Group emails on or off for the signed-in user. */
export async function setEmailNotify(form: FormData): Promise<void> {
  const user = await requireUser();
  await db
    .update(schema.users)
    .set({ emailNotify: form.get('emailNotify') === 'on' })
    .where(eq(schema.users.id, user.id));
  revalidatePath('/settings');
}

/** Sends the signed-in user a test email and says what happened. */
export async function sendTestEmail(): Promise<FormState> {
  const user = await requireUser();
  if (!user.email) return { error: 'Your account has no email address.' };
  const result = await sendEmails([testEmail({ to: user.email, url: `${SITE_URL}/home` })]);
  if (result.status === 'off') return { error: 'Email isn’t switched on yet: no email service is set up.' };
  if (result.status === 'failed') return { error: `The email wasn’t sent: ${result.reason}` };
  return { ok: `Sent to ${user.email}. Check your inbox, and spam the first time.` };
}

/** Name and picture. The name is how the person shows up in every group they joined. */
export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = z
    .object({
      name: text(40, 'Your name').min(1, 'Enter your name.'),
      avatar: z.string().refine((s) => s === '' || isAvatarSeed(s), 'Pick a picture again.'),
    })
    .safeParse(fields(form));
  if (!parsed.success) return fail(parsed.error);
  const { name, avatar } = parsed.data;
  await db
    .update(schema.users)
    .set({ name, avatar: avatar || null })
    .where(eq(schema.users.id, user.id));
  // Keep the stored group names in step, for places that read them directly.
  if (name !== user.name) await db.update(schema.groupMembers).set({ name }).where(eq(schema.groupMembers.userId, user.id));
  revalidatePath('/', 'layout');
  return { ok: 'Saved.' };
}

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
});

/** Stores this device's push subscription so the user gets notifications. */
export async function savePushSubscription(json: string): Promise<boolean> {
  const user = await requireUser();
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return false;
  }
  const sub = subscriptionSchema.safeParse(raw);
  if (!sub.success) return false;
  const { endpoint, keys } = sub.data;
  await db
    .insert(schema.pushSubscriptions)
    .values({ endpoint, userId: user.id, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({ target: schema.pushSubscriptions.endpoint, set: { userId: user.id, p256dh: keys.p256dh, auth: keys.auth } });
  await db.update(schema.users).set({ notify: true }).where(eq(schema.users.id, user.id));
  return true;
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const user = await requireUser();
  await db.delete(schema.pushSubscriptions).where(and(eq(schema.pushSubscriptions.endpoint, endpoint), eq(schema.pushSubscriptions.userId, user.id)));
}
