'use client';

import { useActionState } from 'react';
import { ErrorNote } from '@/components/forms';
import { ACCOUNT_KINDS, ACCOUNT_NAME_MAX, type Account } from '@/lib/accounts';
import { saveAccount } from '@/lib/actions/accounts';

type Saved = { readonly error?: string; readonly ok?: string; readonly name?: string; readonly kind?: string } | undefined;

/** Adds a card or account, or renames one. Only a nickname is kept. */
export function AccountForm({ account }: { account?: Account }) {
  const [state, action, pending] = useActionState(async (_: Saved, form: FormData): Promise<Saved> => {
    const result = await saveAccount(undefined, form);
    return { ...result, name: String(form.get('name') ?? ''), kind: String(form.get('kind') ?? '') };
  }, undefined);
  // The form clears itself after saving; keep what was typed when there was a problem.
  const name = state?.error ? state.name : (account?.name ?? '');
  const kind = state?.error ? state.kind : (account?.kind ?? 'credit');

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={account?.id ?? ''} />
      <label className="block">
        <span className="label">Nickname</span>
        <input name="name" className="input" required maxLength={ACCOUNT_NAME_MAX} autoComplete="off" placeholder="Amex Gold, Visa •4821, Savings…" defaultValue={name} />
      </label>
      <fieldset>
        <legend className="label">Kind</legend>
        <div className="flex flex-wrap gap-2">
          {ACCOUNT_KINDS.map((k) => (
            <label key={k.id}>
              <input className="peer sr-only" type="radio" name="kind" value={k.id} defaultChecked={k.id === kind} />
              <span className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-surface-2 px-3.5 text-[13px] font-medium text-ink-2 peer-checked:bg-ink peer-checked:text-bg peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
                <span aria-hidden>{k.icon}</span>
                {k.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorNote state={state} />
      <button className={account ? 'btn-ghost w-full' : 'btn-primary w-full'} disabled={pending}>
        {pending ? 'Saving…' : account ? 'Save changes' : 'Add'}
      </button>
    </form>
  );
}
