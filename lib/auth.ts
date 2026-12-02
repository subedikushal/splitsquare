import 'server-only';
import { cache } from 'react';
import { auth, currentUser } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import { redirect } from 'next/navigation';
import { db, schema } from './db';
import { todayIn } from './format';

export interface AppUser {
  readonly id: string;
  readonly name: string;
  readonly currency: string;
  /** Lower-case account email, used to match the people they were added as. */
  readonly email: string | null;
  /** Seed of the generated avatar they picked, if any. */
  readonly avatar: string | null;
  /** Photo from their Google account, if any. */
  readonly imageUrl: string | null;
}

/**
 * The signed-in user, creating their row on first visit. Redirects to sign-in when signed out.
 * Every page and Server Action that touches data goes through this.
 */
export const requireUser = cache(async (): Promise<AppUser> => {
  const { userId } = await auth();
  if (!userId) redirect('/sign-in');

  const [row] = await db.select().from(schema.users).where(eq(schema.users.id, userId)).limit(1);
  if (row) return { id: row.id, name: row.name, currency: row.currency, email: row.email?.toLowerCase() ?? null, avatar: row.avatar, imageUrl: row.imageUrl };

  const clerk = await currentUser();
  const email = clerk?.primaryEmailAddress?.emailAddress ?? null;
  const name = clerk?.fullName?.trim() || clerk?.firstName || email?.split('@')[0] || 'Me';
  const [created] = await db
    .insert(schema.users)
    .values({ id: userId, name, email, imageUrl: clerk?.imageUrl ?? null })
    .onConflictDoUpdate({ target: schema.users.id, set: { name } })
    .returning();
  if (!created) throw new Error('Could not create the user');
  // Groups that invited this email show up as invitations to accept; nobody joins a group without saying yes.
  const lower = email?.toLowerCase() ?? null;
  return { id: created.id, name: created.name, currency: created.currency, email: lower, avatar: created.avatar, imageUrl: created.imageUrl };
});

/** Today in the browser's time zone, which the app shell stores in the `tz` cookie. */
export async function userToday(): Promise<string> {
  const tz = (await cookies()).get('tz')?.value;
  // "Today" depends on the clock, so it must be worked out per request, never in a prerender.
  await connection();
  return todayIn(tz ? decodeURIComponent(tz) : undefined);
}

/** The browser's time zone from the `tz` cookie, if it is a valid one. */
export async function userTimeZone(): Promise<string | undefined> {
  const raw = (await cookies()).get('tz')?.value;
  const tz = raw ? decodeURIComponent(raw) : undefined;
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}
