import { auth } from '@clerk/nextjs/server';
import { userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';
import { exportTable, toCsv, toXlsx } from '@/lib/view/export';
import { filterTransactions, readFilters } from '@/lib/view/filters';

/** Downloads a group's entries as CSV or Excel, with the same filters as the entries screen. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { userId }] = await Promise.all([params, auth()]);
  if (!userId) return new Response('Sign in first', { status: 401 });
  const g = await groupForUser(id, userId, await userToday());
  if (!g) return new Response('Not found', { status: 404 });
  const sp = new URL(req.url).searchParams;
  const table = exportTable(g, filterTransactions(g, readFilters(sp)));
  const base = g.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'group';
  const headers = { 'Cache-Control': 'private, no-store' };
  if (sp.get('format') === 'xlsx') {
    return new Response(await toXlsx(g, table), {
      headers: { ...headers, 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${base}.xlsx"` },
    });
  }
  return new Response(toCsv(table), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${base}.csv"` } });
}
