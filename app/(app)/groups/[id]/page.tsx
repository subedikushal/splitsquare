import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BalanceBars } from '@/components/balance-bars';
import { ConfirmButton, CopyLink, RemindButton } from '@/components/forms';
import { GroupTabs, TxRow, whoFn } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { recordPayment, setArchived, settleAll } from '@/lib/actions/groups';
import { requireUser, userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';
import { balanceWords, money, signedMoney } from '@/lib/format';

export const metadata: Metadata = { title: 'Group' };

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, today] = await Promise.all([params, requireUser(), userToday()]);
  const g = await groupForUser(id, user.id, today);
  if (!g) notFound();
  const who = whoFn(g);
  const member = (mid: string) => g.members.find((m) => m.id === mid);
  const spent = g.transactions.filter((t) => t.tx.type === 'expense' && !t.future).reduce((a, t) => a + t.groupTotal, 0);
  const mine = g.balances.get(g.me.id) ?? 0;
  const upcoming = g.transactions
    .filter((t) => t.future)
    .reverse()
    .slice(0, 5);
  const recent = g.transactions.filter((t) => !t.future).slice(0, 6);
  const alone = g.members.length === 1;
  const vizPeople = g.members
    .filter((m) => m.active || (g.balances.get(m.id) ?? 0) !== 0)
    .map((m) => ({ id: m.id as string, name: m.name, balance: g.balances.get(m.id) ?? 0, isMe: m.id === g.me.id }));
  // Payments that involve you come first; the rest keep the engine's order.
  const involvesMe = (d: (typeof g.debts)[number]) => (d.from === g.me.id || d.to === g.me.id ? 0 : 1);
  const payments = [...g.debts].sort((a, b) => involvesMe(a) - involvesMe(b));

  return (
    <div>
      <PageHeader title={g.name} back="/groups" />
      <GroupTabs id={g.id} active="overview" />

      {g.archived ? (
        <form action={setArchived} className="card mb-4 flex items-center justify-between gap-3 bg-surface-2">
          <input type="hidden" name="groupId" value={g.id} />
          <input type="hidden" name="archive" value="0" />
          <span className="text-[14px] text-ink-2">This group is archived.</span>
          {g.canEdit ? <button className="btn-ghost h-9 px-4 text-[13px]">Restore</button> : null}
        </form>
      ) : null}

      <div className="space-y-6">
        <section className="card">
          <p className="text-[13px] text-ink-2">Your balance</p>
          <p className={`mt-1 text-[36px] leading-none font-semibold tracking-tight tabular-nums ${mine > 0 ? 'text-good' : mine < 0 ? 'text-bad' : ''}`}>
            <span aria-hidden>{signedMoney(mine, g.currency)}</span>
            <span className="sr-only">{balanceWords(mine, g.currency)}</span>
          </p>
          <p className="mt-2 text-[13px] text-muted">
            Group spent {money(spent, g.currency)} · {g.members.length} {g.members.length === 1 ? 'person' : 'people'}
          </p>
          {g.canEdit ? null : <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">You can view this group. Ask an owner if you need to add entries.</p>}
        </section>

        {vizPeople.length > 1 && g.transactions.some((t) => !t.future) ? <BalanceBars currency={g.currency} people={vizPeople} /> : null}

        {alone || g.transactions.length === 0 ? (
          <section className="card space-y-3">
            <h2 className="font-semibold">Getting started</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-[14px] text-ink-2">
              <li className={alone ? '' : 'text-muted line-through'}>Invite people by email under People. They’re added once they accept, and get updates when anything changes.</li>
              <li>Add what each person paid. Split equally, by shares, by exact amounts or item by item.</li>
              <li>Settle up: the app works out the fewest payments, so everyone is square.</li>
            </ol>
            {g.inviteActive ? <CopyLink path={`/join/${g.inviteCode}`} /> : null}
          </section>
        ) : null}

        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="eyebrow">
              Settle up
              {payments.length ? ` · ${payments.length} ${payments.length === 1 ? 'payment' : 'payments'}` : null}
            </h2>
            {payments.length > 1 && g.canEdit ? (
              <form action={settleAll}>
                <input type="hidden" name="groupId" value={g.id} />
                <ConfirmButton className="text-[13px] font-medium text-ink-2" confirmLabel="Tap again: records every payment">
                  Settle all
                </ConfirmButton>
              </form>
            ) : null}
          </div>
          {payments.length === 0 ? (
            <p className="card text-center text-[14px] text-ink-2">Everyone is settled. 🎉</p>
          ) : (
            <ul className="card divide-y divide-line p-0">
              {payments.map((d) => {
                const debtor = member(d.from);
                const iPay = d.from === g.me.id;
                const owedToMe = d.to === g.me.id;
                const reminder = `Hi ${debtor?.name ?? ''}, a reminder from ${g.name}: you owe me ${money(d.amount, g.currency)}.`;
                return (
                  <li key={`${d.from}-${d.to}`} className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="min-w-0 flex-1 text-[15px]">
                        <span className="font-medium">{who(d.from)}</span>
                        <span className="text-ink-2"> {iPay ? 'pay' : 'pays'} </span>
                        <span className="font-medium">{owedToMe ? 'you' : who(d.to)}</span>
                        <span className="block font-semibold tabular-nums">{money(d.amount, g.currency)}</span>
                      </span>
                      {owedToMe ? <RemindButton groupId={g.id} from={d.from} canSend={Boolean(debtor?.userId || debtor?.email)} message={reminder} /> : null}
                      {g.canEdit ? (
                        <form action={recordPayment}>
                          <input type="hidden" name="groupId" value={g.id} />
                          <input type="hidden" name="from" value={d.from} />
                          <input type="hidden" name="to" value={d.to} />
                          <input type="hidden" name="amount" value={d.amount} />
                          <ConfirmButton className="btn-ghost h-9 px-4 text-[13px]" confirmLabel="Confirm">
                            Mark paid
                          </ConfirmButton>
                        </form>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {upcoming.length ? (
          <section>
            <h2 className="eyebrow mb-2 px-1">Upcoming</h2>
            <ul className="card divide-y divide-line p-0">
              {upcoming.map((v) => (
                <li key={v.tx.id}>
                  <TxRow g={g} v={v} who={who} />
                </li>
              ))}
            </ul>
            <p className="mt-2 px-1 text-[12px] text-muted">These count towards balances on their date.</p>
          </section>
        ) : null}

        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="eyebrow">Recent</h2>
            {g.transactions.length > recent.length ? (
              <Link href={`/groups/${g.id}/transactions`} className="text-[13px] font-medium text-ink-2">
                See all
              </Link>
            ) : null}
          </div>
          {recent.length === 0 ? (
            <p className="card text-center text-[14px] text-ink-2">No entries yet. Tap + below to add one to this group.</p>
          ) : (
            <ul className="card divide-y divide-line p-0">
              {recent.map((v) => (
                <li key={v.tx.id}>
                  <TxRow g={g} v={v} who={who} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
