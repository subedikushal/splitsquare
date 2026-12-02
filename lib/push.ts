import 'server-only';
import { eq, inArray } from 'drizzle-orm';
import { sendNotification, setVapidDetails } from 'web-push';
import { db, schema } from './db';
import { SITE_URL } from './site';

export interface PushMessage {
  readonly title: string;
  readonly body: string;
  readonly url: string;
}

let configured: boolean | null = null;
function ready(): boolean {
  if (configured !== null) return configured;
  const pub = process.env['NEXT_PUBLIC_VAPID_PUBLIC_KEY'];
  const priv = process.env['VAPID_PRIVATE_KEY'];
  configured = Boolean(pub && priv);
  if (pub && priv) setVapidDetails(SITE_URL, pub, priv);
  return configured;
}

/** Sends a notification to every device of these users who allow notifications. Never throws. */
export async function pushTo(userIds: readonly string[], message: PushMessage): Promise<void> {
  if (userIds.length === 0 || !ready()) return;
  try {
    const subs = await db
      .select({ endpoint: schema.pushSubscriptions.endpoint, p256dh: schema.pushSubscriptions.p256dh, auth: schema.pushSubscriptions.auth, notify: schema.users.notify })
      .from(schema.pushSubscriptions)
      .innerJoin(schema.users, eq(schema.users.id, schema.pushSubscriptions.userId))
      .where(inArray(schema.pushSubscriptions.userId, [...userIds]));
    const gone: string[] = [];
    const seen = new Set<string>();
    await Promise.all(
      subs
        .filter((s) => s.notify && !seen.has(s.endpoint) && seen.add(s.endpoint))
        .map(async (s) => {
          try {
            await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), { TTL: 60 * 60 * 24 });
          } catch (e) {
            const status = (e as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) gone.push(s.endpoint);
          }
        }),
    );
    if (gone.length) await db.delete(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.endpoint, gone));
  } catch {
    /* notifications are best effort */
  }
}
