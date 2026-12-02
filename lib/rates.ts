import 'server-only';
import { eq } from 'drizzle-orm';
import { db, schema } from './db';

const MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** Units of each currency per 1 USD, cached in the database and refreshed twice a day. */
export async function usdRates(): Promise<Record<string, number>> {
  const [row] = await db.select().from(schema.exchangeRates).where(eq(schema.exchangeRates.base, 'USD')).limit(1);
  if (row && Date.now() - row.fetchedAt.getTime() < MAX_AGE_MS) return row.rates;
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(4000) });
    const body = (await res.json()) as { result?: string; rates?: Record<string, number> };
    if (body.result !== 'success' || !body.rates) throw new Error('bad response');
    const rates = body.rates;
    await db
      .insert(schema.exchangeRates)
      .values({ base: 'USD', rates })
      .onConflictDoUpdate({ target: schema.exchangeRates.base, set: { rates, fetchedAt: new Date() } });
    return rates;
  } catch {
    return row?.rates ?? { USD: 1 };
  }
}

/** How many `to` one `from` buys, as a decimal string with 6 significant digits ("1" if unknown). */
export function rateBetween(rates: Record<string, number>, from: string, to: string): string {
  if (from === to) return '1';
  const f = rates[from];
  const t = rates[to];
  if (!f || !t) return '1';
  const r = t / f;
  const digits = Math.max(0, 6 - Math.floor(Math.log10(r)) - 1);
  return String(Number(r.toFixed(Math.min(digits, 10))));
}

/** Rates from every supported currency into `to`. */
export function ratesInto(rates: Record<string, number>, currencies: readonly string[], to: string): Record<string, string> {
  return Object.fromEntries(currencies.map((c) => [c, rateBetween(rates, c, to)]));
}
