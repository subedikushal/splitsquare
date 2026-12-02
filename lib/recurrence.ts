/** Dates for repeating transactions. Pure functions over YYYY-MM-DD strings. */

export type RepeatRule =
  | { readonly every: 'month'; readonly on: 'day' }
  | { readonly every: 'month'; readonly on: 'weekday' }
  | { readonly every: 'month'; readonly on: 'last' }
  | { readonly every: 'year' };

export type RepeatKey = 'none' | 'month-day' | 'month-weekday' | 'month-last' | 'year';

export function ruleFromKey(key: RepeatKey): RepeatRule | null {
  switch (key) {
    case 'month-day':
      return { every: 'month', on: 'day' };
    case 'month-weekday':
      return { every: 'month', on: 'weekday' };
    case 'month-last':
      return { every: 'month', on: 'last' };
    case 'year':
      return { every: 'year' };
    case 'none':
      return null;
  }
}

export function keyFromRule(rule: RepeatRule | null): RepeatKey {
  if (!rule) return 'none';
  return rule.every === 'year' ? 'year' : rule.on === 'day' ? 'month-day' : rule.on === 'weekday' ? 'month-weekday' : 'month-last';
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORDINALS = ['first', 'second', 'third', 'fourth', 'last'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function parts(d: string): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number);
  return [y ?? 2000, m ?? 1, day ?? 1];
}
function fmt(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function lastDay(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
function weekday(y: number, m: number, d: number): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
/** Which occurrence of its weekday a date is in its month: 0 = first … 3 = fourth, 4 = fifth (treated as last). */
function weekIndex(d: number): number {
  return Math.floor((d - 1) / 7);
}

/** The k-th date of the series that starts on `start` (k = 0 is `start` itself). */
export function occurrence(rule: RepeatRule, start: string, k: number): string {
  const [sy, sm, sd] = parts(start);
  if (rule.every === 'year') {
    const y = sy + k;
    return fmt(y, sm, Math.min(sd, lastDay(y, sm)));
  }
  const index = sy * 12 + (sm - 1) + k;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  if (rule.on === 'day') return fmt(y, m, Math.min(sd, lastDay(y, m)));
  if (rule.on === 'last') return fmt(y, m, lastDay(y, m));
  const wd = weekday(sy, sm, sd);
  const nth = weekIndex(sd);
  const first = 1 + ((wd - weekday(y, m, 1) + 7) % 7);
  if (nth < 4) return fmt(y, m, first + nth * 7);
  let d = first;
  while (d + 7 <= lastDay(y, m)) d += 7;
  return fmt(y, m, d);
}

/** How many steps of the series lie between `start` and `date` (which must be an occurrence). */
function stepOf(rule: RepeatRule, start: string, date: string): number {
  const [sy, sm] = parts(start);
  const [y, m] = parts(date);
  return rule.every === 'year' ? y - sy : y * 12 + m - (sy * 12 + sm);
}

/** The occurrence after `date` in the series that starts on `start`. */
export function nextAfter(rule: RepeatRule, start: string, date: string): string {
  return occurrence(rule, start, stepOf(rule, start, date) + 1);
}

/** Every occurrence from `from` (an occurrence) up to and including `until`. */
export function dueDates(rule: RepeatRule, start: string, from: string, until: string, limit = 120): string[] {
  const out: string[] = [];
  let k = stepOf(rule, start, from);
  for (let d = occurrence(rule, start, k); d <= until && out.length < limit; d = occurrence(rule, start, ++k)) out.push(d);
  return out;
}

/** "Monthly on day 31", "Monthly on the second Tuesday", "Yearly on 29 February"… */
export function describeRule(rule: RepeatRule, start: string): string {
  const [y, m, d] = parts(start);
  if (rule.every === 'year') return `Yearly on ${d} ${MONTHS[m - 1] ?? ''}`;
  if (rule.on === 'day') return `Monthly on day ${d}`;
  if (rule.on === 'last') return 'Monthly on the last day';
  return `Monthly on the ${ORDINALS[weekIndex(d)]} ${WEEKDAYS[weekday(y, m, d)]}`;
}
