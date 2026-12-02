import type { Metadata } from 'next';
import { AccountForm } from '@/components/account-form';
import { ConfirmButton } from '@/components/forms';
import { PageHeader } from '@/components/page-header';
import { ProfileForm } from '@/components/profile-form';
import { accountKind } from '@/lib/accounts';
import { deleteAccount } from '@/lib/actions/accounts';
import { requireUser } from '@/lib/auth';
import { randomAvatarSeed } from '@/lib/avatar';
import { accountsFor } from '@/lib/data/accounts';

export const metadata: Metadata = { title: 'Profile' };

export default async function ProfilePage() {
  const user = await requireUser();
  const accounts = await accountsFor(user.id);

  return (
    <div className="space-y-6">
      <PageHeader title="Profile" back="/settings" />

      <section className="card">
        <ProfileForm name={user.name} email={user.email} avatar={user.avatar} imageUrl={user.imageUrl} suggestions={Array.from({ length: 7 }, randomAvatarSeed)} />
      </section>

      <section id="cards" className="scroll-mt-4 space-y-3">
        <h2 className="eyebrow px-1">Cards & accounts</h2>
        {accounts.length ? (
          <ul className="card divide-y divide-line p-0">
            {accounts.map((a) => {
              const k = accountKind(a.kind);
              return (
                <li key={a.id}>
                  <details className="group">
                    <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 active:bg-surface-2 [&::-webkit-details-marker]:hidden">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-[18px]" aria-hidden>
                        {k.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{a.name}</span>
                        <span className="block truncate text-[13px] text-muted">{k.label}</span>
                      </span>
                      <span className="text-[13px] font-medium text-ink-2 group-open:hidden">Edit</span>
                      <span className="hidden text-[13px] font-medium text-ink-2 group-open:inline">Close</span>
                    </summary>
                    <div className="space-y-3 px-4 pt-1 pb-4">
                      <AccountForm key={`${a.name}-${a.kind}`} account={a} />
                      <form action={deleteAccount}>
                        <input type="hidden" name="id" value={a.id} />
                        <ConfirmButton className="btn h-10 w-full text-[14px] text-bad" confirmLabel="Tap again to remove">
                          Remove this card
                        </ConfirmButton>
                      </form>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="card text-[14px] text-ink-2">Name the cards and accounts you pay with, then pick one when you add an expense.</p>
        )}
        <div className="card space-y-3">
          <h3 className="font-semibold">Add a card or account</h3>
          <AccountForm />
          <p className="text-[12px] text-muted">Only the nickname is saved. Never enter a full card or account number; the last 4 digits are enough to tell them apart.</p>
        </div>
      </section>
    </div>
  );
}
