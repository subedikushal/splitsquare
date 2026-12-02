import { timingSafeEqual } from 'node:crypto';
import { runDueRecurrences } from '@/lib/data/recurring';
import { todayIn } from '@/lib/format';

/** Daily job: creates every repeating entry that is due, so balances are right even before anyone opens the app. */
export async function GET(req: Request) {
  const secret = process.env['CRON_SECRET'];
  const given = req.headers.get('authorization') ?? '';
  const want = `Bearer ${secret ?? ''}`;
  if (!secret || given.length !== want.length || !timingSafeEqual(Buffer.from(given), Buffer.from(want))) return new Response('Unauthorized', { status: 401 });
  // Runs after midnight UTC. People ahead of UTC also get theirs as soon as they open the app.
  const created = await runDueRecurrences('all', todayIn('UTC'));
  return Response.json({ created });
}
