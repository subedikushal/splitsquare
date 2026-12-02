'use client';

import { useActionState, useMemo, useState } from 'react';
import { saveTransaction } from '@/lib/actions/groups';
import type { FormState } from '@/lib/form-state';
import { CURRENCIES, centsToInput, money } from '@/lib/format';
import { GROUP_CATEGORIES, TX_TYPES, type TxType } from '@/lib/group-config';
import { describeRule, ruleFromKey, type RepeatKey } from '@/lib/recurrence';
import { allocate, cents, parseAmount, parseWeight } from '@/lib/splitter';
import { CategorySelect } from './category-select';
import { ErrorNote } from './forms';
import { ReceiptViewer } from './receipt-viewer';

export interface TxMember {
  readonly id: string;
  readonly name: string;
  readonly weight: string;
  readonly active: boolean;
}

type SplitMode = 'even' | 'shares' | 'amounts' | 'items';
interface Item {
  readonly key: number;
  readonly name: string;
  readonly amount: string;
  readonly forWhom: readonly string[];
}

export interface TxInitial {
  readonly id: string;
  readonly type: TxType;
  readonly purpose: string;
  readonly total: number;
  readonly currency: string;
  readonly rate: string;
  readonly date: string;
  readonly category: string | null;
  readonly payers: readonly { memberId: string; amount: number }[];
  readonly split:
    | { mode: 'even'; members: readonly string[] }
    | { mode: 'shares'; members: readonly { memberId: string; weight: string }[] }
    | { mode: 'amounts'; members: readonly { memberId: string; amount: number }[] }
    | { mode: 'items'; items: readonly { name: string; amount: number; forWhom: readonly string[] }[] };
  readonly receiptUrl: string | null;
}

function tryCents(s: string): number | null {
  try {
    return s.trim() ? parseAmount(s) : null;
  } catch {
    return null;
  }
}
function tryWeight(s: string): bigint {
  try {
    return parseWeight(s || '0');
  } catch {
    return 0n;
  }
}

/** Shrinks a photo to at most 1400 px and re-encodes it as JPEG, so uploads stay small. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  for (const q of [0.82, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size < 850_000) return blob;
  }
  throw new Error('That photo is too large.');
}

export function TxForm({
  groupId,
  groupCurrency,
  members,
  me,
  today,
  rates,
  initial,
  defaultType = 'expense',
}: {
  groupId: string;
  groupCurrency: string;
  members: readonly TxMember[];
  me: string;
  today: string;
  rates: Readonly<Record<string, string>>;
  initial?: TxInitial;
  defaultType?: TxType;
}) {
  const [state, dispatch, pending] = useActionState<FormState, FormData>(saveTransaction, undefined);
  const editing = Boolean(initial);
  const active = members.filter((m) => m.active || initial?.payers.some((p) => p.memberId === m.id));
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? '?';

  const [type, setType] = useState<TxType>(initial?.type ?? defaultType);
  const [purpose, setPurpose] = useState(initial?.purpose ?? '');
  const [total, setTotal] = useState(initial ? centsToInput(initial.total) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? groupCurrency);
  const [rate, setRate] = useState(initial?.rate ?? '1');
  const [date, setDate] = useState(initial?.date ?? today);
  const [category, setCategory] = useState<string | null>(initial?.category ?? null);
  const [repeat, setRepeat] = useState<RepeatKey>('none');

  const [multiPay, setMultiPay] = useState((initial?.payers.length ?? 1) > 1);
  const [payer, setPayer] = useState(initial?.payers[0]?.memberId ?? me);
  const [payAmounts, setPayAmounts] = useState<Record<string, string>>(() => Object.fromEntries((initial?.payers ?? []).map((p) => [p.memberId, centsToInput(p.amount)])));

  const init = initial?.split;
  const [mode, setMode] = useState<SplitMode>(init?.mode ?? 'even');
  const [even, setEven] = useState<ReadonlySet<string>>(() => new Set(init?.mode === 'even' ? init.members : active.filter((m) => m.active).map((m) => m.id)));
  const [weights, setWeights] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(active.map((m) => [m.id, m.weight])),
    ...(init?.mode === 'shares' ? Object.fromEntries(active.map((m) => [m.id, init.members.find((x) => x.memberId === m.id)?.weight ?? '0'])) : {}),
  }));
  const [exact, setExact] = useState<Record<string, string>>(() =>
    init?.mode === 'amounts' ? Object.fromEntries(init.members.map((m) => [m.memberId, centsToInput(m.amount)])) : {},
  );
  const [items, setItems] = useState<Item[]>(() =>
    init?.mode === 'items'
      ? init.items.map((it, key) => ({ key, name: it.name, amount: centsToInput(it.amount), forWhom: it.forWhom }))
      : [{ key: 0, name: '', amount: '', forWhom: active.filter((m) => m.active).map((m) => m.id) }],
  );
  const [transferTo, setTransferTo] = useState(
    initial?.type === 'transfer' && init?.mode === 'amounts' ? (init.members[0]?.memberId ?? '') : (active.find((m) => m.id !== me)?.id ?? ''),
  );

  const [receipt, setReceipt] = useState<Blob | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(initial?.receiptUrl ?? null);
  const [removeReceipt, setRemoveReceipt] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const itemsTotal = items.reduce((a, it) => a + (tryCents(it.amount) ?? 0), 0);
  const totalCents = mode === 'items' && type !== 'transfer' ? itemsTotal : tryCents(total);
  const foreign = currency !== groupCurrency;

  const preview = useMemo(() => {
    const out = new Map<string, number>();
    if (totalCents === null || type === 'transfer') return out;
    if (mode === 'even' || mode === 'shares') {
      const people = mode === 'even' ? active.filter((m) => even.has(m.id)) : active;
      const w = people.map((m) => (mode === 'even' ? 1n : tryWeight(weights[m.id] ?? '0')));
      if (w.some((x) => x > 0n)) allocate(cents(totalCents), w).forEach((v, i) => out.set(people[i]?.id ?? '', v));
    } else if (mode === 'amounts') {
      for (const m of active) out.set(m.id, tryCents(exact[m.id] ?? '') ?? 0);
    } else {
      for (const it of items) {
        const v = tryCents(it.amount);
        if (v === null || it.forWhom.length === 0) continue;
        allocate(
          cents(v),
          it.forWhom.map(() => 1n),
        ).forEach((s, i) => {
          const who = it.forWhom[i] ?? '';
          out.set(who, (out.get(who) ?? 0) + s);
        });
      }
    }
    return out;
  }, [totalCents, type, mode, active, even, weights, exact, items]);

  const assigned = [...preview.values()].reduce((a, b) => a + b, 0);
  const paidSum = active.reduce((a, m) => a + (tryCents(payAmounts[m.id] ?? '') ?? 0), 0);

  const pickCurrency = (c: string) => {
    setCurrency(c);
    setRate(rates[c] ?? '1');
  };

  const submit = (fd: FormData) => {
    const payers = type === 'transfer' || !multiPay ? [{ memberId: payer, amount: total }] : active.map((m) => ({ memberId: m.id, amount: payAmounts[m.id] ?? '' }));
    const split =
      type === 'transfer'
        ? { mode: 'amounts', members: [{ memberId: transferTo, amount: total }] }
        : mode === 'even'
          ? { mode, members: active.filter((m) => even.has(m.id)).map((m) => m.id) }
          : mode === 'shares'
            ? { mode, members: active.map((m) => ({ memberId: m.id, weight: weights[m.id] || '0' })) }
            : mode === 'amounts'
              ? { mode, members: active.map((m) => ({ memberId: m.id, amount: exact[m.id] ?? '' })) }
              : { mode, items: items.map((it) => ({ name: it.name, amount: it.amount, forWhom: it.forWhom })) };
    const payload = {
      id: initial?.id ?? '',
      type,
      purpose,
      date,
      currency,
      rate: foreign ? rate : '1',
      category: type === 'transfer' ? null : category,
      total: mode === 'items' && type !== 'transfer' ? centsToInput(itemsTotal) : total,
      payers,
      split,
      repeat: editing ? 'none' : repeat,
      removeReceipt,
    };
    fd.set('payload', JSON.stringify(payload));
    fd.delete('receipt');
    if (receipt) fd.set('receipt', receipt, 'receipt.jpg');
    dispatch(fd);
  };

  const rule = ruleFromKey(repeat);
  const future = date > today;

  return (
    <form action={submit} className="space-y-5">
      <input type="hidden" name="groupId" value={groupId} />

      <div className="seg" role="radiogroup" aria-label="Type">
        {TX_TYPES.map((t) => (
          <button key={t.id} type="button" className="seg-item gap-1.5" data-tone={t.id} aria-current={type === t.id ? 'page' : undefined} onClick={() => setType(t.id)}>
            <span aria-hidden>{t.sign}</span>
            {t.label}
          </button>
        ))}
      </div>

      {type !== 'transfer' ? (
        <label className="block">
          <span className="label">{type === 'income' ? 'What was it?' : 'What was it for?'}</span>
          <input
            className="input"
            placeholder={type === 'income' ? 'Refund, deposit back…' : 'Dinner, taxi, groceries…'}
            maxLength={80}
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            autoFocus={!editing}
          />
        </label>
      ) : null}

      <div className="grid grid-cols-[1fr_6.5rem] gap-3">
        <label>
          <span className="label">Amount</span>
          {mode === 'items' && type !== 'transfer' ? (
            <output className="input flex items-center text-[18px] font-semibold">{centsToInput(itemsTotal)}</output>
          ) : (
            <input className="input text-[18px] font-semibold" inputMode="decimal" placeholder="0.00" value={total} onChange={(e) => setTotal(e.target.value)} />
          )}
        </label>
        <label>
          <span className="label">Currency</span>
          <select className="input appearance-none" value={currency} onChange={(e) => pickCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      </div>
      {foreign ? (
        <label className="flex items-center gap-3 text-[14px] text-ink-2">
          <span className="shrink-0">1 {currency} =</span>
          <input className="input h-10 w-32" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} aria-label="Exchange rate" />
          <span className="shrink-0">{groupCurrency}</span>
          {totalCents !== null ? <span className="ml-auto shrink-0 text-muted tabular-nums">≈ {money(Math.round(totalCents * Number(rate || '0')), groupCurrency)}</span> : null}
        </label>
      ) : null}

      <label className="block">
        <span className="label">Date {future ? <span className="text-muted">· upcoming, counts from that day</span> : null}</span>
        <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>

      {type === 'transfer' ? (
        <div className="grid grid-cols-2 gap-3">
          <label>
            <span className="label">From</span>
            <select className="input appearance-none" value={payer} onChange={(e) => setPayer(e.target.value)}>
              {active.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === me ? `${m.name} (you)` : m.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">To</span>
            <select className="input appearance-none" value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
              {active.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id === me ? `${m.name} (you)` : m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : (
        <>
          <fieldset>
            <div className="mb-1.5 flex items-center justify-between">
              <legend className="label mb-0">{type === 'income' ? 'Received by' : 'Paid by'}</legend>
              <button type="button" className="text-[13px] font-medium text-ink-2 underline underline-offset-2" onClick={() => setMultiPay((v) => !v)}>
                {multiPay ? 'One person' : 'Several people'}
              </button>
            </div>
            {multiPay ? (
              <ul className="card divide-y divide-line p-0">
                {active.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-2">
                    <span className="flex-1">{m.name}</span>
                    <input
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-label={`${m.name} paid`}
                      value={payAmounts[m.id] ?? ''}
                      onChange={(e) => setPayAmounts((x) => ({ ...x, [m.id]: e.target.value }))}
                      className="h-10 w-28 rounded-lg bg-surface-2 px-3 text-right tabular-nums outline-none focus:ring-2 focus:ring-ink/20"
                    />
                  </li>
                ))}
                {totalCents !== null ? (
                  <li className={`px-4 py-2 text-right text-[13px] ${paidSum === totalCents ? 'text-good' : 'text-muted'}`}>
                    {paidSum === totalCents ? 'Adds up ✓' : `${money(Math.abs(totalCents - paidSum), currency)} ${paidSum < totalCents ? 'left' : 'too much'}`}
                  </li>
                ) : null}
              </ul>
            ) : (
              <select className="input appearance-none" value={payer} onChange={(e) => setPayer(e.target.value)}>
                {active.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === me ? `${m.name} (you)` : m.name}
                  </option>
                ))}
              </select>
            )}
          </fieldset>

          <fieldset>
            <legend className="label">Split</legend>
            <div className="seg mb-2 p-0.5">
              {(['even', 'shares', 'amounts', 'items'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} className="seg-item h-8 text-[13px]" aria-current={mode === m ? 'page' : undefined}>
                  {m === 'even' ? 'Equally' : m === 'shares' ? 'Shares' : m === 'amounts' ? 'Amounts' : 'Items'}
                </button>
              ))}
            </div>
            {mode === 'items' ? (
              <div className="space-y-2">
                {items.map((it, idx) => (
                  <div key={it.key} className="card space-y-2 p-3">
                    <div className="flex gap-2">
                      <input
                        className="input h-10"
                        placeholder={`Item ${idx + 1}`}
                        maxLength={60}
                        value={it.name}
                        onChange={(e) => setItems((xs) => xs.map((x) => (x.key === it.key ? { ...x, name: e.target.value } : x)))}
                      />
                      <input
                        className="input h-10 w-28 text-right"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={it.amount}
                        onChange={(e) => setItems((xs) => xs.map((x) => (x.key === it.key ? { ...x, amount: e.target.value } : x)))}
                      />
                      {items.length > 1 ? (
                        <button
                          type="button"
                          aria-label="Remove item"
                          className="grid size-10 shrink-0 place-items-center rounded-full text-muted"
                          onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))}
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {active.map((m) => {
                        const on = it.forWhom.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              setItems((xs) => xs.map((x) => (x.key === it.key ? { ...x, forWhom: on ? x.forWhom.filter((y) => y !== m.id) : [...x.forWhom, m.id] } : x)))
                            }
                            className={`rounded-full px-3 py-1 text-[13px] ${on ? 'bg-ink text-bg' : 'bg-surface-2 text-ink-2'}`}
                          >
                            {m.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <button
                  type="button"
                  className="btn-ghost h-10 w-full text-[14px]"
                  onClick={() =>
                    setItems((xs) => [...xs, { key: Math.max(0, ...xs.map((x) => x.key)) + 1, name: '', amount: '', forWhom: active.filter((m) => m.active).map((m) => m.id) }])
                  }
                >
                  + Add item
                </button>
              </div>
            ) : (
              <ul className="card divide-y divide-line p-0">
                {active.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-2">
                    {mode === 'even' ? (
                      <input
                        type="checkbox"
                        id={`for-${m.id}`}
                        checked={even.has(m.id)}
                        onChange={() =>
                          setEven((s) => {
                            const n = new Set(s);
                            if (n.has(m.id)) n.delete(m.id);
                            else n.add(m.id);
                            return n;
                          })
                        }
                        className="size-5 accent-[var(--ink)]"
                      />
                    ) : null}
                    <label htmlFor={mode === 'even' ? `for-${m.id}` : `w-${m.id}`} className="flex-1 py-1.5">
                      {m.name}
                    </label>
                    {mode === 'shares' ? (
                      <input
                        id={`w-${m.id}`}
                        inputMode="decimal"
                        value={weights[m.id] ?? ''}
                        onChange={(e) => setWeights((x) => ({ ...x, [m.id]: e.target.value }))}
                        className="h-9 w-16 rounded-lg bg-surface-2 px-2 text-center tabular-nums outline-none focus:ring-2 focus:ring-ink/20"
                        aria-label={`${m.name} shares`}
                      />
                    ) : null}
                    {mode === 'amounts' ? (
                      <input
                        id={`w-${m.id}`}
                        inputMode="decimal"
                        placeholder="0.00"
                        value={exact[m.id] ?? ''}
                        onChange={(e) => setExact((x) => ({ ...x, [m.id]: e.target.value }))}
                        className="h-9 w-28 rounded-lg bg-surface-2 px-3 text-right tabular-nums outline-none focus:ring-2 focus:ring-ink/20"
                        aria-label={`${m.name} amount`}
                      />
                    ) : (
                      <span className="w-20 text-right text-[14px] text-muted tabular-nums">{preview.has(m.id) ? money(preview.get(m.id) ?? 0, currency) : '—'}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {mode !== 'even' && totalCents !== null && mode !== 'shares' ? (
              <p className={`mt-2 text-right text-[13px] ${assigned === totalCents ? 'text-good' : 'text-muted'}`}>
                {mode === 'items'
                  ? `Total ${money(itemsTotal, currency)}`
                  : assigned === totalCents
                    ? 'Adds up ✓'
                    : `${money(Math.abs(totalCents - assigned), currency)} ${assigned < totalCents ? 'left to assign' : 'too much'}`}
              </p>
            ) : null}
          </fieldset>

          <CategorySelect categories={GROUP_CATEGORIES} value={category ?? ''} onValue={(id) => setCategory(id || null)} emptyLabel="No category" />
        </>
      )}

      <fieldset className="grid grid-cols-2 gap-3">
        <label>
          <span className="label">Receipt</span>
          <span className="btn-ghost h-11 w-full cursor-pointer text-[14px]">
            {receiptPreview ? 'Change photo' : 'Add photo'}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setPhotoError(null);
                try {
                  const b = await shrink(f);
                  setReceipt(b);
                  setRemoveReceipt(false);
                  setReceiptPreview(URL.createObjectURL(b));
                } catch (err) {
                  setPhotoError(err instanceof Error ? err.message : 'Could not read that photo.');
                }
              }}
            />
          </span>
        </label>
        {!editing ? (
          <label>
            <span className="label">Repeat</span>
            <select className="input appearance-none" value={repeat} onChange={(e) => setRepeat(e.target.value as RepeatKey)}>
              <option value="none">Never</option>
              <option value="month-day">Monthly, same day</option>
              <option value="month-weekday">Monthly, same weekday</option>
              <option value="month-last">Monthly, last day</option>
              <option value="year">Yearly</option>
            </select>
          </label>
        ) : null}
      </fieldset>
      {rule ? (
        <p className="-mt-3 text-[13px] text-muted">
          {describeRule(rule, date)}, starting {date}.
        </p>
      ) : null}
      {photoError ? <p className="text-[13px] text-bad">{photoError}</p> : null}
      {receiptPreview ? (
        <ReceiptViewer
          src={receiptPreview}
          onRemove={() => {
            setReceipt(null);
            setReceiptPreview(null);
            setRemoveReceipt(true);
          }}
        />
      ) : null}

      <ErrorNote state={state} />
      <button className="btn-primary w-full" disabled={pending}>
        {pending ? 'Saving…' : editing ? 'Save changes' : `Add ${TX_TYPES.find((t) => t.id === type)?.label.toLowerCase()}`}
      </button>
      {type === 'transfer' ? <p className="text-center text-[13px] text-muted">{`${name(payer)} pays ${name(transferTo)}`}</p> : null}
    </form>
  );
}
