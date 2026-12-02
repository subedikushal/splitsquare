'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { accountKind, type Account } from '@/lib/accounts';
import { saveEntry } from '@/lib/actions/personal';
import type { FormState } from '@/lib/form-state';
import { categoriesFor, type EntryKind } from '@/lib/categories';
import { CategorySelect } from './category-select';
import { centsToInput } from '@/lib/format';
import { describeRule, ruleFromKey, type RepeatKey } from '@/lib/recurrence';

export interface EntryFormValues {
  readonly id: string;
  readonly kind: EntryKind;
  readonly amount: number | null;
  readonly category: string;
  readonly note: string;
  readonly date: string;
  readonly accountId: string | null;
}

export function EntryForm({
  initial,
  currencySymbol,
  accounts,
  recentAccountIds = [],
}: {
  initial: EntryFormValues;
  currencySymbol: string;
  accounts: readonly Account[];
  /** Cards used most recently, newest first: these get a button, the rest go in a dropdown. */
  recentAccountIds?: readonly string[];
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveEntry, undefined);
  const [kind, setKind] = useState<EntryKind>(initial.kind);
  const categories = categoriesFor(kind);
  const [category, setCategory] = useState(initial.category);
  const [amount, setAmount] = useState(initial.amount === null ? '' : centsToInput(initial.amount));
  const [note, setNote] = useState(initial.note);
  const [day, setDay] = useState(initial.date);
  const [repeat, setRepeat] = useState<RepeatKey>('none');
  const [accountId, setAccountId] = useState(initial.accountId ?? '');
  const rule = ruleFromKey(repeat);
  // Up to three buttons: recently used cards first, topped up with the others; the rest in a dropdown.
  const quick = [...recentAccountIds.map((id) => accounts.find((a) => a.id === id)).filter((a): a is Account => a !== undefined), ...accounts]
    .filter((a, i, all) => all.findIndex((b) => b.id === a.id) === i)
    .slice(0, 3);
  const rest = accounts.filter((a) => !quick.some((q) => q.id === a.id));
  const inRest = rest.some((a) => a.id === accountId);
  const selected = categories.some((c) => c.id === category) ? category : (categories[0]?.id ?? 'other');

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="id" value={initial.id} />
      <input type="hidden" name="category" value={selected} />
      <input type="hidden" name="accountId" value={accountId} />

      <div className="seg" role="radiogroup" aria-label="Type">
        {(['expense', 'income'] as const).map((k) => (
          <label key={k}>
            <input className="sr-only" type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            <span className="seg-item gap-1.5" data-tone={k}>
              <span aria-hidden>{k === 'expense' ? '−' : '+'}</span>
              {k === 'expense' ? 'Expense' : 'Income'}
            </span>
          </label>
        ))}
      </div>

      <label className="block text-center">
        <span className="sr-only">Amount</span>
        <span className="flex items-baseline justify-center gap-1">
          <span className="text-[28px] font-medium text-muted">{currencySymbol}</span>
          <input
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            autoFocus={initial.amount === null}
            required
            placeholder="0.00"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-[9ch] bg-transparent text-center text-[48px] font-semibold tracking-tight outline-none placeholder:text-muted/40"
          />
        </span>
      </label>

      <CategorySelect categories={categories} value={selected} onValue={setCategory} />

      <div role="group" aria-labelledby="paid-with">
        <div className="mb-1.5 flex items-baseline justify-between">
          <span id="paid-with" className="label mb-0">
            {kind === 'expense' ? 'Paid with' : 'Paid into'}
          </span>
          <Link href="/profile#cards" className="text-[12px] font-medium text-ink-2 underline underline-offset-2">
            {accounts.length ? 'Manage cards' : 'Add your cards'}
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {[{ id: '', name: 'Not set', kind: null }, ...quick].map((a) => {
            const on = a.id === accountId;
            return (
              <button
                key={a.id || 'none'}
                type="button"
                onClick={() => setAccountId(a.id)}
                aria-pressed={on}
                className={`inline-flex h-9 max-w-full items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium ${on ? 'bg-ink text-bg' : 'bg-surface-2 text-ink-2'}`}
              >
                {a.kind ? <span aria-hidden>{accountKind(a.kind).icon}</span> : null}
                <span className="truncate">{a.name}</span>
              </button>
            );
          })}
          {rest.length ? (
            <span className="relative inline-flex">
              <select
                aria-label="Other cards"
                value={inRest ? accountId : ''}
                onChange={(e) => setAccountId(e.target.value)}
                className={`h-9 max-w-[12rem] appearance-none truncate rounded-full pr-8 pl-3.5 text-[13px] font-medium outline-offset-2 ${inRest ? 'bg-ink text-bg' : 'bg-surface-2 text-ink-2'}`}
              >
                <option value="" disabled>
                  {`${rest.length} more…`}
                </option>
                {rest.map((a) => (
                  <option key={a.id} value={a.id}>
                    {accountKind(a.kind).icon} {a.name}
                  </option>
                ))}
              </select>
              <svg
                viewBox="0 0 16 16"
                className={`pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 ${inRest ? 'text-bg' : 'text-muted'}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path d="m4 6 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3">
        <label>
          <span className="label">Note</span>
          <input name="note" className="input" placeholder="Optional" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <label>
          <span className="label">Date</span>
          <input name="date" type="date" required className="input w-[10.5rem]" value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
      </div>

      {initial.id ? null : (
        <label className="block">
          <span className="label">Repeat</span>
          <select name="repeat" className="input appearance-none" value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatKey)}>
            <option value="none">Does not repeat</option>
            <option value="month-day">Every month, same day</option>
            <option value="month-weekday">Every month, same weekday</option>
            <option value="month-last">Every month, last day</option>
            <option value="year">Every year</option>
          </select>
          {rule ? <span className="mt-1 block text-[12px] text-muted">{describeRule(rule, day)}. Added for you on each date; stop it in Settings.</span> : null}
        </label>
      )}

      {state?.error ? (
        <p role="alert" className="rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">
          {state.error}
        </p>
      ) : null}

      <button className="btn-primary w-full" disabled={pending}>
        {pending ? 'Saving…' : initial.id ? 'Save changes' : `Add ${kind}`}
      </button>
    </form>
  );
}
