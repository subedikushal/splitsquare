import { auth } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';
import { db, schema } from '@/lib/db';
import { membership, UUID } from '@/lib/data/groups';

/** A receipt photo, for people in its group only. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { userId }] = await Promise.all([params, auth()]);
  if (!userId) return new Response('Sign in first', { status: 401 });
  if (!UUID.test(id)) return new Response('Not found', { status: 404 });
  const [row] = await db.select().from(schema.receipts).where(eq(schema.receipts.id, id)).limit(1);
  if (!row || !(await membership(row.groupId, userId))) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: {
      'Content-Type': row.mime,
      'Cache-Control': 'private, max-age=604800, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      ...(new URL(req.url).searchParams.has('download')
        ? { 'Content-Disposition': `attachment; filename="receipt-${id.slice(0, 8)}.${row.mime.split('/')[1] === 'jpeg' ? 'jpg' : row.mime.split('/')[1]}"` }
        : {}),
    },
  });
}
