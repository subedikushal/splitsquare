import { money, signedMoney } from '@/lib/format';

export interface BarPerson {
  readonly id: string;
  readonly name: string;
  readonly balance: number;
  readonly isMe: boolean;
}

/**
 * Each person's balance as a bar from a centre line: right and green when they get money back,
 * left and red when they owe. Who pays whom is in the Settle up list, so it is not repeated here.
 */
export function BalanceBars({ people, currency }: { people: readonly BarPerson[]; currency: string }) {
  const max = Math.max(1, ...people.map((p) => Math.abs(p.balance)));
  const sorted = [...people].sort((a, b) => b.balance - a.balance);
  return (
    <section className="card" aria-labelledby="balances-title">
      <h2 id="balances-title" className="mb-3 font-semibold">
        Balances
      </h2>
      {/* One grid for all rows, so the centre line sits at the same place in every row. */}
      <ul className="grid grid-cols-[minmax(0,6rem)_1fr_auto] items-center gap-x-3 gap-y-3">
        {sorted.map((p) => {
          const name = p.isMe ? 'You' : p.name;
          // Half the track is the largest balance; a tiny balance still shows a sliver.
          const width = p.balance === 0 ? 0 : Math.max(2, (Math.abs(p.balance) / max) * 50);
          return (
            <li key={p.id} className="col-span-3 grid grid-cols-subgrid items-center">
              <span className="sr-only">
                {name}:{' '}
                {p.balance > 0
                  ? `${p.isMe ? 'get' : 'gets'} back ${money(p.balance, currency)}`
                  : p.balance < 0
                    ? `${p.isMe ? 'owe' : 'owes'} ${money(-p.balance, currency)}`
                    : 'settled'}
              </span>
              <span className="line-clamp-2 text-[14px] leading-tight font-medium break-words" aria-hidden>
                {name}
              </span>
              <span className="relative h-3" aria-hidden>
                <span className="absolute -inset-y-1 left-1/2 w-px bg-[var(--axis)]" />
                {width > 0 ? (
                  <span
                    className={`absolute inset-y-0 ${p.balance > 0 ? 'left-1/2 rounded-r-[4px]' : 'right-1/2 rounded-l-[4px]'}`}
                    style={{ width: `${width}%`, background: p.balance > 0 ? 'var(--income-mark)' : 'var(--expense-mark)' }}
                  />
                ) : null}
              </span>
              <span className={`min-w-[4.5rem] text-right text-[14px] font-semibold tabular-nums ${p.balance === 0 ? 'text-muted' : ''}`} aria-hidden>
                {signedMoney(p.balance, currency)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
