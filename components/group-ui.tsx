import Link from 'next/link';
import { PersonAvatar } from '@/components/avatar';
import type { GroupMember, GroupView, TxView } from '@/lib/data/groups';
import { dayLabel, money } from '@/lib/format';
import { colorHex, colorInk, groupCategory } from '@/lib/group-config';

const TABS = [
  { id: 'overview', label: 'Overview', path: '' },
  { id: 'transactions', label: 'Entries', path: '/transactions' },
  { id: 'members', label: 'People', path: '/members' },
  { id: 'history', label: 'History', path: '/history' },
  { id: 'settings', label: 'Settings', path: '/settings' },
] as const;
export type GroupTab = (typeof TABS)[number]['id'];

export function GroupTabs({ id, active }: { id: string; active: GroupTab }) {
  return (
    <nav aria-label="Group" className="-mx-4 mb-5 overflow-x-auto px-4">
      {/* All five tabs fit a 375px phone; narrower screens scroll. */}
      <ul className="flex w-full min-w-max rounded-full bg-surface-2 p-1">
        {TABS.map((t) => (
          <li key={t.id} className="flex-1">
            <Link
              href={`/groups/${id}${t.path}`}
              aria-current={t.id === active ? 'page' : undefined}
              className={`block rounded-full px-2 py-1.5 text-center text-[13px] font-medium ${t.id === active ? 'bg-surface text-ink shadow-sm' : 'text-ink-2'}`}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function GroupDot({ color, name, size = 'md' }: { color: string; name: string; size?: 'md' | 'lg' }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-xl font-semibold ${size === 'lg' ? 'size-11 text-[17px]' : 'size-8 text-[13px]'}`}
      style={{ background: colorHex(color), color: colorInk(color) }}
      aria-hidden
    >
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Avatar({ member, size = 9 }: { member: Pick<GroupMember, 'name' | 'imageUrl' | 'avatar'>; size?: 8 | 9 }) {
  return <PersonAvatar name={member.name} avatar={member.avatar} imageUrl={member.imageUrl} className={size === 8 ? 'size-8 text-[12px]' : 'size-9 text-[13px]'} />;
}

export function whoFn(g: GroupView) {
  const name = new Map(g.members.map((m) => [m.id as string, m.name]));
  return (id: string) => (id === g.me.id ? 'You' : (name.get(id) ?? 'Someone'));
}

function splitLabel(v: TxView): string {
  if (v.items?.length) return `${v.items.length} items`;
  const s = v.tx.split;
  if (s.mode === 'even') return `split ${s.members.length} ways`;
  if (s.mode === 'shares') return 'split by shares';
  return 'exact amounts';
}

/** One row in a list of group entries. */
export function TxRow({ g, v, who }: { g: GroupView; v: TxView; who: (id: string) => string }) {
  const t = v.tx;
  const payers = t.paidBy.map((p) => who(p.memberId));
  const payerText = payers.length > 2 ? `${payers.length} people` : payers.join(' & ');
  const cat = groupCategory(v.category);
  const title = t.type === 'transfer' ? `${who(t.paidBy[0]?.memberId ?? '')} paid ${who(t.split.members[0]?.memberId ?? '')}` : t.purpose;
  const detail =
    t.type === 'transfer'
      ? t.purpose && t.purpose !== 'Payment'
        ? t.purpose
        : 'payment'
      : t.type === 'income'
        ? `${payerText} received · ${splitLabel(v)}`
        : `${payerText} paid · ${splitLabel(v)}`;
  const foreign = t.currency !== g.currency;
  const icon = t.type === 'transfer' ? '⇄' : t.type === 'income' ? '↓' : (cat?.icon ?? '•');
  return (
    <Link href={`/groups/${g.id}/expenses/${t.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-[15px]" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          {title}
          {v.recurrenceId ? (
            <span className="ml-1 text-muted" title="Repeats">
              ↻
            </span>
          ) : null}
          {v.receiptId ? (
            <span className="ml-1 text-muted" title="Has a receipt">
              📎
            </span>
          ) : null}
        </span>
        <span className="block truncate text-[12px] text-muted">
          {v.future ? <span className="mr-1 rounded bg-surface-2 px-1.5 py-0.5 font-medium text-ink-2">Upcoming</span> : null}
          {dayLabel(t.date)} · {detail}
        </span>
      </span>
      <span className="text-right">
        <span className={`block font-medium tabular-nums ${t.type === 'transfer' ? 'text-muted' : t.type === 'income' ? 'text-income' : ''}`}>
          {money(v.groupTotal, g.currency)}
        </span>
        {foreign ? <span className="block text-[11px] text-muted tabular-nums">{money(t.total, t.currency)}</span> : null}
      </span>
    </Link>
  );
}
