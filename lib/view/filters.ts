import type { GroupView, TxView } from '../data/groups';
import { centsToInput } from '../format';

export interface TxFilters {
  readonly q: string;
  readonly type: '' | 'expense' | 'income' | 'transfer';
  readonly member: string;
  readonly category: string;
  readonly from: string;
  readonly to: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
type Params = Record<string, string | string[] | undefined> | URLSearchParams;

export function readFilters(sp: Params): TxFilters {
  const get = (k: string): string => {
    const v = sp instanceof URLSearchParams ? sp.get(k) : sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim().slice(0, 80) ?? '';
  };
  const type = get('type');
  return {
    q: get('q'),
    type: type === 'expense' || type === 'income' || type === 'transfer' ? type : '',
    member: get('member'),
    category: get('category'),
    from: DATE.test(get('from')) ? get('from') : '',
    to: DATE.test(get('to')) ? get('to') : '',
  };
}

export const hasFilters = (f: TxFilters): boolean => Boolean(f.q || f.type || f.member || f.category || f.from || f.to);

export function filterParams(f: TxFilters): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
  return p.toString();
}

/** Entries matching the filters. Text matches the description, people's names or the amount. */
export function filterTransactions(g: GroupView, f: TxFilters): TxView[] {
  const names = new Map(g.members.map((m) => [m.id as string, m.name.toLowerCase()]));
  const q = f.q.toLowerCase();
  return g.transactions.filter((v) => {
    const t = v.tx;
    if (f.type && t.type !== f.type) return false;
    if (f.category && v.category !== f.category) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    const people = [...t.paidBy.map((p) => p.memberId as string), ...t.split.members.map((s) => s.memberId as string)];
    if (f.member && !people.includes(f.member)) return false;
    if (q) {
      const hay = [t.purpose.toLowerCase(), ...people.map((id) => names.get(id) ?? ''), ...(v.items ?? []).map((i) => i.name.toLowerCase())];
      const amounts = [centsToInput(t.total), centsToInput(v.groupTotal)];
      if (!hay.some((h) => h.includes(q)) && !amounts.some((a) => a.startsWith(q.replace(',', '.')))) return false;
    }
    return true;
  });
}
