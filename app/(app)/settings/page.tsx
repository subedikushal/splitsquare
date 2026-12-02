import Link from 'next/link';
import type { Metadata } from 'next';
import { SignOutButton } from '@clerk/nextjs';
import { PersonAvatar } from '@/components/avatar';
import { AutoSubmitToggle, ConfirmButton, CurrencyForm, NotificationsToggle, TestEmailButton } from '@/components/forms';
import { PageHeader } from '@/components/page-header';
import { ThemeToggle } from '@/components/theme-toggle';
import { setEmailNotify, stopPersonalRecurrence } from '@/lib/actions/personal';
import { requireUser } from '@/lib/auth';
import { categoryOf } from '@/lib/categories';
import { accountsFor } from '@/lib/data/accounts';
import { personalRecurrences, profile } from '@/lib/data/personal';
import { dayLabel, money } from '@/lib/format';
import { describeRule } from '@/lib/recurrence';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const user = await requireUser();
  const [me, repeating, accounts] = await Promise.all([profile(user.id), personalRecurrences(user.id), accountsFor(user.id)]);
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" />
      <Link href="/profile" className="card flex items-center gap-3 active:bg-surface-2">
        <PersonAvatar name={user.name} avatar={user.avatar} imageUrl={user.imageUrl} className="size-12 text-[16px]" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{user.name}</span>
          <span className="block truncate text-[13px] text-muted">
            Name, picture{accounts.length ? `, ${accounts.length} ${accounts.length === 1 ? 'card' : 'cards'}` : ', cards'}
          </span>
        </span>
        <span aria-hidden className="text-muted">
          ›
        </span>
      </Link>
      <section className="card space-y-3">
        <h2 className="font-semibold">Appearance</h2>
        <ThemeToggle />
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Currency</h2>
        <CurrencyForm currency={user.currency} />
      </section>

      <section className="card space-y-4">
        <NotificationsToggle publicKey={process.env['NEXT_PUBLIC_VAPID_PUBLIC_KEY'] ?? ''} />
        <form action={setEmailNotify} className="border-t border-line pt-4">
          <AutoSubmitToggle
            name="emailNotify"
            defaultChecked={me.emailNotify}
            label="Group emails"
            hint={`When something is added, edited or deleted in your groups${me.email ? `, to ${me.email}` : ''}.`}
          />
        </form>
        <TestEmailButton />
      </section>

      {repeating.length ? (
        <section>
          <h2 className="eyebrow mb-2 px-1">Repeating entries</h2>
          <ul className="card divide-y divide-line p-0">
            {repeating.map((r) => {
              const kind = r.kind === 'income' ? 'income' : 'expense';
              const cat = categoryOf(kind, r.category);
              return (
                <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="text-[18px]" aria-hidden>
                    {cat.icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {r.note || cat.label} · {money(r.amount, r.currency)}
                    </span>
                    <span className="block truncate text-[12px] text-muted">
                      {describeRule(r.rule, r.startDate)} · next {dayLabel(r.nextDate)}
                    </span>
                  </span>
                  <form action={stopPersonalRecurrence}>
                    <input type="hidden" name="id" value={r.id} />
                    <ConfirmButton className="btn-ghost h-9 px-4 text-[13px]" confirmLabel="Stop it">
                      Stop
                    </ConfirmButton>
                  </form>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 px-1 text-[12px] text-muted">Repeats in groups are under each group’s Settings.</p>
        </section>
      ) : null}

      <section className="card space-y-2 text-[14px] text-ink-2">
        <h2 className="text-[16px] font-semibold text-ink">Install on your phone</h2>
        <p>
          <span className="font-medium text-ink">iPhone:</span> open this site in Safari, tap Share, then Add to Home Screen. Notifications work once it is installed.
        </p>
        <p>
          <span className="font-medium text-ink">Android:</span> open it in Chrome, tap ⋮, then Install app.
        </p>
        <p>Long-press the app icon for shortcuts to add an expense or an income straight away.</p>
      </section>

      <section className="card space-y-2 text-[14px] text-ink-2">
        <h2 className="text-[16px] font-semibold text-ink">Tips</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Split a restaurant bill item by item: choose “Items” when adding an expense.</li>
          <li>Spent abroad? Pick the currency on the expense; the group total uses that day’s rate, which you can change later.</li>
          <li>Rent or subscriptions: set “Repeat” and the app adds it every month.</li>
          <li>Date an expense in the future and it counts only from that day.</li>
          <li>Search a group’s entries by name, person or amount, and export them to CSV or Excel.</li>
        </ul>
      </section>

      <section className="card flex items-center justify-between">
        <span>
          <span className="block font-medium">{user.name}</span>
          <span className="text-[13px] text-muted">Signed in</span>
        </span>
        <SignOutButton>
          <button className="btn-ghost h-9 px-4 text-[14px]">Sign out</button>
        </SignOutButton>
      </section>
    </div>
  );
}
