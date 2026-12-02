import Link from 'next/link';
import type { Metadata } from 'next';
import { PersonAvatar } from '@/components/avatar';
import { EntryList } from '@/components/entry-list';
import { NotificationsPrompt } from '@/components/forms';
import { Tabs } from '@/components/tabs';
import { accountKind, isCredit } from '@/lib/accounts';
import { addMonths, change, insights } from '@/lib/analytics';
import { requireUser, userTimeZone, userToday } from '@/lib/auth';
import { accountsFor } from '@/lib/data/accounts';
import { groupsForUser, invitationsFor, recentGroupActivity } from '@/lib/data/groups';
import { Invitations } from '@/components/invitations';
import { runDueRecurrences } from '@/lib/data/recurring';
import { entriesSince, recentEntries } from '@/lib/data/personal';
import { balanceWords, money, monthLabel, signedMoney } from '@/lib/format';

export const metadata: Metadata = { title: 'Home' };

function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="card text-center text-ink-2">
      <p className="font-medium text-ink">{title}</p>
      <div className="mt-1 text-[14px]">{children}</div>
    </div>
  );
}

export default async function HomePage() {
  const [user, today, tz] = await Promise.all([requireUser(), userToday(), userTimeZone()]);
  await runDueRecurrences({ userId: user.id }, today);
  const [monthEntries, recent, groups, accounts, activity, invites] = await Promise.all([
    entriesSince(user.id, user.currency, addMonths(today.slice(0, 7), -1) + '-01'),
    recentEntries(user.id, 30),
    groupsForUser(user.id, today),
    accountsFor(user.id),
    recentGroupActivity(user.id, 6),
    invitationsFor(user.id, user.email),
  ]);
  const r = insights(monthEntries, today, 1);
  const pace = change(r.thisMonth.spent, r.thisMonth.previousSpentSameDay);
  const month = today.slice(0, 7);
  const thisMonth = monthEntries.filter((e) => e.kind === 'expense' && e.date.startsWith(month) && e.date <= today);
  // Spending per card this month; on a credit card that is money still to pay off.
  const cards = accounts.map((a) => {
    const spent = thisMonth.filter((e) => e.accountId === a.id);
    return { ...a, amount: spent.reduce((s, e) => s + e.amount, 0), count: spent.length };
  });
  const noCard = thisMonth.filter((e) => !e.accountId).reduce((s, e) => s + e.amount, 0);
  const owedOnCredit = cards.filter(isCredit).reduce((s, a) => s + a.amount, 0);
  const activeGroups = groups.filter((g) => !g.archived);
  const when = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) });

  const activityTab = recent.length ? (
    <EntryList entries={recent} today={today} accounts={accounts} />
  ) : (
    <Empty title="No entries yet">Tap + below to add your first expense or income.</Empty>
  );

  const cardsTab = accounts.length ? (
    <div className="space-y-2">
      <ul className="card divide-y divide-line p-0">
        {cards.map((a) => (
          <li key={a.id}>
            <Link href={`/accounts/${a.id}`} className="flex items-center gap-3 px-4 py-3 active:bg-surface-2">
              <span aria-hidden className="text-[18px]">
                {accountKind(a.kind).icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{a.name}</span>
                <span className="block text-[12px] text-muted">
                  {accountKind(a.kind).label}
                  {a.count ? ` · ${a.count} ${a.count === 1 ? 'expense' : 'expenses'}` : ' · nothing this month'}
                </span>
              </span>
              <span className={`text-[15px] font-semibold tabular-nums ${a.amount ? '' : 'text-muted'}`}>{money(a.amount, user.currency)}</span>
            </Link>
          </li>
        ))}
        {noCard > 0 ? (
          <li className="flex items-center gap-3 px-4 py-3 text-ink-2">
            <span aria-hidden className="w-[18px] text-center">
              ·
            </span>
            <span className="flex-1">No card set</span>
            <span className="text-[15px] tabular-nums">{money(noCard, user.currency)}</span>
          </li>
        ) : null}
      </ul>
      <p className="flex items-center justify-between px-1 text-[12px] text-muted">
        <span>{owedOnCredit > 0 ? `${money(owedOnCredit, user.currency)} on credit cards to pay off` : `Spent with each card in ${monthLabel(month)}`}</span>
        <Link href="/profile#cards" className="font-medium text-ink-2 underline underline-offset-2">
          Manage cards
        </Link>
      </p>
    </div>
  ) : (
    <Empty title="No cards yet">
      <p>Name your cards to see what you spent on each one.</p>
      <Link href="/profile#cards" className="btn-ghost mt-3 inline-flex h-9 px-4 text-[14px]">
        Add a card
      </Link>
    </Empty>
  );

  const groupsTab = activeGroups.length ? (
    <div className="space-y-4">
      <ul className="card divide-y divide-line p-0">
        {activeGroups.map((g) => (
          <li key={g.id}>
            <Link href={`/groups/${g.id}`} className="flex items-center justify-between gap-3 px-4 py-3 active:bg-surface-2">
              <span className="min-w-0">
                <span className="block truncate font-medium">{g.name}</span>
                <span className="block text-[12px] text-muted">
                  {g.memberCount} {g.memberCount === 1 ? 'person' : 'people'}
                </span>
              </span>
              {g.myBalance === 0 ? (
                <span className="text-[14px] text-muted">Settled up</span>
              ) : (
                <span className={`text-[15px] font-semibold tabular-nums ${g.myBalance > 0 ? 'text-good' : 'text-bad'}`}>
                  <span aria-hidden>{signedMoney(g.myBalance, g.currency)}</span>
                  <span className="sr-only">{balanceWords(g.myBalance, g.currency)}</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {activity.length ? (
        <section>
          <h2 className="eyebrow mb-2 px-1">Latest in your groups</h2>
          <ul className="card divide-y divide-line p-0">
            {activity.map((c) => (
              <li key={c.id}>
                <Link href={`/groups/${c.groupId}/history`} className="block px-4 py-3 active:bg-surface-2">
                  <span className="block text-[14px]">
                    <span className="font-medium">{c.mine ? 'You' : c.by}</span> {c.summary}
                  </span>
                  <span className="block truncate text-[12px] text-muted">
                    {c.groupName} · {when.format(c.at)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  ) : (
    <Empty title="No groups yet">
      <p>Split trips, rent or dinners with friends.</p>
      <Link href="/groups/new" className="btn-ghost mt-3 inline-flex h-9 px-4 text-[14px]">
        Start a group
      </Link>
    </Empty>
  );

  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{monthLabel(month, true)}</p>
          <h1 className="truncate text-[24px] font-semibold tracking-tight">Hi, {user.name.split(' ')[0]}</h1>
        </div>
        <Link href="/profile" aria-label="Your profile" className="rounded-full ring-offset-2 ring-offset-[var(--bg)] focus-visible:ring-2">
          <PersonAvatar name={user.name} avatar={user.avatar} imageUrl={user.imageUrl} className="size-11 text-[15px]" />
        </Link>
      </header>

      <section className="card">
        <p className="text-[13px] text-ink-2">Spent this month</p>
        <p className="mt-1 text-[40px] leading-none font-semibold tracking-tight text-expense tabular-nums">{money(r.totals.expense, user.currency)}</p>
        <p className="mt-2 text-[13px] text-muted">
          {pace === null ? 'Nothing to compare with last month yet.' : `${Math.abs(Math.round(pace * 100))}% ${pace <= 0 ? 'less' : 'more'} than this time last month`}
        </p>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
          <div>
            <dt className="text-[13px] text-ink-2">Income</dt>
            <dd className="font-semibold text-income tabular-nums">{money(r.totals.income, user.currency)}</dd>
          </div>
          <div>
            <dt className="text-[13px] text-ink-2">Left over</dt>
            <dd className={`font-semibold tabular-nums ${r.totals.net < 0 ? 'text-expense' : r.totals.net > 0 ? 'text-income' : ''}`}>
              {r.totals.net < 0 ? '−' : ''}
              {money(Math.abs(r.totals.net), user.currency)}
            </dd>
          </div>
        </dl>
      </section>

      <Invitations invites={invites} />

      {groups.length > 0 ? <NotificationsPrompt publicKey={process.env['NEXT_PUBLIC_VAPID_PUBLIC_KEY'] ?? ''} /> : null}

      <Tabs
        label="Home"
        tabs={[
          { id: 'activity', label: 'Activity', content: activityTab },
          { id: 'cards', label: 'Cards', content: cardsTab },
          { id: 'groups', label: 'Groups', content: groupsTab },
        ]}
      />
    </div>
  );
}
