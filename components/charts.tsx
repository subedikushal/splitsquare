'use client';

import { Bar, BarChart, CartesianGrid, Line, LineChart, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { money, moneyCompact } from '@/lib/format';

const axisTick = { fill: 'var(--muted)', fontSize: 11 };

function Swatch({ color, dashed = false }: { color: string; dashed?: boolean }) {
  return dashed ? (
    <span className="inline-block h-0 w-3.5 border-t-2 border-dashed" style={{ borderColor: color }} aria-hidden />
  ) : (
    <span className="inline-block size-2.5 rounded-[3px]" style={{ background: color }} aria-hidden />
  );
}

export function Legend({ items }: { items: readonly { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-ink-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <Swatch color={i.color} dashed={i.dashed ?? false} />
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function TipBox({ title, rows }: { title: string; rows: readonly { label: string; value: string; color?: string; dashed?: boolean }[] }) {
  return (
    <div className="min-w-36 rounded-xl bg-surface px-3 py-2 text-[12px] shadow-lg ring-1 ring-[var(--ring)]">
      <p className="mb-1 font-medium text-ink">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center justify-between gap-4 text-ink-2">
          <span className="flex items-center gap-1.5">
            {r.color ? <Swatch color={r.color} dashed={r.dashed ?? false} /> : null}
            {r.label}
          </span>
          <span className="font-medium text-ink tabular-nums">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export interface MonthDatum {
  readonly label: string;
  readonly fullLabel: string;
  readonly income: number;
  readonly expense: number;
}

/** Income and spending per month, as grouped bars. */
export function MonthlyChart({ data, currency }: { data: readonly MonthDatum[]; currency: string }) {
  const content = ({ active, payload }: TooltipContentProps) => {
    const d = payload?.[0]?.payload as MonthDatum | undefined;
    if (!active || !d) return null;
    return (
      <TipBox
        title={d.fullLabel}
        rows={[
          { label: 'Income', value: money(d.income, currency), color: 'var(--income-mark)' },
          { label: 'Spent', value: money(d.expense, currency), color: 'var(--expense-mark)' },
          { label: 'Left over', value: money(d.income - d.expense, currency) },
        ]}
      />
    );
  };
  return (
    <BarChart responsive data={[...data]} style={{ width: '100%', height: 220 }} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barGap={2} barCategoryGap="24%">
      <CartesianGrid vertical={false} stroke="var(--grid)" />
      <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={axisTick} interval="preserveStartEnd" />
      <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickCount={4} tickFormatter={(v: number) => moneyCompact(v, currency)} />
      <Tooltip content={content} cursor={{ fill: 'var(--surface-2)' }} />
      <Bar dataKey="income" name="Income" fill="var(--income-mark)" radius={[4, 4, 0, 0]} maxBarSize={18} />
      <Bar dataKey="expense" name="Spent" fill="var(--expense-mark)" radius={[4, 4, 0, 0]} maxBarSize={18} />
    </BarChart>
  );
}

export interface PaceDatum {
  readonly day: number;
  readonly current: number | null;
  readonly previous: number | null;
}

/** Running total of spending through this month, against last month. */
export function PaceChart({ data, currency, currentLabel, previousLabel }: { data: readonly PaceDatum[]; currency: string; currentLabel: string; previousLabel: string }) {
  const content = ({ active, payload }: TooltipContentProps) => {
    const d = payload?.[0]?.payload as PaceDatum | undefined;
    if (!active || !d) return null;
    const rows = [
      ...(d.current !== null ? [{ label: currentLabel, value: money(d.current, currency), color: 'var(--expense-mark)' }] : []),
      ...(d.previous !== null ? [{ label: previousLabel, value: money(d.previous, currency), color: 'var(--ghost)', dashed: true }] : []),
    ];
    return <TipBox title={`Day ${d.day}`} rows={rows} />;
  };
  return (
    <LineChart responsive data={[...data]} style={{ width: '100%', height: 200 }} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
      <CartesianGrid vertical={false} stroke="var(--grid)" />
      <XAxis dataKey="day" tickLine={false} axisLine={{ stroke: 'var(--axis)' }} tick={axisTick} ticks={[1, 8, 15, 22, 29]} />
      <YAxis tickLine={false} axisLine={false} tick={axisTick} width={44} tickCount={4} tickFormatter={(v: number) => moneyCompact(v, currency)} />
      <Tooltip content={content} cursor={{ stroke: 'var(--axis)', strokeWidth: 1 }} />
      <Line dataKey="previous" name={previousLabel} stroke="var(--ghost)" strokeWidth={2} strokeDasharray="4 4" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }} connectNulls={false} isAnimationActive={false} />
      <Line dataKey="current" name={currentLabel} stroke="var(--expense-mark)" strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--surface)' }} connectNulls={false} isAnimationActive={false} />
    </LineChart>
  );
}
