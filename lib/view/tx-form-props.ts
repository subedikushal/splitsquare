import 'server-only';
import type { TxInitial, TxMember } from '@/components/tx-form';
import type { GroupView, TxView } from '../data/groups';
import { CURRENCIES } from '../format';
import { ratesInto, usdRates } from '../rates';

/** Members and today's exchange rates for the transaction form. */
export async function txFormProps(g: GroupView): Promise<{ members: TxMember[]; rates: Record<string, string> }> {
  let rates: Record<string, string> = { [g.currency]: '1' };
  try {
    rates = ratesInto(await usdRates(), CURRENCIES, g.currency);
  } catch {
    /* rates service down: the form asks for a rate by hand */
  }
  return { members: g.members.map((m) => ({ id: m.id, name: m.name, weight: m.weight, active: m.active })), rates };
}

export function toTxInitial(v: TxView): TxInitial {
  const t = v.tx;
  const s = t.split;
  const split: TxInitial['split'] = v.items?.length
    ? { mode: 'items', items: v.items.map((i) => ({ name: i.name, amount: i.amount, forWhom: i.forWhom })) }
    : s.mode === 'even'
      ? { mode: 'even', members: s.members.map((m) => m.memberId) }
      : s.mode === 'shares'
        ? { mode: 'shares', members: s.members.map((m) => ({ memberId: m.memberId, weight: m.weight })) }
        : { mode: 'amounts', members: s.members.map((m) => ({ memberId: m.memberId, amount: m.amount })) };
  return {
    id: t.id,
    type: t.type,
    purpose: t.purpose,
    total: t.total,
    currency: t.currency,
    rate: t.rate,
    date: t.date,
    category: v.category,
    payers: t.paidBy.map((p) => ({ memberId: p.memberId, amount: p.amount })),
    split,
    receiptUrl: v.receiptId ? `/api/receipts/${v.receiptId}` : null,
  };
}
