/** Formatting and constants shared by server and client code. */

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'INR', 'NPR', 'AUD', 'CAD', 'CHF', 'CNY', 'SGD', 'AED', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'NZD', 'HKD', 'ZAR', 'BRL', 'MXN'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const isCurrency = (s: string): s is Currency => (CURRENCIES as readonly string[]).includes(s);

const formatters = new Map<string, Intl.NumberFormat>();
function formatter(currency: string, compact: boolean): Intl.NumberFormat {
  const key = `${currency}:${compact}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      ...(compact ? { notation: 'compact', maximumFractionDigits: 1 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    });
    formatters.set(key, f);
  }
  return f;
}

/** 123456 cents -> "$1,234.56". */
export function money(amountCents: number, currency: string): string {
  return formatter(currency, false).format(amountCents / 100);
}

/** A balance with its sign: 8250 -> "+$82.50", -8250 -> "−$82.50" (true minus sign), 0 -> "$0.00". */
export function signedMoney(amountCents: number, currency: string): string {
  const abs = money(Math.abs(amountCents), currency);
  return amountCents > 0 ? `+${abs}` : amountCents < 0 ? `−${abs}` : abs;
}

/** Words for screen readers, since "−" alone is easy to miss: "you owe $82.50". */
export function balanceWords(amountCents: number, currency: string): string {
  return amountCents > 0 ? `you are owed ${money(amountCents, currency)}` : amountCents < 0 ? `you owe ${money(-amountCents, currency)}` : 'settled';
}

/** 123456 cents -> "$1.2K", for chart axes. */
export function moneyCompact(amountCents: number, currency: string): string {
  return formatter(currency, true).format(amountCents / 100);
}

/** Cents as an input value, 1250 -> "12.50". */
export function centsToInput(amountCents: number): string {
  return (amountCents / 100).toFixed(2);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11" -> "Nov", or "Nov 2026" with the year. */
export function monthLabel(month: string, withYear = false): string {
  const [y, m] = month.split('-');
  const name = MONTHS[Number(m) - 1] ?? month;
  return withYear ? `${name} ${y}` : name;
}

/** "2026-11-30" -> "30 Nov". */
export function dayLabel(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1] ?? ''}`;
}

/** Today as YYYY-MM-DD in the given IANA time zone (falls back to UTC). */
export function todayIn(timeZone: string | undefined): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timeZone ?? 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '')).toUpperCase();
}

export function currencySymbol(currency: string): string {
  return formatter(currency, false).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;
}
