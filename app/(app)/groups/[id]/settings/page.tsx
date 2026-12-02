import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { AutoSubmitToggle, ConfirmButton, CopyButton, CopyLink, GroupDangerZone, GroupSettingsForm, RatesForm, SharingForm } from '@/components/forms';
import { GroupTabs } from '@/components/group-ui';
import { PageHeader } from '@/components/page-header';
import { setArchived, setMinimize, stopRecurrence } from '@/lib/actions/groups';
import { requireUser, userToday } from '@/lib/auth';
import { groupForUser } from '@/lib/data/groups';
import { dayLabel, money } from '@/lib/format';
import { describeRule } from '@/lib/recurrence';

export const metadata: Metadata = { title: 'Group settings' };

export default async function GroupSettings({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user, today, h] = await Promise.all([params, requireUser(), userToday(), headers()]);
  const g = await groupForUser(id, user.id, today);
  if (!g) notFound();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? 'localhost:3000';
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https');
  const joinUrl = `${proto}://${host}/join/${g.inviteCode}`;
  const qr = g.inviteActive ? await QRCode.toString(joinUrl, { type: 'svg', margin: 1, color: { dark: '#1a1a19', light: '#ffffff' } }) : '';

  const foreign = new Map<string, { rate: string; count: number }>();
  for (const v of g.transactions) {
    if (v.tx.currency === g.currency) continue;
    const row = foreign.get(v.tx.currency);
    foreign.set(v.tx.currency, { rate: row?.rate ?? v.tx.rate, count: (row?.count ?? 0) + 1 });
  }
  const rateRows = [...foreign].map(([currency, r]) => ({ currency, ...r }));
  const balanceKey = `${g.balances.get(g.me.id) ?? 0}:${g.transactions.length}`;

  return (
    <div>
      <PageHeader title={g.name} back="/groups" />
      <GroupTabs id={g.id} active="settings" />
      <div className="space-y-6">
        {g.canEdit ? (
          <section className="card">
            <GroupSettingsForm key={`${g.name}:${g.color}:${g.currency}`} groupId={g.id} name={g.name} color={g.color} currency={g.currency} />
          </section>
        ) : null}

        <section>
          <h2 className="eyebrow mb-2 px-1">Settling up</h2>
          <form action={setMinimize} className="card">
            <input type="hidden" name="groupId" value={g.id} />
            <AutoSubmitToggle name="minimize" defaultChecked={g.minimize} disabled={!g.canEdit} label="Fewest payments" hint="Combine debts so the group settles in as few payments as possible." />
          </form>
        </section>

        <section>
          <h2 className="eyebrow mb-2 px-1">Invite</h2>
          <div className="card space-y-4">
            {g.inviteActive ? (
              <>
                <div className="mx-auto w-48 overflow-hidden rounded-xl bg-white p-2" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label="QR code with the invite link" />
                <p className="text-center text-[13px] text-muted">Friends scan this with their phone camera to join.</p>
                <CopyLink path={`/join/${g.inviteCode}`} />
                <div className="flex justify-center">
                  <CopyButton text={joinUrl} label="Copy link" />
                </div>
              </>
            ) : (
              <p className="text-[14px] text-ink-2">The invite link is off, so nobody new can join.</p>
            )}
            {g.isOwner ? <SharingForm key={`${g.inviteActive}:${g.defaultPermission}:${g.inviteCode}`} groupId={g.id} inviteActive={g.inviteActive} defaultPermission={g.defaultPermission} /> : null}
          </div>
        </section>

        {rateRows.length && g.canEdit ? (
          <section>
            <h2 className="eyebrow mb-2 px-1">Exchange rates</h2>
            <div className="card">
              <RatesForm groupId={g.id} groupCurrency={g.currency} rows={rateRows} />
            </div>
          </section>
        ) : null}

        {g.recurrences.length ? (
          <section>
            <h2 className="eyebrow mb-2 px-1">Repeating</h2>
            <ul className="card divide-y divide-line p-0">
              {g.recurrences.map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {r.purpose || 'Transfer'} · {money(r.total, r.currency)}
                    </span>
                    <span className="block truncate text-[12px] text-muted">
                      {describeRule(r.rule, r.startDate)} · next {dayLabel(r.nextDate)}
                    </span>
                  </span>
                  {g.canEdit ? (
                    <form action={stopRecurrence}>
                      <input type="hidden" name="groupId" value={g.id} />
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmButton className="btn-ghost h-9 px-4 text-[13px]" confirmLabel="Stop it">
                        Stop
                      </ConfirmButton>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section>
          <h2 className="eyebrow mb-2 px-1">Group</h2>
          {g.canEdit ? (
            <form action={setArchived} className="card mb-2 flex items-center justify-between gap-3">
              <input type="hidden" name="groupId" value={g.id} />
              <input type="hidden" name="archive" value={g.archived ? '0' : '1'} />
              <span>
                <span className="block font-medium">{g.archived ? 'Archived' : 'Archive group'}</span>
                <span className="text-[13px] text-muted">{g.archived ? 'Restore it to show it with your other groups.' : 'Hide a finished trip. Nothing is deleted.'}</span>
              </span>
              <button className="btn-ghost h-9 shrink-0 px-4 text-[13px]">{g.archived ? 'Restore' : 'Archive'}</button>
            </form>
          ) : null}
          <GroupDangerZone key={balanceKey} groupId={g.id} canDelete={g.canDelete} />
        </section>
      </div>
    </div>
  );
}
