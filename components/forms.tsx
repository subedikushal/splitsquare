'use client';

import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { addMember, createGroup, deleteGroup, joinGroup, leaveGroup, remind, resendInvite, saveRates, updateGroup, updateMember, updateSharing } from '@/lib/actions/groups';
import { removePushSubscription, savePushSubscription, sendTestEmail, setCurrency } from '@/lib/actions/personal';
import { isEmail, normalizeEmail, parseEmails } from '@/lib/email-content';
import type { FormState } from '@/lib/form-state';
import { CURRENCIES } from '@/lib/format';
import { GROUP_COLORS, PERMISSIONS } from '@/lib/group-config';

export function ErrorNote({ state }: { state: FormState }) {
  if (state?.error) {
    return (
      <p role="alert" className="rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">
        {state.error}
      </p>
    );
  }
  return state?.ok ? (
    <p role="status" className="px-1 text-[13px] text-good">
      {state.ok}
    </p>
  ) : null;
}

export function CurrencySelect({ name = 'currency', value, onValue }: { name?: string; value: string; onValue: (v: string) => void }) {
  return (
    <select name={name} value={value} className="input appearance-none" onChange={(e) => onValue(e.target.value)}>
      {CURRENCIES.map((c) => (
        <option key={c}>{c}</option>
      ))}
    </select>
  );
}

export function ColorPicker({ value, onValue }: { value: string; onValue: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Colour">
      <input type="hidden" name="color" value={value} />
      {GROUP_COLORS.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={value === c.id}
          aria-label={c.label}
          onClick={() => onValue(c.id)}
          className={`size-9 rounded-full ring-offset-2 ring-offset-[var(--surface)] transition ${value === c.id ? 'ring-2 ring-ink' : ''}`}
          style={{ background: c.hex }}
        />
      ))}
    </div>
  );
}

/**
 * An invite box: type or paste emails and each one becomes a chip you can remove. Space, comma, Enter
 * or leaving the box turns what you typed into a chip; pasting a whole list works too.
 */
export function EmailInvites({ name, max = 49 }: { name: string; max?: number }) {
  const [emails, setEmails] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const commit = (text: string): string => {
    const { emails: found, invalid } = parseEmails(text);
    if (found.length) setEmails((now) => [...now, ...found.filter((e) => !now.includes(e))].slice(0, max));
    setProblem(invalid.length ? `“${invalid[0]}” isn’t an email address.` : null);
    return invalid.join(' ');
  };
  const remove = (email: string) => {
    setEmails((now) => now.filter((e) => e !== email));
    input.current?.focus();
  };
  const pending = normalizeEmail(draft);

  return (
    <div>
      <input type="hidden" name={name} value={[...emails, draft].join('\n')} />
      <div className="input flex h-auto min-h-12 cursor-text flex-wrap items-center gap-1.5 py-2" onClick={() => input.current?.focus()} aria-invalid={problem ? true : undefined}>
        {emails.map((e) => (
          <span key={e} className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-2 py-1 pr-1 pl-3 text-[14px]">
            <span className="truncate">{e}</span>
            <button
              type="button"
              onClick={(ev) => {
                ev.stopPropagation();
                remove(e);
              }}
              className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-line hover:text-ink"
              aria-label={`Remove ${e}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          ref={input}
          type="email"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label="Invite by email"
          placeholder={emails.length ? 'Add another email' : 'friend@example.com'}
          className="min-w-[12rem] flex-1 bg-transparent py-1 outline-none"
          value={draft}
          onChange={(e) => {
            const v = e.target.value;
            if (/[\s,;]/.test(v)) setDraft(commit(v));
            else {
              setDraft(v);
              if (problem) setProblem(null);
            }
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text');
            if (/[\s,;]/.test(text.trim())) {
              e.preventDefault();
              setDraft(commit(draft + ' ' + text));
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && draft.trim()) {
              e.preventDefault();
              setDraft(commit(draft));
            } else if (e.key === 'Backspace' && !draft && emails.length) {
              setEmails((now) => now.slice(0, -1));
            }
          }}
          onBlur={() => {
            if (draft.trim()) setDraft(commit(draft));
          }}
        />
      </div>
      <p className={`mt-1 text-[12px] ${problem ? 'text-bad' : 'text-muted'}`} role={problem ? 'alert' : undefined}>
        {problem ??
          (emails.length || isEmail(pending)
            ? `${emails.length + (isEmail(pending) && !emails.includes(pending) ? 1 : 0)} invited. Each gets an invite to accept; they join the group only when they do.`
            : 'Separate emails with a space, comma or Enter. You can also add people later.')}
      </p>
    </div>
  );
}

export function NewGroupForm({ currency }: { currency: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createGroup, undefined);
  const [name, setName] = useState('');
  const [cur, setCur] = useState(currency);
  const [color, setColor] = useState('blue');
  return (
    <form action={action} className="space-y-4">
      <label className="block">
        <span className="label">Group name</span>
        <input name="name" className="input" placeholder="Lisbon trip, Flat 4B…" required maxLength={60} autoFocus value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        <div>
          <span className="label">Colour</span>
          <ColorPicker value={color} onValue={setColor} />
        </div>
        <label>
          <span className="label">Currency</span>
          <CurrencySelect value={cur} onValue={setCur} />
        </label>
      </div>
      <div>
        <span className="label">Invite people by email</span>
        <EmailInvites name="emails" />
      </div>
      <ErrorNote state={state} />
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? 'Creating…' : 'Create group'}
      </button>
    </form>
  );
}

export function GroupSettingsForm({ groupId, name, color, currency }: { groupId: string; name: string; color: string; currency: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateGroup, undefined);
  const [n, setN] = useState(name);
  const [c, setC] = useState(color);
  const [cur, setCur] = useState(currency);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="groupId" value={groupId} />
      <label className="block">
        <span className="label">Name</span>
        <input name="name" className="input" required maxLength={60} value={n} onChange={(e) => setN(e.target.value)} />
      </label>
      <div>
        <span className="label">Colour</span>
        <ColorPicker value={c} onValue={setC} />
      </div>
      <label className="block">
        <span className="label">Group currency</span>
        <CurrencySelect value={cur} onValue={setCur} />
        {cur !== currency ? <span className="mt-1 block text-[12px] text-muted">Balances will be shown in {cur}, converted at today’s rate.</span> : null}
      </label>
      <ErrorNote state={state} />
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}

export function SharingForm({ groupId, inviteActive, defaultPermission }: { groupId: string; inviteActive: boolean; defaultPermission: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateSharing, undefined);
  const [on, setOn] = useState(inviteActive);
  const [perm, setPerm] = useState(String(defaultPermission));
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="groupId" value={groupId} />
      <label className="flex items-center justify-between gap-4">
        <span className="font-medium">Invite link works</span>
        <input type="checkbox" name="inviteActive" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-5 accent-[var(--ink)]" />
      </label>
      <label className="block">
        <span className="label">People who join can</span>
        <select name="defaultPermission" className="input appearance-none" value={perm} onChange={(e) => setPerm(e.target.value)}>
          <option value="20">Add and edit</option>
          <option value="10">Only view</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-[14px] text-ink-2">
        <input type="checkbox" name="newLink" value="1" className="size-4 accent-[var(--ink)]" /> Make a new link (the old one stops working)
      </label>
      <ErrorNote state={state} />
      <button className="btn-ghost w-full" disabled={pending}>
        {pending ? 'Saving…' : 'Save sharing'}
      </button>
    </form>
  );
}

export function RatesForm({ groupId, groupCurrency, rows }: { groupId: string; groupCurrency: string; rows: readonly { currency: string; rate: string; count: number }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveRates, undefined);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(rows.map((r) => [r.currency, r.rate])));
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="groupId" value={groupId} />
      {rows.map((r) => (
        <label key={r.currency} className="flex items-center gap-3 text-[14px]">
          <span className="w-24 shrink-0">1 {r.currency} =</span>
          <input
            name={`rate_${r.currency}`}
            className="input h-10"
            inputMode="decimal"
            value={values[r.currency] ?? ''}
            onChange={(e) => setValues((v) => ({ ...v, [r.currency]: e.target.value }))}
          />
          <span className="shrink-0 text-ink-2">{groupCurrency}</span>
          <span className="w-16 shrink-0 text-right text-[12px] text-muted">
            {r.count} {r.count === 1 ? 'entry' : 'entries'}
          </span>
        </label>
      ))}
      <ErrorNote state={state} />
      <button className="btn-ghost w-full" disabled={pending}>
        {pending ? 'Saving…' : 'Apply to all entries'}
      </button>
    </form>
  );
}

export function AddMemberForm({ groupId }: { groupId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(addMember, undefined);
  const [email, setEmail] = useState('');
  const [prev, setPrev] = useState(state);
  if (state !== prev) {
    setPrev(state);
    if (state && !state.error) setEmail('');
  }
  return (
    <form action={action} className="card space-y-3">
      <input type="hidden" name="groupId" value={groupId} />
      <label className="block">
        <span className="block font-semibold">Invite by email</span>
        <span className="mt-2 flex gap-2">
          <input
            name="email"
            type="email"
            inputMode="email"
            className="input min-w-0 flex-1"
            placeholder="friend@example.com"
            required
            maxLength={254}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button className="btn-primary shrink-0 px-5" disabled={pending}>
            {pending ? 'Inviting…' : 'Invite'}
          </button>
        </span>
        <span className="mt-1 block text-[12px] text-muted">They get an invite to accept. They’re added to the group, and its balances, only when they accept.</span>
      </label>
      <ErrorNote state={state} />
    </form>
  );
}

export interface MemberFormValues {
  readonly id: string;
  readonly name: string;
  readonly weight: string;
  readonly active: boolean;
  readonly permission: number;
  readonly joined: boolean;
  readonly isMe: boolean;
  readonly email: string | null;
}

export function MemberForm({ groupId, member, canSetPermission, canEdit }: { groupId: string; member: MemberFormValues; canSetPermission: boolean; canEdit: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateMember, undefined);
  const [name, setName] = useState(member.name);
  const [weight, setWeight] = useState(member.weight);
  const [active, setActive] = useState(member.active);
  const [perm, setPerm] = useState(String(member.permission));
  const [email, setEmail] = useState(member.email ?? '');
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="memberId" value={member.id} />
      {member.joined ? (
        <p className="text-[13px] text-muted">
          {member.isMe ? (
            <>
              Your name and picture come from your{' '}
              <a href="/profile" className="font-medium text-ink underline underline-offset-2">
                profile
              </a>
              .
            </>
          ) : (
            'They set their own name and picture in their profile.'
          )}
          {member.email ? ` Email: ${member.email}` : ''}
        </p>
      ) : (
        <label className="block">
          <span className="label">Shown as</span>
          <input name="name" className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} />
          <span className="mt-1 block text-[12px] text-muted">Until they join. Then their own name shows.</span>
        </label>
      )}
      {member.joined ? null : (
        <label className="block">
          <span className="label">Email</span>
          <input
            name="email"
            type="email"
            className="input"
            required
            maxLength={254}
            autoComplete="off"
            autoCapitalize="off"
            placeholder="sam@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={!canEdit}
          />
          <span className="mt-1 block text-[12px] text-muted">
            {member.email ? 'Updates and the invite go here. When they sign in with this email, they’re matched to this name.' : 'Add it so they get updates and can join.'}
          </span>
        </label>
      )}
      <label className="block">
        <span className="label">Default share</span>
        <input name="weight" className="input" inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} disabled={!canEdit} />
        <span className="mt-1 block text-[12px] text-muted">Used when splitting by shares. Put 2 for a couple who share one account.</span>
      </label>
      {canSetPermission && member.joined ? (
        <label className="block">
          <span className="label">Permission</span>
          <select name="permission" className="input appearance-none" value={perm} onChange={(e) => setPerm(e.target.value)}>
            {PERMISSIONS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <label className="flex items-center justify-between gap-4">
        <span>
          <span className="block font-medium">Active</span>
          <span className="text-[13px] text-muted">Inactive people are left out of new splits.</span>
        </span>
        <input type="checkbox" name="active" checked={active} onChange={(e) => setActive(e.target.checked)} className="size-5 accent-[var(--ink)]" disabled={!canEdit} />
      </label>
      <ErrorNote state={state} />
      {canEdit ? (
        <button className="btn-primary w-full" disabled={pending}>
          {pending ? 'Saving…' : 'Save'}
        </button>
      ) : null}
    </form>
  );
}

export function JoinForm({ code, open, myName }: { code: string; open: readonly { id: string; name: string }[]; myName: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(joinGroup, undefined);
  const [claim, setClaim] = useState(open[0]?.id ?? 'new');
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="code" value={code} />
      {open.length ? (
        <fieldset className="card space-y-1 p-2">
          <legend className="label px-2 pt-2">Were you added by name? Pick it to keep its history.</legend>
          {[...open, { id: 'new', name: `No, join as ${myName}` }].map((m) => (
            <label key={m.id} className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-3 has-checked:bg-surface-2">
              <input type="radio" name="claim" value={m.id} checked={claim === m.id} onChange={() => setClaim(m.id)} className="size-4 accent-[var(--ink)]" />
              <span className={m.id === 'new' ? 'text-ink-2' : 'font-medium'}>{m.name}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <input type="hidden" name="claim" value="new" />
      )}
      <ErrorNote state={state} />
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? 'Joining…' : 'Join group'}
      </button>
    </form>
  );
}

export function CurrencyForm({ currency }: { currency: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setCurrency, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const [value, setValue] = useState(currency);
  useEffect(() => {
    if (value !== currency) ref.current?.requestSubmit();
  }, [value, currency]);
  return (
    <form ref={ref} action={action} className="space-y-2">
      <CurrencySelect value={value} onValue={setValue} />
      <p className="text-[13px] text-muted" aria-live="polite">
        {pending ? 'Saving…' : 'New entries use this currency. Insights show entries in this currency.'}
      </p>
      <ErrorNote state={state} />
    </form>
  );
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type PushStatus = 'loading' | 'unsupported' | 'denied' | 'on' | 'off';

/** This device's push subscription: whether it can, does, and a way to switch it. */
function usePush(publicKey: string) {
  const [status, setStatus] = useState<PushStatus>('loading');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !publicKey) return setStatus('unsupported');
      if (Notification.permission === 'denied') return setStatus('denied');
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setStatus(sub ? 'on' : 'off');
    })().catch(() => setStatus('unsupported'));
  }, [publicKey]);

  const toggle = async () => {
    setBusy(true);
    try {
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'));
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (existing) {
        await removePushSubscription(existing.endpoint);
        await existing.unsubscribe();
        setStatus('off');
      } else {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return setStatus(perm === 'denied' ? 'denied' : 'off');
        const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) });
        setStatus((await savePushSubscription(JSON.stringify(sub))) ? 'on' : 'off');
      }
    } finally {
      setBusy(false);
    }
  };
  return { status, busy, toggle };
}

/** Turns push notifications on or off for this device. */
export function NotificationsToggle({ publicKey }: { publicKey: string }) {
  const { status, busy, toggle } = usePush(publicKey);
  const hint =
    status === 'unsupported'
      ? 'This browser can’t show notifications. On iPhone, add the app to your Home Screen first.'
      : status === 'denied'
        ? 'Notifications are blocked for this site in your browser settings.'
        : 'Pop-ups when something changes in your groups, people join, or someone reminds you to pay.';
  return (
    <div className="flex items-start justify-between gap-4">
      <span>
        <span className="block font-medium">Notifications on this device</span>
        <span className="text-[13px] text-muted">{hint}</span>
      </span>
      {status === 'unsupported' || status === 'denied' ? null : (
        <button type="button" className="btn-ghost h-9 shrink-0 px-4 text-[14px]" disabled={busy || status === 'loading'} onClick={toggle}>
          {status === 'on' ? 'Turn off' : 'Turn on'}
        </button>
      )}
    </div>
  );
}

const PROMPT_KEY = 'notify-prompt-dismissed';
const subscribeDismissed = (cb: () => void) => {
  window.addEventListener('storage', cb);
  return () => window.removeEventListener('storage', cb);
};

/** Asks once, on Home, to turn on notifications when this device could show them but doesn’t. */
export function NotificationsPrompt({ publicKey }: { publicKey: string }) {
  const { status, busy, toggle } = usePush(publicKey);
  const dismissed = useSyncExternalStore(
    subscribeDismissed,
    () => localStorage.getItem(PROMPT_KEY) === '1',
    () => true,
  );
  const [hidden, setHidden] = useState(false);
  if (status !== 'off' || dismissed || hidden) return null;
  return (
    <section className="card flex items-start gap-3">
      <span aria-hidden className="text-[20px]">
        🔔
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">Know when something changes</span>
        <span className="block text-[13px] text-muted">Get a pop-up when someone adds, edits or deletes an expense in your groups.</span>
        <span className="mt-3 flex gap-2">
          <button type="button" className="btn-primary h-9 px-4 text-[14px]" disabled={busy} onClick={toggle}>
            Turn on
          </button>
          <button
            type="button"
            className="btn-ghost h-9 px-4 text-[14px]"
            onClick={() => {
              localStorage.setItem(PROMPT_KEY, '1');
              setHidden(true);
            }}
          >
            Not now
          </button>
        </span>
      </span>
    </section>
  );
}

/** Reminds someone who owes you: a notification if they joined, or a message you can send yourself. */
/** Reminds someone who owes you: by notification and email when the app can reach them, or a message you send yourself. */
export function RemindButton({ groupId, from, canSend, message }: { groupId: string; from: string; canSend: boolean; message: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(remind, undefined);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ text: message });
      else await navigator.clipboard.writeText(message);
    } catch {
      /* dismissed */
    }
  };
  return (
    <div className="flex flex-col items-end gap-1">
      {canSend ? (
        <form action={action}>
          <input type="hidden" name="groupId" value={groupId} />
          <input type="hidden" name="from" value={from} />
          <button className="btn-ghost h-9 px-4 text-[13px]" disabled={pending}>
            {pending ? 'Sending…' : 'Remind'}
          </button>
        </form>
      ) : (
        <button type="button" className="btn-ghost h-9 px-4 text-[13px]" onClick={share}>
          Remind
        </button>
      )}
      {state?.error || state?.ok ? <span className={`max-w-48 text-right text-[12px] ${state.error ? 'text-bad' : 'text-good'}`}>{state.error ?? state.ok}</span> : null}
    </div>
  );
}

export function CopyButton({ text, label, done = 'Copied' }: { text: string; label: string; done?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn-ghost h-9 px-4 text-[13px]"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          /* ignore */
        }
      }}
    >
      {copied ? done : label}
    </button>
  );
}

export function CopyLink({ path }: { path: string }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const url = new URL(path, window.location.origin).toString();
    try {
      if (navigator.share) await navigator.share({ title: 'Join my group on SplitSquare', url });
      else {
        await navigator.clipboard.writeText(url);
        setDone(true);
        setTimeout(() => setDone(false), 2000);
      }
    } catch {
      /* dismissed */
    }
  };
  return (
    <button type="button" onClick={share} className="btn-primary w-full">
      {done ? 'Link copied' : 'Share invite link'}
    </button>
  );
}

export function AutoSubmitToggle({
  name,
  defaultChecked,
  label,
  hint,
  disabled = false,
}: {
  name: string;
  defaultChecked: boolean;
  label: string;
  hint: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="text-[13px] text-muted">{hint}</span>
      </span>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} disabled={disabled} onChange={(e) => e.currentTarget.form?.requestSubmit()} className="peer sr-only" />
      <span
        className="relative mt-1 h-7 w-12 shrink-0 rounded-full bg-surface-2 ring-1 ring-[var(--ring)] transition peer-checked:bg-ink peer-disabled:opacity-50 after:absolute after:top-1 after:left-1 after:size-5 after:rounded-full after:bg-surface after:shadow after:transition peer-checked:after:translate-x-5"
        aria-hidden
      />
    </label>
  );
}

/** Sends a test email to the signed-in user and shows whether it went. */
export function TestEmailButton() {
  const [state, action, pending] = useActionState<FormState, FormData>(sendTestEmail, undefined);
  return (
    <form action={action} className="space-y-2">
      <button className="btn-ghost h-9 px-4 text-[14px]" disabled={pending}>
        {pending ? 'Sending…' : 'Send me a test email'}
      </button>
      <ErrorNote state={state} />
    </form>
  );
}

/** A submit button that asks for a second tap instead of a browser dialog. */
export function ConfirmButton({ children, confirmLabel, className }: { children: React.ReactNode; confirmLabel: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 5000);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      className={`${className ?? ''} ${armed ? '!bg-bad !text-bg' : ''}`}
      onClick={(e) => {
        if (!armed) {
          e.preventDefault();
          setArmed(true);
        }
      }}
    >
      {armed ? confirmLabel : children}
    </button>
  );
}

/** Leave and delete buttons at the bottom of a group's settings. */
export function GroupDangerZone({ groupId, canDelete }: { groupId: string; canDelete: boolean }) {
  const [leaveState, leave, leaving] = useActionState<FormState, FormData>(leaveGroup, undefined);
  const [deleteState, remove, removing] = useActionState<FormState, FormData>(deleteGroup, undefined);
  return (
    <div className="space-y-2">
      <div className="card space-y-1 p-2">
        <form action={leave}>
          <input type="hidden" name="groupId" value={groupId} />
          <ConfirmButton className="btn w-full justify-start px-3 text-ink" confirmLabel="Tap again to leave">
            {leaving ? 'Leaving…' : 'Leave group'}
          </ConfirmButton>
        </form>
        {canDelete ? (
          <form action={remove}>
            <input type="hidden" name="groupId" value={groupId} />
            <ConfirmButton className="btn w-full justify-start px-3 text-bad" confirmLabel="Tap again: deletes it for everyone">
              {removing ? 'Deleting…' : 'Delete group'}
            </ConfirmButton>
          </form>
        ) : null}
      </div>
      <ErrorNote state={leaveState} />
      <ErrorNote state={deleteState} />
      <p className="px-1 text-[12px] text-muted">Leaving keeps your name on past expenses so balances stay right. Deleting removes the group and all its expenses for everyone.</p>
    </div>
  );
}

/** Sends a pending invitation again. */
export function ResendInviteButton({ groupId, inviteId }: { groupId: string; inviteId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resendInvite, undefined);
  return (
    <form action={action}>
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="inviteId" value={inviteId} />
      <button className="btn-ghost h-9 px-3 text-[13px]" disabled={pending || Boolean(state?.ok)}>
        {pending ? 'Sending…' : state?.ok ? 'Sent' : 'Resend'}
      </button>
      {state?.error ? (
        <span className="block text-[12px] text-bad" role="alert">
          {state.error}
        </span>
      ) : null}
    </form>
  );
}
